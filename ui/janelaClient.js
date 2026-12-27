// Aba Client: logs para suporte e iniciar com o Windows.
'use strict'

// Logs para suporte (antes eram os .bat "Logs - ...")
function lerLogs() { Promise.resolve().then(() => api.get('/api/logs')).then(r => { $('optLogs').checked = !!r?.ligado }).catch(() => {}) }
$('optLogs').addEventListener('change', async e => {
  const querer = e.target.checked
  try {
    const r = await api.post('/api/logs', { ligado: querer })
    $('optLogs').checked = !!r?.ligado
    aviso(r?.ligado ? 'Logs ligados: o Nexo vai salvar o que acontece.' : 'Logs desligados. Os arquivos já salvos continuam na pasta.', 'ok')
  } catch { $('optLogs').checked = !querer; aviso('Não consegui mudar os logs.', 'erro') }
})
$('btPastaLogs').addEventListener('click', () => {
  Promise.resolve().then(() => api.post('/api/logs/abrir-pasta', {})).catch(() => aviso('Não consegui abrir a pasta dos logs.', 'erro'))
})
lerLogs()

// Iniciar com o Windows (aba Client): quem manda é o atalho na pasta Inicializar, então lê de novo ao abrir a aba.
function lerWindows() { Promise.resolve().then(() => api.get('/api/client/iniciar-com-windows')).then(r => { $('optWindows').checked = !!r?.ligado }).catch(() => {}) }
$('optWindows').addEventListener('change', async e => {
  const op = e.target, querer = op.checked
  op.disabled = true
  try {
    const r = await api.post('/api/client/iniciar-com-windows', { ligado: querer })
    op.checked = !!r?.ligado
    aviso(r?.ligado ? 'O Nexo vai abrir junto com o Windows.' : 'O Nexo não abre mais junto com o Windows.', 'ok')
  } catch (err) { op.checked = !querer; aviso(String(err.message || 'Não consegui mudar essa opção.'), 'erro') }
  finally { op.disabled = false }
})
lerWindows()
