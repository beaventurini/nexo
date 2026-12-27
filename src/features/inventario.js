// Coleção completa: o que você tem de skins, cromas, emotes, sentinelas, ícones e finalizadores,
// mais runas, feitiços e arsenais. Só lê quando a aba abre; só grava quando você clica.
import { ErroUsuario } from './acoes.js'

const inteiro = (n) => Number.isSafeInteger(n) && n > 0
const texto = (t, max) => String(t ?? '').trim().slice(0, max)

// lugares da roda de emotes (e reações) no LoL
export const LUGARES_EMOTE = [
  'EMOTES_WHEEL_CENTER', 'EMOTES_WHEEL_UPPER', 'EMOTES_WHEEL_UPPER_RIGHT', 'EMOTES_WHEEL_RIGHT', 'EMOTES_WHEEL_LOWER_RIGHT',
  'EMOTES_WHEEL_LOWER', 'EMOTES_WHEEL_LOWER_LEFT', 'EMOTES_WHEEL_LEFT', 'EMOTES_WHEEL_UPPER_LEFT',
  'EMOTES_START', 'EMOTES_FIRST_BLOOD', 'EMOTES_ACE', 'EMOTES_VICTORY',
]

export function criarInventario(lcu) {
  async function chamar(metodo, caminho, corpo) {
    let r
    try { r = await lcu.pedir(metodo, caminho, corpo, { timeout: 30000 }) } catch { r = null }
    if (!r || r.status < 200 || r.status >= 300) {
      throw new ErroUsuario(metodo === 'GET' ? 'Não consegui carregar a coleção agora.' : 'O LoL não aceitou a mudança.', 503)
    }
    return r.dados
  }
  const ler = async (caminho) => {
    const d = await chamar('GET', caminho)
    if (!d) throw new ErroUsuario('Não consegui carregar a coleção agora.', 503)
    return d
  }

  // os arquivos de dados do jogo são grandes: lê uma vez e guarda só o que a tela usa
  const cache = new Map()
  async function dados(nome, enxugar) {
    if (!cache.has(nome)) {
      const d = await ler(`/lol-game-data/assets/v1/${nome}.json`)
      cache.set(nome, enxugar(Array.isArray(d) ? d : Object.values(d)))
    }
    return cache.get(nome)
  }
  const raridade = (k) => String(k.rarity || '').replace(/^k|NoRarity$/g, '')
  const peles = () => dados('skins', (l) => {
    const skins = [], cromas = []
    for (const k of l) {
      if (!k || k.isBase) continue
      skins.push({ id: k.id, nome: k.name || '', imagem: k.loadScreenPath || k.tilePath || '', raridade: raridade(k), legado: !!k.isLegacy, linha: k.skinLines?.[0]?.id })
      for (const c of k.chromas || []) cromas.push({ id: c.id, nome: c.name || '', imagem: c.chromaPath || '' })
    }
    return { skins, cromas }
  })
  const regional = (l) => texto(((Array.isArray(l) ? l : []).find((d) => d.region === 'riot') || l?.[0])?.description, 200)
  // para os filtros de skins do client: data de lançamento (do catálogo), conjunto e universo. Se uma fonte
  // falhar, as skins aparecem sem aquele dado em vez de a aba não abrir
  let datas = null
  async function skinsComDados() {
    const vazio = () => []
    if (!datas) {
      const l = await chamar('GET', '/lol-catalog/v1/items/CHAMPION_SKIN').catch(() => null)
      if (Array.isArray(l) && l.length) datas = new Map(l.map((i) => [i.itemId, i.releaseDate || 0]))
    }
    const [linhas, universos, { skins }] = await Promise.all([
      dados('skinlines', (l) => l).catch(vazio), dados('universes', (l) => l).catch(vazio), peles(),
    ])
    const conjunto = new Map(linhas.map((x) => [x.id, x.name]))
    const universo = new Map(universos.flatMap((u) => (u.skinSets || []).map((s) => [s.id ?? s, u.name])))
    return skins.map(({ linha, ...k }) => ({ ...k, lancado: datas?.get(k.id) || 0, conjunto: conjunto.get(linha) || '', universo: universo.get(linha) || '' }))
  }
  const TIPOS = {
    campeoes: { inv: 'CHAMPION', itens: () => dados('champion-summary', (l) => l.filter((c) => c.id > 0).map((c) => ({ id: c.id, nome: c.name, imagem: c.squarePortraitPath }))) },
    skins: { inv: 'CHAMPION_SKIN', itens: skinsComDados },
    cromas: { inv: 'CHAMPION_SKIN', itens: async () => (await peles()).cromas },
    emotes: { inv: 'EMOTE', itens: () => dados('summoner-emotes', (l) => l.filter((e) => e?.id > 0 && e.name).map((e) => ({ id: e.id, nome: e.name, imagem: e.inventoryIcon || '' }))) },
    sentinelas: { inv: 'WARD_SKIN', itens: () => dados('ward-skins', (l) => l.map((w) => ({ id: w.id, nome: w.name || '', imagem: w.wardImagePath || '', legado: !!w.isLegacy, descricao: regional(w.regionalDescriptions) || w.description || '' }))) },
    icones: { inv: 'SUMMONER_ICON', itens: () => dados('summoner-icons', (l) => l.map((i) => ({ id: i.id, nome: i.title || '', imagem: `/lol-game-data/assets/v1/profile-icons/${i.id}.jpg`, legado: !!i.isLegacy, descricao: regional(i.descriptions) }))) },
    finalizadores: { inv: 'NEXUS_FINISHER', itens: () => dados('nexusfinishers', (l) => l.map((n) => ({ id: n.itemId, nome: n.translatedName || '', imagem: n.iconPath || '' }))) },
  }

  const loadout = async () => {
    const l = await ler('/lol-loadouts/v4/loadouts/scope/account')
    if (!l[0]?.id) throw new ErroUsuario('O LoL ainda não carregou o seu equipamento.', 503)
    return l[0]
  }
  const meuId = async () => Number((await ler('/lol-summoner/v1/current-summoner')).summonerId)

  async function conjuntos() {
    const caminho = `/lol-item-sets/v1/item-sets/${await meuId()}/sets`
    const d = await ler(caminho)
    // sem a lista atual em mãos não grava nada: gravar por cima apagaria os seus arsenais
    if (!Array.isArray(d.itemSets)) throw new ErroUsuario('Não consegui ler os seus arsenais.', 503)
    return { caminho, d }
  }
  const gravar = ({ caminho, d }, itemSets) => chamar('PUT', caminho, { ...d, itemSets, timestamp: Date.now() })
  function limparConjunto(s) {
    const blocos = (Array.isArray(s?.blocks) ? s.blocks : []).slice(0, 40).map((b) => ({
      type: texto(b?.type, 60), hideIfSummonerSpell: texto(b?.hideIfSummonerSpell, 40), showIfSummonerSpell: texto(b?.showIfSummonerSpell, 40),
      items: (Array.isArray(b?.items) ? b.items : []).slice(0, 40).filter((i) => /^\d{1,7}$/.test(String(i?.id)))
        .map((i) => ({ id: String(i.id), count: inteiro(i.count) ? Math.min(i.count, 99) : 1 })),
    }))
    const numeros = (l) => (Array.isArray(l) ? l : []).filter(inteiro).slice(0, 20)
    const nome = texto(s?.title, 75)
    if (!nome || !blocos.some((b) => b.items.length)) throw new ErroUsuario('O arsenal precisa de um nome e de pelo menos um item.', 400)
    return {
      title: nome, type: 'custom', map: 'any', mode: 'any', sortrank: 0, startedFrom: 'blank', uid: crypto.randomUUID(),
      associatedChampions: numeros(s.associatedChampions), associatedMaps: numeros(s.associatedMaps), blocks: blocos, preferredItemSlots: [],
    }
  }

  return {
    async lista({ tipo } = {}) {
      const t = Object.hasOwn(TIPOS, tipo) ? TIPOS[tipo] : null
      if (!t) throw new ErroUsuario('Parte da coleção desconhecida.', 400)
      const [inventario, todos] = await Promise.all([ler('/lol-inventory/v2/inventory/' + t.inv), t.itens()])
      const meus = new Map(inventario.filter((i) => i.owned || i.ownershipType === 'OWNED').map((i) => [i.itemId, i.purchaseDate || '']))
      return todos.map((x) => (meus.has(x.id) ? { ...x, tem: true, data: meus.get(x.id) } : { ...x, descricao: undefined, tem: false }))
    },

    async eternos() {
      const l = await ler('/lol-statstones/v2/player-summary-self')
      const todos = Array.isArray(l) ? l : []
      return {
        marcos: todos.reduce((s, c) => s + (c.milestonesPassed || 0), 0),
        porCampeao: Object.fromEntries(todos.filter((c) => c.stonesOwned > 0).map((c) => [c.championId, { marcos: c.milestonesPassed || 0, series: (c.sets || []).filter((s) => s.stonesOwned > 0).map((s) => ({ nome: s.name, tem: s.stonesOwned, de: s.stonesAvailable, marcos: s.milestonesPassed || 0 })) }])),
      }
    },

    async feiticos() {
      return dados('summoner-spells', (l) => l.filter((s) => s.gameModes?.some((m) => m === 'CLASSIC' || m === 'ARAM'))
        .map((s) => ({ id: s.id, nome: s.name, descricao: s.description || '', nivel: s.summonerLevel, recarga: s.cooldown, modos: s.gameModes.filter((m) => ['CLASSIC', 'ARAM', 'URF', 'SWIFTPLAY', 'ARSR'].includes(m)), imagem: s.iconPath })))
    },

    // ---------- equipado (roda de emotes e sentinela) ----------
    async equipado() {
      const l = (await loadout()).loadout || {}
      return Object.fromEntries([...LUGARES_EMOTE, 'WARD_SKIN_SLOT'].map((k) => [k, l[k]?.itemId || 0]))
    },
    async equipar({ lugar, id } = {}) {
      const ward = lugar === 'WARD_SKIN_SLOT'
      if (!ward && !LUGARES_EMOTE.includes(lugar)) throw new ErroUsuario('Lugar inválido.', 400)
      if (id === 0 && !ward) { // esvaziar uma casa da roda; confere depois, porque o LoL pode ignorar
        const l = await loadout()
        await chamar('PATCH', `/lol-loadouts/v4/loadouts/${encodeURIComponent(l.id)}`, { loadout: { [lugar]: { inventoryType: 'EMOTE', itemId: 0, contentId: '', data: {} } } })
        if ((await loadout()).loadout?.[lugar]?.itemId) throw new ErroUsuario('O LoL não deixou essa casa vazia. Troque por outro emote.', 409)
        return { ok: true }
      }
      const meus = await this.lista({ tipo: ward ? 'sentinelas' : 'emotes' })
      if (!meus.some((x) => x.id === id && x.tem)) throw new ErroUsuario('Você não tem esse item.', 400)
      const l = await loadout()
      await chamar('PATCH', `/lol-loadouts/v4/loadouts/${encodeURIComponent(l.id)}`,
        { loadout: { [lugar]: { inventoryType: ward ? 'WARD_SKIN' : 'EMOTE', itemId: id, contentId: '', data: {} } } })
      return { ok: true }
    },

    // ---------- runas ----------
    async runas() {
      const [paginas, inv, estilos, perks] = await Promise.all([
        ler('/lol-perks/v1/pages'), ler('/lol-perks/v1/inventory'), ler('/lol-perks/v1/styles'), ler('/lol-perks/v1/perks'),
      ])
      return {
        max: inv.ownedPageCount || 0,
        paginas: paginas.filter((p) => !p.isTemporary && p.isEditable !== false && p.isDeletable !== false)
          .map((p) => ({ id: p.id, nome: p.name, atual: !!p.current, estilo: p.primaryStyleId, sub: p.subStyleId, perks: p.selectedPerkIds || [] })),
        estilos: estilos.map((s) => ({ id: s.id, nome: s.name, icone: s.iconPath, sub: s.allowedSubStyles || [], linhas: (s.slots || []).map((l) => ({ tipo: l.type, perks: l.perks })) })),
        perks: Object.fromEntries(perks.map((p) => [p.id, { nome: p.name, icone: p.iconPath }])),
      }
    },
    async criarRuna({ nome, estilo, sub, perks } = {}) {
      if (!texto(nome, 30) || !inteiro(estilo) || !inteiro(sub) || estilo === sub || !Array.isArray(perks) || perks.length !== 9 || !perks.every(inteiro)) {
        throw new ErroUsuario('Escolha o nome, os dois caminhos e as nove runas.', 400)
      }
      await chamar('POST', '/lol-perks/v1/pages', { name: texto(nome, 30), primaryStyleId: estilo, subStyleId: sub, selectedPerkIds: perks, current: true })
      return { ok: true }
    },
    async salvarRuna({ id, nome, estilo, sub, perks } = {}) {
      if (!inteiro(id) || !texto(nome, 30) || !inteiro(estilo) || !inteiro(sub) || estilo === sub || !Array.isArray(perks) || perks.length !== 9 || !perks.every(inteiro)) {
        throw new ErroUsuario('Escolha o nome, os dois caminhos e as nove runas.', 400)
      }
      const paginas = await ler('/lol-perks/v1/pages')
      if (!paginas.some((p) => p.id === id && p.isEditable !== false && !p.isTemporary)) throw new ErroUsuario('Essa página não pode ser mudada.', 400)
      await chamar('PUT', `/lol-perks/v1/pages/${id}`, { id, name: texto(nome, 30), primaryStyleId: estilo, subStyleId: sub, selectedPerkIds: perks, current: true })
      return { ok: true }
    },
    async usarRuna({ id } = {}) {
      if (!inteiro(id)) throw new ErroUsuario('Página inválida.', 400)
      await chamar('PUT', '/lol-perks/v1/currentpage', id)
      return { ok: true }
    },
    async apagarRuna({ id } = {}) {
      if (!inteiro(id)) throw new ErroUsuario('Página inválida.', 400)
      await chamar('DELETE', `/lol-perks/v1/pages/${id}`)
      return { ok: true }
    },

    // ---------- arsenais ----------
    async arsenais() {
      const [{ d }, itens] = await Promise.all([
        conjuntos(),
        dados('items', (l) => l.filter((i) => i.inStore !== false && i.priceTotal > 0).map((i) => ({
          id: i.id, nome: i.name, imagem: i.iconPath, preco: i.priceTotal, categorias: i.categories || [], de: i.from || [], para: i.to || [], naLista: i.displayInItemSets !== false,
          // só texto: as marcas do jogo (<attention> etc.) saem aqui
          descricao: String(i.description || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/\n{2,}/g, '\n').trim().slice(0, 700),
        }))),
      ])
      return { itens, conjuntos: d.itemSets.map((s) => ({ uid: s.uid, nome: s.title, campeoes: s.associatedChampions || [], mapas: s.associatedMaps || [], blocos: s.blocks || [] })) }
    },
    // criar e importar: sempre acrescenta, nunca troca um que já existe
    async criarArsenal({ conjuntos: novos } = {}) {
      if (!Array.isArray(novos) || !novos.length || novos.length > 30) throw new ErroUsuario('Nada para importar.', 400)
      const limpos = novos.map(limparConjunto)
      const atual = await conjuntos()
      await gravar(atual, [...atual.d.itemSets, ...limpos])
      return { ok: true, criados: limpos.length }
    },
    // muda um que já existe: só ele, na mesma posição, e o que a tela não mostra continua igual
    async salvarArsenal({ uid, conjunto } = {}) {
      const novo = limparConjunto(conjunto)
      const atual = await conjuntos()
      const i = atual.d.itemSets.findIndex((s) => s.uid === uid)
      if (!uid || i < 0) throw new ErroUsuario('Arsenal não encontrado.', 400)
      const antes = atual.d.itemSets[i], lista = [...atual.d.itemSets]
      lista[i] = { ...antes, title: novo.title, associatedChampions: novo.associatedChampions, associatedMaps: novo.associatedMaps, blocks: novo.blocks }
      await gravar(atual, lista)
      return { ok: true }
    },
    async apagarArsenal({ uid } = {}) {
      const atual = await conjuntos()
      const resto = atual.d.itemSets.filter((s) => s.uid !== uid)
      if (!uid || resto.length !== atual.d.itemSets.length - 1) throw new ErroUsuario('Arsenal não encontrado.', 400)
      await gravar(atual, resto)
      return { ok: true }
    },
  }
}
