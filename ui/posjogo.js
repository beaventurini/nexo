// Nexo — pós-jogo completo (tabela de estatísticas) + histórico de partidas.
// Formato (proposto em docs/pedidos.md): o evento `fimDeJogo` e GET /api/historico/<gameId> trazem
//   {gameId, modo, fila, data, duracaoSegundos, vitoria, colocacao, campeaoId, ...,
//    times: [{id, vitoria, colocacao, rodadasVencidas, jogadores: [{nome, souEu, campeaoId, nivel, abates, mortes,
//      assistencias, danoCampeoes, danoRecebido, danoMitigado, cura, escudos, ouro, farm,
//      itens: [{id, nome, icone}], aumentos: [{id, nome, icone}]}]}]}
// GET /api/historico -> [{gameId, modo, fila, data, duracaoSegundos, campeaoId, vitoria, colocacao, abates, mortes, assistencias}]
'use strict'

const pj = { ord: null, desc: true, juntar: false, historico: null, carregandoHist: false, histFalhas: 0, histProxima: 0, histConectado: false, ultimaFase: null }

// números: inteiros com ponto; a partir de 10 mil vira "12,3 mil" (o número exato fica na dica)
const fmtN = n => n == null ? '–' : n >= 10000 ? (n / 1000).toFixed(1).replace('.', ',') + ' mil' : Number(n).toLocaleString('pt-BR')
const kdaRazao = j => ((j.abates || 0) + (j.assistencias || 0)) / Math.max(1, j.mortes || 0)

// colunas da tabela. `arena`: true = só na Arena, false = só fora dela. `simples`: aparece no modo simples
const COLUNAS = [
  { k: 'kda', rot: 'A / M / A', dica: 'Abates / Mortes / Assistências (ordena pela média)', val: kdaRazao,
    txt: j => `${j.abates ?? 0} / ${j.mortes ?? 0} / ${j.assistencias ?? 0}`, simples: true },
  { k: 'danoCampeoes', rot: 'Dano', dica: 'Dano total causado a campeões', barra: true, simples: true },
  { k: 'danoRecebido', rot: 'Recebido', dica: 'Dano total recebido' },
  { k: 'danoMitigado', rot: 'Mitigado', dica: 'Dano que você segurou (armadura, resistência, escudos próprios)' },
  { k: 'cura', rot: 'Cura', dica: 'Cura total (em você e nos aliados)' },
  { k: 'escudos', rot: 'Escudos', dica: 'Escudos dados em aliados' },
  { k: 'ouro', rot: 'Ouro', dica: 'Ouro ganho', simples: true },
  { k: 'farm', rot: 'Farm', dica: 'Tropas e monstros abatidos', arena: false },
]

function dadosPartida() { return E.partidaAberta || E.fimDeJogo }
const ehArenaPJ = p => p && (p.modo === 'CHERRY' || p.modo === 'ARENA' || p.colocacao != null)

// pedido 19/12: o pós-jogo detalhado é uma chave própria nas Opções (padrão: simplificado), não depende do Modo
const posDetalhado = () => lerPref('posDetalhado', '') === '1'
function colunasVisiveis(p) {
  const arena = ehArenaPJ(p)
  const todos = (p.times || []).flatMap(t => t.jogadores || [])
  return COLUNAS.filter(c => (c.arena == null || c.arena === arena) && (posDetalhado() || c.simples) &&
    (c.k === 'kda' || todos.some(j => j[c.k] != null))) // coluna sem nenhum dado não aparece
}

function tituloPartida(p) {
  if (!p) return 'Partida terminada'
  if (p.colocacao) return p.colocacao + 'º lugar' + (p.colocacao === 1 ? '!' : '')
  if (p.vitoria === true) return 'Vitória!'
  if (p.vitoria === false) return 'Derrota'
  return 'Partida terminada'
}
function quando(data) {
  if (!data) return ''
  const t = new Date(data).getTime()
  if (!t) return ''
  const min = Math.round((agora() - t) / 60000)
  if (min < 60) return min <= 1 ? 'agora há pouco' : `há ${min} min`
  if (min < 60 * 24) return `há ${Math.round(min / 60)} h`
  const dias = Math.round(min / 60 / 24)
  return dias === 1 ? 'ontem' : `há ${dias} dias`
}
// nome da fila vindo do LoL (filaNome no histórico/fimDeJogo, ou a lista /api/filas); "Fila 3140" só em último caso
function nomeModo(p) {
  if (p.filaNome) return p.filaNome
  const achada = p.fila != null && E.filas.find(x => String(x.id) === String(p.fila))
  if (achada) return achada.nome
  if (ehArenaPJ(p)) return 'Arena'
  return (p.fila != null && nomeFila(p.fila)) || p.modo || ''
}

