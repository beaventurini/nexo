// Pós-jogo completo (todos os jogadores) e histórico de partidas.
// Duas fontes com o mesmo formato de saída (o do evento `fimDeJogo`):
//  - fim de jogo ao vivo: /lol-end-of-game/v1/eog-stats-block
//  - histórico:          /lol-match-history/v1/games/{gameId}
// Nomes: o pós-jogo oficial mostra o nome de todos, então aqui também.

import { mapaNomes, nomeParaHistorico } from './filas.js'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const VAZIO = /^[0-]+$/ // bots e jogadores escondidos vêm com o puuid zerado
export const puuidValido = (p) => typeof p === 'string' && UUID.test(p) && !VAZIO.test(p)

export function criarPosJogo(lcu) {
  let itens = null, aumentos = null, nomesFilas = null

  // Nome da fila (todas, inclusive as desligadas hoje); "Ferramenta de treino" para a 3140.
  async function nomeFila(filaId, modo) {
    if (!nomesFilas) {
      const q = await lcu.obter('/lol-game-queues/v1/queues')
      if (Array.isArray(q)) nomesFilas = mapaNomes(q)
    }
    return nomeParaHistorico(nomesFilas, filaId, modo)
  }

  async function catalogos() {
    if (!itens) {
      const l = await lcu.obter('/lol-game-data/assets/v1/items.json')
      if (Array.isArray(l)) itens = new Map(l.map((i) => [i.id, { id: i.id, nome: i.name || '', icone: i.iconPath || '' }]))
    }
    if (!aumentos) {
      const l = await lcu.obter('/lol-game-data/assets/v1/cherry-augments.json')
      if (Array.isArray(l)) aumentos = new Map(l.map((a) => [a.id, { id: a.id, nome: a.nameTRA || a.augmentNameId || '', icone: a.augmentSmallIconPath || '' }]))
    }
  }
  const item = (id) => (id > 0 ? itens?.get(id) || { id, nome: '', icone: '' } : null)
  const aumento = (id) => (id > 0 ? aumentos?.get(id) || { id, nome: '', icone: '' } : null)
  const n = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
  const nome = (o) => (o?.gameName ? (o.tagLine ? `${o.gameName}#${o.tagLine}` : o.gameName) : o?.summonerName || '')

  // puuid só de quem aparece com nome (para "Ver perfil"); bot ou nome oculto fica sem
  const puuidDe = (id, nomeDele) => (nomeDele && puuidValido(id) ? id : '')

  // Agrupa por equipe; na Arena (subteam) a equipe é o trio e a colocação vem por jogador.
  function montarTimes(jogadores, vitoriaPorTime) {
    const mapa = new Map()
    for (const j of jogadores) {
      if (!mapa.has(j._time)) mapa.set(j._time, { id: j._time, vitoria: null, colocacao: j._colocacao || null, rodadasVencidas: null, jogadores: [] })
      const t = mapa.get(j._time)
      if (j._colocacao && !t.colocacao) t.colocacao = j._colocacao
      if (j._vitoria !== null && j._vitoria !== undefined) t._vitoria = j._vitoria
      delete j._time; delete j._colocacao; delete j._vitoria
      t.jogadores.push(j)
    }
    const times = [...mapa.values()]
    // O próprio LoL diz quem venceu (stats.win); se não disser, usa a colocação (metade de cima) ou o time.
    for (const t of times) t.vitoria = t._vitoria !== undefined ? t._vitoria : t.colocacao ? t.colocacao <= Math.ceil(times.length / 2) : (vitoriaPorTime.get(t.id) ?? null)
    for (const t of times) delete t._vitoria
    times.sort((a, b) => (a.colocacao || 99) - (b.colocacao || 99) || a.id - b.id)
    return times
  }

  function meuResumo(base, times) {
    const eu = times.flatMap((t) => t.jogadores.map((j) => ({ j, t }))).find((x) => x.j.souEu)
    return {
      ...base,
      vitoria: eu ? eu.t.vitoria : null, colocacao: eu?.t.colocacao || null,
      campeaoId: eu?.j.campeaoId || 0, abates: eu?.j.abates || 0, mortes: eu?.j.mortes || 0, assistencias: eu?.j.assistencias || 0,
      itens: (eu?.j.itens || []).filter(Boolean).map((i) => i.id),
      times,
    }
  }

  // ---- histórico (formato match-history) ----
  async function deHistorico(g, meuPuuid) {
    await catalogos()
    const ident = new Map((g.participantIdentities || []).map((p) => [p.participantId, p.player || {}]))
    const arena = g.gameMode === 'CHERRY'
    const jogadores = (g.participants || []).map((p) => {
      const s = p.stats || {}, pl = ident.get(p.participantId) || {}
      return {
        _time: arena && s.playerSubteamId ? s.playerSubteamId : p.teamId,
        _colocacao: arena ? s.subteamPlacement || null : null, _vitoria: typeof s.win === 'boolean' ? s.win : null,
        nome: nome(pl), puuid: puuidDe(pl.puuid, nome(pl)), souEu: !!meuPuuid && pl.puuid === meuPuuid, campeaoId: p.championId || 0, nivel: n(s.champLevel),
        abates: n(s.kills), mortes: n(s.deaths), assistencias: n(s.assists),
        danoCampeoes: n(s.totalDamageDealtToChampions), danoRecebido: n(s.totalDamageTaken), danoMitigado: n(s.damageSelfMitigated),
        cura: n(s.totalHeal), escudos: n(s.totalDamageShieldedOnTeammates), ouro: n(s.goldEarned),
        farm: arena ? null : (s.totalMinionsKilled || 0) + (s.neutralMinionsKilled || 0),
        itens: [0, 1, 2, 3, 4, 5, 6].map((i) => item(s[`item${i}`])),
        aumentos: arena ? [1, 2, 3, 4, 5, 6].map((i) => aumento(s[`playerAugment${i}`])).filter(Boolean) : [],
      }
    })
    const vit = new Map((g.teams || []).map((t) => [t.teamId, t.win === 'Win']))
    return meuResumo({
      gameId: g.gameId, fila: g.queueId || 0, filaNome: await nomeFila(g.queueId || 0, g.gameMode), modo: g.gameMode || '', data: g.gameCreationDate || '',
      duracaoSegundos: g.gameDuration || 0, splash: '',
    }, montarTimes(jogadores, vit))
  }

  // ---- fim de jogo ao vivo (eog-stats-block) ----
  async function deEog(b) {
    await catalogos()
    const arena = b.gameMode === 'CHERRY'
    const vit = new Map()
    const jogadores = []
    for (const t of b.teams || []) {
      vit.set(t.teamId, !!t.isWinningTeam)
      for (const p of t.players || []) {
        const s = p.stats || {}
        const nomeDele = nome({ gameName: p.riotIdGameName || p.gameName, tagLine: p.riotIdTagLine || p.tagLine, summonerName: p.summonerName })
        jogadores.push({
          _time: arena && (s.PLAYER_SUBTEAM || p.playerSubteamId) ? (s.PLAYER_SUBTEAM || p.playerSubteamId) : t.teamId,
          _colocacao: arena ? s.PLAYER_SUBTEAM_PLACEMENT || p.subteamPlacement || null : null,
          nome: nomeDele, puuid: puuidDe(p.puuid, nomeDele),
          souEu: !!(b.localPlayer && p.puuid && p.puuid === b.localPlayer.puuid),
          campeaoId: p.championId || 0, nivel: n(s.LEVEL ?? p.level),
          abates: n(s.CHAMPIONS_KILLED), mortes: n(s.NUM_DEATHS), assistencias: n(s.ASSISTS),
          danoCampeoes: n(s.TOTAL_DAMAGE_DEALT_TO_CHAMPIONS), danoRecebido: n(s.TOTAL_DAMAGE_TAKEN), danoMitigado: n(s.TOTAL_DAMAGE_SELF_MITIGATED),
          cura: n(s.TOTAL_HEAL), escudos: n(s.TOTAL_DAMAGE_SHIELDED_ON_TEAMMATES), ouro: n(s.GOLD_EARNED),
          farm: arena ? null : (s.MINIONS_KILLED || 0) + (s.NEUTRAL_MINIONS_KILLED || 0),
          itens: (p.items || []).slice(0, 7).map(item),
          aumentos: arena ? [1, 2, 3, 4, 5, 6].map((i) => aumento(s[`PLAYER_AUGMENT_${i}`] ?? p[`playerAugment${i}`])).filter(Boolean) : [],
        })
      }
    }
    // Arena: o próprio jogador às vezes só vem em localPlayer.
    const res = meuResumo({
      gameId: b.gameId || 0, fila: b.queueId || b.queueType || 0, filaNome: await nomeFila(b.queueId || 0, b.gameMode),
      modo: b.gameMode || '', data: new Date().toISOString(),
      duracaoSegundos: b.gameLength || 0, splash: b.localPlayer?.skinSplashPath || '',
    }, montarTimes(jogadores, vit))
    if (!jogadores.some((j) => j.souEu) && b.localPlayer) {
      const st = b.localPlayer.stats || {}
      const col = st.PLAYER_SUBTEAM_PLACEMENT || 0
      Object.assign(res, { campeaoId: b.localPlayer.championId || 0, colocacao: col || null, vitoria: col ? col <= 4 : !!st.WIN,
        abates: st.CHAMPIONS_KILLED || 0, mortes: st.NUM_DEATHS || 0, assistencias: st.ASSISTS || 0,
        itens: (b.localPlayer.items || []).filter((x) => x > 0) })
    }
    return res
  }

  async function meuPuuid() { return (await lcu.obter('/lol-summoner/v1/current-summoner'))?.puuid || '' }

  // Falha é erro, nunca lista vazia: a tela precisa saber se deve tentar de novo.
  // Espera maior: a primeira consulta depois de abrir o LoL busca na internet (8,4 s medidos em 24/12).
  // Sem puuid = o próprio jogador. O puuid de outro já chega validado (perfil.js).
  async function historico(puuid) {
    const r = await lcu.pedir('GET', `/lol-match-history/v1/products/lol/${puuid || 'current-summoner'}/matches?begIndex=0&endIndex=20`, undefined, { timeout: 30000 })
    if (r.status < 200 || r.status >= 300 || !r.dados?.games) throw new Error(`histórico indisponível (${r.status})`)
    const jogos = Array.isArray(r.dados.games.games) ? r.dados.games.games : []
    if (jogos.length) { await nomeFila(0); await catalogos().catch(() => {}) }
    return jogos.map((g) => {
      const p = g.participants?.[0] || {}, s = p.stats || {} // na lista só vem o próprio jogador
      const arena = g.gameMode === 'CHERRY'
      return {
        gameId: g.gameId, modo: g.gameMode || '', fila: g.queueId || 0,
        filaNome: nomeParaHistorico(nomesFilas, g.queueId || 0, g.gameMode), data: g.gameCreationDate || '', duracaoSegundos: g.gameDuration || 0,
        campeaoId: p.championId || 0, vitoria: !!s.win,
        colocacao: arena ? s.subteamPlacement || null : null, abates: s.kills || 0, mortes: s.deaths || 0, assistencias: s.assists || 0,
        itens: [0, 1, 2, 3, 4, 5, 6].map((i) => item(s[`item${i}`])?.icone || ''), ouro: n(s.goldEarned),
        farm: arena ? null : (s.totalMinionsKilled || 0) + (s.neutralMinionsKilled || 0),
      }
    }).sort((a, b) => (b.data > a.data ? 1 : -1))
  }

  async function partida(gameId) {
    const g = await lcu.obter(`/lol-match-history/v1/games/${gameId}`)
    if (!g || !g.gameId) return null
    return deHistorico(g, await meuPuuid())
  }

  return { deEog, historico, partida }
}
