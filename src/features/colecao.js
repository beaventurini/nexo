// Coleção: maestria de todos os campeões e as skins (com cromas) de um campeão. Só leitura, e só quando a tela pede.
import { ErroUsuario } from './acoes.js'

export function criarColecao(lcu) {
  async function ler(caminho) {
    let r
    try { r = await lcu.pedir('GET', caminho) } catch { r = null }
    if (!r || r.status < 200 || r.status >= 300 || !r.dados) throw new ErroUsuario('Não consegui carregar a coleção agora.', 503)
    return r.dados
  }

  let artes = null // skins.json é grande: lê uma vez e guarda só um caminho por skin
  async function artesAltas() {
    if (!artes) {
      const todas = await ler('/lol-game-data/assets/v1/skins.json')
      artes = new Map(Object.values(todas).filter((k) => k?.loadScreenPath).map((k) => [k.id, { base: !!k.isBase, caminho: k.loadScreenPath, grande: k.splashPath || '', raridade: String(k.rarity || '').replace(/^k|NoRarity$/g, '') }]))
    }
    return artes
  }
  async function oferta(id) {
    const l = await ler('/lol-yourshop/v1/offers')
    const o = typeof id === 'string' && Array.isArray(l) && l.find((x) => x.id === id)
    if (!o) throw new ErroUsuario('Essa oferta não existe mais.', 404)
    return o
  }

  let comprando = false
  return {
    // quais você tem e quais estão na rotação gratuita
    async campeoes() {
      const l = await ler('/lol-champions/v1/owned-champions-minimal')
      return (Array.isArray(l) ? l : []).filter((c) => c?.id > 0 && c.id < 10000).map((c) => ({ id: c.id, tem: !!c.ownership?.owned, gratis: !!c.freeToPlay }))
    },
    // arte alta (a da tela de carregamento) da skin original de cada campeão
    async retratos() {
      return Object.fromEntries([...await artesAltas()].filter(([, k]) => k.base).map(([id, k]) => [Math.floor(id / 1000), k.caminho]))
    },
    // "Sua Loja" é sazonal: só existe quando o LoL diz que está no ar. Só leitura: revelar e comprar é no LoL.
    async suaLoja() {
      let s
      try { s = (await lcu.pedir('GET', '/lol-yourshop/v1/status'))?.dados } catch { s = null }
      if (!s?.hubEnabled || !(Date.parse(s.endTime) > Date.now()) || Date.parse(s.startTime) > Date.now()) return { ativa: false }
      const ofertas = await ler('/lol-yourshop/v1/offers')
      const altas = await artesAltas().catch(() => new Map())
      return {
        ativa: true, fim: s.endTime,
        ofertas: (Array.isArray(ofertas) ? ofertas : []).map((o) => (o.revealed
          ? { id: String(o.id || ''), revelada: true, skinId: o.skinId, campeaoId: o.championId, arte: altas.get(o.skinId)?.grande || '', raridade: altas.get(o.skinId)?.raridade || '', nome: o.skinName || '', de: o.originalPrice, por: o.discountPrice, tem: !!o.owned, imagem: altas.get(o.skinId)?.caminho || '' }
          : { id: String(o.id || ''), revelada: false })),
      }
    },
    async revelarOferta({ id } = {}) {
      const o = await oferta(id)
      if (o.revealed) return { ok: true }
      const r = await lcu.pedir('POST', `/lol-yourshop/v1/offers/${encodeURIComponent(o.id)}/reveal`).catch(() => null)
      if (!(r?.status >= 200 && r.status < 300)) throw new ErroUsuario('O LoL não revelou essa oferta agora.', 409)
      return { ok: true }
    },
    // gasta RP de verdade: só com confirmação na tela, e o preço é conferido de novo na hora
    async comprarOferta({ id, preco, confirmar } = {}) {
      if (confirmar !== true) throw new ErroUsuario('Confirme a compra na tela.', 400)
      if (comprando) throw new ErroUsuario('Já tem uma compra em andamento.', 409)
      comprando = true
      try {
        const o = await oferta(id)
        if (!o.revealed || o.owned || o.purchasing) throw new ErroUsuario(o.owned ? 'Você já tem essa skin.' : 'Essa oferta não pode ser comprada agora.', 409)
        if (!Number.isInteger(preco) || o.discountPrice !== preco) throw new ErroUsuario('O preço mudou. Nada foi comprado: abra a Sua Loja de novo.', 409)
        let r
        try { r = await lcu.pedir('POST', `/lol-yourshop/v1/offers/${encodeURIComponent(o.id)}/purchase`, undefined, { timeout: 30000 }) } catch {
          throw new ErroUsuario('O LoL não respondeu. A compra pode ter sido feita: confira no LoL antes de tentar de novo.', 503)
        }
        if (r.status < 200 || r.status >= 300) throw new ErroUsuario('O LoL recusou a compra. Confira seu saldo.', 409)
        return { ok: true, nome: o.skinName || 'Skin', preco }
      } finally { comprando = false }
    },
    // saldo de RP e essência azul, para a barra de cima
    async carteira() {
      const w = await ler('/lol-inventory/v1/wallet?currencyTypes=%5B%22RP%22%2C%22lol_blue_essence%22%5D')
      return { rp: w.RP ?? null, essencia: w.lol_blue_essence ?? null }
    },
    async maestrias() {
      const lista = await ler('/lol-champion-mastery/v1/local-player/champion-mastery')
      return (Array.isArray(lista) ? lista : []).filter((m) => m?.championId > 0)
        .map((m) => ({
          campeaoId: m.championId, nivel: m.championLevel || 0, pontos: m.championPoints || 0,
          // para a ficha que aparece ao passar o mouse
          noNivel: m.championPointsSinceLastLevel || 0, falta: Math.max(0, m.championPointsUntilNextLevel || 0), marcas: m.tokensEarned || 0, marcasPara: m.markRequiredForNextLevel || 0,
          marco: m.championSeasonMilestone || 0, nota: m.highestGrade || '', proximas: Object.entries(m.nextSeasonMilestone?.requireGradeCounts || {}).map(([nota, n]) => ({ nota, n })),
        }))
    },
    async skins({ campeaoId } = {}) {
      if (!Number.isSafeInteger(campeaoId) || campeaoId <= 0) throw new ErroUsuario('Campeão inválido.', 400)
      const eu = await ler('/lol-summoner/v1/current-summoner')
      const lista = await ler(`/lol-champions/v1/inventories/${Number(eu.summonerId)}/champions/${campeaoId}/skins`)
      return (Array.isArray(lista) ? lista : []).map((k) => ({
        id: k.id, nome: k.name || '', tem: !!(k.ownership?.owned || k.isBase),
        imagem: k.tilePath || '', arte: k.uncenteredSplashPath || k.splashPath || '',
        cromas: (k.chromas || []).map((c) => ({ id: c.id, nome: c.name || '', tem: !!c.ownership?.owned, imagem: c.chromaPath || '', cor: c.colors?.[0] || '' })),
      }))
    },
  }
}
