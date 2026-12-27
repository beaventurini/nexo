// Nexo — organização: salvar sozinho, arrastar para ordenar, escolher/banir, honra, pastas de amigos
// e a janela única de Configurações. Usa as funções e o estado `E` do app.js.
'use strict'

// ---------- 1. Salvar sozinho ----------
// montar() devolve { corpo, nota }: o corpo vai para /api/config; a nota aparece no lugar de "Salvo".
function criarSalvador(idStatus, montar) {
  let espera = 0, fila = Promise.resolve()
  const dizer = (txt, erro) => { const s = $(idStatus); s.textContent = txt; s.classList.toggle('perigo-texto', !!erro) }
  function enviar() {
    espera = 0
    const { corpo, nota } = montar()
    dizer('Salvando…')
    fila = fila.then(async () => {
      try {
        const r = await api.post('/api/config', corpo)
        E.config = r && typeof r === 'object' && 'aceiteAutomatico' in r ? r : { ...(E.config || {}), ...JSON.parse(JSON.stringify(corpo)) }
        renderConfig()
        if (!espera) dizer(nota || 'Salvo ✓')
      } catch (e) { dizer('Não consegui salvar. ' + String(e.message || 'Tente de novo.'), true) }
    })
  }
  return () => { clearTimeout(espera); espera = setTimeout(enviar, 350) }
}

