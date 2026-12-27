// Nexo — sons curtos gerados na hora (sem arquivo de áudio): mensagem, partida encontrada e sua vez.
// Usa o mesmo AudioContext do bipe (app.js), que só toca depois de um clique ou tecla na janela.
'use strict'
;(() => {
  // cada som: [frequência em Hz, quando começa (s), quanto dura (s)]
  const SONS = {
    mensagem: [[784, 0, 0.11], [1047, 0.09, 0.18]],
    partida: [[523, 0, 0.18], [659, 0.14, 0.18], [784, 0.28, 0.18], [1047, 0.42, 0.45]],
    vez: [[659, 0, 0.12], [988, 0.12, 0.28]],
  }
  const ligado = () => lerPref('sons', '1') !== '0'

  window.tocarSom = nome => {
    if (!ligado() || typeof som === 'undefined' || som?.state !== 'running') return
    for (const [hz, inicio, dura] of SONS[nome] || []) {
      const nota = som.createOscillator(), volume = som.createGain(), t = som.currentTime + inicio
      nota.type = 'triangle'; nota.frequency.value = hz
      volume.gain.setValueAtTime(0.0001, t)
      volume.gain.exponentialRampToValueAtTime(0.16, t + 0.015)
      volume.gain.exponentialRampToValueAtTime(0.001, t + dura)
      nota.connect(volume).connect(som.destination)
      nota.start(t); nota.stop(t + dura + 0.02)
    }
  }

  // partida encontrada: toca quando a tela do Aceitar aparece
  const partida = $('telaPartida')
  new MutationObserver(() => { if (!partida.hidden) tocarSom('partida') }).observe(partida, { attributes: true, attributeFilter: ['hidden'] })

  // sua vez de banir ou escolher: uma vez por vez
  let antes = ''
  setInterval(() => {
    const s = E.selecao
    const agora = E.fase === 'SelecaoCampeoes' && s?.minhaVez && (s.fase === 'ban' || s.fase === 'pick') ? s.fase : ''
    if (agora && agora !== antes) tocarSom('vez')
    antes = agora
  }, 700)

  // opção em Avisos, junto do aviso de teste
  const linha = document.createElement('label')
  linha.className = 'chave'
  linha.innerHTML = '<input type="checkbox" id="optSons"> Sons do app (mensagem, partida encontrada e sua vez)'
  $('btTestarAviso').before(linha)
  $('optSons').checked = ligado()
  $('optSons').addEventListener('change', e => { salvarPref('sons', e.target.checked ? '1' : '0'); if (e.target.checked) tocarSom('mensagem') })
})()
