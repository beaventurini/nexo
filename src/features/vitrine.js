// A Loja do client: tudo o que está à venda hoje, por aba. A única coisa que gasta é comprar(), lá embaixo:
// um item por vez, só depois da confirmação na tela, com o preço conferido de novo na hora.
// O catálogo é grande (skins: ~9 mil linhas), então é lido por tipo, só quando a aba abre, e solto depois de 3 min.
import { ErroUsuario } from './acoes.js'

const OCUPADO = new Set(['ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'])
const DIA = 86400000
const POR_PAGINA = 48
const data = (t) => Date.parse(t || '') || 0
const BASE = '/lol-game-data/assets/v1/'

// Pacotes, baús e bilhetes têm a imagem no site de imagens da loja da Riot. O servidor busca (ver servidor.js), a tela nunca sai do PC.
export const SITE_LOJA = 'd392eissrffsyf.cloudfront.net'
export const CAMINHO_LOJA = /^\/(storeImages|en\/live-banners)\/[A-Za-z0-9_\-./%]+\.(png|jpg|jpeg|webp)$/i
export function imagemDaLoja(u) {
  const m = /^(?:https:)?\/\/([^/]+)(\/.+)$/.exec(String(u || '').replace(/ /g, '%20'))
  return m && m[1] === SITE_LOJA && CAMINHO_LOJA.test(m[2]) && !m[2].includes('..') ? `https://${SITE_LOJA}${m[2]}` : ''
}

// aba/parte -> de que tipos do LoL vem, e que linhas ficam
const sub = (x) => x.subInventoryType || ''
const PARTES = {
  'destaques': [['CHAMPION_SKIN', 'BUNDLES', 'EMOTE'], (x, a) => sub(x) !== 'RECOLOR' && (x.promo || a - x.lancado < 45 * DIA)],
  'campeoes': [['CHAMPION']],
  'campeoes/eternos': [['STATSTONE']],
  'campeoes/pacotes': [['BUNDLES'], (x) => sub(x) === 'CHAMPION_BUNDLE'],
  'skins': [['CHAMPION_SKIN'], (x) => sub(x) !== 'RECOLOR'],
  'skins/cromas': [['CHAMPION_SKIN'], (x) => sub(x) === 'RECOLOR'],
  'skins/pacotes': [['BUNDLES'], (x) => sub(x) !== 'CHAMPION_BUNDLE' && x.itensDe.includes('CHAMPION_SKIN')],
  'espolios': [['HEXTECH_CRAFTING']],
  'acessorios': [['EMOTE']],
  'acessorios/clash': [['CURRENCY'], (x) => /clash/.test(sub(x))],
  'acessorios/sentinelas': [['WARD_SKIN']],
  'acessorios/icones': [['SUMMONER_ICON']],
  'acessorios/bonus': [['BOOST']],
  'acessorios/runas': [['BUNDLES'], (x) => sub(x) === 'RUNE_PAGE_BUNDLE'],
  'acessorios/pacotes': [['BUNDLES'], (x) => !['CHAMPION_BUNDLE', 'RUNE_PAGE_BUNDLE'].includes(sub(x)) && !x.itensDe.includes('CHAMPION_SKIN')],
  // tudo o que tem preço em Essência Azul, mesmo que também tenha em RP (os cromas do Empório têm os dois)
  'emporio': [['CHAMPION_SKIN', 'EMOTE', 'SUMMONER_ICON', 'WARD_SKIN', 'HEXTECH_CRAFTING', 'BUNDLES'], (x) => x.ea != null],
}