// ---------- 2. Arrastar para ordenar (mouse ou setas do teclado na alça) ----------
let arrasto = null
const alcaOrdem = nome => `<button class="alca" data-alca title="Arraste para mudar a ordem (ou use as setas ↑ ↓)" aria-label="Mudar a posição de ${esc(nome)}">⠿</button>`
function ordenavel(id, aoMover) {
  const ul = $(id)
  const linha = e => e.target.closest?.('li[data-i]')
  const limpar = () => { for (const x of ul.querySelectorAll('.antes, .depois')) x.classList.remove('antes', 'depois') }
  const depoisDe = (li, y) => { const r = li.getBoundingClientRect(); return y > r.top + r.height / 2 }
  ul.addEventListener('dragstart', e => {
    const li = linha(e)
    if (!li) return
    arrasto = { ul, i: Number(li.dataset.i) }
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', '')
    li.classList.add('arrastando')
  })
  ul.addEventListener('dragover', e => {
    if (arrasto?.ul !== ul) return
    e.preventDefault()
    limpar()
    const li = linha(e)
    if (li) li.classList.add(depoisDe(li, e.clientY) ? 'depois' : 'antes')
  })
  ul.addEventListener('drop', e => {
    if (arrasto?.ul !== ul) return
    e.preventDefault()
    const li = linha(e), de = arrasto.i
    let para = li ? Number(li.dataset.i) + (depoisDe(li, e.clientY) ? 1 : 0) : ul.querySelectorAll('li[data-i]').length
    if (para > de) para--
    arrasto = null
    limpar()
    if (para !== de) aoMover(de, para)
  })
  ul.addEventListener('dragend', () => { arrasto = null; limpar(); ul.querySelector('.arrastando')?.classList.remove('arrastando') })
  ul.addEventListener('keydown', e => {
    if (!e.target.matches('[data-alca]') || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const de = Number(linha(e).dataset.i), para = de + (e.key === 'ArrowUp' ? -1 : 1)
    if (para < 0 || para >= ul.querySelectorAll('li[data-i]').length) return
    aoMover(de, para)
    ul.querySelector(`li[data-i="${para}"] [data-alca]`)?.focus()
  })
}
const mover = (lista, de, para) => lista.splice(para, 0, ...lista.splice(de, 1))

// ---------- 3. Escolher e banir sozinho ----------
// config.prioridade = { ativo, bans:[até 3], picks:[até 10], rotas:{picks,bans}, segundos }

const PRIO_MAX = { bans: 3, picks: 10 }
const PRIO_ROTAS = [['TOP', 'Topo'], ['JUNGLE', 'Selva'], ['MIDDLE', 'Meio'], ['BOTTOM', 'Atirador'], ['UTILITY', 'Suporte']]
let prio = null, prioAlvo = 'picks', prioAberto = 0 // campeão com as rotas abertas
const nomePrio = id => id === BRAVURA_ID ? 'Bravura' : nomeCampeao(id)
const prioVazia = () => !prio.picks.length && !prio.bans.length
const salvarPrio = criarSalvador('prioStatus', () => ({
  corpo: { prioridade: JSON.parse(JSON.stringify(prio)) },
  nota: prioVazia() ? 'Adicione um campeão para poder ligar.' : '',
}))
function mudouPrio() {
  if (prioVazia()) prio.ativo = false // lista vazia não tem o que fazer sozinha
  renderPrioridade(); salvarPrio()
}
function abrirPrioridade() {
  prio = JSON.parse(JSON.stringify({ ativo: false, bans: [], picks: [], segundos: 5, ...(E.config?.prioridade || {}) }))
  prio.rotas = { picks: {}, bans: {}, ...(prio.rotas || {}) }
  prioAberto = 0
  $('buscaPrio').value = ''
  $('prioStatus').textContent = ''
  renderPrioridade()
}
function renderPrioridade() {
  if (!prio) return
  $('prioAtivo').checked = !!prio.ativo
  $('prioAtivo').disabled = prioVazia()
  $('prioLigado').textContent = prio.ativo ? 'Ligado' : 'Desligado'
  $('prioSegundos').value = String(prio.segundos || 5)
  for (const b of document.querySelectorAll('[data-prio-alvo]')) {
    const k = b.dataset.prioAlvo, on = k === prioAlvo
    b.classList.toggle('ativa', on); b.setAttribute('aria-selected', on)
    b.querySelector('.qtd').textContent = `${prio[k].length}/${PRIO_MAX[k]}`
  }
  const ids = prio[prioAlvo], ban = prioAlvo === 'bans'
  $('prioDica').textContent = ban ? 'Na sua vez de banir, vai o primeiro que ainda estiver livre.' : 'Na sua vez de escolher, vai o primeiro que ainda estiver livre.'
  $('prioLista').innerHTML = ids.map((id, i) => {
    const r = prio.rotas[prioAlvo][id] || [], aberto = prioAberto === id
    const resumo = r.length ? PRIO_ROTAS.filter(([v]) => r.includes(v)).map(x => x[1]).join(', ') : 'Qualquer rota'
    return `<li draggable="true" data-i="${i}">${alcaOrdem(nomePrio(id))}<span class="num">${i + 1}</span>
      ${id === BRAVURA_ID ? '<span class="avatar bravura-av">?</span>' : avatarCampeao(id)}
      <span class="nm"><b>${esc(nomePrio(id))}</b>${id === BRAVURA_ID ? '<small>Só na Arena da Bravura</small>'
        : `<button class="rotas-bt" data-prio-abrir="${id}" aria-expanded="${aberto}" title="Mudar em quais rotas ele vale">${esc(resumo)} <span aria-hidden="true">${aberto ? '▴' : '▾'}</span></button>`}</span>
      <button class="bt-x" data-prio-tirar="${i}" title="Tirar da lista" aria-label="Tirar ${esc(nomePrio(id))}">✕</button>
      ${aberto ? `<div class="rotas-chips" role="group" aria-label="Rotas de ${esc(nomePrio(id))}"><button class="chip ${r.length ? '' : 'ativo'}" data-prio-rota="" aria-pressed="${!r.length}">Qualquer</button>${
        PRIO_ROTAS.map(([v, t]) => `<button class="chip ${r.includes(v) ? 'ativo' : ''}" data-prio-rota="${v}" aria-pressed="${r.includes(v)}">${t}</button>`).join('')}</div>` : ''}</li>`
  }).join('') || `<li class="vazio">Clique nos campeões ao lado para ${ban ? 'montar seus bans' : 'montar sua lista'}.</li>`
  renderGradePrio()
}
function renderGradePrio() {
  const b = normal($('buscaPrio').value), usados = new Set(prio[prioAlvo])
  const lista = E.campeoes.filter(c => c.id < 10000 && (!b || normal(c.nome).includes(b)))
    .sort((x, y) => (b ? normal(y.nome).startsWith(b) - normal(x.nome).startsWith(b) : 0) || x.nome.localeCompare(y.nome))
  const item = (id, nome, img, dica) => `<button class="camp ${usados.has(id) ? 'na-lista' : ''}" data-prio-add="${id}" aria-pressed="${usados.has(id)}" title="${esc(usados.has(id) ? nome + ': clique para tirar' : dica || nome)}">${img}<span>${esc(nome)}</span></button>`
  const html = (prioAlvo === 'picks' && (!b || normal('bravura surpresa').includes(b)) ? item(BRAVURA_ID, 'Bravura', '<span class="avatar bravura-av">?</span>', 'O jogo sorteia o campeão. Só vale na Arena da Bravura.') : '')
    + lista.map(c => item(c.id, c.nome, avatar(c.icone || caminhoCampeao(c.id), c.nome))).join('')
  $('gradePrio').innerHTML = html || `<div class="vazio-grade">Nenhum campeão com "${esc($('buscaPrio').value)}".</div>`
}
$('buscaPrio').addEventListener('input', () => prio && renderGradePrio())
$('prioAtivo').addEventListener('change', e => { prio.ativo = e.target.checked; mudouPrio() })
$('prioSegundos').addEventListener('change', e => { prio.segundos = Number(e.target.value); mudouPrio() })
ordenavel('prioLista', (de, para) => { mover(prio[prioAlvo], de, para); mudouPrio() })
$('dlgPrioridade').addEventListener('click', e => {
  const t = e.target.closest('button')
  if (!t || !prio) return
  const lista = prio[prioAlvo], rotas = prio.rotas[prioAlvo], d = t.dataset
  const tirar = i => { delete rotas[lista.splice(i, 1)[0]]; mudouPrio() }
  if (d.prioAlvo) { prioAlvo = d.prioAlvo; prioAberto = 0; renderPrioridade() }
  else if (d.prioAdd) {
    const id = Number(d.prioAdd), topo = $('gradePrio').scrollTop, i = lista.indexOf(id)
    if (i >= 0) tirar(i)
    else if (lista.length >= PRIO_MAX[prioAlvo]) { $('prioStatus').textContent = `A lista vai até ${PRIO_MAX[prioAlvo]}. Tire um antes de pôr outro.`; return }
    else { lista.push(id); mudouPrio(); $('prioLista').lastElementChild.scrollIntoView({ block: 'nearest' }) }
    $('gradePrio').scrollTop = topo
    $('gradePrio').querySelector(`[data-prio-add="${id}"]`)?.focus({ preventScroll: true })
  } else if (d.prioTirar) tirar(Number(d.prioTirar))
  else if (d.prioAbrir) {
    const id = Number(d.prioAbrir); prioAberto = prioAberto === id ? 0 : id; renderPrioridade()
    $('prioLista').querySelector(`[data-prio-abrir="${id}"]`)?.focus()
  } else if (d.prioRota !== undefined) {
    const v = d.prioRota, tem = rotas[prioAberto] || []
    // todas marcadas = qualquer rota (igual ao que o servidor salva)
    const novas = !v ? [] : PRIO_ROTAS.map(x => x[0]).filter(x => (x === v) !== tem.includes(x))
    if (novas.length && novas.length < PRIO_ROTAS.length) rotas[prioAberto] = novas; else delete rotas[prioAberto]
    mudouPrio()
    $('prioLista').querySelector(`[data-prio-rota="${v}"]`)?.focus()
  }
})

// ---------- 4. Honrar no pós-jogo ----------
const HONRA_MAX = 20
let honraModo = 'manual', ordemHonra = []
const salvarHonra = criarSalvador('honraStatus', () => {
  const semNinguem = honraModo === 'amigos' && !ordemHonra.length
  return { corpo: { modoHonra: semNinguem ? 'manual' : honraModo, amigosHonra: ordemHonra }, nota: semNinguem ? 'Adicione alguém. Enquanto isso, você escolhe depois da partida.' : '' }
})
const amigoPorId = id => (E.amigos || []).find(a => a.puuid === id)
const nomeCurto = a => String(a?.nome || '').split('#')[0]
// seções para adicionar: favoritos, cada pasta e o resto
function gruposDeAmigos() {
  const todos = (E.amigos || []).filter(a => a.puuid && a.nome).sort((a, b) => a.nome.localeCompare(b.nome))
  const g = [{ id: 'fav', nome: 'Favoritos', amigos: todos.filter(a => amigosFav.has(a.puuid)) },
    ...pastas.map(p => ({ id: p.id, nome: p.nome, amigos: todos.filter(a => p.membros.includes(a.puuid)) }))]
  const soltos = todos.filter(a => !amigosFav.has(a.puuid) && !pastaDe(a.puuid))
  return [...g, { id: 'outros', nome: 'Outros amigos', amigos: soltos }].filter(x => x.amigos.length)
}
function abrirHonra() {
  honraModo = E.config?.modoHonra || 'manual'
  ordemHonra = [...(E.config?.amigosHonra || [])]
  $('honraStatus').textContent = ''
  renderHonra()
}
function renderHonra() {
  for (const r of document.querySelectorAll('[name=modoHonra]')) r.checked = r.value === honraModo
  $('honraAmigos').hidden = honraModo !== 'amigos'
  if (honraModo !== 'amigos') return
  $('honraLista').innerHTML = ordemHonra.map((id, i) => {
    const nome = nomeCurto(amigoPorId(id)) || 'Amigo fora da lista'
    return `<li draggable="true" data-i="${i}">${alcaOrdem(nome)}<span class="num">${i + 1}</span><span class="nm"><b>${esc(nome)}</b></span>
      <button class="bt-x" data-honra-tirar="${i}" title="Tirar da ordem" aria-label="Tirar ${esc(nome)}">✕</button></li>`
  }).join('') || '<li class="vazio">Adicione amigos ao lado. Depois arraste para mudar a ordem.</li>'
  const topo = $('honraOpcoes').scrollTop
  $('honraOpcoes').innerHTML = gruposDeAmigos().map(g => {
    const faltam = g.amigos.filter(a => !ordemHonra.includes(a.puuid)).length
    return `<section><div class="grupo-cab"><b>${esc(g.nome)}</b><button class="bt pequeno fantasma" data-honra-grupo="${esc(g.id)}" ${faltam ? '' : 'disabled'}>${faltam ? 'Adicionar todos' : 'Todos na lista'}</button></div>${
      g.amigos.map(a => { const tem = ordemHonra.includes(a.puuid); return `<button class="linha-add ${tem ? 'na-lista' : ''}" data-honra-add="${esc(a.puuid)}" aria-pressed="${tem}"><span>${esc(nomeCurto(a))}</span><span aria-hidden="true">${tem ? '✓' : '+'}</span></button>` }).join('')}</section>`
  }).join('') || '<p class="suave">Seus amigos aparecem aqui quando o LoL conectar.</p>'
  $('honraOpcoes').scrollTop = topo
}
const mudouHonra = () => { renderHonra(); salvarHonra() }
ordenavel('honraLista', (de, para) => { mover(ordemHonra, de, para); mudouHonra() })
$('dlgHonra').addEventListener('change', e => { if (e.target.name === 'modoHonra') { honraModo = e.target.value; mudouHonra() } })
$('dlgHonra').addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset
  if (!d) return
  if (d.honraTirar) { ordemHonra.splice(Number(d.honraTirar), 1); return mudouHonra() }
  const novos = d.honraAdd ? [d.honraAdd] : d.honraGrupo ? gruposDeAmigos().find(g => g.id === d.honraGrupo)?.amigos.map(a => a.puuid) || [] : []
  if (!novos.length) return
  if (d.honraAdd && ordemHonra.includes(d.honraAdd)) { ordemHonra = ordemHonra.filter(x => x !== d.honraAdd); return mudouHonra() }
  const entram = novos.filter(x => !ordemHonra.includes(x)), cabem = entram.slice(0, HONRA_MAX - ordemHonra.length)
  ordemHonra.push(...cabem)
  mudouHonra()
  if (cabem.length < entram.length) aviso(`A ordem vai até ${HONRA_MAX} amigos. ${entram.length - cabem.length} ficaram de fora.`, 'erro')
})

