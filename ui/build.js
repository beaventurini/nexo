// Nexo — janelinha Nexora (runas e build) da seleção de campeões. Usa as funções e o estado `E` do app.js.
// Dados: GET /api/selecao/build; importar: POST /api/selecao/build/runas e /itens. Nada é importado sem clique.
'use strict'

const POUCOS_JOGOS = 200
let build = null, buildCarregando = false, buildFeita = 0, buildEscolhida = 0, buildPedido = 0, buildEraMinhaVez = false

function numerosBuild(o) {
  if (!o || !o.jogos) return ''
  const p = n => String(n).replace('.', ',') + '%'
  const poucos = o.jogos < POUCOS_JOGOS
  return `<span class="mini ${poucos ? 'build-poucos' : 'suave'}">${[o.vitoria != null && p(o.vitoria) + ' de vitória', o.uso != null && p(o.uso) + ' usam',
    poucos ? `só ${o.jogos} jogos: pouco confiável` : `${o.jogos.toLocaleString('pt-BR')} jogos`].filter(Boolean).join(' · ')}</span>`
}
function iconesBuild(lista, extra = '') {
  return (lista || []).map(x => `<span class="build-icone ${extra}" title="${esc(x.nome || '')}">${avatar(x.icone, x.nome || '?')}</span>`).join('')
}
function linhaItens(titulo, grupo, seta) {
  const lista = Array.isArray(grupo) ? grupo : grupo?.itens
  if (!lista?.length) return ''
  return `<div class="build-linha"><b>${titulo}</b><div class="build-icones ${seta ? 'em-ordem' : ''}">${iconesBuild(lista)}</div>${Array.isArray(grupo) ? '' : numerosBuild(grupo)}</div>`
}
function renderBuild() {
  const b = build
  const idCamp = b?.campeaoId || (E.selecao?.minhaSelecao?.campeaoId > 0 ? E.selecao.minhaSelecao.campeaoId : 0)
  $('buildTitulo').textContent = idCamp ? nomeCampeao(idCamp) : 'Nexora'
  $('buildFoto').innerHTML = idCamp ? avatarCampeao(idCamp) : ''
  $('buildNumeros').innerHTML = b?.runas?.[0] && numerosBuild(b.runas[0]) || '<span class="mini suave">As mais usadas no momento</span>'
  if (b) { // enquanto procura, as rotas ficam na tela
    $('rotBuildRota').hidden = !b.temRotas
    $('rotBuildRota').innerHTML = PRIO_ROTAS.map(([v, t]) => `<button class="chip ${v === b.rota ? 'ativo' : ''}" data-build-rota="${v}" aria-pressed="${v === b.rota}">${t}</button>`).join('')
  } else if (!buildCarregando) $('rotBuildRota').hidden = true
  const opcoes = b?.runas || []
  $('buildRunas').innerHTML = opcoes.length ? '<h3>Runas</h3>' + opcoes.map((o, i) => `
    <label class="build-opcao"><input type="radio" name="buildRuna" value="${i}" ${i === buildEscolhida ? 'checked' : ''}>
      <span class="build-opcao-texto"><b>${o.origem === 'opgg' ? 'Mais usadas (OP.GG)' : 'Sugestão do LoL ' + (o.indice + 1)}</b>
      <span class="mini suave">${esc([o.estiloPrincipal, o.estiloSecundario].filter(Boolean).join(' + '))}</span>${numerosBuild(o)}</span>
      <span class="build-arvore"><span class="principal">${iconesBuild(o.runas.slice(0, 4), 'runa')}</span><span>${iconesBuild(o.runas.slice(4, 6), 'runa')}</span><span class="fragmentos">${iconesBuild(o.runas.slice(6), 'runa')}</span></span></label>`).join('') : ''
  const it = b?.itens
  $('buildItens').innerHTML = it ? '<h3>Itens</h3>' + linhaItens('Início', it.inicio) + linhaItens('Botas', it.botas) + linhaItens('Principais', it.principais, true)
    + linhaItens('Prismáticos', it.prismaticos) + linhaItens('Quarto item', it.quarto) + linhaItens('Para o final', it.finais)
    + (b.habilidades?.length ? `<div class="build-linha"><b>Habilidades</b><span>${b.habilidades.map(h => `<kbd>${esc(h)}</kbd>`).join(' → ')}</span></div>` : '') : ''
  $('btBuildTudo').hidden = !(opcoes.length && it)
  $('btBuildRunas').hidden = !opcoes.length
  $('btBuildItens').hidden = !it
  $('btBuildRunas').classList.toggle('primario', !it)
  $('buildFonte').hidden = !b?.opgg
}
function infoBuild(texto) { $('buildInfo').textContent = texto || ''; $('buildInfo').hidden = !texto }

