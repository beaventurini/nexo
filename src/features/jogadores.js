// Análise dos jogadores no carregamento da partida (aba Partida).
// Só depois que a seleção acaba: durante os picks a Riot não permite identificar os outros jogadores.
// Tudo vem do próprio LoL. Fica só na memória, só durante a partida; nada vai para log, disco ou internet.
// Quem tem perfil privado ou nome oculto continua assim: aparece só o campeão.
import { puuidValido } from './posjogo.js'

const EM_JOGO = ['GameStart', 'InProgress', 'Reconnect']
const JUNTOS = 3 // pedidos de histórico ao mesmo tempo: o LoL demora na primeira vez, e o jogo está carregando
const ESPERA_HISTORICO = 30 * 1000
const inteiro = (v) => (Number.isInteger(v) && v >= 0 ? v : 0)

// O LoL esconde as derrotas dos outros jogadores (manda 0): sem elas não dá para calcular a taxa, então vira null.
export function elo(rank, eu = false) {
  const de = (fila) => { const e = rank?.queueMap?.[fila]; return e?.tier && e.tier !== 'NONE' ? { fila, tier: String(e.tier).slice(0, 20), divisao: /^(I|II|III|IV)$/.test(e.division) ? e.division : '', pdl: inteiro(e.leaguePoints), vitorias: inteiro(e.wins), derrotas: eu || inteiro(e.losses) > 0 ? inteiro(e.losses) : null } : null }
  const solo = de('RANKED_SOLO_5x5'), flex = de('RANKED_FLEX_SR')
  return solo ? { ...solo, nome: 'Solo/Duo' } : flex ? { ...flex, nome: 'Flex' } : null
}

// Resumo das últimas partidas (sem as refeitas): vitórias, KDA, sequência e como vai com este campeão.
export function resumo(historico, campeaoId) {
  const lista = historico?.games?.games
  if (!Array.isArray(lista)) return null
  const jogos = lista.filter((g) => g?.participants?.[0]?.stats && inteiro(g.gameDuration) >= 300)
    .sort((a, b) => (b.gameCreation || 0) - (a.gameCreation || 0)).slice(0, 20)
    .map((g) => { const p = g.participants[0], s = p.stats; return { venceu: s.win === true, campeao: p.championId, a: inteiro(s.kills), m: inteiro(s.deaths), as: inteiro(s.assists) } })
  const soma = (k) => jogos.reduce((t, j) => t + j[k], 0)
  let sequencia = 0
  while (sequencia < jogos.length && jogos[sequencia].venceu === jogos[0].venceu) sequencia++
  const dele = jogos.filter((j) => j.campeao === campeaoId)
  return {
    jogos: jogos.length, vitorias: jogos.filter((j) => j.venceu).length,
    kda: jogos.length ? Math.round(((soma('a') + soma('as')) / Math.max(1, soma('m'))) * 10) / 10 : null,
    sequencia: jogos.length ? (jogos[0].venceu ? sequencia : -sequencia) : 0,
    campeao: { jogos: dele.length, vitorias: dele.filter((j) => j.venceu).length },
  }
}

const ROTAS = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
const rotaDe = (t) => (t?.lane === 'BOTTOM' ? (/SUPPORT/.test(t.role || '') ? 'UTILITY' : 'BOTTOM') : ['TOP', 'JUNGLE', 'MIDDLE'].includes(t?.lane) ? t.lane : '')

// O que vai nos cartões: rota principal, últimas 12 h e 30 dias, médias com o campeão e farm/visão.
export function detalhes(historico, campeaoId, agora = Date.now()) {
  const lista = historico?.games?.games
  if (!Array.isArray(lista)) return null
  const jogos = lista.filter((g) => g?.participants?.[0]?.stats && inteiro(g.gameDuration) >= 300).sort((a, b) => (b.gameCreation || 0) - (a.gameCreation || 0))
  const venceu = (g) => g.participants[0].stats.win === true
  const desde = (horas) => { const l = jogos.filter((g) => agora - (g.gameCreation || 0) <= horas * 3600e3); return { jogos: l.length, vitorias: l.filter(venceu).length } }
  const media = (l, fn) => (l.length ? Math.round((l.reduce((n, g) => n + fn(g.participants[0].stats, g), 0) / l.length) * 10) / 10 : null)
  const contagem = new Map()
  for (const g of jogos) { const r = g.gameMode === 'CLASSIC' ? rotaDe(g.participants[0].timeline) : ''; if (r) contagem.set(r, (contagem.get(r) || 0) + 1) }
  const rift = jogos.filter((g) => g.gameMode === 'CLASSIC' && rotaDe(g.participants[0].timeline) !== 'UTILITY')
  const dele = jogos.filter((g) => g.participants[0].championId === campeaoId)
  return {
    rota: [...contagem].sort((a, b) => b[1] - a[1])[0]?.[0] || '', horas12: desde(12), dias30: desde(30 * 24),
    com: { abates: media(dele, (s) => inteiro(s.kills)), mortes: media(dele, (s) => inteiro(s.deaths)), assistencias: media(dele, (s) => inteiro(s.assists)) },
    media: { abates: media(jogos, (s) => inteiro(s.kills)), mortes: media(jogos, (s) => inteiro(s.deaths)), assistencias: media(jogos, (s) => inteiro(s.assists)),
      farm: media(rift, (s, g) => (inteiro(s.totalMinionsKilled) + inteiro(s.neutralMinionsKilled)) / (g.gameDuration / 60)),
      visao: media(jogos.filter((g) => g.gameMode === 'CLASSIC'), (s, g) => inteiro(s.visionScore) / (g.gameDuration / 60)) },
  }
}

