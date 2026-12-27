// Nexo — League Classic como no client: Página inicial, Coleção, Runas e Talentos. Só carrega com a aba Classic aberta.
// Ver é aqui; trocar ou comprar runas e montar talentos é na janela do LoL.
'use strict'
;(() => {
  const numero = n => Number(n).toLocaleString('pt-BR')
  const ABAS = [['inicio', 'Página inicial'], ['passe', 'Passe'], ['colecao', 'Coleção'], ['runas', 'Runas'], ['talentos', 'Talentos'], ['loja', 'Loja']]
  const FUNCOES = [['', 'Todas as funções'], ['assassin', 'Assassino'], ['fighter', 'Lutador'], ['mage', 'Mago'], ['marksman', 'Atirador'], ['support', 'Suporte'], ['tank', 'Tanque']]
  const CASAS = [['RED', 'Marcas'], ['YELLOW', 'Selos'], ['BLUE', 'Glifos'], ['QUINT', 'Quintessências']]
  let raiz = null, vez = 0, E2 = {}
  const vivo = v => v === vez && raiz?.isConnected
  const corpo = () => raiz.querySelector('[data-jc-corpo]')
  const img = (p, nome) => { const u = p && api.img(p); return u ? `<img alt="" loading="lazy" src="${esc(u)}">` : `<i>${esc(iniciais(nome))}</i>` }
  const filas = () => E.filas.filter(f => f.grupo === 'jade' && f.disponivel !== false)

  function inicio(v) {
    corpo().innerHTML = `<div class="jc-inicio"><div class="cl-capa-texto"><h1>League Classic</h1><p>O Summoner's Rift de antigamente</p><div data-jc-nivel></div></div>
      <div class="cl-vermelhos">${filas().map(f => `<button type="button" data-fila="${f.id}">Jogar<small>${esc(f.nome)}</small></button>`).join('') || '<span class="suave">Modo indisponível agora.</span>'}</div></div>`
    api.get('/api/classico/resumo').then(r => {
      const alvo = vivo(v) && raiz.querySelector('[data-jc-nivel]')
      if (!alvo) return
      const n = r.nivel, fim = r.passe?.fim && new Date(r.passe.fim)
      alvo.innerHTML = `${n ? `<p class="jc-nivel"><b>Nível ${esc(n.agora)}</b><progress max="${n.total || 1}" value="${n.xp}"></progress><small>${numero(n.xp)} / ${numero(n.total)} EXP</small></p>` : ''}${r.ip == null ? '' : `<p class="jc-ip"><b>${numero(r.ip)}</b> IP</p>`}
        ${r.passe ? `<p><button type="button" class="bt pequeno" data-cl="passe">${esc(r.passe.nome)}</button>${fim > Date.now() ? ` <small>até ${esc(fim.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }))}</small>` : ''}</p>` : ''}`
    }, () => {})
  }

  function campeoes() {
    const b = normal(E2.busca), l = E2.lista.filter(c => (!b || normal(c.nome).includes(b)) && (!E2.funcao || c.funcoes.includes(E2.funcao)) && (!E2.meus || c.tem || c.gratis))
    return l.map(c => `<figure class="${c.tem || c.gratis ? '' : 'sem'}" title="${esc(c.nome)}">${img(c.imagem, c.nome)}<figcaption>${esc(c.nome)}${c.gratis && !c.tem ? '<small>Grátis agora</small>' : ''}</figcaption></figure>`).join('') || '<p class="suave">Nenhum campeão assim.</p>'
  }
  async function colecao(v) {
    const lista = await api.get('/api/classico/campeoes')
    if (!vivo(v)) return
    E2 = { lista, busca: '', funcao: '', meus: false }
    corpo().innerHTML = `<div class="ck-filtros"><input class="busca" type="search" data-jc-busca placeholder="Buscar" aria-label="Buscar campeão" autocomplete="off">
        <select class="busca" data-jc-funcao aria-label="Função">${FUNCOES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><label class="chave"><input type="checkbox" data-jc-meus> Só os que posso jogar</label><span class="suave">${lista.filter(c => c.tem).length} de ${lista.length}</span></div>
      <div class="jc-campeoes" data-jc-lista>${campeoes()}</div>`
  }

  const runaDe = id => E2.runas.find(r => r.id === id)
  function totais(pagina) {
    const soma = new Map()
    for (const ids of Object.values(pagina.casas)) for (const id of ids) {
      const r = runaDe(id)
      for (const [k, n] of Object.entries(r?.stats || {})) { const nome = k + (r.porNivel ? ' por nível' : ''); soma.set(nome, (soma.get(nome) || 0) + Number(n)) }
    }
    return [...soma].filter(([, n]) => n).map(([k, n]) => `<li><span>${esc(k)}</span><b>${n > 0 ? '+' : ''}${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</b></li>`).join('') || '<li class="suave">Página sem bônus.</li>'
  }
  function listaRunas() {
    const b = normal(E2.busca)
    return CASAS.map(([casa, nome]) => {
      const l = E2.runas.filter(r => r.casa === casa && !r.vazia && (!b || normal(r.nome + r.dica).includes(b)) && (!E2.meus || r.tem))
      return l.length ? `<h4>${nome}</h4>${l.map(r => `<p class="${r.tem ? '' : 'sem'}">${img(r.imagem, r.nome)}<span>${esc(r.nome)}<small>${esc(r.dica)}</small></span></p>`).join('')}` : ''
    }).join('') || '<p class="suave">Nenhuma runa assim.</p>'
  }
  function pintarRunas() {
    const p = E2.paginas.find(x => x.n === E2.pagina) || E2.paginas[0]
    corpo().innerHTML = `<div class="jc-runas"><aside><input class="busca" type="search" data-jc-busca placeholder="Buscar runa" aria-label="Buscar runa" autocomplete="off" value="${esc(E2.busca)}"><label class="chave"><input type="checkbox" data-jc-meus ${E2.meus ? 'checked' : ''}> Só as que tenho</label><div data-jc-lista>${listaRunas()}</div></aside>
      <div>${p ? `<div class="ck-troca">${E2.paginas.map(x => `<button type="button" class="${x === p ? 'on' : ''}" data-jc-pagina="${x.n}">${x.n}${x.ativa ? ' ✓' : ''}</button>`).join('')}</div>
        ${CASAS.map(([casa, nome]) => `<div class="jc-casas ${casa}"><small>${nome}</small><div>${p.casas[casa].map(id => { const r = runaDe(id); return `<span class="${r && !r.vazia ? '' : 'vazia'}" title="${esc(r && !r.vazia ? r.nome + '\n' + r.dica : 'Casa vazia')}">${r && !r.vazia ? img(r.imagem, r.nome) : ''}</span>` }).join('')}</div></div>`).join('')}` : '<p class="suave">Nenhuma página de runas.</p>'}
        <button type="button" class="bt" data-abrir-lol>Trocar ou comprar no LoL</button></div>
      <aside><h3>Bônus da página</h3><ul class="jc-bonus">${p ? totais(p) : ''}</ul></aside></div>`
  }
  async function runas(v) {
    const d = await api.get('/api/classico/runas')
    if (!vivo(v)) return
    E2 = { ...d, busca: '', meus: false, pagina: d.paginas.find(p => p.ativa)?.n || 1 }
    pintarRunas()
  }
  function talentos() {
    corpo().innerHTML = '<p class="suave">O LoL não deixa outros programas lerem os Talentos. Para montar os seus, use a janela dele.</p><button type="button" class="bt" data-abrir-lol>Abrir janela do LoL</button>'
  }
  async function abrir(qual) {
    const v = ++vez
    E2 = {}
    for (const b of raiz.querySelectorAll('[data-jc-aba]')) b.classList.toggle('on', b.dataset.jcAba === qual)
    raiz.querySelector('.cl-capa').classList.toggle('jc-lisa', qual !== 'inicio')
    corpo().innerHTML = '<p class="suave" role="status">Carregando…</p>'
    try { await { inicio, colecao, runas, talentos }[qual](v) } catch (e) { if (vivo(v)) corpo().innerHTML = `<p class="suave">${esc(e.message)} <button type="button" class="bt pequeno" data-jc-aba="${qual}">Tentar de novo</button></p>` }
  }
  window.telaClassico = caixa => {
    raiz = document.createElement('div')
    raiz.innerHTML = `<div class="cl-capa classic"><div class="cl-barra">${ABAS.map(([k, n]) => (k === 'passe' || k === 'loja' ? `<button type="button" data-cl="${k}">${n}</button>` : `<button type="button" data-jc-aba="${k}">${n}</button>`)).join('')}</div><div data-jc-corpo></div></div>`
    caixa.replaceChildren(raiz)
    raiz.addEventListener('click', e => {
      const t = e.target.closest('button')
      if (t?.dataset.jcAba) abrir(t.dataset.jcAba)
      else if (t?.dataset.jcPagina) { E2.pagina = Number(t.dataset.jcPagina); pintarRunas() }
    })
    const lista = () => { const x = raiz.querySelector('[data-jc-lista]'); if (x) x.innerHTML = E2.runas ? listaRunas() : campeoes() }
    raiz.addEventListener('input', e => { if (e.target.matches('[data-jc-busca]')) { E2.busca = e.target.value; lista() } })
    raiz.addEventListener('change', e => {
      if (e.target.matches('[data-jc-funcao]')) { E2.funcao = e.target.value; lista() }
      else if (e.target.matches('[data-jc-meus]')) { E2.meus = e.target.checked; lista() }
    })
    abrir('inicio')
  }
})()