async function carregarBuild(rota) {
  const pedido = ++buildPedido
  build = null; buildEscolhida = 0; buildCarregando = true
  if (E.selecao) renderPainelBuild(E.selecao, ehArena(E.selecao))
  $('buildTrocar').hidden = true
  renderBuild(); infoBuild('Procurando a build…')
  let b = null
  try { b = await api.get('/api/selecao/build' + (rota ? '?rota=' + encodeURIComponent(rota) : '')) } catch { /* mensagem abaixo */ }
  if (pedido !== buildPedido) return // já pediu outra
  build = b; buildCarregando = false
  renderBuild()
  if (E.selecao) renderPainelBuild(E.selecao, ehArena(E.selecao))
  
  infoBuild(!b ? E.selecao?.minhaSelecao?.campeaoId > 0 ? 'Não achei a build agora. Tente de novo daqui a pouco.' : 'Escolha um campeão primeiro. Depois é só abrir aqui de novo.'
    : !b.opgg ? (b.runas.length ? 'O OP.GG não respondeu. Dá para usar as sugestões de runas do próprio LoL.' : 'O OP.GG não respondeu. Tente de novo daqui a pouco.')
      : !b.itens && !b.runas.length ? 'O OP.GG não tem build para esse campeão nessa rota.' : '')
}
// Na versão 2 a build abre numa janela própria, por cima do LoL (no modo teste, num popup do navegador).
function abrirBuild() {
  if (document.documentElement.dataset.versao === '2') {
    if (window.ApiMock) return void window.open('janelaBuild.html?mock=1', 'nexoBuild', 'popup,width=560,height=820')
    return void api.post('/api/janela/build').catch((e) => aviso(e.message || 'Não consegui abrir a janela de build.', 'erro'))
  }
  if ($('dlgBuild').open) return
  $('dlgBuild').showModal()
  const id = E.selecao?.minhaSelecao?.campeaoId
  if (build && build.campeaoId === id) return // já está carregada: não pede de novo
  carregarBuild()
}

// Botão Nexora, ao lado das runas: abre a janela e mostra em que pé está o automático.
function renderPainelBuild(s, arena) {
  $('btBuild').hidden = !arena && s.temRunas === false && !s.temFeiticos
  const a = E.buildAuto, liga = !!E.config?.buildAutomatica, feito = buildFeita === s.minhaSelecao?.campeaoId && buildFeita > 0
  $('buildEstado').textContent = a?.etapa === 'buscando' ? 'Buscando…' : a?.etapa === 'falhou' && !feito ? 'Precisa de você' : feito ? 'Importadas ✓' : liga ? 'Automático ligado' : 'Buscar na internet'
  $('btBuild').classList.toggle('atencao', a?.etapa === 'falhou' && !feito)
  $('btBuild').classList.toggle('feito', feito)
}
// evento do servidor: {campeaoId, etapa: 'buscando'|'feito'|'falhou', runas, itens, mensagem}
function aoBuildAuto(d) {
  E.buildAuto = d
  if (!d) { buildFeita = 0; return }
  if (d.runas) carregarRunas()
  if (d.etapa === 'feito') {
    buildFeita = d.campeaoId
    aviso([d.runas && 'runas', d.itens && 'itens', d.feiticos && 'feitiços'].filter(Boolean).join(', ') + ' de ' + nomeCampeao(d.campeaoId) + ' no LoL.', 'ok')
  } else if (d.etapa === 'falhou') aviso((/^Sem página livre/.test(d.mensagem) ? 'Você não tem página de runas livre. Clique em "Nexora" para escolher qual trocar.' : 'Não consegui colocar a build sozinho: ' + d.mensagem), 'erro')
}