export function criarJogadores(lcu) {
  let partida = null // { id, lista, pronto }

  const ler = (p) => lcu.obter(p).catch(() => null)
  const historico = (puuid) => lcu.pedir('GET', `/lol-match-history/v1/products/lol/${puuid}/matches?begIndex=0&endIndex=39`, undefined, { timeout: ESPERA_HISTORICO }).then((r) => (r.status === 200 ? r.dados : null), () => null)

  async function carregar(minha, alvos) {
    const publicos = []
    await Promise.all(alvos.map(async ({ puuid, ficha }) => {
      const inv = puuidValido(puuid) ? await ler(`/lol-summoner/v2/summoners/puuid/${puuid}`) : null
      if (!inv?.gameName) { ficha.oculto = true; ficha.carregando = false; return }
      ficha.nome = String(inv.gameName).slice(0, 40); ficha.nivel = inteiro(inv.summonerLevel)
      if (!ficha.eu && inv.privacy !== 'PUBLIC') { ficha.privado = true; ficha.carregando = false; return }
      publicos.push({ puuid, ficha })
      const [rank, maes] = await Promise.all([ler(`/lol-ranked/v1/ranked-stats/${puuid}`), ler(`/lol-champion-mastery/v1/${puuid}/champion-mastery`)])
      ficha.elo = rank ? elo(rank, ficha.eu) : undefined // undefined = o LoL não respondeu; null = sem elo
      if (Array.isArray(maes)) { const m = maes.find((x) => x?.championId === ficha.id); ficha.maestria = { nivel: inteiro(m?.championLevel), pontos: inteiro(m?.championPoints) } }
    }))
    await Promise.all(Array.from({ length: JUNTOS }, async () => {
      while (publicos.length && partida === minha) {
        const { puuid, ficha } = publicos.shift()
        const h = await historico(puuid)
        ficha.recentes = resumo(h, ficha.id)
        ficha.detalhes = detalhes(h, ficha.id)
        ficha.carregando = false
      }
    }))
    minha.pronto = true
  }

  // Responde na hora com o que já chegou; a janela pergunta de novo até ficar pronto.
  async function ver() {
    const s = lcu.conectado ? await ler('/lol-gameflow/v1/session') : null
    if (!EM_JOGO.includes(s?.phase)) { partida = null; return { pronto: true, meu: [], inimigo: [] } }
    const g = s.gameData || {}, id = g.gameId || 0
    if (!partida || partida.id !== id) {
      const minha = partida = { id, pronto: false, meu: [], inimigo: [] }
      const eu = (await ler('/lol-summoner/v1/current-summoner'))?.puuid
      const escolhas = Array.isArray(g.playerChampionSelections) ? g.playerChampionSelections : []
      const alvos = []
      const time = (l) => (Array.isArray(l) ? l : []).slice(0, 8).map((m) => {
        const ficha = { id: inteiro(m.championId) || inteiro(escolhas.find((x) => x.puuid && x.puuid === m.puuid)?.championId), eu: !!eu && m.puuid === eu, rota: ROTAS.includes(String(m.selectedPosition || '').toUpperCase()) ? String(m.selectedPosition).toUpperCase() : '', carregando: true }
        alvos.push({ puuid: m.puuid, ficha })
        return ficha
      })
      let um = time(g.teamOne), dois = time(g.teamTwo)
      if (dois.some((f) => f.eu)) [um, dois] = [dois, um]
      minha.meu = um; minha.inimigo = dois
      carregar(minha, alvos).catch(() => { minha.pronto = true })
    }
    const { pronto, meu, inimigo } = partida
    return { pronto, meu, inimigo }
  }

  return { ver }
}
