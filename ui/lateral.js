// Bug 12: barra lateral (voz + amigos) com largura ajustável.
// Arraste a alça na borda esquerda da barra. Duplo clique volta ao tamanho padrão.
// A largura fica salva no navegador (localStorage), só neste computador.
(function () {
  const CHAVE = 'nexo.larguraLateral'
  const PADRAO = 300, MIN = 220, MAX = 480
  const lateral = document.querySelector('.lateral')
  if (!lateral || !lateral.parentNode) return

  const limitar = (w) => Math.round(Math.max(MIN, Math.min(MAX, window.innerWidth * 0.5, w)))
  const aplicar = (w) => document.documentElement.style.setProperty('--lateral-w', limitar(w) + 'px')
  const lerSalva = () => { try { return Number(localStorage.getItem(CHAVE)) || PADRAO } catch { return PADRAO } }
  const salvar = (w) => { try { localStorage.setItem(CHAVE, String(limitar(w))) } catch {} }

  aplicar(lerSalva())

  const alca = document.createElement('div')
  alca.className = 'lateral-alca'
  alca.title = 'Arraste para mudar a largura (duplo clique: tamanho padrão)'
  alca.setAttribute('role', 'separator')
  alca.setAttribute('aria-orientation', 'vertical')
  alca.setAttribute('aria-label', 'Largura da barra lateral')
  alca.tabIndex = 0
  lateral.parentNode.insertBefore(alca, lateral)

  let inicioX = 0, inicioW = 0
  const mover = (e) => aplicar(inicioW + (inicioX - e.clientX))
  const soltar = () => {
    document.body.classList.remove('arrastandoLateral')
    window.removeEventListener('pointermove', mover)
    window.removeEventListener('pointerup', soltar)
    salvar(lateral.getBoundingClientRect().width)
  }
  alca.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    inicioX = e.clientX
    inicioW = lateral.getBoundingClientRect().width
    document.body.classList.add('arrastandoLateral')
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  })
  alca.addEventListener('dblclick', () => { aplicar(PADRAO); salvar(PADRAO) })
  // Teclado: setas mudam 20 px
  alca.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const w = lateral.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 20 : -20)
    aplicar(w); salvar(w)
  })
  // Se a janela diminuir, a barra não passa da metade dela
  window.addEventListener('resize', () => aplicar(lerSalva()))
})()