// Devolve true se deu certo. Sem página livre: mostra a escolha de qual página trocar.
async function importarBuild(oque, extra = {}) {
  const o = build?.runas?.[buildEscolhida]
  const base = { campeaoId: build.campeaoId, ...(build.temRotas ? { rota: build.rota } : {}) }
  try {
    await api.post('/api/selecao/build/' + oque, oque === 'runas' ? { ...base, origem: o.origem, indice: o.indice, ...extra } : base)
    return true
  } catch (e) {
    const msg = String(e.message || 'Algo deu errado.')
    if (oque === 'runas' && /^Sem página livre/.test(msg)) {
      await carregarRunas()
      const editaveis = E.runas.filter(r => r.editavel !== false)
      preencherSelect($('buildPagina'), editaveis, null)
      $('buildTrocar').hidden = !editaveis.length
      if (editaveis.length) { $('buildPagina').focus(); return false }
    }
    aviso(msg, 'erro')
    return false
  }
}
async function cliqueImportar(runas, itens, extra) {
  if (!build) return
  const bts = [...$('dlgBuild').querySelectorAll('button:not([data-fechar])')]
  bts.forEach(b => { b.disabled = true })
  try {
    const okItens = itens ? await importarBuild('itens') : null
    const okRunas = runas ? await importarBuild('runas', extra) : null
    if (okRunas) carregarRunas()
    if (okRunas || okItens) buildFeita = build.campeaoId
    const feitos = [okRunas && 'Runas', okItens && 'Itens'].filter(Boolean)
    if (feitos.length) aviso(feitos.join(' e ') + ' no LoL!' + (okItens ? ' Os itens aparecem na loja, dentro da partida.' : ''), 'ok')
    if (okRunas !== false && okItens !== false) $('dlgBuild').close()
  } finally { bts.forEach(b => { b.disabled = false }) }
}

// Chamado pelo renderSelecao (app.js) a cada mudança da seleção.
function renderBotaoBuild(s, arena) {
  renderPainelBuild(s, arena)
  const d = $('dlgBuild'), ms = s.minhaSelecao || {}
  const minhaVez = !!s.minhaVez && !ms.confirmado
  // chegou a vez de escolher/banir com a janelinha aberta: ela sai da frente
  if (d.open && minhaVez && !buildEraMinhaVez) d.close()
  buildEraMinhaVez = minhaVez
  if (d.open && build && ms.campeaoId > 0 && ms.campeaoId !== build.campeaoId) carregarBuild()
}
function fecharBuild() { buildPedido++; build = null; buildFeita = 0; buildCarregando = false; E.buildAuto = null; buildEraMinhaVez = false; if ($('dlgBuild').open) $('dlgBuild').close() }

$('btBuild').addEventListener('click', abrirBuild)
$('rotBuildRota').addEventListener('click', e => { const v = e.target.closest('[data-build-rota]')?.dataset.buildRota; if (v) carregarBuild(v) })
$('buildRunas').addEventListener('change', e => { if (e.target.name === 'buildRuna') { buildEscolhida = Number(e.target.value); $('buildTrocar').hidden = true; if (E.selecao) renderPainelBuild(E.selecao, ehArena(E.selecao)) } })
$('btBuildTudo').addEventListener('click', () => cliqueImportar(true, true))
$('btBuildRunas').addEventListener('click', () => cliqueImportar(true, false))
$('btBuildItens').addEventListener('click', () => cliqueImportar(false, true))
$('btBuildTrocar').addEventListener('click', () => cliqueImportar(true, false, { substituirPaginaId: Number($('buildPagina').value), confirmar: true }))
