// Nexo — tela de escolher modo (como no client) e as salas de Arena e TFT. Só na versão completa.
'use strict'
;(() => {
  const nomeEhTft = f => String(f?.modo).toUpperCase() === 'TFT' || /\btft\b|teamfight|conjunto \d+/i.test(f?.nome || '')
  const filaPorId = id => E.filas.find(f => Number(f.id) === Number(id))
  window.ehFilaTft = nomeEhTft
  window.ehSalaTft = l => !!l && !l.personalizada && (String(l.modo).toUpperCase() === 'TFT' || nomeEhTft(filaPorId(l.fila)))

  const svg = d => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${d}"/></svg>`
  const COLUNAS = [
    ['rift', '5v5', 'Summoner’s Rift', svg('M9 4h30l5 5v30l-5 5H9l-5-5V9zM14 34l20-20M14 24l10-10M24 34l10-10')],
    ['classic', '5v5', 'Rift Clássico', svg('M9 4h30l5 5v30l-5 5H9l-5-5V9zM18 12v24h14l3-6H24V12z')],
    ['aram', '5v5', 'ARAM', svg('M22 4h20v20L26 44H6V24zM14 34l20-20')],
    ['arena', '3x6', 'Arena', svg('M18 4h12M20 4v12L9 38l4 6h22l4-6-11-22V4M14 32h20')],
    ['tft', 'TFT', 'Teamfight Tactics', svg('M6 8h36l-4 8H28v24l-8-6V16H8zM8 30c4 12 26 14 34 0')],
  ]
  const coluna = f => {
    const modo = String(f.modo).toUpperCase()
    if (nomeEhTft(f)) return 'tft'
    if (modo === 'CHERRY' || /arena/i.test(f.nome)) return 'arena'
    if (f.grupo === 'jade' || /cl[aá]ssico|classic rift|rift cl/i.test(f.nome)) return 'classic'
    if (f.grupo === 'aram' || modo === 'ARAM' || modo === 'KIWI' || /aram/i.test(f.nome)) return 'aram'
    return 'rift' // o resto (Jogo Dinâmico, contra a IA e modos rotativos do mapa) fica no Summoner's Rift, como no client
  }
  // na coluna do TFT, os nomes curtos e a ordem do client: Normal, Ranqueada, Duplas Dinâmicas, Desafios da Horuja, depois o resto
  const ORDEM_TFT = [1090, 1100, 1160, 1220]
  const naOrdem = l => col !== 'tft' ? l : [...l].sort((a, b) => (ORDEM_TFT.indexOf(Number(a.id)) + 1 || 9) - (ORDEM_TFT.indexOf(Number(b.id)) + 1 || 9))
  const nomeCurto = f => { const m = col === 'tft' && /^teamfight tactics \((.+)\)$/i.exec(f.nome); return m ? m[1][0].toUpperCase() + m[1].slice(1) : f.nome }
  const ehCoop = f => f.tipo === 'coop' || f.categoria === 'coop' || /contra a ia|coop/i.test(f.nome)
  const jogaveis = () => E.filas.filter(f => (f.disponivel !== false || f.motivoIndisponivel) && !['treino', 'personalizada'].includes(f.tipo || f.categoria))

  const tela = document.createElement('section')
  tela.id = 'clModos'
  tela.hidden = true
  tela.setAttribute('aria-label', 'Escolher modo de jogo')
  $('principal').append(tela)
  let aba = 'pvp', col = 'rift', escolhida = 0, ocupado = false
  const ehPers = () => aba === 'criar' || aba === 'entrar'

  // descrição e fundo de cada modo, como no client (buscados uma vez, ao abrir a tela)
  let mapas = null
  const PADRAO = { rift: [11, 'CLASSIC'], classic: [453, 'JADE'], aram: [12, 'ARAM'], arena: [30, 'CHERRY'], tft: [22, 'TFT'] }
  async function buscarMapas() {
    if (mapas) return
    mapas = []
    try { mapas = await api.get('/api/modos') } catch { mapas = null }
    if (mapas && !tela.hidden && !ehPers()) desenhar()
  }
  const mapaDe = f => {
    const [id, modo] = PADRAO[col]
    return mapas?.find(m => m.modo === String(f?.modo).toUpperCase() && m.mapa === id) || mapas?.find(m => m.mapa === id && m.modo === modo)
  }
  // código de torneio (o troféu do client)
  function pedirCodigo() {
    let d = $('dlgTorneio')
    if (!d) {
      d = document.createElement('dialog')
      d.id = 'dlgTorneio'; d.className = 'dlg pequeno'; d.setAttribute('aria-labelledby', 'torneioTitulo')
      d.innerHTML = '<form><h2 id="torneioTitulo">Código de torneio</h2><p class="suave">Cole o código que a organização do torneio mandou para entrar na sala dele.</p><input class="busca largo" name="codigo" maxlength="120" autocomplete="off" spellcheck="false" aria-label="Código de torneio"><div class="dlg-rodape"><button type="button" class="bt" data-fechar>Cancelar</button><button class="bt primario">Entrar</button></div></form>'
      document.body.append(d)
      d.addEventListener('submit', async e => {
        e.preventDefault()
        const codigo = e.target.codigo.value.trim()
        if (codigo && await acao('/api/lobby/torneio', { codigo })) { d.close(); fechar() }
      })
    }
    d.querySelector('input').value = ''
    d.showModal()
  }

  function desenhar() {
    const l = E.lobby, pessoas = (l?.membros || []).filter(m => !m.bot).length
    const filas = jogaveis().filter(f => ehCoop(f) === (aba === 'coop'))
    const cols = COLUNAS.filter(([k]) => filas.some(f => coluna(f) === k))
    if (!cols.some(([k]) => k === col)) col = cols[0]?.[0] || 'rift'
    const daColuna = naOrdem(filas.filter(f => coluna(f) === col))
    const serve = f => f.disponivel !== false && !(l && f.tamanhoGrupo > 0 && pessoas > f.tamanhoGrupo)
    if (!daColuna.some(f => Number(f.id) === escolhida && serve(f))) escolhida = Number((daColuna.find(f => l && Number(f.id) === Number(l.fila)) || daColuna.find(serve))?.id) || 0
    const abaBt = (k, n) => `<button type="button" data-aba-modo="${k}" class="${aba === k ? 'on' : ''}">${n}</button>`
    const favoritos = [...filasFav].map(filaPorId).filter(Boolean)
    const recentes = [...new Set([...favoritos, ...filasRecentes.map(filaPorId).filter(Boolean)])].filter(serve).slice(0, 5)
    const dono = !l || l.souLider
    const filaAgora = filaPorId(escolhida), mapa = mapaDe(filaAgora), fundo = mapa?.fundo && api.img(mapa.fundo)
    const textoModo = filaAgora?.descricao || mapa?.descricao || ''
    const nav = `<nav class="mo-abas">${abaBt('pvp', 'PvP')}${abaBt('coop', 'Coop. vs. IA')}<button type="button" data-ir="treino">Treinamento</button><span></span>${abaBt('criar', 'Criar personalizada')}${abaBt('entrar', 'Entrar em personalizada')}</nav>`
    if (ehPers()) { // o formulário e a lista vêm de personalizada.js
      tela.innerHTML = `${nav}<div class="mo-pers"></div><div class="mo-rodape"><button type="button" class="mo-voltar" data-aba-modo="pvp" title="Voltar aos modos" aria-label="Voltar aos modos">‹</button></div>`
      return window.porPersonalizada(tela.querySelector('.mo-pers'), aba)
    }
    tela.innerHTML = `${fundo ? `<img class="mo-fundo" alt="" src="${esc(fundo)}">` : ''}${nav}
      ${recentes.length ? `<div class="mo-recentes"><small>Jogar de novo:</small>${recentes.map(f => `<button type="button" class="bt pequeno" data-recente="${f.id}">${filasFav.has(Number(f.id)) ? '★ ' : ''}${esc(f.nome)}</button>`).join('')}</div>` : ''}
      <div class="mo-colunas">${cols.map(([k, t, nome, icone]) => `<button type="button" class="mo-col ${k === col ? 'on' : ''}" data-col-modo="${k}">${icone}<small>${t}</small><b>${nome}</b></button>`).join('') || '<p class="suave">Carregando os modos de jogo…</p>'}</div>
      ${textoModo && cols.length ? `<p class="mo-descricao">${esc(textoModo)}</p>` : ''}
      <ul class="mo-filas">${daColuna.map(f => {
        const id = Number(f.id), fav = filasFav.has(id)
        const nota = f.disponivel === false ? f.motivoIndisponivel || 'Indisponível agora' : !serve(f) ? `Aceita até ${f.tamanhoGrupo} na sala` : l && Number(l.fila) === id ? 'Modo atual' : ''
        return `<li><button type="button" class="mo-fila ${id === escolhida ? 'on' : ''}" data-fila-modo="${id}" ${serve(f) ? '' : 'disabled'}>${esc(nomeCurto(f))}${nota ? `<small>${esc(nota)}</small>` : ''}</button>
          <button type="button" class="mo-fav ${fav ? 'on' : ''}" data-fila-fav="${id}" title="${fav ? 'Tirar dos favoritos' : 'Favoritar'}" aria-label="${fav ? 'Tirar dos favoritos' : 'Favoritar'}">${fav ? '★' : '☆'}</button></li>`
      }).join('')}</ul>
      <div class="mo-rodape"><button type="button" class="mo-voltar" data-ir="fechar" title="Voltar" aria-label="Voltar">‹</button><button type="button" class="mo-confirmar" data-ir="confirmar" ${escolhida && dono ? '' : 'disabled'}>Confirmar</button><button type="button" class="mo-voltar mo-torneio" data-ir="torneio" title="Inserir código de torneio" aria-label="Inserir código de torneio">${svg('M14 6h20v10a10 10 0 0 1-20 0zM14 10H7c0 7 3 10 8 10M34 10h7c0 7-3 10-8 10M24 26v8M15 40h18')}</button></div>
      ${dono ? '' : '<p class="suave mini">Só o líder da sala muda o modo.</p>'}`
  }
  const livre = () => E.fase === 'Nenhuma' || E.fase === 'Lobby'
  window.abrirModos = () => {
    if (!livre()) return
    const atual = E.lobby && filaPorId(E.lobby.fila)
    if (ehPers()) aba = 'pvp'
    if (atual) { aba = ehCoop(atual) ? 'coop' : 'pvp'; col = coluna(atual); escolhida = Number(atual.id) }
    tela.hidden = false
    document.body.classList.add('vendoModos')
    desenhar()
    buscarMapas()
  }
  function fechar() {
    if (tela.hidden) return
    window.devolverPersonalizada()
    tela.hidden = true; tela.innerHTML = ''
    document.body.classList.remove('vendoModos')
  }
  window.conferirModos = () => { if (!tela.hidden && !livre()) fechar() } // partida achada, seleção ou jogo tiram da frente

  async function confirmar(id) {
    if (ocupado || !id) return
    ocupado = true
    try {
      if (E.lobby) {
        if (Number(E.lobby.fila) === id && !E.lobby.personalizada) return fechar()
        if (!await acao('/api/lobby/modo', { filaId: id }, 'Modo trocado: ' + nomeFila(id) + '.')) return
      } else if (await acao('/api/lobby/criar', { filaId: id }) === false) return
      E.ultimaFilaId = id; lembrarFila(id); fechar()
    } finally { ocupado = false }
  }
  tela.addEventListener('click', e => {
    const t = e.target.closest('button')
    if (!t || t.disabled || t.closest('.mo-pers')) return // a personalizada cuida dos próprios botões
    if (t.dataset.filaFav) return setTimeout(desenhar, 0) // app.js guarda o favorito; aqui só redesenha
    if (t.dataset.abaModo) { aba = t.dataset.abaModo; return desenhar() }
    if (t.dataset.colModo) { col = t.dataset.colModo; return desenhar() }
    if (t.dataset.filaModo) { escolhida = Number(t.dataset.filaModo); return desenhar() }
    if (t.dataset.recente) return confirmar(Number(t.dataset.recente))
    const ir = t.dataset.ir
    if (ir === 'confirmar') return confirmar(escolhida)
    if (ir === 'torneio') return pedirCodigo()
    fechar()
    if (ir === 'treino') { window.clFora = true; renderTudo(); document.querySelector('[data-aba-fila="treino"]')?.click() }
  })

  document.addEventListener('personalizada:pronta', fechar) // sala criada ou aberta: mostra a sala

  // o "voltar" da sala leva para esta tela (no lugar do botão "Mudar modo")
  const voltar = document.createElement('button')
  voltar.type = 'button'; voltar.id = 'clVoltarModos'; voltar.title = 'Voltar aos modos'; voltar.setAttribute('aria-label', 'Voltar aos modos'); voltar.textContent = '‹'
  voltar.addEventListener('click', () => window.abrirModos())
  $('lobbyFila').before(voltar)
  // qualquer outro destino da barra de cima tira esta tela da frente
  document.addEventListener('click', e => { if (e.target.closest('[data-cl], [data-aba-fila], #perfil, #clRodape, #clFixos [data-cl]') && !tela.contains(e.target) && !e.target.closest('#clBarra, #painelVoice')) fechar() }, true)

  // ---------- salas ---------- Arena em quadros de equipe; TFT em quadrados, com você no meio e suas preparações
  let prep = null, buscando = false
  async function buscarPrep() {
    if (buscando) return
    buscando = true
    try {
      const itens = await Promise.all(['bonequinho', 'mapa'].map(tipo => api.post('/api/tft/visual', { tipo }).then(d => d.itens.find(i => i.sel), () => null)))
      prep = itens.map(i => (i ? api.img(i.imagem) : ''))
      porPrep()
    } finally { buscando = false }
  }
  function porPrep() {
    const eu = $('lobbyMembros').querySelector('li.eu')
    if ($('telaLobby').dataset.sala !== 'tft' || !eu || eu.querySelector('.tft-prep') || !prep) return
    const d = document.createElement('div')
    d.className = 'tft-prep'
    d.innerHTML = `<small>Preparações</small><div>${prep.map(u => (u ? `<img alt="" src="${esc(u)}">` : '<i></i>')).join('')}</div><button type="button" class="bt pequeno" data-cl="tft">Trocar</button>`
    eu.append(d)
  }
  function marcarSala() {
    const l = E.lobby
    const tipo = !l ? '' : window.ehSalaTft(l) ? 'tft' : String(l.modo).toUpperCase() === 'CHERRY' ? 'arena' : ''
    if ($('telaLobby').dataset.sala !== tipo) { $('telaLobby').dataset.sala = tipo; prep = null }
    if (tipo === 'tft') { if (prep) porPrep(); else buscarPrep() }
  }
  new MutationObserver(marcarSala).observe($('lobbyMembros'), { childList: true })
  new MutationObserver(marcarSala).observe($('telaLobby'), { attributes: true, attributeFilter: ['hidden'] })
  marcarSala()
})()
