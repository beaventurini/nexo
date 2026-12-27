// Gravador da seleção de campeões (para estudar a Arena e reproduzir em testes sem partida).
// Grava sala, fila, aceite, seleção, grade e eventos do client em tests/gravacoes/<nome>-<data>.json.
// ANTES de salvar, troca nomes, tags, puuids e ids de TODOS os jogadores (inclusive o usuário)
// por apelidos ("eu", "jogador1"...), e apaga dados de chat (ids e senhas de sala de chat).
import fs from 'node:fs'
import path from 'node:path'
import { ErroUsuario } from './acoes.js'

// Só eventos destes assuntos (o resto do client não interessa e pesaria o arquivo).
const RELEVANTE = /^\/(lol-lobby|lol-lobby-team-builder|lol-matchmaking|lol-champ-select|lol-gameflow|lol-end-of-game|lol-premade-voice)\b|cherry|brave|augment|arena/i
const MAX_BYTES = 40 * 1024 * 1024

// Campos que identificam pessoas.
const CAMPO_NOME = new Set(['gameName', 'summonerName', 'summonerInternalName', 'internalName', 'displayName', 'toSummonerName', 'fromSummonerName', 'playerAlias', 'riotIdGameName', 'name_jogador'])
const CAMPO_TAG = new Set(['tagLine', 'gameTag', 'riotIdTagLine'])
const CAMPO_PUUID = new Set(['puuid', 'obfuscatedPuuid', 'toPuuid', 'fromPuuid'])
const CAMPO_IDNUM = new Set(['summonerId', 'accountId', 'obfuscatedSummonerId', 'toSummonerId', 'fromSummonerId', 'penalizedSummonerId', 'dodgerId', 'currentAccountId'])
// `body`: texto de mensagem de chat (pedido: nunca gravar o que foi escrito na sala).
const CAMPO_APAGAR = new Set(['body', 'multiUserChatId', 'multiUserChatPassword', 'mucJwtDto', 'chatDetails', 'pid', 'jid', 'password', 'lobbyPassword', 'gameServerPassword', 'encryptionKey', 'token', 'jwt'])
// Listas de identificadores (ex.: restrictions[].puuids, summonerIds).
// ex.: memberSummonerIds, penalizedSummonerIds, declinerIds (ready-check: quem não aceitou)
const CAMPO_LISTA_ID = /(puuids|summonerIds|accountIds|playerIds|dodgeIds|declinerIds)$/i

