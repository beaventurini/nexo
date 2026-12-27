// Nexo — a página inicial como no client: novidades à esquerda, a escolhida à direita e as notas de atualização.
// Só carrega com o Início aberto; cada novidade é buscada ao ser escolhida e só uma fica montada.
'use strict'
;(() => {
  const numero = n => Number(n).toLocaleString('pt-BR')
  let vez = 0

  const botao = b => {
    if (b.tipo === 'jogar') {
      const f = b.fila && E.filas.find(x => Number(x.id) === b.fila && x.disponivel !== false)
      return f ? `<button type="button" class="nv-acao" data-fila="${f.id}">${esc(b.nome)}</button>` : `<button type="button" class="nv-acao" data-cl="jogar">${esc(b.nome)}</button>`
    }
    if (b.tipo === 'santuario') return `<button type="button" class="nv-acao" data-cl="espolios" data-parte="santuario">${esc(b.nome)}</button>`
    if (b.tipo === 'loja') return `<button type="button" class="nv-acao" data-cl="loja" data-parte="${b.emporio ? 'emporio' : ''}">${esc(b.nome)}</button>`
    return `<button type="button" class="nv-acao site" data-nv-site="${esc(b.url)}" title="Abre no navegador">${esc(b.nome)} ↗</button>`
  }

  // caixa: onde desenhar; semNovidades: a capa de sempre ("Seus campeões"), que continua na lista
  window.telaNovidades = async (caixa, capaDeSempre) => {
    const meu = ++vez, vivo = () => meu === vez && caixa.isConnected
    let lista = [], pedido = 0, skins = []
    caixa.innerHTML = '<div class="nv"><nav class="nv-lista" aria-label="Novidades"></nav><div class="nv-corpo"><p class="suave" role="status">Carregando as novidades…</p></div></div>'
    const nav = caixa.querySelector('.nv-lista'), corpo = caixa.querySelector('.nv-corpo')
    try { lista = await api.get('/api/novidades') } catch {}
    if (!vivo()) return
    if (!lista.length) { caixa.replaceChildren(); return capaDeSempre(caixa) }
    nav.innerHTML = lista.map(n => `<button type="button" data-nv="${esc(n.id)}">${n.arte ? `<img alt="" loading="lazy" src="${esc(api.img(n.arte) || '')}">` : ''}<span>${esc(n.titulo)}</span></button>`).join('')
      + '<button type="button" data-nv="_minha"><span>Seus campeões</span></button>'

    async function abrir(id) {
      const p = ++pedido, n = lista.find(x => x.id === id)
      for (const b of nav.children) b.classList.toggle('on', b.dataset.nv === id)
      corpo.replaceChildren(); skins = []
      if (id === '_minha') return capaDeSempre(corpo)
      if (n?.notas) {
        const f = document.createElement('iframe')
        f.className = 'nv-notas'; f.title = 'Notas de atualização'; f.src = n.notas
        f.setAttribute('sandbox', 'allow-scripts allow-same-origin'); f.referrerPolicy = 'no-referrer'
        return corpo.append(f)
      }
      corpo.innerHTML = '<p class="suave" role="status">Carregando…</p>'
      let d
      try { d = await api.post('/api/novidades', { id }) } catch (e) {
        if (vivo() && p === pedido) corpo.innerHTML = `<p class="suave">${esc(e.message)} <button type="button" class="bt pequeno" data-nv="${esc(id)}">Tentar de novo</button></p>`
        return
      }
      if (!vivo() || p !== pedido) return
      skins = d.skins
      corpo.innerHTML = `<div class="nv-pagina ${skins.length ? 'com-skins' : ''}">${d.arte ? `<img class="cl-fundo" alt="" src="${esc(api.img(d.arte) || '')}">` : ''}
        <div class="nv-texto">${d.sobre ? `<p class="nv-sobre">${esc(d.sobre)}</p>` : ''}<h1>${esc(d.titulo || n?.titulo)}</h1>${d.texto ? `<p>${esc(d.texto)}</p>` : ''}
          ${d.botoes.length ? `<div class="nv-acoes">${d.botoes.map(botao).join('')}</div>` : ''}</div>
        ${skins.length ? `<div class="nv-skins">${skins.map((s, i) => `<figure>${avatar(s.imagem, s.nome)}<figcaption>${esc(s.nome)}${s.tem ? '<small>Você já tem</small>'
          : s.rp != null ? `<button type="button" class="bt pequeno" data-nv-comprar="${i}">${s.antes ? `<s>${numero(s.antes)}</s> ` : ''}${numero(s.rp)} RP</button>` : ''}</figcaption></figure>`).join('')}</div>` : ''}</div>`
    }
    caixa.firstElementChild.addEventListener('click', e => {
      const t = e.target.closest('button')
      if (!t) return
      if (t.dataset.nv) abrir(t.dataset.nv)
      else if (t.dataset.nvSite) acao('/api/abrir-site', { url: t.dataset.nvSite })
      else if (t.dataset.nvComprar) window.confirmarCompra?.(skins[t.dataset.nvComprar], 'RP')
    })
    abrir(lista[0].id)
  }
})()
