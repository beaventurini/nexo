// Nexo — telas extras: ícone do perfil, lista de prioridade (com contagem para travar) e extras da Arena
// (bravura, faixa "com bigorna", sala maior que o time). Usa as funções e o estado `E` do app.js.
// Campos propostos ao núcleo em docs/pedidos.md; tudo opcional: se o backend não mandar, nada aparece.
'use strict'

// ---------- Janelas (dialog) ----------
function abrirJanela(id) {
  const d = $(id)
  if (!d || d.open) return
  if (id === 'dlgIcones') abrirIcones()
  if (id === 'dlgPrioridade') abrirPrioridade()
  if (id === 'dlgPrivacidade') { abrirPrivacidade(); abrirFiltroVoz() }
  if (id === 'dlgChat') abrirMensagensChat() // chat.js
  if (id === 'dlgFavoritos') abrirFavoritos() // campeoesFav.js
  if (id === 'dlgHonra') abrirHonra() // organizar.js
  if (id === 'dlgClient') { lerWindows(); lerLogs() } // visual.js
  if (id === 'dlgLol' || id === 'dlgAtalhos') carregarParte('configLol').then(() => abrirConfigLol(id), e => aviso(e.message, 'erro'))
  if (CFG_IDS.includes(id)) salvarPref('cfgAberta', id)
  d.showModal()
}
function fecharJanela(d) { d?.close() }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-abrir], [data-fechar]')
  if (!t) return
  if (t.dataset.abrir) abrirJanela(t.dataset.abrir)
  else fecharJanela(t.closest('dialog'))
})
for (const d of document.querySelectorAll('dialog.dlg')) {
  // clicar fora da caixa fecha
  d.addEventListener('click', e => { if (e.target === d) fecharJanela(d) })
}


// ---------- 1. Ícone do perfil ----------
// GET /api/perfil/icones -> [{id, nome}] (os que você tem) · POST /api/perfil/icone {iconeId}
const MAX_ICONES = 120 // mostra no máximo isso de uma vez (leve); a busca acha o resto
let icones = null
document.addEventListener('click', e => {
  if (e.target.closest('#perfil .avatar') && document.documentElement.dataset.versao !== '2') abrirJanela('dlgIcones')
})
async function abrirIcones() {
  $('buscaIcone').value = ''
  if (!icones) {
    $('gradeIcones').innerHTML = '<p class="suave">Carregando seus ícones…</p>'
    try { icones = await api.get('/api/perfil/icones') } catch { icones = null }
    if (!Array.isArray(icones)) {
      icones = null
      $('gradeIcones').innerHTML = '<p class="suave">Não consegui pegar seus ícones agora. Feche e tente de novo daqui a pouco.</p>'
      return
    }
  }
  renderIcones()
  setTimeout(() => $('buscaIcone').focus(), 50)
}
function renderIcones() {
  if (!icones) return
  const b = normal($('buscaIcone').value)
  const atual = E.perfil?.iconeId
  let lista = b ? icones.filter(i => String(i.id).startsWith(b) || normal(i.nome).includes(b)) : icones
  // o atual primeiro, depois os mais novos (id maior)
  lista = [...lista].sort((a, c) => (c.id === atual) - (a.id === atual) || c.id - a.id)
  $('gradeIcones').innerHTML = lista.slice(0, MAX_ICONES).map(i => `<button class="icone-item ${i.id === atual ? 'sel' : ''}" data-icone="${i.id}" title="${esc(i.nome || 'Ícone ' + i.id)}">
      ${avatar(caminhoIcone(i.id), i.nome || String(i.id))}</button>`).join('') ||
    `<p class="suave">Nenhum ícone com "${esc($('buscaIcone').value)}".</p>`
  $('iconesInfo').textContent = lista.length > MAX_ICONES
    ? `Mostrando ${MAX_ICONES} de ${lista.length}. Use a busca para achar os outros.`
    : `${lista.length} ícone${lista.length === 1 ? '' : 's'}.`
}
$('buscaIcone').addEventListener('input', renderIcones)
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-icone]')
  if (!b) return
  const id = Number(b.dataset.icone)
  if (id === E.perfil?.iconeId) { $('dlgIcones').close(); return }
  b.disabled = true
  const r = await acao('/api/perfil/icone', { iconeId: id }, 'Ícone trocado.')
  b.disabled = false
  if (r) {
    if (E.perfil) E.perfil.iconeId = id // o evento `perfil` confirma depois
    const grande = document.querySelector('.col-icone')
    if (grande) grande.innerHTML = avatar(caminhoIcone(id), E.perfil?.nome || '')
    renderPerfil(); $('dlgIcones').close()
  }
})

