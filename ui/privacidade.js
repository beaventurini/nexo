// Nexo — janela Privacidade: chat /all e nicks (as mesmas opções das Configurações do LoL).
// Cada mudança vai na hora para o LoL, uma por vez. Se o LoL recusar, a tela volta ao valor que ele tem.
'use strict'

let privSalvando = false

function privValorDo(el) {
  if (el.type === 'checkbox') return el.checked
  return Number(el.value)
}

function privMostrar(r) {
  const opcoes = (r && r.opcoes) || {}
  for (const el of document.querySelectorAll('[data-priv]')) {
    const v = opcoes[el.dataset.priv]
    const conhecido = v !== null && v !== undefined
    if (el.type === 'checkbox') el.checked = v === true
    else if (conhecido) el.value = String(v)
    // o LoL não informou esta opção (versão diferente): não deixa mexer
    el.disabled = !conhecido || !!(r && r.emPartida)
    el.closest('label').classList.toggle('apagado', !conhecido)
  }
  $('privEmPartida').hidden = !(r && r.emPartida)
}

async function abrirPrivacidade() {
  $('privStatus').textContent = 'Lendo as opções do LoL…'
  for (const el of document.querySelectorAll('[data-priv]')) el.disabled = true
  try {
    privMostrar(await api.get('/api/privacidade'))
    $('privStatus').textContent = ''
  } catch {
    $('privStatus').textContent = 'Não consegui ler as opções. Confira se o LoL está aberto e logado, e abra de novo.'
  }
}

$('privOpcoes').addEventListener('change', async e => {
  const el = e.target.closest('[data-priv]')
  if (!el || privSalvando) return
  privSalvando = true
  const todos = document.querySelectorAll('[data-priv]')
  for (const x of todos) x.disabled = true
  $('privStatus').textContent = 'Salvando no LoL…'
  try {
    const r = await api.post('/api/privacidade', { nome: el.dataset.priv, valor: privValorDo(el) })
    privMostrar(r)
    $('privStatus').textContent = 'Salvo. Vale a partir da próxima partida.'
  } catch (erro) {
    $('privStatus').textContent = ''
    aviso(erro.message || 'Não deu para salvar.', 'erro')
    // volta a tela para o que o LoL tem de verdade
    try { privMostrar(await api.get('/api/privacidade')) } catch { for (const x of todos) x.disabled = false }
  } finally {
    privSalvando = false
  }
})
