// Nexo - chats privados com amigos (pedido 23/12).
// O servidor confere tudo de novo (só amigos, tamanho, limite de envio) e guarda o texto só na memória.
;(() => {
  const lista = $('conversaLista')
  let aberto = null // puuid da conversa na tela
  let ultimo = ''
  let enviando = false
  const rascunhos = new Map() // puuid -> texto ainda não enviado (só nesta janela)

  const hora = t => {
    if (!t) return ''
    const d = new Date(t), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
    return d.toDateString() === new Date().toDateString() ? hm : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${hm}`
  }
  const naoLidas = () => E.conversas?.naoLidas || []

  // A lista de amigos é redesenhada inteira pelo app.js: o botão é recolocado a cada vez.
  function botoesDosAmigos() {
    const n = new Map(naoLidas().map(x => [x.puuid, x.n]))
    for (const li of $('amigosLista').querySelectorAll('li[data-amigo]')) {
      const id = li.dataset.amigo
      if (!id) continue
      let b = li.querySelector('.amigo-chat')
      if (!b) {
        b = document.createElement('button')
        b.className = 'amigo-chat' // menuDireito.js clica neste botão: não mudar o nome da classe
        li.appendChild(b)
      }
      const q = n.get(id) || 0
      const texto = q ? (q > 9 ? '9+' : String(q)) : '💬'
      if (b.textContent !== texto) b.textContent = texto
      b.classList.toggle('tem', q > 0)
      b.title = q ? `${q} ${q === 1 ? 'mensagem nova' : 'mensagens novas'}` : 'Conversar'
      b.setAttribute('aria-label', q ? `Conversar, ${b.title}` : 'Conversar')
    }
  }
  new MutationObserver(botoesDosAmigos).observe($('amigosLista'), { childList: true })

  // ---------- balão de mensagem nova: aparece quando a conta de um amigo sobe ----------
  const baloes = document.createElement('div')
  baloes.className = 'msg-baloes'
  baloes.setAttribute('aria-live', 'polite')
  document.body.appendChild(baloes)
  let contas = null // puuid -> quantas não lidas na última vez; null = ainda não sei (não avisa o que já estava)

  function balao(x) {
    baloes.querySelector(`[data-puuid="${CSS.escape(x.puuid)}"]`)?.remove()
    const nome = x.nome.split('#')[0]
    const d = document.createElement('div')
    d.className = 'msg-balao'
    d.dataset.puuid = x.puuid
    d.innerHTML = `<button class="msg-corpo"><span class="msg-foto">${esc(nome.slice(0, 2).toUpperCase())}</span><span class="msg-textos"><b>${esc(nome)}${x.n > 1 ? ` <em>${x.n}</em>` : ''}</b><span>${esc(x.texto || 'Mandou uma mensagem')}</span></span></button><button class="msg-fechar" aria-label="Fechar aviso">×</button>`
    d.querySelector('.msg-corpo').addEventListener('click', () => { d.remove(); abrir(x.puuid) })
    d.querySelector('.msg-fechar').addEventListener('click', () => d.remove())
    baloes.appendChild(d)
    while (baloes.children.length > 3) baloes.firstElementChild.remove()
    let resta = 7
    const conta = setInterval(() => {
      if (!d.isConnected) return clearInterval(conta)
      if (!d.matches(':hover, :focus-within') && --resta <= 0) { clearInterval(conta); d.remove() }
    }, 1000)
  }

  function avisarNovas() {
    const agora = new Map(naoLidas().map(x => [x.puuid, x.n]))
    if (contas) {
      const chegaram = naoLidas().filter(x => x.n > (contas.get(x.puuid) || 0))
      chegaram.forEach(balao)
      if (chegaram.length) window.tocarSom?.('mensagem')
    }
    for (const d of [...baloes.children]) if (!agora.has(d.dataset.puuid)) d.remove() // já leu
    contas = agora
  }

  window.renderConversas = function renderConversas() {
    botoesDosAmigos()
    avisarNovas()
    // total no título: vale também para amigo offline, que pode não estar na lista
    const total = naoLidas().reduce((s, x) => s + x.n, 0)
    $('btNaoLidas').hidden = !total
    $('btNaoLidas').textContent = `💬 ${total} ${total === 1 ? 'nova' : 'novas'}`
    $('btNaoLidas').title = 'Abrir: ' + naoLidas().map(x => x.nome).join(', ')

    const a = E.conversas?.aberta || null
    $('painelConversa').hidden = !a
    if ((a?.puuid || null) !== aberto) {
      if (aberto) rascunhos.set(aberto, $('conversaTexto').value)
      aberto = a?.puuid || null
      ultimo = ''
      $('conversaTexto').value = aberto ? rascunhos.get(aberto) || '' : ''
      if (aberto) $('conversaTexto').focus()
    }
    if (!a) return
    $('conversaNome').innerHTML = nomeComTag(a.nome)
    $('conversaAviso').hidden = !a.problema
    $('conversaAviso').textContent = a.problema || ''
    const j = JSON.stringify(a.mensagens)
    if (j === ultimo) return
    const primeira = !ultimo
    const noFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 30
    ultimo = j
    lista.innerHTML = a.mensagens.length
      ? a.mensagens.map(m => `<li class="${m.eu ? 'eu' : ''}"><span class="chat-nome">${m.eu ? 'Você' : esc(a.nome.split('#')[0])}</span>`
          + `<span class="chat-hora mini suave">${esc(hora(m.hora))}</span><span class="chat-texto">${esc(m.texto)}</span></li>`).join('')
      : '<li class="mini suave">Nenhuma mensagem para mostrar. Escreva a primeira.</li>'
    if (primeira || noFim || a.mensagens.at(-1)?.eu) lista.scrollTop = lista.scrollHeight
  }

  async function pedir(caminho, corpo) {
    const r = await acao(caminho, corpo)
    if (r && 'aberta' in r) { E.conversas = r; renderConversas() }
    return r
  }
  const abrir = puuid => pedir('/api/conversas/abrir', { puuid })

  $('amigosLista').addEventListener('click', e => {
    const b = e.target.closest('.amigo-chat')
    if (b) abrir(b.closest('li').dataset.amigo)
  })
  $('btNaoLidas').addEventListener('click', () => { const x = naoLidas()[0]; if (x) abrir(x.puuid) })
  $('btConversaFechar').addEventListener('click', () => pedir('/api/conversas/fechar', {}))
  $('painelConversa').addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); pedir('/api/conversas/fechar', {}) }
  })
  $('formConversa').addEventListener('submit', async e => {
    e.preventDefault()
    const campo = $('conversaTexto'), texto = campo.value.trim(), para = aberto
    if (!texto || !para || enviando) return
    enviando = true
    $('btConversaEnviar').disabled = true
    try {
      if (await pedir('/api/conversas/enviar', { puuid: para, texto })) {
        rascunhos.delete(para)
        if (aberto === para && campo.value.trim() === texto) campo.value = ''
      }
    } finally {
      enviando = false
      $('btConversaEnviar').disabled = false
      if (aberto) campo.focus()
    }
  })

  // ---------- arrastar pelo título, como o chat da sala; duplo clique volta ao canto (pedido 23/12) ----------
  // Guarda a distância da DIREITA e de BAIXO (o canto padrão). "lugar" é o escolhido; na tela ele é
  // limitado para nunca sair da janela, sem perder a escolha quando a janela encolhe.
  const painel = $('painelConversa'), topo = painel.querySelector('.conversa-topo')
  const [ld, lb] = lerPref('conversaPos', '').split(',').map(Number)
  let lugar = Number.isFinite(ld) && Number.isFinite(lb) ? { d: ld, b: lb } : null // null = canto padrão
  const tela = document.documentElement // sem contar a barra de rolagem
  const limitar = (v, max) => Math.round(Math.max(0, Math.min(v, max)))
  function colocar() {
    if (!lugar) { painel.style.right = painel.style.bottom = ''; return }
    if (!painel.offsetWidth) return // escondido: não dá para medir
    painel.style.right = limitar(lugar.d, tela.clientWidth - painel.offsetWidth) + 'px'
    painel.style.bottom = limitar(lugar.b, tela.clientHeight - painel.offsetHeight) + 'px'
  }
  topo.title = 'Arraste para mover (duplo clique: volta ao canto)'
  topo.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return
    const r = painel.getBoundingClientRect(), dx = r.right - e.clientX, dy = r.bottom - e.clientY
    let andando = false
    const andar = ev => {
      if (!andando && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return // clique tremido não move
      if (!andando) { andando = true; document.body.classList.add('movendoConversa') }
      lugar = {
        d: limitar(tela.clientWidth - ev.clientX - dx, tela.clientWidth - painel.offsetWidth),
        b: limitar(tela.clientHeight - ev.clientY - dy, tela.clientHeight - painel.offsetHeight),
      }
      colocar()
    }
    const fim = () => {
      for (const n of ['pointerup', 'pointercancel']) window.removeEventListener(n, fim)
      window.removeEventListener('pointermove', andar)
      document.body.classList.remove('movendoConversa')
      if (andando) salvarPref('conversaPos', lugar.d + ',' + lugar.b)
    }
    window.addEventListener('pointermove', andar)
    for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, fim)
  })
  topo.addEventListener('dblclick', e => {
    if (e.target.closest('button')) return
    lugar = null; salvarPref('conversaPos', ''); colocar()
  })
  // abrir a conversa, aparecer o aviso ou mudar a janela muda o tamanho: confere se ainda cabe
  new ResizeObserver(colocar).observe(painel)
  window.addEventListener('resize', colocar)

  // estado inicial (depois disso chega pelos eventos)
  ;(async () => {
    try { const c = await api.get('/api/conversas'); if (c && !E.conversas) { E.conversas = c; renderConversas() } } catch {}
  })()
})()
