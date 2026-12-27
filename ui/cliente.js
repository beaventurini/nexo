// Nexo, segunda versão: navegação como a do client do LoL.
// Regra de leveza: só a seção que está na tela fica montada; o que sai da tela é apagado.
// Desenhos e cores são nossos; as imagens vêm do LoL instalado.
'use strict'
;(() => {
  const AREAS = { coop: 'jogar', treino: 'jogar', perfil: 'perfil', historico: 'perfil', replays: 'perfil', colecao: 'colecao', clash: 'clash' }
  const topo = document.querySelector('.topo'), lateral = document.querySelector('.lateral')
  const el = (tag, id, html = '') => { const e = document.createElement(tag); e.id = id; e.innerHTML = html; return e }
  const numero = n => Number(n).toLocaleString('pt-BR')
  const conectado = () => E.servidorOk && E.conexao === 'conectado'

  const ICONES = {
    passe: '<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
    clash: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 5M17 6h3a3 3 0 0 1-3 5M12 14v4M8 20h8"/>',
    colecao: '<path d="M4 9h16v11H4zM9 9V6h6v3M4 14h16"/>',
    espolios: '<path d="M14 4c3 0 5 2 6 5-3-2-5-2-7-1zM13 8 4 20M6 5l12 14-3 1-11-12z"/>',
    sualoja: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/><path d="M9 14h6M12 11v6"/>',
    loja: '<ellipse cx="9" cy="8" rx="5" ry="2.5"/><path d="M4 8v4c0 1.4 2.2 2.5 5 2.5"/><ellipse cx="15" cy="14" rx="5" ry="2.5"/><path d="M10 14v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-4"/>',
    opcoes: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  }
  const icone = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[k]}</svg>`

  // ---------- barra de cima ---------- JOGAR · LOL/CLASSIC/TFT · atalhos · saldo · você
  const jogar = el('button', 'clJogar', '<span>Jogar</span>')
  const modos = el('nav', 'clNav', [['inicio', 'LoL'], ['classic', 'Classic'], ['tft', 'TFT']].map(([k, n]) => `<button type="button" data-cl="${k}">${n}</button>`).join(''))
  modos.setAttribute('aria-label', 'Modos')
  const atalhos = el('nav', 'clIcones', [['passe', 'Passe'], ['clash', 'Clash'], ['colecao', 'Coleção'], ['espolios', 'Espólios'], ['sualoja', 'Sua Loja'], ['loja', 'Loja']]
    .map(([k, n]) => `<button type="button" data-cl="${k}" title="${n}" aria-label="${n}">${icone(k)}</button>`).join(''))
  atalhos.setAttribute('aria-label', 'Seções')
  const btSuaLoja = atalhos.querySelector('[data-cl="sualoja"]')
  btSuaLoja.hidden = true // sazonal: só aparece quando o LoL diz que está no ar
  const saldo = el('div', 'clSaldo')
  saldo.hidden = true
  topo.prepend(jogar, modos, atalhos, saldo)
  // fechar e abrir a janela do LoL sempre à vista, na barra de cima
  const janela = el('div', 'clJanela')
  janela.append($('btFecharUx'), $('btAbrirUx'))
  topo.append(janela)
  topo.append($('perfil')) // o seu resumo fica no canto de cima, sobre a barra de amigos
  // o client não tem estes botões soltos: ficam dentro da engrenagem

  // ---------- barra social ----------
  const grupo = el('div', 'clGrupo')
  grupo.hidden = true
  lateral.prepend(grupo)
  $('painelAmigos').querySelector('h3').firstChild.textContent = 'Social '
  // as opções que ocupavam a barra vão para uma janela, aberta pelo rodapé
  const dlg = el('dialog', 'clOpcoes', '<div class="dlg-cabeca"><h2>Opções</h2><button class="bt pequeno fantasma" data-fechar>Fechar</button></div><div class="cl-opcoes"></div>')
  dlg.className = 'dlg'
  document.body.append(dlg)
  const opcoes = $('optAceite').closest('section')
  opcoes.querySelector('h3').remove()
  dlg.querySelector('.cl-opcoes').append(...opcoes.childNodes)
  opcoes.remove()
  // fora da barra lateral não há o que recolher; e cada opção fica debaixo do seu assunto
  const lista = dlg.querySelector('.cl-opcoes')
  lista.querySelector('.painel-cab')?.remove()
  const titulo = texto => { const h = document.createElement('h3'); h.textContent = texto; return h }
  // a opção de amigos fica em Configurações > Amigos
  $('dlgAmigosCfg').querySelector('.dlg-rodape').before($('optAmigosOffline').closest('label'))
  $('optPosDetalhado').closest('label').before(titulo('Depois da partida'))
  $('optPosDetalhado').closest('label').after(dlg.querySelector('[data-abrir="dlgHonra"]'))
  // "Fechar a janela do LoL durante a partida" fica em Janelas e inicialização, junto das outras de janela
  const naPartida = el('label', '', '<input type="checkbox" data-fecho="fecharUxNaPartida"><span>Fechar a janela do LoL durante a partida<small>Libera memória enquanto você joga.</small></span>')
  naPartida.className = 'chave'
  $('dlgClient').querySelector('[data-lite-partida]').closest('label').after(naPartida)
  const caixaFecho = naPartida.querySelector('input')
  const pintarFechos = () => { caixaFecho.checked = !!E.config?.fecharUxNaPartida }
  caixaFecho.addEventListener('change', async () => {
    try { E.config = await api.post('/api/config', { fecharUxNaPartida: caixaFecho.checked }); renderConfig() } catch (erro) { aviso(erro.message || 'Não consegui salvar.', 'erro') }
    pintarFechos()
  })
  new MutationObserver(() => {
    if (!$('dlgClient').open) return
    pintarFechos()
    api.get('/api/config').then(c => { E.config = c; pintarFechos() }, () => {})
  }).observe($('dlgClient'), { attributes: true, attributeFilter: ['open'] })
  dlg.addEventListener('click', e => { if (e.target.closest('[data-fechar], [data-abrir]')) dlg.close() })
  const rodape = el('div', 'clRodape', `<button type="button" title="Opções" aria-label="Opções">${icone('opcoes')}<span>Opções</span></button>`)
  const abrirOpcoes = () => { dlg.showModal(); window.clPintarSozinho?.() }
  rodape.firstChild.addEventListener('click', abrirOpcoes)
  lateral.append(rodape)
  // o que é do Nexo fica sempre à vista: aceitar sozinho, build sozinha, picks/bans e personalização
  const fixos = el('div', 'clFixos')
  const prio = dlg.querySelector('[data-abrir="dlgPrioridade"]')
  fixos.append($('optAceite').closest('label'), dlg.querySelector('[data-build-auto]').closest('label'), prio)
  const visual = document.createElement('button')
  visual.type = 'button'; visual.className = 'bt pequeno largo'; visual.dataset.abrir = 'dlgAparencia'; visual.textContent = 'Personalização'
  fixos.append(visual)
  const atalho = (texto, marca) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'bt pequeno largo'; b.textContent = texto; Object.assign(b.dataset, marca); fixos.append(b); return b }
  // replays continuam no perfil, na aba Destaques
  atalho('O que vai sozinho', {}).addEventListener('click', abrirOpcoes)
  const btNexora = atalho('Nexora', {})
  btNexora.classList.add('com-tubarao')
  btNexora.addEventListener('click', () => abrirBuild())
  rodape.prepend(fixos)
  const engrenagem = document.querySelector('.menu-config-caixa')
  if (engrenagem) rodape.append(engrenagem)
  // como no LoL: o ícone abre o seu perfil (trocar o ícone fica dentro do perfil)
  $('perfil').addEventListener('click', e => { if (e.target.closest('.avatar')) $('perfil').querySelector('.perfil-abrir')?.click() })

  function pintarGrupo() {
    const l = E.lobby
    document.body.classList.toggle('emGrupo', !!l)
    jogar.firstChild.textContent = l ? 'Grupo' : 'Jogar'
    const naFila = E.fase === 'Fila'
    grupo.hidden = !l
    if (!l) return
    const total = l.vagas || Math.max(5, l.membros?.length || 0), tem = l.membros?.length || 0
    const html = `<small>Grupo ${l.aberta === false ? 'fechado' : 'aberto'}</small><b>${total <= 8 ? Array.from({ length: total }, (_, i) => `<i class="${i < tem ? 'on' : ''}"></i>`).join('') : `${tem}/${total}`}</b><span>${naFila ? 'Procurando partida · ' : ''}${esc(l.personalizada ? 'Sala personalizada' : nomeFila(l.fila))}</span>`
    if (grupo.dataset.html !== html) { grupo.innerHTML = html; grupo.dataset.html = html }
  }

  let vezSaldo = 0
  async function pintarSaldo() {
    const meu = ++vezSaldo
    try {
      const w = await api.get('/api/carteira')
      if (meu !== vezSaldo) return
      saldo.innerHTML = `<span class="rp" title="RP">${w.rp == null ? '—' : numero(w.rp)}</span><span class="ea" title="Essência azul">${w.essencia == null ? '—' : numero(w.essencia)}</span>`
      saldo.hidden = false
    } catch { saldo.hidden = true }
  }

  // ---------- início, Classic e TFT: telas de capa ---------- só uma montada por vez
  const capa = el('div', 'clInicio')
  capa.hidden = true
  $('telaInicio').prepend(capa)
  let vez = 0, area = '', tipoTft = 'bonequinho'

  function arteNaCapa(url, meu) {
    if (!url || meu !== vez) return
    const img = document.createElement('img')
    img.alt = ''; img.className = 'cl-fundo'; img.src = url
    img.addEventListener('error', () => img.remove())
    capa.querySelector('.cl-fundo')?.remove()
    capa.querySelector('.cl-capa')?.prepend(img)
  }
  async function arteDoCampeao(id, meu) {
    try {
      const [skin] = await api.post('/api/colecao/skins', { campeaoId: id })
      arteNaCapa(api.img(skin?.arte || skin?.imagem), meu)
    } catch {} // sem arte: fica o fundo
  }

  async function montarInicio() {
    const meu = ++vez
    if (!conectado()) return capaMinha(capa)
    try { await carregarParte('novidades') } catch { if (meu === vez) capaMinha(capa); return }
    if (meu === vez) window.telaNovidades(capa, capaMinha)
  }
  // "Seus campeões": a capa de sempre
  async function capaMinha(onde) {
    const meu = vez
    onde.innerHTML = `<div class="cl-capa">
        <ul class="cl-trilho" aria-label="Seus campeões"></ul>
        <div class="cl-capa-texto"><p>Bem-vindo de volta</p><h1>${esc(E.perfil?.nome?.split('#')[0] || 'Invocador')}</h1></div>
        <div class="cl-cartoes"><button type="button" data-cl="colecao"><b>Coleção</b></button><button type="button" data-cl="replays"><b>Replays</b></button><button type="button" data-build><b>Build e tier list</b></button></div>
        <button type="button" class="cl-jogar-ouro" data-cl="jogar">Jogar</button>
      </div>`
    try {
      const tops = (await api.get('/api/colecao')).slice(0, 6)
      if (!tops.length || meu !== vez || !onde.querySelector('.cl-trilho')) return
      onde.querySelector('.cl-trilho').innerHTML = tops.map((t, i) => `<li><button type="button" data-arte="${t.campeaoId}" class="${i ? '' : 'on'}">${avatarCampeao(t.campeaoId, 'peq')}<span>${esc(nomeCampeao(t.campeaoId))}<small>Nível ${esc(t.nivel)}</small></span></button></li>`).join('')
      arteDoCampeao(tops[0].campeaoId, meu)
    } catch {}
  }

  const filasClassic = () => E.filas.filter(f => f.grupo === 'jade' && f.disponivel !== false)
  const filaTft = () => E.filas.find(f => (window.ehFilaTft?.(f)) && f.disponivel !== false && f.tipo === 'normal') || E.filas.find(f => (window.ehFilaTft?.(f)) && f.disponivel !== false)

  async function montarClassic() {
    const meu = ++vez
    if (conectado()) try {
      await carregarParte('classico')
      if (meu === vez) window.telaClassico(capa)
      return
    } catch { if (meu !== vez) return } // sem o arquivo: fica a capa simples
    capa.innerHTML = `<div class="cl-capa classic">
        <div class="cl-barra"><button type="button" class="on">Página inicial</button><button type="button" data-cl="colecao">Coleção</button><button type="button" data-cl="passe">Passe</button><button type="button" data-cl="loja">Loja</button></div>
        <div class="cl-capa-texto"><h1>League Classic</h1><p>O Summoner's Rift de antigamente</p></div>
        <div class="cl-vermelhos">${filasClassic().map(f => `<button type="button" data-fila="${f.id}">Jogar<small>${esc(f.nome)}</small></button>`).join('') || '<span class="suave">Modo indisponível agora.</span>'}</div>
      </div>`
  }

  // TFT: bonequinho, mapa, explosão, zoom e livro (só o que é seu, direto do LoL)
  async function montarTft() {
    const meu = ++vez
    const fila = filaTft()
    capa.innerHTML = `<div class="cl-capa tft">
        <div class="cl-capa-texto"><h1>Teamfight Tactics</h1><p>Escolha seu bonequinho, mapa e efeitos</p></div>
        <img class="cl-boneco" alt="" hidden>
        ${fila ? `<button type="button" class="cl-iniciar" data-fila="${fila.id}">Iniciar TFT</button>` : ''}
      </div>
      <div class="cl-tft-abas" role="tablist"></div>
      <p class="suave mini" role="status">Carregando…</p>
      <div class="cl-tft-grade"></div>`
    try {
      const tipos = await api.get('/api/tft/visual')
      if (meu !== vez) return
      capa.querySelector('.cl-tft-abas').innerHTML = tipos.map(t => `<button type="button" role="tab" data-tft="${t.chave}">${esc(t.nome)}</button>`).join('')
      // as artes do fundo e do boneco são as que estão escolhidas agora
      const [boneco, mapa] = await Promise.all(['bonequinho', 'mapa'].map(tipo => api.post('/api/tft/visual', { tipo }).catch(() => null)))
      if (meu !== vez) return
      mostrarEscolhidos(boneco, mapa, meu)
      abrirTipo(tipoTft, meu)
    } catch { if (meu === vez) capa.querySelector('[role="status"]').textContent = 'Não consegui carregar o visual do TFT agora.' }
  }
  function mostrarEscolhidos(boneco, mapa, meu) {
    const b = boneco?.itens.find(i => i.sel), m = mapa?.itens.find(i => i.sel)
    if (m) arteNaCapa(api.img(m.imagem), meu)
    const img = capa.querySelector('.cl-boneco'), url = b && api.img(b.imagem)
    if (img && url) { img.src = url; img.hidden = false }
  }
  async function abrirTipo(tipo, meu = vez) {
    tipoTft = tipo
    for (const b of capa.querySelectorAll('[data-tft]')) b.classList.toggle('on', b.dataset.tft === tipo)
    const status = capa.querySelector('[role="status"]'), grade = capa.querySelector('.cl-tft-grade')
    status.textContent = 'Carregando…'; grade.innerHTML = ''
    try {
      const d = await api.post('/api/tft/visual', { tipo })
      if (meu !== vez || tipo !== tipoTft) return
      status.textContent = d.itens.length ? `${d.itens.length} que você tem. Clique para usar.` : 'Você não tem nenhum item deste tipo.'
      grade.innerHTML = d.itens.map(i => `<button type="button" class="${i.sel ? 'on' : ''}" data-item="${i.id}">${avatar(i.imagem, i.nome)}<small>${esc(i.nome)}${i.nivel > 1 ? ` ★${i.nivel}` : ''}</small></button>`).join('')
    } catch { if (meu === vez) status.textContent = 'Não consegui carregar agora. Clique na aba para tentar de novo.' }
  }
  capa.addEventListener('click', async e => {
    const t = e.target.closest('button')
    if (!t) return
    if (t.hasAttribute('data-abrir-lol')) return $('btAbrirUx').click()
    if (t.hasAttribute('data-build')) return abrirBuild()
    if (t.dataset.arte) {
      for (const b of capa.querySelectorAll('[data-arte]')) b.classList.toggle('on', b === t)
      return arteDoCampeao(Number(t.dataset.arte), vez)
    }
    if (t.dataset.tft) return abrirTipo(t.dataset.tft)
    if (t.dataset.item) {
      const meu = vez, tipo = tipoTft
      try { await api.post('/api/tft/visual/escolher', { tipo, id: Number(t.dataset.item) }) } catch (erro) {
        if (meu === vez) capa.querySelector('[role="status"]').textContent = erro.message || 'O LoL não aceitou a troca agora.'
        return
      }
      if (meu !== vez || tipo !== tipoTft) return
      for (const b of capa.querySelectorAll('[data-item]')) b.classList.toggle('on', b === t)
      const url = t.querySelector('img')?.src
      if (tipo === 'mapa') arteNaCapa(url, meu)
      const boneco = capa.querySelector('.cl-boneco')
      if (tipo === 'bonequinho' && url && boneco) { boneco.src = url; boneco.hidden = false }
    }
  })

  async function conferirSuaLoja() {
    let l = null
    try { l = await api.get('/api/sua-loja') } catch {}
    btSuaLoja.hidden = !l?.ativa
    return l
  }
  async function montarSuaLoja() {
    const meu = ++vez
    capa.innerHTML = '<p class="suave" role="status">Carregando a sua loja…</p>'
    const l = await conferirSuaLoja()
    if (meu !== vez) return
    if (!l?.ativa) { capa.innerHTML = '<p class="suave">A Sua Loja não está no ar agora.</p>'; return }
    try {
      await carregarParte('sualoja')
      if (meu === vez) window.telaSuaLoja(capa, l)
      return
    } catch { if (meu !== vez) return }
    capa.innerHTML = `<div class="cl-sualoja"><h2>Sua Loja</h2><div class="cl-ofertas">${l.ofertas.map(o => (o.revelada
      ? `<div class="cl-oferta">${avatar(o.imagem, o.nome)}<b>-${Math.round(100 - 100 * o.por / o.de)}%</b><span>${esc(o.nome)}</span><small><s>${numero(o.de)}</s> ${numero(o.por)} RP${o.tem ? ' · você já tem' : ''}</small></div>`
      : '<div class="cl-oferta fechada"><span>Oferta ainda fechada</span><small>Abra no LoL para revelar</small></div>')).join('')}</div>
      <p class="suave">Vale até ${esc(new Date(l.fim).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }))}. Revelar e comprar é na janela do LoL.</p>
      <button type="button" class="bt" data-abrir-lol>Abrir janela do LoL</button></div>`
  }

  function capaLoja() { vez++; window.telaLoja?.(capa) }
  function montarEspolios() {
    vez++
    if (window.telaEspolios) return window.telaEspolios(capa)
    capa.innerHTML = '<div class="cl-sualoja"><h2>Espólios</h2><p class="suave">Baús, chaves e fragmentos ainda são abertos na janela do LoL.</p><button type="button" class="bt" data-abrir-lol>Abrir janela do LoL</button></div>'
  }
  const CAPAS = { espolios: montarEspolios, inicio: montarInicio, classic: montarClassic, tft: montarTft, sualoja: montarSuaLoja, loja: capaLoja }
  function desmontar() { vez++; capa.hidden = true; capa.innerHTML = '' }

  // ---------- qual seção está na tela ----------
  // botão de voltar: só nas telas sem aba na barra de cima (nas outras basta clicar em outra aba)
  const DE_CIMA = new Set([...modos.children, ...atalhos.children].map(b => b.dataset.cl))
  const voltar = el('button', 'clVoltar', '‹ Voltar')
  voltar.type = 'button'; voltar.className = 'bt pequeno'; voltar.hidden = true
  $('principal').prepend(voltar)
  voltar.addEventListener('click', () => {
    sairDaSala(false) // com sala aberta, fechar a tela dos modos mostra a sala
    // volta para a tela de escolher o modo, não para a última tela
    ir('jogar')
    window.abrirModos?.()
  })
  function mostrarVoltar() {
    voltar.hidden = $('telaInicio').hidden || DE_CIMA.has(area)
    document.body.classList.toggle('comVoltar', !voltar.hidden)
  }

  function marcar(nova) {
    area = nova
    document.body.dataset.area = CAPAS[nova] ? 'inicio' : nova
    for (const b of [...modos.children, ...atalhos.children]) b.classList.toggle('ativa', b.dataset.cl === nova)
    jogar.classList.toggle('ativa', nova === 'jogar')
    desmontar()
    if (CAPAS[nova]) { capa.hidden = false; CAPAS[nova]() }
    mostrarVoltar()
  }
  const abrirAba = chave => document.querySelector(`[data-aba-fila="${chave}"]`)?.click()

  // na sala ou na fila: as abas continuam abrindo; o botão GRUPO traz a sala de volta
  function sairDaSala(fora) {
    const vale = fora && (E.fase === 'Lobby' || E.fase === 'Fila')
    if (!!window.clFora === vale) return
    window.clFora = vale
    renderTudo()
  }
  function fecharJanelas() { for (const d of document.querySelectorAll('#dlgLoja[open], #dlgPasse[open]')) d.close() }

  function ir(destino) {
    fecharJanelas()
    // 'loja' é uma seção como as outras (CAPAS)
    if (destino === 'passe') return $('btPasse').click()
    // capas e "jogar" usam a aba leve: o que estava nas outras é apagado
    if (destino === 'jogar' || CAPAS[destino]) { abrirAba('jogar'); return marcar(destino) }
    abrirAba(destino)
  }
  document.addEventListener('click', e => {
    if (e.target.closest('#perfil')) { fecharJanelas(); sairDaSala(true) }
    const aba = e.target.closest('[data-aba-fila]')
    if (aba && aba.dataset.abaFila !== 'jogar') return marcar(AREAS[aba.dataset.abaFila] || 'jogar')
    if (aba && e.isTrusted) return marcar('jogar')
    // criar sala ou entrar numa: a tela da sala volta a mandar
    if (e.target.closest('[data-fila], [data-treino], [data-entrar-sala], [data-convite-aceitar], .pz-confirmar, [data-pz-juntar]')) return sairDaSala(false)
    const b = e.target.closest('[data-cl]')
    if (!b) return
    window.parteInicial = b.dataset.parte || '' // um atalho pode abrir a seção já na parte certa
    sairDaSala(true); ir(b.dataset.cl)
    if (b.dataset.cl === 'jogar') setTimeout(() => window.abrirModos?.(), 0) // o Jogar dourado do início abre a mesma tela
  }, true)
  jogar.addEventListener('click', () => {
    if (!E.lobby) { ir('jogar'); return window.abrirModos?.() }
    fecharJanelas(); sairDaSala(false)
  })
  // loja e passe viram seções (não travam a barra de cima nem o chat)
  document.addEventListener('DOMContentLoaded', secoes)
  function secoes() {
    for (const id of ['dlgLoja', 'dlgPasse']) {
      const d = document.getElementById(id)
      if (!d) continue
      d.showModal = d.show
      const fechar = d.querySelector('.dlg-cabeca button')
      if (fechar) fechar.hidden = true // sai clicando em outra aba, como nas outras seções
    }
  }
  secoes()

  // ---------- o que vai sozinho ---------- no alto da janela de Opções
  const SOZINHO = [['aceiteAutomatico', 'Aceitar a partida'], ['melhorPickAuto', 'Escolher o campeão pelos melhores da minha rota'], ['melhorBanAuto', 'Banir pelos mais banidos da minha rota'],
    ['buildAutomatica', 'Importar a build ao confirmar o campeão'], ['buildRunas', 'Runas'], ['buildItens', 'Itens'], ['buildFeiticos', 'Feitiços'],
    ['buildAbrirSelecao', 'Abrir a Nexora na seleção de campeões'], ['buildAbrirCarregamento', 'Abrir a Nexora no carregamento do jogo']]
  const sozinho = el('div', 'clSozinho')
  lista.prepend(sozinho)
  function pintarSozinho() {
    const c = E.config || {}, tudo = SOZINHO.every(([k]) => c[k]) && !!c.prioridade?.ativo
    sozinho.innerHTML = `<h3>O que vai sozinho</h3><label class="chave forte"><input type="checkbox" data-sozinho="tudo" ${tudo ? 'checked' : ''}> Fazer tudo sozinho</label>`
      + SOZINHO.map(([k, n]) => `<label class="chave"><input type="checkbox" data-sozinho="${k}" ${c[k] ? 'checked' : ''}> ${n}</label>`).join('')
      + '<p class="mini suave">Ligada, a sua lista de picks e bans vem antes dos melhores. A contagem na seleção sempre pode ser cancelada.</p>'
  }
  sozinho.addEventListener('change', async e => {
    const k = e.target.dataset.sozinho
    if (!k) return
    const v = e.target.checked
    const mudanca = k === 'tudo' ? { ...Object.fromEntries(SOZINHO.map(([x]) => [x, v])), prioridade: { ativo: v } } : { [k]: v }
    try { E.config = await api.post('/api/config', mudanca); renderConfig() } catch (erro) { aviso(erro.message || 'Não consegui salvar.', 'erro') }
    pintarSozinho()
  })
  // voltar para a sala também acontece sozinho: fica neste bloco (fora do trecho que é redesenhado)
  const voltaSala = $('optVoltarSala').closest('label')
  sozinho.after(voltaSala)
  const btPrio = el('button', '', 'Escolher e banir')
  btPrio.type = 'button'; btPrio.className = 'bt pequeno largo'; btPrio.dataset.abrir = 'dlgPrioridade'
  voltaSala.after(btPrio)
  window.clPintarSozinho = () => {
    pintarSozinho()
    api.get('/api/config').then(c => { E.config = c; pintarSozinho() }, () => {})
  }

  // ---------- cores do Nexo ---------- usa os seletores que já existiam e soma a cor dos detalhes e combinações prontas
  {
    const dlgCor = $('dlgAparencia'), linha = dlgCor.querySelector('.cores-linha'), tituloCor = linha.previousElementSibling
    const rotulo = document.createElement('label')
    rotulo.innerHTML = 'Detalhes <input type="color" id="corDetalhe">'
    linha.prepend(rotulo)
    //                nome            detalhes   destaque   fundo      texto
    const PRONTAS = [['Padrão', '#b100ed', '#b5ed42', '#000000', '#ffffff'], ['Verde', '#7bd88f', '#1ed760', '#07120a', '#eefaf0'], ['Roxo', '#b79cf0', '#9a6cff', '#0e0a1a', '#f1ecfb'],
      ['Vermelho', '#e8a07a', '#ff5a5f', '#140708', '#fbeeec'], ['Azul', '#8fbce8', '#3aa0ff', '#06101f', '#ecf4fd'], ['Rosa', '#f0a6c8', '#ff5fa8', '#160a12', '#fdeef5']]
    const prontas = el('div', 'clCoresProntas', PRONTAS.map(([n], i) => `<button type="button" class="bt pequeno" data-cores="${i}"><i></i>${n}</button>`).join(''))
    linha.before(prontas)
    ;[...prontas.querySelectorAll('i')].forEach((i, k) => { i.style.background = `linear-gradient(135deg, ${PRONTAS[k][1]} 50%, ${PRONTAS[k][2]} 50%)` })
    tituloCor.textContent = 'Cores do Nexo'
    dlgCor.querySelector('.dlg-cabeca').after(tituloCor, prontas, linha, $('avisoContraste'))
    tituloCor.before($('temasProntos').previousElementSibling, $('temasProntos')) // ordem: tema, cores, skins, meus temas, foto, ícone
    const ehHex = v => /^#[0-9a-f]{6}$/i.test(v || '')
    const escolhidas = () => { try { return JSON.parse(lerPref('cores', '{}')) || {} } catch { return {} } }
    function pintarCores() {
      const c = escolhidas(), detalhe = lerPref('corDetalhe', ''), st = document.body.style, classes = document.body.classList
      const nomes = ['--cl-ouro', '--cl-ouro-escuro', '--cl-ciano', '--cl-fundo', '--cl-claro']
      for (const v of nomes) st.removeProperty(v)
      classes.remove('coresMinhas')
      // um tema ou skin também pinta tudo: parte das cores dele
      const doTema = classes.contains('comSkin') || [...classes].some(x => x.startsWith('tema-'))
      const atual = v => { const x = getComputedStyle(document.body).getPropertyValue(v).trim(); return ehHex(x) ? x : /^#[0-9a-f]{3}$/i.test(x) ? '#' + [...x.slice(1)].map(y => y + y).join('') : '' }
      const destaque = c.destaque || (doTema ? atual('--destaque') : ''), fundo = c.fundo || (doTema ? atual('--fundo') : ''), texto = c.texto || (doTema ? atual('--texto') : '')
      const ouro = detalhe || (classes.contains('tema-nexo') ? '#b100ed' : doTema ? destaque : '') // na marca, os detalhes são roxos
      const escurecer = h => '#' + h.slice(1).match(/../g).map(x => Math.round(parseInt(x, 16) * .6).toString(16).padStart(2, '0')).join('')
      const paleta = { '--cl-ciano': destaque, '--cl-fundo': fundo, '--cl-claro': texto, '--cl-ouro': ouro, '--cl-ouro-escuro': ehHex(ouro) ? escurecer(ouro) : '' }
      for (const [v, cor] of Object.entries(paleta)) if (ehHex(cor)) st.setProperty(v, cor)
      const ligado = Object.values(paleta).some(ehHex)
      classes.toggle('coresMinhas', ligado)
      salvarPref('paleta', ligado ? JSON.stringify(paleta) : '{}') // a Nexora lê daqui
      $('corDetalhe').value = ehHex(detalhe) ? detalhe : ehHex(ouro) ? ouro : '#c8aa6e'
    }
    const escolher = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event('input', { bubbles: true })) }
    $('corDetalhe').addEventListener('input', e => { salvarPref('corDetalhe', e.target.value); pintarCores() })
    prontas.addEventListener('click', e => {
      const b = e.target.closest('[data-cores]')
      if (!b) return
      const [nome, detalhe, destaque, fundo, texto] = PRONTAS[b.dataset.cores]
      if (nome === 'Padrão') return $('btCoresPadrao').click() // volta ao padrão
      salvarPref('corDetalhe', detalhe)
      escolher('corFundo', fundo); escolher('corTexto', texto); escolher('corDestaque', destaque)
      pintarCores()
    })
    linha.addEventListener('input', pintarCores)
    // padrão, tema ou skin escolhidos: as cores feitas à mão saem por inteiro (como já era)
    document.addEventListener('click', e => {
      if (e.target.closest('#btCoresPadrao, [data-tema]')) { salvarPref('corDetalhe', ''); setTimeout(pintarCores, 0) }
    })
    pintarCores()
    window.addEventListener('load', pintarCores)
    // tema ou skin trocado por qualquer caminho: repinta (só quando as classes de tema mudam)
    let marca = ''
    new MutationObserver(() => {
      const agora = [...document.body.classList].filter(x => /^(comSkin|tema|skin-)/.test(x)).join(' ')
      if (agora !== marca) { marca = agora; pintarCores() }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] })
  }

  // o fundo animado das skins começa desligado nesta tela (a opção continua em Personalização para ligar de novo)
  if (!lerPref('v2SemEfeitos', '')) {
    salvarPref('v2SemEfeitos', '1')
    const efeitos = $('optEfeitos')
    if (efeitos?.checked) { efeitos.checked = false; efeitos.dispatchEvent(new Event('change')) }
  }

  // ---------- perfil como no client ---------- abas na mesma ordem, começando na visão geral
  for (const [chave, nome] of [['perfil', 'Visão geral'], ['historico', 'Histórico de partidas'], ['replays', 'Destaques']]) {
    const b = document.querySelector(`[data-aba-fila="${chave}"]`)
    if (b) b.textContent = nome
  }
  window.addEventListener('load', () => { const b = document.querySelector('[data-aba-fila="replays"]'); if (b) b.textContent = 'Destaques' })

  // ---------- a janela do app ---------- 3 tamanhos, como no LoL, e sem moldura
  const forma = el('div', 'clForma', '<h3>Janela do app</h3><label>Tamanho da janela <select id="clTamanho"><option value="1024x576">1024 x 576</option><option value="1280x720">1280 x 720</option><option value="1600x900">1600 x 900</option></select></label>'
    + '<label class="chave"><input type="checkbox" id="clSemMoldura"><span>Sem moldura<small>Tira a barra do Windows. Mova pela barra de cima e mude o tamanho pelo cantinho de baixo.</small></span></label>')
  $('dlgClient').querySelector('.dlg-cabeca').after(forma)
  const moldura = el('div', 'clMoldura', '<button type="button" aria-label="Minimizar" title="Minimizar">&#8211;</button><button type="button" aria-label="Fechar" title="Fechar">&#10005;</button>')
  document.body.append(moldura)
  moldura.firstChild.addEventListener('click', () => api.post('/api/janela/minimizar').catch(() => {}))
  // como no LoL: fechar pergunta se é só sair ou encerrar a sessão da conta
  const sair = el('dialog', 'clSair', '<h2>Sair agora?</h2><p>Deseja mesmo sair do Nexo ou encerrar a sessão da sua conta do LoL?</p>'
    + '<div><button type="button" class="bt" data-sair="app">Sair</button><button type="button" class="bt" data-sair="sessao">Encerrar sessão</button></div>'
    + '<button type="button" class="cl-sair-x" data-sair="nao" aria-label="Voltar" title="Voltar">&#10005;</button>')
  sair.className = 'dlg'
  document.body.append(sair)
  moldura.lastChild.addEventListener('click', () => { if (!sair.open) sair.showModal() })
  sair.addEventListener('click', async e => {
    const escolha = e.target.closest('[data-sair]')?.dataset.sair
    if (!escolha) return
    if (escolha === 'app') return window.close()
    sair.close()
    if (escolha !== 'sessao') return
    try { await api.post('/api/client/encerrar-sessao'); aviso('Sessão encerrada. Entre no Riot Client para voltar.') } catch (erro) { aviso(erro.message || 'Não consegui encerrar a sessão.', 'erro') }
  })
  function pintarForma() {
    const c = E.config || {}
    const t = c.tamanhoJanela || '1280x720'
    const sel = $('clTamanho')
    sel.querySelector('[data-seu]')?.remove()
    if (![...sel.options].some(o => o.value === t)) { const o = new Option(`Seu tamanho (${t.replace('x', ' x ')})`, t); o.dataset.seu = ''; sel.add(o) }
    sel.value = t
    $('clSemMoldura').checked = !!c.semMoldura
    document.body.classList.toggle('semMoldura', !!c.semMoldura)
  }
  forma.addEventListener('change', async e => {
    const mudanca = e.target.id === 'clTamanho' ? { tamanhoJanela: e.target.value } : { semMoldura: e.target.checked }
    try { E.config = await api.post('/api/config', mudanca); await api.post('/api/janela/ajustar') } catch (erro) { aviso(erro.message || 'Não consegui mudar a janela.', 'erro') }
    pintarForma()
  })
  api.get('/api/config').then(c => { E.config = c; pintarForma() }, () => {})
  document.addEventListener('click', e => { if (e.target.closest('[data-abrir="dlgClient"]')) pintarForma() })
  // sem a barra do Windows, a barra de cima é por onde se arrasta a janela
  let pega = null
  topo.addEventListener('pointerdown', e => {
    if (e.button || !E.config?.semMoldura || e.target.closest('button, a, input, select, label, .avatar, #perfil')) return
    pega = { x: e.screenX - window.screenX, y: e.screenY - window.screenY }
    topo.setPointerCapture(e.pointerId)
  })
  topo.addEventListener('pointermove', e => { if (pega) window.moveTo(e.screenX - pega.x, e.screenY - pega.y) })
  topo.addEventListener('pointerup', () => { pega = null })
  topo.addEventListener('pointercancel', () => { pega = null })

  // arrastou a borda? o tamanho fica para a próxima vez. Os primeiros segundos não contam (a janela ainda está se ajeitando).
  const abriuEm = Date.now()
  let esperaTamanho
  const guardarTamanho = (largura, altura) => {
    const t = `${Math.max(900, Math.min(3840, Math.round(largura)))}x${Math.max(560, Math.min(2160, Math.round(altura)))}`
    if (t === E.config?.tamanhoJanela) return Promise.resolve()
    return api.post('/api/config', { tamanhoJanela: t }).then(c => { E.config = c; pintarForma() }, () => {})
  }
  window.addEventListener('resize', () => {
    clearTimeout(esperaTamanho)
    esperaTamanho = setTimeout(() => {
      const maximizada = window.outerWidth >= screen.availWidth && window.outerHeight >= screen.availHeight
      if (Date.now() - abriuEm > 10000 && !maximizada && window.innerWidth > 400 && !E.config?.semMoldura) guardarTamanho(window.innerWidth, window.innerHeight)
    }, 800)
  })
  // sem moldura não há borda do Windows para puxar: o cantinho de baixo faz esse papel (vale ao soltar)
  const canto = el('div', 'clCanto')
  canto.title = 'Arraste para mudar o tamanho'
  document.body.append(canto)
  let inicio = null
  canto.addEventListener('pointerdown', e => { inicio = { x: e.screenX, y: e.screenY, l: window.innerWidth, a: window.innerHeight }; canto.setPointerCapture(e.pointerId) })
  canto.addEventListener('pointerup', async e => {
    if (!inicio) return
    const l = inicio.l + e.screenX - inicio.x, a = inicio.a + e.screenY - inicio.y
    inicio = null
    await guardarTamanho(l, a)
    api.post('/api/janela/ajustar').catch(() => {})
  })
  canto.addEventListener('pointercancel', () => { inicio = null })

  // janelas com muita imagem: ao fechar, o conteúdo sai da memória (loja e passe já fazem isso)
  $('dlgIcones').addEventListener('close', () => { $('gradeIcones').innerHTML = '' })

  // ---------- acompanhar o app ---------- app.js chama a cada desenho da tela
  let eraConectado = false, eraInicio = false
  function acompanhar() {
    window.conferirModos?.()
    if (window.clFora && E.fase !== 'Lobby' && E.fase !== 'Fila') window.clFora = false
    pintarGrupo()
    const on = conectado(), noInicio = !$('telaInicio').hidden
    document.body.classList.toggle('semNav', !noInicio && E.fase !== 'Lobby' && E.fase !== 'Fila')
    // as capas dependem do LoL: montam de novo quando ele conecta; fora do início, não ficam na memória
    const voltou = noInicio && !eraInicio, ligou = on && !eraConectado
    if (!noInicio && eraInicio) desmontar()
    eraConectado = on; eraInicio = noInicio
    mostrarVoltar()
    if (on && (ligou || voltou)) { conferirSuaLoja(); pintarSaldo(); if (CAPAS[area] && noInicio) marcar(area) }
  }
  window.clienteAtualizar = acompanhar
  ir('inicio')
  acompanhar()
})()

// Altura do chat ancorado, para a tela reservar o espaço dele (ver cliente.css).
{
  const medir = new ResizeObserver(([e]) => document.body.style.setProperty('--chat-h', e.target.offsetHeight + 'px'))
  const chat = document.getElementById('painelChat')
  if (chat) medir.observe(chat)
}

// Onde a barra de cima termina de verdade (uma faixa de aviso acima dela empurra a barra para baixo).
{
  const barra = document.querySelector('.topo')
  const medir = () => document.body.style.setProperty('--topo-fim', Math.max(0, Math.round(barra.getBoundingClientRect().bottom)) + 'px')
  const vigia = new ResizeObserver(medir)
  vigia.observe(barra)
  vigia.observe(document.body)
  window.addEventListener('resize', medir)
  document.addEventListener('click', medir, true)
}
// O destaque da barra acompanha o que está na tela: Loja e Passe abrem por cima da seção e, ao fechar, o destaque volta.
{
  let daSecao = null // o que estava destacado antes de a Loja ou o Passe abrirem
  const botoes = () => [...document.querySelectorAll('#clNav button, #clIcones button, #clJogar')]
  new MutationObserver(() => {
    const aberta = document.querySelector('#dlgPasse[open]') ? 'passe' : document.querySelector('#dlgLoja[open]') ? 'loja' : null
    if (aberta) {
      daSecao ??= botoes().filter(b => b.classList.contains('ativa'))
      for (const b of botoes()) b.classList.toggle('ativa', b.dataset.cl === aberta)
    } else if (daSecao) {
      // se outra aba já foi clicada, ela já se destacou sozinha; senão volta a de antes
      const nova = botoes().some(b => b.classList.contains('ativa') && !['passe', 'loja'].includes(b.dataset.cl))
      for (const b of botoes()) b.classList.toggle('ativa', nova ? b.classList.contains('ativa') && !['passe', 'loja'].includes(b.dataset.cl) : daSecao.includes(b))
      daSecao = null
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
}