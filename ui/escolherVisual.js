// Leva para o visual escolhido (1 = clássico, 2 = novo). Roda antes de a tela ser desenhada.
'use strict'
;(() => {
  let quer = '1'
  try { quer = localStorage.getItem('nexo.visual') || '1' } catch {}
  const tem = document.documentElement.dataset.visual
  if (quer !== tem) location.replace((quer === '2' ? 'visual2.html' : 'index.html') + location.search)
  const usar = v => {
    try { localStorage.setItem('nexo.visual', v) } catch {}
    location.replace((v === '2' ? 'visual2.html' : 'index.html') + location.search)
  }
  document.addEventListener('DOMContentLoaded', () => {
    for (const s of document.querySelectorAll('[data-visual-escolha]')) {
      s.value = tem
      s.addEventListener('change', () => usar(s.value))
    }
    // atalho no início: troca de visual com um clique (a lista completa continua na Aparência)
    const outro = tem === '2' ? '1' : '2'
    const bt = document.createElement('button')
    bt.id = 'btTrocarVisual'
    bt.className = 'bt pequeno'
    bt.textContent = `Mudar para o visual ${outro}`
    bt.addEventListener('click', () => usar(outro))
    document.getElementById('atalhosTelas')?.appendChild(bt)
  })
})()
