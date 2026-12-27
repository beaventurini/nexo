// Nexo — o que a barra de amigos e a sala do client têm: busca, ordem e grupos, cartão do amigo ao passar o mouse,
// jogados recentemente, e a ordem das cinco posições do Classic.
'use strict'
;(() => {
  const ELO = { IRON: 'Ferro', BRONZE: 'Bronze', SILVER: 'Prata', GOLD: 'Ouro', PLATINUM: 'Platina', EMERALD: 'Esmeralda', DIAMOND: 'Diamante', MASTER: 'Mestre', GRANDMASTER: 'Grão-mestre', CHALLENGER: 'Desafiante' }
  const lista = $('amigosLista'), titulo = $('painelAmigos').querySelector('h3')

  // ---------- busca e menu de ordem ----------
  const barra = document.createElement('div')
  barra.className = 'so-barra'
  barra.innerHTML = `<input class="busca" type="search" placeholder="Buscar amigo" aria-label="Buscar amigo" autocomplete="off" hidden><details class="so-menu"><summary title="Ordenar e agrupar" aria-label="Ordenar e agrupar amigos">≡</summary><div>
    <label class="chave"><input type="radio" name="soOrdem" value="nome"> Ordem alfabética</label><label class="chave"><input type="radio" name="soOrdem" value="status"> Ordem de status</label><hr>
    ${[['offline', 'Agrupar amigos offline'], ['mobile', 'Agrupar amigos no celular'], ['jogos', 'Agrupar amigos em outros jogos']].map(([k, n]) => `<label class="chave"><input type="checkbox" value="${k}"> ${n}</label>`).join('')}</div></details>`
  const lupa = document.createElement('button')
  lupa.type = 'button'; lupa.className = 'so-lupa'; lupa.title = 'Buscar amigo'; lupa.setAttribute('aria-label', 'Buscar amigo'); lupa.textContent = '⌕'
  ;(titulo.closest('.painel-cab') || titulo).after(barra); barra.prepend(lupa) // na linha do título, ao lado dos botões de amigos
  const busca = barra.querySelector('.busca'), menu = barra.querySelector('details')
  const filtrar = () => {
    const b = normal(busca.value)
    for (const li of lista.children) if (li.dataset.amigo !== undefined) li.hidden = !!b && !normal(li.querySelector('.nm')?.title).includes(b)
      else li.hidden = !!b
  }
  lupa.addEventListener('click', () => { busca.hidden = !busca.hidden; if (busca.hidden) { busca.value = ''; filtrar() } else busca.focus() })
  busca.addEventListener('input', filtrar)
  new MutationObserver(() => { if (busca.value) filtrar() }).observe(lista, { childList: true })
  menu.addEventListener('toggle', () => {
    if (!menu.open) return
    const grupos = lerPref('amigosAgrupar', '').split(','), ordem = lerPref('amigosOrdem', '') || 'status'
    for (const i of menu.querySelectorAll('input')) i.checked = i.type === 'radio' ? i.value === ordem : grupos.includes(i.value)
  })
  menu.addEventListener('change', () => {
    salvarPref('amigosOrdem', menu.querySelector('[name="soOrdem"]:checked')?.value || 'status')
    const grupos = [...menu.querySelectorAll('[type="checkbox"]:checked')].map(i => i.value)
    salvarPref('amigosAgrupar', grupos.join(','))
    // agrupar os offline só faz sentido mostrando eles
    if (grupos.includes('offline') && !$('optAmigosOffline').checked) $('optAmigosOffline').click()
    renderAmigos()
  })
  document.addEventListener('click', e => { if (menu.open && !menu.contains(e.target)) menu.open = false })

  // ---------- cartão do amigo ----------
  const cartao = document.createElement('div')
  cartao.className = 'so-cartao so-lol'; cartao.hidden = true; cartao.setAttribute('role', 'tooltip')
  document.body.append(cartao)
  let espera = 0
  const esconder = () => { clearTimeout(espera); cartao.hidden = true }
  // fundo e pontuação vêm do perfil, pedidos uma vez por pessoa e só ao parar o mouse
  const perfis = new Map()
  function perfilDe(puuid, depois) {
    if (perfis.has(puuid)) return perfis.get(puuid)
    if (!window.perfilLivre?.()) return null
    if (perfis.size > 30) perfis.clear()
    perfis.set(puuid, null)
    api.post('/api/perfil/ver', puuid ? { puuid } : {}).then(p => { perfis.set(puuid, p); depois() }, () => perfis.delete(puuid))
    return null
  }
  const linhaElo = (tier, divisao) => ELO[tier] ? `${ELO[tier]}${['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tier) || !divisao || divisao === 'NA' ? '' : ' ' + divisao}` : ''
  // o mesmo cartão do client, para você e para os amigos
  function desenharCartao(alvo, d) {
    const p = d.perfil, fundo = p ? window.arteDoPerfil?.(p) : ''
    const solo = d.elo || linhaElo(p?.ranque?.solo?.tier, p?.ranque?.solo?.divisao)
    const tier = d.tier || p?.ranque?.solo?.tier || ''
    cartao.innerHTML = `<div class="so-capa">${fundo ? `<img src="${esc(fundo)}" alt="">` : ''}${p?.maestriaTotal ? `<span>${esc(p.maestriaTotal)}</span>` : ''}</div>
      <div class="so-corpo"><span class="so-emblema" data-elo="${esc(tier)}">${d.iconeId ? avatar(caminhoIcone(d.iconeId), d.nome) : avatarVazio()}</span>
      <div><b>${nomeComTag(d.nome)}</b>${d.recado ? `<q>${esc(d.recado)}</q>` : ''}<hr>${solo ? `<small>${esc(solo)} (Solo/Duo)</small>` : ''}${d.desafio ? `<small>${esc(d.desafio)}</small>` : ''}${d.nivel ? `<small>Nível ${esc(d.nivel)}</small>` : ''}</div></div>
      <div class="so-pe" data-st="${esc(d.st)}">${esc(d.situacao)}</div>`
    cartao.hidden = false
    const r = alvo.getBoundingClientRect()
    cartao.style.left = Math.max(8, r.left - cartao.offsetWidth - 8) + 'px'
    cartao.style.top = Math.max(8, Math.min(innerHeight - cartao.offsetHeight - 8, r.top)) + 'px'
  }
  let sobre = null
  function mostrar(li) {
    const a = (E.amigos || []).find(x => x.puuid && x.puuid === li.dataset.amigo)
    if (!a || !li.isConnected) return esconder()
    sobre = li
    const f = a.ficha || {}, st = tipoStatus(a.status)
    desenharCartao(li, {
      nome: a.nome, iconeId: a.iconeId, recado: f.recado, nivel: f.nivel, tier: f.elo, elo: linhaElo(f.elo, f.divisao),
      desafio: ELO[f.desafio] ? `Desafios: ${ELO[f.desafio]}${f.pontos ? ` (${Number(f.pontos).toLocaleString('pt-BR')} pts)` : ''}` : '',
      st, situacao: textoAmigo(a, st), perfil: perfilDe(a.puuid, () => { if (!cartao.hidden && sobre === li) mostrar(li) }),
    })
  }
  function mostrarEu(el) {
    const p = E.perfil
    if (!p) return
    sobre = el
    desenharCartao(el, { nome: p.nome, iconeId: p.iconeId, nivel: p.nivel, st: 'online', situacao: 'Online', perfil: perfilDe('', () => { if (!cartao.hidden && sobre === el) mostrarEu(el) }) })
  }
  const meu = $('perfil')
  meu?.addEventListener('mouseenter', () => { clearTimeout(espera); espera = setTimeout(() => mostrarEu(meu), 350) })
  meu?.addEventListener('mouseleave', () => esconder())
  lista.addEventListener('mouseover', e => {
    const li = e.target.closest('[data-amigo]')
    clearTimeout(espera)
    if (!li) return esconder()
    espera = setTimeout(() => mostrar(li), cartao.hidden ? 350 : 60) // passar correndo pela lista não abre nada
  })
  lista.addEventListener('mouseleave', esconder)
  for (const ev of ['click', 'contextmenu', 'dragstart', 'wheel']) document.addEventListener(ev, esconder, { capture: true, passive: true })

  // ---------- jogados recentemente (janela de gerenciar amigos) ----------
  const janela = $('dlgAmigos')
  if (janela) {
    const recentes = document.createElement('div')
    recentes.className = 'so-recentes'
    janela.append(recentes)
    $('btGerenciarAmigos').addEventListener('click', async () => {
      if (!janela.open) return
      recentes.innerHTML = '<h3>Jogou com você há pouco</h3><p class="suave mini">Carregando…</p>'
      let l = null
      try { l = await api.get('/api/amigos/recentes') } catch {}
      if (!janela.open) return
      recentes.innerHTML = '<h3>Jogou com você há pouco</h3>' + (l?.length ? `<ul class="ga-lista">${l.map(p => `<li>${p.campeaoId ? avatarCampeao(p.campeaoId, 'peq') : ''}<span class="ga-nome" title="${esc(p.nome)}">${nomeComTag(p.nome)}</span><button type="button" class="bt pequeno" data-so-pedir="${esc(p.nome)}">Adicionar</button></li>`).join('')}</ul>`
        : `<p class="suave mini">${l ? 'Ninguém novo por enquanto.' : 'Não consegui carregar agora.'}</p>`)
    })
    recentes.addEventListener('click', async e => {
      const b = e.target.closest('[data-so-pedir]')
      if (!b || b.disabled) return
      b.disabled = true
      if (await acao('/api/amigos/adicionar', { nome: b.dataset.soPedir }, 'Pedido enviado.')) b.textContent = 'Enviado'
      else b.disabled = false
    })
    janela.addEventListener('close', () => recentes.replaceChildren())
  }

  // ---------- na sala: a ordem das posições do Classic ----------
  const extra = document.createElement('div')
  extra.id = 'soSala'
  $('lobbyDica').after(extra)
  const NOMES = { TOP: 'Topo', JUNGLE: 'Selva', MIDDLE: 'Meio', BOTTOM: 'Atirador', UTILITY: 'Suporte' }
  const ehClassic = () => E.lobby && !E.lobby.personalizada && E.filas.find(f => Number(f.id) === Number(E.lobby.fila))?.grupo === 'jade' && E.lobby.mostrarRotas !== false
  function pintarSala() {
    const l = E.lobby
    if (!l || E.fase !== 'Lobby') { if (extra.firstChild) extra.replaceChildren(); return }
    const html = ehClassic() ? '<button type="button" class="bt pequeno" data-so-ordem>Ordem das posições</button>' : ''
    if (extra.dataset.html !== html || !extra.firstChild) { extra.innerHTML = html; extra.dataset.html = html }
  }
  new MutationObserver(pintarSala).observe($('lobbyMembros'), { childList: true })
  new MutationObserver(pintarSala).observe($('telaLobby'), { attributes: true, attributeFilter: ['hidden'] })

  let ordem = Object.keys(NOMES), dlg = null, puxando = -1
  const pintarOrdem = () => {
    dlg.querySelector('ol').innerHTML = ordem.map((r, i) => `<li draggable="true" data-i="${i}"><b>${i + 1}</b><span>${NOMES[r]}</span><button type="button" data-sobe="${i}" ${i ? '' : 'disabled'} aria-label="Subir ${NOMES[r]}">▲</button><button type="button" data-desce="${i}" ${i < 4 ? '' : 'disabled'} aria-label="Descer ${NOMES[r]}">▼</button></li>`).join('')
  }
  const mover = (de, para) => { const [r] = ordem.splice(de, 1); ordem.splice(para, 0, r); pintarOrdem() }
  function abrirOrdem() {
    if (!dlg) {
      dlg = document.createElement('dialog')
      dlg.id = 'dlgOrdem'; dlg.className = 'dlg pequeno'; dlg.setAttribute('aria-labelledby', 'ordemTitulo')
      dlg.innerHTML = '<h2 id="ordemTitulo">Ordem das posições</h2><p class="suave">Arraste da preferida para a última.</p><ol class="so-ordem"></ol><div class="dlg-rodape"><button type="button" class="bt" data-qualquer>Qualquer posição</button><button type="button" class="bt primario" data-salvar>Salvar</button></div>'
      document.body.append(dlg)
      dlg.addEventListener('click', async e => {
        if (e.target === dlg) return dlg.close()
        const t = e.target.closest('button'), d = t?.dataset
        if (!t) return
        if (d.sobe) return mover(Number(d.sobe), Number(d.sobe) - 1)
        if (d.desce) return mover(Number(d.desce), Number(d.desce) + 1)
        if (await acao('/api/lobby/posicoes', { ordem: 'qualquer' in d ? ['FILL'] : ordem }, 'Posições salvas.')) dlg.close()
      })
      dlg.addEventListener('dragstart', e => { puxando = Number(e.target.closest('li')?.dataset.i ?? -1); e.dataTransfer.setData('text/plain', 'posicao') })
      dlg.addEventListener('dragover', e => { if (puxando >= 0 && e.target.closest('li')) e.preventDefault() })
      dlg.addEventListener('drop', e => { const li = e.target.closest('li'); if (li && puxando >= 0) { e.preventDefault(); mover(puxando, Number(li.dataset.i)) } puxando = -1 })
    }
    pintarOrdem(); dlg.showModal()
  }
  extra.addEventListener('click', e => { if (e.target.closest('[data-so-ordem]')) abrirOrdem() })
  pintarSala()
})()
