// O client oferece cartas individuais. A lista geral de campeões não é a oferta do jogador.
export const CARTAS = '/lol-lobby-team-builder/champ-select/v1/subset-champion-list'

export function ehAram(s, partida = {}) {
  return ['ARAM', 'KIWI'].includes(partida.modo || s.gameMode) ||
    [450, 2400].includes(partida.fila || s.queueId) || !!(s.benchEnabled && s.allowSubsetChampionPicks)
}

export function cartasAram(lista) {
  if (!Array.isArray(lista)) return []
  const ids = [...new Set(lista.filter(id => Number.isInteger(id) && id > 0))]
  // Um único id é transitório. Nunca aceite o catálogo inteiro como cartas.
  return ids.length === 2 || ids.length === 3 ? ids : []
}