// ---------- 2. Lista de prioridade: a janela está em organizar.js ----------
const BRAVURA_ID = -3 // campeão surpresa da Arena

// contagem na seleção: selecao.auto = {tipo:'ban'|'pick', campeaoId, segundos} · POST /api/selecao/auto/cancelar
function renderAuto() {
  const s = E.selecao, a = s?.auto, box = $('autoTrava')
  if (!a || !a.campeaoId || s.minhaSelecao?.confirmado) { box.hidden = true; return }
  // v4 manda `ate` (hora em ms em que trava); sem ele, conta a partir de `segundos`
  const r = Math.max(0, Math.ceil(a.ate ? (a.ate - agora()) / 1000 : (a.segundos ?? 0) - (agora() - s.em) / 1000))
  box.hidden = false
  box.classList.toggle('ban', a.tipo === 'ban')
  $('autoTexto').textContent = a.campeaoId === BRAVURA_ID ? 'Travando a Bravura em' : (a.tipo === 'ban' ? 'Banindo ' : 'Travando ') + nomeCampeao(a.campeaoId) + ' em'
  $('autoSeg').textContent = r
}
$('btAutoCancelar').addEventListener('click', async () => {
  const r = await acao('/api/selecao/auto/cancelar', {}, 'Cancelado. Agora é com você.')
  if (r && E.selecao) { E.selecao.auto = null; renderAuto() }
})

