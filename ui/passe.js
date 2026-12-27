// Nexo — passe de batalha: ver níveis e recompensas e "Resgatar tudo".
// Busca só ao abrir; ao fechar, solta dados e imagens. Comprar passe ou níveis fica no client completo.
// GET /api/passe -> {passes, prontas, incompleto} · POST /api/passe/resgatar -> {quantidade, resgatadas, restantes, passe}
'use strict'

const passeUi = { dados: null, aba: null, pedido: 0, resgatando: false }
const PASSE_ESTADO = {
  resgatada: '✓ Já é sua', pronta: 'Pronta', escolha: 'Escolha no LoL', bloqueada: 'Exige passe pago',
  futura: '', alcancada: 'Nível alcançado', naoEscolhida: 'Não escolhida',
}
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

function passePrazo(p) {
  const fim = Date.parse(p.fim), falta = fim - agora()
  if (!Number.isFinite(fim) || falta > 2 * 365 * 86400000) return '' // sem data de verdade (o LoL usa 2099)
  if (falta <= 0) return 'Encerrado'
  const dias = Math.floor(falta / 86400000), horas = Math.floor(falta / 3600000)
  const texto = dias ? `Termina em ${plural(dias, 'dia', 'dias')}` : horas ? `Termina em ${plural(horas, 'hora', 'horas')}` : 'Termina em menos de 1 hora'
  return Date.parse(p.fimProgresso) < agora() ? texto + ' (só para resgatar; não ganha mais progresso)' : texto
}

function passeHtmlNivel(n) {
  return n.premios.map(p => `<li class="passe-item ${esc(p.estado)}" title="${esc(p.descricao || p.nome)}">
    <span class="mini suave">Nível ${esc(n.nivel)}${n.extra ? ' · extra' : ''}</span>
    ${avatar(p.imagem, p.nome)}
    <b>${esc(p.nome)}</b>
    <span class="mini passe-tipo">${p.pago ? 'Passe pago' : 'Grátis'}</span>
    <span class="mini passe-estado">${PASSE_ESTADO[p.estado] ?? ''}</span></li>`).join('')
}

function renderPasse() {
  const d = passeUi.dados, passes = d?.passes || []
  const p = passes.find(x => x.id === passeUi.aba) || passes[0]
  $('passeAbas').hidden = passes.length < 2
  $('passeAbas').innerHTML = passes.length < 2 ? '' : passes.map(x =>
    `<button class="aba ${x === p ? 'ativa' : ''}" role="tab" aria-selected="${x === p}" data-passe="${esc(x.id)}">${esc(x.nome)}${x.prontas ? ` (${x.prontas})` : ''}</button>`).join('')
  $('passeConteudo').hidden = !p
  if (p) {
    const prazo = passePrazo(p)
    $('passeNome').textContent = p.nome
    $('passeResumo').textContent = [p.totalNiveis && p.nivel > p.totalNiveis ? `Nível ${p.nivel} (${p.totalNiveis} do passe + extras)` : `Nível ${p.nivel}${p.totalNiveis ? ' de ' + p.totalNiveis : ''}`, prazo,
      p.temPago ? (p.comprado ? 'Passe comprado' : 'Versão grátis') : ''].filter(Boolean).join(' · ')
    const completo = p.totalNiveis && p.nivel >= p.totalNiveis && !p.niveis.some(n => n.extra)
    $('passeBarra').max = completo ? 1 : p.xpNivel || 1
    $('passeBarra').value = completo ? 1 : p.xp
    $('passeXp').textContent = completo ? 'Todos os níveis concluídos' : p.xpNivel ? `${fmtPasse(p.xp)} de ${fmtPasse(p.xpNivel)} para o próximo nível` : ''
    $('passeEscolha').hidden = !p.escolhas
    $('passeLista').innerHTML = p.niveis.map(passeHtmlNivel).join('')
  } else $('passeLista').innerHTML = ''
  const n = d?.prontas || 0
  $('btPasseResgatar').disabled = !n || passeUi.resgatando
  $('btPasseResgatar').textContent = passeUi.resgatando ? 'Resgatando…' : n ? `Resgatar tudo (${n})` : 'Nada para resgatar'
}
const fmtPasse = n => Number(n || 0).toLocaleString('pt-BR')