// ícone pequeno de item/aumento: objeto {id, nome, icone} ou só o número
function iconePeq(x, tipo) {
  if (!x) return `<span class="ico vazio"></span>`
  const o = typeof x === 'object' ? x : { id: x }
  if (!o.id) return `<span class="ico vazio"></span>`
  const nome = o.nome || (tipo === 'aumento' ? 'Aumento ' : 'Item ') + o.id
  const src = o.icone ? api.img(o.icone) : null
  return src ? `<span class="ico" title="${esc(nome)}"><img src="${esc(src)}" alt="" loading="lazy"></span>`
    : `<span class="ico sem" title="${esc(nome)}">${esc(iniciais(nome))}</span>`
}

// nome que abre o perfil (perfil.js); sem puuid (bot, nome oculto) é só texto
const nomePerfil = (j, nome) => j.puuid || j.souEu
  ? `<button class="link-perfil" data-ver-perfil="${j.souEu ? '' : esc(j.puuid)}" title="Ver perfil">${nomeComTag(nome)}</button>` : nomeComTag(nome)

function renderPosJogo() {
  renderHistorico()
  sincronizarHonra()
  const p = dadosPartida()
  const historico = !!E.partidaAberta
  document.body.classList.toggle('emPosJogo', !$('telaFim').hidden)
  $('btFecharPartida').hidden = !historico
  $('btJogarDeNovo').hidden = historico
  $('btVoltarInicio').hidden = historico
  renderVoltaSala()

  $('fimTitulo').textContent = tituloPartida(p)
  const partes = []
  if (p) {
    partes.push(nomeModo(p))
    if (p.duracaoSegundos) partes.push(mmss(p.duracaoSegundos))
    if (historico && p.data) partes.push(quando(p.data))
    if (p.reserva === 'historico') partes.push('dados do histórico')
    if (!p.times && p.campeaoId) partes.push('Você jogou de ' + nomeCampeao(p.campeaoId))
    if (!p.times && p.abates != null) partes.push(`${p.abates}/${p.mortes}/${p.assistencias}`)
  }
  $('fimTexto').textContent = partes.filter(Boolean).join(' · ')
  renderTabela(p)
}

// Contagem para voltar sozinho à sala. Fica à vista também com uma partida antiga aberta.
function renderVoltaSala() {
  const ate = E.voltaSala?.ate
  $('voltaSala').hidden = !ate || E.fase !== 'FimDeJogo'
  if (!ate) return
  const r = Math.max(0, Math.ceil((ate - agora()) / 1000))
  $('voltaSalaTexto').textContent = r ? 'Voltando para a sala em ' + (r < 60 ? r + ' s' : mmss(r)) : 'Voltando para a sala…'
}

