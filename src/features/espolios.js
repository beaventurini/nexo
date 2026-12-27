// Espólios só para VER: criação (o que você tem guardado) e santuário. Não abre, não desencanta, não invoca
// e não compra nada: só faz GET no LoL. A loja mítica da mesma tela vem de loja.js.
import { ErroUsuario } from './acoes.js'

const OCUPADO = new Set(['ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'])
const CATEGORIAS = [['campeoes', /CHAMPION/], ['skins', /^SKIN/], ['eternos', /ETERNAL|STATSTONE/], ['emotes', /EMOTE/], ['sentinelas', /WARDSKIN|WARD_SKIN/], ['icones', /SUMMONERICON|SUMMONER_ICON|^ICON/]]
const MOEDAS = { CURRENCY_champion: 'essenciaAzul', CURRENCY_cosmetic: 'essenciaLaranja', CURRENCY_mythic: 'essenciaMitica', CURRENCY_RP: 'rp', MATERIAL_key: 'chaves', MATERIAL_key_fragment: 'fragmentos' }
const NOMES = { CURRENCY_champion: 'Essência azul', CURRENCY_cosmetic: 'Essência laranja', CURRENCY_mythic: 'Essência mítica', MATERIAL_key: 'Chave hextec', MATERIAL_key_fragment: 'Fragmento de chave', MATERIAL_clashtickets: 'Ficha do Clash' }
const texto = (t) => String(t || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)

export function criarEspolios(lcu, estado) {
  function item(x) {
    const quantidade = Number(x?.count) || 0
    if (!x?.lootId || quantidade <= 0 || x.lootId === 'CURRENCY_RP') return null
    const marca = `${x.displayCategories || ''}`.toUpperCase()
    // moedas e materiais ficam juntos em "Materiais", junto com os baús
    const categoria = x.type === 'CURRENCY' || x.type === 'MATERIAL' ? 'materiais' : CATEGORIAS.find(([, r]) => r.test(marca))?.[0] || 'materiais'
    const nome = texto(x.localizedName || x.itemDesc) || NOMES[x.lootId]
    if (!nome) return null
    return { categoria, nome, quantidade, imagem: String(x.tilePath || '') }
  }

  async function fotoDaSkin(id) {
    const c = await lcu.obter(`/lol-game-data/assets/v1/champions/${Math.floor(id / 1000)}.json`).catch(() => null)
    const s = c?.skins?.find((x) => x.id === id)
    return String(s?.uncenteredSplashPath || s?.splashPath || '')
  }

  async function santuario() {
    const banners = await lcu.obter('/lol-sanctum/v1/banners')
    if (!Array.isArray(banners)) return null
    const agora = Date.now() / 1000
    const ativos = banners.filter((b) => b?.bannerSkin?.id > 0 && !(b.endDate && b.endDate < agora)).slice(0, 8)
    // nome da skin em português pelo catálogo; se falhar, fica um nome genérico
    let nomes = new Map()
    try {
      const chaves = ativos.map((b) => ({ inventoryType: 'CHAMPION_SKIN', itemId: b.bannerSkin.id }))
      const d = await lcu.obter('/lol-catalog/v1/items-list-details?catalogItemsKeys=' + encodeURIComponent(JSON.stringify(chaves)))
      nomes = new Map((Array.isArray(d) ? d : []).map((x) => [x?.item?.itemId, texto(x?.item?.name)]))
    } catch { /* sem nomes */ }
    return Promise.all(ativos.map(async (b) => {
      const fundo = String(b.bannerBackgroundTexture || ''), animada = /\.webm$/i.test(fundo)
      return {
        id: String(b.id || ''),
        nome: nomes.get(b.bannerSkin.id) || 'Skin em destaque',
        // banner animado: a foto da skin aparece na miniatura e enquanto o vídeo carrega
        arte: animada ? await fotoDaSkin(b.bannerSkin.id) : fundo,
        ...(animada && { video: fundo }),
        fim: b.endDate ? b.endDate * 1000 : 0,
      }
    }))
  }

  return {
    // chances e garantia de um banner do Santuário (o que o client mostra em "Chances de espólio")
    async chances({ id } = {}) {
      if (typeof id !== 'string' || !/^[\w-]{1,60}$/.test(id)) throw new ErroUsuario('Banner inválido.', 400)
      const banners = await lcu.obter('/lol-sanctum/v1/banners')
      const b = Array.isArray(banners) && banners.find((x) => x.id === id)
      if (!b) throw new ErroUsuario('Esse banner não está mais no ar.', 404)
      const o = await lcu.obter(`/lol-sanctum/v1/banners/${encodeURIComponent(id)}/odds`)
      if (!o) throw new ErroUsuario('O LoL não mostrou as chances agora.', 503)
      const nivel = (nome, t) => (t ? { nome, chance: Number(t.odds) || 0, premios: (t.mainDrops || []).filter((d) => !d.bundleParentNodeId || d.isChaseItem).length } : null)
      return {
        niveis: [nivel('S', o.sTierRewards), nivel('A', o.aTierRewards), nivel('B', o.bTierRewards)].filter(Boolean),
        moeda: texto(b.bannerCurrency?.name), garantiaS: b.chasePityThreshold || 0, garantiaA: b.highlightPityThreshold || 0, feitas: b.pityCounter?.active ? Number(b.pityCounter.amount) || 0 : null,
      }
    },
    async ver() {
      if (OCUPADO.has(estado.faseAtual())) throw new ErroUsuario('Os espólios ficam fechados durante a seleção e a partida.', 409)
      const loot = await lcu.obter('/lol-loot/v1/player-loot')
      if (!Array.isArray(loot)) throw new ErroUsuario('Não consegui carregar os espólios agora.', 503)
      const moedas = {}
      for (const x of loot) if (MOEDAS[x?.lootId]) moedas[MOEDAS[x.lootId]] = Number(x.count) || 0
      return { itens: loot.map(item).filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome)).slice(0, 2000), moedas, santuario: await santuario() }
    },
  }
}
