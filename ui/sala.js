// Nexo — sala: mudar o modo. Criar e entrar em personalizada ficam em personalizada.js.
// ---------- Mudar o modo sem sair da sala (só o líder) ----------
;(() => {
  const bt = $('btMudarModo'), dlg = $('dlgModo'), lista = $('modoLista')
  let mudando = false
  const pode = () => !!E.lobby && E.lobby.souLider === true && E.fase === 'Lobby'
  window.renderMudarModo = function renderMudarModo() {
    bt.hidden = !pode()
    if (dlg.open && !pode()) dlg.close() // entrou na fila ou perdeu a liderança com a janela aberta
  }
  function desenhar() {
    const l = E.lobby, pessoas = (l.membros || []).filter(m => !m.bot).length
    const grupos = [['Normais', 'normal'], ['Ranqueadas', 'ranqueada'], ['Contra a IA', 'coop']]
    lista.innerHTML = grupos.map(([tit, g]) => {
      const fs = E.filas.filter(f => f.disponivel !== false && (grupoFila(f) === 'momento' ? 'normal' : grupoFila(f)) === g)
      if (!fs.length) return ''
      return `<h3>${tit}</h3><div class="grade-filas">${fs.map(f => {
        const atual = !l.personalizada && Number(l.fila) === Number(f.id)
        const cheia = f.tamanhoGrupo > 0 && pessoas > f.tamanhoGrupo
        const nota = atual ? 'Modo atual' : cheia ? `Aceita até ${f.tamanhoGrupo} na sala (vocês são ${pessoas})` : (/^\s*\d*\s*$/.test(f.descricao || '') ? '' : f.descricao)
        return `<button class="bt fila-bt" data-mudar-modo="${esc(f.id)}" ${atual || cheia ? 'disabled' : ''}>${esc(f.nome)}<small>${esc(nota)}</small></button>`
      }).join('')}</div>`
    }).join('') || '<p class="suave">Carregando os modos de jogo…</p>'
  }
  bt.addEventListener('click', () => { if (pode()) { desenhar(); dlg.showModal() } })
  lista.addEventListener('click', async e => {
    const b = e.target.closest('[data-mudar-modo]')
    if (!b || b.disabled || mudando) return
    const id = Number(b.dataset.mudarModo)
    mudando = b.disabled = true
    try {
      if (await acao('/api/lobby/modo', { filaId: id }, 'Modo trocado: ' + nomeFila(id) + '.')) { E.ultimaFilaId = id; lembrarFila(id); dlg.close() }
    } finally { mudando = b.disabled = false }
  })
})()

// ---------- Sala aberta/fechada e ações do líder ----------
;(() => {
  const caixa = $('lobbyAcesso')
  let mudando = false
  // o botão de copiar do client: pega o link da sala para mandar a quem quiser (o LoL cria na hora)
  const copiar = document.createElement('button')
  copiar.id = 'btCopiarSala'; copiar.className = 'bt pequeno'; copiar.type = 'button'
  copiar.textContent = 'Copiar link'; copiar.title = 'Copia o link desta sala para você mandar a quem quiser'
  caixa.after(copiar)
  copiar.addEventListener('click', async () => {
    copiar.disabled = true
    const r = await acao('/api/lobby/link', {})
    copiar.disabled = false
    if (!r?.url) return
    try { await navigator.clipboard.writeText(r.url); aviso('Link da sala copiado.', 'ok') } catch { aviso('Não consegui copiar o link da sala.', 'erro') }
  })
  // l.acesso: 'aberta' | 'fechada' | '' (esta sala não tem a opção)
  window.renderAcessoSala = function renderAcessoSala() {
    const l = E.lobby, aberta = l?.acesso === 'aberta'
    caixa.hidden = !l?.acesso
    copiar.hidden = !l || E.fase !== 'Lobby'
    if (caixa.hidden) return
    // criado uma vez só: redesenhar a sala não corta a animação nem tira o foco do interruptor
    if (!caixa.firstChild) caixa.innerHTML = `<label class="interruptor"><input type="checkbox" role="switch"><span class="trilho" aria-hidden="true"></span><b></b></label>`
    const chave = caixa.querySelector('input')
    if (!mudando) chave.checked = aberta
    chave.disabled = mudando || !l.souLider || E.fase !== 'Lobby'
    caixa.title = (aberta ? 'Amigos entram sem convite.' : 'Só entra quem for convidado.') + (l.souLider ? '' : ' Só o líder pode mudar.')
    caixa.querySelector('b').textContent = 'Aberta para amigos'
  }
  caixa.addEventListener('change', async e => {
    if (mudando) return
    mudando = true
    e.target.disabled = true
    const acesso = e.target.checked ? 'aberta' : 'fechada'
    try { await acao('/api/lobby/acesso', { acesso }, acesso === 'aberta' ? 'Sala aberta: seus amigos podem entrar.' : 'Sala fechada: só entra com convite.') }
    finally { mudando = false; renderAcessoSala() } // se o LoL recusou, o interruptor volta para o lugar
  })

  const dlg = document.createElement('dialog')
  dlg.id = 'dlgLider'
  dlg.className = 'dlg pequeno'
  dlg.setAttribute('aria-labelledby', 'liderTitulo')
  dlg.innerHTML = `<h2 id="liderTitulo"></h2><p id="liderTexto"></p>
    <div class="dlg-rodape"><button class="bt" data-fechar>Cancelar</button><button id="btLiderSim" class="bt primario"></button></div>`
  document.body.appendChild(dlg)
  let pedido = null
  $('lobbyMembros').addEventListener('click', e => {
    const b = e.target.closest('button[data-lider]')
    if (!b) return
    const m = (E.lobby?.membros || []).find(x => x.id === b.dataset.id)
    if (!m) return
    const nome = String(m.nome || 'essa pessoa').split('#')[0]
    if (m.bot) { acao('/api/lobby/expulsar', { id: m.id }, 'Bot tirado da sala.'); return }
    const expulsar = b.dataset.lider === 'expulsar'
    pedido = { id: m.id, caminho: expulsar ? '/api/lobby/expulsar' : '/api/lobby/promover', ok: expulsar ? `${nome} saiu da sala.` : `${nome} agora é o líder.` }
    $('liderTitulo').textContent = expulsar ? `Expulsar ${nome}?` : `Passar a liderança para ${nome}?`
    $('liderTexto').textContent = expulsar ? 'A pessoa sai da sala agora. Para voltar, ela precisa de um convite ou da sala aberta.'
      : 'Você deixa de ser o líder: só a outra pessoa vai poder procurar partida, e só ela pode devolver a liderança.'
    $('btLiderSim').textContent = expulsar ? 'Expulsar' : 'Passar liderança'
    $('btLiderSim').className = 'bt ' + (expulsar ? 'perigo' : 'primario')
    dlg.showModal()
  })
  $('btLiderSim').addEventListener('click', async () => {
    const b = $('btLiderSim')
    if (b.disabled || !pedido) return
    b.disabled = true
    try { await acao(pedido.caminho, { id: pedido.id }, pedido.ok) } finally { b.disabled = false; pedido = null; dlg.close() }
  })
})()
