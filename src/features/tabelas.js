// Tabelas de campeões (Ranqueada, ARAM, URF e Arena) do OP.GG. Só vai para fora: modo, região e elo.
export const MODOS_TABELA = ['ranked', 'aram', 'urf', 'arena']
export const REGIOES = ['global', 'br', 'na', 'euw', 'kr']
export const ELOS = ['all', 'gold_plus', 'platinum_plus', 'emerald_plus', 'diamond_plus', 'master_plus']
const ROTA = { TOP: 'TOP', JUNGLE: 'JUNGLE', MID: 'MIDDLE', ADC: 'BOTTOM', SUPPORT: 'UTILITY' }

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const pct = (v) => (num(v) != null && v >= 0 && v <= 1 ? Math.round(v * 1000) / 10 : null)
const parte = (a, b) => (num(a) != null && b > 0 ? pct(a / b) : null)

// Uma linha por campeão e rota (só a Ranqueada tem rota).
export function traduzir(modo, dados) {
  const r = []
  for (const c of Array.isArray(dados) ? dados : []) {
    if (!Number.isInteger(c?.id) || c.id <= 0) continue
    const um = (s, rota) => {
      if (!s?.play) return
      const base = { id: c.id, rota, tier: num(s.tier_data?.tier ?? s.tier), posicao: num(s.tier_data?.rank ?? s.rank), jogos: s.play, escolha: pct(s.pick_rate), ban: pct(s.ban_rate) }
      if (modo === 'arena') r.push({ ...base, vitoria: parte(s.win, s.play), primeiro: parte(s.first_place, s.play), colocacao: s.total_place > 0 ? Math.round((s.total_place / s.play) * 100) / 100 : null })
      else r.push({ ...base, vitoria: pct(s.win_rate), kda: num(s.kda) == null ? null : Math.round(s.kda * 100) / 100 })
    }
    if (modo === 'ranked') for (const p of c.positions || []) { if (ROTA[p?.name]) um(p.stats, ROTA[p.name]) }
    else um(c.average_stats, '')
  }
  return r.sort((a, b) => (a.tier ?? 9) - (b.tier ?? 9) || (b.vitoria || 0) - (a.vitoria || 0))
}

export function criarTabelas({ buscar = fetch } = {}) {
  const cache = new Map()
  return async function tabela({ modo = 'ranked', regiao = 'global', elo = 'emerald_plus' } = {}) {
    if (!MODOS_TABELA.includes(modo) || !REGIOES.includes(regiao) || !ELOS.includes(elo)) throw new Error('filtro inválido')
    const endereco = `https://lol-api-champion.op.gg/api/${regiao}/champions/${modo}${modo === 'ranked' ? '?tier=' + elo : ''}`
    const c = cache.get(endereco)
    if (c && Date.now() - c.em < 60 * 60 * 1000) return c.promessa
    const promessa = (async () => {
      const r = await buscar(endereco, { redirect: 'error', signal: AbortSignal.timeout(15000), headers: { Accept: 'application/json' } })
      if (!r.ok) throw new Error(`o OP.GG respondeu ${r.status}`)
      const texto = await r.text()
      if (texto.length > 2 * 1024 * 1024) throw new Error('resposta do OP.GG grande demais')
      const j = JSON.parse(texto)
      return { versao: String(j.meta?.version || '').slice(0, 10), linhas: traduzir(modo, j.data) }
    })()
    cache.set(endereco, { em: Date.now(), promessa })
    promessa.catch(() => cache.delete(endereco))
    return promessa
  }
}