// A votação pode chegar antes das estatísticas. Só o serviço define quem ainda pode receber voto.
let honraAtual = null
function sincronizarHonra() {
  if (E.fase !== 'FimDeJogo' || E.partidaAberta || !E.servidorOk || E.conexao !== 'conectado') {
    honraAtual = null
    $('pjHonra').hidden = true
    return
  }
  if (!honraAtual) {
    honraAtual = { inicio: agora(), revisao: 0 }
    return consultarHonra()
  } else if (honraAtual.votacao && !mesmaPartida(honraAtual.votacao)) {
    mostrarHonra(null)
  }
}
function mesmaPartida(v) {
  return v?.gameId && (!E.fimDeJogo?.gameId || String(v.gameId) === String(E.fimDeJogo.gameId))
}
async function consultarHonra() {
  const h = honraAtual
  if (!h || h.encerrada || h.consultando || h.enviando) return
  if (E.fimDeJogo?.aguardando) h.inicio = agora() // na Arena pode haver minutos de espera
  if (agora() - h.inicio > 90000) return mostrarHonra(null)
  const revisao = h.revisao
  h.consultando = true
  try {
    const v = await api.get('/api/honra')
    if (h === honraAtual && h.revisao === revisao) mostrarHonra(v)
  } catch {
    // Uma falha de leitura não impede ver o placar. Tenta novamente na próxima atualização.
  } finally { h.consultando = false }
}
function mostrarHonra(v) {
  const h = honraAtual
  const aberta = mesmaPartida(v) && v.restantes > 0 && Array.isArray(v.jogadores) && v.jogadores.length
  h.votacao = aberta ? v : null
  $('pjHonra').hidden = !aberta
  if (!aberta) return
  const grupo = (titulo, jogadores) => !jogadores.length ? '' :
    `<h3>${titulo}</h3><div class="pj-honraveis">` + jogadores.map(j => {
      const campeao = nomeCampeao(j.campeaoId)
      const nome = j.nome || campeao || 'Jogador'
      return `<button class="bt" data-honrar="${esc(j.puuid)}" title="Honrar ${esc(nome)}">
        ${avatarCampeao(j.campeaoId, 'peq')}<span>${esc(nome)}<small>${esc(campeao)}</small></span></button>`
    }).join('') + '</div>'
  const opcoes = $('pjHonraOpcoes')
  const html = grupo('Aliados', v.jogadores.filter(j => j.aliado)) + grupo('Adversários', v.jogadores.filter(j => !j.aliado))
  if (opcoes.dataset.html !== html) { opcoes.innerHTML = html; opcoes.dataset.html = html }
  $('pjHonraSaldo').textContent = v.restantes === 1 ? '1 voto disponível' : v.restantes + ' votos disponíveis'
}
$('pjHonraPular').addEventListener('click', () => {
  if (!honraAtual || honraAtual.enviando) return
  const gameId = honraAtual.votacao?.gameId
  if (gameId) api.post('/api/honra/concluir', { gameId }).catch(() => {
    aviso('O LoL não confirmou o encerramento da votação.', 'erro')
  })
  honraAtual.encerrada = true
  honraAtual.revisao++
  mostrarHonra(null)
})
$('pjHonraOpcoes').addEventListener('click', async e => {
  const puuid = e.target.closest('[data-honrar]')?.dataset.honrar
  const h = honraAtual
  if (!puuid || !h?.votacao || h.enviando || !h.votacao.jogadores.some(j => j.puuid === puuid)) return
  h.enviando = true
  h.revisao++ // uma consulta iniciada antes do clique não pode devolver alguém já honrado
  const botoes = $('pjHonra').querySelectorAll('button')
  for (const b of botoes) b.disabled = true
  try {
    const v = await api.post('/api/honra', { gameId: h.votacao.gameId, puuid })
    if (h !== honraAtual) return
    mostrarHonra(v)
    h.encerrada = !h.votacao
    aviso('Honra enviada.', 'ok')
  } catch (erro) {
    if (h === honraAtual) aviso(erro.message || 'Não consegui enviar a honra.', 'erro')
  } finally {
    h.enviando = false
    for (const b of botoes) b.disabled = false
  }
})

