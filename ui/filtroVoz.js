// Nexo — janela Privacidade: filtro de voz (as Skins de Voz do próprio LoL).
// A tela só mostra o que o LoL confirmou: quem usa precisa poder confiar que a voz está mesmo trocada.
'use strict'

let filtroVoz = null
let filtroOcupado = false
let filtroTimer = null // teste "ouvir como fica" em andamento

function filtroTexto(texto, alerta = false) {
  $('filtroVozStatus').textContent = texto
  $('filtroVozStatus').classList.toggle('alerta', alerta)
}

function renderFiltroVoz() {
  const f = filtroVoz
  const pode = !!f?.disponivel && !filtroOcupado
  const qual = $('filtroVozQual')
  qual.replaceChildren(new Option('Normal (sem filtro)', ''), ...(f?.vozes || []).map(v => {
    const o = new Option(v.pronta ? v.nome : v.nome + ' (carregando)', v.id)
    o.disabled = !v.pronta
    return o
  }))
  // voz salva que o LoL não oferece mais: mostra mesmo assim, para não parecer desligado
  if (f?.voz && !f.vozes.some(v => v.id === f.voz)) qual.add(new Option('Outra voz', f.voz))
  qual.value = f?.voz || ''
  $('filtroVozQuem').value = f?.quem || 'ninguem'
  qual.disabled = !pode
  $('filtroVozQuem').disabled = !pode || !f.voz
  $('btFiltroTestar').disabled = !pode || !f.voz
  $('btFiltroTestar').textContent = filtroTimer ? 'Parar de ouvir' : 'Ouvir como fica'
}

function filtroResumo() {
  const f = filtroVoz
  if (!f) return
  if (!f.disponivel) return filtroTexto(f.motivo || 'O filtro de voz não está disponível.', true)
  if (!f.voz) return filtroTexto('Sem filtro: todos ouvem a sua voz normal.')
  if (f.quem === 'ninguem') return filtroTexto('Atenção: ninguém está ouvindo o filtro. Sua voz sai normal.', true)
  if (f.quem === 'time') return filtroTexto('Ligado para o time, na partida. O grupo, fora dela, ouve a sua voz normal.')
  filtroTexto('Ligado para o seu grupo e o seu time.')
}

async function abrirFiltroVoz() {
  filtroVoz = null
  renderFiltroVoz()
  filtroTexto('Lendo as vozes do LoL…')
  try {
    filtroVoz = await api.get('/api/privacidade/voz')
    renderFiltroVoz(); filtroResumo()
  } catch { filtroTexto('Não consegui ler o filtro de voz. Confira se o LoL está aberto e logado, e abra de novo.', true) }
}

async function mudarFiltroVoz(corpo) {
  if (filtroOcupado) return
  filtroOcupado = true
  await pararTesteFiltro()
  for (const id of ['filtroVozQual', 'filtroVozQuem', 'btFiltroTestar']) $(id).disabled = true
  filtroTexto('Salvando no LoL…')
  try {
    filtroVoz = await api.post('/api/privacidade/voz', corpo)
  } catch (erro) {
    aviso(erro.message || 'Não deu para mudar o filtro de voz.', 'erro')
    try { filtroVoz = await api.get('/api/privacidade/voz') } catch { filtroVoz = null }
  }
  filtroOcupado = false
  renderFiltroVoz()
  if (filtroVoz) filtroResumo()
  else filtroTexto('Não sei como o filtro ficou no LoL. Feche e abra esta janela para conferir.', true)
}

async function pararTesteFiltro() {
  if (!filtroTimer) return
  clearTimeout(filtroTimer); filtroTimer = null
  renderFiltroVoz(); filtroResumo()
  try { await api.post('/api/privacidade/voz/testar', { ligado: false }) } catch {} // o servidor também para sozinho
}

$('filtroVozQual').addEventListener('change', e => mudarFiltroVoz({ voz: e.target.value }))
$('filtroVozQuem').addEventListener('change', e => mudarFiltroVoz({ quem: e.target.value }))
$('btFiltroTestar').addEventListener('click', async () => {
  if (filtroTimer) return pararTesteFiltro()
  if (filtroOcupado) return
  filtroOcupado = true; renderFiltroVoz()
  try {
    const r = await api.post('/api/privacidade/voz/testar', { ligado: true })
    filtroTimer = setTimeout(pararTesteFiltro, r.limiteMs || 30000)
    filtroTexto('Fale: você vai se ouvir com o filtro. Pode levar alguns segundos para começar.')
  } catch (erro) { aviso(erro.message || 'Não deu para testar agora.', 'erro') }
  filtroOcupado = false; renderFiltroVoz()
  if (!$('dlgPrivacidade').open) pararTesteFiltro() // fechou a janela enquanto o teste começava
})
$('dlgPrivacidade').addEventListener('close', pararTesteFiltro)