// mostra primeiro o que interessa: a primeira recompensa que ainda não é dele
function passeRolar() {
  const lista = $('passeLista')
  const alvo = lista.querySelector('.pronta, .escolha') || lista.querySelector('.futura')
  lista.scrollTop = alvo ? Math.max(0, alvo.offsetTop - lista.offsetTop - 8) : 0
}

async function carregarPasse() {
  const pedido = ++passeUi.pedido
  $('passeStatus').textContent = 'Carregando o passe…'
  $('btPasseTentar').hidden = true
  try {
    const r = await api.get('/api/passe')
    if (pedido !== passeUi.pedido) return // fechou ou abriu de novo enquanto carregava
    passeUi.dados = r
    $('passeStatus').textContent = !r.passes.length ? 'Nenhum passe ativo agora.' : r.incompleto ? 'Um dos passes não carregou.' : ''
    $('btPasseTentar').hidden = !r.incompleto
    renderPasse(); passeRolar()
  } catch {
    if (pedido !== passeUi.pedido) return
    $('passeStatus').textContent = 'Não consegui carregar o passe.'
    $('btPasseTentar').hidden = false
  }
}

async function resgatarPasse() {
  if (passeUi.resgatando || !passeUi.dados?.prontas) return
  passeUi.resgatando = true
  const pedido = passeUi.pedido
  $('passeStatus').textContent = ''
  renderPasse()
  let texto, falhou = false
  try {
    const r = await api.post('/api/passe/resgatar')
    texto = `${plural(r.quantidade, 'recompensa resgatada', 'recompensas resgatadas')}${r.resgatadas.length ? ': ' + r.resgatadas.join(', ') : ''}.`
    if (r.restantes) texto += ` Ainda ${r.restantes === 1 ? 'falta 1' : 'faltam ' + r.restantes}: abra o passe de novo daqui a pouco.`
    if (pedido === passeUi.pedido) passeUi.dados = r.passe
  } catch (e) { texto = e.message || 'Não deu para resgatar.'; falhou = true }
  passeUi.resgatando = false
  if (pedido !== passeUi.pedido) { aviso(texto, falhou ? 'erro' : 'ok'); if ($('dlgPasse').open) renderPasse(); return }
  if (falhou) {
    aviso(texto, 'erro')
    await carregarPasse() // mostra o que o LoL tem de verdade antes de deixar tentar de novo
    if ($('dlgPasse').open && passeUi.dados) $('passeStatus').textContent = texto
    return
  }
  renderPasse()
  $('passeStatus').textContent = texto
}

function abrirPasse() {
  if ($('dlgPasse').open) return
  passeUi.dados = null
  renderPasse()
  $('dlgPasse').showModal()
  carregarPasse()
}
// app.js chama ao sair da tela inicial (sala, fila, seleção, partida, LoL fechado)
function fecharPasse() { if ($('dlgPasse').open) $('dlgPasse').close() }

$('btPasse').addEventListener('click', abrirPasse)
$('btPasseTentar').addEventListener('click', carregarPasse)
$('btPasseResgatar').addEventListener('click', resgatarPasse)
$('btPasseLol').addEventListener('click', () => { fecharPasse(); $('btAbrirUx').click() })
$('passeAbas').addEventListener('click', e => {
  const b = e.target.closest('[data-passe]')
  if (b) { passeUi.aba = b.dataset.passe; renderPasse(); passeRolar() }
})
$('dlgPasse').addEventListener('close', () => {
  passeUi.pedido++ // resposta que chegar depois não é usada
  passeUi.dados = null
  $('passeStatus').textContent = ''
  renderPasse()
})
