// Nexo — Espólios como no client: Criação, Santuário e Loja mítica. Só para ver: usar ou comprar é no LoL.
'use strict'
;(() => {
  const CATS = [['todos', 'Tudo', '▦'], ['materiais', 'Materiais', '◆'], ['campeoes', 'Campeões', '♜'], ['skins', 'Skins', '☺'], ['eternos', 'Eternos', '♨'], ['emotes', 'Emotes', '☻'], ['sentinelas', 'Skins de sentinela', '♟'], ['icones', 'Ícones', '◉']]
  const SECOES = [['featured', 'Em destaque'], ['biweekly', 'Quinzenal'], ['weekly', 'Semanal'], ['daily', 'Diário']]
  const numero = n => Number(n || 0).toLocaleString('pt-BR')
  const falta = ms => {
    const m = Math.floor((ms - Date.now()) / 60000)
    return m > 0 ? `${Math.floor(m / 1440)}d ${Math.floor(m / 60) % 24}h ${m % 60}m` : ''
  }
  const img = (p, nome) => (p ? `<img alt="" loading="lazy" src="${esc(api.img(p))}" title="${esc(nome)}">` : '<i></i>')

  const parado = matchMedia('(prefers-reduced-motion: reduce)')

  let dados = null, loja = null, aba = 'criacao', cat = 'todos', ordem = 'nome', busca = '', banner = 0, raiz = null

  const listaCriacao = () => {
    const itens = dados.itens.filter(i => (cat === 'todos' || i.categoria === cat) && i.nome.toLowerCase().includes(busca))
    if (ordem === 'quantidade') itens.sort((a, b) => b.quantidade - a.quantidade)
    else itens.sort((a, b) => a.nome.localeCompare(b.nome))
    return CATS.slice(1).filter(([k]) => cat === 'todos' || k === cat).map(([k, nome]) => {
      const meus = itens.filter(i => i.categoria === k)
      // materiais: só nome e quantidade, sem imagem
      if (k === 'materiais') return `<section><h3>${nome}</h3><div class="es-materiais">${meus.map(i => `<p><span>${esc(i.nome)}</span><b>${numero(i.quantidade)}</b></p>`).join('')}</div></section>`
      return `<section><h3>${nome}</h3>${meus.length ? `<div class="es-grade">${meus.map(i => `<figure>${img(i.imagem, i.nome)}<figcaption>${esc(i.nome)}</figcaption><b>${numero(i.quantidade)}</b></figure>`).join('')}</div>` : ''}</section>`
    }).join('')
  }
  function criacao() {
    const m = dados.moedas
    const moeda = (v, nome, cor) => `<span title="${nome}"><i class="${cor}"></i>${numero(v || 0)}<small>${nome}</small></span>`
    return `<div class="es-criacao"><nav class="es-cats">${CATS.map(([k, n, s]) => `<button type="button" data-es-cat="${k}" class="${k === cat ? 'on' : ''}" title="${n}" aria-label="${n}">${s}</button>`).join('')}</nav>
      <div class="es-coluna"><div class="es-filtros"><input type="search" data-es-busca placeholder="Buscar" value="${esc(busca)}">
        <select data-es-ordem><option value="nome">Alfabético</option><option value="quantidade" ${ordem === 'quantidade' ? 'selected' : ''}>Quantidade</option></select></div>
        <div class="es-lista">${listaCriacao()}</div>
        <footer class="es-moedas">${moeda(m.essenciaLaranja, 'Laranja', 'laranja')}${moeda(m.essenciaAzul, 'Azul', 'azul')}${moeda(m.chaves, 'Chaves', 'chaves')}${moeda(m.essenciaMitica, 'Mítica', 'mitica')}</footer></div>
      <p class="es-nota suave">Para abrir, criar ou desencantar, use a janela do LoL.<br><button type="button" class="bt" data-abrir-lol>Abrir janela do LoL</button></p></div>`
  }
  // o painel "Chances de espólio" do client: quanto cada nível sai e quanto falta para a garantia
  let chances = null
  const pct = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%'
  function painelChances() {
    const d = chances.dados
    if (!d) return `<div class="es-chances"><p>${esc(chances.erro || 'Carregando…')}</p></div>`
    return `<div class="es-chances">${d.niveis.map(n => `<p><b>Nível ${esc(n.nome)}</b><span>${pct(n.chance)}</span><small>${numero(n.premios)} ${n.premios === 1 ? 'prêmio possível' : 'prêmios possíveis'}</small></p>`).join('')}
      ${d.garantiaS ? `<small>Nível S garantido em até ${d.garantiaS} invocações${d.garantiaA ? ` e nível A em até ${d.garantiaA}` : ''}.${d.feitas == null ? '' : ` Você fez ${numero(d.feitas)} desde o último S.`}</small>` : ''}${d.moeda ? `<small>Cada invocação usa 1 ${esc(d.moeda)}.</small>` : ''}</div>`
  }
  async function verChances() {
    const b = dados.santuario[banner]
    if (chances && chances.id === b.id) { chances = null; return desenhar() }
    const minha = chances = { id: b.id }
    desenhar()
    try { minha.dados = await api.post('/api/espolios/chances', { id: b.id }) } catch (e) { minha.erro = e.message }
    if (chances === minha && aba === 'santuario') desenhar()
  }
  function santuario() {
    const l = dados.santuario
    if (!l) return '<p class="suave es-vazio">O LoL não entregou o Santuário agora.</p>'
    if (!l.length) return '<p class="suave es-vazio">Nenhum banner no ar agora.</p>'
    banner = Math.min(banner, l.length - 1)
    const b = l[banner]
    return `<div class="es-santuario"><nav>${l.map((x, i) => `<button type="button" data-es-banner="${i}" class="${i === banner ? 'on' : ''}" aria-label="${esc(x.nome)}">${img(x.arte, x.nome)}</button>`).join('')}</nav>
      <div class="es-banner">${b.video ? `<video muted loop playsinline ${parado.matches ? 'preload="none"' : 'autoplay'} src="${esc(api.video(b.video))}" ${b.arte ? `poster="${esc(api.img(b.arte))}"` : ''}></video>` : img(b.arte, b.nome)}<div>${falta(b.fim) ? `<small>Acaba em ${falta(b.fim)}</small>` : ''}<h2>${esc(b.nome)}</h2></div>
        <footer><button type="button" class="bt fantasma" data-es-chances>${chances && chances.id === b.id ? 'Esconder chances' : 'Chances de espólio'}</button> <button type="button" class="bt" data-abrir-lol>Invocar na janela do LoL</button></footer>${chances && chances.id === b.id ? painelChances() : ''}</div></div>`
  }
  function mitica() {
    if (!loja) return '<p class="suave es-vazio" role="status">Carregando a loja mítica…</p>'
    if (loja.erro) return `<p class="suave es-vazio">${esc(loja.erro)}</p>`
    const secoes = SECOES.map(([k, nome]) => ({ k, nome, itens: (loja.secoes.find(s => s.id === 'mitica-' + k)?.itens || []).filter(i => i.nome.toLowerCase().includes(busca)) })).filter(s => s.itens.length)
    return `<div class="es-mitica"><aside><input type="search" data-es-busca placeholder="Pesquisar" value="${esc(busca)}">
        ${SECOES.map(([k, n]) => `<button type="button" data-es-ir="${k}">${n}</button>`).join('')}
        <p class="suave">Essência mítica: ${numero(dados.moedas.essenciaMitica || 0)}</p><button type="button" class="bt pequeno" data-abrir-lol>Comprar no LoL</button></aside>
      <div class="es-lista">${secoes.map(s => {
        const fim = falta(Math.min(...s.itens.map(i => i.terminaEm || Infinity).filter(Number.isFinite), Infinity))
        return `<section data-es-secao="${s.k}"><h3>${s.nome}${fim ? ` <small>atualiza em ${fim}</small>` : ''}</h3><div class="es-ofertas ${s.k === 'biweekly' ? 'altas' : ''}">${s.itens.map(i =>
          `<figure>${img(i.imagem, i.nome)}<figcaption>${esc(i.nome)}<b class="${i.tem ? 'tem' : ''}">${i.tem ? 'Você já tem' : '◆ ' + numero(i.preco)}</b></figcaption></figure>`).join('')}</div></section>`
      }).join('') || '<p class="suave es-vazio">Nada para mostrar.</p>'}</div></div>`
  }
  function desenhar() {
    if (!raiz?.isConnected || !dados) return
    const abaBt = (k, n) => `<button type="button" data-es-aba="${k}" class="${aba === k ? 'on' : ''}">${n}</button>`
    raiz.innerHTML = `<nav class="es-abas">${abaBt('criacao', 'Criação')}${abaBt('santuario', 'Santuário')}${abaBt('mitica', 'Loja mítica')}</nav>${{ criacao, santuario, mitica }[aba]()}`
  }
  async function buscarLoja() {
    loja = null
    try { loja = await api.get('/api/loja') } catch (e) { loja = { erro: e.message, secoes: [] } }
    if (aba === 'mitica') desenhar()
  }

  window.telaEspolios = async capa => {
    const meu = document.createElement('div')
    meu.className = 'es'
    meu.innerHTML = '<p class="suave" role="status">Carregando os espólios…</p>'
    capa.replaceChildren(meu)
    raiz = meu; dados = null; loja = null; busca = ''
    if (window.parteInicial === 'santuario') aba = 'santuario'
    window.parteInicial = ''
    meu.addEventListener('click', e => {
      const t = e.target.closest('button')
      if (!t) return
      if (t.dataset.esAba) { aba = t.dataset.esAba; busca = ''; if (aba === 'mitica' && !loja) buscarLoja(); return desenhar() }
      if (t.dataset.esCat) { cat = t.dataset.esCat; return desenhar() }
      if ('esChances' in t.dataset) return verChances()
      if (t.dataset.esBanner) { banner = Number(t.dataset.esBanner); chances = null; return desenhar() }
      if (t.dataset.esIr) return meu.querySelector(`[data-es-secao="${t.dataset.esIr}"]`)?.scrollIntoView({ block: 'start' })
    })
    // a busca troca só a lista, para o campo não perder o foco
    meu.addEventListener('input', e => {
      if (!e.target.matches('[data-es-busca]')) return
      busca = e.target.value.toLowerCase()
      const d = document.createElement('div')
      d.innerHTML = aba === 'mitica' ? mitica() : criacao()
      meu.querySelector('.es-lista').replaceChildren(...d.querySelector('.es-lista').childNodes)
    })
    meu.addEventListener('change', e => { if (e.target.matches('[data-es-ordem]')) { ordem = e.target.value; desenhar() } })
    try {
      const r = await api.get('/api/espolios')
      if (raiz !== meu) return
      dados = r
      if (aba === 'mitica') buscarLoja()
      desenhar()
    } catch (e) {
      if (raiz === meu) meu.innerHTML = `<p class="suave">${esc(e.message)}</p><button type="button" class="bt" data-abrir-lol>Abrir janela do LoL</button>`
    }
  }
})()