// ---------- 3. Arena: bravura + faixa "com bigorna" ----------
// regras.bravura: true -> botão · POST /api/selecao/bravura -> {campeaoId} (sorteia e trava)
// selecao.destaques: [ids] (campeões "com bigorna" desta seleção)
// campeões "com bigorna": selecao.destaques ou, se vier vazio, selecaoGrade[].destaque
function destaquesDe(s) {
  const ids = (s?.destaques || []).map(d => typeof d === 'object' ? d.campeaoId : d).filter(Boolean)
  return ids.length ? ids : (E.grade || []).filter(c => c.destaque).map(c => c.id)
}
// pedido 16/12: aparece sempre que o núcleo disser que a fila tem bravura (temBravura); Arena da Bravura = fila 1740
function filaTemBravura(s) {
  return !!s && (s.temBravura === true || (s.bravura ? s.bravura.disponivel !== false || !!s.bravura.escolhida : !!s.regras?.bravura) || s.fila === 1740)
}
function bravuraEscolhida(s) { const ms = s?.minhaSelecao || {}; return ms.campeaoId === -3 || !!s?.bravura?.escolhida || !!ms.bravura }
function bravuraNaGrade(s) { return filaTemBravura(s) && !(s.fase === 'ban' && s.minhaVez) }
document.addEventListener('click', e => { if (e.target.closest('[data-bravura-grade]:not(:disabled)')) $('dlgBravura').showModal() })
function renderExtrasSelecao() {
  const s = E.selecao
  if (!s) return
  const ms = s.minhaSelecao || {}
  const ehBan = s.fase === 'ban' && s.minhaVez
  // v4: selecao.bravura = null ou {disponivel, campos} (regras.bravura fica como alternativa)
  // pedido 16/12: aparece sempre que o núcleo disser que a fila tem bravura (temBravura); Arena da Bravura = fila 1740
  const temBravura = filaTemBravura(s)
  const jaBrava = bravuraEscolhida(s)
  $('btBravura').textContent = jaBrava ? '🔥 Bravura escolhida' : '🔥 Bravura'
  $('btBravura').classList.toggle('on', jaBrava)
  $('btBravura').hidden = !temBravura || ehBan
  $('btBravura').disabled = !!ms.confirmado || s.podeTrocarCampeao === false

  // pedido 18/12: como no client, as bigornas só aparecem depois da fase de ban
  const ids = s.fase === 'ban' || s.fase === 'planejamento' ? [] : destaquesDe(s)
  const faixa = $('faixaDestaques')
  faixa.hidden = !ids.length
  if (ids.length) {
    const ban = new Set([...(E.grade || []).filter(c => c.banido).map(c => c.id), ...banidosDe(s)])
    const bloq = new Set([...(E.grade || []).filter(c => c.escolhidoPorOutro).map(c => c.id), ...ban])
    const travado = ms.confirmado || ehBan
    const html = `<span class="rot-destaque" title="Campeões em destaque nesta seleção">⚒ Com bigorna</span>` +
      ids.map(id => `<button class="camp-dest ${E.escolhaLocal === id ? 'sel' : ''} ${ban.has(id) ? 'banido' : ''}" data-camp="${id}" ${travado || bloq.has(id) ? 'disabled' : ''} title="${esc(nomeCampeao(id) + (ban.has(id) ? ' (banido)' : bloq.has(id) ? ' (já escolhido)' : ''))}">
        ${avatarCampeao(id, 'peq')}<span>${esc(nomeCampeao(id))}</span></button>`).join('')
    if (faixa.dataset.html !== html) { faixa.innerHTML = html; faixa.dataset.html = html }
  }
  renderAuto()
}
$('btBravura').addEventListener('click', () => $('dlgBravura').showModal())
$('btBravuraSim').addEventListener('click', async () => {
  const bt = $('btBravuraSim')
  bt.disabled = true
  const r = await acao('/api/selecao/bravura', { confirmar: true }) // v6: trava a Bravura (id -3); não dá para desfazer
  bt.disabled = false
  $('dlgBravura').close()
  if (r && r.campeaoId > 0) { E.escolhaLocal = r.campeaoId; aviso('Bravura: você vai de ' + nomeCampeao(r.campeaoId) + '!', 'ok'); renderSelecao() }
  else if (r) { E.escolhaLocal = null; aviso('Bravura travada: o campeão é surpresa e aparece quando a partida começar.', 'ok'); renderSelecao() }
})

// ---------- Sala maior que o time da partida ----------
// lobby.tamanhoTime = jogadores por equipe na partida (ex.: 3 na Arena 3x6)
function renderExtrasLobby() {
  const l = E.lobby
  const lista = $('lobbyMembros')
  const n = (l?.membros || []).length
  lista.classList.toggle('muitos', n > 5 && !l?.times)
  // com l.times a própria lista já mostra as equipes e o que está errado nelas
  if (l && !l.times && l.tamanhoTime && n > l.tamanhoTime) {
    const dica = `A sala tem ${n} pessoas e a partida é em equipes de ${l.tamanhoTime}: o jogo separa vocês em equipes.`
    $('lobbyDica').textContent = [$('lobbyDica').textContent, dica].filter(Boolean).join(' ')
  }
}