export function criarGravador(lcu, { pasta, emitir }) {
  let g = null // gravação em andamento

  function novoAnonimizador(meuPuuid, meuId) {
    const apelidos = new Map() // valor cru (string) -> apelido
    let n = 0
    const pessoa = (chave) => {
      if (apelidos.has(chave)) return apelidos.get(chave)
      const a = (chave === meuPuuid || chave === String(meuId)) ? 'eu' : `jogador${++n}`
      apelidos.set(chave, a)
      return a
    }
    const numDe = (a) => (a === 'eu' ? 1 : 1000 + Number(a.replace('jogador', '')))

    function limpar(v) {
      if (Array.isArray(v)) return v.map(limpar)
      if (!v || typeof v !== 'object') return v
      // Quem é a pessoa deste objeto? (puuid > summonerId > nome)
      const chave = v.puuid || v.toPuuid || (v.summonerId ? String(v.summonerId) : '') || (v.toSummonerId ? String(v.toSummonerId) : '') || v.gameName || v.summonerName || ''
      const apelido = chave ? pessoa(String(chave)) : null
      const out = {}
      for (const [k, x] of Object.entries(v)) {
        if (CAMPO_APAGAR.has(k) || /password|senha|secret/i.test(k)) continue
        if (CAMPO_LISTA_ID.test(k) && Array.isArray(x)) {
          out[k] = x.map((item) => {
            if (typeof item === 'string' && item) { const a = pessoa(item); return /puuid/i.test(k) ? `puuid-${a}` : a }
            if (typeof item === 'number' && item) return numDe(pessoa(String(item)))
            return limpar(item)
          })
          continue
        }
        // `name`/`playerName` só são nome de pessoa quando o objeto é de um jogador.
        if (apelido && (k === 'name' || k === 'playerName') && typeof x === 'string' && x) { apelidos.set(x, apelido); out[k] = apelido; continue }
        if (CAMPO_NOME.has(k) && typeof x === 'string' && x) { if (apelido) apelidos.set(x, apelido); out[k] = apelido || pessoa(x); continue }
        if (CAMPO_TAG.has(k) && typeof x === 'string' && x) { out[k] = 'TAG'; continue }
        if (CAMPO_PUUID.has(k) && typeof x === 'string' && x) { const a = apelido || pessoa(x); apelidos.set(x, a); out[k] = `puuid-${a}`; continue }
        if (CAMPO_IDNUM.has(k) && (typeof x === 'number' || typeof x === 'string') && x && x !== 0) {
          const a = apelido || pessoa(String(x)); apelidos.set(String(x), a); out[k] = numDe(a); continue
        }
        out[k] = limpar(x)
      }
      return out
    }
    // Segunda passada, NO OBJETO: troca nomes/puuids conhecidos que sobraram dentro de VALORES de texto
    // (ex.: uma URL com puuid). Nunca mexe em chaves, números nem em textos só de dígitos.
    function varrer(v) {
      if (typeof v === 'string') {
        let t = v
        for (const [cru, a] of apelidos) if (cru.length >= 4 && !/^\d+$/.test(cru) && t.includes(cru)) t = t.split(cru).join(a)
        return t
      }
      if (Array.isArray(v)) return v.map(varrer)
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, varrer(x)]))
      return v
    }
    return { limpar, varrer }
  }

  function anotar(tipo, uri, dados) {
    if (!g) return
    const txt = JSON.stringify(dados)
    if (g.ultimoPorUri.get(uri) === txt) return // repetido
    g.ultimoPorUri.set(uri, txt)
    g.bytes += txt.length
    if (g.bytes > MAX_BYTES) { parar(); return }
    g.itens.push({ t: Date.now() - g.inicio, tipo, uri, dados: g.anon.limpar(dados) })
  }

  const aoEvento = ({ uri, eventType, data }) => {
    if (!g || !RELEVANTE.test(uri)) return
    anotar(`evento:${eventType}`, uri, data)
  }

  // Fotografias de recursos que podem não gerar evento.
  const FOTOS = [
    '/lol-gameflow/v1/session', '/lol-lobby/v2/lobby', '/lol-matchmaking/v1/ready-check', '/lol-matchmaking/v1/search',
    '/lol-champ-select/v1/session', '/lol-champ-select/v1/all-grid-champions', '/lol-champ-select/v1/pickable-champion-ids',
    '/lol-champ-select/v1/bannable-champion-ids', '/lol-champ-select/v1/skin-carousel-skins', '/lol-champ-select/v1/team-boost',
    '/lol-lobby-team-builder/champ-select/v1/subset-champion-list', '/lol-champ-select/v1/session/timer',
  ]
  async function fotografar(motivo) {
    if (!g) return
    for (const c of FOTOS) {
      const d = await lcu.obter(c)
      if (d !== null) anotar(`foto:${motivo}`, c, d)
    }
    const sel = await lcu.obter('/lol-champ-select/v1/session')
    if (sel) {
      const total = (sel.myTeam?.length || 0) + (sel.theirTeam?.length || 0)
      for (let i = 0; i < Math.min(total, 20); i++) {
        const d = await lcu.obter(`/lol-champ-select/v1/summoners/${i}`)
        if (d) anotar(`foto:${motivo}`, `/lol-champ-select/v1/summoners/${i}`, d)
      }
    }
  }

  function salvar() {
    if (!g) return
    const corpo = {
      versao: 1, criadoEm: new Date(g.inicio).toISOString(), nome: g.nome,
      aviso: 'Nomes, tags, puuids e ids trocados por apelidos (eu, jogadorN). Dados de chat removidos.',
      itens: g.itens,
    }
    const txt = JSON.stringify(g.anon.varrer(corpo), null, 1)
    fs.mkdirSync(pasta, { recursive: true })
    fs.writeFileSync(g.arquivo + '.tmp', txt)
    fs.renameSync(g.arquivo + '.tmp', g.arquivo)
  }

  let timerFoto = null, timerSalvar = null, ultimaFase = ''
  async function aoFase({ uri, data }) {
    if (!g || uri !== '/lol-gameflow/v1/gameflow-phase' || data === ultimaFase) return
    ultimaFase = data
    fotografar(`fase-${data}`).catch(() => {})
  }

  // Clique duplo em "gravar": o segundo pedido espera o primeiro (antes virava duas gravações,
  // com ouvintes e timers duplicados e a assinatura geral do LoL que nunca desligava).
  let iniciando = null
  function iniciar(opcoes) {
    if (g) return Promise.resolve({ ok: true, jaGravando: true, arquivo: path.basename(g.arquivo) })
    if (!iniciando) iniciando = iniciarDeFato(opcoes).finally(() => { iniciando = null })
    return iniciando
  }
  async function iniciarDeFato({ nome } = {}) {
    if (!lcu.conectado) throw new ErroUsuario('O LoL não está aberto.', 503)
    const eu = await lcu.obter('/lol-summoner/v1/current-summoner')
    const base = String(nome || 'arena').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'arena'
    const data = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    g = {
      nome: base, inicio: Date.now(), itens: [], bytes: 0, ultimoPorUri: new Map(),
      arquivo: path.join(pasta, `${base}-${data}.json`), anon: novoAnonimizador(eu?.puuid, eu?.summonerId),
    }
    lcu.on('eventoTodos', aoEvento)
    lcu.on('evento', aoFase)
    lcu.assinarTodos()
    await fotografar('inicio').catch(() => {})
    // Na seleção, a grade e os cartões mudam sem evento próprio às vezes: foto a cada 3 s.
    timerFoto = setInterval(async () => {
      if ((await lcu.obter('/lol-gameflow/v1/gameflow-phase')) === 'ChampSelect') fotografar('periodica').catch(() => {})
    }, 3000)
    timerSalvar = setInterval(() => { try { salvar() } catch {} }, 15000)
    emitir('gravador', estado())
    return { ok: true, arquivo: path.basename(g.arquivo) }
  }

  function parar() {
    if (!g) return { ok: true, naoEstavaGravando: true }
    clearInterval(timerFoto); clearInterval(timerSalvar)
    lcu.off('eventoTodos', aoEvento)
    lcu.off('evento', aoFase)
    lcu.desassinarTodos()
    salvar()
    const r = { ok: true, arquivo: path.basename(g.arquivo), itens: g.itens.length }
    g = null
    emitir('gravador', estado())
    return r
  }

  function estado() {
    return g ? { gravando: true, arquivo: path.basename(g.arquivo), itens: g.itens.length, segundos: Math.round((Date.now() - g.inicio) / 1000) } : { gravando: false }
  }

  return { iniciar, parar, estado }
}
