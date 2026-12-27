// A página inicial do client: as novidades da esquerda (skins, eventos, ranqueadas…) e as notas de atualização.
// Só leitura. A lista vem quando o Início abre; o conteúdo de cada novidade, só quando ela é escolhida.
// Formato conferido no LoL em 24/12/2026: /lol-activity-center/v1/content/{client-nav | id da página}
import { ErroUsuario } from './acoes.js'

const BASE = '/lol-activity-center/v1/content/'
const NOTAS = /^https:\/\/embed\.rgpub\.io\/league-client-blades\/[a-z]{2}-[a-z]{2}\/[a-z0-9-]+$/
const ID = /^[a-z0-9-]{1,80}$/i
const lista = (v) => (Array.isArray(v) ? v : [])
const texto = (t, max = 400) => String(t || '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim().slice(0, max)

// Imagens das novidades: só do site de conteúdo da Riot. Pedimos menor e em webp, para não pesar.
export function imagemDaNoticia(u, largura) {
  let e
  try { e = new URL(String(u || '')) } catch { return '' }
  if (e.origin !== 'https://cmsassets.rgpub.io' || !/^\/sanity\/images\/[\w/-]+\.(png|jpe?g|webp)$/i.test(e.pathname)) return ''
  return `${e.origin}${e.pathname}?w=${largura || (e.searchParams.get('w') === '424' ? 424 : 1280)}&fm=webp&q=75`
}
// Endereço que pode abrir no navegador: só páginas da Riot.
export function siteDaRiot(u) {
  let e
  try { e = new URL(String(u || '')) } catch { return '' }
  return e.protocol === 'https:' && !e.username && !e.port && /(^|\.)(riotgames|leagueoflegends|teamfighttactics\.leagueoflegends)\.com$/.test(e.hostname) ? e.href : ''
}

// o botão do client -> o que o Nexo sabe fazer (ou null)
function traduzirAcao(l) {
  const a = l?.action, p = a?.payload || {}, nome = texto(l?.title || l?.accessibilityText, 60)
  switch (a?.type) {
    case 'lc_open_lobby': return { tipo: 'jogar', fila: Number(p.queueId) || 0, nome: nome || 'Jogar' }
    case 'lc_loot': return { tipo: 'santuario', nome: nome || 'Santuário adentro' }
    case 'store_deeplink': return { tipo: 'loja', emporio: /emporium/i.test(p.page || ''), nome: nome || 'Ir para a loja' }
    case 'weblink': { const url = siteDaRiot(p.url); return url ? { tipo: 'site', url, nome: nome || 'Ver no site' } : null }
    default: return null
  }
}
const itensDaLoja = (l) => {
  const p = l?.action?.type === 'lc_store_paw' ? l.action.payload || {} : null
  return p ? (p.items ? lista(p.items) : [p]).filter((i) => i.inventoryType === 'CHAMPION_SKIN' && Number(i.itemId) > 0).map((i) => Number(i.itemId)) : []
}

export function traduzirPagina(d) {
  const blocos = lista(d?.blades), capa = blocos.find((b) => b?.header && b.type === 'leagueClientMastheadContentBlock') || {}
  const fundo = capa.backdrop?.background || {}
  const conteudo = blocos.filter((b) => b?.type === 'leagueClientTabContent'), galerias = blocos.filter((b) => b?.type === 'mediaGallery')
  const ctas = conteudo.flatMap((b) => lista(b.leagueClientTabContentGroups)).flatMap((g) => lista(g.ctas))
  const links = [...lista(capa.header?.links), ...conteudo.flatMap((b) => lista(b.footerLinks)), ...ctas, ...(capa.helpLink ? [capa.helpLink] : [])]
  const vistos = new Set()
  return {
    titulo: texto(capa.header?.title, 90), sobre: texto(capa.header?.supertitle, 60), texto: texto(capa.header?.description?.body),
    arte: imagemDaNoticia(fundo.url || fundo.thumbnail?.url),
    botoes: links.map(traduzirAcao).filter((b) => b && !vistos.has(b.nome) && vistos.add(b.nome)).slice(0, 6),
    skins: [...new Set([...galerias.flatMap((g) => lista(g.items)).flatMap((i) => lista(i.header?.links)), ...links].flatMap(itensDaLoja))].slice(0, 12),
  }
}

export function criarNovidades(lcu) {
  async function ler(id) {
    const r = await lcu.pedir('GET', BASE + id, undefined, { timeout: 20000 }).catch(() => null)
    if (!r || r.status !== 200 || !r.dados) throw new ErroUsuario('O LoL não mostrou as novidades agora.', 503)
    return r.dados
  }
  async function skins(ids) {
    if (!ids.length) return []
    const chaves = encodeURIComponent(JSON.stringify(ids.map((itemId) => ({ inventoryType: 'CHAMPION_SKIN', itemId }))))
    const d = await lcu.obter('/lol-catalog/v1/items-list-details?catalogItemsKeys=' + chaves).catch(() => null)
    const preco = (x, moeda) => { const p = lista(x?.prices).find((q) => q.currency === moeda); return p?.cost > 0 ? { agora: p.cost, antes: p.originalCost > p.cost ? p.originalCost : null } : null }
    return lista(d).map((x) => x?.item).filter((x) => x?.itemId && x.name).map((x) => {
      const rp = preco(x, 'RP')
      return { tipo: 'CHAMPION_SKIN', id: x.itemId, nome: texto(x.name, 90), imagem: x.loadScreenPath || x.tilePath || '', rp: rp?.agora ?? null, ea: null, antes: rp?.antes ?? null, tem: !!x.owned }
    })
  }
  return {
    // descrição e fundo de cada mapa, para a tela de escolher modo
    async modos() {
      const l = await lcu.obter('/lol-maps/v2/maps')
      return lista(l).filter((m) => m?.gameMode && !m.gameMutator).map((m) => {
        const fundo = String(m.assets?.['parties-background'] || '')
        return { mapa: m.id, modo: m.gameMode, nome: texto(m.name, 60), descricao: texto(m.description), fundo: fundo ? '/' + fundo.replace(/^\//, '') : '' }
      })
    },
    async lista() {
      const d = await ler('client-nav')
      return lista(d.data).map((n) => {
        const notas = n?.action?.type === 'iframed'
        if (notas && !NOTAS.test(n.action.payload?.url || '')) return null
        const id = String(notas ? 'notas' : n?.action?.payload?.tabId || n?.navigationItemID || '')
        return ID.test(id) && n.title ? { id, titulo: texto(n.title, 60), arte: imagemDaNoticia(n.background?.url, 424), ...(notas && { notas: n.action.payload.url }) } : null
      }).filter(Boolean).slice(0, 20)
    },
    async pagina({ id } = {}) {
      if (typeof id !== 'string' || !ID.test(id)) throw new ErroUsuario('Novidade inválida.', 400)
      const p = traduzirPagina(await ler(id))
      return { ...p, skins: await skins(p.skins) }
    },
  }
}
