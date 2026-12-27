// Personalizada como no client: "Criar personalizada" e "Entrar em personalizada", dentro da aba de sempre.
// Os botões de treino e sala rápida continuam embaixo. Na versão completa, a tela de modos (modos.js) mostra isto nela.
'use strict'
;(() => {
  const box = $('boxTreino')
  if (!box) return
  const css = document.createElement('link')
  css.rel = 'stylesheet'; css.href = 'personalizada.css'
  document.head.append(css)

  // mesmos ícones, nomes e ordem da tela de modos (modos.js); o Treino usa o do Summoner's Rift, como no client
  const RIFT = 'M9 4h30l5 5v30l-5 5H9l-5-5V9zM14 34l20-20M14 24l10-10M24 34l10-10'
  const MAPAS = { rift: ['Summoner’s Rift', '5v5', RIFT], classico: ['Rift Clássico', '5v5', 'M9 4h30l5 5v30l-5 5H9l-5-5V9zM18 12v24h14l3-6H24V12z'],
    aram: ['ARAM', '5v5', 'M22 4h20v20L26 44H6V24zM14 34l20-20'], treino: ['Treino', 'Solo', RIFT] }
  const ORDEM = Object.keys(MAPAS), lugarDe = (m) => (ORDEM.indexOf(m.id) + 1 || 9)
  const icone = (mapa) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${(MAPAS[mapa] || MAPAS.rift)[2]}"/></svg><small>${esc(MAPAS[mapa]?.[1] || '')}</small>`

  const raiz = document.createElement('div')
  raiz.id = 'pz'
  raiz.innerHTML = `<div class="pz-abas" role="tablist"><button type="button" class="on" data-pz-aba="criar">Criar personalizada</button><button type="button" data-pz-aba="entrar">Entrar em personalizada</button></div>
    <div data-pz-criar></div><div data-pz-entrar hidden></div>`
  box.prepend(raiz)
  const criar = raiz.querySelector('[data-pz-criar]'), entrar = raiz.querySelector('[data-pz-entrar]')

  // ---------- criar ----------
  let opcoes = null, mapa = 'rift', carregando = false
  const radios = (nome, lista, atual) => lista.map(([v, t]) => `<label class="chave"><input type="radio" name="${nome}" value="${v}" ${v === atual ? 'checked' : ''}> ${esc(t)}</label>`).join('')
  async function montarCriar() {
    if (opcoes || carregando) return
    carregando = true
    criar.innerHTML = '<p class="suave">Carregando…</p>'
    try { opcoes = await api.get('/api/lobby/personalizada/opcoes') } catch { opcoes = null }
    carregando = false
    if (!opcoes?.mapas) { opcoes = null; criar.innerHTML = '<p class="suave">Não consegui carregar as opções. <button type="button" class="bt pequeno" data-pz-tentar>Tentar de novo</button></p>'; return }
    const p = opcoes.padrao, tamanhos = []
    for (let n = opcoes.tamanhoMax; n >= opcoes.tamanhoMin; n--) tamanhos.push(n)
    mapa = p.mapa
    criar.innerHTML = `<div class="pz-mapas">${[...opcoes.mapas].sort((x, y) => lugarDe(x) - lugarDe(y)).map((m) => `<button type="button" data-pz-mapa="${esc(m.id)}">${icone(m.id)}<b>${esc(MAPAS[m.id]?.[0] || m.nome)}</b></button>`).join('')}</div>
      <form class="pz-form" novalidate>
        <div><label>Nome<input class="busca" name="nome" type="text" maxlength="${opcoes.nomeMax}" value="${esc(p.nome)}" autocomplete="off" spellcheck="false"></label>
          <label>Tamanho da equipe<select class="busca" name="tamanho">${tamanhos.map((n) => `<option value="${n}" ${n === p.tamanho ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label>Senha (opcional)<input class="busca" name="senha" type="text" maxlength="${opcoes.senhaMax}" autocomplete="off" spellcheck="false"></label>
          <label class="chave"><input type="checkbox" name="esconder"> Esconder da lista de saguões públicos</label></div>
        <div><label>Tipo de jogo<select class="busca" name="escolha"></select></label>
          ${opcoes.mapasAram ? `<label data-pz-aram hidden>Seleção de mapa<select class="busca" name="mapaAram">${opcoes.mapasAram.map((m) => `<option value="${esc(m.id)}">${esc(m.nome)}</option>`).join('')}</select></label>` : ''}
          <fieldset><legend>Permitir espectadores</legend>${radios('espectadores', [['sala', 'Somente do saguão'], ['amigos', 'Somente da lista de amigos'], ['todos', 'Todos'], ['ninguem', 'Nenhum']], p.espectadores)}</fieldset>
          <fieldset><legend>Intervalo de espectador</legend>${radios('intervalo', [['sim', 'Adicionar intervalo'], ['nao', 'Sem intervalo']], 'sim')}</fieldset></div>
        <button type="submit" class="bt primario pz-confirmar">Confirmar</button>
      </form>`
    trocarMapa(mapa)
  }
  function trocarMapa(id) {
    const m = opcoes.mapas.find((x) => x.id === id) || opcoes.mapas[0]
    mapa = m.id
    criar.querySelectorAll('[data-pz-mapa]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pzMapa === mapa))
    const f = criar.querySelector('form')
    f.escolha.innerHTML = m.escolhas.map((e) => `<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join('')
    f.tamanho.disabled = f.escolha.disabled = mapa === 'treino'
    const aram = f.querySelector('[data-pz-aram]')
    if (aram) aram.hidden = mapa !== 'aram'
  }
  criar.addEventListener('click', (e) => {
    const t = e.target.closest('button')
    if (t?.dataset.pzMapa) trocarMapa(t.dataset.pzMapa)
    else if (t && 'pzTentar' in t.dataset) montarCriar()
  })
  criar.addEventListener('submit', async (e) => {
    e.preventDefault()
    const f = e.target, bt = f.querySelector('.pz-confirmar')
    bt.disabled = true
    try {
      const foi = await acao('/api/lobby/personalizada', {
        mapa, escolha: f.escolha.value, tamanho: Number(f.tamanho.value), nome: f.nome.value.trim(), senha: f.senha.value,
        espectadores: f.elements.espectadores.value, esconder: f.esconder.checked, intervalo: f.elements.intervalo.value === 'sim', ...(mapa === 'aram' && f.mapaAram?.value ? { mapaAram: f.mapaAram.value } : {}),
      }, 'Sala criada.')
      if (foi) document.dispatchEvent(new Event('personalizada:pronta'))
    } finally { bt.disabled = false }
  })

  // ---------- entrar ----------
  let saguoes = [], escolhido = '', busca = '', soEspectador = false, soSenha = false, ordem = ['nome', 1], vez = 0
  function linhas() {
    const b = normal(busca), [campo, sentido] = ordem
    const l = saguoes.filter((s) => (!b || normal(s.nome + s.dono).includes(b)) && (!soEspectador || s.maxEspectadores > 0) && (!soSenha || s.senha))
      .sort((x, y) => sentido * (typeof x[campo] === 'number' ? x[campo] - y[campo] : x[campo].localeCompare(y[campo])))
    return l.map((s) => `<tr data-pz-sala="${esc(s.id)}" tabindex="0" aria-selected="${s.id === escolhido}"><td>${s.senha ? '<span title="Com senha">🔒</span> ' : ''}${esc(s.nome)}</td><td>${esc(s.dono)}</td><td>${esc(s.mapa)}</td><td>${s.jogadores}/${s.max}</td><td>${s.maxEspectadores ? `${s.espectadores}/${s.maxEspectadores}` : '-'}</td></tr>`).join('')
      || '<tr><td colspan="5" class="suave">Nenhum saguão.</td></tr>'
  }
  function pintarLinhas() {
    entrar.querySelector('tbody').innerHTML = linhas()
    const s = saguoes.find((x) => x.id === escolhido)
    entrar.querySelector('[data-pz-senha]').hidden = !s?.senha
    entrar.querySelector('[data-pz-juntar]').disabled = !s
  }
  function montarEntrar() {
    const titulo = [['nome', 'Nome do saguão'], ['dono', 'Dono(a)'], ['mapa', 'Mapa'], ['jogadores', '👥'], ['espectadores', '👁']]
    entrar.innerHTML = `<h3>Saguão de partida personalizada</h3>
      <div class="pz-filtros"><button type="button" class="bt pequeno" data-pz-atualizar title="Atualizar" aria-label="Atualizar">⟳</button>
        <input class="busca" type="search" data-pz-busca placeholder="Encontrar partida" aria-label="Encontrar partida" autocomplete="off" value="${esc(busca)}">
        <label class="chave"><input type="checkbox" data-pz-espectador ${soEspectador ? 'checked' : ''}> Espectadores permitidos</label>
        <label class="chave"><input type="checkbox" data-pz-privados ${soSenha ? 'checked' : ''}> Somente saguões privativos</label></div>
      <div class="pz-rolagem"><table class="pz-tabela"><thead><tr>${titulo.map(([k, t]) => `<th><button type="button" data-pz-ordem="${k}">${t}</button></th>`).join('')}</tr></thead><tbody></tbody></table></div>
      <div class="pz-rodape"><input class="busca" type="text" data-pz-senha maxlength="20" placeholder="Senha do saguão" aria-label="Senha do saguão" autocomplete="off" hidden>
        <button type="button" class="bt primario" data-pz-juntar disabled>Juntar-se</button></div>`
    pintarLinhas()
  }
  async function atualizar() {
    const v = ++vez
    entrar.querySelector('tbody').innerHTML = '<tr><td colspan="5" class="suave">Buscando…</td></tr>'
    try { const r = await api.get('/api/lobby/saguoes'); if (v !== vez) return; saguoes = r } catch (e) {
      if (v === vez) entrar.querySelector('tbody').innerHTML = `<tr><td colspan="5" class="suave">${esc(e?.message || 'Não consegui carregar.')}</td></tr>`
      return
    }
    if (!saguoes.some((s) => s.id === escolhido)) escolhido = ''
    pintarLinhas()
  }
  const escolher = (tr) => { escolhido = tr.dataset.pzSala; pintarLinhas() }
  entrar.addEventListener('click', async (e) => {
    const tr = e.target.closest('[data-pz-sala]')
    if (tr) return escolher(tr)
    const t = e.target.closest('button'), d = t?.dataset
    if (!t) return
    if ('pzAtualizar' in d) return atualizar()
    if (d.pzOrdem) { ordem = [d.pzOrdem, ordem[0] === d.pzOrdem ? -ordem[1] : 1]; return pintarLinhas() }
    if ('pzJuntar' in d && escolhido) {
      t.disabled = true
      try { if (await acao('/api/lobby/saguoes/entrar', { id: escolhido, senha: entrar.querySelector('[data-pz-senha]').value }, 'Entrou no saguão.')) document.dispatchEvent(new Event('personalizada:pronta')) } finally { t.disabled = false }
    }
  })
  entrar.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-pz-sala]')) escolher(e.target) })
  entrar.addEventListener('input', (e) => { if (e.target.matches('[data-pz-busca]')) { busca = e.target.value; pintarLinhas() } })
  entrar.addEventListener('change', (e) => {
    if (e.target.matches('[data-pz-espectador]')) soEspectador = e.target.checked
    else if (e.target.matches('[data-pz-privados]')) soSenha = e.target.checked
    else return
    pintarLinhas()
  })

  const abas = raiz.querySelector('.pz-abas')
  function trocarAba(aba) {
    raiz.querySelectorAll('[data-pz-aba]').forEach((b) => b.classList.toggle('on', b.dataset.pzAba === aba))
    criar.hidden = aba !== 'criar'; entrar.hidden = aba !== 'entrar'
    if (aba === 'entrar') { if (!entrar.firstChild) montarEntrar(); atualizar() } else montarCriar()
  }
  abas.addEventListener('click', (e) => { const aba = e.target.closest('[data-pz-aba]')?.dataset.pzAba; if (aba) trocarAba(aba) })
  // a tela de modos mostra isto dentro dela, com as abas de lá; ao sair, volta para a aba de sempre
  window.porPersonalizada = (lugar, aba) => { abas.hidden = true; lugar.append(raiz); trocarAba(aba) }
  window.devolverPersonalizada = () => { if (raiz.parentNode !== box) { abas.hidden = false; box.prepend(raiz) } }

  // só monta quando a aba "Personalizada e treino" aparece
  const aoMostrar = () => { if (!box.hidden) montarCriar() }
  new MutationObserver(aoMostrar).observe(box, { attributes: true, attributeFilter: ['hidden'] })
  aoMostrar()
})()
