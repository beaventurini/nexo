// Tier das cartas (aprimoramentos) do ARAM: Desordem para um campeão, no OP.GG.
// O serviço para programas (lol_list_aram_augments) só devolve do tier 3 para baixo: as MELHORES ficam de fora
// (conferido em 24/12/2026). A página pública do site tem todas, então ela vem primeiro; o serviço é a reserva.
// Para fora vai só o nome do campeão. Da página só saem números e textos limpos.
import { chamarOpgg } from './builds.js'

export const LETRAS = 'SABCDE' // 0 a 5, como no desenho do site
const MAX_PAGINA = 3 * 1024 * 1024
const limpo = (t, max) => String(t || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const tierValido = (t) => Number.isInteger(t) && t >= 0 && t <= 5
const numero = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

// A página traz os dados num texto JSON dentro de outro: {\"id\":1026,\"tier\":1,\"performance\":89.5,...}
export function lerPagina(html) {
  const cartas = new Map()
  for (const m of String(html).matchAll(/\{\\"id\\":(\d{1,6}),\\"tier\\":(\d),\\"performance\\":(-?[\d.]{1,12}),\\"popular\\":(-?[\d.]{1,12})(?:,\\"name\\":(?:null|\\"((?:(?!\\").){0,120})\\"))?((?:(?!\{\\"id\\").){0,3000})/g)) {
    const id = Number(m[1]), tier = Number(m[2])
    if (cartas.has(id) || !tierValido(tier)) continue
    const texto = (s) => { try { return limpo(JSON.parse('"' + JSON.parse('"' + s + '"') + '"'), 300) } catch { return '' } }
    const desc = /\\"desc\\":\\"((?:(?!\\"[,}]).){0,1200})\\"[,}]/.exec(m[6])
    cartas.set(id, { id, tier, nota: numero(Number(m[3])), uso: numero(Number(m[4])), nome: texto(m[5] || '').slice(0, 60), descricao: desc ? texto(desc[1]) : '' })
  }
  return [...cartas.values()]
}