// nunca deixar a tabela vazia: enquanto os números não chegam, mostra a colocação e o aviso de espera
function renderEspera(box, p) {
  const col = p?.colocacao
  // v7: semDados = o LoL não liberou a tabela nem no histórico (desistiu depois de 10 min)
  if (p?.semDados) {
    const html = `<div class="pj-espera"><p>${col ? `Você ficou em ${col}º.` : 'Partida terminada.'}</p>
      <small class="suave">O jogo não liberou as estatísticas desta partida. Elas podem aparecer depois na aba "Histórico de partidas", na tela inicial.</small></div>`
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html }
    return
  }
  const txt = col
    ? `Você ficou em ${col}º. Esperando a partida acabar para todos…`
    : 'Esperando a partida acabar para todos…'
  const html = `<div class="pj-espera"><span class="giro" aria-hidden="true"></span><p>${esc(txt)}</p>
    <small class="suave">A tabela aparece aqui sozinha. Pode voltar ao início ou jogar de novo, se quiser.</small></div>`
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html }
}
function renderTabela(p) {
  const box = $('pjTabela')
  document.querySelector('.pj-opcoes').hidden = !p || !Array.isArray(p.times) || !p.times.length
  if (!p || !Array.isArray(p.times) || !p.times.length) return renderEspera(box, p)
  const arena = ehArenaPJ(p)
  // Arena: placar por equipe, como o pós-jogo do client (colocação, nome da equipe, A/M/A somado; aumentos, itens, A/M/A e dano)
  // a caixa "Comparar todos juntos" só aparece com o pós-game detalhado ligado: sem ela, a dica não manda marcá-la
  const detalhado = !!(typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('posDetalhado'))
  $('pjDica').textContent = arena && !pj.juntar
    ? (detalhado ? 'Equipes por colocação. Marque "Comparar todos juntos" para ver mais números e ordenar.'
      : 'Equipes por colocação. Para ver mais números e ordenar, ligue "Pós-game detalhado" nas Opções (Modo Completo).')
    : 'Clique no nome de uma coluna para ordenar. O maior número de cada coluna fica destacado.'
  if (arena && !pj.juntar) return renderPlacarArena(box, p)
  const cols = colunasVisiveis(p)
  const todos = p.times.flatMap(t => t.jogadores || [])
  const temItens = todos.some(j => (j.itens || []).length)
  const temAum = arena && todos.some(j => (j.aumentos || []).length)
  const valor = (c, j) => c.val ? c.val(j) : (j[c.k] ?? -1)
  // maior valor de cada coluna (entre todos os jogadores)
  const maior = {}
  for (const c of cols) maior[c.k] = Math.max(...todos.map(j => valor(c, j)))
  // ordem: por coluna clicada (maior primeiro por padrão); senão, a ordem do client
  const ordenar = js => {
    if (!pj.ord) return js
    const c = cols.find(x => x.k === pj.ord) || (pj.ord === 'nome' ? { val: j => j.nome || '' } : null)
    if (!c) return js
    return [...js].sort((a, b) => {
      const va = valor(c, a), vb = valor(c, b)
      const r = typeof va === 'string' ? va.localeCompare(vb) : va - vb
      return pj.desc ? -r : r
    })
  }
  // grupos: por time (Arena: dupla/trio por colocação). "Comparar todos" junta tudo numa lista só.
  let grupos
  if (pj.juntar) grupos = [{ rot: 'Todos os jogadores', jogadores: ordenar(todos) }]
  else {
    const times = [...p.times].sort((a, b) => arena ? (a.colocacao ?? 99) - (b.colocacao ?? 99) : (b.vitoria === true) - (a.vitoria === true))
    grupos = times.map((t, i) => {
      const meu = (t.jogadores || []).some(j => j.souEu)
      let rot
      if (arena) rot = (t.colocacao ? t.colocacao + 'º lugar' : 'Equipe ' + (i + 1)) + ((t.jogadores || []).length === 2 ? ' · dupla' : (t.jogadores || []).length === 3 ? ' · trio' : '')
      else rot = t.vitoria === true ? 'Vencedores' : t.vitoria === false ? 'Derrotados' : 'Time ' + (i + 1)
      if (t.rodadasVencidas != null) rot += ` · ${t.rodadasVencidas} rodada${t.rodadasVencidas === 1 ? '' : 's'} vencida${t.rodadasVencidas === 1 ? '' : 's'}`
      if (meu) rot += ' · seu time'
      // Arena: a metade de cima da tabela conta como "foi bem" (ex.: 1º a 3º de 6, 1º a 4º de 8)
      const vitoria = arena && t.colocacao ? t.colocacao <= Math.ceil(p.times.length / 2) : t.vitoria
      return { rot, jogadores: ordenar(t.jogadores || []), vitoria, meu }
    })
  }
  const seta = k => pj.ord === k ? (pj.desc ? ' ▼' : ' ▲') : ''
  // itens e aumentos dividem a mesma coluna (duas fileiras de ícones) para caber em 900px
  const temIcos = temItens || temAum
  const nCols = 1 + cols.length + (temIcos ? 1 : 0)
  const cab = `<tr><th class="col-jog" data-ord="nome" title="Ordenar por nome">Jogador${seta('nome')}</th>` +
    cols.map(c => `<th data-ord="${c.k}" title="${esc(c.dica)}" class="${pj.ord === c.k ? 'ord' : ''}">${esc(c.rot)}${seta(c.k)}</th>`).join('') +
    (temIcos ? `<th class="col-itens" title="${temAum ? 'Em cima os itens; embaixo os aumentos (bolinhas)' : 'Itens no fim da partida'}">${temItens ? 'Itens' : ''}${temItens && temAum ? ' · ' : ''}${temAum ? 'Aumentos' : ''}</th>` : '') + '</tr>'
  const linha = j => {
    const nome = j.nome || (j.souEu ? 'Você' : 'Jogador')
    const celulas = cols.map(c => {
      const v = valor(c, j)
      const top = v >= 0 && v === maior[c.k] && maior[c.k] > 0
      const num = c.txt ? c.txt(j) : fmtN(j[c.k])
      const exato = c.txt ? `Média ${kdaRazao(j).toFixed(1).replace('.', ',')}` : j[c.k] != null ? Number(j[c.k]).toLocaleString('pt-BR') : ''
      const barra = c.barra && maior[c.k] > 0 ? `<span class="pj-barra"><i data-w="${Math.round(100 * Math.max(0, v) / maior[c.k])}"></i></span>` : ''
      return `<td class="num ${c.barra ? 'pj-dano ' : ''}${top ? 'top' : ''}" title="${esc(exato)}">${esc(num)}${barra}</td>`
    }).join('')
    const itens = temIcos ? `<td class="col-itens">` +
      (temItens ? `<div class="icos">${Array.from({ length: Math.max(6, (j.itens || []).length) }, (_, i) => iconePeq((j.itens || [])[i], 'item')).join('')}</div>` : '') +
      (temAum ? `<div class="icos aum">${(j.aumentos || []).map(a => iconePeq(a, 'aumento')).join('')}</div>` : '') + '</td>' : ''
    const aum = ''
    return `<tr class="${j.souEu ? 'eu' : ''}"><td class="col-jog"><div class="pj-jog">
        <span class="pj-camp">${avatarCampeao(j.campeaoId, 'peq')}${j.nivel ? `<b class="pj-nivel">${esc(j.nivel)}</b>` : ''}</span>
        <span class="pj-nome"><span>${nomePerfil(j, nome)}</span><small>${esc(nomeCampeao(j.campeaoId))}</small></span></div></td>${celulas}${itens}${aum}</tr>`
  }
  const corpo = grupos.map(g => `<tbody class="${g.meu ? 'meu' : ''}">
      <tr class="grupo ${g.vitoria === true ? 'venceu' : g.vitoria === false ? 'perdeu' : ''}"><td colspan="${nCols}">${esc(g.rot)}</td></tr>
      ${g.jogadores.map(linha).join('')}</tbody>`).join('')
  const html = `<table class="pj"><thead>${cab}</thead>${corpo}</table>`
  if (box.dataset.html === html) return
  box.innerHTML = html
  box.dataset.html = html
  // largura das barrinhas via JS (a política de segurança não deixa style="" no HTML)
  for (const i of box.querySelectorAll('.pj-barra i')) i.style.width = i.dataset.w + '%'
}

