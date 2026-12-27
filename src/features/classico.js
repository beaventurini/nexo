// League Classic: nível, saldo, campeões, runas e as páginas de runas da conta. Só leitura; trocar e comprar runas é no LoL.
// Conferido no LoL em 24/12/2026: as páginas ficam no equipamento da conta (loadouts), em casas RUNE_PAGE_n_{RED|YELLOW|BLUE|QUINT}_i,
// e o catálogo de runas em jade-perks.json. Os campeões do modo têm id 60000 + id do campeão.
import { ErroUsuario } from './acoes.js'

const DADOS = '/lol-game-data/assets/v1/'
const lista = (v) => (Array.isArray(v) ? v : [])
export const TIPOS_RUNA = { kMark: ['RED', 'JADE_RUNE_MARK'], kSeal: ['YELLOW', 'JADE_RUNE_SEAL'], kGlyph: ['BLUE', 'JADE_RUNE_GLYPH'], kQuintessence: ['QUINT', 'JADE_RUNE_QUINTESSENCE'] }

export function lerPaginas(loadout) {
  const paginas = new Map()
  for (const [k, v] of Object.entries(loadout || {})) {
    const m = /^RUNE_PAGE_(\d+)_(RED|YELLOW|BLUE|QUINT)_(\d+)$/.exec(k)
    if (!m) continue
    const n = Number(m[1])
    if (!paginas.has(n)) paginas.set(n, { n, casas: { RED: [], YELLOW: [], BLUE: [], QUINT: [] } })
    paginas.get(n).casas[m[2]][Number(m[3]) - 1] = Number(v?.itemId) || 0
  }
  const ativa = Number(loadout?.ACTIVE_RUNE_PAGE?.itemId) || 1
  return [...paginas.values()].sort((a, b) => a.n - b.n).map((p) => ({ ...p, ativa: p.n === ativa }))
}

export function criarClassico(lcu) {
  async function ler(caminho) {
    const r = await lcu.pedir('GET', caminho, undefined, { timeout: 20000 }).catch(() => null)
    if (!r || r.status !== 200 || r.dados == null) throw new ErroUsuario('Não consegui carregar o Classic agora.', 503)
    return r.dados
  }
  const talvez = (caminho) => ler(caminho).catch(() => null)

  return {
    async resumo() {
      const [eventos, moedas] = await Promise.all([talvez('/lol-event-hub/v1/events'), talvez('/lol-inventory/v1/wallet?currencyTypes=%5B%22lol_jade_ip%22%5D')])
      // o nível de jogador do Classic é uma trilha à parte, sem data para acabar
      const nivel = lista(eventos).find((e) => e.eventInfo?.eventType === 'kActivityCenterMilestones' && /n[íi]vel|level/i.test(e.eventInfo.eventName || ''))
      const p = nivel && await talvez(`/lol-event-hub/v1/events/${encodeURIComponent(nivel.eventId)}/reward-track/progress`)
      const passe = lista(eventos).find((e) => e.eventInfo?.eventType === 'kDemaciaPass')
      return {
        nivel: p ? { agora: p.level || 0, xp: p.currentLevelXP || 0, total: p.totalLevelXP || 0 } : null, ip: moedas?.lol_jade_ip ?? null,
        passe: passe ? { id: passe.eventId, nome: passe.eventInfo.eventName, fim: passe.eventInfo.endDate } : null,
      }
    },
    async campeoes() {
      const [dados, resumo, meus] = await Promise.all([ler(DADOS + 'jade-champions.json'), ler(DADOS + 'champion-summary.json'), talvez('/lol-champions/v1/owned-champions-minimal')])
      const porId = new Map(resumo.map((c) => [c.id, c])), tenho = new Map(lista(meus).map((c) => [c.id, c]))
      const ids = [...new Set(lista(dados).flatMap((x) => lista(x.mChampions)).map((x) => Number(x?.value?.championId)))]
      return ids.filter((id) => porId.has(id)).map((id) => {
        const c = porId.get(id), m = tenho.get(id)
        return { id, nome: c.name, imagem: c.squarePortraitPath, funcoes: c.roles || [], tem: !!m?.ownership?.owned, gratis: !!m?.freeToPlay }
      }).sort((a, b) => a.nome.localeCompare(b.nome))
    },
    async runas() {
      const tipos = Object.entries(TIPOS_RUNA)
      const [perks, conta, ...inv] = await Promise.all([ler(DADOS + 'jade-perks.json'), ler('/lol-loadouts/v4/loadouts/scope/account'), ...tipos.map(([, [, t]]) => talvez('/lol-inventory/v2/inventory/' + t))])
      const tenho = new Set(inv.flatMap(lista).filter((x) => x.owned).map((x) => x.itemId))
      return {
        paginas: lerPaginas(lista(conta)[0]?.loadout),
        runas: lista(perks).filter((p) => TIPOS_RUNA[p.type]).map((p) => ({
          id: p.itemId, casa: TIPOS_RUNA[p.type][0], nome: p.title || '', dica: p.tooltip || '', imagem: p.iconPath || '', vazia: !p.stats || !Object.keys(p.stats).length || /vazia/i.test(p.title || ''),
          stats: p.stats || {}, porNivel: !!p.isPerLevel, tem: tenho.has(p.itemId),
        })),
      }
    },
  }
}
