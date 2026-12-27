// Chat de texto da sala (pedido 20/12: "avisar os amigos que estamos prontos ou não").
// Usa a mesma conversa que o LoL abre para a sala do grupo (e, na seleção, a do time),
// então quem está no client oficial vê as mensagens normalmente.
// Cuidados:
// - o texto das mensagens só passa pela memória (últimas 50) e some quando a sala fecha;
//   nada vai para arquivo nem para log;
// - envio limitado (1 por segundo, 5 a cada 10 s) para não virar spam;
// - só fala com a conversa da sala/seleção atual, nunca com conversa particular.
import { ErroUsuario } from './acoes.js'

const BASE = '/lol-chat/v1/conversations'
const FASES_SALA = new Set(['Lobby', 'Matchmaking', 'ReadyCheck'])
const MAX_MENSAGENS = 50
export const MAX_TEXTO = 200
const INTERVALO_MS = 2000
const ESPERA_EVENTO_MS = 200
const VAZIO = Object.freeze({ ativo: false, sala: null, mensagens: [] })
// Pausas entre tentativas de entrar no chat (ms). Sem pressa: a Riot limita a frequência ("max_presence_rate").
const PAUSAS_ENTRAR = [2000, 5000, 10000, 20000, 30000]
const ESPERA_ENTRAR_MS = 3000 // o LoL às vezes segura o pedido por 10 s (visto em 20/12): não trava a leitura
const SEM_DADOS_MS = 10000
const PAUSA_FECHAR_MS = 15000
const MOTIVO_RECUSOU = 'O LoL não deixou entrar no chat ainda. Tentando de novo sozinho…'
const MOTIVO_OCUPADO = 'Fechando o chat da sala anterior…'
const MOTIVO_SEM_DADOS = 'O LoL ainda não liberou o chat desta sala.'

const ok = (r) => r && r.status >= 200 && r.status < 300

// Tira quebras de linha e caracteres de controle; junta espaços.
export function limparTexto(t) {
  return String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()
}

// Limite de envio: 1 por segundo, 5 a cada 10 s. Usado também nos chats privados.
export function criarLimiteEnvio() {
  const envios = []
  return {
    conferir() {
      const agora = Date.now()
      while (envios.length && agora - envios[0] > 10000) envios.shift()
      if (envios.length && agora - envios[envios.length - 1] < 1000) throw new ErroUsuario('Calma: espere um segundo entre as mensagens.', 429)
      if (envios.length >= 5) throw new ErroUsuario('Muitas mensagens seguidas. Espere alguns segundos.', 429)
    },
    marcar() { envios.push(Date.now()) },
  }
}

// Confere o texto de uma mensagem e devolve limpo.
export function exigirTexto(t) {
  const texto = limparTexto(t)
  if (!texto) throw new ErroUsuario('Escreva uma mensagem.')
  if (texto.length > MAX_TEXTO) throw new ErroUsuario(`Mensagem longa demais (máximo ${MAX_TEXTO} letras).`)
  return texto
}