export function criarVitrine(lcu, estado) {
  const guardado = new Map()
  let limpar = null
  function lembrar(chave, fazer) {
    clearTimeout(limpar)
    limpar = setTimeout(() => guardado.clear(), 3 * 60 * 1000)
    limpar.unref?.()
    if (!guardado.has(chave)) guardado.set(chave, fazer().catch((e) => { guardado.delete(chave); throw e }))
    return guardado.get(chave)
  }
  async function ler(caminho) {
    const r = await lcu.pedir('GET', caminho, undefined, { timeout: 45000 })
    if (r.status < 200 || r.status >= 300 || !r.dados) throw new Error(`${caminho.split('?')[0]} respondeu ${r.status}`)
    return r.dados
  }

  // uma linha do catálogo -> só o que a tela usa (ou null se não está à venda agora)
  function enxugar(x, agora) {
    const fim = data(x.inactiveDate), lancado = data(x.releaseDate)
    const promocao = x.sale && data(x.sale.startDate) <= agora && data(x.sale.endDate) > agora ? x.sale : null
    // fora de linha que o Empório traz de volta por Essência Azul (o LoL os lista na própria promoção): só aparece lá
    const foraDeLinha = !x.active || (fim && fim <= agora)
    const soEssencia = foraDeLinha && !!promocao?.prices?.some((p) => p.currency === 'IP' && p.cost > 0)
    if ((foraDeLinha && !soEssencia) || lancado > agora) return null
    const preco = (moeda) => {
      const normal = x.prices?.find((p) => p.currency === moeda)?.cost
      const baixo = promocao?.prices?.find((p) => p.currency === moeda)?.cost
      return { agora: baixo ?? normal, antes: baixo != null && normal > baixo ? normal : null }
    }
    const rp = soEssencia ? { agora: undefined, antes: null } : preco('RP'), ea = preco('IP')
    if (!(rp.agora > 0) && !(ea.agora > 0)) return null
    const nome = String(x.localizations?.pt_BR?.name || Object.values(x.localizations || {})[0]?.name || '').trim().slice(0, 90)
    if (!nome) return null
    const desconto = rp.antes ? Math.round((1 - rp.agora / rp.antes) * 100) : 0
    const acaba = soEssencia || (promocao && desconto) ? data(promocao.endDate) : fim - agora < 90 * DIA ? fim : 0
    return { tipo: x.inventoryType, id: x.itemId, nome, subInventoryType: x.subInventoryType || '', rp: rp.agora > 0 ? rp.agora : null, ea: ea.agora > 0 ? ea.agora : null,
      antes: rp.antes, desconto, promo: desconto > 0, lancado, fim: fim || soEssencia ? acaba : 0, soEssencia, icone: imagemDaLoja(x.iconUrl), itensDe: x.bundled?.items?.map((i) => i.inventoryType) || (x.itemRequirements || []).map((i) => i.inventoryType) }
  }
  const catalogo = (tipo) => lembrar('cat:' + tipo, async () => {
    const d = await ler('/lol-store/v1/catalog?inventoryType=' + encodeURIComponent(JSON.stringify([tipo])))
    const agora = Date.now()
    return (Array.isArray(d) ? d : []).map((x) => enxugar(x, agora)).filter(Boolean)
  })
  const tenho = (tipo) => lembrar('tem:' + tipo, async () => {
    const d = await lcu.obter('/lol-inventory/v2/inventory/' + tipo)
    return new Set((Array.isArray(d) ? d : []).filter((x) => x.owned && !x.rental).map((x) => x.itemId))
  })
  const arquivo = (nome) => lembrar('arq:' + nome, () => ler(BASE + nome))
  // o arquivo de skins tem ~7 MB: guarda só os dois caminhos que a tela usa e solta o resto
  const skinsLeves = () => lembrar('skins', async () => {
    const m = new Map()
    for (const s of Object.values(await ler(BASE + 'skins.json'))) {
      m.set(s.id, [s.tilePath || '', s.splashPath || ''])
      for (const c of s.chromas || []) m.set(c.id, [c.chromaPath || '', ''])
    }
    return m
  })
  const semSkins = () => new Map()
  const funcoes = () => lembrar('funcoes', async () => new Map((await arquivo('champion-summary.json')).map((c) => [c.id, c.roles || []])))

  // imagem só do que está na página
  async function imagens(itens) {
    const tem = (...tipos) => itens.some((i) => tipos.includes(i.tipo))
    const skins = tem('CHAMPION', 'CHAMPION_SKIN', 'STATSTONE') ? await skinsLeves().catch(semSkins) : semSkins()
    const emotes = tem('EMOTE') ? new Map((await arquivo('summoner-emotes.json').catch(() => [])).map((e) => [e.id, e.inventoryIcon])) : null
    const wards = tem('WARD_SKIN') ? new Map((await arquivo('ward-skins.json').catch(() => [])).map((w) => [w.id, w.wardImagePath])) : null
    // eternos não têm imagem própria no catálogo: vai o retrato do campeão ("Aatrox - Série 1")
    const campeoes = tem('STATSTONE') ? new Map((await arquivo('champion-summary.json').catch(() => [])).map((c) => [c.name, c.id])) : null
    const retrato = (id) => skins.get(id * 1000)?.[0] || BASE + `champion-icons/${id}.png`
    return (i) => {
      switch (i.tipo) {
        case 'CHAMPION': return retrato(i.id)
        case 'CHAMPION_SKIN': return skins.get(i.id)?.[0] || ''
        case 'EMOTE': return emotes.get(i.id) || ''
        case 'SUMMONER_ICON': return BASE + `profile-icons/${i.id}.jpg`
        case 'WARD_SKIN': return wards.get(i.id) || ''
        case 'STATSTONE': { const id = campeoes.get(i.nome.split(' - ')[0].trim()); return id ? retrato(id) : '' }
        default: return i.icone
      }
    }
  }

  async function ver({ parte = 'destaques', busca = '', ordem = 'data', pagina = 0, habilitados = false, promocao = false, funcao = '' } = {}) {
    if (OCUPADO.has(estado.faseAtual())) throw new ErroUsuario('A loja fica fechada durante a seleção e a partida.', 409)
    const regra = Object.hasOwn(PARTES, parte) ? PARTES[parte] : null
    if (!regra) throw new ErroUsuario('Aba da loja desconhecida.', 400)
    const [tipos, fica] = regra, agora = Date.now()
    let todos = [], respondeu = false
    for (const tipo of tipos) {
      try { todos.push(...await catalogo(tipo)); respondeu = true } catch (e) { console.warn('[loja] catálogo', tipo, e.message) }
    }
    if (!respondeu) throw new ErroUsuario('Não consegui carregar a loja agora.', 503)
    if (fica) todos = todos.filter((x) => fica(x, agora))
    if (parte !== 'emporio') todos = todos.filter((x) => !x.soEssencia)
    const meus = new Map()
    for (const tipo of new Set(todos.map((x) => x.tipo))) meus.set(tipo, await tenho(tipo).catch(() => new Set()))
    const q = String(busca).toLowerCase().slice(0, 40)
    const papeis = funcao ? await funcoes().catch(() => new Map()) : null
    let lista = todos.filter((x) => (!q || x.nome.toLowerCase().includes(q)) && (habilitados || !meus.get(x.tipo)?.has(x.id))
      && (!promocao || x.promo) && (!funcao || x.tipo !== 'CHAMPION' || papeis.get(x.id)?.includes(funcao)))
    const preco = (x) => (parte === 'emporio' ? x.ea ?? 0 : x.rp ?? x.ea ?? 0)
    lista.sort(ordem === 'nome' ? (a, b) => a.nome.localeCompare(b.nome)
      : ordem === 'preco' ? (a, b) => preco(b) - preco(a) || b.lancado - a.lancado
      : (a, b) => b.lancado - a.lancado || a.nome.localeCompare(b.nome))
    const inicio = Math.max(0, Math.trunc(Number(pagina) || 0)) * POR_PAGINA
    const fatia = lista.slice(inicio, inicio + POR_PAGINA)
    const imagem = await imagens(fatia)
    const itens = fatia.map((x) => ({ tipo: x.tipo, id: x.id, nome: x.nome, imagem: imagem(x), rp: x.rp, ea: x.ea, antes: x.antes, desconto: x.desconto, fim: x.fim, tem: !!meus.get(x.tipo)?.has(x.id) }))
    // o banner grande de Destaques: até 5 skins, primeiro as que você ainda não tem
    let banner
    if (parte === 'destaques' && inicio === 0) {
      const skins = await skinsLeves().catch(semSkins)
      banner = lista.filter((x) => x.tipo === 'CHAMPION_SKIN' && skins.get(x.id)?.[1] && !meus.get(x.tipo)?.has(x.id)).slice(0, 5)
        .map((x) => ({ tipo: x.tipo, id: x.id, nome: x.nome, arte: skins.get(x.id)[1], rp: x.rp, ea: x.ea, antes: x.antes, desconto: x.desconto, fim: x.fim, tem: false }))
    }
    return { itens, banner, total: lista.length, mais: inicio + POR_PAGINA < lista.length }
  }

  // ---------- comprar ----------
  // Pacotes, baús e o resto ficam na janela do LoL: o preço deles depende do que a conta já tem.
  const COMPRAVEIS = new Set(['CHAMPION', 'CHAMPION_SKIN', 'EMOTE', 'SUMMONER_ICON', 'WARD_SKIN'])
  const MOEDA = { RP: { lol: 'RP', campo: 'rp', nome: 'RP' }, EA: { lol: 'IP', campo: 'ea', nome: 'Essência Azul' } }
  let comprando = false
  async function comprar({ tipo, id, moeda, preco, confirmar } = {}) {
    if (confirmar !== true) throw new ErroUsuario('Confirme a compra na tela.', 400)
    if (OCUPADO.has(estado.faseAtual())) throw new ErroUsuario('Não dá para comprar durante a seleção e a partida.', 409)
    const m = Object.hasOwn(MOEDA, moeda) ? MOEDA[moeda] : null
    if (!COMPRAVEIS.has(tipo) || !m || !Number.isInteger(id) || !Number.isInteger(preco) || preco <= 0) throw new ErroUsuario('Este item só se compra na janela do LoL.', 400)
    if (comprando) throw new ErroUsuario('Já tem uma compra em andamento.', 409)
    comprando = true
    try {
      // nada de memória aqui: preço e inventário são lidos de novo na hora de gastar
      guardado.delete('cat:' + tipo)
      const item = (await catalogo(tipo).catch(() => { throw new ErroUsuario('Não consegui conferir o preço. Nada foi comprado.', 503) })).find((x) => x.id === id)
      if (!item || item[m.campo] == null) throw new ErroUsuario('Este item não está mais à venda. Nada foi comprado.', 409)
      if (item[m.campo] !== preco) throw new ErroUsuario('O preço mudou. Nada foi comprado: abra a aba de novo.', 409)
      const inv = await lcu.obter('/lol-inventory/v2/inventory/' + tipo)
      if (!Array.isArray(inv)) throw new ErroUsuario('Não consegui conferir se você já tem. Nada foi comprado.', 503)
      if (inv.some((x) => x.itemId === id && x.owned && !x.rental)) throw new ErroUsuario('Você já tem este item.', 409)
      const itemKey = { inventoryType: tipo, itemId: id, subInventoryType: item.subInventoryType }
      const pedido = { items: [{ itemKey, quantity: 1, source: 'cdp', purchaseCurrencyInfo: { currencyType: m.lol, price: preco, originalPrice: preco, purchasable: true } }] }
      let r
      try {
        r = await lcu.pedir('POST', '/lol-purchase-widget/v2/purchaseItems', pedido, { timeout: 30000 })
      } catch {
        throw new ErroUsuario('O LoL não respondeu. A compra pode ter sido feita: confira no LoL antes de tentar de novo.', 503)
      }
      guardado.delete('tem:' + tipo)
      if (r.status < 200 || r.status >= 300) {
        console.warn('[loja] o LoL recusou a compra:', r.status)
        throw new ErroUsuario('O LoL recusou a compra. Confira seu saldo, ou compre pela janela do LoL.', 409)
      }
      return { ok: true, nome: item.nome, preco, moeda: m.nome }
    } finally { comprando = false }
  }

  return { ver, comprar }
}
