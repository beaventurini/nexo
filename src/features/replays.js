// Replays, destaques (clipes) e Clash. Quem baixa, grava e reproduz é o próprio LoL; aqui só se pede.
import { ErroUsuario } from './acoes.js'

const OCUPADO = new Set(['ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'])
const CONTEXTO = { componentType: 'replay-button_match-history' }

export function criarReplays(lcu, estado) {
  const ok = (r) => r && r.status >= 200 && r.status < 300
  const pedir = (m, c, corpo) => lcu.pedir(m, c, corpo).catch(() => null)
  async function ler(caminho, erro) {
    const r = await pedir('GET', caminho)
    if (!ok(r)) throw new ErroUsuario(erro, 503)
    return r.dados
  }
  function idDe(valor) {
    const id = Number(valor)
    if (!Number.isSafeInteger(id) || id <= 0) throw new ErroUsuario('Partida inválida.', 400)
    return id
  }
  function livre() {
    if (OCUPADO.has(estado.faseAtual())) throw new ErroUsuario('Não dá durante a seleção nem na partida.', 409)
  }

  // Situação do replay. Na primeira vez o LoL ainda não conhece a partida: apresenta a ele e pergunta de novo.
  async function situacao(id) {
    const caminho = `/lol-replays/v1/metadata/${id}`
    let r = await pedir('GET', caminho)
    if (r?.status === 404) {
      const g = await ler(`/lol-match-history/v1/games/${id}`, 'Não achei essa partida.')
      await pedir('POST', `/lol-replays/v2/metadata/${id}/create`, {
        gameVersion: g.gameVersion, gameType: g.gameType, queueId: g.queueId,
        gameEnd: Math.round((g.gameCreation || 0) + (g.gameDuration || 0) * 1000),
      })
      r = await pedir('GET', caminho)
    }
    if (!ok(r)) throw new ErroUsuario('O LoL não informou o replay agora.', 503)
    return { estado: r.dados.state, progresso: r.dados.downloadProgress || 0 }
  }

  async function acao(corpo, verbo, erro) {
    livre()
    const id = idDe(corpo?.gameId)
    await situacao(id)
    const r = await pedir('POST', `/lol-replays/v1/rofls/${id}/${verbo}`, CONTEXTO)
    if (!ok(r)) throw new ErroUsuario(erro, 503)
    return situacao(id)
  }

  return {
    async situacao(corpo) { return situacao(idDe(corpo?.gameId)) },
    baixar: (corpo) => acao(corpo, 'download', 'O LoL não conseguiu baixar esse replay.'),
    assistir: (corpo) => acao(corpo, 'watch', 'O LoL não conseguiu abrir esse replay.'),

    async destaques() {
      const lista = await ler('/lol-highlights/v1/highlights', 'Não consegui carregar os destaques agora.')
      return (Array.isArray(lista) ? lista : []).map((h) => ({ id: h.id, nome: h.name || 'Destaque', data: h.mtimeIso8601 || '', tamanho: h.fileSizeBytes || 0 }))
    },
    // O LoL abre a pasta com o clipe selecionado.
    async mostrarDestaque(corpo) {
      const id = Number(corpo?.id)
      if (!Number.isSafeInteger(id) || id < 0) throw new ErroUsuario('Destaque inválido.', 400)
      const r = await pedir('POST', `/lol-highlights/v1/file-browser/${id}`)
      if (!ok(r)) throw new ErroUsuario('Não consegui abrir a pasta desse destaque.', 503)
      return { ok: true }
    },

    // Só leitura: torneios marcados e a sua situação. Montar time e confirmar continua sendo no LoL.
    async clash() {
      const erro = 'Não consegui carregar o Clash agora.'
      const resumo = await ler('/lol-clash/v1/tournament-summary', erro)
      const torneios = []
      for (const s of Array.isArray(resumo) ? resumo.slice(0, 6) : []) {
        const r = await pedir('GET', `/lol-clash/v1/tournament/${Number(s.tournamentId)}`)
        if (ok(r)) torneios.push({ id: r.dados.id, inicio: r.dados.startTimeMs || 0, fim: r.dados.endTimeMs || 0, inscrito: !!s.rosterId && s.rosterId !== '0' })
      }
      const eu = await pedir('GET', '/lol-clash/v1/player')
      return {
        torneios: torneios.sort((a, b) => a.inicio - b.inicio),
        eu: ok(eu) ? { nivel: eu.dados.tier, banido: !!eu.dados.isClashBanned, ingressos: Object.values(eu.dados.tickets || {}).reduce((t, n) => t + (Number(n) || 0), 0) } : null,
      }
    },
  }
}
