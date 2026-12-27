// Perfil de jogador: o próprio (sem puuid) e o de outros. Só leitura e só quando a tela pede:
// nada fica guardado aqui, em disco ou em log, e nada consulta o LoL sozinho.
import { ErroUsuario } from './acoes.js'
import { puuidValido } from './posjogo.js'

const FASES_LIVRES = new Set(['Nenhuma', 'Lobby', 'Fila', 'FimDeJogo'])
const MAX_MAESTRIAS = 6

export function criarPerfil(lcu, estado) {
  function conferirFase() {
    const fase = estado.fotografia().find((e) => e.tipo === 'fase')?.dados?.fase || 'Nenhuma'
    if (!FASES_LIVRES.has(fase)) throw new ErroUsuario('O perfil não abre durante a seleção nem na partida.', 409)
  }

  function alvo(corpo) {
    const p = corpo?.puuid
    if (p === undefined || p === null) return null // o próprio jogador
    if (!puuidValido(p)) throw new ErroUsuario('Jogador inválido.', 400)
    return p.toLowerCase()
  }

  async function ler(caminho) {
    let r
    try { r = await lcu.pedir('GET', caminho) } catch { return { status: 0, dados: null } }
    return { status: r.status, dados: r.status >= 200 && r.status < 300 ? r.dados : null }
  }

  async function invocador(puuid) {
    const r = await ler(puuid ? `/lol-summoner/v2/summoners/puuid/${puuid}` : '/lol-summoner/v1/current-summoner')
    if (r.status === 404 && puuid) throw new ErroUsuario('Não achei esse jogador.', 404)
    if (!r.dados?.puuid) throw new ErroUsuario('Não consegui carregar o perfil agora.', 503)
    if (puuid && !r.dados.gameName) throw new ErroUsuario('Esse jogador está com o nome oculto.', 403)
    return r.dados
  }
  // Só mostra quem o LoL diz que é público; valor novo ou ausente conta como privado.
  const privado = (puuid, inv) => !!puuid && inv.privacy !== 'PUBLIC'

  function elo(rank, fila) {
    const e = rank.queueMap?.[fila]
    if (!e || !e.tier || e.tier === 'NONE') return null
    return { tier: e.tier, divisao: e.division && e.division !== 'NA' ? e.division : '', pdl: e.leaguePoints || 0, vitorias: e.wins || 0, derrotas: e.losses || 0 }
  }

  // O LoL só informa a honra da própria conta (conferido no LoL real em 24/12/2026: não há consulta por jogador).
  // checkpoint = etapa dentro do nível; -1 quando o nível não tem etapas.
  function honra(h) {
    if (!Number.isInteger(h?.honorLevel) || h.honorLevel < 0) return null
    return { nivel: h.honorLevel, etapa: Number.isInteger(h.checkpoint) && h.checkpoint > 0 ? h.checkpoint : 0 }
  }

  async function ver(corpo) {
    conferirFase()
    const puuid = alvo(corpo)
    const inv = await invocador(puuid)
    const base = {
      eu: !puuid, privado: privado(puuid, inv),
      nome: inv.gameName ? (inv.tagLine ? `${inv.gameName}#${inv.tagLine}` : inv.gameName) : inv.displayName || '',
      nivel: inv.summonerLevel || 0, iconeId: inv.profileIconId || 0,
    }
    if (base.privado) return base
    const [rank, maes, hon, capa] = await Promise.all([
      ler(puuid ? `/lol-ranked/v1/ranked-stats/${puuid}` : '/lol-ranked/v1/current-ranked-stats'),
      ler(puuid ? `/lol-champion-mastery/v1/${puuid}/champion-mastery` : '/lol-champion-mastery/v1/local-player/champion-mastery'),
      puuid ? null : ler('/lol-honor-v2/v1/profile'),
      // a arte que a pessoa escolheu para o fundo do perfil
      ler(puuid ? `/lol-summoner/v1/summoner-profile?puuid=${puuid}` : '/lol-summoner/v1/current-summoner/summoner-profile'),
    ])
    return {
      ...base,
      fundo: Number(capa.dados?.backgroundSkinId) || 0,
      maestriaTotal: Array.isArray(maes.dados) ? maes.dados.reduce((s, x) => s + (Number(x?.championLevel) || 0), 0) : null,
      // null = o LoL não respondeu (diferente de "sem elo" e "sem maestria")
      ranque: rank.dados ? { solo: elo(rank.dados, 'RANKED_SOLO_5x5'), flex: elo(rank.dados, 'RANKED_FLEX_SR') } : null,
      maestrias: Array.isArray(maes.dados)
        ? maes.dados.filter((m) => m?.championId > 0).sort((a, b) => (b.championPoints || 0) - (a.championPoints || 0)).slice(0, MAX_MAESTRIAS)
          .map((m) => ({ campeaoId: m.championId, nivel: m.championLevel || 0, pontos: m.championPoints || 0 }))
        : null,
      ...(hon && { honra: honra(hon.dados) }), // só no próprio perfil; null = o LoL não respondeu
    }
  }

  async function historico(corpo) {
    conferirFase()
    const puuid = alvo(corpo)
    if (puuid && privado(puuid, await invocador(puuid))) throw new ErroUsuario('Esse perfil é privado.', 403)
    try { return await estado.posJogo.historico(puuid) } catch { throw new ErroUsuario('Não consegui carregar as partidas agora.', 503) }
  }

  return { ver, historico }
}
