// A votação pode abrir antes do placar. Só o LoL define quem é elegível.
import { obterConfig } from './config.js'
import { ErroUsuario } from './acoes.js'

const POS_JOGO = new Set(['WaitingForStats', 'PreEndOfGame', 'EndOfGame'])
const automatico = modo => ['amigos', 'aliados', 'todos'].includes(modo)

function escolher(jogadores, config) {
  if (config.modoHonra === 'amigos') {
    for (const id of config.amigosHonra) {
      const amigo = jogadores.find(j => j.puuid === id)
      if (amigo) return amigo
    }
    return null
  }
  const lista = jogadores.filter(j => j.aliado || config.modoHonra === 'todos')
  return lista[Math.floor(Math.random() * lista.length)]
}

export function criarHonra(lcu, estado) {
  let rodada = null, vigia = null, ocupado = false
  // A mesma votação pode reaparecer na reconexão ou demorar para atualizar após o envio.
  let jogo = null
  const ativo = r => r && r === rodada && lcu.conectado && POS_JOGO.has(estado.faseAtual())
  const parar = () => { clearInterval(vigia); vigia = null }

  async function ler(r) {
    if (!ativo(r)) return null
    const b = await lcu.obter('/lol-honor-v2/v1/ballot')
    if (!ativo(r) || !Number.isSafeInteger(b?.gameId) || b.gameId <= 0 || !Array.isArray(b.honoredPlayers)) return null
    const total = b.votePool?.votes ?? b.numVotes
    if (!Number.isInteger(total) || total <= 0 || !Array.isArray(b.eligibleAllies) || !Array.isArray(b.eligibleOpponents)) return null
    const [sessao, eu] = await Promise.all([lcu.obter('/lol-gameflow/v1/session'), lcu.obter('/lol-summoner/v1/current-summoner')])
    if (!ativo(r) || !eu?.puuid || !POS_JOGO.has(sessao?.phase)) return null
    const atual = sessao.gameData?.gameId || estado.fotografia().find(e => e.tipo === 'fimDeJogo')?.dados?.gameId
    if (atual && String(atual) !== String(b.gameId)) return null
    if (r.gameId && r.gameId !== b.gameId) return null
    r.gameId = b.gameId
    if (jogo?.id !== b.gameId) jogo = { id: b.gameId, enviados: new Set(), encerrado: false, tentativa: false }
    if (jogo.encerrado) return null
    const votados = new Set(jogo.enviados)
    for (const voto of b.honoredPlayers) {
      const id = voto?.recipientPuuid || voto?.puuid
      if (!id) return null
      votados.add(id)
    }
    const restantes = total - votados.size
    if (restantes <= 0) return null
    const jogadores = []
    const vistos = new Set([...votados, eu.puuid])
    for (const [lista, aliado] of [[b.eligibleAllies, true], [b.eligibleOpponents, false]]) {
      for (const j of lista) {
        if (j?.botPlayer || typeof j?.puuid !== 'string' || !j.puuid || vistos.has(j.puuid)) continue
        vistos.add(j.puuid)
        jogadores.push({ puuid: j.puuid, nome: j.summonerName || j.gameName || j.championName || '',
          campeaoId: j.championId || 0, aliado })
      }
    }
    if (!jogadores.length) return null
    return { gameId: b.gameId, jogadores, restantes: Math.min(restantes, jogadores.length),
      identificado: !!atual, jaVotou: votados.size > 0 }
  }

  async function consultar() {
    if (obterConfig().modoHonra !== 'manual' || ocupado) return null
    const v = await ler(rodada)
    return v && { gameId: v.gameId, jogadores: v.jogadores, restantes: v.restantes }
  }

  async function enviar(url, corpo) {
    const res = await lcu.pedir('POST', '/lol-honor/v1/' + url, corpo).catch(() => null)
    if (!res || !(res.status >= 200 && res.status < 300) || res.dados === false) {
      throw new ErroUsuario('O LoL não confirmou a honra. Confira no client completo.', 409)
    }
  }

  async function realizar(c, auto, concluir = false) {
    const r = rodada
    if (ocupado) throw new ErroUsuario('Aguarde a resposta do LoL.', 409)
    ocupado = true
    try {
      const v = await ler(r)
      const config = obterConfig()
      if (auto) {
        if (!v || !ativo(r) || !v.identificado || !automatico(config.modoHonra)) return
        if (jogo.tentativa || v.jaVotou) return parar()
        const alvo = escolher(v.jogadores, config)
        if (!alvo) return
        c = { gameId: v.gameId, puuid: alvo.puuid }
        jogo.tentativa = true // Mesmo com resposta perdida, nunca repetir um voto automático.
        parar()
      } else if (!v || !ativo(r) || c?.gameId !== v.gameId || config.modoHonra !== 'manual') {
        throw new ErroUsuario('Essa votação já terminou ou mudou.', 409)
      }
      const registro = jogo
      if (!concluir) {
        if (!v.jogadores.some(j => j.puuid === c.puuid)) throw new ErroUsuario('Esse jogador não pode receber honra.', 409)
        await enviar('honor', { honorType: 'HEART', recipientPuuid: c.puuid })
        registro.enviados.add(c.puuid)
      }
      if (auto || concluir || v.restantes <= 1) {
        registro.encerrado = true
        if (ativo(r)) await enviar('ballot')
        return null
      }
      return { gameId: v.gameId, restantes: v.restantes - 1, jogadores: v.jogadores.filter(j => j.puuid !== c.puuid) }
    } finally { ocupado = false }
  }

  function mudarFase(fase) {
    parar()
    if (!POS_JOGO.has(fase)) { rodada = null; return }
    rodada ??= {}
    if (!automatico(obterConfig().modoHonra)) return
    const fim = Date.now() + 90000
    const verificar = () => {
      if (Date.now() >= fim || !automatico(obterConfig().modoHonra)) return parar()
      if (!ocupado) realizar(null, true).catch(() => console.warn('[honra] Não foi possível confirmar a honra automática.'))
    }
    vigia = setInterval(verificar, 1500)
    vigia.unref()
    verificar()
  }

  return { mudarFase, consultar, votar: c => realizar(c, false), concluir: c => realizar(c, false, true) }
}
