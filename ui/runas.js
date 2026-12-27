// Feitiços e runas com imagem e nome. Na seleção: clicar no feitiço abre a grade; clicar nas runas abre a janela
// (Recomendador e Edição), como no LoL. O mesmo editor é usado na aba Runas da Coleção.
'use strict'
;(() => {
  const img = (caminho, nome) => {
    const src = caminho && api.img(caminho)
    return src ? `<img src="${esc(src)}" alt="" loading="lazy">` : `<span class="rn-sem">${esc(iniciais(nome || '?'))}</span>`
  }
  const enviar = async (caminho, corpo, ok) => {
    try { await api.post(caminho, corpo) } catch (e) { aviso(e?.message || 'Não deu certo.', 'erro'); return false }
    if (ok) aviso(ok, 'ok')
    return true
  }

  // ---------- editor de página (usado aqui e na Coleção) ----------
  // dados = resposta de /api/colecao/runas; pagina = a que se edita (ou nada, para criar); voltar(mudou) fecha
  function editor(caixa, dados, pagina, voltar) {
    const perk = (id) => dados.perks[id] || {}
    const estilo = (id) => dados.estilos.find((s) => s.id === id)
    const comum = (l) => l.tipo !== 'kStatMod' && l.tipo !== 'kKeyStone'
    const n = { nome: pagina?.nome || '', estilo: pagina?.estilo || dados.estilos[0]?.id, sub: pagina?.sub || dados.estilos[0]?.sub[0], p: [], s: [], f: [] }
    if (pagina) {
      const ids = pagina.perks || []
      n.p = ids.slice(0, 4); n.f = ids.slice(6, 9)
      const linhas = (estilo(n.sub)?.linhas || []).filter(comum)
      n.s = ids.slice(4, 6).map((id) => ({ i: linhas.findIndex((l) => l.perks.includes(id)), id })).filter((x) => x.i >= 0)
    }
    const caminhos = (campo, lista, sel) => `<div class="rn-caminhos">${lista.map((s) => `<button type="button" class="rn-op peq ${sel === s.id ? 'sel' : ''}" data-rn-${campo}="${s.id}">${img(s.icone, s.nome)}<small>${esc(s.nome)}</small></button>`).join('')}</div>`
    const linha = (perks, chave, sel) => `<div class="rn-linha">${perks.map((id) => `<button type="button" class="rn-op ${sel === id ? 'sel' : ''}" data-rn-perk="${id}" data-chave="${chave}" aria-pressed="${sel === id}">${img(perk(id).icone, perk(id).nome)}<small>${esc(perk(id).nome || '')}</small></button>`).join('')}</div>`
    function pintar() {
      const est = estilo(n.estilo), sub = estilo(n.sub)
      const principais = (est?.linhas || []).filter((l) => l.tipo !== 'kStatMod')
      const fragmentos = (est?.linhas || []).filter((l) => l.tipo === 'kStatMod')
      caixa.innerHTML = `<div class="rn-editor"><div class="rn-topo"><input class="busca" data-rn-nome maxlength="30" placeholder="Nome da página" aria-label="Nome da página" value="${esc(n.nome)}">
          <button type="button" class="bt primario pequeno" data-rn-salvar>Salvar</button><button type="button" class="bt fantasma pequeno" data-rn-cancelar>Cancelar</button></div>
        <div class="rn-colunas">
          <div>${caminhos('estilo', dados.estilos, n.estilo)}${principais.map((l, i) => linha(l.perks, 'p' + i, n.p[i])).join('')}</div>
          <div>${caminhos('sub', dados.estilos.filter((s) => est?.sub.includes(s.id)), n.sub)}
            ${(sub?.linhas || []).filter(comum).map((l, i) => linha(l.perks, 's' + i, n.s.find((x) => x.i === i)?.id)).join('')}
            <div class="rn-fragmentos">${fragmentos.map((l, i) => linha(l.perks, 'f' + i, n.f[i])).join('')}</div></div>
        </div></div>`
    }
    async function salvar() {
      const perks = [...n.p, ...n.s.map((x) => x.id), ...n.f]
      if (!n.nome.trim() || perks.filter(Boolean).length !== 9) return aviso('Dê um nome e escolha as nove runas.')
      const corpo = { nome: n.nome, estilo: n.estilo, sub: n.sub, perks }
      const ok = pagina
        ? await enviar('/api/colecao/salvarRuna', { id: pagina.id, ...corpo }, 'Página salva.')
        : await enviar('/api/colecao/criarRuna', corpo, 'Página criada.')
      if (ok) voltar(true)
    }
    caixa.onclick = (e) => {
      const t = e.target.closest('button'), d = t?.dataset
      if (!t) return
      if (d.rnEstilo) { const s = estilo(Number(d.rnEstilo)); Object.assign(n, { estilo: s.id, sub: s.sub[0], p: [], s: [] }) }
      else if (d.rnSub) Object.assign(n, { sub: Number(d.rnSub), s: [] })
      else if (d.rnPerk) {
        const tipo = d.chave[0], i = Number(d.chave.slice(1)), id = Number(d.rnPerk)
        if (tipo === 'p') n.p[i] = id
        else if (tipo === 'f') n.f[i] = id
        else n.s = [...n.s.filter((x) => x.i !== i), { i, id }].slice(-2) // no secundário valem as duas últimas linhas
      } else if ('rnSalvar' in d) return void salvar()
      else if ('rnCancelar' in d) return voltar(false)
      else return
      const rolagem = caixa.closest('dialog')?.scrollTop
      pintar()
      if (rolagem) caixa.closest('dialog').scrollTop = rolagem
    }
    caixa.oninput = (e) => { if (e.target.matches('[data-rn-nome]')) n.nome = e.target.value }
    pintar()
  }
  // solta os cliques do editor quando a caixa volta a mostrar outra coisa
  const soltarEditor = (caixa) => { caixa.onclick = null; caixa.oninput = null }
  window.EditorRunas = { abrir: editor, soltar: soltarEditor }

  if (!$('feitico1') || !$('paginaRunas')) return

  // ---------- seleção: botões com imagem no lugar das listas (as listas continuam por baixo) ----------
  const botao = (depoisDe, id, rotulo) => {
    const b = document.createElement('button')
    b.type = 'button'; b.id = id; b.className = 'rn-botao'; b.setAttribute('aria-label', rotulo)
    depoisDe.after(b); depoisDe.classList.add('rn-oculto'); depoisDe.tabIndex = -1
    return b
  }
  const bts = [botao($('feitico1'), 'rnFeitico1', 'Escolher o feitiço 1'), botao($('feitico2'), 'rnFeitico2', 'Escolher o feitiço 2')]
  const btRunas = botao($('paginaRunas'), 'rnRunas', 'Escolher as runas')
  const feitico = (id) => (E.feiticos || []).find((f) => f.id === id)
  let perksPorId = null, pedindoPerks = false

  function pintarBotoes() {
    ;['feitico1', 'feitico2'].forEach((campo, i) => {
      const f = feitico(Number($(campo).value))
      const html = f ? `${img(f.icone, f.nome)}<span>${esc(f.nome)}</span>` : '<span>Feitiço</span>'
      if (bts[i].dataset.html !== html) { bts[i].innerHTML = html; bts[i].dataset.html = html }
    })
    const p = (E.runas || []).find((r) => r.id === Number($('paginaRunas').value)) || (E.runas || []).find((r) => r.atual)
    const chave = p && perksPorId?.[p.chaveId]
    const html = `${chave ? img(chave.icone, chave.nome) : p?.iconePrincipal ? img(p.iconePrincipal, p.nome) : ''}<span>${esc(p?.nome || 'Escolher runas')}${chave ? `<small>${esc(chave.nome)}</small>` : ''}</span>`
    if (btRunas.dataset.html !== html) { btRunas.innerHTML = html; btRunas.dataset.html = html }
    // nomes e imagens das runas: pede uma vez, quando a seleção aparece
    if (!perksPorId && !pedindoPerks && !$('telaSelecao').hidden) {
      pedindoPerks = true
      api.get('/api/colecao/runas').then((d) => { perksPorId = d.perks; pintarBotoes() }).catch(() => {}).finally(() => { pedindoPerks = false })
    }
  }

  const janela = document.createElement('dialog')
  janela.className = 'dlg grande rn-janela'
  janela.setAttribute('aria-label', 'Feitiços e runas')
  janela.innerHTML = '<div class="rn-cabeca"><div class="rn-abas"></div><button type="button" class="bt pequeno fantasma" data-rn-fechar aria-label="Fechar">✕</button></div><div class="rn-corpo"></div>'
  document.body.append(janela)
  const abas = janela.querySelector('.rn-abas'), corpo = janela.querySelector('.rn-corpo')
  let vez = 0, opcoes = [], dados = null
  const abrirJanelaRn = () => { if (!janela.open) janela.showModal() }
  janela.querySelector('[data-rn-fechar]').addEventListener('click', () => janela.close())
  janela.addEventListener('close', () => { vez++; soltarEditor(corpo); corpo.onchange = null; corpo.innerHTML = '' })

  function escolherFeitico(slot) {
    vez++; soltarEditor(corpo); corpo.onchange = null
    abas.innerHTML = `<b>Feitiço ${slot}</b>`
    const select = $('feitico' + slot)
    const lista = [...select.options].map((o) => feitico(Number(o.value))).filter(Boolean)
    corpo.innerHTML = `<div class="rn-feiticos">${lista.map((f) => `<button type="button" class="rn-op ${f.id === Number(select.value) ? 'sel' : ''}" data-rn-escolhe="${f.id}">${img(f.icone, f.nome)}<small>${esc(f.nome)}</small></button>`).join('')}</div>`
    corpo.onclick = (e) => {
      const id = e.target.closest('[data-rn-escolhe]')?.dataset.rnEscolhe
      if (!id) return
      select.value = id; janela.close()
      mudarFeiticos(select.id); pintarBotoes()
    }
    abrirJanelaRn()
  }

  const barraRunas = (aba) => { abas.innerHTML = `<button type="button" class="${aba === 'rec' ? 'on' : ''}" data-rn-aba="rec">Recomendador</button><button type="button" class="${aba === 'ed' ? 'on' : ''}" data-rn-aba="ed">Edição</button>` }
  abas.addEventListener('click', (e) => {
    const a = e.target.closest('[data-rn-aba]')?.dataset.rnAba
    if (a === 'rec') recomendador()
    else if (a === 'ed') edicao()
  })
  const editarDepois = () => { try { return localStorage.getItem('runasEditarDepois') === '1' } catch { return false } }

  async function recomendador() {
    const v = ++vez
    soltarEditor(corpo); corpo.onchange = null
    barraRunas('rec'); corpo.innerHTML = '<p class="suave">Carregando…</p>'; abrirJanelaRn()
    let r
    try { r = await api.get('/api/selecao/runas-recomendadas') } catch (e) { if (v === vez) corpo.innerHTML = `<p class="suave">${esc(e?.message || 'Não consegui carregar as recomendações.')}</p>`; return }
    if (v !== vez) return
    opcoes = r.opcoes || []
    const pequena = (x) => `<span class="rn-mini" title="${esc(x.nome)}">${img(x.icone, x.nome)}<small>${esc(x.nome)}</small></span>`
    corpo.innerHTML = `<div class="rn-recs">${opcoes.map((o) => `<button type="button" class="rn-rec" data-rn-usar="${o.indice}">
        ${img(o.chave?.icone, o.chave?.nome)}<b>${esc(o.chave?.nome || o.estiloPrincipal)}</b><small class="suave">${esc(o.estiloPrincipal)} + ${esc(o.estiloSecundario)}</small>
        <span class="rn-minis">${(o.runas || []).slice(1, 4).map(pequena).join('')}</span><span class="rn-minis">${(o.runas || []).slice(4, 6).map(pequena).join('')}</span>
        <span class="rn-minis">${(o.feiticos || []).map((id) => feitico(id)).filter(Boolean).map((f) => pequena({ nome: f.nome, icone: f.icone })).join('')}</span></button>`).join('')}</div>
      <label class="chave"><input type="checkbox" data-rn-depois ${editarDepois() ? 'checked' : ''}> Edite a página depois de selecionar uma</label>`
    corpo.onchange = (e) => { if (e.target.matches('[data-rn-depois]')) try { localStorage.setItem('runasEditarDepois', e.target.checked ? '1' : '0') } catch {} }
    corpo.onclick = (e) => { const t = e.target.closest('[data-rn-usar]'); if (t) usar(t) }
  }

  // sem página livre: só substitui a atual com um segundo clique
  async function usar(bt) {
    const indice = Number(bt.dataset.rnUsar), o = opcoes.find((x) => x.indice === indice)
    const corpoPedido = { indice }
    if (bt.dataset.trocar) Object.assign(corpoPedido, { substituirPaginaId: Number(bt.dataset.trocar), confirmar: true })
    const v = vez
    try { await api.post('/api/selecao/runas-recomendadas', corpoPedido) } catch (e) {
      const atual = (E.runas || []).find((p) => p.atual && p.editavel)
      if (/Sem página livre/.test(e?.message || '') && atual) {
        bt.dataset.trocar = atual.id
        return aviso(`Sem página livre. Clique de novo para substituir "${atual.nome}".`, 'erro')
      }
      return aviso(e?.message || 'Não deu certo.', 'erro')
    }
    aviso('Runas aplicadas.', 'ok')
    await aplicarFeiticos(o?.feiticos)
    await recarregarPaginas()
    if (v !== vez) return
    if (editarDepois()) edicao()
    else janela.close()
  }
  // os feitiços da recomendação, deixando no lugar o que você já tinha (ex.: Flash no F)
  async function aplicarFeiticos(ids) {
    const ms = E.selecao?.minhaSelecao
    if (!ms || E.selecao.temFeiticos === false || ids?.length !== 2) return
    let [a, b] = ids
    if (ms.feitico1 === b || ms.feitico2 === a) [a, b] = [b, a]
    if (a === ms.feitico1 && b === ms.feitico2) return
    if (await enviar('/api/selecao/feiticos', { f1: a, f2: b })) Object.assign(ms, { feitico1: a, feitico2: b })
    if ([...$('feitico1').options].some((o) => Number(o.value) === a)) { $('feitico1').value = a; $('feitico2').value = b }
  }
  async function recarregarPaginas() {
    try { const r = await api.get('/api/runas'); if (Array.isArray(r)) E.runas = r } catch {}
    renderSelecao(); pintarBotoes()
  }

  async function edicao() {
    const v = ++vez
    soltarEditor(corpo); corpo.onchange = null
    barraRunas('ed'); corpo.innerHTML = '<p class="suave">Carregando…</p>'; abrirJanelaRn()
    try { dados = await api.get('/api/colecao/runas') } catch { if (v === vez) corpo.innerHTML = '<p class="suave">Não consegui carregar as runas.</p>'; return }
    if (v !== vez) return
    perksPorId = dados.perks
    listaDePaginas(dados.paginas.find((p) => p.atual)?.id)
  }
  function listaDePaginas(selId) {
    soltarEditor(corpo)
    const p = dados.paginas.find((x) => x.id === selId) || dados.paginas[0]
    const mini = (id) => `<span class="rn-mini">${img(dados.perks[id]?.icone, dados.perks[id]?.nome)}<small>${esc(dados.perks[id]?.nome || '')}</small></span>`
    corpo.innerHTML = `<div class="rn-topo"><select class="busca" data-rn-pagina aria-label="Página de runas">${dados.paginas.map((x) => `<option value="${x.id}" ${x.id === p?.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>
        <button type="button" class="bt pequeno" data-rn-editar ${p ? '' : 'disabled'}>Editar</button><button type="button" class="bt pequeno fantasma" data-rn-nova>Nova</button><button type="button" class="bt pequeno fantasma" data-rn-apagar ${p ? '' : 'disabled'}>Apagar</button></div>
      ${p ? `<div class="rn-minis grande">${p.perks.map(mini).join('')}</div>` : '<p class="suave">Você ainda não tem páginas.</p>'}`
    corpo.onchange = async (e) => {
      if (!e.target.matches('[data-rn-pagina]')) return
      const id = Number(e.target.value)
      if (await enviar('/api/selecao/runas', { paginaId: id })) { await recarregarPaginas(); edicao() }
    }
    corpo.onclick = async (e) => {
      const t = e.target.closest('button'), d = t?.dataset
      if (!t) return
      const abrirEditor = (pagina) => { corpo.onchange = null; editor(corpo, dados, pagina, async (mudou) => { if (mudou) await recarregarPaginas(); edicao() }) }
      if ('rnEditar' in d && p) abrirEditor(p)
      else if ('rnNova' in d) {
        if (dados.paginas.length >= dados.max) return aviso('Você já usou todas as páginas. Apague uma antes.')
        abrirEditor(null)
      } else if ('rnApagar' in d && p) {
        if (!d.certeza) { d.certeza = '1'; t.textContent = 'Apagar mesmo?'; return }
        if (await enviar('/api/colecao/apagarRuna', { id: p.id }, 'Página apagada.')) { await recarregarPaginas(); edicao() }
      }
    }
  }

  bts.forEach((b, i) => b.addEventListener('click', () => escolherFeitico(i + 1)))
  btRunas.addEventListener('click', recomendador)
  // a tela muda os valores sem avisar: repinta junto com a seleção, e fecha a janela quando a seleção acaba
  const original = renderSelecao
  renderSelecao = function (...a) { const r = original.apply(this, a); pintarBotoes(); return r }
  $('btInverterFeiticos')?.addEventListener('click', () => setTimeout(pintarBotoes, 0))
  new MutationObserver(() => { if ($('telaSelecao').hidden && janela.open) janela.close() }).observe($('telaSelecao'), { attributes: true, attributeFilter: ['hidden'] })
})()