function renderPlacarArena(box, p) {
  const todos = p.times.flatMap(t => t.jogadores || [])
  const maxDano = Math.max(1, ...todos.map(j => j.danoCampeoes || 0))
  const temAum = todos.some(j => (j.aumentos || []).length)
  const temItens = todos.some(j => (j.itens || []).some(Boolean))
  const soma = (js, k) => js.reduce((a, j) => a + (j[k] || 0), 0)
  const metade = Math.ceil(p.times.length / 2)
  const times = [...p.times].sort((a, b) => (a.colocacao ?? 99) - (b.colocacao ?? 99))
  const nCols = 3 + (temAum ? 1 : 0) + (temItens ? 1 : 0)
  const cab = `<tr><th class="col-jog">Jogador</th>${temAum ? '<th>Aumentos</th>' : ''}${temItens ? '<th>Itens</th>' : ''}
    <th class="num" title="Abates / Mortes / Assistências">A / M / A</th><th class="num" title="Dano causado a campeões">Dano</th></tr>`
  const linha = j => {
    const nome = j.nome || (j.souEu ? 'Você' : 'Jogador')
    const dano = j.danoCampeoes
    const top = dano != null && dano === maxDano
    return `<tr class="${j.souEu ? 'eu' : ''}"><td class="col-jog"><div class="pj-jog">
        <span class="pj-camp">${avatarCampeao(j.campeaoId, 'peq')}${j.nivel ? `<b class="pj-nivel">${esc(j.nivel)}</b>` : ''}</span>
        <span class="pj-nome"><span>${nomePerfil(j, nome)}</span><small>${esc(nomeCampeao(j.campeaoId))}</small></span></div></td>
      ${temAum ? `<td><div class="icos aum">${(j.aumentos || []).map(a => iconePeq(a, 'aumento')).join('')}</div></td>` : ''}
      ${temItens ? `<td><div class="icos">${Array.from({ length: Math.max(6, (j.itens || []).length) }, (_, i) => iconePeq((j.itens || [])[i], 'item')).join('')}</div></td>` : ''}
      <td class="num kda"><b>${j.abates ?? 0} / ${j.mortes ?? 0} / ${j.assistencias ?? 0}</b><small>${kdaRazao(j).toFixed(1).replace('.', ',')} A/M/A</small></td>
      <td class="num pj-dano ${top ? 'top' : ''}" title="${dano != null ? Number(dano).toLocaleString('pt-BR') : ''}">${esc(fmtN(dano))}
        <span class="pj-barra"><i data-w="${Math.round(100 * Math.max(0, dano || 0) / maxDano)}"></i></span></td></tr>`
  }
  const corpo = times.map((t, i) => {
    const js = t.jogadores || []
    const meu = js.some(j => j.souEu)
    const col = t.colocacao || i + 1
    const nome = t.nome || (js.length === 2 ? 'Dupla' : js.length === 3 ? 'Trio' : 'Equipe')
    const ouro = js.some(j => j.ouro != null) ? `<span class="pj-eq-ouro" title="Ouro somado da equipe">◎ ${esc(soma(js, 'ouro').toLocaleString('pt-BR'))}</span>` : ''
    const rod = t.rodadasVencidas != null ? `<span class="suave">${t.rodadasVencidas} rodada${t.rodadasVencidas === 1 ? '' : 's'} vencida${t.rodadasVencidas === 1 ? '' : 's'}</span>` : ''
    return `<tbody class="${meu ? 'meu' : ''}"><tr class="grupo eq ${col <= metade ? 'venceu' : 'perdeu'}"><td colspan="${nCols}">
        <span class="pj-col">${col}º</span><span class="pj-eq-nome">${esc(nome)}</span>
        <span class="pj-eq-kda" title="Abates / Mortes / Assistências da equipe">⚔ ${soma(js, 'abates')} / ${soma(js, 'mortes')} / ${soma(js, 'assistencias')}</span>
        ${ouro}${rod}${meu ? '<span class="pj-seu">seu time</span>' : ''}</td></tr>
      ${js.map(linha).join('')}</tbody>`
  }).join('')
  const html = `<table class="pj pj-arena"><thead>${cab}</thead>${corpo}</table>`
  if (box.dataset.html === html) return
  box.innerHTML = html
  box.dataset.html = html
  for (const i of box.querySelectorAll('.pj-barra i')) i.style.width = i.dataset.w + '%'
}

