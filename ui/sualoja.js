// Nexo — Sua Loja como no client: cartas para revelar, e a oferta aberta com a arte e a compra (sempre com confirmação).
'use strict'
;(() => {
  const numero = n => Number(n).toLocaleString('pt-BR')
  const RARIDADE = { Epic: 'Épica', Legendary: 'Lendária', Mythic: 'Mítica', Ultimate: 'Suprema', Rare: 'Rara' }
  let raiz = null, loja = null, rp = null, aberta = null, ocupado = false

  const dlg = document.createElement('dialog')
  dlg.id = 'dlgOferta'; dlg.className = 'dlg'
  dlg.setAttribute('aria-labelledby', 'ofertaTitulo')
  document.body.append(dlg)

  const desconto = o => Math.round(100 - 100 * o.por / o.de)
  function pintar() {
    if (!raiz?.isConnected) return
    const fim = new Date(loja.fim)
    raiz.innerHTML = `<h2>Sua Loja</h2><div class="cl-ofertas">${loja.ofertas.map((o, i) => (o.revelada
      ? `<button type="button" class="cl-oferta" data-sl-ver="${i}">${avatar(o.imagem, o.nome)}<b>-${desconto(o)}%</b><span>${esc(o.nome)}</span><small><s>${numero(o.de)}</s> ${numero(o.por)} RP${o.tem ? ' · você já tem' : ''}</small></button>`
      : `<button type="button" class="cl-oferta fechada" data-sl-revelar="${i}"><span>?</span><small>Clique para revelar</small></button>`)).join('')}</div>
      <p class="suave">${Number.isNaN(fim.getTime()) ? '' : `Vale até ${esc(fim.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }))}.`}</p>`
  }
  function detalhe(estado = '') {
    const o = aberta, falta = rp == null ? 0 : o.por - rp
    dlg.innerHTML = `<div class="sl-oferta">${o.arte ? `<img alt="" src="${esc(api.img(o.arte) || '')}">` : ''}<div><h2 id="ofertaTitulo">${esc(o.nome)}</h2>
        <p class="suave">${esc(nomeCampeao(o.campeaoId))}${RARIDADE[o.raridade] ? ' · Skin ' + RARIDADE[o.raridade] : ''}</p><p class="sl-preco"><b>-${desconto(o)}%</b> <s>${numero(o.de)}</s> ${numero(o.por)} RP</p>
        ${rp == null ? '' : `<p class="suave">Você tem ${numero(rp)} RP.</p>`}<p role="status">${esc(estado)}</p>
        <div class="dlg-rodape"><button type="button" class="bt" data-fechar autofocus>Voltar</button>${o.tem ? '<span class="suave">Você já tem</span>' : falta > 0 ? '<button type="button" class="bt primario" disabled>RP insuficiente</button>'
          : `<button type="button" class="bt primario" data-sl-comprar>Comprar por ${numero(o.por)} RP</button>`}</div></div></div>`
  }
  // o primeiro clique só pergunta; o segundo compra
  dlg.addEventListener('click', async e => {
    if (e.target === dlg) return dlg.close()
    const t = e.target.closest('button'), o = aberta
    if (!t || ocupado || !o) return
    if ('slComprar' in t.dataset) {
      detalhe('Isso gasta RP da sua conta de verdade e pode não ter reembolso.')
      const b = dlg.querySelector('[data-sl-comprar]')
      delete b.dataset.slComprar; b.dataset.slSim = ''; b.textContent = `Confirmar: gastar ${numero(o.por)} RP`
      dlg.querySelector('[data-fechar]').focus()
    } else if ('slSim' in t.dataset) {
      ocupado = true; t.disabled = true
      try {
        await api.post('/api/sua-loja/comprar', { id: o.id, preco: o.por, confirmar: true })
        o.tem = true; if (rp != null) rp -= o.por
        detalhe('Comprado!'); pintar()
      } catch (x) { detalhe(x.message) } finally { ocupado = false }
    }
  })
  dlg.addEventListener('close', () => { dlg.replaceChildren(); aberta = null })

  window.telaSuaLoja = async (caixa, dados) => {
    raiz = document.createElement('div')
    raiz.className = 'cl-sualoja'
    caixa.replaceChildren(raiz)
    const minha = raiz
    loja = dados; rp = null
    pintar()
    api.get('/api/carteira').then(w => { rp = w.rp }, () => {})
    raiz.addEventListener('click', async e => {
      const t = e.target.closest('button')
      if (!t) return
      if (t.dataset.slVer) { aberta = loja.ofertas[t.dataset.slVer]; detalhe(); return dlg.showModal() }
      if (!t.dataset.slRevelar || ocupado) return
      ocupado = true; t.disabled = true
      try {
        await api.post('/api/sua-loja/revelar', { id: loja.ofertas[t.dataset.slRevelar].id })
        const nova = await api.get('/api/sua-loja')
        if (raiz === minha && nova.ativa) { loja = nova; pintar() }
      } catch (x) { aviso(x.message, 'erro'); t.disabled = false } finally { ocupado = false }
    })
  }
})()