async function daPagina(apelido) {
  if (!/^[a-z0-9]{2,30}$/.test(apelido)) throw new Error('campeão sem nome interno')
  const base = /^http:\/\/127\.0\.0\.1:\d+\//.test(process.env.NEXO_TESTE_OPGG_SITE || '') ? process.env.NEXO_TESTE_OPGG_SITE : 'https://op.gg/'
  const r = await fetch(`${base}pt/lol/modes/aram-mayhem/${apelido}/augments`, { redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Accept: 'text/html' } })
  if (!r.ok) throw new Error(`a página do OP.GG respondeu ${r.status}`)
  const html = await r.text()
  if (html.length > MAX_PAGINA) throw new Error('página do OP.GG grande demais')
  const l = lerPagina(html)
  if (l.length < 20 || !l.some((c) => c.tier <= 2)) throw new Error('página do OP.GG em formato desconhecido')
  return l
}
async function doServico(id) {
  const campo = (o, n) => (o instanceof Map ? o.get(n) : undefined)
  const l = campo(campo(await chamarOpgg('lol_list_aram_augments', { champion_id: id, lang: 'pt_BR', desired_output_fields: ['data.augments[].{id,name,desc,tier,performance,popular}'] }), 'data'), 'augments')
  return (Array.isArray(l) ? l : []).map((a) => ({ id: campo(a, 'id'), tier: campo(a, 'tier'), nota: numero(campo(a, 'performance')), uso: numero(campo(a, 'popular')), nome: limpo(campo(a, 'name'), 60), descricao: limpo(campo(a, 'desc'), 300) }))
    .filter((c) => Number.isInteger(c.id) && tierValido(c.tier))
}
// Arena: o OP.GG não dá tier, só os números das cartas mais usadas de cada cor (prata, ouro, prisma).
// A LETRA É CÁLCULO NOSSO: colocação média (quanto menor, melhor), puxada para a média da cor quando há poucas partidas,
// e comparada só com as cartas da mesma cor. 15% S, 20% A, 30% B, 20% C, 15% D.
const PESO = 100, CORTES = [0.15, 0.35, 0.65, 0.85]
export function tierArena(grupos) {
  return (Array.isArray(grupos) ? grupos : []).flatMap((g) => {
    const l = (Array.isArray(g?.augments) ? g.augments : []).filter((a) => Number.isInteger(a.id) && numero(a.play) > 0 && numero(a.total_place) > 0)
    const media = l.reduce((s, a) => s + a.total_place, 0) / (l.reduce((s, a) => s + a.play, 0) || 1)
    return l.map((a) => ({ a, lugar: (a.total_place + PESO * media) / (a.play + PESO) })).sort((x, y) => x.lugar - y.lugar).map(({ a }, i) => {
      const corte = CORTES.findIndex((c) => (i + 0.5) / l.length <= c)
      return { id: a.id, tier: corte < 0 ? 4 : corte, nota: null, uso: numero(a.pick_rate), nome: '', descricao: '' }
    })
  })
}
// Itens prismáticos da Arena: a mesma conta das cartas (também é cálculo nosso), comparando só os prismáticos.
export function tierItens(grupos) {
  return tierArena([{ augments: (Array.isArray(grupos) ? grupos : []).map((g) => ({ id: g?.ids?.[0], play: g?.play, total_place: g?.total_place, pick_rate: g?.pick_rate })) }])
}
// As cartas, os itens e a build da Arena vêm no mesmo pedido, guardado por 1 hora.
const arena = new Map()
function dadosDaArena(id) {
  const c = arena.get(id)
  if (c && Date.now() - c.em < 60 * 60 * 1000) return c.promessa
  const promessa = pedirArena(id)
  arena.set(id, { em: Date.now(), promessa })
  promessa.catch(() => arena.delete(id))
  if (arena.size > 30) arena.delete(arena.keys().next().value)
  return promessa
}
async function pedirArena(id) {
  if (!Number.isInteger(id) || id <= 0) throw new Error('campeão inválido')
  const base = /^http:\/\/127\.0\.0\.1:\d+\//.test(process.env.NEXO_TESTE_OPGG_SITE || '') ? process.env.NEXO_TESTE_OPGG_SITE : 'https://lol-api-champion.op.gg/'
  const r = await fetch(`${base}api/global/champions/arena/${id}`, { redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Accept: 'application/json' } })
  if (!r.ok) throw new Error(`o OP.GG respondeu ${r.status}`)
  const texto = await r.text()
  if (texto.length > MAX_PAGINA) throw new Error('resposta do OP.GG grande demais')
  const d = JSON.parse(texto)?.data
  if (!d || typeof d !== 'object') throw new Error('resposta do OP.GG em formato desconhecido')
  return d
}
// Build da Arena no mesmo formato das outras (só itens e habilidades: a Arena não tem runas nem feitiços para escolher).
const ITEM_PRISMATICO = 220007 // "Item Prismático" genérico: marca o lugar, não é um item que se compra
export async function buildDaArena({ id }) {
  const d = await dadosDaArena(id)
  const grupos = (nome, max) => (Array.isArray(d[nome]) ? d[nome] : []).map((g) => {
    const jogos = numero(g?.play) || 0, venceu = numero(g?.win) || 0, uso = numero(g?.pick_rate) || 0
    return { ids: (Array.isArray(g?.ids) ? g.ids : []).filter((x) => Number.isInteger(x) && x > 0 && x < 1e6 && x !== ITEM_PRISMATICO).slice(0, max), jogos,
      vitoria: jogos && venceu <= jogos ? Math.round((venceu / jogos) * 1000) / 10 : null, uso: uso > 0 && uso <= 1 ? Math.round(uso * 1000) / 10 : null }
  }).filter((g) => g.ids.length)
  const vazio = { ids: [], jogos: 0, vitoria: null, uso: null }
  const letras = (v, max) => (Array.isArray(v) ? v : []).filter((h) => /^[QWER]$/.test(h)).slice(0, max)
  const prismaticos = grupos('prism_items', 1).slice(0, 8), jaTem = new Set(prismaticos.map((g) => g.ids[0]))
  for (const t of tierItens(d.prism_items)) { const g = prismaticos.find((x) => x.ids[0] === t.id); if (g) g.letra = LETRAS[t.tier] }
  const s = d.summary?.average_stats || {}, jogos = numero(s.play) || 0
  return {
    media: { vitoria: jogos ? Math.round((numero(s.win) / jogos) * 1000) / 10 : null, escolha: numero(s.pick_rate) == null ? null : Math.round(s.pick_rate * 1000) / 10, ban: numero(s.ban_rate) == null ? null : Math.round(s.ban_rate * 1000) / 10,
      tier: numero(s.tier), posicao: numero(s.rank), jogos },
    inicio: vazio, botas: grupos('boots', 1)[0] || vazio, principais: grupos('core_items', 6).find((g) => g.ids.length >= 3) || vazio,
    prismaticos, finais: grupos('last_items', 1).filter((g) => !jaTem.has(g.ids[0])).slice(0, 12),
    habilidades: letras(d.skill_masteries?.[0]?.ids, 4), ordem: letras(d.skills?.[0]?.order, 18),
  }
}
export async function itensDaArena({ id }) {
  const grupos = (await dadosDaArena(id)).prism_items
  // vitória = a mesma conta da build (win / play do OP.GG)
  const vitoria = new Map((Array.isArray(grupos) ? grupos : []).map((g) => [g?.ids?.[0], numero(g?.play) > 0 && numero(g?.win) >= 0 && g.win <= g.play ? Math.round((g.win / g.play) * 1000) / 10 : null]))
  return tierItens(grupos).map((t) => ({ ...t, vitoria: vitoria.get(t.id) ?? null }))
}
export async function cartasDaArena({ id }) {
  const l = tierArena((await dadosDaArena(id)).augment_group)
  if (!l.length) throw new Error('o OP.GG não mandou cartas da Arena')
  return l
}

// parcial = só veio a reserva, sem as melhores cartas
export async function cartasDoCampeao({ id, apelido }) {
  try { return { cartas: await daPagina(String(apelido).toLowerCase()), parcial: false } }
  catch (e) { console.warn(`[cartas] ${String(e?.message).slice(0, 120)}; usando a reserva`) }
  return { cartas: await doServico(id), parcial: true }
}
