// Chats privados com amigos (pedido 23/12).
// Mesmos cuidados do chat da sala (chatSala.js):
// - o texto só passa pela memória (últimas 100 da conversa aberta); nada vai para arquivo nem log;
// - envio limitado (1 por segundo, 5 a cada 10 s);
// - só conversa com quem está na lista de amigos: o alvo vem pelo puuid e é conferido no LoL a cada vez.
import { ErroUsuario } from './acoes.js'
import { limparTexto, exigirTexto, criarLimiteEnvio } from './chatSala.js'

const BASE = '/lol-chat/v1/conversations'
const AMIGOS = '/lol-chat/v1/friends'
const MAX_MENSAGENS = 100
const ESPERA_EVENTO_MS = 200
const INTERVALO_MS = 10000 // garantia, caso um evento se perca
const AMIGOS_VALEM_MS = 60000

const ok = (r) => r && r.status >= 200 && r.status < 300
const chave = (x) => String(x || '').split('@')[0].toLowerCase()
const nomeAmigo = (a) => (a.gameName ? a.gameName + (a.gameTag ? `#${a.gameTag}` : '') : a.name || 'Amigo')

export function criarConversas(lcu, emitir) {
  const limite = criarLimiteEnvio()
  const lidas = new Map() // id da conversa -> quantas o LoL marcava como não lidas quando a pessoa leu aqui
  let amigos = []
  let amigosEm = 0
  let eu = null
  let aberta = null // { puuid, nome, mensagens, problema }
  let naoLidas = []
  const previas = new Map() // id da conversa -> { total, texto }: só lê de novo quando chega mais
  let ultimoJson = ''
  let lendo = false
  let lerDeNovo = false
  let timerEvento = null

  async function pedir(metodo, caminho, corpo) {
    try { return await lcu.pedir(metodo, caminho, corpo) } catch { return { status: 0, dados: null } }
  }

  const estado = () => ({ naoLidas, aberta })
  function publicar() {
    const j = JSON.stringify(estado())
    if (j === ultimoJson) return
    ultimoJson = j
    emitir('conversas', estado())
  }

  async function lerAmigos(forcar) {
    if (!forcar && Date.now() - amigosEm < AMIGOS_VALEM_MS) return amigos
    const r = await pedir('GET', AMIGOS)
    if (ok(r) && Array.isArray(r.dados)) { amigos = r.dados.filter((a) => a && a.id); amigosEm = Date.now() }
    return amigos
  }
  const puuidDe = (a) => String(a.puuid || a.id)

  async function exigirAmigo(puuid) {
    if (!lcu.conectado) throw new ErroUsuario('O LoL não está conectado.', 409)
    if (typeof puuid !== 'string' || !/^[\w@.-]{1,160}$/.test(puuid)) throw new ErroUsuario('Amigo inválido.')
    const achar = (l) => l.find((a) => puuidDe(a) === puuid)
    const a = achar(await lerAmigos(false)) || achar(await lerAmigos(true))
    if (!a) throw new ErroUsuario('Só dá para conversar com quem está na sua lista de amigos.', 409)
    return a
  }

  const chavesDe = (a) => [a.id, a.pid, a.puuid].filter(Boolean).map(chave)
  const ehDoAmigo = (c, a) => { const k = chavesDe(a); return k.includes(chave(c.id)) || (!!c.pid && k.includes(chave(c.pid))) }

  async function listar() {
    const r = await pedir('GET', BASE)
    return ok(r) && Array.isArray(r.dados) ? r.dados.filter((c) => c && c.id && c.type === 'chat') : null
  }

  async function lerEu() {
    if (eu) return
    const r = await pedir('GET', '/lol-chat/v1/me')
    if (ok(r) && r.dados) eu = [r.dados.id, r.dados.pid, r.dados.puuid].filter(Boolean).map(chave)
  }
  function ehMinha(m, amigo) {
    const de = [m.fromId, m.fromPid, m.fromPuuid].filter(Boolean).map(chave)
    if (eu && de.some((k) => eu.includes(k))) return true
    return !eu && !!amigo && de.length > 0 && !de.some((k) => chavesDe(amigo).includes(k))
  }

  async function ler() {
    if (lendo) { lerDeNovo = true; return }
    lendo = true
    try { do { lerDeNovo = false; await lerUmaVez() } while (lerDeNovo) } finally { lendo = false }
  }

  async function previa(c, total, amigo) {
    const guardada = previas.get(c.id)
    if (guardada?.total === total) return guardada.texto
    const r = await pedir('GET', `${BASE}/${encodeURIComponent(c.id)}/messages`)
    const ultima = ok(r) && Array.isArray(r.dados) ? r.dados.filter((m) => m?.type === 'chat' && typeof m.body === 'string' && !ehMinha(m, amigo)).at(-1) : null
    const texto = ultima ? limparTexto(ultima.body).slice(0, 140) : ''
    if (texto) previas.set(c.id, { total, texto })
    return texto
  }

  async function lerUmaVez() {
    if (!lcu.conectado) return
    const lista = await listar()
    if (!lista) return // falha passageira: fica como estava
    await lerEu()
    let conhecidos = await lerAmigos(false)
    const pendentes = lista.filter((c) => Number(c.unreadMessageCount) > 0)
    if (pendentes.some((c) => !conhecidos.some((a) => ehDoAmigo(c, a)))) {
      if (Date.now() - amigosEm > 5000) conhecidos = await lerAmigos(true) // amigo novo
    }

    const alvo = aberta
    const amigoAberto = alvo && conhecidos.find((a) => puuidDe(a) === alvo.puuid)
    const conversaAberta = amigoAberto && lista.find((c) => ehDoAmigo(c, amigoAberto))
    if (conversaAberta) {
      const r = await pedir('GET', `${BASE}/${encodeURIComponent(conversaAberta.id)}/messages`)
      if (aberta === alvo) {
        if (ok(r) && Array.isArray(r.dados)) {
          alvo.problema = null
          alvo.mensagens = r.dados.filter((m) => m && typeof m.body === 'string' && m.type === 'chat').slice(-MAX_MENSAGENS)
            .map((m) => ({ id: String(m.id || ''), eu: ehMinha(m, amigoAberto), texto: limparTexto(m.body).slice(0, 1000), hora: Date.parse(m.timestamp) || null }))
            .filter((m) => m.texto)
        } else alvo.problema = 'O LoL não mostrou as mensagens. Tentando de novo…'
      }
    }

    const novas = []
    for (const c of lista) {
      const total = Number(c.unreadMessageCount) || 0
      if (c === conversaAberta && aberta === alvo) { lidas.set(c.id, total); continue }
      if (total < (lidas.get(c.id) || 0)) lidas.set(c.id, total) // leu no LoL oficial: a conta recomeçou
      const n = total - (lidas.get(c.id) || 0)
      if (n <= 0 || c.isMuted) continue
      const a = conhecidos.find((x) => ehDoAmigo(c, x))
      if (a) novas.push({ puuid: puuidDe(a), nome: nomeAmigo(a), n, texto: await previa(c, total, a) })
    }
    naoLidas = novas
    publicar()
  }

  async function abrir(corpo) {
    const a = await exigirAmigo(corpo?.puuid)
    if (aberta?.puuid !== puuidDe(a)) aberta = { puuid: puuidDe(a), nome: nomeAmigo(a), mensagens: [], problema: null }
    await ler()
    publicar()
    return estado()
  }

  function fechar() {
    aberta = null
    publicar()
    return estado()
  }

  async function enviar(corpo) {
    const texto = exigirTexto(corpo?.texto)
    limite.conferir()
    const a = await exigirAmigo(corpo?.puuid)
    limite.marcar()
    const lista = await listar()
    if (!lista) throw new ErroUsuario('O chat do LoL não respondeu. Tente de novo em instantes.', 409)
    let c = lista.find((x) => ehDoAmigo(x, a))
    if (!c) { // primeira conversa com este amigo: abre antes de mandar
      const r = await pedir('POST', BASE, { id: String(a.id), type: 'chat' })
      if (!ok(r)) throw new ErroUsuario('O LoL não abriu a conversa com este amigo. Tente de novo.', 409)
      c = { id: String(r.dados?.id || a.id) }
    }
    const r = await pedir('POST', `${BASE}/${encodeURIComponent(c.id)}/messages`, { body: texto, type: 'chat' })
    if (!ok(r)) throw new ErroUsuario('O LoL não enviou a mensagem. Tente de novo.', 409)
    await ler()
    return estado()
  }

  function agendar() {
    if (timerEvento) return
    timerEvento = setTimeout(() => { timerEvento = null; ler() }, ESPERA_EVENTO_MS)
  }
  function zerar() {
    eu = null; amigos = []; amigosEm = 0; aberta = null; naoLidas = []
    lidas.clear()
    previas.clear()
    publicar()
  }

  lcu.assinar(BASE)
  lcu.on('evento', (ev) => { if (ev && typeof ev.uri === 'string' && ev.uri.startsWith(BASE)) agendar() })
  lcu.on('conectado', () => { zerar(); agendar() })
  lcu.on('desconectado', zerar)
  const timer = setInterval(() => { ler() }, INTERVALO_MS)
  timer.unref?.()

  return {
    estado, abrir, fechar, enviar,
    parar: () => { clearInterval(timer); clearTimeout(timerEvento) },
    _ler: ler, // para os testes
  }
}
