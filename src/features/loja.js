// Loja só para VER (24/12): promoções da semana e loja mítica. Não compra nada: para comprar, abre o LoL.
// Nada do resto do app depende deste arquivo. Para tirar a loja: desfazer o commit dela.
// Só lê o LoL quando a tela abre, e nada fica guardado aqui depois da resposta.
import { ErroUsuario } from './acoes.js'

const OCUPADO = new Set(['ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'])
const DIA = 86400000
const MAX_PROMOCOES = 60
const MITICA = [['FEATURED', 'Loja mítica: destaques'], ['DAILY', 'Loja mítica: do dia'], ['WEEKLY', 'Loja mítica: da semana'], ['BIWEEKLY', 'Loja mítica: da quinzena']]
const TIPOS = { CHAMPION: 'Campeão', CHAMPION_SKIN: 'Skin', EMOTE: 'Emote', SUMMONER_ICON: 'Ícone', WARD_SKIN: 'Sentinela' }
const data = (t) => Date.parse(t || '') || 0

export function criarLoja(lcu, estado) {
  let emCurso = null

  async function ler(caminho) {
    const r = await lcu.pedir('GET', caminho, undefined, { timeout: 20000 })
    if (r.status < 200 || r.status >= 300 || !r.dados) throw new Error(`${caminho.split('?')[0]} respondeu ${r.status}`)
    return r.dados
  }

  // Nome em português, imagem, preço normal e "já tem", só dos itens pedidos (o catálogo inteiro tem 9 MB).
  async function detalhes(chaves) {
    const mapa = new Map()
    for (let i = 0; i < chaves.length; i += 40) {
      const lote = chaves.slice(i, i + 40).map(({ inventoryType, itemId }) => ({ inventoryType, itemId }))
      const r = await ler('/lol-catalog/v1/items-list-details?catalogItemsKeys=' + encodeURIComponent(JSON.stringify(lote)))
      for (const d of Array.isArray(r) ? r : []) if (d?.item) mapa.set(`${d.item.inventoryType}:${d.item.itemId}`, d)
    }
    return mapa
  }
  const imagem = (d) => d?.assets?.tilePath || d?.item?.imagePath || ''

  async function promocoes(agora) {
    // São ~6 mil linhas, quase todas "em venda pelo preço normal" por meses. Promoção é a curta, em RP.
    const linhas = await ler('/lol-store/v1/catalog/sales')
    if (!Array.isArray(linhas)) throw new Error('promoções em formato diferente')
    const curtas = linhas.filter((x) => {
      const ini = data(x?.sale?.startDate), fim = data(x?.sale?.endDate)
      return x?.active && x.item && ini <= agora && fim > agora && fim - ini <= 35 * DIA && x.sale.prices?.some((p) => p.currency === 'RP')
    }).slice(0, MAX_PROMOCOES)
    if (!curtas.length) return []
    const det = await detalhes(curtas.map((x) => x.item))
    const itens = curtas.map((x) => {
      const id = `${x.item.inventoryType}:${x.item.itemId}`, d = det.get(id)
      const preco = x.sale.prices.find((p) => p.currency === 'RP').cost
      const normal = d?.item?.prices?.find((p) => p.currency === 'RP')?.cost
      if (!d?.item?.name || !(normal > preco)) return null
      return { id, chave: id, nome: d.item.name.trim(), tipo: TIPOS[x.item.inventoryType] || '', imagem: imagem(d), moeda: 'RP', preco, precoNormal: normal,
        desconto: Math.round((1 - preco / normal) * 100), tem: false, terminaEm: data(x.sale.endDate) }
    }).filter(Boolean)
    itens.sort((a, b) => (a.tipo === 'Skin' ? 0 : 1) - (b.tipo === 'Skin' ? 0 : 1) || b.desconto - a.desconto)
    return itens.length ? [{ id: 'promocoes', titulo: 'Promoções da semana', itens }] : []
  }

  async function mitica(agora) {
    const r = await ler('/lol-shoppefront/v1/stores')
    if (!Array.isArray(r.data)) throw new Error('vitrines em formato diferente')
    const ofertas = []
    for (const v of r.data.filter((x) => x?.displayMetadata?.shoppefront?.id === 'MYTHIC_SHOP')) {
      for (const c of v.catalogEntries || []) {
        const fim = data(c.endTime || v.endTime)
        const unidades = (c.purchaseUnits || []).filter((u) => u.fulfillment?.itemId)
        const pagas = unidades.flatMap((u) => u.paymentOptions?.[0]?.payments || [])
        if (c.purchaseVisibility !== 'VISIBLE' || (fim && fim <= agora) || !unidades.length || !pagas.length) continue
        if (pagas.some((p) => p.name !== 'lol_mythic_essence')) continue // outra moeda: melhor não mostrar preço errado
        ofertas.push({ c, fim, unidades, pagas, categorias: v.displayMetadata.shoppefront.categories || [] })
      }
    }
    if (!ofertas.length) return []
    // As vitrines só trazem o código do item e o nome em inglês. Se esta parte falhar, ficam o nome em inglês e as iniciais.
    let chaves = {}, det = new Map()
    try {
      const codigos = [...new Set(ofertas.flatMap((o) => o.unidades.map((u) => u.fulfillment.itemId)))].slice(0, 80)
      chaves = await ler('/lol-store/v1/itemKeysFromInstanceIds?instanceIds=' + encodeURIComponent(JSON.stringify(codigos)))
      det = await detalhes(Object.values(chaves).filter((k) => k?.inventoryType))
    } catch (e) { console.warn('[loja] sem nomes da loja mítica:', e.message) }
    const montar = (o) => {
      const [item, ...junto] = o.unidades.map((u) => {
        const k = chaves[u.fulfillment.itemId], d = k && det.get(`${k.inventoryType}:${k.itemId}`)
        return { chave: k && `${k.inventoryType}:${k.itemId}`, nome: (d?.item?.name || u.fulfillment.name || 'Item').trim(), tipo: TIPOS[k?.inventoryType] || '', imagem: imagem(d), tem: u.fulfillment.ownedQuantity > 0 }
      })
      const soma = (campo) => o.pagas.reduce((t, p) => t + (Number(p[campo]) || 0), 0)
      const preco = soma('finalDelta'), normal = soma('delta'), baixou = normal > preco
      return { id: String(o.c.id), ...item, junto: junto.map((p) => p.nome), moeda: 'EM', preco,
        precoNormal: baixou ? normal : null, desconto: baixou ? Math.round((1 - preco / normal) * 100) : 0, terminaEm: o.fim }
    }
    return MITICA.map(([cat, titulo]) => ({ id: 'mitica-' + cat.toLowerCase(), titulo, itens: ofertas.filter((o) => o.categorias.includes(cat)).map(montar) }))
      .filter((s) => s.itens.length)
  }

  // O detalhe do item diz owned:false até para o que o jogador tem (visto em 24/12): quem sabe é o inventário.
  // Lê só os tipos que aparecem nas ofertas. Se falhar, a marca "já tem" não aparece, mas a loja abre.
  async function marcarTenho(secoes) {
    const itens = secoes.flatMap((s) => s.itens)
    for (const tipo of new Set(itens.map((i) => i.chave?.split(':')[0]).filter(Boolean))) {
      try {
        const inv = await ler('/lol-inventory/v2/inventory/' + tipo)
        const tenho = new Set((Array.isArray(inv) ? inv : []).filter((x) => x.owned && !x.rental).map((x) => `${tipo}:${x.itemId}`))
        for (const i of itens) if (tenho.has(i.chave)) i.tem = true
      } catch (e) { console.warn('[loja] inventário não respondeu:', e.message) }
    }
    for (const i of itens) delete i.chave
  }

  async function buscar() {
    const agora = Date.now(), secoes = [], falhou = []
    // Uma de cada vez: menos memória no pico, e uma parte com problema não esconde a outra.
    for (const [nome, fn] of [['promocoes', promocoes], ['mitica', mitica]]) {
      try { secoes.push(...await fn(agora)) } catch (e) { falhou.push(nome); console.warn(`[loja] ${nome} não carregou:`, e.message) }
    }
    if (falhou.length === 2) throw new ErroUsuario('Não consegui carregar a loja agora.', 503)
    await marcarTenho(secoes)
    return { secoes, falhou }
  }

  return {
    async ver() {
      if (OCUPADO.has(estado.faseAtual())) throw new ErroUsuario('A loja fica fechada durante a seleção e a partida.', 409)
      emCurso ||= buscar().finally(() => { emCurso = null })
      return emCurso
    },
  }
}
