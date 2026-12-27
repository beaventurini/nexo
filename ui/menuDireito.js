// Nexo - menu do botão direito
// - Campo onde se escreve: Recortar / Copiar / Colar / Selecionar tudo. Na primeira vez que se usa o
//   Colar, o Edge pergunta se pode ler a área de transferência. Se a pessoa negar, os campos voltam
//   a ter o menu normal do Edge (nele o Colar funciona sem permissão).
// - Campo só de leitura: Copiar / Selecionar tudo.
// - Clique em cima de um texto selecionado (ex.: chat): Copiar.
// - Amigo da lista: ver perfil, chamar para a partida, mensagem e mutar na voz (o que não dá agora fica apagado, com o motivo).
// - Jogador da sala: dar liderança e expulsar (os mesmos botões da linha, com a mesma confirmação).
// - Qualquer outro lugar: não aparece nada.
// Outro script pode ter menu próprio: basta tratar 'contextmenu' antes e chamar preventDefault().
;(() => {
  const TIPOS_TEXTO = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number'])
  const MARGEM = 6
  let menu = null
  let focoAntes = null
  let podeColar = false // 'granted' ou 'prompt'; sem resposta do navegador, fica o menu normal

  navigator.permissions?.query({ name: 'clipboard-read' }).then(p => {
    const ver = () => { podeColar = p.state !== 'denied' }
    ver()
    p.addEventListener('change', ver)
  }).catch(() => {})

  // 'escrever' | 'ler' | 'livre' (editor de texto rico: menu normal) | null
  function tipoCampo(el) {
    if (el.isContentEditable) return 'livre'
    const texto = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && TIPOS_TEXTO.has(el.type))
    if (!texto || el.disabled) return null
    return el.readOnly ? 'ler' : 'escrever'
  }

  function trechoDoCampo(campo) {
    if (campo.type === 'password') return ''
    try { return campo.value.slice(campo.selectionStart, campo.selectionEnd) } catch { return '' }
  }

  // Com o mouse, só vale se o clique foi em cima do trecho selecionado; pelo teclado, vale a seleção que houver.
  function textoSelecionado(ev, teclado) {
    const s = window.getSelection()
    if (!s || s.isCollapsed || !s.rangeCount || !s.toString().trim()) return null
    const caixas = [...s.getRangeAt(0).getClientRects()]
    const dentro = r => ev.clientX >= r.left - 2 && ev.clientX <= r.right + 2 && ev.clientY >= r.top - 2 && ev.clientY <= r.bottom + 2
    if (!teclado && !caixas.some(dentro)) return null
    return { texto: s.toString(), caixa: caixas[0] }
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); return true } catch { return document.execCommand('copy') }
  }

  // só apaga do campo se copiou mesmo
  async function recortar(campo, trecho) {
    if (await copiar(trecho) && campo.isConnected) { campo.focus(); document.execCommand('delete') }
  }

  // execCommand mantém o Ctrl+Z e avisa o resto do app que o campo mudou; também respeita o maxlength
  async function colar(campo) {
    let texto = ''
    try { texto = await navigator.clipboard.readText() } catch { return } // negou: da próxima vez vem o menu normal
    if (!texto || !campo.isConnected) return
    campo.focus()
    document.execCommand('insertText', false, texto)
  }

  function fechar(devolverFoco) {
    if (!menu) return
    const m = menu
    menu = null
    m.remove()
    if (devolverFoco && focoAntes?.isConnected) focoAntes.focus({ preventScroll: true })
    focoAntes = null
  }

  function abrir(itens, x, y, dono, teclado) {
    fechar(false)
    focoAntes = document.activeElement
    const m = document.createElement('div')
    m.className = 'menu-direito'
    m.setAttribute('role', 'menu')
    m.setAttribute('popover', 'manual') // camada de cima: não é cortado nem fica atrás de nada
    for (const [rotulo, fazer, motivo] of itens) { // com motivo = não dá agora
      const b = document.createElement('button')
      b.type = 'button'
      b.setAttribute('role', 'menuitem')
      b.textContent = rotulo
      if (motivo) {
        b.disabled = true
        b.append(Object.assign(document.createElement('small'), { textContent: motivo }))
      }
      b.addEventListener('click', () => { fechar(true); fazer() })
      m.append(b)
    }
    m.addEventListener('mousedown', e => e.preventDefault()) // não perde a seleção
    m.addEventListener('click', e => e.stopPropagation())
    // com uma janelinha (dialog) aberta, o que está fora dela não recebe clique: o menu entra nela
    ;(dono.closest('dialog[open]') || document.body).append(m)
    m.showPopover()
    const r = m.getBoundingClientRect()
    m.style.left = Math.max(MARGEM, Math.min(x, window.innerWidth - r.width - MARGEM)) + 'px'
    m.style.top = Math.max(MARGEM, Math.min(y, window.innerHeight - r.height - MARGEM)) + 'px'
    menu = m
    // pelo teclado o primeiro item já vem marcado; com o mouse, nenhum
    m.tabIndex = -1
    ;(teclado && m.querySelector('button:enabled') || m).focus({ preventScroll: true })
  }

  // ---- amigo da lista ----

  // Mesmas regras do botão "Convidar" da lista (app.js); o servidor confere de novo.
  function motivoNaoChamar(a) {
    if (E.fase !== 'Lobby') return 'Crie uma sala primeiro'
    if (E.lobby?.podeConvidar === false) return 'Você não pode convidar nesta sala'
    if ((E.lobby?.membros || []).some(m => semTag(m.nome) === semTag(a.nome))) return 'Já está na sala'
    if ((E.lobby?.convites || []).some(m => conviteEsperando(m) && semTag(m.nome) === semTag(a.nome))) return 'Esperando a pessoa responder'
    if (tipoStatus(a.status) === 'offline') return 'Está offline'
    if (a.status === 'mobile' || a.outroJogo) return 'Não está no LoL'
    if (['inGame', 'championSelect', 'inQueue'].includes(a.jogo)) return 'Está ocupado em outra partida'
    return ''
  }

  // o botão 💬 que o conversas.js põe em cada amigo (procurado na hora: a lista é redesenhada)
  const botaoChat = a => document.querySelector(`#amigosLista [data-amigo="${CSS.escape(a.puuid)}"] .amigo-chat`)

  function itensAmigo(a) {
    const naVoz = E.voice?.naSala ? (E.voice.participantes || []).find(p => p.puuid === a.puuid && !p.eu) : null
    return [
      ['Ver perfil', () => abrirPerfil(a.puuid), perfilLivre() ? '' : 'Não dá durante a partida'],
      ['Chamar pra partida', () => acao('/api/amigos/convidar', { nome: a.nome }, 'Convite enviado para ' + a.nome + '.'), motivoNaoChamar(a)],
      ['Enviar mensagem', () => botaoChat(a)?.click(), botaoChat(a) ? '' : 'Ainda não disponível'],
      [naVoz?.mudo ? 'Desmutar amigo' : 'Mutar amigo', () => acao('/api/voice/mutar', { puuid: a.puuid, mudo: !naVoz.mudo }),
        naVoz ? '' : 'Não está na voz com você'],
      ...(window.itensPastaAmigo?.(a) || []),
      ...(window.itensGerenciarAmigo?.(a) || []), // excluir e bloquear (amigosGerenciar.js)
    ]
  }

  // ---- jogador da sala ----
  // Usa os botões que o app.js põe na linha (só para o líder); quem confirma e pede ao LoL é o sala.js.
  function itensMembro(li) {
    const bts = [...li.querySelectorAll('button[data-lider]')]
    if (bts.length) {
      return bts.map(({ textContent, dataset: { lider, id } }) => [textContent, () => // procurado na hora: a lista é redesenhada
        document.querySelector(`#lobbyMembros [data-lider="${lider}"][data-id="${CSS.escape(id)}"]`)?.click()])
    }
    if (li.classList.contains('eu') || !li.querySelector('.avatar')) return [] // eu mesmo ou vaga livre
    const motivo = E.lobby?.souLider !== true ? 'Só o líder da sala pode' : E.fase !== 'Lobby' ? 'Pare de procurar partida primeiro' : 'Não dá agora'
    return [['Dar liderança', null, motivo], ['Expulsar', null, motivo]]
  }

  // botão ⋯ de cada amigo: o mesmo menu do botão direito
  $('amigosLista').addEventListener('click', ev => {
    const b = ev.target.closest('[data-amigo-mais]')
    const a = b && (E.amigos || []).find(x => x.puuid === b.closest('li').dataset.amigo)
    if (!a) return
    const r = b.getBoundingClientRect()
    abrir(itensAmigo(a), r.right - 180, r.bottom + 2, b, ev.detail === 0)
  })

  window.addEventListener('contextmenu', ev => {
    if (ev.defaultPrevented) return fechar(false)
    const alvo = ev.target instanceof Element ? ev.target : document.body
    if (menu?.contains(alvo)) return ev.preventDefault()
    const campo = tipoCampo(alvo)
    if (campo === 'livre' || (campo === 'escrever' && !podeColar)) return fechar(false)
    ev.preventDefault()

    const teclado = ev.button !== 2
    const itens = []
    const linha = alvo.closest('#amigosLista [data-amigo]')
    const amigo = linha?.dataset.amigo ? (E.amigos || []).find(a => a.puuid === linha.dataset.amigo) : null
    const membro = alvo.closest('#lobbyMembros li:not(.grupo-equipe)')
    let caixa = null
    if (campo) {
      const trecho = trechoDoCampo(alvo)
      if (trecho && campo === 'escrever') itens.push(['Recortar', () => recortar(alvo, trecho)])
      if (trecho) itens.push(['Copiar', () => copiar(trecho)])
      if (campo === 'escrever') itens.push(['Colar', () => colar(alvo)])
      if (alvo.value) itens.push(['Selecionar tudo', () => { alvo.focus(); alvo.select() }])
      caixa = alvo.getBoundingClientRect()
    } else if (amigo) {
      itens.push(...itensAmigo(amigo))
      caixa = linha.getBoundingClientRect()
    } else if (membro) {
      itens.push(...itensMembro(membro))
      caixa = membro.getBoundingClientRect()
    } else {
      const sel = textoSelecionado(ev, teclado)
      if (sel) { itens.push(['Copiar', () => copiar(sel.texto)]); caixa = sel.caixa }
    }
    if (!itens.length) return fechar(false)
    if (teclado && caixa) abrir(itens, caixa.left, caixa.bottom + 2, alvo, true)
    else abrir(itens, ev.clientX, ev.clientY, alvo, teclado)
  })

  window.addEventListener('keydown', e => {
    if (!menu) return
    const bts = [...menu.querySelectorAll('button:enabled')]
    const i = bts.indexOf(document.activeElement)
    if (e.key === 'Escape') fechar(true)
    else if (e.key === 'Tab') { fechar(true); return }
    else if (e.key === 'ArrowDown') bts[(i + 1) % bts.length]?.focus()
    else if (e.key === 'ArrowUp') bts[i > 0 ? i - 1 : bts.length - 1]?.focus()
    else return
    e.preventDefault() // Esc fecha só o menu, não a janelinha que está atrás
    e.stopPropagation()
  }, true)
  window.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target)) fechar(false) }, true)
  window.addEventListener('scroll', () => fechar(false), true)
  window.addEventListener('resize', () => fechar(false))
  window.addEventListener('blur', () => fechar(false))
  document.addEventListener('close', () => fechar(false), true) // a janelinha fechou
})()
