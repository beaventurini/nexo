// As outras abas da Coleção, como no client: skins, emotes, runas, feitiços, itens, ícones, sentinelas, cromas e
// finalizadores. Este arquivo só é carregado quando a Coleção abre, e as imagens só quando aparecem na tela.
'use strict'
;(() => {
  const numero = (n) => Number(n).toLocaleString('pt-BR')
  const RARIDADES = [['Transcendent', 'Transcendente'], ['Exalted', 'Exaltada'], ['Ultimate', 'Ultimate'], ['Mythic', 'Mítica'], ['Legendary', 'Lendária'], ['Epic', 'Épica'], ['Rare', 'Rara']]
  const NOMES = { skins: ['Skins habilitadas', 'skin'], cromas: ['Cromas adquiridos', 'croma'], emotes: ['Emotes', 'emote'], sentinelas: ['Sentinelas adquiridas', 'sentinela'], icones: ['Ícones habilitados', 'ícone'], finalizadores: ['Finalizadores adquiridos', 'finalizador'] }
  const LUGARES = [['EMOTES_WHEEL_UPPER', 'Cima'], ['EMOTES_WHEEL_UPPER_RIGHT', 'Cima direita'], ['EMOTES_WHEEL_RIGHT', 'Direita'], ['EMOTES_WHEEL_LOWER_RIGHT', 'Baixo direita'], ['EMOTES_WHEEL_LOWER', 'Baixo'],
    ['EMOTES_WHEEL_LOWER_LEFT', 'Baixo esquerda'], ['EMOTES_WHEEL_LEFT', 'Esquerda'], ['EMOTES_WHEEL_UPPER_LEFT', 'Cima esquerda'], ['EMOTES_WHEEL_CENTER', 'Centro']]
  const REACOES = [['EMOTES_START', 'Começo'], ['EMOTES_FIRST_BLOOD', 'Primeiro abate'], ['EMOTES_ACE', 'Ace'], ['EMOTES_VICTORY', 'Vitória']]
  const MAPAS = [[11, 'Summoner\'s Rift'], [12, 'Howling Abyss']]
  const POR_VEZ = 120 // desenhar centenas de cartas de uma vez pesa: o resto vem em "Mostrar mais"

  let alvo = null, aba = '', vez = 0
  let E2 = {} // o que a aba aberta está mostrando
  const vivo = (v) => v === vez && alvo
  const img = (caminho, nome) => {
    const src = caminho && api.img(caminho)
    return src ? `<img src="${esc(src)}" alt="" loading="lazy">` : `<span class="cx-sem">${esc(iniciais(nome || '?'))}</span>`
  }
  const dataMs = (d) => String(d || '').slice(0, 15)
  const ano = (d) => String(d || '').slice(0, 4)
  const enviar = async (caminho, corpo, ok) => {
    try { await api.post(caminho, corpo) } catch (e) { aviso(e?.message || 'Não deu certo.', 'erro'); return false }
    if (ok) aviso(ok, 'ok')
    return true
  }
  // apagar pede um segundo clique, para não perder nada sem querer
  function confirmado(bt) {
    if (bt.dataset.certeza) return true
    bt.dataset.certeza = '1'; const antes = bt.textContent; bt.textContent = 'Apagar mesmo?'
    setTimeout(() => { delete bt.dataset.certeza; bt.textContent = antes }, 3000)
    return false
  }

  // ---------- filtros das skins, como no client: o que mostrar e, para cada um, em que ordem ----------
  const MODOS = [['minha', 'Minha coleção'], ['todas', 'Todas'], ['campeao', 'Campeão'], ['conjunto', 'Conjunto'], ['tier', 'Tier']]
  const ORDENS = {
    minha: [['aquisicao', 'Data de aquisição ▼'], ['lancamento', 'Data de lançamento ▼'], ['nome', 'Alfabética ▲']],
    todas: [['lancamento', 'Data de lançamento ▼'], ['nome', 'Alfabética ▲']],
    campeao: [['maestria', 'Maestria ▼'], ['habilitadas', 'Mais habilitadas'], ['concluidas', 'Mais concluídas %'], ['nome', 'Alfabética ▲']],
    conjunto: [['habilitadas', 'Mais habilitadas'], ['concluidas', 'Mais concluídas %'], ['nome', 'Alfabética ▲'], ['universo', 'Universo']],
    tier: [['tier', 'Tier ▼']],
  }
  const anoDe = (segundos) => (segundos > 0 ? new Date(segundos * 1000).getFullYear() : 0)
  const posTier = (x) => RARIDADES.findIndex(([k]) => k === x.raridade) + 1 || 99
  // devolve [[título, skins]] já na ordem da tela
  function gruposSkins() {
    const b = normal(E2.busca), modo = E2.modo, ordem = E2.ordem
    const l = E2.lista.filter((x) => (x.tem || (modo !== 'minha' && E2.todos)) && (!b || normal(x.nome).includes(b)))
    const nome = (a, c) => a.nome.localeCompare(c.nome)
    const juntar = (itens, chave) => {
      const m = new Map()
      for (const x of itens) { const k = chave(x); (m.get(k) || m.set(k, []).get(k)).push(x) }
      return [...m]
    }
    if (modo === 'minha' || modo === 'todas') {
      if (ordem === 'nome') return [['', l.sort(nome)]]
      if (ordem === 'aquisicao') return juntar(l.sort((a, c) => dataMs(c.data).localeCompare(dataMs(a.data)) || nome(a, c)), (x) => (ano(x.data) ? `Adquiridas em ${ano(x.data)}` : 'Suas'))
      return juntar(l.sort((a, c) => (c.lancado || 0) - (a.lancado || 0) || nome(a, c)), (x) => (anoDe(x.lancado) ? `Lançamento em ${anoDe(x.lancado)}` : 'Sem data de lançamento'))
    }
    if (modo === 'tier') return juntar(l.sort((a, c) => posTier(a) - posTier(c) || nome(a, c)), (x) => RARIDADES[posTier(x) - 1]?.[1] || 'Sem tier')
    const campeaoDe = (x) => Math.floor(x.id / 1000)
    const chave = modo === 'campeao' ? (x) => nomeCampeao(campeaoDe(x)) || 'Outros'
      : ordem === 'universo' ? (x) => x.universo || 'Outros' : (x) => x.conjunto || 'Outros'
    // "tem" e "total" contam o grupo inteiro, mesmo quando as que você não tem estão escondidas
    const conta = new Map()
    for (const x of E2.lista) { const c = conta.get(chave(x)) || conta.set(chave(x), { tem: 0, total: 0 }).get(chave(x)); c.total++; if (x.tem) c.tem++ }
    const peso = ([k, itens]) => ordem === 'habilitadas' ? conta.get(k).tem : ordem === 'concluidas' ? conta.get(k).tem / conta.get(k).total
      : ordem === 'maestria' ? E2.maestria.get(campeaoDe(itens[0])) || 0 : 0
    return juntar(l.sort(nome), chave).sort((a, c) => (a[0] === 'Outros') - (c[0] === 'Outros') || peso(c) - peso(a) || a[0].localeCompare(c[0]))
  }

  // ---------- grades (skins, cromas, emotes, sentinelas, ícones, finalizadores) ----------
  function filtrados() {
    const b = normal(E2.busca), l = E2.lista.filter((x) => (E2.todos || x.tem) && (!b || normal(x.nome).includes(b)))
    return l.sort(E2.ordem === 'nome' || E2.ordem === 'raridade' || E2.ordem === 'campeao' ? (a, c) => a.nome.localeCompare(c.nome) : (a, c) => Number(c.tem) - Number(a.tem) || dataMs(c.data).localeCompare(dataMs(a.data)) || a.nome.localeCompare(c.nome))
  }
  function carta(x) {
    const sel = aba === 'sentinelas' && E2.equipado?.WARD_SKIN_SLOT === x.id
    const extra = `${x.raridade ? `<i class="cx-gema ${x.raridade}" title="${esc(RARIDADES.find(([k]) => k === x.raridade)?.[1] || '')}"></i>` : ''}`
    const clicavel = x.tem && ['emotes', 'sentinelas', 'icones'].includes(aba)
    return `<${clicavel ? 'button type="button"' : 'div'} class="cx-carta ${x.tem ? '' : 'sem'} ${sel ? 'sel' : ''}" ${clicavel ? `data-cx-item="${x.id}"` : ''} title="${esc([x.nome, x.descricao, x.tem && /^\d{8}/.test(x.data || '') && `Adquirido em ${x.data.slice(6, 8)}/${x.data.slice(4, 6)}/${x.data.slice(0, 4)}`].filter(Boolean).join('\n'))}">${img(x.imagem, x.nome)}${extra}<small>${esc(x.nome)}</small></${clicavel ? 'button' : 'div'}>`
  }
  function pintarGrade() {
    const caixa = alvo.querySelector('[data-cx-grade]')
    if (!caixa) return
    if (aba === 'skins') {
      const grupos = gruposSkins(), total = grupos.reduce((s, [, itens]) => s + itens.length, 0)
      let resta = E2.quantos, html = ''
      for (const [titulo, itens] of grupos) {
        if (resta <= 0) break
        const parte = itens.slice(0, resta); resta -= parte.length
        html += `${titulo ? `<h3>${esc(titulo)}</h3>` : ''}<div class="cx-grade skins">${parte.map(carta).join('')}</div>`
      }
      caixa.innerHTML = (total ? html : '<p class="suave">Nada por aqui.</p>')
        + (total > E2.quantos ? `<button type="button" class="bt pequeno largo" data-cx-mais>Mostrar mais (${numero(total - E2.quantos)})</button>` : '')
      return
    }
    const l = filtrados(), parte = l.slice(0, E2.quantos)
    let html = ''
    if (E2.ordem === 'data') {
      const grupos = new Map()
      for (const x of parte) { const k = x.tem ? (ano(x.data) ? `Adquiridas em ${ano(x.data)}` : 'Suas') : 'Você não tem'; (grupos.get(k) || grupos.set(k, []).get(k)).push(x) }
      html = [...grupos].map(([nome, itens]) => `<h3>${esc(nome)}</h3><div class="cx-grade ${aba}">${itens.map(carta).join('')}</div>`).join('')
    } else if (E2.ordem === 'raridade' || E2.ordem === 'campeao') {
      const grupos = new Map(), nomeDe = (x) => (E2.ordem === 'campeao' ? nomeCampeao(Math.floor(x.id / 1000)) || 'Outros' : RARIDADES.find(([k]) => k === x.raridade)?.[1] || 'Sem raridade')
      const todos = [...l].sort((a, c) => (E2.ordem === 'campeao' ? nomeDe(a).localeCompare(nomeDe(c)) : (RARIDADES.findIndex(([k]) => k === a.raridade) + 1 || 99) - (RARIDADES.findIndex(([k]) => k === c.raridade) + 1 || 99)))
      for (const x of todos.slice(0, E2.quantos)) (grupos.get(nomeDe(x)) || grupos.set(nomeDe(x), []).get(nomeDe(x))).push(x)
      html = [...grupos].map(([nome, itens]) => `<h3>${esc(nome)}</h3><div class="cx-grade ${aba}">${itens.map(carta).join('')}</div>`).join('')
    } else html = `<div class="cx-grade ${aba}">${parte.map(carta).join('')}</div>`
    caixa.innerHTML = (l.length ? html : '<p class="suave">Nada por aqui.</p>')
      + (l.length > parte.length ? `<button type="button" class="bt pequeno largo" data-cx-mais>Mostrar mais (${numero(l.length - parte.length)})</button>` : '')
  }
  function resumo() {
    const meus = E2.lista.filter((x) => x.tem)
    const gemas = RARIDADES.map(([k, nome]) => [k, nome, meus.filter((x) => x.raridade === k).length]).filter(([, , n]) => n)
    const legado = meus.filter((x) => x.legado).length
    return `<div class="col-total"><b>${numero(meus.length)}</b><small>${NOMES[aba][0]}</small>
      ${gemas.length ? `<ul class="cx-gemas">${gemas.map(([k, nome, n]) => `<li title="${nome}"><i class="cx-gema ${k}"></i>${numero(n)}</li>`).join('')}</ul>` : ''}
      ${legado ? `<p class="mini suave">${numero(legado)} de legado</p>` : ''}
      ${aba === 'skins' && E2.cromas ? `<p class="mini suave">${numero(E2.cromas)} cromas</p>` : ''}
      ${aba === 'emotes' ? `<p class="mini suave">de ${numero(E2.lista.length)}</p>` : ''}</div>`
  }
  function roda() {
    const nomeDe = (id) => E2.lista.find((x) => x.id === id)
    const casa = ([k, nome]) => {
      const x = nomeDe(E2.equipado?.[k])
      return `<button type="button" class="cx-casa ${E2.lugar === k ? 'sel' : ''}" data-cx-lugar="${k}" data-pos="${k.replace(/^EMOTES_(WHEEL_)?/, '')}" title="${esc(nome + (x ? ': ' + x.nome : ''))}" aria-label="${esc(nome)}">${x ? img(x.imagem, x.nome) : '<span class="cx-sem">+</span>'}</button>`
    }
    return `<div class="cx-roda-caixa"><div class="cx-roda">${LUGARES.map(casa).join('')}</div>
      <h4>Reações</h4><div class="cx-reacoes">${REACOES.map((r) => `<span>${casa(r)}<small>${r[1]}</small></span>`).join('')}</div>
      ${E2.lugar && E2.equipado?.[E2.lugar] ? '<button type="button" class="bt pequeno" data-cx-esvaziar>Tirar o emote daqui</button>' : ''}<p class="mini suave">${E2.lugar ? 'Agora clique no emote que vai nesse lugar.' : 'Clique num lugar e depois num emote para trocar.'}</p></div>`
  }
  function filtrosSkins() {
    const lista = (opcoes, atual) => opcoes.map(([v, n]) => `<option value="${v}" ${v === atual ? 'selected' : ''}>${n}</option>`).join('')
    return `${E2.modo === 'minha' ? '' : `<label class="chave"><input type="checkbox" data-cx-desab ${E2.todos ? 'checked' : ''}> Exibir desabilitadas</label>`}
      <select class="busca" data-cx-modo aria-label="O que mostrar">${lista(MODOS, E2.modo)}</select>
      <select class="busca" data-cx-ordem aria-label="Ordem">${lista(ORDENS[E2.modo], E2.ordem)}</select>`
  }
  function pintarLista() {
    const extra = aba === 'emotes' ? roda() : ''
    const antes = document.activeElement?.matches?.('.cx-busca')
    alvo.innerHTML = `<div class="col-duas"><div class="col-lado">${resumo()}
        <input class="busca cx-busca" type="search" placeholder="Buscar" aria-label="Buscar" autocomplete="off" value="${esc(E2.busca)}">
        ${aba === 'skins' ? filtrosSkins() : `<select class="busca" data-cx-todos aria-label="O que mostrar"><option value="">Minha coleção</option><option value="1" ${E2.todos ? 'selected' : ''}>Todos, com os que não tenho</option></select>
        <select class="busca" data-cx-ordem aria-label="Ordem"><option value="data">Data de aquisição</option><option value="nome" ${E2.ordem === 'nome' ? 'selected' : ''}>Nome</option>${aba === 'skins' ? `<option value="raridade" ${E2.ordem === 'raridade' ? 'selected' : ''}>Raridade</option><option value="campeao" ${E2.ordem === 'campeao' ? 'selected' : ''}>Campeão</option>` : ''}</select>`}</div>
      <div>${extra}<div data-cx-grade></div></div></div>`
    pintarGrade()
    if (antes) alvo.querySelector('.cx-busca')?.focus()
  }
  async function abrirLista(tipo, v) {
    const lista = await api.post('/api/colecao/lista', { tipo })
    const cromas = tipo === 'skins' ? (await api.post('/api/colecao/lista', { tipo: 'cromas' }).catch(() => [])).filter((x) => x.tem).length : 0
    const equipado = tipo === 'emotes' || tipo === 'sentinelas' ? await api.get('/api/colecao/equipado').catch(() => null) : null
    // a ordem por maestria, em "Campeão", usa os pontos de cada um
    const maestria = new Map(tipo === 'skins' ? (await api.get('/api/colecao').catch(() => [])).map((m) => [m.campeaoId, m.pontos]) : [])
    if (!vivo(v)) return
    E2 = { lista, cromas, equipado, maestria, busca: '', todos: false, modo: 'minha', ordem: tipo === 'skins' ? 'aquisicao' : 'data', quantos: POR_VEZ, lugar: '' }
    pintarLista()
  }
  async function escolher(id) {
    if (aba === 'icones') return enviar('/api/perfil/icone', { iconeId: id }, 'Ícone trocado.')
    const lugar = aba === 'sentinelas' ? 'WARD_SKIN_SLOT' : E2.lugar
    if (!lugar) return aviso('Primeiro clique num lugar da roda.')
    const v = vez
    if (!await enviar('/api/colecao/equipar', { lugar, id }, aba === 'sentinelas' ? 'Sentinela equipada.' : id ? 'Emote colocado.' : 'Casa vazia.')) return
    if (!vivo(v)) return
    E2.equipado = { ...E2.equipado, [lugar]: id }; E2.lugar = ''
    pintarLista()
  }

  // ---------- feitiços ----------
  async function abrirFeiticos(v) {
    const lista = await api.get('/api/colecao/feiticos')
    if (!vivo(v)) return
    E2 = { lista, sel: lista[0]?.id }
    pintarFeiticos()
  }
  function pintarFeiticos() {
    const s = E2.lista.find((x) => x.id === E2.sel)
    alvo.innerHTML = `<div class="cx-feiticos">${E2.lista.map((x) => `<button type="button" class="cx-carta ${x.id === E2.sel ? 'sel' : ''}" data-cx-feitico="${x.id}">${img(x.imagem, x.nome)}<small>${esc(x.nome)}</small></button>`).join('')}</div>
      ${s ? `<div class="cx-detalhe"><h3>${esc(s.nome)}</h3><p class="suave">Nível de invocador ${esc(s.nivel)}</p><p class="mini suave">${esc(s.modos.join(', '))}</p><p>${esc(s.descricao)}</p><p class="suave">Tempo de recarga: ${esc(s.recarga)}s</p></div>` : ''}`
  }

  // ---------- runas ----------
  async function abrirRunas(v) {
    const d = await api.get('/api/colecao/runas')
    if (!vivo(v)) return
    E2 = { ...d }
    pintarRunas()
  }
  const iconePerk = (id) => { const p = E2.perks[id]; return p ? img(p.icone, p.nome) : '' }
  // o mesmo editor da seleção de campeão (runas.js), numa caixa própria para os cliques não se misturarem
  function editarRunas(pagina) {
    const v = vez, caixa = document.createElement('div')
    caixa.addEventListener('click', (e) => e.stopPropagation())
    alvo.replaceChildren(caixa)
    window.EditorRunas.abrir(caixa, E2, pagina, (mudou) => { if (vivo(v)) mudou ? abrirRunas(v) : pintarRunas() })
  }
  function filtrarRunas() {
    const b = normal(E2.buscaRuna)
    for (const c of alvo.querySelectorAll('.cx-pagina')) {
      const p = E2.paginas.find((x) => String(x.id) === c.dataset.pagina)
      c.hidden = !((!b || normal(p.nome).includes(b)) && (!E2.arvore || p.estilo === E2.arvore))
    }
  }
  function pintarRunas() {
    const usadas = E2.estilos.filter((s) => E2.paginas.some((p) => p.estilo === s.id))
    alvo.innerHTML = `<div class="cx-topo"><input class="busca" type="search" data-cx-busca-runa placeholder="Buscar página" aria-label="Buscar página de runas" autocomplete="off" value="${esc(E2.buscaRuna || '')}"><div class="cx-arvores"><button type="button" class="${E2.arvore ? '' : 'on'}" data-cx-arvore="0">Todas</button>${usadas.map((s) => `<button type="button" class="${E2.arvore === s.id ? 'on' : ''}" data-cx-arvore="${s.id}" title="${esc(s.nome)}" aria-label="${esc(s.nome)}">${img(s.icone, s.nome)}</button>`).join('')}</div><span class="espaco"></span><span>${E2.paginas.length} / ${E2.max}</span><button type="button" class="bt" data-cx-nova-runa>Criar nova</button></div>
      <div class="cx-paginas">${E2.paginas.map((p) => `<div class="cx-pagina ${p.atual ? 'sel' : ''}" data-pagina="${p.id}"><b>${esc(p.nome)}</b><div>${iconePerk(p.perks[0])}<span class="cx-estilo">${img(E2.estilos.find((s) => s.id === p.sub)?.icone, '')}</span></div>
        <div class="cx-botoes"><button type="button" class="bt pequeno" data-cx-usar="${p.id}" ${p.atual ? 'disabled' : ''}>${p.atual ? 'Em uso' : 'Usar'}</button><button type="button" class="bt pequeno fantasma" data-cx-editar-runa="${p.id}">Editar</button><button type="button" class="bt pequeno fantasma" data-cx-apagar-runa="${p.id}">Apagar</button></div></div>`).join('') || '<p class="suave">Você ainda não tem páginas.</p>'}</div>`
  }
  // ---------- itens (arsenais) ----------
  async function abrirArsenais(v) {
    const d = await api.get('/api/colecao/arsenais')
    if (!vivo(v)) return
    E2 = { ...d, busca: '', importando: false }
    pintarArsenais()
  }
  const itemDe = (id) => E2.itens.find((i) => String(i.id) === String(id))
  async function editarArsenal(conjunto) {
    const v = vez
    try { await carregarParte('arsenal') } catch (e) { return aviso(e.message, 'erro') }
    if (!vivo(v)) return
    const caixa = document.createElement('div')
    caixa.addEventListener('click', (e) => e.stopPropagation())
    alvo.replaceChildren(caixa)
    window.EditorArsenal.abrir(caixa, E2.itens, conjunto, (mudou) => { if (vivo(v)) mudou ? abrirArsenais(v) : pintarArsenais() })
  }
  function linhasArsenal() {
    const b = normal(E2.busca), l = E2.conjuntos.filter((c) => !b || normal(c.nome).includes(b))
    return l.map((c) => `<li><b>${esc(c.nome)}</b><span class="cx-campeoes">${c.campeoes.map((id) => avatarCampeao(id, 'peq')).join('') || '<small class="suave">Todos</small>'}</span>
      <small class="suave">${esc(c.mapas.map((m) => MAPAS.find(([k]) => k === m)?.[1] || '').filter(Boolean).join(', ') || 'Todos os mapas')}</small>
      <span class="cx-botoes"><button type="button" class="bt pequeno" data-cx-editar-set="${esc(c.uid)}">Editar</button><button type="button" class="bt pequeno fantasma" data-cx-duplicar="${esc(c.uid)}">Duplicar</button><button type="button" class="bt pequeno fantasma" data-cx-exportar="${esc(c.uid)}">Exportar</button><button type="button" class="bt pequeno fantasma" data-cx-apagar-set="${esc(c.uid)}">Apagar</button></span></li>`).join('') || '<li class="suave">Nenhum arsenal.</li>'
  }
  function pintarArsenais() {
    alvo.innerHTML = `<div class="cx-topo"><button type="button" class="bt pequeno" data-cx-novo-set>Criar novo</button><button type="button" class="bt pequeno fantasma" data-cx-importar>Importar</button>
        <input class="busca cx-busca-set" type="search" placeholder="Buscar arsenais" aria-label="Buscar arsenais" autocomplete="off" value="${esc(E2.busca)}"></div>
      ${E2.importando ? '<div class="cx-editor"><textarea class="busca" data-cx-texto rows="5" placeholder="Cole aqui o arsenal exportado" aria-label="Arsenal exportado"></textarea><div class="cx-botoes"><button type="button" class="bt primario pequeno" data-cx-confirmar-importar>Importar</button></div></div>' : ''}
      <ul class="cx-conjuntos">${linhasArsenal()}</ul>`
  }
  async function criarConjuntos(conjuntos, ok) {
    const v = vez
    if (await enviar('/api/colecao/criarArsenal', { conjuntos }, ok) && vivo(v)) abrirArsenais(v)
  }
  const exportado = (c) => ({ title: c.nome, associatedChampions: c.campeoes, associatedMaps: c.mapas, blocks: c.blocos })
  async function exportar(uid) {
    const c = E2.conjuntos.find((x) => x.uid === uid)
    if (!c) return
    try { await navigator.clipboard.writeText(JSON.stringify(exportado(c))); aviso('Arsenal copiado. É só colar onde quiser.', 'ok') } catch { aviso('Não consegui copiar.', 'erro') }
  }

  // ---------- abrir e cliques ----------
  async function abrir(chave, onde) {
    const v = ++vez
    alvo = onde; aba = chave; E2 = {}
    alvo.innerHTML = '<p class="suave">Carregando…</p>'
    try {
      if (chave === 'feiticos') await abrirFeiticos(v)
      else if (chave === 'runas') await abrirRunas(v)
      else if (chave === 'itens') await abrirArsenais(v)
      else await abrirLista(chave, v)
    } catch {
      if (vivo(v)) alvo.innerHTML = '<p class="suave">Não consegui carregar agora. <button type="button" class="bt pequeno" data-cx-tentar>Tentar de novo</button></p>'
    }
  }
  function soltar() { vez++; alvo = null; E2 = {} }

  async function clique(e) {
    const t = e.target.closest('button'), d = t?.dataset
    if (!t || !alvo?.contains(t)) return
    if ('cxTentar' in d) return abrir(aba, alvo)
    if ('cxMais' in d) { E2.quantos += POR_VEZ; return pintarGrade() }
    if (d.cxLugar) { E2.lugar = E2.lugar === d.cxLugar ? '' : d.cxLugar; return pintarLista() }
    if (d.cxItem) return escolher(Number(d.cxItem))
    if ('cxEsvaziar' in d) return escolher(0)
    if (d.cxFeitico) { E2.sel = Number(d.cxFeitico); return pintarFeiticos() }
    if ('cxNovaRuna' in d) {
      if (E2.paginas.length >= E2.max) return aviso('Você já usou todas as páginas. Apague uma antes.')
      return editarRunas(null)
    }
    if (d.cxArvore) { E2.arvore = Number(d.cxArvore); return pintarRunas() }
    if (d.cxEditarRuna) return editarRunas(E2.paginas.find((p) => p.id === Number(d.cxEditarRuna)))
    const v = vez
    if (d.cxUsar) { if (await enviar('/api/colecao/usarRuna', { id: Number(d.cxUsar) }, 'Página em uso.') && vivo(v)) abrirRunas(v); return }
    if (d.cxApagarRuna) { if (confirmado(t) && await enviar('/api/colecao/apagarRuna', { id: Number(d.cxApagarRuna) }, 'Página apagada.') && vivo(v)) abrirRunas(v); return }
    if ('cxNovoSet' in d) return editarArsenal(null)
    if (d.cxEditarSet) return editarArsenal(E2.conjuntos.find((x) => x.uid === d.cxEditarSet))
    if (d.cxDuplicar) { const c = E2.conjuntos.find((x) => x.uid === d.cxDuplicar); return c && criarConjuntos([{ ...exportado(c), title: (c.nome + ' (cópia)').slice(0, 75) }], 'Arsenal duplicado.') }
    if ('cxImportar' in d) { E2.importando = !E2.importando; return pintarArsenais() }
    if ('cxConfirmarImportar' in d) {
      let c
      try { c = JSON.parse(alvo.querySelector('[data-cx-texto]').value) } catch { return aviso('Esse texto não é um arsenal exportado.', 'erro') }
      return criarConjuntos(Array.isArray(c) ? c : c.itemSets || [c], 'Arsenal importado.')
    }
    if (d.cxExportar) return exportar(d.cxExportar)
    if (d.cxApagarSet) { if (confirmado(t) && await enviar('/api/colecao/apagarArsenal', { uid: d.cxApagarSet }, 'Arsenal apagado.') && vivo(v)) abrirArsenais(v) }
  }
  function digitou(e) {
    const t = e.target
    if (!alvo?.contains(t)) return
    if (t.matches('.cx-busca')) { E2.busca = t.value; E2.quantos = POR_VEZ; pintarGrade() }
    else if (t.matches('.cx-busca-set')) { E2.busca = t.value; alvo.querySelector('.cx-conjuntos').innerHTML = linhasArsenal() }
    else if (t.matches('[data-cx-busca-runa]')) { E2.buscaRuna = t.value; filtrarRunas() }
  }
  function mudou(e) {
    const t = e.target
    if (!alvo?.contains(t)) return
    if (t.matches('[data-cx-todos]')) { E2.todos = !!t.value; E2.quantos = POR_VEZ; pintarGrade() }
    else if (t.matches('[data-cx-ordem]')) { E2.ordem = t.value; E2.quantos = POR_VEZ; pintarGrade() }
    else if (t.matches('[data-cx-modo]')) { E2.modo = t.value; E2.ordem = ORDENS[t.value][0][0]; E2.quantos = POR_VEZ; pintarLista(); alvo.querySelector('[data-cx-modo]').focus() }
    else if (t.matches('[data-cx-desab]')) { E2.todos = t.checked; E2.quantos = POR_VEZ; pintarGrade() }
  }
  document.addEventListener('click', clique)
  document.addEventListener('input', digitou)
  document.addEventListener('change', mudou)
  window.ColecaoAbas = { abrir, soltar }
})()
