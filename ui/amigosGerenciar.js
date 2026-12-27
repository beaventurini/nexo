// Nexo - adicionar, excluir e bloquear amigos (pedido 24/12).
// - Janela "Gerenciar amigos": adicionar por Nome#TAG, pedidos recebidos e enviados, bloqueados.
//   As listas são buscadas só ao abrir e soltas ao fechar.
// - Menu do botão direito do amigo (menuDireito.js): excluir e bloquear, sempre com confirmação.
;(() => {
  const janela = document.createElement('dialog')
  janela.id = 'dlgAmigos'
  janela.className = 'dlg'
  janela.setAttribute('aria-labelledby', 'gaTitulo')
  janela.innerHTML = `<div class="dlg-cabeca"><h2 id="gaTitulo">Gerenciar amigos</h2><button class="bt pequeno fantasma" data-fechar>Fechar</button></div>
    <form id="gaForm" class="ga-form">
      <input id="gaNome" class="busca" type="text" placeholder="Nome#BR1" aria-label="Nome e tag de quem você quer adicionar" maxlength="40" autocomplete="off" spellcheck="false">
      <button id="gaAdicionar" class="bt primario">Adicionar</button>
    </form>
    <p id="gaMsg" class="mini" role="status"></p>
    <div id="gaListas"></div>`
  const confirma = document.createElement('dialog')
  confirma.id = 'dlgAmigoConfirma'
  confirma.className = 'dlg pequeno'
  confirma.setAttribute('aria-labelledby', 'gaConfTitulo')
  confirma.innerHTML = `<h2 id="gaConfTitulo"></h2><p id="gaConfTexto"></p>
    <div class="dlg-rodape"><button class="bt" data-fechar>Cancelar</button><button id="gaConfSim" class="bt perigo"></button></div>`
  document.body.append(janela, confirma)

  let vez = 0 // descarta a resposta que chega depois de fechar
  let mudando = false
  let alvo = null // { puuid, nome, tipo } esperando confirmação

  const dizer = (texto, erro) => { $('gaMsg').textContent = texto; $('gaMsg').classList.toggle('perigo-texto', !!erro) }

  const GRUPOS = [
    ['recebidos', 'Pedidos recebidos', 'Nenhum pedido recebido.', [['aceitar', 'Aceitar'], ['recusar', 'Recusar']]],
    ['enviados', 'Pedidos enviados', 'Nenhum pedido esperando resposta.', [['cancelar', 'Cancelar pedido']]],
    ['bloqueados', 'Bloqueados', 'Ninguém bloqueado.', [['desbloquear', 'Desbloquear']]],
  ]
  function desenhar(dados) {
    $('gaListas').innerHTML = GRUPOS.map(([chave, titulo, vazio, botoes]) => {
      const l = dados[chave] || []
      return `<h3>${titulo}${l.length ? ` · ${l.length}` : ''}</h3>` + (l.length ? `<ul class="ga-lista">${l.map(p =>
        `<li><span class="ga-nome" title="${esc(p.nome)}">${nomeComTag(p.nome)}</span>${botoes.map(([acaoGa, rotulo]) =>
          `<button class="bt pequeno" data-ga="${acaoGa}" data-puuid="${esc(p.puuid)}" aria-label="${rotulo}: ${esc(p.nome)}">${rotulo}</button>`).join('')}</li>`).join('')}</ul>`
        : `<p class="mini suave">${vazio}</p>`)
    }).join('')
  }
  async function carregar() {
    const minha = ++vez
    if (!$('gaListas').firstChild) $('gaListas').innerHTML = '<p class="suave">Carregando…</p>'
    let dados = null
    try { dados = await api.get('/api/amigos/gerenciar') } catch { /* mostrado abaixo */ }
    if (minha !== vez || !janela.open) return
    if (dados) desenhar(dados)
    else $('gaListas').innerHTML = '<p class="suave">Não consegui carregar os pedidos e bloqueados.</p><button class="bt pequeno" data-ga="tentar">Tentar de novo</button>'
  }

  // Devolve '' se deu certo ou o texto do erro.
  async function enviar(caminho, corpo) {
    if (mudando) return 'Espere o pedido anterior terminar.'
    mudando = true
    for (const b of janela.querySelectorAll('[data-ga], #gaAdicionar')) b.disabled = true
    try { await api.post(caminho, corpo); return '' } catch (e) { return String(e.message || 'O LoL não aceitou o pedido.') } finally {
      mudando = false
      for (const b of janela.querySelectorAll('[data-ga], #gaAdicionar')) b.disabled = false
    }
  }

  $('gaForm').addEventListener('submit', async e => {
    e.preventDefault()
    if (mudando) return
    const nome = $('gaNome').value.trim()
    if (!/^[^#]+#[^\s#]+$/.test(nome)) { dizer('Escreva o nome com a tag, assim: Nome#BR1.', true); $('gaNome').focus(); return }
    dizer('Procurando…')
    const erro = await enviar('/api/amigos/adicionar', { nome })
    dizer(erro || `Pedido enviado para ${nome}.`, erro)
    if (!erro) $('gaNome').value = ''
    if (janela.open) carregar()
  })

  const FEITO = { aceitar: n => `${n} entrou na sua lista de amigos.`, recusar: n => `Pedido de ${n} recusado.`, cancelar: n => `Pedido para ${n} cancelado.`, desbloquear: n => `Você desbloqueou ${n}.` }
  janela.addEventListener('click', async e => {
    if (e.target === janela) return janela.close() // clicou fora da caixa
    const b = e.target.closest('[data-ga]')
    if (!b || mudando) return
    const { ga, puuid } = b.dataset
    if (ga === 'tentar') { $('gaListas').replaceChildren(); return carregar() }
    const nome = b.parentElement.querySelector('.ga-nome').textContent
    dizer('Enviando…')
    const erro = await (ga === 'desbloquear' ? enviar('/api/amigos/desbloquear', { puuid }) : enviar('/api/amigos/responder', { puuid, resposta: ga }))
    dizer(erro || FEITO[ga](nome), erro)
    if (janela.open) carregar()
  })
  janela.addEventListener('close', () => { vez++; $('gaListas').replaceChildren(); $('gaNome').value = ''; dizer('') })
  $('btGerenciarAmigos').addEventListener('click', () => {
    if (E.conexao !== 'conectado') return aviso('O LoL ainda não está conectado.', 'erro')
    janela.showModal()
    $('gaNome').focus()
    carregar()
  })

  // ---- excluir e bloquear, com confirmação ----
  const TIPOS = {
    excluir: { titulo: n => `Excluir ${n} dos amigos?`, botao: 'Excluir', feito: n => `${n} saiu da sua lista de amigos.`,
      texto: 'Vocês deixam de ser amigos. Para voltar, é preciso mandar um novo pedido e a pessoa aceitar.' },
    bloquear: { titulo: n => `Bloquear ${n}?`, botao: 'Bloquear', feito: n => `Você bloqueou ${n}.`,
      texto: 'A pessoa não vai mais poder falar com você e pode sair da sua lista de amigos. Para desfazer o bloqueio, use "Gerenciar amigos".' },
  }
  function perguntar(tipo, a) {
    const t = TIPOS[tipo]
    alvo = { tipo, puuid: a.puuid, nome: a.nome }
    $('gaConfTitulo').textContent = t.titulo(a.nome)
    $('gaConfTexto').textContent = t.texto
    $('gaConfSim').textContent = t.botao
    confirma.showModal() // o foco começa em Cancelar
  }
  confirma.addEventListener('click', e => { if (e.target === confirma) confirma.close() })
  confirma.addEventListener('close', () => { alvo = null })
  $('gaConfSim').addEventListener('click', async () => {
    const p = alvo, b = $('gaConfSim')
    if (!p || b.disabled) return
    b.disabled = true
    const erro = await enviar('/api/amigos/' + p.tipo, { puuid: p.puuid })
    b.disabled = false
    if (alvo === p) confirma.close()
    aviso(erro || TIPOS[p.tipo].feito(p.nome), erro ? 'erro' : 'ok')
  })

  window.itensGerenciarAmigo = a => a.puuid ? [
    ['Excluir amigo…', () => perguntar('excluir', a)],
    ['Bloquear…', () => perguntar('bloquear', a)],
  ] : []
})()
