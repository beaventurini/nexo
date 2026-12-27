// Nexo — abas "Perfil" e "Coleção" do início. Busca só quando a aba abre; ao sair, solta dados e imagens.
'use strict'
;(() => {
  const css = document.createElement('link')
  css.rel = 'stylesheet'; css.href = 'colecao.css'
  document.head.append(css)

  const abas = document.querySelector('[data-aba-fila="jogar"]').parentElement
  const criar = (chave, nome) => {
    const bt = document.createElement('button')
    bt.className = 'aba'; bt.setAttribute('role', 'tab'); bt.dataset.abaFila = chave; bt.textContent = nome
    abas.append(bt)
    const div = document.createElement('div')
    div.id = chave === 'perfil' ? 'abaPerfil' : 'abaColecao'
    div.hidden = true
    div.setAttribute('aria-live', 'polite')
    $('abaHistorico').after(div)
    return div
  }
  const telaColecao = criar('colecao', 'Coleção'), telaPerfil = criar('perfil', 'Perfil')
  const TENTAR = '<p class="suave">Não consegui carregar agora. <button class="bt pequeno" data-tentar>Tentar de novo</button></p>'
  const numero = n => Number(n).toLocaleString('pt-BR')
  let pedido = 0, pedidoPerfil = 0

  // ---------- Perfil ----------
  async function abrirPerfilAba() {
    const meu = ++pedidoPerfil
    telaPerfil.innerHTML = '<p class="suave">Carregando perfil…</p>'
    let p, jogos = []
    try { p = await api.post('/api/perfil/ver', {}) } catch { if (meu === pedidoPerfil) telaPerfil.innerHTML = TENTAR; return }
    try { jogos = await api.post('/api/perfil/historico', {}) } catch { jogos = null }
    // v2: como no client, o fundo é a arte do seu campeão principal e a pontuação de maestria aparece junto
    let arte = '', total = null
    if (document.documentElement.dataset.versao === '2') {
      try {
        const m = await api.get('/api/colecao')
        total = m.reduce((s, x) => s + x.nivel, 0)
        const [k] = m.length ? await api.post('/api/colecao/skins', { campeaoId: m[0].campeaoId }) : []
        arte = api.img(k?.arte || k?.imagem) || ''
      } catch {}
    }
    if (meu !== pedidoPerfil) return
    const elo = (rotulo, r) => {
      const total = r ? r.vitorias + r.derrotas : 0
      return `<div class="col-cartao" data-selo="${rotulo === 'Flex' ? 'flex' : 'solo'}"><i class="col-selo" data-elo="${esc(String(r?.tier || r?.elo || '').toUpperCase())}"></i><small class="suave">${rotulo}</small><b>${r ? esc(textoRanque(r)) : 'Sem elo'}</b>${total ? `<small class="suave">${r.vitorias} V · ${r.derrotas} D · ${Math.round(100 * r.vitorias / total)}%</small>` : ''}</div>`
    }
    telaPerfil.innerHTML = `${arte ? `<img class="col-fundo" src="${esc(arte)}" alt="">` : ''}<div class="col-topo"><button type="button" class="col-icone" data-col-icones title="Mudar ícone" aria-label="Mudar ícone">${avatar(caminhoIcone(p.iconeId), p.nome)}</button><div><div class="nome">${nomeComTag(p.nome)}</div>
        <div class="suave">Nível ${esc(p.nivel)}</div></div></div>
      <div class="col-cartoes">${p.honra !== undefined ? `<div class="col-cartao" data-selo="honra"><i class="col-selo honra"></i><small class="suave">Honra</small><b>${p.honra ? `Nível ${esc(p.honra.nivel)}${p.honra.etapa ? ` · etapa ${esc(p.honra.etapa)}` : ''}` : 'Não carregou'}</b></div>` : ''}
        ${p.ranque ? elo('Solo/Duo', p.ranque.solo) + elo('Flex', p.ranque.flex) : ''}${total != null ? `<div class="col-cartao" data-selo="maestria">${p.maestrias?.[0] ? avatarCampeao(p.maestrias[0].campeaoId, 'col-campeao') : ''}<small class="suave">Pontuação de maestria</small><b>${numero(total)}</b></div>` : ''}</div>
      <h3>Maiores maestrias</h3><ul class="col-linhas">${(p.maestrias || []).map(m => `<li>${avatarCampeao(m.campeaoId, 'peq')}<span><b>${esc(nomeCampeao(m.campeaoId))}</b><small class="suave">Nível ${esc(m.nivel)} · ${numero(m.pontos)} pontos</small></span></li>`).join('') || '<li class="suave">Nada por aqui ainda.</li>'}</ul>
      <h3>Partidas recentes</h3><ul class="col-linhas">${!jogos ? '<li class="suave">Não consegui carregar as partidas.</li>' : jogos.slice(0, 8).map(m => `<li>${avatarCampeao(m.campeaoId, 'peq')}<span><b>${esc(m.colocacao ? m.colocacao + 'º' : m.vitoria ? 'Vitória' : 'Derrota')} · ${esc(nomeModo(m))}</b><small class="suave">${m.abates}/${m.mortes}/${m.assistencias} · ${esc(quando(m.data))}</small></span></li>`).join('') || '<li class="suave">Nenhuma partida recente.</li>'}</ul>`
  }

  // ---------- Coleção: campeões por maestria → skins do campeão → arte e cromas ----------
  const V2 = document.documentElement.dataset.versao === '2'
  let gratis = new Set(), eternos = {}, maestrias = null, retratos = null, skins = [], campeao = 0, skin = 0
  // as abas da coleção, na ordem do client; a de campeões é a daqui, as outras vêm de colecaoAbas.js
  const ABAS = [['campeoes', 'Campeões'], ['skins', 'Skins'], ['emotes', 'Emotes'], ['runas', 'Runas'], ['feiticos', 'Feitiços'], ['itens', 'Itens'], ['icones', 'Ícones'], ['sentinelas', 'Sentinelas'], ['cromas', 'Cromas'], ['finalizadores', 'Finalizadores']]
  // os dois filtros do client: como agrupar e em que ordem; "exibir desabilitadas" mostra os que você não tem
  let grupo = 'posicao', ordem = 'maestria', desabilitados = false, meus = null
  const GRUPOS = [['todos', 'Todos os Campeões'], ['posicao', 'Posição mais popular'], ['funcao', 'Função'], ['propriedade', 'Propriedade']]
  const ORDENS = [['nome', 'Ordem alfabética ▲'], ['maestria', 'Maestria de Campeões'], ['sazonal', 'Maestria Sazonal'], ['eternos', 'Marcos de Eternos']]
  const FUNCOES = [['assassin', 'Assassino'], ['fighter', 'Lutador'], ['mage', 'Mago'], ['marksman', 'Atirador'], ['support', 'Suporte'], ['tank', 'Tanque']]
  const opcoes = (lista, atual) => lista.map(([v, n]) => `<option value="${v}" ${v === atual ? 'selected' : ''}>${n}</option>`).join('')
  const barra = atual => `<div class="col-sub">${ABAS.map(([k, n]) => `<button type="button" class="${k === atual ? 'on' : ''}" data-col-aba="${k}">${n}</button>`).join('')}</div>`
  function outraAba(chave) {
    const meu = ++pedido
    campeao = 0
    telaColecao.innerHTML = `${barra(chave)}<div data-col-corpo><p class="suave">Carregando…</p></div>`
    const abrir = () => { if (meu === pedido) window.ColecaoAbas.abrir(chave, telaColecao.querySelector('[data-col-corpo]')) }
    if (window.ColecaoAbas) return abrir()
    const s = document.createElement('script')
    s.src = 'colecaoAbas.js'; s.onload = abrir
    s.onerror = () => { s.remove(); if (meu === pedido) telaColecao.querySelector('[data-col-corpo]').innerHTML = TENTAR }
    document.head.append(s)
  }
  async function abrirColecao() {
    window.ColecaoAbas?.soltar()
    const meu = ++pedido
    campeao = 0
    telaColecao.innerHTML = '<p class="suave">Carregando coleção…</p>'
    let m
    try { m = await api.get('/api/colecao') } catch { if (meu === pedido) telaColecao.innerHTML = TENTAR; return }
    if (meu !== pedido) return
    maestrias = new Map(m.map(x => [x.campeaoId, x]))
    const buscaHtml = '<input class="busca" type="search" placeholder="Buscar campeão" aria-label="Buscar campeão" autocomplete="off">'
    const filtros = `<label class="chave"><input type="checkbox" data-col-desab ${desabilitados ? 'checked' : ''}> Exibir desabilitadas</label>
      <select class="busca" data-col-grupo aria-label="Agrupar campeões">${opcoes(GRUPOS, grupo)}</select>
      <select class="busca" data-col-ordem aria-label="Ordem dos campeões">${opcoes(ORDENS, ordem)}</select>`
    if (!V2) {
      telaColecao.innerHTML = `${barra('campeoes')}${buscaHtml}${filtros}
        <p class="suave mini">Clique para ver as skins e os cromas.</p><div data-col-lista></div>`
      return pintarCampeoes('')
    }
    try { retratos = await api.get('/api/colecao/retratos') } catch { retratos = {} }
    if (meu !== pedido) return
    telaColecao.innerHTML = `${barra('campeoes')}
      <div class="col-duas"><div class="col-lado"><div class="col-total"><b>${numero(m.reduce((s, x) => s + x.nivel, 0))}</b><small>Nível de maestria total</small><span data-col-eternos></span></div>${buscaHtml}${filtros}
        <p class="suave mini">Clique num campeão para ver skins e cromas.</p></div><div data-col-lista></div></div>`
    pintarCampeoes('')
    api.get('/api/colecao/campeoes').then(l => {
      if (meu !== pedido) return
      gratis = new Set(l.filter(c => c.gratis).map(c => c.id)); meus = new Set(l.filter(c => c.tem).map(c => c.id))
      pintarCampeoes(telaColecao.querySelector('input.busca')?.value || '')
    }, () => {})
    api.get('/api/colecao/eternos').then(e => {
      const alvo = meu === pedido && telaColecao.querySelector('[data-col-eternos]')
      if (meu === pedido) { eternos = e?.porCampeao || {}; if (ordem === 'eternos') pintarCampeoes(telaColecao.querySelector('input.busca')?.value || '') }
      if (alvo && Number.isFinite(e?.marcos)) alvo.innerHTML = `<b>${numero(e.marcos)}</b><small>Marcos de eternos</small>`
    }).catch(() => {})
  }
  function pintarCampeoes(busca) {
    const b = normal(busca), pts = c => maestrias.get(c.id)?.pontos || 0
    const valor = { nome: () => 0, maestria: pts, sazonal: c => (maestrias.get(c.id)?.marco || 0) * 1e9 + pts(c), eternos: c => (eternos[c.id]?.marcos || 0) * 1e9 + pts(c) }[ordem]
    // sem "exibir desabilitadas" ficam os seus e os grátis da semana, como no client
    const lista = E.campeoes.filter(c => c.id < 10000 && (!b || normal(c.nome).includes(b)) && (desabilitados || !meus || meus.has(c.id) || gratis.has(c.id)))
      .sort((x, y) => valor(y) - valor(x) || x.nome.localeCompare(y.nome))
    const item = c => {
      const m = maestrias.get(c.id)
      return `<button class="col-item ${meus && !meus.has(c.id) ? 'sem' : ''}" data-col-campeao="${c.id}">${gratis.has(c.id) ? '<i class="col-gratis" title="Grátis esta semana">Grátis</i>' : ''}${avatar(retratos?.[c.id] || c.icone || caminhoCampeao(c.id), c.nome)}<b>${esc(c.nome)}</b><small class="suave">${m ? `Nível ${esc(m.nivel)} · ${numero(m.pontos)}` : 'Sem maestria'}</small></button>`
    }
    const vazio = '<p class="suave">Nenhum campeão com esse nome.</p>'
    const alvo = telaColecao.querySelector('[data-col-lista]')
    // buscando vem tudo junto; em "Função" e "Propriedade" o mesmo campeão pode entrar em mais de um grupo
    const por = (nome, teste) => [nome, lista.filter(teste)]
    const grupos = b || grupo === 'todos' ? [['', lista]]
      : grupo === 'funcao' ? [...FUNCOES.map(([f, nome]) => por(nome, c => c.funcoes?.includes(f))), por('Outros', c => !c.funcoes?.length)]
      : grupo === 'propriedade' ? [por('Grátis para jogar', c => gratis.has(c.id)), por('Habilitados', c => !meus || meus.has(c.id)), por('Não habilitados', c => meus && !meus.has(c.id))]
      : [['TOP', 'Rota superior'], ['JUNGLE', 'Selva'], ['MIDDLE', 'Rota do meio'], ['BOTTOM', 'Atirador'], ['UTILITY', 'Suporte'], ['', 'Outros']].map(([r, nome]) => por(nome, c => (c.rotas?.[0] || '') === r))
    alvo.innerHTML = lista.length ? grupos.filter(([, l]) => l.length).map(([nome, l]) => `${nome ? `<h3>${nome}</h3>` : ''}<div class="col-grade">${l.map(item).join('')}</div>`).join('') : vazio
  }
  // a ficha que o client mostra ao passar o mouse: maestria, notas da temporada e eternos
  const ficha = document.createElement('div')
  ficha.className = 'col-ficha'; ficha.hidden = true; ficha.setAttribute('role', 'tooltip')
  document.body.append(ficha)
  function mostrarFicha(bt) {
    const id = Number(bt.dataset.colCampeao), m = maestrias?.get(id), et = eternos[id]
    if (!V2 || (!m && !et && !gratis.has(id))) return esconderFicha()
    const alvo = m ? m.noNivel + m.falta : 0
    ficha.innerHTML = `<b>${esc(nomeCampeao(id))}</b>${gratis.has(id) && !meus?.has(id) ? '<small>Grátis esta semana</small>' : ''}
      ${m ? `<p>Maestria nível ${esc(m.nivel)}</p>${alvo ? `<progress max="${alvo}" value="${m.noNivel}"></progress><small>${numero(m.noNivel)} / ${numero(alvo)} pontos</small>` : ''}${m.marcasPara ? `<small>Marcas de maestria: ${numero(m.marcas)} / ${numero(m.marcasPara)}</small>` : ''}
        ${m.nota ? `<small>Melhor nota da temporada: <b>${esc(m.nota)}</b></small>` : ''}${m.marco != null ? `<small>Marco da temporada: ${esc(m.marco)}${m.proximas?.length ? ` · próximo: ${m.proximas.map(p => `${p.n}x ${esc(p.nota)}`).join(', ')}` : ''}</small>` : ''}` : '<p>Sem maestria ainda</p>'}
      ${et?.series.length ? `<p>Eternos · ${numero(et.marcos)} marcos</p>${et.series.map(s => `<small>${esc(s.nome)}: ${s.tem}/${s.de}</small>`).join('')}` : ''}`
    ficha.hidden = false
    const r = bt.getBoundingClientRect(), l = ficha.offsetWidth, a = ficha.offsetHeight
    ficha.style.left = Math.max(8, Math.min(innerWidth - l - 8, r.right + 8 + l > innerWidth ? r.left - l - 8 : r.right + 8)) + 'px'
    ficha.style.top = Math.max(8, Math.min(innerHeight - a - 8, r.top)) + 'px'
  }
  function esconderFicha() { ficha.hidden = true }
  for (const ev of ['mouseover', 'focusin']) telaColecao.addEventListener(ev, e => { const b = e.target.closest?.('[data-col-campeao]'); b ? mostrarFicha(b) : esconderFicha() })
  for (const ev of ['mouseleave', 'focusout', 'click', 'wheel']) telaColecao.addEventListener(ev, esconderFicha, { passive: true })

  async function abrirSkins(id) {
    const meu = ++pedido
    campeao = id
    telaColecao.innerHTML = '<p class="suave">Carregando skins…</p>'
    try { skins = await api.post('/api/colecao/skins', { campeaoId: id }) } catch { if (meu === pedido) telaColecao.innerHTML = TENTAR; return }
    if (meu !== pedido) return
    skin = skins[0]?.id || 0
    pintarSkins()
  }
  function pintarSkins() {
    const k = skins.find(x => x.id === skin)
    const arte = k && api.img(k.arte || k.imagem)
    const tem = skins.filter(x => x.tem).length
    telaColecao.innerHTML = `<button class="bt pequeno fantasma" data-voltar>← Campeões</button>
      <h3>${esc(nomeCampeao(campeao))} <small class="suave">você tem ${tem} de ${skins.length} skins</small></h3>
      ${k ? `${arte ? `<img class="col-arte" src="${esc(arte)}" alt="${esc(k.nome)}">` : ''}<p><b>${esc(k.nome)}</b> ${k.tem ? '' : '<span class="suave">(você não tem)</span>'}</p>` : ''}
      ${k?.cromas.length ? `<h4>Cromas</h4><div class="col-grade">${k.cromas.map(c => `<div class="col-item ${c.tem ? '' : 'sem'}">${avatar(c.imagem, c.nome)}<small>${esc(c.nome)}</small><small class="suave">${c.tem ? '✓ Você tem' : 'Não tem'}</small></div>`).join('')}</div>` : ''}
      <h4>Skins</h4><div class="col-grade">${skins.map(x => `<button class="col-item ${x.tem ? '' : 'sem'} ${x.id === skin ? 'sel' : ''}" data-col-skin="${x.id}">${avatar(x.imagem, x.nome)}<small>${esc(x.nome)}</small></button>`).join('')}</div>`
  }

  telaColecao.addEventListener('input', e => { if (e.target.matches('input.busca') && !e.target.closest('[data-col-corpo]')) pintarCampeoes(e.target.value) })
  telaColecao.addEventListener('change', e => {
    const t = e.target
    if (t.matches('[data-col-grupo]')) grupo = t.value
    else if (t.matches('[data-col-ordem]')) ordem = t.value
    else if (t.matches('[data-col-desab]')) desabilitados = t.checked
    else return
    pintarCampeoes(telaColecao.querySelector('input.busca')?.value || '')
  })
  telaColecao.addEventListener('click', e => {
    const t = e.target.closest('button')
    if (!t || t.closest('[data-col-corpo]')) return
    if (t.dataset.colCampeao) abrirSkins(Number(t.dataset.colCampeao))
    else if (t.dataset.colAba) t.dataset.colAba === 'campeoes' ? (window.ColecaoAbas?.soltar(), abrirColecao()) : outraAba(t.dataset.colAba)
    else if (t.dataset.colSkin) { skin = Number(t.dataset.colSkin); pintarSkins(); telaColecao.querySelector('h3').scrollIntoView({ block: 'nearest' }) }
    else if (t.hasAttribute('data-voltar')) abrirColecao()
    else if (t.hasAttribute('data-tentar')) campeao ? abrirSkins(campeao) : abrirColecao()
  })
  telaPerfil.addEventListener('click', e => {
    if (e.target.closest('[data-tentar]')) abrirPerfilAba()
    else if (e.target.closest('[data-col-icones]')) abrirJanela('dlgIcones')
  })

  // app.js mostra e esconde as abas; aqui só carrega ou solta quando isso muda
  for (const [tela, abrir] of [[telaPerfil, abrirPerfilAba], [telaColecao, abrirColecao]]) {
    new MutationObserver(() => {
      if (tela.hidden) { if (tela.innerHTML) { tela === telaPerfil ? pedidoPerfil++ : (pedido++, window.ColecaoAbas?.soltar()); tela.innerHTML = '' } } else if (!tela.innerHTML) abrir()
    }).observe(tela, { attributes: true, attributeFilter: ['hidden'] })
  }
  renderFilas()
})()