// ordenar clicando no cabeçalho
document.addEventListener('click', e => {
  const th = e.target.closest('#pjTabela th[data-ord]')
  if (!th) return
  const k = th.dataset.ord
  if (pj.ord === k) pj.desc = !pj.desc
  else { pj.ord = k; pj.desc = k !== 'nome' }
  renderTabela(dadosPartida())
})
$('pjJuntar').addEventListener('change', e => { pj.juntar = e.target.checked; renderTabela(dadosPartida()) })

// ---------- Histórico ----------
function renderHistorico() {
  const h = pj.historico
  $('boxHistorico').hidden = !Array.isArray(h) || !h.length
  $('histVazio').hidden = !$('boxHistorico').hidden
  // sem lista na tela: ainda carregando, falhou ou não há partidas mesmo
  const falhou = !Array.isArray(h) && pj.histFalhas > 0
  $('histTexto').textContent = falhou ? 'Não consegui carregar suas partidas.' : Array.isArray(h) ? 'Nenhuma partida recente.' : 'Carregando suas partidas…'
  $('btHistTentar').hidden = !falhou
  if (!Array.isArray(h)) return
  const html = h.slice(0, 10).map(m => {
    let res = m.colocacao ? m.colocacao + 'º' : m.vitoria === true ? 'Vitória' : m.vitoria === false ? 'Derrota' : '—'
    const cls = m.colocacao ? (m.colocacao <= (ehArenaPJ(m) ? 4 : 1) ? 'venceu' : 'perdeu') : m.vitoria === true ? 'venceu' : m.vitoria === false ? 'perdeu' : ''
    return `<li><button class="hist ${cls}" data-partida="${esc(m.gameId)}">
        ${avatarCampeao(m.campeaoId, 'peq')}
        <span class="hist-res">${esc(res)}</span>
        <span class="hist-info"><b>${esc(nomeModo(m))}</b><small>${esc(nomeCampeao(m.campeaoId))} · ${m.abates ?? 0}/${m.mortes ?? 0}/${m.assistencias ?? 0}</small></span>
        <span class="hist-quando suave">${esc(quando(m.data))}${m.duracaoSegundos ? ' · ' + mmss(m.duracaoSegundos) : ''}</span></button></li>`
  }).join('')
  if ($('listaHistorico').dataset.html !== html) { $('listaHistorico').innerHTML = html; $('listaHistorico').dataset.html = html }
}
async function carregarHistorico() {
  if (pj.carregandoHist) return
  pj.carregandoHist = true
  try {
    const r = await api.get('/api/historico')
    if (!Array.isArray(r)) throw new Error('resposta inesperada')
    pj.historico = r; pj.histFalhas = 0
  } catch {
    if (!pj.historico?.length) pj.historico = null // uma lista que já estava na tela continua
    pj.histFalhas++
    pj.histProxima = agora() + Math.min(60000, 5000 * 2 ** (pj.histFalhas - 1)) // tenta sozinho em 5 s, 10 s, 20 s… até 1 min
  }
  pj.carregandoHist = false
  renderHistorico()
  renderFilas() // "jogados por último" usa o histórico
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-partida]')
  if (!b) return
  b.disabled = true
  try {
    const r = await api.get('/api/historico/' + encodeURIComponent(b.dataset.partida))
    if (r && typeof r === 'object') { E.partidaAberta = r; pj.ord = null; renderTudo(); document.querySelector('main').scrollTop = 0 }
  } catch { aviso('Não consegui abrir essa partida agora. Tente de novo daqui a pouco.', 'erro') }
  b.disabled = false
})
const histPronto = () => E.servidorOk && E.conexao === 'conectado'
$('btHistTentar').addEventListener('click', () => {
  if (!histPronto()) return aviso('O LoL ainda não está conectado.', 'erro')
  pj.histFalhas = 0
  carregarHistorico()
  renderHistorico() // volta para "Carregando"
})
// abrir a aba sempre busca de novo (a lista que já está na tela continua até chegar a nova)
document.addEventListener('click', e => { if (e.target.closest('[data-aba-fila="historico"]') && histPronto()) carregarHistorico() })
$('btFecharPartida').addEventListener('click', () => { E.partidaAberta = null; renderTudo() })

