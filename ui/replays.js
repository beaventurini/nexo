// Nexo — abas "Replays" (partidas e destaques) e "Clash". Busca só quando a aba abre.
'use strict'
;(() => {
  const abas = document.querySelector('[data-aba-fila="jogar"]').parentElement
  const criar = (chave, id, nome) => {
    const bt = document.createElement('button')
    bt.className = 'aba'; bt.setAttribute('role', 'tab'); bt.dataset.abaFila = chave; bt.textContent = nome
    abas.append(bt)
    const div = document.createElement('div')
    div.id = id; div.hidden = true
    div.setAttribute('aria-live', 'polite')
    $('abaHistorico').after(div)
    return div
  }
  const telaReplays = criar('replays', 'abaReplays', 'Replays'), telaClash = criar('clash', 'abaClash', 'Clash')
  const TENTAR = '<p class="suave">Não consegui carregar agora. <button class="bt pequeno" data-tentar>Tentar de novo</button></p>'
  // o que o LoL responde sobre cada replay -> texto do botão e o que ele faz
  const ESTADOS = {
    download: ['Baixar', 'baixar'], retryDownload: ['Baixar de novo', 'baixar'], watch: ['Assistir', 'assistir'],
    downloading: ['Baixando…'], checking: ['Conferindo…'], incompatible: ['De um patch antigo'],
    lost: ['Não existe mais'], missingOrExpired: ['Expirou'], unsupported: ['Modo sem replay'], error: ['Deu erro', 'baixar'],
  }
  const vez = new Map()
  const nova = tela => { const n = (vez.get(tela) || 0) + 1; vez.set(tela, n); return n }

  // ---------- Replays ----------
  async function abrirReplays() {
    const meu = nova(telaReplays)
    telaReplays.innerHTML = '<p class="suave">Carregando…</p>'
    let jogos, clipes = []
    try { jogos = await api.get('/api/historico') } catch { if (meu === vez.get(telaReplays)) telaReplays.innerHTML = TENTAR; return }
    try { clipes = await api.get('/api/destaques') } catch { clipes = null }
    if (meu !== vez.get(telaReplays)) return
    telaReplays.innerHTML = `<h3>Partidas recentes</h3><p class="suave mini">O LoL só assiste replays do patch atual.</p>
      <ul class="col-lista">${(jogos || []).slice(0, 10).map(m => `<li>${avatarCampeao(m.campeaoId, 'peq')}<span><b>${esc(m.colocacao ? m.colocacao + 'º' : m.vitoria ? 'Vitória' : 'Derrota')} · ${esc(nomeModo(m))}</b><small class="suave">${m.abates}/${m.mortes}/${m.assistencias} · ${esc(quando(m.data))}</small></span><button class="bt pequeno" data-replay="${esc(m.gameId)}">Ver replay</button></li>`).join('') || '<li class="suave">Nenhuma partida recente.</li>'}</ul>
      <h3>Destaques</h3><ul class="col-lista">${!clipes ? '<li class="suave">Não consegui carregar os destaques.</li>' : clipes.map(c => `<li><span><b>${esc(c.nome)}</b><small class="suave">${(c.tamanho / 1048576).toFixed(1)} MB</small></span><button class="bt pequeno" data-clipe="${esc(c.id)}">Mostrar na pasta</button></li>`).join('') || '<li class="suave">Nenhum clipe salvo. Eles aparecem aqui quando você grava um na partida ou no replay.</li>'}</ul>`
  }

  function pintar(botao, r) {
    const [texto, fazer] = ESTADOS[r.estado] || ['Indisponível']
    botao.textContent = r.estado === 'downloading' && r.progresso ? `Baixando ${r.progresso}%` : texto
    botao.dataset.fazer = fazer || ''
    botao.disabled = !fazer
  }
  // enquanto baixa, pergunta de novo a cada 2 s (até o botão sumir da tela ou 5 minutos)
  async function acompanhar(botao, r, voltas = 150) {
    pintar(botao, r)
    if (!['downloading', 'checking'].includes(r.estado) || !voltas) return
    await new Promise(ok => setTimeout(ok, 2000))
    if (!botao.isConnected) return
    try { await acompanhar(botao, await api.post('/api/replays/situacao', { gameId: botao.dataset.replay }), voltas - 1) } catch { botao.disabled = false }
  }
  async function clicarReplay(botao) {
    const fazer = botao.dataset.fazer || 'situacao'
    botao.disabled = true
    try {
      const r = await api.post('/api/replays/' + fazer, { gameId: botao.dataset.replay })
      if (fazer === 'assistir') aviso('Abrindo o replay…', 'ok')
      await acompanhar(botao, r)
    } catch (e) { aviso(e.message, 'erro'); botao.disabled = false }
  }

  // ---------- Clash ----------
  const dia = ms => new Date(ms).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  async function abrirClash() {
    const meu = nova(telaClash)
    telaClash.innerHTML = '<p class="suave">Carregando…</p>'
    // na versão completa, a tela inteira do client (clash.js); nas outras páginas, a lista curta daqui
    if (document.documentElement.dataset.versao === '2') {
      try { await carregarParte('clash') } catch { if (meu === vez.get(telaClash)) telaClash.innerHTML = TENTAR; return }
      if (meu === vez.get(telaClash)) window.telaClash(telaClash)
      return
    }
    let c
    try { c = await api.get('/api/clash') } catch { if (meu === vez.get(telaClash)) telaClash.innerHTML = TENTAR; return }
    if (meu !== vez.get(telaClash)) return
    telaClash.innerHTML = `<h3>Clash</h3>
      ${c.eu ? `<p class="suave">Ingressos: <b>${esc(c.eu.ingressos)}</b>${c.eu.banido ? ' · Sua conta está bloqueada no Clash.' : ''}</p>` : ''}
      <ul class="col-lista">${c.torneios.map(t => `<li><span><b>${esc(dia(t.inicio))}</b><small class="suave">${t.inscrito ? '✓ Você está num time' : 'Sem time'}</small></span></li>`).join('') || '<li class="suave">Nenhum torneio marcado agora. Quando a Riot abrir um, ele aparece aqui.</li>'}</ul>
      <p class="suave mini">Montar time e confirmar presença ainda é na janela do LoL.</p>
      <button class="bt" data-abrir-lol>Abrir o LoL</button>`
  }

  telaReplays.addEventListener('click', e => {
    const t = e.target.closest('button')
    if (!t) return
    if (t.dataset.replay) clicarReplay(t)
    else if (t.dataset.clipe) api.post('/api/destaques/mostrar', { id: t.dataset.clipe }).catch(x => aviso(x.message, 'erro'))
    else if (t.hasAttribute('data-tentar')) abrirReplays()
  })
  telaClash.addEventListener('click', e => {
    if (e.target.closest('[data-tentar]')) abrirClash()
    else if (e.target.closest('[data-abrir-lol]')) $('btAbrirUx').click()
  })
  for (const [tela, abrir] of [[telaReplays, abrirReplays], [telaClash, abrirClash]]) {
    new MutationObserver(() => {
      if (tela.hidden) { if (tela.innerHTML) { nova(tela); if (tela === telaClash) window.soltarClash?.(); tela.innerHTML = '' } } else if (!tela.innerHTML) abrir()
    }).observe(tela, { attributes: true, attributeFilter: ['hidden'] })
  }
  renderFilas()
})()
