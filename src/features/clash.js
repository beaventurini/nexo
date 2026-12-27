// Clash, além dos próximos torneios (replays.js): histórico, vencedores e recompensas. Só leitura e só quando a aba abre.
// Formatos conferidos no LoL em 24/12/2026.
import { ErroUsuario } from './acoes.js'

const lista = (v) => (Array.isArray(v) ? v : [])
const texto = (t, max = 60) => String(t || '').trim().slice(0, max)
const MAX_VENCEDORES = 300

export function criarClash(lcu) {
  async function ler(caminho) {
    const r = await lcu.pedir('GET', caminho, undefined, { timeout: 30000 }).catch(() => null)
    if (!r || r.status !== 200 || !r.dados) throw new ErroUsuario('Não consegui carregar o Clash agora.', 503)
    return r.dados
  }
  // nome da copa vem como chave ("piltover"); a de temas do client não é pública: deixa legível
  const copa = (t) => {
    const limpo = (s) => texto(s).replace(/_/g, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/\b[a-z]/g, (c) => c.toUpperCase())
    return [limpo(t?.nameLocKey ?? t?.tournamentNameLocKey), limpo(t?.nameLocKeySecondary ?? t?.tournamentNameLocKeySecondary).replace(/^Day /, 'Dia ')].filter(Boolean).join(' · ')
  }
  const icone = (n) => (Number.isInteger(n) && n > 0 ? n : 0)

  return {
    // os times em que você jogou, do mais novo ao mais antigo
    async historico() {
      const [d, eu] = await Promise.all([ler('/lol-clash/v1/player/history'), ler('/lol-summoner/v1/current-summoner')])
      return lista(d).map((t) => {
        const jogos = lista(t.periodStats).flatMap((p) => lista(p.matchStats))
        const meu = t.playerStats?.[eu.summonerId]?.rawStatsSum || {}
        return {
          fim: Number(t.endTimeMs) || 0, copa: copa(t), tier: Number(t.tier) || 0, time: texto(t.rosterName), sigla: texto(t.rosterShortName, 6), logo: icone(t.rosterIconId),
          jogos: jogos.length, vitorias: jogos.filter((j) => j.win === true).length,
          chave: Number(lista(t.periodStats)[0]?.bracketSize) || 0,
          partidas: jogos.map((j) => ({ venceu: j.win === true, contra: texto(j.opponentShortName, 6), nos: Number(j.kills) || 0, eles: Number(j.opponentKills) || 0, minutos: Math.round((Number(j.durationMs) || 0) / 60000), campeao: Number(j.playerChampionIds?.[eu.summonerId]) || 0 })),
          abates: Number(meu.CHAMPIONS_KILLED) || 0, mortes: Number(meu.NUM_DEATHS) || 0, assistencias: Number(meu.ASSISTS) || 0,
        }
      }).sort((a, b) => b.fim - a.fim).slice(0, 60)
    },
    // as últimas copas para o seletor, e os vencedores da escolhida (sem id de jogador)
    async vencedores({ id } = {}) {
      const d = await ler('/lol-clash/v1/historyandwinners')
      const copas = lista(d.tournamentHistory).filter((t) => t?.id > 0).sort((a, b) => b.endTimeMs - a.endTimeMs).slice(0, 40).map((t) => ({ id: t.id, nome: copa(t), fim: Number(t.endTimeMs) || 0 }))
      const alvo = id === undefined ? d.tournamentWinners?.tournamentId || copas[0]?.id : id
      if (alvo && !copas.some((c) => c.id === alvo)) throw new ErroUsuario('Copa desconhecida.', 400)
      const w = !alvo ? null : d.tournamentWinners?.tournamentId === alvo ? d.tournamentWinners : await ler(`/lol-clash/v1/tournament/${alvo}/winners`)
      const times = lista(w?.winners).map((t) => ({ nome: texto(t.name), sigla: texto(t.shortName, 6), tier: Number(t.tier) || 0, logo: icone(t.logo), tempo: Math.round((Number(t.averageWinDuration) || 0) / 1000) }))
        .sort((a, b) => a.tier - b.tier || a.tempo - b.tempo)
      // são centenas: manda os mais rápidos de cada nível
      const porTier = new Map()
      return { copas, copa: alvo || 0, total: times.length, times: times.filter((t) => { const n = porTier.get(t.tier) || 0; porTier.set(t.tier, n + 1); return n < MAX_VENCEDORES / 4 }) }
    },
    async recompensas() {
      const inv = (t) => ler('/lol-inventory/v2/inventory/' + t).then(lista, () => [])
      const [pontos, trofeus, bandeiras, logos, artesT, artesB] = await Promise.all([
        ler('/lol-clash/v1/rewards').catch(() => null), inv('TOURNAMENT_TROPHY'), inv('TOURNAMENT_FLAG'), inv('TOURNAMENT_LOGO'),
        ler('/lol-game-data/assets/v1/summoner-trophies.json').catch(() => ({})), ler('/lol-game-data/assets/v1/summoner-banners.json').catch(() => ({})),
      ])
      const igual = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
      const legivel = (s) => texto(s).replace(/_/g, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2')
      const itens = []
      for (const t of trofeus.filter((x) => x.owned)) {
        const s = t.payload?.rewardSpec || {}
        const arte = lista(artesT.Trophies).filter((a) => igual(a.theme) === igual(s.theme)).sort((a, b) => Math.abs(a.bracket - s.bracket) - Math.abs(b.bracket - s.bracket))[0]
        itens.push({ tipo: 'trofeu', nome: `Troféu ${legivel(s.theme)}`.trim(), detalhe: [s.tier && `Nível ${s.tier}`, s.bracket && `chave de ${s.bracket} times`].filter(Boolean).join(' · '), imagem: arte?.profileIcon || '', data: texto(t.purchaseDate, 15) })
      }
      for (const b of bandeiras.filter((x) => x.owned)) {
        const s = b.payload?.rewardSpec || {}
        const arte = lista(artesB.BannerFlags).find((a) => igual(a.theme) === igual(s.theme) && String(a.level) === String(s.level))
        itens.push({ tipo: 'bandeira', nome: `Bandeira ${legivel(s.theme)}`.trim(), detalhe: s.level ? `${s.level}ª vitória no mesmo torneio` : '', imagem: arte?.inventoryIcon || '', data: texto(b.purchaseDate, 15) })
      }
      for (const l of logos.filter((x) => x.owned)) itens.push({ tipo: 'logo', nome: `Logo ${l.payload?.rewardSpec?.name || l.itemId}`, detalhe: '', imagem: '', logo: l.itemId, data: texto(l.purchaseDate, 15) })
      return { pontos: Number(pontos?.seasonVp) || 0, itens: itens.sort((a, b) => b.data.localeCompare(a.data)) }
    },
  }
}
