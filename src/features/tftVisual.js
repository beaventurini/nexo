// Visual do TFT: bonequinho, mapa, explosão, zoom e livro. Mostra só o que você tem e troca no seu LoL.
// Formatos conferidos por GET no LoL real em 24/12/2026 (/lol-cosmetics/v1/inventories/tft/*).
import { ErroUsuario } from './acoes.js'

const TIPOS = [
  { chave: 'bonequinho', nome: 'Bonequinho', lista: 'companions', escolha: 'companion' },
  { chave: 'mapa', nome: 'Mapa', lista: 'map-skins', escolha: 'tft-map-skin' },
  { chave: 'explosao', nome: 'Explosão', lista: 'damage-skins', escolha: 'tft-damage-skin' },
  { chave: 'zoom', nome: 'Zoom', lista: 'zoom-skins', escolha: 'tft-zoom-skin' },
  { chave: 'livro', nome: 'Livro de táticas', lista: 'playbooks', escolha: 'playbook' },
]

export function criarTftVisual(lcu) {
  async function ler(tipo) {
    let r
    try { r = await lcu.pedir('GET', `/lol-cosmetics/v1/inventories/tft/${tipo.lista}`) } catch { r = null }
    if (!r || r.status < 200 || r.status >= 300 || !r.dados) throw new ErroUsuario('Não consegui carregar o visual do TFT agora.', 503)
    const sel = r.dados.selectedLoadoutItem?.itemId
    const itens = (r.dados.groups || []).flatMap((g) => g.items || []).filter((i) => i.owned)
      .map((i) => ({ id: i.itemId, nome: i.name || '', nivel: i.level || 0, imagem: i.loadoutsIcon || '', sel: i.itemId === sel }))
    return { chave: tipo.chave, nome: tipo.nome, itens }
  }
  const achar = (chave) => {
    const tipo = TIPOS.find((t) => t.chave === chave)
    if (!tipo) throw new ErroUsuario('Tipo de visual inválido.', 400)
    return tipo
  }

  return {
    tipos: () => TIPOS.map(({ chave, nome }) => ({ chave, nome })),
    // um tipo por vez: a lista de bonequinhos é grande, e a tela só mostra uma aba
    ver: async ({ tipo } = {}) => ler(achar(tipo)),
    async escolher({ tipo, id } = {}) {
      const t = achar(tipo)
      if (!Number.isSafeInteger(id) || !(await ler(t)).itens.some((i) => i.id === id)) throw new ErroUsuario('Você não tem esse item.', 400)
      let r
      try { r = await lcu.pedir('PUT', `/lol-cosmetics/v1/selection/${t.escolha}`, id) } catch { r = null }
      if (!r || r.status < 200 || r.status >= 300) throw new ErroUsuario('O LoL não aceitou a troca agora.', 503)
      return { ok: true }
    },
  }
}
