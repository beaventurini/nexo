// Perfil: elo, partidas, campeões por rota e histórico de PDL. Tudo vem do próprio LoL;
// o PDL ao longo do tempo é guardado só neste computador (o LoL não informa o passado).
import fs from 'node:fs'
import path from 'node:path'
import { ErroUsuario } from './acoes.js'
import { puuidValido } from './posjogo.js'

const lista = (v) => (Array.isArray(v) ? v : [])
const rotaDe = (t) => (t?.lane === 'BOTTOM' ? (/SUPPORT/.test(t.role || '') ? 'UTILITY' : 'BOTTOM') : ['TOP', 'JUNGLE', 'MIDDLE'].includes(t?.lane) ? t.lane : '')
const FILAS = { 420: 'Solo/Duo', 440: 'Flex', 450: 'ARAM', 400: 'Normal', 430: 'Normal', 480: 'Normal rápida', 490: 'Normal rápida', 1700: 'Arena', 1750: 'Arena', 2400: 'ARAM: Desordem', 900: 'URF', 1900: 'URF' }

export function resumirPartida(g) {
  const p = g.participants?.[0] || {}, s = p.stats || {}, min = Math.max(1, (g.gameDuration || 0) / 60)
  const farm = (s.totalMinionsKilled || 0) + (s.neutralMinionsKilled || 0)
  const j = {
    gameId: g.gameId, fila: g.queueId || 0, filaNome: FILAS[g.queueId] || (g.gameMode === 'KIWI' ? 'ARAM: Desordem' : g.gameMode === 'CLASSIC' ? 'Summoner’s Rift' : g.gameMode || ''), data: g.gameCreationDate || '', minutos: Math.round(min),
    campeaoId: p.championId || 0, colocacao: g.gameMode === 'CHERRY' ? s.subteamPlacement || 0 : 0, itens: [0, 1, 2, 3, 4, 5, 6].map((i) => s[`item${i}`]).filter((x) => x > 0), rota: g.gameMode === 'CLASSIC' ? rotaDe(p.timeline) : '', vitoria: !!s.win,
    abates: s.kills || 0, mortes: s.deaths || 0, assistencias: s.assists || 0,
    dpm: Math.round((s.totalDamageDealtToChampions || 0) / min), opm: Math.round((s.goldEarned || 0) / min), cspm: Math.round((farm / min) * 10) / 10, visao: s.visionScore || 0,
    farm, dano: s.totalDamageDealtToChampions || 0, ouro: s.goldEarned || 0, colocadas: s.wardsPlaced || 0, abatidas: s.wardsKilled || 0,
  }
  j.marcas = [
    s.pentaKills > 0 ? 'Pentakill' : s.quadraKills > 0 ? 'Quadrakill' : s.tripleKills > 0 ? 'Triplekill' : '',
    j.mortes === 0 && j.abates + j.assistencias >= 5 ? 'Sem mortes' : '',
    j.dpm >= 1000 ? 'Muito dano' : '', j.opm >= 500 ? 'Muito ouro' : '', j.cspm >= 8 ? 'Bom farm' : '', j.visao >= 2 * min ? 'Boa visão' : '',
  ].filter(Boolean)
  return j
}

// Campeões jogados, separados por rota (ou pelo modo, quando não há rota). Remakes (até 3 min) não contam.
export function campeoesPorRota(partidas) {
  const rotas = new Map()
  for (const j of partidas) {
    if (j.minutos <= 3) continue
    const chave = j.rota || 'OUTROS'
    if (!rotas.has(chave)) rotas.set(chave, new Map())
    const m = rotas.get(chave)
    const c = m.get(j.campeaoId) || { id: j.campeaoId, v: 0, d: 0, a: 0, m: 0, s: 0 }
    j.vitoria ? c.v++ : c.d++
    c.a += j.abates; c.m += j.mortes; c.s += j.assistencias
    m.set(j.campeaoId, c)
  }
  return [...rotas].map(([rota, m]) => ({ rota, campeoes: [...m.values()].map((c) => ({ id: c.id, vitorias: c.v, derrotas: c.d, kda: Math.round(((c.a + c.s) / Math.max(1, c.m)) * 10) / 10 })).sort((a, b) => b.vitorias + b.derrotas - (a.vitorias + a.derrotas)) }))
    .sort((a, b) => b.campeoes.reduce((n, c) => n + c.vitorias + c.derrotas, 0) - a.campeoes.reduce((n, c) => n + c.vitorias + c.derrotas, 0))
}

