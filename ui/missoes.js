// Nexo — a barrinha de baixo (mensagens, missões e voz) e a janela de Objetivos, como no client.
'use strict'
;(() => {
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const botao = (k, nome, d) => `<button type="button" data-barra="${k}" title="${nome}" aria-label="${nome}">${svg(d)}<b hidden></b></button>`
  const barra = document.createElement('div')
  barra.id = 'clBarra'
  barra.innerHTML = botao('chat', 'Mensagens', '<path d="M4 5h16v11h-9l-4 4v-4H4z"/>')
    + botao('missoes', 'Missões', '<path d="M7 4h12v3h-3v10a3 3 0 0 1-3 3H5v-3h3V7a3 3 0 0 0-3-3z"/><path d="M11 9h2M11 13h2"/>')
    + botao('voz', 'Voz', '<path d="M12 4a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v3M9 20h6"/>')
  const rodape = $('clRodape'), voz = $('painelVoice')
  const bt = k => barra.querySelector(`[data-barra="${k}"]`)
  // a voz mora em cima da barrinha: o microfone abre e fecha. Na seleção ela já vem aberta, como antes.
  rodape.prepend(voz)
  rodape.append(barra)
  const opcoes = rodape.querySelector(':scope > button'), engrenagem = rodape.querySelector('.menu-config-caixa')
  if (opcoes) barra.append(opcoes)
  if (engrenagem) barra.append(engrenagem)
  let vozAberta = null // null = ninguém mexeu: vale o padrão da tela
  let faltam = 0

  const numero = (b, n) => { const s = b.querySelector('b'); s.hidden = !n; s.textContent = n > 99 ? '99+' : n }
  function pintar() {
    const aberta = vozAberta ?? E.fase === 'SelecaoCampeoes'
    if (voz.hidden === aberta) voz.hidden = !aberta
    const v = E.voice || {}, equipe = typeof vozEquipe === 'function' ? vozEquipe(E.voice) : null
    const dentro = !!(v.naSala || equipe?.naSala), mudo = v.naSala ? !!v.mudo : !!equipe?.mudo
    bt('voz').classList.toggle('on', aberta)
    bt('voz').classList.toggle('ligada', dentro && !mudo)
    bt('voz').classList.toggle('muda', dentro && mudo)
    bt('voz').title = !dentro ? 'Voz' : mudo ? 'Voz: microfone mutado' : 'Voz: conectada'
    bt('voz').setAttribute('aria-expanded', String(aberta))
    const novas = (E.conversas?.naoLidas || []).reduce((s, x) => s + (x.n || 0), 0)
    numero(bt('chat'), novas)
    bt('chat').title = novas ? `${novas} ${novas === 1 ? 'mensagem nova' : 'mensagens novas'}` : 'Mensagens'
    numero(bt('missoes'), faltam)
    bt('missoes').title = faltam ? `Missões: ${faltam} em andamento` : 'Missões'
  }
  // mensagens e voz chegam por eventos próprios, que não redesenham a tela inteira
  new MutationObserver(pintar).observe($('btNaoLidas'), { attributes: true, childList: true })
  const antes = window.clienteAtualizar
  let eraLivre = false
  window.clienteAtualizar = () => {
    antes?.()
    const livre = E.servidorOk && E.conexao === 'conectado' && ['Nenhuma', 'Lobby'].includes(E.fase)
    // o número é conferido ao conectar e ao voltar de uma partida; nada fica consultando sozinho
    if (livre && !eraLivre) setTimeout(() => contar(), 4000)
    if (!livre && dlg.open) dlg.close()
    eraLivre = livre
    pintar()
  }
  async function contar() { try { faltam = (await api.get('/api/missoes')).faltam; pintar() } catch {} }

  barra.addEventListener('click', e => {
    const k = e.target.closest('[data-barra]')?.dataset.barra
    if (k === 'voz') { vozAberta = voz.hidden; pintar() }
    if (k === 'missoes') abrir()
    if (k === 'chat') {
      if (!$('btNaoLidas').hidden) return $('btNaoLidas').click()
      const sala = $('painelChat')
      if (!sala.hidden) return sala.querySelector('[data-recolher-painel]')?.click()
      aviso('Nenhuma mensagem nova. Para conversar, clique no balão ao lado do nome de um amigo.')
    }
  })

  // ---------- Objetivos ----------
  const dlg = document.createElement('dialog')
  dlg.id = 'dlgMissoes'
  dlg.className = 'dlg'
  dlg.setAttribute('aria-label', 'Objetivos')
  document.body.append(dlg)
  let dados = null, aba = 'lol', cat = '', concluidas = lerPref('missoesConcluidas', '') === '1', pedido = 0

  const falta = ms => {
    const m = Math.floor((ms - Date.now()) / 60000)
    return m <= 0 || m > 60 * 1440 ? '' : m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor(m / 60) % 24}h` : `${Math.floor(m / 60)}h ${m % 60}m`
  }
  const roda = o => {
    const pct = Math.min(100, Math.round(100 * o.agora / o.total))
    return `<span class="ms-roda"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/>${pct ? `<circle class="cheio" cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 20 20)"/>` : ''}</svg><b>${o.agora}/${o.total}</b></span>`
  }
  const missao = m => {
    const objetivos = (m.objetivos.length ? m.objetivos : [{ texto: m.detalhe || m.titulo, agora: m.feita ? 1 : 0, total: 1 }])
      .map(o => `<div class="ms-obj">${roda(o)}<p>${m.titulo ? `<small>${esc(m.titulo)}</small>` : ''}${esc(o.texto || m.titulo)}</p></div>`)
    const url = m.arte && api.img(m.arte)
    return `<li class="${m.feita ? 'feita' : ''}" title="${esc(m.detalhe)}">${url ? `<img class="ms-arte" alt="" loading="lazy" src="${esc(url)}">` : ''}<div class="ms-objs">${objetivos.join(m.ou ? '<div class="ms-ou">ou</div>' : '')}
      ${m.escolher ? '<p class="ms-obj suave">Escolha a recompensa na janela do LoL.</p>' : ''}</div>
      <div class="ms-premios">${m.premios.map(p => `<span>${p.imagem ? `<img alt="" loading="lazy" src="${esc(api.img(p.imagem) || '')}">` : ''}<small>${esc(p.nome)}</small></span>`).join('') || '<small class="suave">Sem prêmio</small>'}</div></li>`
  }
  function desenhar() {
    const a = dados.abas.find(x => x.chave === aba) || dados.abas[0]
    const fechar = '<button type="button" class="ms-x" data-fechar title="Fechar" aria-label="Fechar">✕</button>'
    if (!a) { dlg.innerHTML = `${fechar}<p class="suave ms-vazio">Nenhuma missão no ar agora.</p>`; return }
    aba = a.chave
    const c = a.categorias.find(x => x.id === cat) || a.categorias[0]
    cat = c.id
    const tempo = g => g.renova && g.faltam ? falta(Math.min(...g.missoes.filter(m => !m.feita && m.fim).map(m => m.fim))) : ''
    const lado = a.categorias.map(x => `<button type="button" class="ms-cat ${x === c ? 'on' : ''}" data-ms-cat="${esc(x.id)}">${x.icone ? `<img alt="" src="${esc(api.img(x.icone) || '')}">` : ''}<span>${esc(x.nome)}</span></button>`
      + (x === c ? x.grupos.map((g, i) => `<button type="button" class="ms-grupo" data-ms-ir="${i}"><span>${esc(g.nome)}</span><small>${g.faltam ? (tempo(g) ? '◷ ' + tempo(g) : g.faltam) : '✓'}</small></button>`).join('') : '')).join('')
    const n = c.nivel, arte = c.arte && api.img(c.arte)
    dlg.innerHTML = `${fechar}<aside><h2>Objetivos</h2>
        ${dados.abas.length > 1 ? `<nav>${dados.abas.map(x => `<button type="button" data-ms-aba="${x.chave}" class="${x === a ? 'on' : ''}">${esc(x.nome)}</button>`).join('')}</nav>` : ''}
        <div class="ms-lado">${lado}</div>
        <label><input type="checkbox" data-ms-feitas ${concluidas ? 'checked' : ''}> Exibir concluídas</label></aside>
      <div class="ms-corpo"><header>${arte ? `<img alt="" src="${esc(arte)}">` : ''}<h2>${esc(c.nome)}</h2>
          ${n ? `<div class="ms-nivel"><b>${n.agora}</b><span><progress max="${n.total}" value="${n.xp}" aria-label="Experiência do passe"></progress><small>${n.xp} / ${n.total} EXP</small></span><b>${n.agora + 1}</b></div>` : ''}</header>
        <div class="ms-lista">${c.grupos.map((g, i) => {
          const ver = g.missoes.filter(m => concluidas || !m.feita)
          return `<section data-ms-secao="${i}"><h3>${esc(g.nome)}<span>${g.faltam || '✓'}</span></h3>${ver.length ? `<ul>${ver.map(missao).join('')}</ul>` : ''}</section>`
        }).join('')}</div></div>`
  }
  async function abrir() {
    if (dlg.open) return
    const meu = ++pedido
    dados = null
    dlg.innerHTML = '<button type="button" class="ms-x" data-fechar title="Fechar" aria-label="Fechar">✕</button><p class="suave ms-vazio" role="status">Carregando as missões…</p>'
    dlg.showModal()
    try {
      const r = await api.get('/api/missoes')
      if (meu !== pedido || !dlg.open) return
      dados = r; faltam = r.faltam
      desenhar(); pintar()
    } catch (e) { if (meu === pedido && dlg.open) dlg.querySelector('.ms-vazio').textContent = e.message || 'Não consegui carregar as missões agora.' }
  }
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-fechar]')) return dlg.close()
    const t = e.target.closest('button')
    if (!t) return
    if (t.dataset.msAba) { aba = t.dataset.msAba; cat = ''; return desenhar() }
    if (t.dataset.msCat) { cat = t.dataset.msCat; return desenhar() }
    if (t.dataset.msIr) dlg.querySelector(`[data-ms-secao="${t.dataset.msIr}"]`)?.scrollIntoView({ block: 'start' })
  })
  dlg.addEventListener('change', e => {
    if (!e.target.matches('[data-ms-feitas]')) return
    concluidas = e.target.checked
    salvarPref('missoesConcluidas', concluidas ? '1' : '')
    desenhar()
  })
  dlg.addEventListener('close', () => { pedido++; dados = null; dlg.innerHTML = '' }) // fechada, não fica na memória
  pintar()
})()