// ---------- 5. Pastas de amigos (ficam só neste PC, como os favoritos) ----------
let pastaEditando = null
function abrirPasta(id, jaMarcado) {
  pastaEditando = pastas.find(p => p.id === id) || null
  $('pastaTitulo').textContent = pastaEditando ? 'Editar pasta' : 'Nova pasta'
  $('pastaNome').value = pastaEditando?.nome || ''
  $('btPastaSalvar').textContent = pastaEditando ? 'Salvar' : 'Criar pasta'
  $('btPastaApagar').hidden = !pastaEditando
  $('pastaErro').textContent = ''
  const dentro = new Set(pastaEditando ? pastaEditando.membros : jaMarcado ? [jaMarcado] : [])
  $('pastaAmigos').innerHTML = (E.amigos || []).filter(a => a.puuid).sort((a, b) => a.nome.localeCompare(b.nome)).map(a => {
    const outra = pastaDe(a.puuid)
    return `<label class="linha-add"><span><input type="checkbox" value="${esc(a.puuid)}" ${dentro.has(a.puuid) ? 'checked' : ''}> ${esc(nomeCurto(a))}</span>${outra && outra !== pastaEditando ? `<small class="suave">está em ${esc(outra.nome)}</small>` : ''}</label>`
  }).join('') || '<p class="suave">Seus amigos aparecem aqui quando o LoL conectar.</p>'
  $('dlgPasta').showModal()
  $('pastaNome').focus()
}
$('pastaNome').addEventListener('input', () => { $('pastaErro').textContent = '' })
$('formPasta').addEventListener('submit', e => {
  e.preventDefault()
  const nome = $('pastaNome').value.trim()
  if (!nome) { $('pastaErro').textContent = 'Dê um nome para a pasta.'; $('pastaNome').focus(); return }
  if (pastas.some(p => p !== pastaEditando && normal(p.nome) === normal(nome))) { $('pastaErro').textContent = 'Já existe uma pasta com esse nome.'; $('pastaNome').focus(); return }
  const naTela = [...$('pastaAmigos').querySelectorAll('input')], membros = naTela.filter(x => x.checked).map(x => x.value)
  // quem não está na lista agora (amigo que o LoL ainda não mandou) continua na pasta
  const fora = (pastaEditando?.membros || []).filter(id => !naTela.some(x => x.value === id))
  for (const p of pastas) p.membros = p.membros.filter(id => !membros.includes(id)) // cada amigo fica numa pasta só
  if (pastaEditando) { pastaEditando.nome = nome; pastaEditando.membros = [...membros, ...fora] }
  else pastas.push({ id: 'p' + Date.now().toString(36), nome, membros })
  salvarPastas()
  $('dlgPasta').close()
})
$('btPastaApagar').addEventListener('click', () => {
  pastas.splice(pastas.indexOf(pastaEditando), 1)
  salvarPastas()
  $('dlgPasta').close()
  aviso('Pasta apagada. Seus amigos continuam na lista.', 'ok')
})
// menu ⋯ (e botão direito) de cada amigo: menuDireito.js chama isto
window.itensPastaAmigo = a => {
  const fav = amigosFav.has(a.puuid), atual = pastaDe(a.puuid)
  return [
    [fav ? 'Tirar dos favoritos' : '★ Favoritar', () => { fav ? amigosFav.delete(a.puuid) : amigosFav.add(a.puuid); salvarPref('amigosFav', [...amigosFav].join(',')); renderAmigos() }],
    ...pastas.filter(p => p !== atual).map(p => ['Mover para ' + p.nome, () => porNaPasta(a.puuid, p.id)]),
    ...(atual ? [['Tirar de ' + atual.nome, () => porNaPasta(a.puuid, null)]] : []),
    ['Nova pasta com este amigo…', () => abrirPasta(null, a.puuid)],
  ]
}
$('btNovaPasta').addEventListener('click', () => abrirPasta())
$('amigosLista').addEventListener('click', e => {
  const t = e.target.closest('button')
  if (!t) return
  if (t.dataset.pastaEditar) abrirPasta(t.dataset.pastaEditar)
  else if (t.dataset.grupoAbrir) {
    const k = t.dataset.grupoAbrir
    if (gruposFechados.has(k)) gruposFechados.delete(k); else gruposFechados.add(k)
    salvarPref('gruposFechados', [...gruposFechados].join(','))
    renderAmigos()
    $('amigosLista').querySelector(`[data-grupo-abrir="${CSS.escape(k)}"]`)?.focus()
  }
})
// arrastar um amigo para uma pasta (ou para Favoritos / Outros)
$('amigosLista').addEventListener('dragstart', e => {
  const li = e.target.closest?.('li[data-amigo]')
  if (!li) return
  amigoArrastado = li.dataset.amigo
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', '')
  $('amigosLista').classList.add('soltando')
})
const alvoGrupo = e => amigoArrastado && e.target.closest?.('[data-grupo]')?.dataset.grupo
const marcarGrupo = k => { for (const li of $('amigosLista').children) li.classList.toggle('alvo', !!k && li.dataset.grupo === k) }
$('amigosLista').addEventListener('dragover', e => { const k = alvoGrupo(e); marcarGrupo(k); if (k) e.preventDefault() })
$('amigosLista').addEventListener('drop', e => {
  const k = alvoGrupo(e), id = amigoArrastado
  if (!k) return
  e.preventDefault()
  amigoArrastado = null
  if (k === 'fav') { amigosFav.add(id); salvarPref('amigosFav', [...amigosFav].join(',')); renderAmigos() }
  else porNaPasta(id, k === 'outros' ? null : k)
})
$('amigosLista').addEventListener('dragend', () => { amigoArrastado = null; marcarGrupo(null); $('amigosLista').classList.remove('soltando'); renderAmigos() })