// O LoL só entrega as 100 partidas mais recentes. Guardando as novas, a temporada vai se completando aqui.
export function juntarPartidas(guardadas, novas, limite = 1500) {
  const m = new Map(lista(guardadas).map((j) => [j.gameId, j]))
  for (const j of novas) m.set(j.gameId, j)
  return [...m.values()].sort((a, b) => (b.data > a.data ? 1 : -1)).slice(0, limite)
}

// Elo como número (cada divisão vale 1), para tirar a média.
const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER']
const DIVISOES = ['IV', 'III', 'II', 'I']
export function mediaDeElo(elos) {
  const l = elos.map((e) => { const t = TIERS.indexOf(e?.tier); return t < 0 ? null : t >= 7 ? 28 + (t - 7) : t * 4 + Math.max(0, DIVISOES.indexOf(e.division)) }).filter((v) => v != null)
  if (!l.length) return null
  const v = Math.round(l.reduce((a, b) => a + b, 0) / l.length)
  return { tier: v >= 28 ? TIERS[Math.min(9, v - 21)] : TIERS[Math.floor(v / 4)], divisao: v >= 28 ? '' : DIVISOES[v % 4], jogadores: l.length }
}

export function criarMeuPerfil(lcu, { pasta }) {
  const arquivoDe = (puuid) => path.join(pasta, `partidas-${puuid}.json`)
  function guardar(puuid, novas) {
    let antes = []
    try { antes = JSON.parse(fs.readFileSync(arquivoDe(puuid), 'utf8')) } catch {}
    const todas = juntarPartidas(antes, novas)
    fs.mkdirSync(pasta, { recursive: true })
    fs.writeFileSync(arquivoDe(puuid), JSON.stringify(todas))
    return todas
  }
  const ARQ = path.join(pasta, 'pdl.json')
  const lerPdl = () => { try { return lista(JSON.parse(fs.readFileSync(ARQ, 'utf8'))) } catch { return [] } }

  async function ler(caminho, opcoes) {
    const r = await lcu.pedir('GET', caminho, undefined, opcoes).catch(() => null)
    return r && r.status >= 200 && r.status < 300 ? r.dados : null
  }
  const elos = (rank) => ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR'].map((fila) => {
    const e = rank?.queueMap?.[fila]
    return e?.tier && e.tier !== 'NONE' ? { fila: fila === 'RANKED_SOLO_5x5' ? 'Solo/Duo' : 'Flex', tier: e.tier, divisao: e.division && e.division !== 'NA' ? e.division : '', pdl: e.leaguePoints || 0, vitorias: e.wins || 0, derrotas: e.losses || 0 } : null
  }).filter(Boolean)

  // Anota o elo da própria conta quando muda.
  async function anotarPdl() {
    const eu = await ler('/lol-summoner/v1/current-summoner')
    if (!eu?.puuid || !puuidValido(eu.puuid)) return
    const h = await ler('/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=99', { timeout: 30000 })
    if (h?.games?.games) guardar(eu.puuid, lista(h.games.games).map(resumirPartida))
    const todos = lerPdl()
    let mudou = false
    for (const e of elos(await ler('/lol-ranked/v1/current-ranked-stats'))) {
      const antes = todos.filter((x) => x.conta === eu.puuid && x.fila === e.fila).pop()
      if (antes && antes.tier === e.tier && antes.divisao === e.divisao && antes.pdl === e.pdl && antes.vitorias === e.vitorias) continue
      todos.push({ conta: eu.puuid, em: Date.now(), ...e }); mudou = true
    }
    if (!mudou) return
    fs.mkdirSync(pasta, { recursive: true })
    fs.writeFileSync(ARQ, JSON.stringify(todos.slice(-1000)))
  }

  // Sem nome = a própria conta. Com nome = "Nome#TAG" de outro jogador (só perfil público).
  async function ver({ nome = '' } = {}) {
    let inv
    if (nome) {
      if (!/^[^#]{3,16}#[^#]{2,5}$/u.test(String(nome).trim())) throw new ErroUsuario('Escreva o nome como Nome#TAG.', 400)
      inv = await ler('/lol-summoner/v1/summoners?name=' + encodeURIComponent(String(nome).trim()))
      if (!inv?.puuid || !puuidValido(inv.puuid)) throw new ErroUsuario('Não achei esse jogador.', 404)
    } else {
      inv = await ler('/lol-summoner/v1/current-summoner')
      if (!inv?.puuid) throw new ErroUsuario('Abra o LoL para ver o perfil.', 503)
    }
    const eu = !nome
    const base = { eu, nome: inv.gameName ? `${inv.gameName}#${inv.tagLine || ''}` : '', nivel: inv.summonerLevel || 0 }
    if (!eu && inv.privacy !== 'PUBLIC') return { ...base, privado: true, elos: [], partidas: [], rotas: [], pdl: [] }
    if (eu) await anotarPdl()
    const [rank, hist] = await Promise.all([
      ler(eu ? '/lol-ranked/v1/current-ranked-stats' : `/lol-ranked/v1/ranked-stats/${inv.puuid}`),
      ler(`/lol-match-history/v1/products/lol/${eu ? 'current-summoner' : inv.puuid}/matches?begIndex=0&endIndex=99`, { timeout: 30000 }),
    ])
    const icones = new Map(lista(await ler('/lol-game-data/assets/v1/items.json', { timeout: 20000 })).map((x) => [x.id, x.iconPath || '']))
    const novas = lista(hist?.games?.games).map(resumirPartida)
    const partidas = (eu && puuidValido(inv.puuid) ? guardar(inv.puuid, novas) : novas).map((j) => ({ ...j, itens: j.itens.map((i) => icones.get(i)).filter(Boolean) })).sort((a, b) => (b.data > a.data ? 1 : -1))
    const passado = [['RANKED_SOLO_5x5', 'Solo/Duo'], ['RANKED_FLEX_SR', 'Flex']].map(([chave, fila]) => {
      const e = rank?.queueMap?.[chave], tem = (t) => (t && t !== 'NONE' ? t : '')
      return { fila, anterior: tem(e?.previousSeasonEndTier), anteriorDivisao: e?.previousSeasonEndDivision || '', maior: tem(e?.highestTier), maiorDivisao: e?.highestDivision || '' }
    }).filter((x) => x.anterior || x.maior)
    return { passado, ...base, privado: false, semHistorico: !hist, elos: elos(rank), partidas, rotas: campeoesPorRota(partidas), pdl: eu ? lerPdl().filter((x) => x.conta === inv.puuid).map(({ conta, ...x }) => x).slice(-60) : [] }
  }

  // Elo médio de quem jogou contra você nas últimas 10 ranqueadas solo. Demora, então só quando a tela pede.
  let inimigosDe = null
  async function inimigos() {
    const eu = await ler('/lol-summoner/v1/current-summoner')
    const h = eu && await ler('/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=99', { timeout: 30000 })
    const jogos = lista(h?.games?.games).filter((g) => g.queueId === 420).sort((a, b) => (b.gameCreation || 0) - (a.gameCreation || 0)).slice(0, 10)
    if (!jogos.length) return { media: null, partidas: 0 }
    if (inimigosDe?.chave === jogos[0].gameId) return inimigosDe.valor
    const elosVistos = []
    for (const j of jogos) {
      const g = await ler(`/lol-match-history/v1/games/${j.gameId}`, { timeout: 30000 })
      const puuidDe = new Map(lista(g?.participantIdentities).map((p) => [p.participantId, p.player?.puuid]))
      const meu = lista(g?.participants).find((p) => puuidDe.get(p.participantId) === eu.puuid)
      if (!meu) continue
      const deles = lista(g.participants).filter((p) => p.teamId !== meu.teamId).map((p) => puuidDe.get(p.participantId)).filter(puuidValido)
      const r = await Promise.all(deles.map((p) => ler(`/lol-ranked/v1/ranked-stats/${p}`)))
      elosVistos.push(...r.map((x) => x?.queueMap?.RANKED_SOLO_5x5).filter(Boolean))
    }
    const valor = { media: mediaDeElo(elosVistos), partidas: jogos.length }
    inimigosDe = { chave: jogos[0].gameId, valor }
    return valor
  }

  // Desafios da própria conta: nível geral, categorias e os concluídos mais raros.
  async function desafios() {
    const [resumo, todos] = await Promise.all([ler('/lol-challenges/v1/summary-player-data/local-player'), ler('/lol-challenges/v1/challenges/local-player')])
    if (!resumo) return { nivel: '', categorias: [], raros: [] }
    const texto = (v) => String(v || '').slice(0, 120)
    return {
      nivel: texto(resumo.overallChallengeLevel), top: Number(resumo.positionPercentile) || 0,
      categorias: lista(resumo.categoryProgress).map((c) => ({ categoria: texto(c.category), nivel: texto(c.level), atual: c.current || 0, max: c.max || 0, top: Number(c.positionPercentile) || 0 })),
      raros: Object.values(todos || {}).filter((c) => c.currentLevel && c.currentLevel !== 'NONE' && !c.isCapstone && c.category !== 'LEGACY' && c.percentile > 0)
        .sort((a, b) => a.percentile - b.percentile).slice(0, 12)
        .map((c) => ({ nome: texto(c.name), descricao: texto(c.description), nivel: texto(c.currentLevel), top: c.percentile, em: c.currentLevelAchievedTime || 0 })),
    }
  }

  return { ver, anotarPdl, inimigos, desafios }
}
