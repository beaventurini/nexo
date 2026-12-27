// Nexo — a Loja como no client (Destaques, Campeões, Skins, Espólios, Acessórios, Empório). Comprar pede confirmação.
'use strict'
;(() => {
  const ABAS = [['destaques', 'Destaques'], ['campeoes', 'Campeões'], ['skins', 'Skins'], ['espolios', 'Espólios'], ['acessorios', 'Acessórios'], ['emporio', '◆ Empório']]
  const LADO = {
    campeoes: [['campeoes', 'Campeões'], ['campeoes/eternos', 'Eternos'], ['campeoes/pacotes', 'Pacotes']],
    skins: [['skins', 'Skins'], ['skins/cromas', 'Cromas'], ['skins/pacotes', 'Pacotes']],
    acessorios: [['acessorios', 'Emotes'], ['acessorios/clash', 'Bilhetes do Clash'], ['acessorios/sentinelas', 'Skins de sentinela'], ['acessorios/icones', 'Ícones'], ['acessorios/bonus', 'Bônus'], ['acessorios/runas', 'Páginas de runas'], ['acessorios/pacotes', 'Pacotes']],
  }
  const FUNCOES = [['assassin', 'Assassino'], ['fighter', 'Lutador'], ['mage', 'Mago'], ['marksman', 'Atirador'], ['support', 'Suporte'], ['tank', 'Tanque']]
  const numero = n => Number(n || 0).toLocaleString('pt-BR')
  const COMPRAVEIS = ['CHAMPION', 'CHAMPION_SKIN', 'EMOTE', 'SUMMONER_ICON', 'WARD_SKIN']
  const NOME_MOEDA = { RP: 'RP', EA: 'Essência Azul' }
  let vistos = new Map()
  const botoes = i => {
    vistos.set(i.tipo + ':' + i.id, i)
    if (i.tem || !COMPRAVEIS.includes(i.tipo)) return ''
    const bt = (m, v) => (v != null ? `<button type="button" class="bt pequeno" data-vi-comprar="${esc(i.tipo)}:${i.id}" data-moeda="${m}">${numero(v)} ${m === 'RP' ? 'RP' : 'EA'}</button>` : '')
    return `<div class="vi-comprar">${bt('RP', i.rp)}${bt('EA', i.ea)}</div>`
  }

  const prazo = fim => {
    const d = Math.ceil((fim - Date.now()) / 86400000)
    return !fim || d < 1 ? '' : d >= 7 ? `${Math.floor(d / 7)}sem` : `${d}d`
  }

  let raiz = null, parte = 'destaques', filtro = {}, pagina = 0, pedido = 0, espera = 0
  const zerar = () => { filtro = { busca: '', ordem: parte === 'emporio' ? 'preco' : 'data', habilitados: parte === 'campeoes', promocao: false, funcao: '' }; pagina = 0 }

  const cartao = i => `<figure class="${i.tem ? 'tem' : ''} t-${esc(i.tipo)}">${i.imagem ? `<img alt="" loading="lazy" decoding="async" src="${esc(api.img(i.imagem) || '')}">` : '<i>◆</i>'}
    ${i.desconto ? `<span class="vi-desc">-${i.desconto}%</span>` : ''}${prazo(i.fim) ? `<span class="vi-prazo">${prazo(i.fim)}</span>` : ''}
    <figcaption>${esc(i.nome)}<b>${i.tem ? 'adquirido' : [i.rp != null && parte !== 'emporio' ? `<span class="rp">${numero(i.rp)}</span>${i.antes ? `<s>${numero(i.antes)}</s>` : ''}` : '', i.ea != null && (i.rp == null || parte === 'emporio') ? `<span class="ea">${numero(i.ea)}</span>` : ''].join('')}</b></figcaption>${botoes(i)}</figure>`

  // banner de Destaques: troca sozinho a cada 8 s, só com a tela à vista e sem o mouse em cima
  let banner = [], slide = 0, relogio = 0
  function pintarBanner(n) {
    clearTimeout(relogio)
    const cx = raiz?.querySelector('.vi-banner')
    if (!cx) return
    cx.hidden = !banner.length
    if (!banner.length) return
    slide = (n + banner.length) % banner.length
    const i = banner[slide], arte = api.img(i.arte)
    cx.innerHTML = `${arte ? `<img alt="" decoding="async" src="${esc(arte)}">` : ''}<div><small>${i.desconto ? `${i.desconto}% de desconto` : 'Novidade'}${prazo(i.fim) ? ` · ${prazo(i.fim)}` : ''}</small><h2>${esc(i.nome)}</h2>${botoes(i)}</div>
      ${banner.length > 1 ? `<nav>${banner.map((x, k) => `<button type="button" data-vi-slide="${k}" class="${k === slide ? 'on' : ''}" aria-label="${esc(x.nome)}"></button>`).join('')}</nav>` : ''}`
    if (banner.length > 1) agendar()
  }
  function agendar() {
    const cx = raiz.querySelector('.vi-banner')
    relogio = setTimeout(() => {
      if (!cx.isConnected) return
      if (document.hidden || cx.matches(':hover, :focus-within') || dlg.open) return agendar()
      pintarBanner(slide + 1)
    }, 8000)
  }

  function moldura() {
    const aba = parte.split('/')[0]
    const caixa = (k, n) => `<label><input type="checkbox" data-vi-marca="${k}" ${filtro[k] ? 'checked' : ''}> ${n}</label>`
    raiz.innerHTML = `<div class="vi-topo"><nav class="es-abas">${ABAS.map(([k, n]) => `<button type="button" data-vi-parte="${k}" class="${k === aba ? 'on' : ''}">${n}</button>`).join('')}</nav>
        <button type="button" class="bt pequeno" data-abrir-lol>Abrir janela do LoL</button></div>
      <div class="vi-corpo ${aba === 'destaques' ? 'largo' : ''}">${aba === 'destaques' ? '' : `<aside>
        ${(LADO[aba] || []).map(([k, n]) => `<button type="button" data-vi-parte="${k}" class="${k === parte ? 'on' : ''}">${n}</button>`).join('')}
        <input type="search" data-vi-busca placeholder="Busca" value="${esc(filtro.busca)}">
        ${caixa('habilitados', 'Exibir habilitados')}
        <select data-vi-ordem>${[['data', 'Data de lançamento'], ['nome', 'Nome'], ['preco', 'Preço']].map(([k, n]) => `<option value="${k}" ${filtro.ordem === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        ${caixa('promocao', 'Promoção')}
        ${parte === 'campeoes' ? FUNCOES.map(([k, n]) => `<label><input type="checkbox" data-vi-funcao="${k}" ${filtro.funcao === k ? 'checked' : ''}> ${n}</label>`).join('') : ''}</aside>`}
        <div class="vi-lista">${aba === 'destaques' ? '<div class="vi-banner" hidden></div>' : ''}<p class="suave mini" role="status"></p><div class="vi-grade ${aba === 'destaques' ? 'destaques' : ''}"></div>
          <button type="button" class="bt" data-vi-mais hidden>Mostrar mais</button></div></div>`
  }

  async function carregar(mais = false) {
    const meu = ++pedido, minha = raiz
    const status = minha.querySelector('[role="status"]'), grade = minha.querySelector('.vi-grade'), bt = minha.querySelector('[data-vi-mais]')
    if (mais) pagina++
    else { pagina = 0; grade.innerHTML = ''; vistos = new Map() }
    bt.hidden = true
    status.textContent = 'Carregando…'
    try {
      const r = await api.post('/api/loja/aba', { parte, pagina, ...filtro, habilitados: parte === 'destaques' ? true : filtro.habilitados })
      if (meu !== pedido || raiz !== minha) return
      if (!mais) { banner = r.banner || []; pintarBanner(0) }
      grade.insertAdjacentHTML('beforeend', r.itens.map(cartao).join(''))
      status.textContent = r.total ? `${numero(r.total)} à venda` : 'Nada à venda aqui agora.'
      bt.hidden = !r.mais
    } catch (e) {
      if (meu === pedido && raiz === minha) status.textContent = e.message || 'Não consegui carregar a loja agora.'
    }
  }

  // a janela de confirmação: o foco começa em "Cancelar"
  const dlg = document.createElement('dialog')
  dlg.id = 'dlgComprar'
  dlg.className = 'dlg pequeno'
  dlg.setAttribute('aria-labelledby', 'comprarTitulo')
  dlg.innerHTML = `<h2 id="comprarTitulo"></h2><p data-texto></p><p class="suave mini">Gasta da sua conta de verdade e pode não ter reembolso.</p><p data-erro role="alert"></p>
    <div class="dlg-rodape"><button type="button" class="bt" data-nao autofocus>Cancelar</button><button type="button" class="bt primario" data-sim></button></div>`
  document.body.append(dlg)
  let compra = null
  function confirmar(i, moeda) {
    const preco = moeda === 'RP' ? i.rp : i.ea
    compra = { tipo: i.tipo, id: i.id, moeda, preco }
    dlg.querySelector('h2').textContent = 'Comprar ' + i.nome + '?'
    dlg.querySelector('[data-texto]').textContent = `Preço: ${numero(preco)} ${NOME_MOEDA[moeda]}.`
    dlg.querySelector('[data-erro]').textContent = ''
    const sim = dlg.querySelector('[data-sim]')
    sim.textContent = `Comprar por ${numero(preco)} ${NOME_MOEDA[moeda]}`
    sim.disabled = false; sim.hidden = false
    dlg.showModal()
  }
  dlg.querySelector('[data-nao]').addEventListener('click', () => dlg.close())
  dlg.querySelector('[data-sim]').addEventListener('click', async e => {
    const sim = e.currentTarget, atual = compra
    if (sim.disabled || !atual) return
    sim.disabled = true; compra = null // um clique, um pedido; para tentar de novo, abre a confirmação outra vez
    try {
      const r = await api.post('/api/loja/comprar', { ...atual, confirmar: true })
      dlg.querySelector('[data-texto]').textContent = `Comprado: ${r.nome}.`
      sim.hidden = true
      if (raiz?.isConnected) carregar()
    } catch (erro) { dlg.querySelector('[data-erro]').textContent = erro.message || 'Não deu certo. Confira no LoL antes de tentar de novo.' }
  })

  window.confirmarCompra = confirmar // as novidades do Início usam a mesma confirmação
  window.telaLoja = capa => {
    const minha = document.createElement('div')
    minha.className = 'es vi'
    capa.replaceChildren(minha)
    raiz = minha; parte = window.parteInicial === 'emporio' ? 'emporio' : 'destaques'; window.parteInicial = ''; zerar()
    minha.addEventListener('click', e => {
      const t = e.target.closest('button')
      if (!t) return
      if (t.dataset.viParte) { parte = t.dataset.viParte; zerar(); moldura(); return carregar() }
      if ('viMais' in t.dataset) return carregar(true)
      if (t.dataset.viSlide) return pintarBanner(Number(t.dataset.viSlide))
      if (t.dataset.viComprar) { const i = vistos.get(t.dataset.viComprar); if (i) confirmar(i, t.dataset.moeda) }
    })
    minha.addEventListener('input', e => {
      if (!e.target.matches('[data-vi-busca]')) return
      filtro.busca = e.target.value
      clearTimeout(espera)
      espera = setTimeout(() => raiz === minha && carregar(), 300)
    })
    minha.addEventListener('change', e => {
      const t = e.target
      if (t.dataset.viMarca) filtro[t.dataset.viMarca] = t.checked
      else if (t.dataset.viFuncao) {
        filtro.funcao = t.checked ? t.dataset.viFuncao : ''
        for (const c of minha.querySelectorAll('[data-vi-funcao]')) c.checked = c === t && t.checked
      } else if (t.matches('[data-vi-ordem]')) filtro.ordem = t.value
      else return
      carregar()
    })
    moldura()
    carregar()
  }
})()
