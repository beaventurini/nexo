// Nexo — chat de texto da sala (pedido 20/12).
// Mostra as mensagens da sala (ou do time, na seleção) e manda avisos rápidos com um clique.
// O servidor valida e limita tudo de novo (tamanho, 1 por segundo, 5 a cada 10 s).
;(() => {
  // O chat pode ir para outra janela, onde document.getElementById não o acha: guarda cada peça na primeira vez.
  const pecas = {}
  const $ = id => pecas[id] || (pecas[id] = document.getElementById(id))
  for (const e of document.querySelectorAll('#painelChat [id]')) pecas[e.id] = e
  const lista = $('chatLista')
  let ultimaQtd = 0
  let vistas = 0 // mensagens já vistas (para avisar quando o chat está minimizado)
  let ultimoId = ''
  let enviando = false
  let chatPronto = true // false enquanto o LoL não deixou entrar no chat

  const hhmm = t => {
    if (!t) return ''
    const d = new Date(t)
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
  }

  // Onde o painel fica (pedido 20/12): dentro da tela da sala ou da fila; na seleção, na barra do lado,
  // logo abaixo do painel "Partida" e sem as mensagens rápidas.
  const painel = $('painelChat')
  const ladoAnterior = $('painelPartida')
  function posicionar(sala) {
    $('chatRapido').hidden = sala === 'selecao'
    if (janela) return
    // versão 2: fora da seleção o chat fica ancorado no canto de baixo e continua lá em qualquer aba, como no client
    if (V2 && sala !== 'selecao') {
      if (painel.parentNode !== document.body) document.body.append(painel)
      painel.classList.remove('chat-solto', 'chat-dentro')
      painel.classList.add('chat-doca')
      for (const t of ['telaLobby', 'telaFila'].map($)) if (t) t.classList.remove('com-chat')
      $('btChatPrender').hidden = true
      lista.style.height = painel.style.left = painel.style.bottom = ''
      return
    }
    painel.classList.remove('chat-doca')
    const solto = modo === 'solto'
    painel.classList.toggle('chat-solto', solto)
    $('btChatPrender').hidden = !solto
    const tela = solto ? null : ['telaLobby', 'telaFila'].map($).find(t => t && !t.hidden)
    if (solto) {
      if (painel.parentNode !== document.body) document.body.append(painel)
    } else if (tela) {
      if (painel.parentNode !== tela) tela.appendChild(painel)
    } else if (painel.previousElementSibling !== ladoAnterior) {
      ladoAnterior.after(painel)
    }
    painel.classList.toggle('chat-dentro', !!tela)
    // a tela com o chat vira coluna com o chat preso embaixo: ele cresce para cima
    for (const t of ['telaLobby', 'telaFila'].map($)) if (t) t.classList.toggle('com-chat', t === tela && !painel.hidden)
    // altura escolhida pelo usuário vale só dentro da sala/fila; na lateral fica a altura normal
    lista.style.height = tela || solto ? limitarAltura(lerAltura()) + 'px' : ''
    if (solto) colocar(posicao.x, posicao.y); else painel.style.left = painel.style.bottom = ''
  }

  // ---------- chat solto (pedido 23/12): arrastar pelo título; 📌 prende de volta ----------
  // Guarda a distância da esquerda e de BAIXO: assim a alça de altura continua crescendo para cima.
  let janela = null
  const V2 = document.documentElement?.dataset?.versao === '2'
  let modo = lerPref('chatModo', '') === 'solto' ? 'solto' : 'preso'
  const [px, py] = lerPref('chatPos', '').split(',').map(Number)
  let posicao = { x: px || 12, y: py || 12 }
  function colocar(x, y) {
    const r = painel.getBoundingClientRect()
    posicao = { x: Math.round(Math.max(0, Math.min(x, window.innerWidth - r.width))), y: Math.round(Math.max(0, Math.min(y, window.innerHeight - r.height))) }
    painel.style.left = posicao.x + 'px'
    painel.style.bottom = posicao.y + 'px'
  }
  const refazer = () => posicionar(E.chatSala && E.chatSala.sala)
  painel.addEventListener('pointerdown', e => {
    if (janela || V2 || e.button !== 0 || !e.target.closest('.painel-cab') || e.target.closest('button')) return
    const r = painel.getBoundingClientRect(), dx = e.clientX - r.left, dy = r.bottom - e.clientY
    let andando = false
    const andar = ev => {
      if (!andando && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return // clique tremido não solta
      if (!andando) { andando = true; document.body.classList.add('soltandoChat'); if (modo !== 'solto') { modo = 'solto'; refazer() } }
      colocar(ev.clientX - Math.min(dx, painel.offsetWidth - 20), window.innerHeight - ev.clientY - dy)
    }
    const fim = () => {
      for (const n of ['pointerup', 'pointercancel']) window.removeEventListener(n, fim)
      window.removeEventListener('pointermove', andar)
      document.body.classList.remove('soltandoChat')
      if (andando) { salvarPref('chatModo', 'solto'); salvarPref('chatPos', posicao.x + ',' + posicao.y) }
    }
    window.addEventListener('pointermove', andar)
    for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, fim)
  })
  $('btChatPrender').addEventListener('click', () => { modo = 'preso'; salvarPref('chatModo', ''); refazer() })
  window.addEventListener('resize', () => { if (modo === 'solto' && !janela && !painel.hidden) colocar(posicao.x, posicao.y) })

  // ---------- chat em outra janela: o MESMO painel muda de janela (nada duplicado); fechar traz de volta ----------
  function voltarDaJanela() {
    if (!janela) return
    const w = janela.w
    clearInterval(janela.vigia); janela.copia.disconnect(); janela = null
    document.body.append(document.adoptNode(painel))
    if (!w.closed) w.close()
    $('btChatJanela').hidden = false
    if (typeof aplicarPaineis === 'function') aplicarPaineis() // visual.js: volta minimizado se estava assim
    ultimoId = ''
    renderChatSala()
  }
  $('btChatJanela').addEventListener('click', () => {
    const w = window.open('', 'nexoChat', 'popup,width=380,height=480')
    if (!w) return aviso('O navegador não deixou abrir outra janela.', 'erro')
    const d = w.document
    d.title = 'Chat da sala'
    d.documentElement.lang = 'pt-BR'
    d.head.replaceChildren(...[...document.querySelectorAll('link[rel=stylesheet], link[rel=icon]')].map(l => {
      const c = d.createElement('link'); c.rel = l.rel; c.href = l.href; return c
    }))
    const vestir = () => { d.body.className = document.body.className + ' janela-chat'; d.body.style.cssText = document.body.style.cssText }
    vestir()
    const copia = new MutationObserver(vestir) // trocar de tema vale na hora nas duas
    copia.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] })
    for (const t of ['telaLobby', 'telaFila'].map($)) if (t) t.classList.remove('com-chat')
    painel.classList.remove('chat-solto', 'chat-dentro', 'chat-doca', 'recolhido')
    painel.style.left = painel.style.bottom = lista.style.height = ''
    $('btChatPrender').hidden = $('btChatJanela').hidden = true
    d.body.replaceChildren(d.adoptNode(painel))
    d.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault() })
    // tem de voltar ANTES de a janela acabar de fechar: depois disso o navegador apaga os cliques de tudo que ficou nela
    w.addEventListener('pagehide', voltarDaJanela)
    janela = { w, copia, vigia: setInterval(() => { if (w.closed) voltarDaJanela() }, 500) }
    renderChatSala()
    lista.scrollTop = lista.scrollHeight
  })
  window.addEventListener('pagehide', () => janela?.w.close())

  // Altura ajustável (pedido 20/12): arrastar a alça embaixo das mensagens. Fica salva neste PC.
  const CHAVE_ALTURA = 'nexo.alturaChat'
  const ALTURA_PADRAO = 200, ALTURA_MIN = 100
  const limitarAltura = h => Math.round(Math.max(ALTURA_MIN, Math.min(window.innerHeight * 0.65, h)))
  const lerAltura = () => { try { return Number(localStorage.getItem(CHAVE_ALTURA)) || ALTURA_PADRAO } catch { return ALTURA_PADRAO } }
  const salvarAltura = h => { try { localStorage.setItem(CHAVE_ALTURA, String(limitarAltura(h))) } catch {} }
  const alca = $('chatAlca')
  let inicioY = 0, inicioH = 0
  // a alça fica EM CIMA das mensagens: puxar para cima aumenta, para baixo diminui
  // A parte de baixo do chat (caixa de escrever e botões) fica parada na tela: se ela se mexer
  // ao mudar a altura, a área da sala rola o mesmo tanto para compensar. Assim só a borda de cima anda.
  const mover = e => {
    const area = painel.closest('main')
    const fundoAntes = painel.getBoundingClientRect().bottom
    lista.style.height = limitarAltura(inicioH - (e.clientY - inicioY)) + 'px'
    if (area) area.scrollTop += painel.getBoundingClientRect().bottom - fundoAntes
  }
  const soltar = () => {
    document.body.classList.remove('arrastandoChat')
    window.removeEventListener('pointermove', mover)
    window.removeEventListener('pointerup', soltar)
    salvarAltura(lista.getBoundingClientRect().height)
  }
  alca.addEventListener('pointerdown', e => {
    e.preventDefault()
    inicioY = e.clientY
    inicioH = lista.getBoundingClientRect().height
    document.body.classList.add('arrastandoChat')
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  })
  alca.addEventListener('dblclick', () => { salvarAltura(ALTURA_PADRAO); lista.style.height = ALTURA_PADRAO + 'px' })
  alca.addEventListener('keydown', e => { // teclado: seta para cima aumenta 20 px, para baixo diminui
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const h = limitarAltura(lista.getBoundingClientRect().height + (e.key === 'ArrowUp' ? 20 : -20))
    lista.style.height = h + 'px'; salvarAltura(h)
  })
  window.addEventListener('resize', () => { if (painel.classList.contains('chat-dentro')) lista.style.height = limitarAltura(lerAltura()) + 'px' })

  // Trava das mensagens rápidas: depois de um clique, ficam paradas alguns segundos (anti-spam).
  const TRAVA_MS = 5000
  let travadoAte = 0
  let timerTrava = null
  function aplicarTrava() {
    const resta = Math.ceil((travadoAte - Date.now()) / 1000)
    $('chatRapido').querySelectorAll('button').forEach(b => {
      b.disabled = resta > 0 || !chatPronto
      b.dataset.resta = resta > 0 ? resta : ''
    })
    $('chatRapido').classList.toggle('travado', resta > 0)
    clearTimeout(timerTrava)
    if (resta > 0) timerTrava = setTimeout(aplicarTrava, 250)
  }

  // ---------- mensagens prontas (engrenagem > Chat): guardadas na config do app ----------
  // Cópia do padrão de src/features/config.js, para "Restaurar padrão" e enquanto a config não chega.
  const PADRAO_MSG = [
    { botao: '✅ Pronto', texto: '✅ Pronto!' }, { botao: '⏳ Espera', texto: '⏳ Espera 1 minuto' },
    { botao: '❌ Agora não', texto: '❌ Agora não dá' }, { botao: '🎮 Bora?', texto: '🎮 Bora jogar?' },
  ]
  const mensagens = () => PADRAO_MSG.map((d, i) => ({ ...d, ...(E.config?.mensagensChat?.[i] || {}) }))
  let rapidasFeitas = ''
  function renderRapidas() {
    const l = mensagens(), j = JSON.stringify(l)
    if (j === rapidasFeitas) return
    rapidasFeitas = j
    $('chatRapido').innerHTML = l.map(m =>
      `<button class="bt pequeno" data-chat-rapido="${esc(m.texto)}" title="Manda no chat: ${esc(m.texto)}">${esc(m.botao)}</button>`).join('')
    aplicarTrava()
  }
  const campos = () => [...$('mensagensCampos').children].map(f => ({
    botao: f.querySelector('[data-campo=botao]').value.trim(), texto: f.querySelector('[data-campo=texto]').value.trim() }))
  function preencher(l) {
    $('mensagensCampos').innerHTML = l.map((m, i) => `<fieldset><legend>Botão ${i + 1}</legend>
      <label>No botão <input type="text" data-campo="botao" maxlength="20" required value="${esc(m.botao)}"></label>
      <label>Mensagem enviada <input type="text" data-campo="texto" maxlength="200" required value="${esc(m.texto)}"></label></fieldset>`).join('')
  }
  window.abrirMensagensChat = () => { preencher(mensagens()); $('chatSalvo').textContent = '' }
  // campo apagado volta ao texto padrão daquele botão
  const salvar = criarSalvador('chatSalvo', () => ({ corpo: { mensagensChat: campos().map((m, i) => ({ botao: m.botao || PADRAO_MSG[i].botao, texto: m.texto || PADRAO_MSG[i].texto })) } }))
  $('formMensagens').addEventListener('input', salvar)
  $('formMensagens').addEventListener('submit', e => e.preventDefault())
  $('btMensagensPadrao').addEventListener('click', () => { preencher(PADRAO_MSG); salvar() })
  $('dlgChat').addEventListener('close', renderRapidas)

  window.renderChatSala = function renderChatSala() {
    renderRapidas()
    const c = E.chatSala
    // sozinho na sala não há com quem falar: o chat só aparece com 2 ou mais (na seleção, sempre)
    const sozinho = !!(c && c.sala !== 'selecao' && E.lobby && (E.lobby.membros?.length || 0) < 2)
    const ativo = !!(c && c.ativo) && !sozinho
    painel.hidden = !ativo && !janela
    posicionar(c && c.sala)
    if (!ativo) {
      ultimaQtd = vistas = 0; ultimoId = ''
      if (janela) { // a janela extra continua aberta, esperando a próxima sala
        lista.innerHTML = '<li class="mini suave">Entre numa sala para usar o chat.</li>'
        $('chatStatus').textContent = ''; $('chatAviso').hidden = true; $('btChatEnviar').disabled = true
        chatPronto = false; aplicarTrava()
      }
      return
    }
    const total = Array.isArray(c.mensagens) ? c.mensagens.length : 0
    if (!painel.classList.contains('recolhido') || total < vistas) vistas = total
    const novas = total - vistas // só minimizado: quantas chegaram sem você ver
    $('chatStatus').textContent = novas ? (novas === 1 ? '1 nova' : novas + ' novas') : c.sala === 'selecao' ? 'Seu time' : 'Sala do grupo'
    $('chatStatus').classList.toggle('tem-novas', !!novas)
    // conectando ou com problema: avisa e não deixa enviar à toa (sem "estado" = pronto)
    const pronto = !c.estado || c.estado === 'pronto'
    $('chatAviso').hidden = pronto
    $('chatAviso').textContent = pronto ? '' : c.motivo || 'Conectando ao chat…'
    $('chatAviso').classList.toggle('problema', c.estado === 'problema')
    if (chatPronto !== pronto) { chatPronto = pronto; aplicarTrava() }
    $('btChatEnviar').disabled = enviando || !pronto
    const msgs = Array.isArray(c.mensagens) ? c.mensagens : []
    const fim = (msgs.length ? msgs[msgs.length - 1].id + '|' + msgs.length : '') + (pronto ? '' : '|espera')
    if (fim === ultimoId && lista.children.length) return // nada mudou
    // só desce sozinho se a pessoa já estava vendo o fim da conversa
    const noFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 30
    lista.innerHTML = msgs.length
      ? msgs.map(m => `<li class="${m.eu ? 'eu' : ''}"><span class="chat-nome">${esc(m.nome)}</span>`
          + `<span class="chat-hora mini suave">${esc(hhmm(m.hora))}</span><span class="chat-texto">${esc(m.texto)}</span></li>`).join('')
      : !pronto ? '' : `<li class="mini suave">Nenhuma mensagem ainda.${c.sala === 'selecao' ? '' : ' Use os botões para avisar o grupo.'}</li>`
    if (noFim || msgs.length > ultimaQtd) lista.scrollTop = lista.scrollHeight
    ultimaQtd = msgs.length
    ultimoId = fim
  }

  async function enviar(texto) {
    texto = String(texto || '').trim()
    if (!texto || enviando || !chatPronto) return false
    enviando = true
    $('btChatEnviar').disabled = true
    try {
      const r = await acao('/api/chat-sala/enviar', { texto })
      if (r && r.ativo !== undefined) { E.chatSala = r; renderChatSala() }
      return !!r
    } finally {
      enviando = false
      $('btChatEnviar').disabled = !chatPronto
    }
  }

  $('chatRapido').addEventListener('click', e => {
    const b = e.target.closest('button[data-chat-rapido]')
    if (!b || b.disabled || Date.now() < travadoAte || enviando || !chatPronto) return
    travadoAte = Date.now() + TRAVA_MS // trava já no clique: clicar várias vezes não repete a mensagem
    aplicarTrava()
    enviar(b.dataset.chatRapido)
  })
  $('formChat').addEventListener('submit', async e => {
    e.preventDefault()
    const campo = $('chatTexto')
    if (await enviar(campo.value)) campo.value = ''
    campo.focus()
  })

  // estado inicial (depois disso chega pelos eventos)
  ;(async () => {
    try { const c = await api.get('/api/chat-sala'); if (c && !E.chatSala) { E.chatSala = c; renderChatSala() } } catch {}
  })()
})()