// último arquivo a carregar: redesenha uma vez, caso algum evento tenha chegado antes (extras + pós-jogo)
renderTudo()

// carrega o histórico quando conecta e de novo depois de cada partida
setInterval(() => { if (E.voltaSala?.ate) renderVoltaSala() }, 500)
setInterval(() => {
  consultarHonra()
  const conectado = E.servidorOk && E.conexao === 'conectado'
  // LoL reaberto (pode ser outra conta): começa de novo
  if (conectado && !pj.histConectado) { pj.historico = null; pj.histFalhas = 0; pj.histProxima = 0; renderHistorico() }
  pj.histConectado = conectado
  if (conectado && pj.historico == null && agora() >= pj.histProxima) carregarHistorico()
  // v7: estado de "Manter fechado" (pausado?) uma vez ao conectar; depois chega pelo evento janelaLolEstado
  if (conectado && E.manterEstado === undefined) {
    E.manterEstado = null
    api.get('/api/client/manter-fechado').then(r => { if (r && typeof r === 'object') { E.manterEstado = r; renderConfig() } }).catch(() => {})
  }
  // v10: estado de "abrir o LoL" (servidor no ar mas LoL ainda não conectado)
  if (E.servidorOk && !conectado && E.abrirLol === undefined) {
    E.abrirLol = null
    api.get('/api/client/abrir-lol').then(r => { if (r && typeof r === 'object' && r.status && E.abrirLol === null) { E.abrirLol = r; renderConexao() } }).catch(() => {})
  }
  if (pj.ultimaFase === 'FimDeJogo' && E.fase !== 'FimDeJogo') carregarHistorico()
  // uma partida nova começando fecha a partida antiga que estava aberta
  if (E.partidaAberta && !['Nenhuma', 'Lobby'].includes(E.fase)) { E.partidaAberta = null; renderTudo() }
  pj.ultimaFase = E.fase
}, 1500)