// ---------- 6. Configurações numa janela só: menu à esquerda, conteúdo à direita ----------
const CFG = [['Na partida', [['dlgFavoritos', 'Campeões favoritos'], ['dlgChat', 'Mensagens prontas']]], // escolher/banir e honra abrem pelas Opções
  ['No LoL', [['dlgLol', 'Opções do LoL'], ['dlgAtalhos', 'Atalhos do jogo'], ['dlgPrivacidade', 'Privacidade']]],
  ['No aplicativo', [['dlgAmigosCfg', 'Amigos'], ['dlgAparencia', 'Aparência'], ['dlgAvisos', 'Avisos'], ['dlgClient', 'Janelas e inicialização']]]]
for (const [id, nome] of [['dlgLol', 'Opções do LoL'], ['dlgAtalhos', 'Atalhos do jogo']]) { // o conteúdo vem de configLol.js, só ao abrir
  const d = document.createElement('dialog')
  d.id = id; d.className = 'dlg grande'
  d.innerHTML = `<div class="dlg-cabeca"><h2>${nome}</h2><button class="bt pequeno fantasma" data-fechar>Fechar</button></div><div data-cl-corpo></div>`
  document.body.append(d)
}
for (const g of CFG) g[1] = g[1].filter(([k]) => $(k)) // só entra o que existe na página
const CFG_IDS = CFG.flatMap(g => g[1].map(x => x[0]))
for (const id of CFG_IDS) {
  const d = $(id), corpo = document.createElement('div')
  corpo.className = 'cfg-corpo'
  corpo.append(...d.childNodes)
  d.classList.add('cfg')
  d.classList.remove('grande', 'pequeno')
  d.innerHTML = `<nav class="cfg-menu" aria-label="Configurações"><strong>Configurações</strong>${CFG.map(([tit, itens]) => `<span class="mini suave">${tit}</span>${
    itens.map(([k, nome]) => `<button data-cfg="${k}" ${k === id ? 'aria-current="page"' : ''}>${nome}</button>`).join('')}`).join('')}</nav>`
  d.append(corpo)
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cfg]')
  if (!b) return
  const antes = b.closest('dialog')
  if (antes.id === b.dataset.cfg) return
  abrirJanela(b.dataset.cfg) // abre a nova antes de fechar a outra: não pisca
  antes.close()
  $(b.dataset.cfg).querySelector('[aria-current]').focus()
})
if (!$('menuConfig')) $('btAparencia').addEventListener('click', () => abrirJanela(CFG_IDS.includes(lerPref('cfgAberta', '')) ? lerPref('cfgAberta', '') : 'dlgAparencia'))