// ---------- 4. Dodge (sair da seleção) ----------
// Saída normal, com a punição normal do jogo. Confirmação: janela de aviso + botão "Sim, sair".
// POST /api/selecao/dodge {confirmar: true} · opcional: selecao.penalidadeDodgeSegundos (tempo que o client vai dar)
const FILAS_RANQUEADAS = [420, 440]
$('btDodge').addEventListener('click', () => {
  const s = E.selecao || {}
  const seg = s.penalidadeDodgeSegundos
  $('dodgePunicao').textContent = seg
    ? `Você vai ficar ${Math.ceil(seg / 60)} minuto${seg > 60 ? 's' : ''} sem poder entrar em fila.`
    : 'Você vai ficar alguns minutos sem poder entrar em fila (em geral 5 ou mais).'
  $('dodgeRanqueada').hidden = !FILAS_RANQUEADAS.includes(Number(s.fila ?? E.lobby?.fila))
  // #dodgeSemBotao fica SEMPRE visível (pedido 19/12): em qualquer modo o LoL pode recusar a saída,
  // e aí o app fecha o LoL (vale a punição normal) e abre de novo
  $('dodgeSemBotao').hidden = false
  // personalizada / treino: o servidor só volta para a sala, sem punição (checkup 19/12)
  const perso = !!s.regras?.personalizada
  if (perso) {
    $('dodgePunicao').textContent = 'Partida personalizada: não tem punição. Todos voltam para a sala.'
    $('dodgeRanqueada').hidden = true
  }
  $('dodgeFila').hidden = perso
  $('btDodgeSegurar').disabled = false
  $('dlgDodge').showModal()
})
// pedido 18/12: "segurar 2 s" não funcionou para o usuário → um clique em "Sim, sair" na janela de aviso
$('btDodgeSegurar').addEventListener('click', async () => {
  const b = $('btDodgeSegurar')
  if (b.disabled) return
  b.disabled = true
  // erro do dodge já diz o que fazer: mostra a frase como veio (sem "Tente de novo") e fecha o aviso
  try {
    const r = await api.post('/api/selecao/dodge', { confirmar: true })
    aviso(r?.fechouLol ? 'O LoL não deixava sair, então fechei o LoL (punição normal). Ele vai abrir de novo sozinho.'
      : r?.personalizada ? 'Você voltou para a sala (sem punição).'
      : r?.voltouFila ?'A seleção acabou e o LoL voltou para a fila.' : 'Você saiu da seleção.', 'ok')
  } catch (e) {
    aviso(String(e.message || 'Não consegui sair da seleção.'), 'erro')
  }
  b.disabled = false
  $('dlgDodge').close()
})

// ---------- 5. Penalidade (fila bloqueada) ----------
// evento `penalidade` {segundosRestantes, motivo, fila}; a UI conta sozinha
const MOTIVOS = { dodge: 'por sair de uma seleção de campeões', recusou: 'por recusar partidas seguidas', afk: 'por ficar ausente',
  baixaPrioridade: 'por sair de partidas (fila de baixa prioridade)' }
function restantePenalidade() {
  const p = E.penalidade
  if (!p) return 0
  return Math.max(0, Math.ceil(p.ate ? (p.ate - agora()) / 1000 : p.segundosRestantes - (agora() - p.em) / 1000))
}
let penAntes = false
function renderPenalidade() {
  const r = restantePenalidade()
  if (E.penalidade && r <= 0) { E.penalidade = null; renderTudo(); return }
  const ativa = r > 0
  // acabou (pela contagem daqui ou porque o servidor avisou): avisa uma vez
  if (penAntes && !ativa) aviso('Pronto: a fila está liberada de novo.', 'ok')
  penAntes = ativa
  $('avisoPenalidade').hidden = !ativa
  for (const b of document.querySelectorAll('[data-fila]')) {
    b.disabled = ativa
    b.title = ativa ? 'Fila bloqueada. Libera em ' + mmss(r) : ''
  }
  if (!ativa) return
  const m = E.penalidade.motivo
  $('penMotivo').textContent = MOTIVOS[m] || E.penalidade.mensagem || (m ? String(m) : MOTIVOS.dodge)
  $('penTempo').textContent = mmss(r)
  // sala: o botão de procurar mostra o tempo até liberar
  const bt = $('btProcurar')
  if (E.lobby && !E.lobby.personalizada) {
    bt.disabled = true
    bt.textContent = 'Fila liberada em ' + mmss(r)
    $('lobbyDica').textContent = 'Você está com a fila bloqueada ' + ($('penMotivo').textContent) + '. Dá para esperar aqui na sala.'
  }
}

// contagem viva (a barra de prioridade mexe todo segundo; a penalidade também)
setInterval(() => {
  if (E.fase === 'SelecaoCampeoes') renderAuto()
  if (E.penalidade) renderPenalidade()
}, 500)
