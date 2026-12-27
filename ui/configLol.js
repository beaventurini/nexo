// Nexo — "Opções do LoL" e "Atalhos do jogo", como nas Configurações do client. Carrega só ao abrir.
// Cada mudança vai na hora para o LoL, uma por vez; se ele recusar, a tela volta ao valor que ele tem.
'use strict'
;(() => {
  const corpo = id => $(id).querySelector('[data-cl-corpo]')
  const DO_JOGO = ['somJogo', 'interface', 'jogo']
  let ouvindo = null, soltarTecla = null

  const campo = (o, travado) => (o.tipo === 'pct'
    ? `<label class="cfl-volume">${esc(o.nome)}<input type="range" min="0" max="100" value="${o.valor}" data-cfl="${esc(o.id)}" ${travado ? 'disabled' : ''}><output>${o.valor}</output></label>`
    : `<label class="chave"><input type="checkbox" data-cfl="${esc(o.id)}" ${o.valor ? 'checked' : ''} ${travado ? 'disabled' : ''}> ${esc(o.nome)}</label>`)
  function pintar(d) {
    corpo('dlgLol').innerHTML = `${d.emPartida ? '<p class="suave">Durante a partida, as opções do jogo mudam pelo menu dele.</p>' : ''}<div class="cfl-grupos">${d.grupos.map(g => {
      const travado = d.emPartida && DO_JOGO.includes(g.id)
      return `<section><h3>${esc(g.nome)}</h3>${g.opcoes.map(o => campo(o, travado)).join('')}
        ${g.id === 'voz' && d.microfones.length ? `<label>Microfone<select class="busca largo" data-cfl-mic>${d.microfones.map(m => `<option value="${esc(m.id)}" ${m.atual ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}</select></label>` : ''}
        ${DO_JOGO.includes(g.id) ? `<button type="button" class="bt pequeno fantasma" data-cfl-padrao="${g.id}" ${travado ? 'disabled' : ''}>Restaurar padrões</button>` : ''}</section>`
    }).join('')}</div>`
  }
  const nomeTecla = t => t.replace(/\]\[/g, ' + ').replace(/[[\]]/g, '').replace(/,/g, ' ou ').replace('Space', 'Espaço').replace(/Button ?(\d)/g, 'Mouse $1').replace(/\b[a-z]\b/g, c => c.toUpperCase()) || 'Sem tecla'
  function pintarAtalhos(d) {
    corpo('dlgAtalhos').innerHTML = `<p class="suave">${d.emPartida ? 'Durante a partida, os atalhos mudam pelo menu do jogo.' : 'Clique num atalho e aperte a tecla nova. Esc cancela.'}</p>
      <div class="cfl-atalhos">${d.lista.map(a => `<p><span>${esc(a.nome)}</span><button type="button" class="bt pequeno" data-cfl-atalho="${esc(a.id)}" ${d.emPartida ? 'disabled' : ''}>${esc(nomeTecla(a.tecla))}</button></p>`).join('')}</div>`
  }
  window.abrirConfigLol = async id => {
    pararDeOuvir()
    corpo(id).innerHTML = '<p class="suave" role="status">Lendo as opções do LoL…</p>'
    try { id === 'dlgLol' ? pintar(await api.get('/api/config-lol')) : pintarAtalhos(await api.get('/api/config-lol/atalhos')) } catch (e) {
      corpo(id).innerHTML = `<p class="suave">${esc(e.message)}</p>`
    }
  }

  $('dlgLol').addEventListener('input', e => { if (e.target.type === 'range') e.target.nextElementSibling.textContent = e.target.value })
  $('dlgLol').addEventListener('change', async e => {
    const t = e.target
    if (!t.dataset.cfl && !('cflMic' in t.dataset)) return
    try {
      if ('cflMic' in t.dataset) await api.post('/api/config-lol/microfone', { id: t.value })
      else await api.post('/api/config-lol', { id: t.dataset.cfl, valor: t.type === 'range' ? Number(t.value) : t.checked })
    } catch (x) { aviso(x.message || 'Não consegui mudar.', 'erro'); if ($('dlgLol').open) window.abrirConfigLol('dlgLol') }
  })
  $('dlgLol').addEventListener('click', async e => {
    const b = e.target.closest('[data-cfl-padrao]')
    if (!b) return
    if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Voltar tudo ao padrão?'; setTimeout(() => { delete b.dataset.certeza; b.textContent = 'Restaurar padrões' }, 3000); return }
    try { pintar(await api.post('/api/config-lol/restaurar', { grupo: b.dataset.cflPadrao })); aviso('Padrões restaurados.', 'ok') } catch (x) { aviso(x.message, 'erro') }
  })

  function pararDeOuvir() { soltarTecla?.(); soltarTecla = null; ouvindo = null }
  // tecla do navegador -> o jeito que o jogo escreve
  function traduzir(e) {
    if (['Control', 'Shift', 'Alt'].includes(e.key)) return null
    const base = /^Key([A-Z])$/.exec(e.code)?.[1].toLowerCase() || /^Digit(\d)$/.exec(e.code)?.[1] || (/^F\d{1,2}$/.test(e.code) ? e.code : '') || { Space: 'Space', Tab: 'Tab' }[e.code]
    const mod = e.ctrlKey ? '[Ctrl]' : e.shiftKey ? '[Shift]' : e.altKey ? '[Alt]' : ''
    return base ? `${mod}[${base}]` : ''
  }
  $('dlgAtalhos').addEventListener('click', e => {
    const b = e.target.closest('[data-cfl-atalho]')
    if (!b || ouvindo === b) return
    pararDeOuvir()
    const antes = b.textContent
    ouvindo = b; b.textContent = 'Aperte a tecla…'
    const ouvir = async ev => {
      const tecla = traduzir(ev)
      if (tecla === null) return // só o Ctrl, Shift ou Alt: espera a outra
      ev.preventDefault(); ev.stopPropagation()
      pararDeOuvir(); b.textContent = antes
      if (ev.key === 'Escape') return
      if (!tecla) return aviso('Essa tecla não dá para usar aqui.', 'erro')
      try { await api.post('/api/config-lol/atalhos', { id: b.dataset.cflAtalho, tecla }); b.textContent = nomeTecla(tecla) } catch (x) { aviso(x.message, 'erro') }
    }
    document.addEventListener('keydown', ouvir, true)
    soltarTecla = () => { document.removeEventListener('keydown', ouvir, true); if (b.isConnected) b.textContent = antes }
  })
  for (const id of ['dlgLol', 'dlgAtalhos']) $(id).addEventListener('close', () => { pararDeOuvir(); corpo(id).replaceChildren() })
})()