// chatsDoRiot: endereços dos chats de sala que o Riot Client ainda tem abertos (a lista do LoL pode não mostrar os esquecidos).
export function criarChatSala(lcu, estado, emitir, { chatsDoRiot = async () => [] } = {}) {
  let ultimoJson = JSON.stringify(VAZIO)
  let ultimo = VAZIO
  let conversa = null // { id, sala }
  let eu = null // { id, pid, summonerId, puuid }
  const nomes = new Map() // id/pid/summonerId/puuid -> nome
  const limite = criarLimiteEnvio()
  const semDadosDesde = { muc: null, t: 0 }
  let lendo = false
  let lerDeNovo = false
  let timerEvento = null
  let timerEntrar = null

  async function pedir(metodo, caminho, corpo) {
    try { return await lcu.pedir(metodo, caminho, corpo) } catch { return { status: 0, dados: null } }
  }

  function publicar(e) {
    const j = JSON.stringify(e)
    if (j === ultimoJson) return
    ultimoJson = j
    ultimo = e
    emitir('chatSala', e)
  }

  function limpar() {
    conversa = null
    nomes.clear()
    tentativas.clear()
    semDadosDesde.muc = null
    clearTimeout(timerEntrar)
    publicar(VAZIO)
  }

  // Dados de entrada do chat: a sala traz no topo; a seleção traz em chatDetails.
  function dadosEntrada(o) {
    if (!o || typeof o !== 'object') return null
    const mucId = String(o.multiUserChatId || o.chatRoomName || '')
    const senha = o.multiUserChatPassword || o.chatRoomPassword || ''
    const jwt = o.mucJwtDto && typeof o.mucJwtDto === 'object' ? o.mucJwtDto : null
    return mucId ? { mucId, senha, jwt } : null
  }

  // Quem entra no chat da sala é a janela pesada do LoL (visto em 20/12). Com ela fechada,
  // ninguém entra, então o Nexo entra sozinho, com os dados que o próprio LoL deu.
  // Se o LoL recusar (53 recusas seguidas nos logs de 20/12), tenta de novo com pausas crescentes.
  const tentativas = new Map() // mucId -> { n, proxima, emCurso }
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
  const idDaSala = (e) => `${e.mucId}@${e.jwt.domain}.${e.jwt.targetRegion}.pvp.net`
  const podeEntrar = (e) => !!(e && e.jwt && e.jwt.domain && e.jwt.targetRegion)

  // A Riot limita quantos chats de sala ficam abertos ("Maximum number of joined rooms reached", visto no LoL real em
  // 23/12 e 45 vezes no registro de 20/12). Pior: a entrada recusada fica numa fila do Riot Client, que segue tentando e
  // ocupa a vaga depois com uma sala que já acabou. Por isso o app fecha o chat ao sair da sala (como a janela do LoL)
  // e NUNCA pede para entrar enquanto houver outro do mesmo tipo aberto.
  const visitadas = new Map() // endereço -> { entrou, t }: salas em que entramos ou tentamos entrar
  const VISITA_VALE_MS = 10 * 60000
  let saindo = false
  const comLimite = async (promessa, ms) => {
    let t
    await Promise.race([promessa, new Promise((r) => { t = setTimeout(r, ms) })])
    clearTimeout(t)
  }
  // Um pedido de saída por chat de cada vez: a Riot pode segurar 10 s e já o repete sozinha. Insistir entope a conexão
  // com o LoL (6 pedidos ao mesmo tempo) e aciona o limite de frequência (visto no LoL real em 23/12).
  const fechando = new Map() // endereço -> pedido em andamento
  const fecharSoDepois = new Map() // endereço -> horário (a saída falhou: espera antes de pedir de novo)
  function fecharUm(id) {
    if (fechando.has(id)) return fechando.get(id)
    if (Date.now() < (fecharSoDepois.get(id) || 0)) return null
    const p = pedir('DELETE', `${BASE}/${encodeURIComponent(id)}`).then((r) => {
      fechando.delete(id)
      if (ok(r) || r.status === 404) { visitadas.delete(id); fecharSoDepois.delete(id) } else fecharSoDepois.set(id, Date.now() + PAUSA_FECHAR_MS)
    })
    fechando.set(id, p)
    return p
  }
  const fecharChats = (ids) => comLimite(Promise.all(ids.map(fecharUm)), ESPERA_ENTRAR_MS)
  const abertosNoRiot = () => chatsDoRiot().catch(() => [])
  // Saiu da sala: fecha o chat dela. A que não chegou a entrar só é fechada se o Riot Client entrou nela depois.
  async function sairDasVisitadas() {
    if (saindo || !visitadas.size) return
    saindo = true
    try {
      const noRiot = [...visitadas.values()].some((v) => !v.entrou) ? await abertosNoRiot() : []
      for (const [id, v] of visitadas) if (!v.entrou && Date.now() - v.t > VISITA_VALE_MS) visitadas.delete(id)
      const ids = [...visitadas].filter(([id, v]) => v.entrou || noRiot.includes(id)).map(([id]) => id)
      ids.forEach(fecharUm) // sem esperar: a Riot pode levar 10 s, e a leitura do chat não pode parar
    } finally { saindo = false }
  }
  // Fecha os outros chats do mesmo tipo de sala (o da seleção convive com o do grupo). true = caminho livre.
  async function liberarVaga(e) {
    const muc = e.mucId.toLowerCase(), fim = `@${e.jwt.domain}.`.toLowerCase()
    const outros = (l) => l.filter((id) => id.toLowerCase().includes(fim) && !id.toLowerCase().startsWith(muc))
    const entrou = [...visitadas].filter(([, v]) => v.entrou).map(([id]) => id)
    const ids = outros([...new Set([...entrou, ...await abertosNoRiot()])])
    if (!ids.length) return true
    await fecharChats(ids)
    for (const ms of [0, 300, 700]) { if (ms) await dormir(ms); if (!outros(await abertosNoRiot()).length) return true }
    return false
  }

  // Devolve true se o LoL aceitou o pedido. forcar = entra de novo mesmo sem esperar a pausa.
  async function entrar(e, tipo, forcar = false) {
    let v = tentativas.get(e.mucId)
    if (!v) { tentativas.set(e.mucId, v = { n: 0, proxima: 0, emCurso: false }) }
    if (v.emCurso || (!forcar && Date.now() < v.proxima)) return false
    v.emCurso = true
    if (!(await liberarVaga(e))) {
      v.emCurso = false
      v.ocupado = true
      v.proxima = Date.now() + PAUSAS_ENTRAR[0]
      return false
    }
    v.ocupado = false
    visitadas.set(idDaSala(e), { entrou: false, t: Date.now() })
    const pedido = pedir('POST', BASE, { id: idDaSala(e), type: tipo, password: e.senha, mucJwtDto: e.jwt }).then((r) => {
      v.emCurso = false
      v.n++
      const pausa = PAUSAS_ENTRAR[Math.min(v.n, PAUSAS_ENTRAR.length) - 1]
      v.proxima = Date.now() + pausa
      if (ok(r)) { visitadas.set(idDaSala(e), { entrou: true, t: Date.now() }); return true }
      console.log(`[chat] o LoL recusou a entrada no chat da sala (status ${r.status}, tentativa ${v.n})`)
      if (tentativas.get(e.mucId) === v) { clearTimeout(timerEntrar); timerEntrar = setTimeout(() => { ler() }, pausa); timerEntrar.unref?.() }
      return false
    })
    let t
    const aceitou = await Promise.race([pedido, new Promise((r) => { t = setTimeout(() => r(false), ESPERA_ENTRAR_MS) })])
    clearTimeout(t)
    return aceitou
  }

  // Qual conversa é a da sala agora? Na seleção, a do time; antes dela, a do grupo.
  // Devolve { semSala } | { falhou } | { sala, e, tipo, c } (c = null: ainda não entrou).
  async function acharConversa(fase, aoEsperar) {
    const selecao = fase === 'ChampSelect'
    const sala = selecao ? 'selecao' : 'grupo'
    const fonte = selecao ? await pedir('GET', '/lol-champ-select/v1/session') : await pedir('GET', '/lol-lobby/v2/lobby')
    if (fonte.status === 404) return { semSala: true }
    if (!ok(fonte)) return { falhou: true, sala } // falha passageira: não é o mesmo que "saiu da sala"
    const e = dadosEntrada(selecao ? fonte.dados?.chatDetails : fonte.dados)
    const tipo = selecao ? 'championSelect' : 'customGame'
    const procurar = async () => {
      const r = await pedir('GET', BASE)
      const lista = ok(r) && Array.isArray(r.dados) ? r.dados : []
      const muc = e ? e.mucId.toLowerCase() : ''
      let c = muc ? lista.find((x) => x && String(x.id || '').toLowerCase().startsWith(muc)) : null
      // Só vale pegar "qualquer conversa de seleção" quando não dá para entrar na certa: pode ser a da partida passada.
      if (!c && selecao && !podeEntrar(e)) c = lista.find((x) => x && x.type === 'championSelect')
      return c ? { id: String(c.id), sala } : null
    }
    let c = await procurar()
    if (!c && podeEntrar(e)) {
      aoEsperar?.(sala)
      if (await entrar(e, tipo)) {
        // a conversa pode levar um instante para aparecer na lista
        for (const ms of [0, 150, 300, 600]) { if (ms) await dormir(ms); c = await procurar(); if (c) break }
      } else c = await procurar()
    }
    if (c && e) { const v = tentativas.get(e.mucId); if (v && !v.emCurso) v.n = 0 }
    return { sala, e, tipo, c }
  }

  // Por que ainda não entrou? null = ainda é cedo, está só conectando.
  function motivoEspera(e) {
    if (podeEntrar(e)) { const v = tentativas.get(e.mucId); return v?.ocupado ? MOTIVO_OCUPADO : (v?.n || 0) >= 2 ? MOTIVO_RECUSOU : null }
    const muc = e ? e.mucId : ''
    if (semDadosDesde.muc !== muc) { semDadosDesde.muc = muc; semDadosDesde.t = Date.now() }
    return Date.now() - semDadosDesde.t >= SEM_DADOS_MS ? MOTIVO_SEM_DADOS : null
  }
  const guardadas = (sala) => (ultimo.ativo && ultimo.sala === sala ? ultimo.mensagens : [])
  function publicarEspera(sala, motivo) {
    publicar({ ativo: true, sala, estado: motivo ? 'problema' : 'conectando', motivo: motivo || null, mensagens: guardadas(sala) })
  }
  async function lerEu() {
    if (eu) return eu
    const r = await pedir('GET', '/lol-chat/v1/me')
    if (ok(r) && r.dados) {
      const d = r.dados
      eu = { id: d.id || '', pid: d.pid || '', summonerId: d.summonerId ? String(d.summonerId) : '', puuid: d.puuid || '' }
    }
    return eu
  }

  // Devolve quantas pessoas o LoL vê na conversa (null = não respondeu).
  async function lerNomes(id) {
    const r = await pedir('GET', `${BASE}/${encodeURIComponent(id)}/participants`)
    if (r.status === 404) return 0
    if (!ok(r) || !Array.isArray(r.dados)) return null
    for (const p of r.dados) {
      const nome = p?.gameName || p?.name || p?.summonerName || ''
      if (!nome) continue
      for (const k of [p.id, p.pid, p.puuid, p.summonerId]) if (k) nomes.set(String(k), nome)
    }
    return r.dados.length
  }
  const ehEu = (m) => !!eu && !!((eu.id && m.fromId === eu.id) || (eu.pid && m.fromPid === eu.pid)
    || (eu.summonerId && String(m.fromSummonerId || '') === eu.summonerId) || (eu.puuid && m.fromPuuid === eu.puuid)
    || (eu.puuid && [m.fromId, m.fromPid].some((k) => typeof k === 'string' && k.split('@')[0] === eu.puuid)))
  const nomeDe = (m) => [m.fromId, m.fromPid, m.fromPuuid, m.fromSummonerId].map((k) => k && nomes.get(String(k))).find(Boolean) || ''

  async function ler() {
    if (lendo) { lerDeNovo = true; return }
    lendo = true
    try {
      do {
        lerDeNovo = false
        await lerUmaVez()
      } while (lerDeNovo)
    } finally { lendo = false }
  }

  async function lerUmaVez() {
    const fase = estado?.faseAtual ? estado.faseAtual() : null
    if (!lcu.conectado || !(FASES_SALA.has(fase) || fase === 'ChampSelect')) {
      limpar()
      if (lcu.conectado && fase === 'None') await sairDasVisitadas()
      return
    }
    const a = await acharConversa(fase, (sala) => { if (!ultimo.ativo || ultimo.sala !== sala) publicarEspera(sala, null) })
    if (a.semSala) { limpar(); await sairDasVisitadas(); return }
    if (a.falhou) { if (!ultimo.ativo || ultimo.sala !== a.sala) publicarEspera(a.sala, null); return }
    const c = a.c
    if (!c) { conversa = null; publicarEspera(a.sala, motivoEspera(a.e)); return }
    if (!conversa || conversa.id !== c.id) {
      conversa = c
      visitadas.set(c.id, { entrou: true, t: Date.now() })
      nomes.clear()
      // A conversa pode estar na lista sem ninguém dentro (sobra de antes): entra de novo, uma vez.
      if ((await lerNomes(c.id)) === 0 && podeEntrar(a.e)) await entrar(a.e, a.tipo)
    }
    await lerEu()
    const r = await pedir('GET', `${BASE}/${encodeURIComponent(c.id)}/messages`)
    if (!ok(r) || !Array.isArray(r.dados)) { publicarEspera(c.sala, null); return }
    // só mensagens de gente (o LoL também manda avisos de sistema, como "entrou na sala")
    const crus = r.dados.filter((m) => m && typeof m.body === 'string' && (m.type === 'groupchat' || m.type === 'chat'))
      .slice(-MAX_MENSAGENS)
    if (crus.some((m) => !ehEu(m) && !nomeDe(m))) await lerNomes(c.id)
    const mensagens = crus.map((m) => {
      const meu = ehEu(m)
      return {
        id: String(m.id || ''),
        nome: meu ? 'Você' : (nomeDe(m) || 'Jogador'),
        eu: meu,
        texto: limparTexto(m.body).slice(0, 500),
        hora: Date.parse(m.timestamp) || null,
      }
    }).filter((m) => m.texto)
    publicar({ ativo: true, sala: c.sala, estado: 'pronto', motivo: null, mensagens })
  }

  // Junta eventos seguidos, mas sem adiar para sempre (não reinicia a espera a cada evento).
  function agendar() {
    if (timerEvento) return
    timerEvento = setTimeout(() => { timerEvento = null; ler() }, ESPERA_EVENTO_MS)
  }
  async function enviar(corpo) {
    const texto = exigirTexto(corpo && corpo.texto)
    limite.conferir()
    if (!lcu.conectado) throw new ErroUsuario('O LoL não está conectado.', 409)
    const fase = estado?.faseAtual ? estado.faseAtual() : null
    if (!(FASES_SALA.has(fase) || fase === 'ChampSelect')) throw new ErroUsuario('Você não está numa sala.', 409)
    const { c, e, tipo } = await acharConversa(fase)
    if (!c) throw new ErroUsuario('O chat da sala ainda está conectando. Tente de novo em instantes.', 409)
    limite.marcar()
    const caminho = `${BASE}/${encodeURIComponent(c.id)}/messages`
    const mandar = async () => {
      const r = await pedir('POST', caminho, { body: texto, type: 'groupchat' })
      return !ok(r) && r.status >= 400 && r.status < 500 ? pedir('POST', caminho, { body: texto }) : r
    }
    let r = await mandar()
    // Recusa clara: a conversa existe, mas talvez não estejamos dentro dela. Entra de novo e tenta mais uma vez.
    // (sem resposta = status 0: não repete, porque a mensagem pode ter ido)
    if (!ok(r) && r.status >= 400 && podeEntrar(e) && await entrar(e, tipo, true)) r = await mandar()
    if (!ok(r)) throw new ErroUsuario('O LoL não enviou a mensagem. Tente de novo.', 409)
    await ler()
    return ultimo
  }

  // Entrar numa sala ou mudar de fase liga o chat na hora, sem esperar a checagem de 2 em 2 s.
  const FASE = '/lol-gameflow/v1/gameflow-phase', LOBBY = '/lol-lobby/v2/lobby', SELECAO = '/lol-champ-select/v1/session'
  for (const c of [BASE, FASE, LOBBY, SELECAO]) lcu.assinar(c)
  lcu.on('evento', (ev) => {
    const uri = ev && typeof ev.uri === 'string' ? ev.uri : ''
    // sala e seleção mandam muitos eventos: só interessam enquanto o chat não conectou
    if (uri.startsWith(BASE) || uri === FASE || (!conversa && (uri === LOBBY || uri === SELECAO))) agendar()
  })
  lcu.on('conectado', () => { eu = null; agendar() })
  lcu.on('desconectado', () => { eu = null; visitadas.clear(); fecharSoDepois.clear(); limpar() })
  // Segurança: relê a cada 2 s (só pede algo ao LoL se estiver numa sala).
  const timer = setInterval(() => { ler() }, INTERVALO_MS)
  timer.unref?.()

  return {
    estado: () => ultimo,
    enviar,
    parar: () => { clearInterval(timer); clearTimeout(timerEvento); clearTimeout(timerEntrar) },
    _ler: ler, // para os testes
  }
}
