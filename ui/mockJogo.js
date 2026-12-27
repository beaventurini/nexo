// Só no modo teste (?mock=1): imita o que aparece por cima do jogo, para ver sem o LoL.
// Cartinhas do ARAM: Desordem e da Arena (no app quem desenha é o nexo.exe) e o Ctrl+Z da tela de carregamento.
'use strict'
;(() => {
  if (new URLSearchParams(location.search).get('mock') !== '1') return
  const barra = document.querySelector('.barra-mock')
  if (!barra) return

  // mesmas cores e medidas do Cartas.cs (tudo em relação à altura do jogo)
  const CORES = { S: '#eb9c00', A: '#2fc9c0', B: '#7fb3d5', C: '#907659', D: '#676678', E: '#4e4e62' }
  const ENTRE = 0.3404, LARGURA = 0.270, PLACA_TOPO = 0.618, PLACA_L = 0.11, PLACA_A = 0.0625
  const JOGOS = {
    aram: { campeao: 'Jinx', rotulo: 'Tier', cartas: [['Carta de teste 1', 'S'], ['Carta de teste 2', 'B'], ['Carta de teste 3', 'D']] },
    arena: { campeao: 'Yasuo', rotulo: 'Tier (Nexo)', cartas: [['Carta de teste 1', 'A'], ['Item prismático de teste', 'S', '54% vit.'], ['Carta de teste 3', 'C']] },
  }

  const criar = (pai, estilo, texto) => {
    const e = document.createElement('div')
    Object.assign(e.style, estilo)
    if (texto) e.textContent = texto
    pai.append(e)
    return e
  }
  let tela = null
  const fechar = () => { tela?.remove(); tela = null }
  function abrirTela(titulo) {
    fechar()
    tela = criar(document.body, { position: 'fixed', inset: '0', zIndex: '1000', background: '#05070b', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' })
    criar(tela, { fontSize: '13px', opacity: '.8' }, titulo)
    const L = Math.min(innerWidth - 32, (innerHeight - 140) * 16 / 9), H = L * 9 / 16
    const jogo = criar(tela, { position: 'relative', width: L + 'px', height: H + 'px', background: 'radial-gradient(circle at 50% 40%, #243049, #0b0f18)', overflow: 'hidden' })
    const sair = document.createElement('button')
    sair.className = 'bt pequeno'
    sair.textContent = 'Voltar ao modo teste'
    sair.addEventListener('click', fechar)
    tela.append(sair)
    return { jogo, L, H, sair }
  }

  function cartinhas(modo) {
    const { campeao, rotulo, cartas } = JOGOS[modo]
    const { jogo, L, H } = abrirTela(`Simulação: cartinhas ${modo === 'arena' ? 'da Arena' : 'do ARAM: Desordem'} por cima do jogo (nomes de teste)`)
    cartas.forEach(([nome, letra, vit], k) => {
      const meio = L / 2 + (k - 1) * ENTRE * H
      criar(jogo, { position: 'absolute', left: meio - LARGURA * H / 2 + 'px', top: .22 * H + 'px', width: LARGURA * H + 'px', height: .52 * H + 'px', boxSizing: 'border-box', background: '#0d1119', border: '2px solid #6b5a34', borderRadius: '8px' })
      criar(jogo, { position: 'absolute', left: meio - LARGURA * H / 2 + 'px', top: .385 * H + 'px', width: LARGURA * H + 'px', textAlign: 'center', fontSize: .026 * H + 'px', padding: '0 6px', boxSizing: 'border-box' }, nome)
      const w = PLACA_L * H, u = PLACA_A * H / 60, h = u * (vit ? 82 : 60)
      const placa = criar(jogo, { position: 'absolute', left: meio - w / 2 + 'px', top: PLACA_TOPO * H + 'px', width: w + 'px', height: h + 'px', background: 'rgb(24,26,34)', opacity: '.94', borderRadius: h / 7 + 'px', fontWeight: '700', fontSize: 9.5 * u + 'px', color: '#d6d8e0', lineHeight: 22 * u + 'px', whiteSpace: 'nowrap' })
      criar(placa, { position: 'absolute', left: 9 * u + 'px', top: 6 * u + 'px' }, campeao.toUpperCase())
      criar(placa, { position: 'absolute', left: 9 * u + 'px', top: 32 * u + 'px' }, rotulo)
      criar(placa, { position: 'absolute', right: 8 * u + 'px', top: 31 * u + 'px', width: 20 * u + 'px', height: 24 * u + 'px', lineHeight: 20 * u + 'px', textAlign: 'center', fontSize: 13 * u + 'px', color: '#fff', background: CORES[letra], clipPath: 'polygon(0 0, 100% 0, 100% 75%, 50% 100%, 0 75%)' }, letra)
      if (vit) criar(placa, { position: 'absolute', left: 9 * u + 'px', top: 57 * u + 'px' }, vit)
    })
  }

  // Como no app, a análise fica por cima do carregamento, sem trocar de página: a Nexora de verdade, com jogadores de teste.
  function verJogadores() {
    if (!tela || tela.querySelector('iframe')) return
    const q = document.createElement('iframe')
    q.src = 'janelaBuild.html?mock=1&fase=InProgress'
    q.title = 'Jogadores da partida (teste)'
    Object.assign(q.style, { position: 'absolute', top: '4%', left: '5%', width: '90%', height: '84%', border: '1px solid #6b5a34', borderRadius: '8px', background: '#0d0616', boxShadow: '0 12px 40px #000' })
    tela.append(q)
  }
  function carregamento() {
    const { jogo, H, sair } = abrirTela('Simulação: tela de carregamento. Aperte Ctrl+Z (ou Ctrl+X) para ver os jogadores.')
    for (const linha of [0, 1]) {
      for (let i = 0; i < 5; i++) {
        criar(jogo, { position: 'absolute', left: 4 + i * 19 + '%', top: (linha ? 52 : 6) + '%', width: '16%', height: '42%', boxSizing: 'border-box', background: linha ? '#2a1620' : '#122436', border: '2px solid ' + (linha ? '#8a3a4a' : '#3a6a8a'), display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: '8px', fontSize: .028 * H + 'px' }, 'Jogador ' + (linha * 5 + i + 1))
      }
    }
    // o mesmo aviso que o nexo.exe põe no alto do jogo (Atalho.cs)
    criar(jogo, { position: 'absolute', top: '1%', left: '50%', transform: 'translateX(-50%)', background: 'rgb(24,26,34)', opacity: '.94', padding: '0 ' + .02 * H + 'px', lineHeight: H / 24 + 'px', fontSize: H / 24 * .42 + 'px', fontWeight: '700', whiteSpace: 'nowrap' }, 'Aperte Ctrl+Z para ver os dados dos jogadores')
    const bt = document.createElement('button')
    bt.className = 'bt primario'
    bt.textContent = 'Ctrl+Z'
    bt.addEventListener('click', verJogadores)
    tela.insertBefore(bt, sair)
    tela.dataset.carregando = '1'
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return fechar()
    if (tela?.dataset.carregando && e.ctrlKey && ['z', 'x'].includes(e.key.toLowerCase())) { e.preventDefault(); verJogadores() }
  })
  for (const [nome, acao] of [['Cartinhas: ARAM', () => cartinhas('aram')], ['Cartinhas: Arena', () => cartinhas('arena')], ['Carregamento (Ctrl+Z)', carregamento]]) {
    const b = document.createElement('button')
    b.textContent = nome
    b.addEventListener('click', (e) => { e.stopPropagation(); acao() })
    barra.append(b)
  }
})()
