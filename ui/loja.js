// Nexo — loja só para ver (24/12): promoções da semana e loja mítica. Comprar é sempre no LoL.
// Tudo da tela está aqui e em loja.css. Busca só ao abrir; ao fechar, solta dados e imagens.
;(() => {
  const MOEDA = { RP: 'RP', EM: 'Essência Mítica' }
  const FALHA = { promocoes: 'As promoções não carregaram agora.', mitica: 'A loja mítica não carregou agora.' }
  const TENTAR = '<button class="bt pequeno" data-loja-tentar>Tentar de novo</button>'
  const inicio = $('telaInicio')
  let atalhos = $('atalhosTelas') // bloco comum dos atalhos (o passe usa o mesmo)
  if (!atalhos) {
    atalhos = document.createElement('div')
    atalhos.id = 'atalhosTelas'
    atalhos.className = 'atalhos-telas'
    $('perfil').after(atalhos)
  }
  const bt = document.createElement('button')
  bt.id = 'btLoja'
  bt.className = 'bt pequeno'
  bt.title = 'Ver as promoções e a loja mítica (só para ver)'
  bt.textContent = 'Loja'
  atalhos.append(bt)

  const dlg = document.createElement('dialog')
  dlg.id = 'dlgLoja'
  dlg.className = 'dlg grande'
  dlg.setAttribute('aria-labelledby', 'lojaTitulo')
  dlg.innerHTML = `<div class="dlg-cabeca"><h2 id="lojaTitulo">Loja</h2><button class="bt pequeno fantasma" data-fechar>Fechar</button></div>
    <div id="lojaCorpo" aria-live="polite"></div>
    <div class="dlg-rodape"><span class="mini suave loja-dica">Aqui é só para ver. Quando o LoL abrir, clique em <b>Loja</b>, no alto da janela.</span>
      <button id="btLojaComprar" class="bt primario">Comprar no LoL</button></div>`
  document.body.append(dlg)
  const corpo = $('lojaCorpo')
  let pedido = 0

  function falta(fim) {
    if (!fim) return ''
    const min = Math.floor((fim - agora()) / 60000), h = Math.floor(min / 60)
    if (min < 1) return 'acabando agora'
    return h >= 48 ? `termina em ${Math.floor(h / 24)} dias` : h >= 1 ? `termina em ${h} h` : `termina em ${min} min`
  }
  const cartao = i => `<li class="loja-item${i.tem ? ' tem' : ''}">
      ${avatar(i.imagem, i.nome, 'loja-img')}
      ${i.desconto ? `<span class="loja-desc">-${esc(i.desconto)}%</span>` : ''}
      <b>${esc(i.nome)}</b>
      <small class="suave">${esc(i.tipo)}${i.junto?.length ? ' + ' + esc(i.junto.join(', ')) : ''}</small>
      <span class="loja-preco">${i.precoNormal ? `<s class="suave" title="Preço normal">${esc(i.precoNormal)}</s> ` : ''}<b>${esc(i.preco)}</b> ${esc(MOEDA[i.moeda] || i.moeda)}</span>
      <small class="suave">${i.tem ? '<b class="loja-tem">✓ Você já tem</b>' : esc(falta(i.terminaEm))}</small>
    </li>`
  function desenhar(r) {
    const secoes = Array.isArray(r.secoes) ? r.secoes : []
    const avisos = (r.falhou || []).map(p => `<p class="suave">${esc(FALHA[p] || '')} ${TENTAR}</p>`)
    if (!secoes.length && !avisos.length) avisos.push('<p class="suave">Nenhuma oferta no momento.</p>')
    corpo.innerHTML = avisos.join('') + secoes.map(s => `<h3>${esc(s.titulo)}</h3><ul class="loja-grade">${s.itens.map(cartao).join('')}</ul>`).join('')
  }
  async function carregar() {
    const meu = ++pedido
    corpo.innerHTML = '<p class="suave">Carregando a loja…</p>'
    let r = null
    try { r = await api.get('/api/loja') } catch {}
    if (meu !== pedido || !dlg.open) return // fechou ou pediu de novo enquanto carregava
    if (r) desenhar(r)
    else corpo.innerHTML = `<p class="suave">Não consegui carregar a loja agora. ${TENTAR}</p>`
  }

  bt.addEventListener('click', () => { if (!dlg.open) { dlg.showModal(); carregar() } })
  corpo.addEventListener('click', e => { if (e.target.closest('[data-loja-tentar]')) carregar() })
  $('btLojaComprar').addEventListener('click', () => { dlg.close(); $('btAbrirUx').click() }) // o mesmo botão do topo
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close() }) // clicar fora fecha, como nas outras janelas
  dlg.addEventListener('close', () => { pedido++; corpo.innerHTML = '' })
  // saiu do início (sala, fila, seleção, partida, LoL fechado): a loja fecha sozinha
  new MutationObserver(() => { if (inicio.hidden && dlg.open) dlg.close() }).observe(inicio, { attributes: true, attributeFilter: ['hidden'] })
})()
