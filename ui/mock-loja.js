// Nexo - modo de teste da loja (completa window.ApiMock). Só age com ?mock=1.
// &loja=vazia, &loja=erro e &loja=parcial mostram esses estados.
;(() => {
  const M = window.ApiMock
  if (!M) return
  const caso = new URLSearchParams(location.search).get('loja')
  const em = h => Date.now() + h * 3600000
  const rp = (id, nome, precoNormal, preco, extra) => ({ id, nome, tipo: 'Skin', imagem: '', moeda: 'RP', precoNormal, preco, desconto: Math.round((1 - preco / precoNormal) * 100), tem: false, terminaEm: em(94), ...extra })
  const mit = (id, nome, preco, extra) => ({ id, nome, tipo: 'Skin', imagem: '', junto: [], moeda: 'EM', preco, precoNormal: null, desconto: 0, tem: false, terminaEm: em(330), ...extra })
  const PROMO = { id: 'promocoes', titulo: 'Promoções da semana', itens: [
    rp('a', 'Yone Academia de Batalha', 1350, 540), rp('b', 'Lux Feiticeira', 520, 208, { tem: true }), rp('c', 'Aphelios HEARTSTEEL', 1350, 607),
    rp('d', 'Draven Gladiador', 975, 536), rp('e', 'Leona Solari de Ferro', 975, 487), rp('f', 'Camille', 880, 484, { tipo: 'Campeão' }), rp('g', 'Ziggs', 880, 352, { tipo: 'Campeão' })] }
  const MITICA = [
    { id: 'mitica-featured', titulo: 'Loja mítica: destaques', itens: [mit('h', "Kog'Maw Barão Clássico de Prestígio", 150, { junto: ["Ícone Moldura Kog'Maw"] }), mit('i', 'Barãozinho', 25, { tipo: 'Emote' })] },
    { id: 'mitica-daily', titulo: 'Loja mítica: do dia', itens: [mit('j', 'Portador do anoitecer', 25, { tipo: 'Emote', terminaEm: em(5.5) }), mit('k', 'Ícone Croma Master Yi Galante', 5, { tipo: 'Ícone', terminaEm: em(0.5) })] }]
  const { get } = M
  M.get = async c => {
    if (c !== '/api/loja') return get.call(M, c)
    await new Promise(r => setTimeout(r, 500))
    if (caso === 'erro') throw new Error('indisponível')
    if (caso === 'vazia') return { secoes: [], falhou: [] }
    if (caso === 'parcial') return { secoes: MITICA, falhou: ['promocoes'] }
    return { secoes: [PROMO, ...MITICA], falhou: [] }
  }
})()
