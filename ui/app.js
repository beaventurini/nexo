// Nexo — interface. JS puro, sem bibliotecas.
// Segue docs/contrato-api.md (v2): SSE em /api/eventos + GET de listas + POSTs em /api/...
// Com ?mock=1 usa window.ApiMock (mock.js), que simula tudo sem o LoL.
'use strict'

// ---------- API (real ou de teste) ----------
// Chave vem no fragmento da URL (#CHAVE). fetch manda header x-chave; EventSource e <img> usam ?k=.
const params = new URLSearchParams(location.search)
const visual2 = document.documentElement.dataset.visual === '2'
const CHAVE = decodeURIComponent(location.hash.slice(1)) // fica no # para o F5 continuar funcionando
function comChave(p) { return CHAVE ? p + (p.includes('?') ? '&' : '?') + 'k=' + encodeURIComponent(CHAVE) : p }

const ApiReal = {
  async post(caminho, corpo) {
    const r = await fetch(caminho, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-chave': CHAVE },
      body: JSON.stringify(corpo || {}),
    })
    const dados = await r.json().catch(() => ({}))
    if (!r.ok) {
      if (dados.erro) throw new Error(dados.erro)
      if (r.status === 401) throw new Error('A janela perdeu a autorização. Feche e abra o Nexo de novo.')
      if (r.status === 503) throw new Error('O LoL está fechado. Abra o LoL e faça login.')
      throw new Error('O LoL não aceitou o pedido.')
    }
    return dados
  },
  async get(caminho) {
    const r = await fetch(caminho, { headers: { 'x-chave': CHAVE } })
    if (!r.ok) throw new Error('indisponível')
    return r.json()
  },
  eventos(aoReceber, aoMudarServidor) {
    const es = new EventSource(comChave('/api/eventos'))
    es.onopen = () => aoMudarServidor(true)
    es.onerror = () => aoMudarServidor(false)
    es.onmessage = e => { try { aoReceber(JSON.parse(e.data)) } catch {} }
  },
  // caminho = imagem do próprio client (/lol-game-data/assets/...), servida pelo proxy /api/img
  video(caminho) { return comChave('/api/video?p=' + encodeURIComponent(caminho)) },
  img(caminho) { return caminho ? comChave('/api/img?p=' + encodeURIComponent(caminho)) : null },
}
const api = window.ApiMock || ApiReal

// ---------- Textos e dados fixos ----------
const FILAS_INFO = {
  430: { desc: 'Sem bans. A mais rápida.', simples: true },
  480: { desc: 'Partida mais curta.', simples: true },
  490: { desc: 'Partida mais curta.', simples: true },
  400: { desc: 'Com bans e escolha de rota.' },
  450: { desc: 'Uma rota só, campeão aleatório.', simples: true },
  420: { desc: 'Vale elo. Sozinho ou em dupla.', simples: true },
  440: { desc: 'Vale elo. Em grupo.' },
}
// só até /api/filas responder (a lista real, com os modos do momento, vem do LoL)
const FILAS_PADRAO = []
const FILAS_COM_ROTA = [400, 420, 440, 480, 490]
const ROTAS = { TOP: 'Topo', JUNGLE: 'Selva', MIDDLE: 'Meio', BOTTOM: 'Atirador', UTILITY: 'Suporte', FILL: 'Qualquer', UNSELECTED: '', '': '' }
const TIERS = {
  IRON: 'Ferro', BRONZE: 'Bronze', SILVER: 'Prata', GOLD: 'Ouro', PLATINUM: 'Platina', EMERALD: 'Esmeralda',
  DIAMOND: 'Diamante', MASTER: 'Mestre', GRANDMASTER: 'Grão-Mestre', CHALLENGER: 'Desafiante',
}
// Reserva (e simulador) quando /api/feiticos falha. `modos` como no summoner-spells.json do LoL (checkup 19/12),
// para feiticosDoModo filtrar igual: Rift, URF (sem Teleporte), ARAM (Clareza e Marca) e Desordem (sem Exaustão).
const F_RIFT = ['CLASSIC', 'URF', 'ARAM', 'KIWI'], F_SO_RIFT = ['CLASSIC'], F_ARAM = ['ARAM', 'KIWI']
const FEITICOS_PADRAO = [
  { id: 4, nome: 'Flash', modos: F_RIFT }, { id: 14, nome: 'Incendiar', modos: F_RIFT }, { id: 12, nome: 'Teleporte', modos: F_SO_RIFT },
  { id: 11, nome: 'Golpear', modos: ['CLASSIC', 'URF'] }, { id: 7, nome: 'Curar', modos: F_RIFT },
  { id: 3, nome: 'Exaustão', modos: ['CLASSIC', 'URF', 'ARAM'] }, { id: 6, nome: 'Fantasma', modos: F_RIFT },
  { id: 21, nome: 'Barreira', modos: F_RIFT }, { id: 1, nome: 'Purificar', modos: F_RIFT },
  { id: 13, nome: 'Clareza', modos: F_ARAM }, { id: 32, nome: 'Marca', modos: F_ARAM },
]
const JOGO_TXT = { inQueue: 'Na fila', championSelect: 'Escolhendo campeão', inGame: 'Em partida', outOfGame: '' }

// ---------- Estado ----------
const E = {
  servidorOk: true, conexao: 'procurando', fase: 'Nenhuma',
  perfil: null, lobby: null, amigos: [], voice: null, fimDeJogo: null,
  fila: null, partida: null, selecao: null, config: {},
  campeoes: [], feiticos: FEITICOS_PADRAO, runas: [], filas: FILAS_PADRAO,
  escolhaLocal: null, ultimaFase: null, ultimaFilaId: null,
  filtro: '', favRotas: new Map(), favFiltro: null, skins: [], skinsDe: null,
}
const $ = id => document.getElementById(id)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const normal = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const agora = () => Date.now()
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }

// ---------- Avisos ----------
function aviso(texto, tipo = '') {
  const d = document.createElement('div')
  d.className = 'aviso ' + tipo
  d.textContent = texto
  // o mesmo aviso não aparece empilhado: o antigo sai e o novo entra
  for (const v of [...$('avisos').children]) if (v.textContent === texto) v.remove()
  $('avisos').appendChild(d)
  while ($('avisos').children.length > 3) $('avisos').firstChild.remove()
  setTimeout(() => d.remove(), tipo === 'erro' ? 7000 : 4000)
}
async function acao(caminho, corpo, sucesso) {
  try {
    const r = await api.post(caminho, corpo)
    if (sucesso) aviso(typeof sucesso === 'function' ? sucesso(r) : sucesso, 'ok')
    return r || { ok: true }
  } catch (e) {
    const msg = String(e.message || 'Algo deu errado.').replace(/\.?$/, '.')
    aviso(msg + ' Tente de novo.', 'erro')
    return null
  }
}

// partes que só carregam quando a tela delas abre: um arquivo .js e a folha de estilo comum a elas
const partes = {}
function carregarParte(nome) {
  const por = (tag, attrs) => new Promise((ok, falha) => { const x = Object.assign(document.createElement(tag), attrs, { onload: ok, onerror: () => { x.remove(); falha(new Error('Não consegui abrir essa tela.')) } }); document.head.append(x) })
  const uma = (chave, tag, attrs) => (partes[chave] ??= por(tag, attrs).catch(e => { delete partes[chave]; throw e }))
  return Promise.all([uma('css', 'link', { rel: 'stylesheet', href: 'telas.css' }), uma(nome, 'script', { src: nome + '.js' })])
}

// ---------- Imagens (do client; se falhar, iniciais coloridas) ----------
function iniciais(nome) {
  const p = String(nome || '?').trim().split(/\s+/)
  return ((p[0] || '?')[0] + (p[1] ? p[1][0] : (p[0][1] || ''))).toUpperCase()
}
function corDe(txt) { let h = 0; for (const c of String(txt)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'cor' + (h % 8) }
const caminhoCampeao = id => (E.campeoes.find(c => c.id === id) || {}).icone || `/lol-game-data/assets/v1/champion-icons/${id}.png`
const caminhoIcone = id => `/lol-game-data/assets/v1/profile-icons/${id}.jpg`
function avatar(caminho, nome, extra = '') {
  const src = api.img(caminho)
  if (!src) return `<div class="avatar ${corDe(nome)} ${extra}">${esc(iniciais(nome))}</div>`
  return `<div class="avatar ${extra}" data-ini="${esc(iniciais(nome))}" data-cor="${corDe(nome)}"><img src="${esc(src)}" alt="" loading="lazy"></div>`
}
const avatarVazio = (extra = '') => `<div class="avatar vazio ${extra}">?</div>`
const avatarCampeao = (id, extra = '') => id ? avatar(caminhoCampeao(id), nomeCampeao(id), extra) : avatarVazio(extra)
document.addEventListener('error', e => {
  const img = e.target
  if (img.tagName !== 'IMG') return
  if (img.closest('.arte')) {
    // ARAM: tenta uma vez o caminho reserva (arte antiga); sem nenhuma arte, ficam as iniciais por baixo
    const reserva = img.dataset.reserva
    if (reserva) { delete img.dataset.reserva; img.src = reserva; return }
    img.remove(); return
  }
  const box = img.closest('.avatar')
  if (!box) {
    // arte que o LoL não entregou: some o desenho de imagem quebrada, o nome continua
    img.classList.add('semImagem')
    img.addEventListener('load', () => img.classList.remove('semImagem'), { once: true })
    return
  }
  box.classList.add(box.dataset.cor || 'cor0')
  box.textContent = box.dataset.ini || '?'
}, true)
const nomeCampeao = id => (E.campeoes.find(c => c.id === id) || E.campeoes.find(c => c.id === id % 10000) || {}).nome || (id ? 'Campeão ' + id : '')

// ---------- Preferências (tema, só visual) ----------
function lerPref(k, padrao) { try { return localStorage.getItem('nexo.' + k) || padrao } catch { return padrao } }
function salvarPref(k, v) { try { localStorage.setItem('nexo.' + k, v) } catch {} }
function aplicarTema(t) {
  document.body.classList.toggle('temaClaro', t === 'claro')
  document.body.classList.toggle('temaEscuro', t !== 'claro')
  salvarPref('tema', t)
}

// ---------- Telas ----------
const TELAS = ['telaConectando', 'telaInicio', 'telaLobby', 'telaFila', 'telaPartida', 'telaSelecao', 'telaJogo', 'telaReconectar', 'telaFim']
const TELA_DA_FASE = {
  Nenhuma: 'telaInicio', Lobby: 'telaLobby', Fila: 'telaFila', PartidaEncontrada: 'telaPartida',
  SelecaoCampeoes: 'telaSelecao', EmJogo: 'telaJogo', FimDeJogo: 'telaFim', Reconectar: 'telaReconectar',
}
function mostrar(tela) {
  for (const t of TELAS) $(t).hidden = t !== tela
  if (tela !== 'telaInicio' && typeof fecharPasse === 'function') fecharPasse() // passe.js
  document.body.classList.toggle('emSelecao', tela === 'telaSelecao')
  if (tela !== 'telaSelecao') document.body.classList.remove('arena')
}

// Só mexe na página se o conteúdo mudou de verdade. Uso: pinta.idDoElemento = html
const pintado = new Map()
const pinta = new Proxy({}, { set(_, id, html) {
  if (pintado.get(id) !== html) { $(id).innerHTML = html; pintado.set(id, html) }
  return true
} })
// Vários avisos do LoL seguidos viram um desenho só. Com a janela minimizada, nada é desenhado até ela voltar.
let desenhoPedido = false
function pedirDesenho() {
  if (desenhoPedido) return
  desenhoPedido = true
  requestAnimationFrame(() => { desenhoPedido = false; renderTudo() })
}
const naTela = id => !$(id).hidden
// Fora da seleção, solta a grade e as artes: em partida elas só ocupariam memória.
function esvaziarSelecao() {
  if (!$('gradeCampeoes').firstChild && !$('meuTime').firstChild) return
  for (const id of ['meuTime', 'listaBans', 'listaBansInimigo', 'listaInimigo', 'cromas', 'gradeCampeoes', 'skins', 'previa']) {
    $(id).innerHTML = ''; pintado.delete(id)
    delete $(id).dataset.html; delete $(id).dataset.chave
  }
  ultimaGrade = ''
}
function renderTudo() {
  renderConexao()
  if (document.body.classList.contains('emJogo') !== naTela('telaJogo')) {
    document.body.classList.toggle('emJogo', naTela('telaJogo'))
    window.EfeitosSkin?.atualizar()
  }
  // desenha só a tela que está aberta
  renderPerfil()
  if (naTela('telaInicio')) renderFilas()
  if (naTela('telaLobby') || !E.lobby) renderLobby()
  if (naTela('telaFila')) renderFila()
  if (naTela('telaPartida')) renderPartida()
  if (naTela('telaSelecao')) renderSelecao()
  else if (E.fase !== 'SelecaoCampeoes') esvaziarSelecao()
  renderFim(); renderVoice(); renderConfig()
  if (!naTela('telaSelecao') && !naTela('telaJogo')) renderAmigos()
  if (typeof renderPenalidade === 'function') renderPenalidade() // extras.js: fila bloqueada depois de dodge
  renderConvitesRecebidos()
  if (typeof renderChatSala === 'function') renderChatSala() // chat.js
  if (typeof conferirPerfilAberto === 'function') conferirPerfilAberto() // perfil.js
  if (typeof window.clienteAtualizar === 'function') window.clienteAtualizar() // cliente.js (versão 2)
}

// ---------- Convites recebidos (aceitar/recusar é sempre um clique do jogador) ----------
function renderConvitesRecebidos() {
  const lista = E.conexao === 'conectado' ? (E.convitesRecebidos || []) : []
  const caixa = $('convitesRecebidos')
  if (!caixa) return
  caixa.hidden = !lista.length
  caixa.innerHTML = lista.map(c => `<div class="convite-recebido" role="alert">
      <div class="convite-txt"><b>${nomeComTag(c.de)}</b> te convidou para <b>${esc(nomeFila(c.fila))}</b>
        ${c.podeAceitar ? '' : '<div class="mini suave">O LoL não deixa aceitar agora.</div>'}</div>
      <div class="convite-bts">
        <button class="bt pequeno" data-convite-aceitar="${esc(c.id)}" ${c.podeAceitar ? '' : 'disabled'}>Aceitar</button>
        <button class="bt pequeno fantasma" data-convite-recusar="${esc(c.id)}">Recusar</button>
      </div>
    </div>`).join('')
}

function renderConexao() {
  const pil = $('statusConexao')
  let tela = TELA_DA_FASE[E.fase] || 'telaInicio'
  if (!E.servidorOk) {
    pil.textContent = 'Nexo parado'; pil.className = 'pilula erro'
    $('conectandoTitulo').textContent = 'O Nexo parou de responder'
    $('conectandoTexto').textContent = 'Feche esta janela e abra o Nexo de novo pelo atalho.'
    // nada da tela anterior fica: sem botão de abrir o LoL, sem símbolo de carregando, sem aviso de login
    $('btAbrirLol').hidden = true
    $('conectandoGiro').hidden = true
    $('conectandoLogin').hidden = true
    tela = 'telaConectando'
  } else if (E.conexao !== 'conectado') {
    pil.className = 'pilula'
    const fechado = E.conexao === 'desconectado'
    // v10: o app abre o LoL sozinho; o evento abrirLol diz em que pé está
    const a = E.abrirLol || {}
    // selo conforme o estado (antes "LoL fechado" aparecia até quando o LoL não abriu ou faltava o Riot Client)
    const SELO = { abrindo: 'Abrindo o LoL…', carregando: 'LoL carregando…', esperandoLogin: 'Esperando login', semRiotClient: 'Sem Riot Client', desistiu: 'LoL não abriu' }
    pil.textContent = SELO[a.status] || (fechado ? 'LoL fechado' : 'Procurando o LoL…')
    const TIT = { parado: 'O LoL não está aberto', abrindo: 'Abrindo o LoL…', carregando: 'O LoL está carregando…',
      esperandoLogin: 'Quase lá!', semRiotClient: 'Não achei o Riot Client', desistiu: 'O LoL não abriu' }
    $('conectandoTitulo').textContent = TIT[a.status] || (fechado ? 'O LoL foi fechado' : 'Procurando o LoL…')
    $('conectandoTexto').textContent = a.mensagem || 'Abra o League of Legends e faça login. Esta janela ' + (fechado ? 'reconecta' : 'conecta') + ' sozinha.'
    $('conectandoLogin').hidden = a.status !== 'esperandoLogin'
    const esperando = !a.status || ['abrindo', 'carregando', 'esperandoLogin'].includes(a.status)
    $('conectandoGiro').hidden = !esperando
    const bt = $('btAbrirLol')
    bt.hidden = !(a.status === 'parado' || a.status === 'semRiotClient' || a.status === 'desistiu' || (fechado && !a.status))
    bt.textContent = a.status === 'desistiu' || a.status === 'semRiotClient' ? 'Tentar abrir de novo' : 'Abrir LoL'
    tela = 'telaConectando'
  } else {
    pil.textContent = 'Conectado'; pil.className = 'pilula ok'
    // partida antiga aberta do histórico: usa a tela de pós-jogo (só fora de fila/seleção/jogo)
    if (E.partidaAberta && (tela === 'telaInicio' || tela === 'telaLobby')) tela = 'telaFim'
    // versão 2: na sala ou na fila dá para olhar as outras abas, como no client (cliente.js)
    if (window.clFora && (tela === 'telaLobby' || tela === 'telaFila')) tela = 'telaInicio'
  }
  const conectado = E.servidorOk && E.conexao === 'conectado'
  $('btFecharUx').disabled = !conectado
  $('btAbrirUx').disabled = !conectado
  document.body.classList.toggle('semLol', !conectado) // sem o LoL, voz e amigos não funcionam: saem da tela
  mostrar(tela)
}

function textoRanque(r) {
  if (!r || !r.tier || r.tier === 'NONE' || r.tier === 'UNRANKED') return ''
  const alto = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(r.tier)
  return (TIERS[r.tier] || r.tier) + (alto || !r.divisao || r.divisao === 'NA' ? '' : ' ' + r.divisao) + (r.pdl != null ? ` · ${r.pdl} PDL` : '')
}
function renderPerfil() {
  const p = E.perfil
  if (!p) { pinta.perfil = ''; return }
  const rq = p.ranque && typeof p.ranque === 'object' ? p.ranque : {}
  const solo = textoRanque(rq.solo), flex = textoRanque(rq.flex)
  // uma fila por linha: junto, o texto quebrava no meio ("45 / PDL")
  const linhasRanque = [solo ? 'Solo/Duo: ' + solo : 'Sem ranque', flex && 'Flex: ' + flex].filter(Boolean)
  pinta.perfil = `${p.iconeId != null ? avatar(caminhoIcone(p.iconeId), p.nome) : avatarVazio()}
    <button class="perfil-abrir" title="Ver seu perfil"><div class="nome">${esc(p.nome)}</div>
    <div class="suave">Nível ${esc(p.nivel ?? '?')}<br>${linhasRanque.map(esc).join('<br>')}</div></button>`
}

// Filas: a lista vem do LoL (/api/filas: {id, nome, descricao, mapa, modo, categoria, rotativo}).
// Grupos como no client: modos do momento (rotativos/eventos) no topo, normais, ranqueadas.
// "Seus modos": favoritos (estrela) + últimos jogados, primeiro de tudo.
const filasFav = new Set(lerPref('filasFav', '').split(',').filter(Boolean).map(Number))
let filasRecentes = lerPref('filasRecentes', '').split(',').filter(Boolean).map(Number)
let abaFila = lerPref('abaFila', 'jogar')
let filaEscolhida = Number(lerPref('filaEscolhida', '0')) || 0
function grupoFila(f) {
  const c = String(f.categoria || '').toLowerCase()
  if (f.rotativo || f.evento || /destaque|evento|rotativ|alternativ/.test(c)) return 'momento'
  if (/ranq|rank/.test(c) || f.ranqueada === true) return 'ranqueada'
  if (/coop|ia|bot/.test(c)) return 'coop'
  // treino e personalizada já têm botões próprios em "Sem fila": não repetem na lista
  if (/treino|pratica|personaliz|custom|tutorial/.test(c)) return 'oculta'
  return 'normal'
}
function lembrarFila(id) {
  filasRecentes = [id, ...filasRecentes.filter(x => x !== id)].slice(0, 6)
  salvarPref('filasRecentes', filasRecentes.join(','))
}
function renderFilas() {
  const todas = E.filas.filter(f => (f.disponivel !== false || f.motivoIndisponivel) && grupoFila(f) !== 'oculta').map(f => ({ ...f, desc: [f.descricao, FILAS_INFO[f.id]?.desc].find(t => t && !/^\s*\d+\s*$/.test(t)) || '' }))
  const porId = new Map(todas.map(f => [Number(f.id), f]))
  // últimos jogados: o que este app criou + as filas do histórico de partidas
  const doHist = (typeof pj !== 'undefined' && Array.isArray(pj.historico) ? pj.historico : []).map(m => Number(m.fila))
  // favoritos e últimos jogados são seções separadas; um modo pode estar nas duas
  const favs = [...filasFav].filter(id => porId.has(id)).map(id => porId.get(id))
  const recentes = [...new Set([...filasRecentes, ...doHist])].filter(id => porId.has(id)).slice(0, 4).map(id => porId.get(id))
  // como no client: um clique escolhe o modo, o botão embaixo cria a sala (duplo clique também)
  const visiveis = todas.filter(f => (grupoFila(f) === 'coop') === (abaFila === 'coop'))
  const podem = visiveis.filter(f => f.disponivel !== false)
  if (!podem.some(f => Number(f.id) === filaEscolhida)) filaEscolhida = Number((recentes.find(f => podem.includes(f)) || podem[0])?.id) || 0
  const linha = f => {
    const id = Number(f.id), fav = filasFav.has(id), off = f.disponivel === false, sel = id === filaEscolhida
    return `<div class="fila-card"><button class="bt fila-bt ${sel ? 'sel' : ''}" role="radio" aria-checked="${sel}" data-escolher-fila="${id}" ${off ? 'disabled' : ''}><b>${esc(f.nome)}</b><small>${esc(off ? (f.motivoIndisponivel || 'Indisponível agora') : f.desc)}</small></button>
      <button class="fila-fav ${fav ? 'on' : ''}" data-fila-fav="${id}" title="${fav ? 'Tirar dos favoritos' : 'Favoritar: aparece em Jogar de novo'}" aria-label="${fav ? 'Tirar dos favoritos' : 'Favoritar'}">${fav ? '★' : '☆'}</button></div>`
  }
  const coluna = (tit, sub, fs) => fs.length ? `<section class="mapa" role="radiogroup" aria-label="${esc(tit)}"><h3>${esc(tit)}</h3><p class="mini suave">${esc(sub)}</p>${fs.map(linha).join('')}</section>` : ''
  const criar = () => { const f = porId.get(filaEscolhida); return f ? `<div class="criar-sala"><button class="bt grande primario" data-fila="${filaEscolhida}">Criar sala: ${esc(f.nome)}</button></div>` : '' }
  // abas: Jogar | Contra a IA | Personalizada e treino (a escolha fica salva)
  const coop = todas.filter(f => grupoFila(f) === 'coop')
  if (abaFila === 'coop' && !coop.length) abaFila = 'jogar'
  for (const b of document.querySelectorAll('[data-aba-fila]')) {
    const on = b.dataset.abaFila === abaFila
    b.classList.toggle('ativa', on); b.setAttribute('aria-selected', on)
    if (b.dataset.abaFila === 'coop') b.hidden = !coop.length
  }
  $('boxTreino').hidden = abaFila !== 'treino'
  $('abaHistorico').hidden = abaFila !== 'historico'
  for (const [id, aba] of [['abaPerfil', 'perfil'], ['abaColecao', 'colecao'], ['abaReplays', 'replays'], ['abaClash', 'clash']]) if ($(id)) $(id).hidden = abaFila !== aba // colecao.js
  let html = ''
  if (abaFila === 'coop') html = `<div class="mapas">${coluna('Contra a IA', 'Você e seu time contra bots', coop)}</div>` + criar()
  else if (abaFila === 'jogar') {
    const atalhos = [...new Set([...favs, ...recentes])].filter(f => podem.includes(f)).slice(0, 5)
    const mapa = f => { const m = String(f.modo || '').toUpperCase(); return m === 'TFT' ? 'tft' : m === 'CHERRY' ? 'arena' : /^(ARAM|KIWI)/.test(m) ? 'aram' : 'rift' }
    const de = k => visiveis.filter(f => mapa(f) === k)
    html = (atalhos.length ? `<div class="jogar-de-novo"><span class="mini suave">Jogar de novo:</span>${atalhos.map(f => `<button class="bt pequeno fantasma" data-fila="${esc(f.id)}" title="Cria a sala direto">${filasFav.has(Number(f.id)) ? '★ ' : ''}${esc(f.nome)}</button>`).join('')}</div>` : '')
      + `<div class="mapas">${coluna("Summoner's Rift", '5 contra 5, três rotas', de('rift'))}${coluna('Abismo Uivante', '5 contra 5, uma rota só', de('aram'))}${coluna('Arena', 'Equipes pequenas, várias rodadas', de('arena'))}${coluna('Teamfight Tactics', 'Batalha de 8 jogadores', de('tft'))}</div>` + criar()
    if (!todas.length) html = '<p class="suave">Carregando os modos de jogo…</p>'
  }
  if ($('listaFilas').dataset.html !== html) { $('listaFilas').innerHTML = html; $('listaFilas').dataset.html = html }
}
function nomeFila(f) {
  if (f == null || f === '') return 'Sala'
  const achada = E.filas.find(x => String(x.id) === String(f))
  return achada ? achada.nome : (isNaN(f) ? String(f) : 'Fila ' + f)
}

function souEuMembro(m) { return m.souEu || (E.perfil && m.nome && m.nome === E.perfil.nome) }
function renderLobby() {
  const l = E.lobby
  if (!l) { if (typeof renderMudarModo === 'function') renderMudarModo(); return } // fecha a janela de modos se a sala acabou
  // personalizada: o nome da sala em cima e, embaixo, mapa, tamanho e tipo de escolha, como no client
  $('lobbyFila').textContent = l.personalizada ? l.nome || 'Sala personalizada' : 'Sala: ' + nomeFila(l.fila)
  if (l.personalizada) $('lobbyFila').insertAdjacentHTML('beforeend', `<small class="sala-resumo">${esc([{ 11: 'Summoner’s Rift', 12: 'Howling Abyss' }[l.mapaId], l.tamanhoTime && `${l.tamanhoTime}v${l.tamanhoTime}`, ESCOLHAS_SALA[l.escolha]].filter(Boolean).join(' • '))}</small>`)
  else botsDoModo = null
  const membros = l.membros || []
  // vagas: usa l.vagas se o backend mandar; senão só nas filas conhecidas de 5 jogadores (Arena etc. ficam sem)
  const tft = !!window.ehSalaTft?.(l)
  const max = tft ? Math.max(8, l.vagas || 0) : l.vagas || (!l.personalizada && FILAS_INFO[l.fila] ? 5 : 0)
  const vagas = Math.max(0, max - membros.length)
  const eu = membros.find(souEuMembro)
  // por que o LoL não deixa procurar (pedido 20/12): rota só é citada nos modos que têm rota
  const MOTIVOS_BUSCA = {
    QueueDisabled: 'Esta fila está fechada agora.', QueueUnavailable: 'Esta fila está fechada agora.',
    PlayerTimedRestriction: 'Você está com tempo de espera por ter saído de uma partida.',
    PlayerDodgeRestriction: 'Você está com tempo de espera por dodge.', PlayerReadyCheckFailRestriction: 'Você está com tempo de espera por não aceitar uma partida.',
    PlayerLeaverBusterLowPriorityRestriction: 'Você está em baixa prioridade.', PlayerLevelRestriction: 'Sua conta ainda não tem nível para esta fila.',
    TeamMinSizeRestriction: 'Faltam jogadores na sala para esta fila.', TeamMaxSizeRestriction: 'Tem jogadores demais na sala para esta fila.',
    TeamSizeRestriction: 'O tamanho da sala não serve para esta fila.', TeamDivisionRestriction: 'A diferença de elo na sala é grande demais.',
    PrerequisiteQueuesNotPlayedRestriction: 'Você precisa jogar outra fila antes de liberar esta.',
    PlayerAvailableChampionsRestriction: 'Você não tem campeões suficientes para esta fila.', PlayerInGameRestriction: 'Alguém da sala ainda está numa partida.',
    PlayerBannedRestriction: 'A conta está bloqueada nesta fila.', PlayerRankedSuspensionRestriction: 'A conta está suspensa nas ranqueadas.',
    GatekeeperRestricted: 'Alguém da sala ainda não pode entrar nesta fila.',
    // equipes (Arena / Double Up), textos baseados nos do próprio LoL
    TooManyIncompleteSubteamsRestriction: 'Só pode haver uma equipe incompleta: juntem-se nas mesmas equipes.',
    CherryPartyIneligibleSize: 'O tamanho do grupo não serve para este modo da Arena.',
    CherryGladiatorPartySize: 'Gladiadores com pontuação alta só podem jogar sozinhos, em dupla ou com 16 pessoas.',
    CherryGladiatorRatingDelta: 'A diferença de pontuação de Gladiador entre vocês é grande demais.',
    DoubleUpTeamSizeRestriction: 'As equipes precisam ter o mesmo número de pessoas.',
  }
  // o LoL às vezes muda maiúsculas/minúsculas do código: compara sem diferenciar
  const MOTIVOS_MIN = Object.fromEntries(Object.entries(MOTIVOS_BUSCA).map(([k, v]) => [k.toLowerCase(), v]))
  const motivoSemBusca = (cods, rota) => {
    const txt = [...new Set((cods || []).map(c => MOTIVOS_MIN[String(c).toLowerCase()]).filter(Boolean))]
    if (txt.length) return 'Ainda não dá para procurar: ' + txt.join(' ')
    if (rota) return 'Ainda não dá para procurar. Confira as rotas de todos na sala.'
    return 'O LoL ainda não deixa procurar nesta fila. Ela pode estar fechada neste horário.'
  }
  const semRota = ['CHERRY', 'ARAM', 'KIWI', 'TFT'].includes(l.modo) // Arena, ARAM e TFT não têm rota
  const precisaRota = !semRota && ('mostrarRotas' in l ? !!l.mostrarRotas : !l.personalizada && FILAS_COM_ROTA.includes(Number(l.fila)))
  const faltaRota = precisaRota && !(eu && ROTAS[eu.posicao] && (eu.posicao === 'FILL' || ROTAS[eu.posicao2]))
  const CONVITE = { Pending: 'convite enviado…', Requested: 'convite enviado…', Declined: 'não está na sala', Kicked: 'saiu da sala', Joined: 'saiu da sala', Error: 'convite falhou', Accepted: 'entrando…' }
  // uma linha por pessoa: o LoL guarda também os convites antigos (vale o que ainda está esperando resposta)
  const porPessoa = new Map()
  for (const c of l.convites || []) {
    const k = semTag(c.nome)
    if (!membros.some(m => semTag(m.nome) === k) && !conviteEsperando(porPessoa.get(k))) porPessoa.set(k, c)
  }
  const pendentes = [...porPessoa.values()]
  const deNovo = c => !conviteEsperando(c) && E.fase === 'Lobby' && l.podeConvidar !== false && (E.amigos || []).some(a => semTag(a.nome) === semTag(c.nome))
    ? `<button class="bt pequeno" data-convidar="${esc(c.nome)}">Convidar de novo</button>` : ''
  const T = l.times
  window.renderChatSala?.() // entrou ou saiu gente: o chat aparece ou some
  $('lobbyMembros').classList.toggle('com-equipes', !!T)
  $('lobbyMembros').classList.toggle('sala-personalizada', T?.tipo === 'lados')
  $('lobbyMembros').classList.toggle('cartoes', !T && !tft && membros.length <= 5 && max <= 5)
  pinta.lobbyMembros = (T?.tipo === 'equipes' ? htmlEquipes(l, membros) : T?.tipo === 'lados' ? htmlLados(l, membros) : membros.map(m => linhaMembro(m)).join('')) +
    pendentes.map(c => `<li class="vazio"><span class="espaco">${nomeComTag(c.nome)} <span class="suave">— ${esc(CONVITE[c.estado] || c.estado)}</span></span>${deNovo(c)}</li>`).join('') +
    (() => { // até 4 vagas: uma linha cada; mais que isso (sala personalizada/treino): uma linha só
      if (T) return '' // com equipes/times as vagas livres aparecem dentro de cada um
      const n = Math.max(0, vagas - pendentes.length)
      const btConvidar = E.fase === 'Lobby' && l.podeConvidar !== false ? '<button class="bt pequeno" data-ver-amigos title="Convidar amigo"><span class="mais" aria-hidden="true">+</span>Convidar</button>' : ''
      if (n > 4 && !tft) return `<li class="vazio"><span class="espaco">${n} vagas livres</span>${btConvidar}</li>`
      return Array.from({ length: n }, () => `<li class="vazio"><span class="espaco">Vaga livre</span>${btConvidar}</li>`).join('')
    })() +
    (precisaRota ? `<li class="rotas ${faltaRota ? 'falta' : ''}">${faltaRota ? 'Escolha suas duas rotas:' : eu?.posicao === 'FILL' ? 'Sua rota:' : 'Suas rotas:'}
      ${selectRota('rota1', eu?.posicao || '')} ${selectRota('rota2', eu?.posicao === 'FILL' ? '' : eu?.posicao2 || '').replace('<select', eu?.posicao === 'FILL' ? '<select hidden' : '<select')}</li>` : '')

  const bt = $('btProcurar')
  bt.textContent = l.personalizada ? 'Iniciar partida' : 'Procurar partida'
  bt.disabled = l.podeBuscar === false || l.souLider === false
  let dica = ''
  if (l.souLider === false) dica = 'Só o líder da sala pode começar. Espere ele clicar.'
  else if (precisaRota && !(eu && ROTAS[eu.posicao])) dica = 'Falta escolher suas rotas, logo acima.'
  else if (l.podeBuscar === false && faltaEscolha) dica = 'Falta escolher os dois campeões e as rotas, logo acima.'
  else if (l.podeBuscar === false) dica = motivoSemBusca(l.restricoes, precisaRota)
  // Arena: o que está errado na divisão das equipes (o app confere antes do LoL)
  if (T?.problemas?.length) dica = [T.problemas.join(' '), l.souLider === false ? dica : ''].filter(Boolean).join(' ')
  $('lobbyDica').textContent = dica
  // Jogo Dinâmico: os dois campeões (dinamico.js só é carregado se a sala for desse modo)
  if (window.renderDinamico) renderDinamico(l)
  else if (l.escolhas && !document.querySelector('script[src="dinamico.js"]')) {
    const s = document.createElement('script')
    s.src = 'dinamico.js'; s.onerror = () => s.remove()
    document.head.append(s)
  }
  const faltaEscolha = l.escolhas?.some(v => !v?.campeaoId || !ROTAS[v.rota])
  if (typeof renderMudarModo === 'function') renderMudarModo() // sala.js: trocar o modo sem sair
  if (typeof renderAcessoSala === 'function') renderAcessoSala() // sala.js: aberta/fechada
  if (typeof renderExtrasLobby === 'function') renderExtrasLobby() // extras.js: sala maior que o time
}
// Convite que ainda espera resposta. Quem recusou, saiu ou foi expulso pode ser chamado de novo.
function semTag(n) { return String(n || '').split('#')[0].trim().toLowerCase() }
function conviteEsperando(c) { return !!c && ['Pending', 'Requested'].includes(c.estado) }
function linhaMembro(m, botao = '') {
  return `<li class="${souEuMembro(m) ? 'eu' : ''}">
      ${m.iconeId != null ? avatar(caminhoIcone(m.iconeId), m.nome, 'peq') : `<div class="avatar peq ${corDe(m.nome)}">${esc(iniciais(m.nome))}</div>`}
      <div class="espaco">${nomeComTag(m.nome)} ${m.lider ? '<span class="lider">★ líder</span>' : ''}</div>
      ${m.posicao && ROTAS[m.posicao] ? `<span class="suave">${esc(ROTAS[m.posicao])}${m.posicao2 && ROTAS[m.posicao2] ? ' / ' + esc(ROTAS[m.posicao2]) : ''}</span>` : ''}
      ${botao}${botoesLider(m)}
    </li>`
}
// Só para o líder, na sala, e nunca na própria linha. Os cliques ficam em sala.js (com confirmação).
function botoesLider(m) {
  if (!m.id || souEuMembro(m) || E.lobby?.souLider !== true || E.fase !== 'Lobby') return ''
  const bt = (acaoLider, txt, dica, extra = '') => `<button class="bt pequeno ${extra}" data-lider="${acaoLider}" data-id="${esc(m.id)}" title="${esc(dica)}">${txt}</button>`
  return `<div class="membro-acoes">${m.bot ? '' : bt('promover', 'Dar liderança', 'Passar a liderança da sala para ' + m.nome)}${
    bt('expulsar', m.bot ? 'Tirar bot' : 'Expulsar', m.bot ? 'Tirar este bot da sala' : 'Tirar ' + m.nome + ' da sala', 'perigo')}</div>`
}
// Arena: cada equipe com suas vagas. Vaga livre de outra equipe = "Entrar"; pessoa de outra equipe = "Trocar"
// (igual ao LoL: não troca dentro da própria equipe, nem com quem não está pronto, nem durante a busca).
function htmlEquipes(l, membros) {
  const T = l.times, eu = membros.find(souEuMembro)
  const livre = E.fase === 'Lobby' && eu?.lado !== 'SPECTATOR'
  const bt = (e, p, txt, dica) => livre ? `<button class="bt pequeno" data-vaga="${e},${p}" title="${esc(dica)}">${txt}</button>` : ''
  const blocos = [], vazias = []
  for (let e = 1; e <= T.quantidade; e++) {
    const dela = membros.filter(m => m.equipe === e)
    if (!dela.length && document.documentElement.dataset.versao !== '2') { vazias.push(e); continue }
    const minha = !!eu && eu.equipe === e
    const linhas = []
    for (let p = 1; p <= T.vagas; p++) {
      const m = dela.find(x => x.lugar === p)
      if (m) linhas.push(linhaMembro(m, !minha && !m.souEu && m.pronto !== false ? bt(e, p, 'Trocar', `Trocar de lugar com ${m.nome}`) : ''))
      else linhas.push(`<li class="vazio">Vaga livre ${minha ? '' : bt(e, p, 'Entrar', `Ir para a Equipe ${e}`)}</li>`)
    }
    // pessoas sem lugar definido (não deveria acontecer, mas não some ninguém da tela)
    for (const m of dela) if (!(m.lugar >= 1 && m.lugar <= T.vagas)) linhas.push(linhaMembro(m))
    const incompleta = dela.length < T.vagas
    blocos.push(`<li class="grupo-equipe ${minha ? 'minha' : ''} ${incompleta ? 'incompleta' : ''}">
      <div class="grupo-titulo">Equipe ${e}${minha ? ' · sua' : ''} <span class="suave">${dela.length}/${T.vagas}</span></div>
      <ul class="membros">${linhas.join('')}</ul></li>`)
  }
  const sem = membros.filter(m => !(m.equipe >= 1 && m.equipe <= T.quantidade))
  if (sem.length) blocos.push(`<li class="grupo-equipe"><div class="grupo-titulo">Ainda sem equipe</div><ul class="membros">${sem.map(m => linhaMembro(m)).join('')}</ul></li>`)
  if (vazias.length) blocos.push(`<li class="grupo-equipe vazias"><div class="grupo-titulo">Equipes vazias</div>
    <div class="vazias-bts">${vazias.map(e => livre ? bt(e, 1, `Equipe ${e}`, `Ir sozinho para a Equipe ${e}`) : `<span class="suave">Equipe ${e}</span>`).join(' ')}</div></li>`)
  return blocos.join('')
}
// Sala personalizada como no client: as duas equipes lado a lado (com os bots), os espectadores embaixo.
const DIFICULDADES = { RSINTRO: 'Introdução', RSBEGINNER: 'Iniciante', RSINTERMEDIATE: 'Intermediário' }
let botsDoModo = null // os que o LoL oferece; pedidos uma vez por sala, só quando há sala personalizada
function linhaBot(m, rift = true) {
  const lider = E.lobby?.souLider === true && E.fase === 'Lobby', travado = lider ? '' : 'disabled'
  const opcoes = (lista, atual) => lista.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(atual) ? 'selected' : ''}>${esc(n)}</option>`).join('')
  const select = (campo, rotulo, lista, atual) => `<select class="busca" data-bot="${esc(m.id)}" data-campo="${campo}" aria-label="${rotulo} do bot" ${travado}>${opcoes(lista, atual)}</select>`
  const meus = botsDoModo?.length ? botsDoModo : [{ campeaoId: m.campeaoId, dificuldades: [m.dificuldade] }]
  const este = meus.find(b => b.campeaoId === m.campeaoId)
  return `<li class="sala-bot ${rift ? '' : 'sem-rota'}">${lider ? `<button type="button" class="sala-tirar" data-lider="expulsar" data-id="${esc(m.id)}" title="Tirar este bot" aria-label="Tirar este bot">×</button>` : '<span></span>'}
    ${m.campeaoId ? avatarCampeao(m.campeaoId, 'peq') : avatarVazio('peq')}
    ${select('campeaoId', 'Campeão', meus.map(b => [b.campeaoId, nomeCampeao(b.campeaoId)]).sort((x, y) => x[1].localeCompare(y[1])), m.campeaoId)}
    ${!rift ? '' : select('rota', 'Rota', [...(ROTAS[m.rota] ? [] : [['', 'Rota']]), ...['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].map(r => [r, ROTAS[r]])], m.rota)}
    ${select('dificuldade', 'Dificuldade', [...(DIFICULDADES[m.dificuldade] ? [] : [['', 'Dificuldade']]), ...(este?.dificuldades?.filter(d => DIFICULDADES[d]).length ? este.dificuldades.filter(d => DIFICULDADES[d]) : Object.keys(DIFICULDADES)).map(d => [d, DIFICULDADES[d]])], m.dificuldade)}</li>`
}
// Elo de quem está na sala, como no client ("Platina I / V: 335"). Pedido só quando entra ou sai gente.
let elosSala = { chave: '', dados: {} }
function buscarElosSala(membros) {
  const chave = membros.filter(m => !m.bot).map(m => m.id).sort().join()
  if (chave === elosSala.chave) return
  elosSala = { chave, dados: elosSala.dados }
  api.get('/api/lobby/elos').then(dados => {
    if (elosSala.chave !== chave) return
    elosSala.dados = dados || {}
    if (E.lobby?.personalizada) renderLobby()
  }, () => {})
}
function pessoaDaSala(m, comRota) {
  const eu = souEuMembro(m), e = elosSala.dados[m.id], alto = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(e?.tier)
  const elo = e ? `<span class="sala-elo" title="Melhor elo no Rift e vitórias${e.fila === 'RANKED_FLEX_SR' ? ' (Flexível)' : ' (Solo/Duo)'}">${esc((TIERS[e.tier] || e.tier) + (alto || !e.divisao || e.divisao === 'NA' ? '' : ' ' + e.divisao))} <span class="suave">V: ${e.vitorias}</span></span>` : ''
  const rota = !comRota ? '' : eu && E.fase === 'Lobby'
    ? `<select id="salaRota" class="busca" aria-label="Sua rota">${[...(ROTAS[m.posicao] ? [] : [['', 'Rota']]), ...['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY', 'FILL'].map(r => [r, ROTAS[r]])].map(([v, n]) => `<option value="${v}" ${v === (m.posicao || '') ? 'selected' : ''}>${n}</option>`).join('')}</select>`
    : ROTAS[m.posicao] ? `<span class="suave">${ROTAS[m.posicao]}</span>` : ''
  return `<li class="sala-pessoa ${eu ? 'eu' : ''}">
    ${m.iconeId != null ? avatar(caminhoIcone(m.iconeId), m.nome, 'peq') : `<div class="avatar peq ${corDe(m.nome)}">${esc(iniciais(m.nome))}</div>`}
    ${m.nivel ? `<span class="sala-nivel" title="Nível">${m.nivel}</span>` : ''}
    <div class="espaco">${m.lider ? '<span class="lider" title="Líder da sala">★</span> ' : ''}${nomeComTag(m.nome)}</div>
    ${elo}${rota}${botoesLider(m)}</li>`
}
function htmlLados(l, membros) {
  const T = l.times, rift = l.mapaId === 11 // rota só existe no Rift
  buscarElosSala(membros)
  const livre = E.fase === 'Lobby', lider = livre && l.souLider === true
  if (botsDoModo === null) {
    botsDoModo = []
    api.get('/api/lobby/bots').then(b => { botsDoModo = b || []; if (E.lobby) renderLobby() }, () => { botsDoModo = null })
  }
  const equipes = T.lados.filter(L => L.id !== 'SPECTATOR').map((L, n) => {
    const deste = membros.filter(m => m.lado === L.id)
    const meu = T.meuLado === L.id
    const linhas = deste.map(m => (m.bot ? linhaBot(m, rift) : pessoaDaSala(m, rift)))
    for (let v = deste.length; v < (L.max || 5); v++) { // os botões ficam na primeira vaga vazia, como no client
      const bts = v > deste.length ? '' : `${livre && !meu ? `<button type="button" class="bt pequeno" data-lado="${L.id}">Juntar-se</button>` : ''}${lider && botsDoModo.length ? `<button type="button" class="bt pequeno" data-bot-novo="${L.id}">Adicionar bot</button>` : ''}`
      linhas.push(`<li class="vazio"><span class="espaco">Vazio</span>${bts}</li>`)
    }
    return `<li class="grupo-equipe ${meu ? 'minha' : ''}"><div class="grupo-titulo">Equipe ${n + 1}</div><ul class="membros">${linhas.join('')}</ul></li>`
  }).join('')
  const esp = T.lados.find(L => L.id === 'SPECTATOR'), vendo = membros.filter(m => m.lado === 'SPECTATOR')
  const sem = membros.filter(m => !m.lado)
  return equipes + (sem.length ? `<li class="grupo-equipe sala-larga"><div class="grupo-titulo">Sem time</div><ul class="membros">${sem.map(m => pessoaDaSala(m, false)).join('')}</ul></li>` : '')
    + (esp ? `<li class="grupo-equipe sala-larga"><div class="grupo-titulo">Espectadores (${vendo.length}${esp.max ? '/' + esp.max : ''}) ${livre && T.meuLado !== 'SPECTATOR' && !(esp.max && vendo.length >= esp.max) ? '<button type="button" class="bt pequeno" data-lado="SPECTATOR">Assistir</button>' : ''}</div>
      <ul class="membros">${vendo.map(m => pessoaDaSala(m, false)).join('') || '<li class="vazio">Sem espectadores</li>'}</ul></li>` : '')
}
// pôr um bot ou mudar campeão, rota e dificuldade dele
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-bot-novo]')
  if (!t || t.disabled) return
  t.disabled = true
  await acao('/api/lobby/bot', { lado: t.dataset.botNovo })
  t.disabled = false
})
document.addEventListener('change', e => {
  const t = e.target.closest?.('[data-bot]')
  if (e.target.id === 'salaRota' && e.target.value) return void acao('/api/lobby/rotas', { primaria: e.target.value, secundaria: 'FILL' })
  if (t && t.value) acao('/api/lobby/bot', { id: t.dataset.bot, [t.dataset.campo]: t.dataset.campo === 'campeaoId' ? Number(t.value) : t.value })
})
function selectRota(id, atual) {
  const ops = ['', 'TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY', ...(id === 'rota1' || atual === 'FILL' ? ['FILL'] : [])]
  return `<select id="${id}" data-antes="${atual}" class="sel-rota" aria-label="${id === 'rota1' ? 'Rota principal' : 'Rota secundária'}">${ops.map(o =>
    `<option value="${o}" ${o === atual ? 'selected' : ''}>${o ? ROTAS[o] : (id === 'rota1' ? 'Principal…' : 'Secundária…')}</option>`).join('')}</select>`
}

const ESCOLHAS_SALA = { GAME_CFG_PICK_BLIND: 'Escolha às cegas', GAME_CFG_TEAM_BUILDER_BLIND: 'Escolha às cegas', GAME_CFG_TEAM_BUILDER_RANDOM: 'Todos aleatórios', GAME_CFG_DRAFT_STD: 'Escolha alternada', GAME_CFG_PICK_DRAFT_TOURNAMENT: 'Modo torneio', GAME_CFG_DRAFT_TOURNAMENT: 'Modo torneio', GAME_CFG_PICK_RANDOM: 'Todos aleatórios', GAME_CFG_DRAFT_STANDARD: 'Escolha alternada', GAME_CFG_TEAM_BUILDER_DRAFT: 'Escolha alternada' }
function renderFila() {
  const f = E.fila
  if (!f) return
  $('filaTitulo').textContent = 'Procurando partida' + (E.lobby?.fila != null && !E.lobby.personalizada ? ': ' + nomeFila(E.lobby.fila) : '')
  $('filaTempo').textContent = mmss(f.tempoSegundos + (agora() - f.em) / 1000)
  $('filaEstimativa').textContent = f.estimativaSegundos ? 'Tempo médio: ' + mmss(f.estimativaSegundos) : ''
}

function renderPartida() {
  const p = E.partida
  if (!p) return
  const s = Math.max(0, Math.ceil(p.segundosRestantes - (agora() - p.em) / 1000))
  $('partidaContagem').textContent = s
  $('partidaContagem').classList.toggle('urgente', s <= 3)
  const respondeu = p.aceitou || p.recusou
  $('partidaBotoes').hidden = !!respondeu
  $('partidaAceita').hidden = !respondeu
  $('partidaAceita').textContent = p.recusou ? 'Você recusou a partida.' : 'Você aceitou. Esperando os outros jogadores…'
  $('partidaAceita').className = p.recusou ? 'suave' : 'sucesso'
}

// ----- Seleção de campeões -----
// relógio grande + barra de progresso (v2: selecao.tempo {segundos, total, infinito})
function renderRelogioSelecao() {
  const s = E.selecao
  if (!s) return
  const t = s.tempo || { segundos: s.segundos }
  const el = $('selecaoTempo'), barra = $('selecaoBarra'), box = el.parentElement
  const fase = faseDoRelogio(s)
  const rotulo = $('selecaoFaseRelogio')
  rotulo.textContent = fase.texto
  rotulo.title = fase.dica
  box.dataset.acao = fase.acao ? '1' : ''
  if (t.infinito) { el.textContent = '∞'; box.dataset.nivel = ''; barra.hidden = true; return }
  // `ate` = hora em que a etapa acaba (o LoL repete o mesmo "tempo restante" a cada atualização)
  const r = Math.max(0, Math.ceil(t.ate ? (t.ate - agora()) / 1000 : (t.segundos ?? 0) - (agora() - s.em) / 1000))
  el.textContent = r
  // cor de alerta: verde → amarelo (metade do tempo ou 10 s) → vermelho piscando (5 s)
  const metade = t.total ? r <= t.total / 2 : false
  box.dataset.nivel = r <= 5 ? 'perigo' : (r <= 10 || metade) ? 'aviso' : 'ok'
  barra.hidden = !t.total
  if (t.total) barra.value = Math.min(1, r / t.total)
}
// O que a pessoa tem que fazer agora, numa palavra (aparece em cima do relógio).
// etapaClient vem do LoL: PLANNING, BAN_PICK, FINALIZATION, GAME_STARTING.
function faseDoRelogio(s) {
  const ms = s.minhaSelecao || {}
  if (s.etapaClient === 'GAME_STARTING') return { texto: 'INICIANDO', dica: 'A partida está começando.' }
  if (s.fase === 'ban' && s.minhaVez) return { texto: 'BANA!', dica: 'Sua vez de banir um campeão.', acao: true }
  if (s.fase === 'pick' && s.minhaVez) return { texto: 'ESCOLHA!', dica: 'Sua vez de escolher e confirmar o campeão.', acao: true }
  if (s.regras?.aram && !ms.confirmado) return { texto: 'ESCOLHA!', dica: 'Escolha uma carta.', acao: true }
  if (s.etapaClient === 'PLANNING') return { texto: 'PLANEJE', dica: 'Marque o campeão que pretende jogar.' }
  if (s.etapaClient === 'FINALIZATION') return { texto: 'PREPARE', dica: 'Últimos segundos: skin, feitiços e runas.' }
  if (ms.confirmado) return { texto: 'PRONTO', dica: 'Você já escolheu. Esperando os outros.' }
  return { texto: 'AGUARDE', dica: 'Ainda não é sua vez.' }
}
function bansDe(s) {
  if (Array.isArray(s.bans)) return { meuTime: s.bans, inimigo: [] }
  return { meuTime: s.bans?.meuTime || [], inimigo: s.bans?.inimigo || [] }
}
// todos os banidos da seleção (lista de bans da sessão). A grade do LoL às vezes demora ou não marca
// "isBanned" (Arena 20/12: Shyvana banida seguiu clicável na bigorna), então as duas fontes valem.
function banidosDe(s) {
  if (!s) return new Set()
  const b = bansDe(s)
  return new Set([...b.meuTime, ...b.inimigo, ...(s.bans?.todos || [])].filter(id => id > 0))
}
// Depois de confirmar o campeão, a arte grande (com as setas de skin) vai para o meio da tela, com skins e feitiços
// logo abaixo. Começou no ARAM (pedido 19/12) e vale para todos os modos desde 24/12. No ARAM o banco continua em cima;
// nos outros a grade some, porque já não dá para clicar nela. Se ainda for sua vez de banir (alternada de torneio
// bane de novo depois das primeiras escolhas), a grade volta.
const skinNoMeio = s => !!s.minhaSelecao?.confirmado && !(s.fase === 'ban' && s.minhaVez)
function posicionarPrevia(s) {
  const tela = $('telaSelecao'), meio = skinNoMeio(s)
  tela.classList.toggle('escolhido', meio)
  const previa = $('previa'), centro = tela.querySelector('.sel-centro'), baixo = tela.querySelector('.sel-baixo')
  if (meio && previa.parentElement !== centro) centro.appendChild(previa)
  else if (!meio && previa.parentElement !== baixo) baixo.prepend(previa)
}
function renderSelecao() {
  const s = E.selecao
  if (!s) return
  const ms = s.minhaSelecao || {}
  const tela = $('telaSelecao')
  const aram = !!s.regras?.aram
  tela.classList.toggle('aram', aram)
  tela.classList.toggle('ban', s.fase === 'ban')
  posicionarPrevia(s)
  renderRelogioSelecao()

  const arenaSub = ehArena(s)
  tela.classList.toggle('confirmado', !!ms.confirmado)
  let titulo, sub
  if (aram) {
    titulo = ms.confirmado ? 'Você vai de ' + nomeCampeao(ms.campeaoId) : 'Escolha uma carta'
    sub = ms.confirmado ? 'Clique em um campeão do banco para trocar.' : 'Um clique confirma sua escolha. As outras cartas vão para o banco.'
  } else if (s.fase === 'ban' && s.minhaVez) {
    titulo = 'Sua vez de banir'
    sub = (s.regras?.banSimultaneo ? 'Todos banem ao mesmo tempo. ' : '') + 'Clique num campeão e depois em Banir.'
  } else if (s.fase === 'pick' && s.minhaVez) {
    titulo = 'Sua vez de escolher!'
    sub = 'Clique no seu campeão e depois em Confirmar.'
  } else if (ms.confirmado) {
    titulo = 'Campeão confirmado'
    sub = arenaSub ? 'Escolha a skin enquanto espera.' : 'Escolha a skin e confira feitiços e runas.'
  } else if (s.etapaClient === 'PLANNING') {
    titulo = 'Planejamento'
    sub = 'Marque o campeão que pretende jogar. Seu time vê sua intenção.'
  } else {
    titulo = 'Escolha de campeões'
    sub = 'Ainda não é sua vez. Pode ir marcando o campeão que pretende jogar.'
  }
  const arena = ehArena(s)
  document.body.classList.toggle('arena', arena)
  $('selecaoTitulo').textContent = (arena ? 'Arena · ' : '') + titulo
  $('selecaoSub').textContent = sub

  const ehBan = s.fase === 'ban' && s.minhaVez
  // o aliado passou a querer justo o que você tinha marcado para banir: desmarca aqui e no LoL
  if (ehBan && aliadoQuePretende(E.escolhaLocal) !== null) {
    aviso(`${aliadoQuePretende(E.escolhaLocal) || 'Um aliado'} quer jogar de ${nomeCampeao(E.escolhaLocal)}. Escolha outro para banir.`)
    E.escolhaLocal = null
    api.post('/api/selecao/intencao-ban', { campeaoId: 0 }).catch(() => {})
  }
  const bt = $('btConfirmar')
  bt.textContent = ehBan ? (E.escolhaLocal ? 'Banir ' + nomeCampeao(E.escolhaLocal) : 'Escolha quem banir')
    : !s.minhaVez ? 'Aguarde sua vez' : E.escolhaLocal > 0 ? 'Confirmar ' + nomeCampeao(E.escolhaLocal) : E.escolhaLocal ? 'Confirmar' : 'Escolha um campeão'
  bt.classList.toggle('perigo', ehBan)
  bt.classList.toggle('primario', !ehBan)
  bt.disabled = !(s.minhaVez && E.escolhaLocal && !ms.confirmado)
  bt.hidden = aram || !!ms.confirmado

  if (!aram) renderFiltros()
  renderGrade()

  // sua equipe (na Arena: você + parceiros). v2: usa os cartões prontos de `jogadores` (com splash)
  const cartoes = Array.isArray(s.jogadores) && s.jogadores.length ? s.jogadores.filter(j => j.meuTime) : null
  const equipe = soMeuGrupo(cartoes || (s.meuTime || []), arena)
  $('tituloEquipe').textContent = !arena ? 'Seu time' : equipe.length === 2 ? 'Sua dupla' : equipe.length === 3 ? 'Seu trio' : `Sua equipe (${equipe.length})`
  $('meuTime').classList.toggle('muitos', equipe.length > 3) // retratos menores para caber
  const trocasPorSlot = new Map((s.meuTime || []).map(m => [m.slot, m.trocas]))
  pinta.meuTime = equipe.map(j => {
    const eu = j.souEu || j.eu
    // no formato v2, `intencao: true` quer dizer que o campeaoId ainda é só intenção
    const intencao = cartoes ? !!(j.intencao && j.campeaoId) : !j.campeaoId && !!j.intencaoId
    // id negativo: -3 = escolheu a Bravura (campeão surpresa); outros negativos = ainda escolhendo
    const brava = !!j.bravura || j.campeaoId === ID_BRAVURA || j.intencaoId === ID_BRAVURA // v6 manda bravura: true (e campeaoId 0)
    const id = brava ? 0 : idValido(j.campeaoId) || idValido(j.intencaoId)
    const nome = brava ? 'Bravura' : id ? (j.campeaoNome || nomeCampeao(id)) : (eu ? 'Ainda sem campeão' : 'Escolhendo…')
    let estado = ''
    if (brava) estado = 'surpresa · '
    else if (j.agindoAgora) estado = j.acao === 'ban' ? 'banindo agora · ' : 'escolhendo agora · '
    else if (intencao) estado = 'pretende · '
    // rota antes do nome (pedido 19/12): a rota tem tamanho fixo e não some quando o nick é comprido
    const quem = estado + [ROTAS[j.posicao], eu ? 'Você' : (j.nome || 'Parceiro')].filter(Boolean).join(' · ')
    const img = brava ? `<span class="avatar bravura-av ${arena ? '' : 'peq'}">?</span>` : j.splash && id ? avatar(j.splash, nome, arena ? '' : 'peq') : avatarCampeao(id, arena ? '' : 'peq')
    const ban = j.banIntencaoId ? `<span class="ban-intencao" title="Quer banir ${esc(nomeCampeao(j.banIntencaoId))}">${avatarCampeao(j.banIntencaoId)}</span>` : ''
    const fechado = cartoes ? j.terminou || (j.campeaoId > 0 && !j.intencao) || (brava && !j.intencao) : j.campeaoId > 0 || brava
    const trocas = eu ? '' : botoesTroca(trocasPorSlot.get(j.slot))
    return `<li class="${eu ? 'eu' : ''} ${intencao ? 'intencao' : ''} ${fechado ? 'confirmado' : ''} ${j.agindoAgora ? 'agindo' : ''}">
      ${img}
      <div><div class="nome-camp ${brava || id ? '' : 'sem-camp'}">${esc(nome)}</div><span class="pos">${esc(quem)}</span></div>${ban}${trocas}</li>`
  }).join('')
  renderPedidosTroca()

  renderOutrasEquipes(s, arena || aram)

  for (const x of document.querySelectorAll('.sel-bans')) x.hidden = s.regras?.temBan === false || (arena && x.id === 'bansInimigo')
  const b = bansDe(s)
  const doInimigo = arena ? [] : [...new Set(b.inimigo.filter(Boolean))]
  const nossos = [...new Set([...b.meuTime, ...(arena ? b.inimigo : []), ...(s.bans?.todos || [])].filter(id => id && !doInimigo.includes(id)))]
  const htmlBans = ids => ids.length ? ids.map(id => avatarCampeao(id)).join('') : '<span class="suave mini">nenhum ainda</span>'
  pinta.listaBans = htmlBans(nossos)
  pinta.listaBansInimigo = htmlBans(doInimigo)

  renderPrevia(s, ehBan)
  renderSkins(s, ehBan)

  // feitiços e runas (escondidos quando o modo não tem, como na Arena)
  const temF = s.temFeiticos !== false, temR = s.temRunas !== false && E.runas.length > 0
  $('rotFeiticos').hidden = !temF
  $('rotRunas').hidden = !temR
  $('boxFeiticos').hidden = false // na Arena sobra só o botão da Nexora (itens e cartas)
  if (typeof renderBotaoBuild === 'function') renderBotaoBuild(s, arena) // build.js
  if (temF) {
    const lista = feiticosDoModo(s.modo)
    preencherSelect($('feitico1'), lista, ms.feitico1)
    preencherSelect($('feitico2'), lista, ms.feitico2)
  }
  avisarGolpear(temF ? ms.feitico1 : 0, temF ? ms.feitico2 : 0)
  if (temR) preencherSelect($('paginaRunas'), E.runas, (E.runas.find(r => r.atual) || {}).id)
  if (typeof renderExtrasSelecao === 'function') renderExtrasSelecao() // extras.js: bravura, bigorna, contagem
}
// Só os feitiços que o modo aceita (checkup 19/12: o ARAM mostrava Golpear e Teleporte, que o LoL recusa).
// Desordem (KIWI) sem lista própria usa a do ARAM; modo sem nenhum feitiço na lista (ou sem modo) usa a do
// Summoner's Rift (CLASSIC) — "todos" do JSON traz Flash 3x (Nexus Blitz/Arena), um item sem nome e os do Poro Rei.
function feiticosDoModo(modo) {
  const todos = (E.feiticos || []).filter(f => f.nome)
  const de = m => (m ? todos.filter(f => Array.isArray(f.modos) && f.modos.includes(m)) : [])
  let lista = de(modo)
  if (!lista.length && modo === 'KIWI') lista = de('ARAM').filter(f => !/exaust|exhaust/i.test(f.nome || ''))
  if (!lista.length) lista = de('CLASSIC')
  return lista.length ? lista : todos
}
// Manda os dois feitiços. Escolheu no 1º espaço o que já estava no 2º (ou o contrário)? Os dois trocam de lugar.
async function mudarFeiticos(mudou) {
  const ms = E.selecao?.minhaSelecao, s1 = $('feitico1'), s2 = $('feitico2')
  if (!ms) return
  const antes = { feitico1: ms.feitico1, feitico2: ms.feitico2 }
  if (mudou === 'inverter') [s1.value, s2.value] = [s2.value, s1.value]
  else if (s1.value === s2.value) (mudou === 'feitico1' ? s2 : s1).value = String(antes[mudou])
  const f1 = Number(s1.value), f2 = Number(s2.value)
  const voltar = () => { Object.assign(ms, antes); s1.value = String(antes.feitico1); s2.value = String(antes.feitico2); avisarGolpear(antes.feitico1, antes.feitico2) }
  if (!f1 || !f2 || f1 === f2) { voltar(); aviso('Escolha dois feitiços diferentes.', 'erro'); return }
  Object.assign(ms, { feitico1: f1, feitico2: f2 })
  avisarGolpear(f1, f2)
  if (!await acao('/api/selecao/feiticos', { f1, f2 })) voltar()
}
// Golpear (id 11) no Rift com rota definida que não é Selva: o LoL só deixa o jogador da Selva levar. Só avisa.
function avisarGolpear(f1, f2) {
  const s = E.selecao || {}, el = $('avisoGolpear')
  if (!el) return
  const eu = (s.meuTime || []).find(m => m.souEu)
  const rota = eu ? eu.posicao : ''
  el.hidden = !(['CLASSIC', 'SWIFTPLAY'].includes(s.modo) && rota && rota !== 'JUNGLE' && [Number(f1), Number(f2)].includes(11))
}
// v2 manda `modo` sempre (e outrasEquipes em todo modo); sem modo, deduz pelas várias equipes
const ehArena = s => !!s && (s.modo ? s.modo === 'CHERRY' || s.modo === 'ARENA' : Array.isArray(s.outrasEquipes) && s.outrasEquipes.length > 1)

const ID_BRAVURA = -3
const idValido = x => (x > 0 ? x : 0)
// ---------- Trocas com aliados (campeão, ordem de escolha, rota) ----------
// O LoL diz, para cada aliado, se dá para pedir (AVAILABLE) ou se já há um pedido (SENT/RECEIVED).
// Nada aqui aceita sozinho: cada botão manda um pedido só quando o usuário clica.
const TROCA_NOME = { campeao: 'Campeão', ordem: 'Ordem', rota: 'Rota' }
const TROCA_DICA = {
  campeao: 'Pedir para trocar de campeão com este aliado',
  ordem: 'Pedir para trocar a ordem de escolha (quem escolhe antes)',
  rota: 'Pedir para trocar de rota com este aliado',
}
const TROCA_FRASE = { campeao: 'trocar de campeão', ordem: 'trocar a ordem de escolha', rota: 'trocar de rota' }
function botoesTroca(trocas) {
  if (!trocas) return ''
  const bts = ['campeao', 'ordem', 'rota'].filter(t => trocas[t]?.estado === 'AVAILABLE')
    .map(t => `<button class="bt mini bt-troca" data-troca="${t}" data-id="${trocas[t].id}" data-acao="pedir" title="${esc(TROCA_DICA[t])}">⇄ ${TROCA_NOME[t]}</button>`)
  return bts.length ? `<div class="trocas">${bts.join('')}</div>` : ''
}
function segundosDesde(ms) { return Math.max(0, Math.floor((Date.now() - (Number(ms) || Date.now())) / 1000)) }
// O LoL não informa o prazo do pedido: mostramos há quanto tempo ele chegou. O fim da fase já aparece
// no relógio grande do topo (um pedido nunca dura mais que a fase).
function textoTempoTroca(desde) { return `há ${segundosDesde(desde)} s` }
function atualizarTempoTroca() {
  for (const el of document.querySelectorAll('#pedidosTroca .pedido-tempo')) el.textContent = textoTempoTroca(Number(el.dataset.desde))
}
function renderPedidosTroca() {
  const s = E.selecao, el = $('pedidosTroca')
  const lista = (s && Array.isArray(s.pedidosTroca)) ? s.pedidosTroca : []
  el.hidden = !lista.length
  if (!lista.length) { el.innerHTML = ''; return }
  const ms = s.minhaSelecao || {}
  el.innerHTML = lista.map(p => {
    const quem = esc([ROTAS[p.posicao], p.nome || 'Um aliado'].filter(Boolean).join(' · '))
    const tempo = `<span class="pedido-tempo" data-desde="${Number(p.desde) || 0}">${textoTempoTroca(p.desde)}</span>`
    let detalhe = ''
    if (p.tipo === 'campeao' && p.campeaoId && ms.campeaoId) detalhe = ` Você fica com ${esc(nomeCampeao(p.campeaoId))} e o aliado com ${esc(nomeCampeao(ms.campeaoId))}.`
    if (p.recebido) {
      return `<div class="pedido-troca recebido" data-chave="${p.tipo}:${p.id}">
        <div class="pedido-texto"><b>${quem}</b> quer ${TROCA_FRASE[p.tipo] || 'trocar'} com você.${detalhe}
          ${tempo}</div>
        <div class="pedido-bts">
          <button class="bt primario" data-troca="${p.tipo}" data-id="${p.id}" data-acao="aceitar">Aceitar</button>
          <button class="bt" data-troca="${p.tipo}" data-id="${p.id}" data-acao="recusar">Recusar</button>
        </div></div>`
    }
    return `<div class="pedido-troca enviado" data-chave="${p.tipo}:${p.id}">
      <div class="pedido-texto">Você pediu para ${TROCA_FRASE[p.tipo] || 'trocar'} com <b>${quem}</b>. Esperando a resposta…
        ${tempo}</div>
      <div class="pedido-bts"><button class="bt" data-troca="${p.tipo}" data-id="${p.id}" data-acao="cancelar">Cancelar pedido</button></div></div>`
  }).join('')
}
async function cliqueTroca(ev) {
  const b = ev.target.closest('button[data-troca]')
  if (!b || b.disabled) return
  const tipo = b.dataset.troca, acaoTroca = b.dataset.acao, id = Number(b.dataset.id)
  b.disabled = true
  const ok = { pedir: 'Pedido de troca enviado.', aceitar: 'Troca aceita.', recusar: 'Troca recusada.', cancelar: 'Pedido cancelado.' }[acaoTroca]
  await acao('/api/selecao/troca', { tipo, id, acao: acaoTroca }, ok)
  b.disabled = false
}
$('meuTime').addEventListener('click', cliqueTroca)
$('pedidosTroca').addEventListener('click', cliqueTroca)

// Arena: o client manda as 18 pessoas como meuTime. Fica só o grupo de quem é você (slots de 3 em 3).
function soMeuGrupo(lista, arena) {
  if (!arena || lista.length <= 4) return lista
  const tam = E.lobby?.tamanhoTime || 3
  const eu = lista.find(j => j.souEu || j.eu)
  const slot = j => j.slot ?? j.cellId
  if (!eu || slot(eu) == null) return lista.filter(j => j.souEu || j.eu || j.nome)
  const grupo = Math.floor(slot(eu) / tam)
  return lista.filter(j => slot(j) != null && Math.floor(slot(j) / tam) === grupo)
}
function renderOutrasEquipes(s, arena) {
  // Fora da Arena o time inimigo fica no topo, ao lado dos banidos (pedido 19/12); o painel lateral some.
  $('painelEquipes').hidden = true
  $('inimigoTopo').hidden = arena
  if (arena) return
  let equipes = Array.isArray(s.outrasEquipes) ? s.outrasEquipes : null
  if (!equipes && Array.isArray(s.timeInimigo)) equipes = [{ id: 'inimigo', jogadores: s.timeInimigo }]
  const jogadores = (equipes || []).flatMap(eq => eq.jogadores || [])
  const lista = jogadores.length ? jogadores : Array.from({ length: 5 }, () => ({}))
  pinta.listaInimigo = lista.map(j => {
    const id = j.campeaoId || j.intencaoId
    return `<span class="${!j.campeaoId && j.intencaoId ? 'intencao' : ''}" title="${esc(id ? nomeCampeao(id) : 'Escolhendo…')}">${avatarCampeao(id)}<small>${esc(id ? nomeCampeao(id) : '')}</small></span>`
  }).join('')
}

// Arte grande do campeão marcado. O pedido do usuário (24/12) é nunca passar pelo ícone: a imagem carrega fora da tela
// e só entra quando está pronta; até lá fica a arte anterior do mesmo campeão ou um fundo neutro com o nome.
// Guarda o próprio elemento <img>, porque recriar decodificaria a imagem grande de novo (piscaria).
const artes = { atual: null, vindo: null } // atual: {id, chave, img} (img null = nenhuma arte abriu) · vindo: {chave}
function caminhosArte(id, skin) {
  const ap = ((E.campeoes || []).find(c => c.id === id) || {}).apelido
  return [skin && (skin.splash || skin.splashCentralizado),
    ap && /^[A-Za-z0-9]+$/.test(ap) && `/lol-game-data/assets/ASSETS/Characters/${ap}/Skins/Base/Images/${ap.toLowerCase()}_splash_uncentered_0.jpg`,
    `/lol-game-data/assets/v1/champion-splashes/${id}/${id * 1000}.jpg`].filter(Boolean)
}
// baixa uma arte por vez (a do campeão marcado); um pedido novo faz o anterior ser ignorado
function buscarArte(id, caminhos) {
  const chave = caminhos[0]
  if (artes.vindo?.chave === chave) return
  if (artes.atual?.chave === chave) { artes.vindo = null; return }
  const a = artes.vindo = { chave }
  const chegou = img => { artes.atual = { id, chave, img }; artes.vindo = null }
  const redesenhar = () => { const s = E.selecao; if (s) renderPrevia(s, s.fase === 'ban' && s.minhaVez) }
  const tentar = i => {
    const src = i < caminhos.length && api.img(caminhos[i])
    if (!src) return chegou(null)
    const img = new Image()
    img.alt = ''; img.decoding = 'sync' // sem quadro vazio na hora de trocar
    img.onload = () => { if (artes.vindo === a) { chegou(img); redesenhar() } }
    img.onerror = () => { if (artes.vindo === a) { tentar(i + 1); if (artes.vindo !== a) redesenhar() } }
    img.src = src
  }
  tentar(0)
}

// prévia: splash do campeão (ou da skin) que está marcado agora
function renderPrevia(s, ehBan) {
  const ms = s.minhaSelecao || {}
  const local = idValido(E.escolhaLocal)
  const id = local || (!ehBan && idValido(ms.campeaoId)) || 0
  const box = $('previa')
  if (!ehBan && !local && (ms.campeaoId === ID_BRAVURA || s.bravura?.escolhida || ms.bravura)) {
    box.className = 'previa so-icone'; box.dataset.chave = 'bravura'
    box.innerHTML = '<span class="avatar bravura-av">?</span><div class="previa-info"><span>Bravura: campeão surpresa</span></div>'
    return
  }
  if (!id) {
    box.className = 'previa'
    box.innerHTML = `<div class="previa-vazia">${ehBan ? 'Escolha quem banir' : 'Escolha um campeão'}</div>`
    box.dataset.chave = ''
    return
  }
  const skin = !ehBan && E.skinsDe === id ? (skinAtual(ms.skinId) || E.skins[0]) : null
  // na escolha, a arte larga da skin (ou a padrão do campeão, enquanto a lista de skins não chega);
  // o ícone quadrado só aparece no ban ou se nenhuma arte abrir
  if (!ehBan && E.fase === 'SelecaoCampeoes') buscarArte(id, caminhosArte(id, skin)) // fora da seleção não baixa nada
  const arte = !ehBan && artes.atual?.id === id ? artes.atual : null
  const icone = ehBan || (!!arte && !arte.img && !artes.vindo)
  const fav = ehFav(id, minhaRota())
  // setas: skin anterior / próxima (só na escolha, com mais de uma skin liberada e antes de confirmar)
  const lista = !ehBan && E.skinsDe === id && s.regras?.permiteSkin !== false && s.temSkins !== false
    ? E.skins.filter(k => k.liberada !== false && k.possui !== false) : []
  const i = skin ? lista.findIndex(k => k.id === skin.id) : -1
  // skin continua trocável depois de travar o campeão, até a partida começar (como no client)
  const setas = lista.length > 1 && i >= 0 && s.podeTrocarSkin !== false
    ? [lista[(i - 1 + lista.length) % lista.length], lista[(i + 1) % lista.length]] : null
  const nome = skin && skin.nome && !/padr|default/i.test(skin.nome) ? skin.nome : nomeCampeao(id)
  const chave = id + '|' + (icone ? 'icone' : arte?.img ? arte.chave : 'espera') + '|' + nome + '|' + fav + '|' + (setas ? setas[0].id + ',' + setas[1].id : '')
  if (box.dataset.chave === chave) return // não recarregar a imagem à toa
  box.dataset.chave = chave
  const src = icone && api.img(caminhoCampeao(id))
  box.className = 'previa' + (icone && (src || ehBan) ? ' so-icone' : '')
  box.innerHTML = (!icone ? '' : src ? `<img src="${esc(src)}" alt="">` : `<div class="avatar ${corDe(nomeCampeao(id))} previa-fundo">${esc(iniciais(nomeCampeao(id)))}</div>`) +
    `<div class="previa-info"><span>${esc(nome)}</span>
      <button class="bt-fav ${fav ? 'on' : ''}" data-fav="${id}" title="Favoritar por rota" aria-label="Favoritar por rota" aria-haspopup="dialog">${fav ? '★' : '☆'}</button></div>` +
    (setas ? `<button class="previa-seta esq" data-skin="${setas[0].id}" title="Skin anterior (seta ←)" aria-label="Skin anterior">‹</button>
      <button class="previa-seta dir" data-skin="${setas[1].id}" title="Próxima skin (seta →)" aria-label="Próxima skin">›</button>` : '')
  if (!icone && arte?.img) box.prepend(arte.img)
}

// skins do campeão marcado (só na escolha, não no ban)
function renderSkins(s, ehBan) {
  const ms = s.minhaSelecao || {}
  const id = !ehBan && (ms.campeaoId || E.escolhaLocal)
  if (!id || s.temSkins === false || s.regras?.permiteSkin === false) { $('skins').innerHTML = ''; desenharCromas(''); return }
  if (E.skinsDe !== id) { carregarSkins(id); desenharCromas(''); $('skins').innerHTML = '<span class="mini suave carregando-skins">Carregando skins…</span>'; $('skins').dataset.html = ''; return }
  const liberada = k => k.liberada !== false && k.possui !== false
  const lista = E.skins.filter(liberada)
  // lista vazia (o LoL às vezes demora a montar o carrossel logo depois de travar): avisa e pede de novo a cada 3 s
  // só 1 liberada (pode ser campeão sem skins, ou o carrossel ainda montando): confere mais 2 vezes, sem aviso
  if (lista.length === 1 && (E.skinsTentativas || 0) < 2 && Date.now() - (E.skinsPedidoEm || 0) > 3000) { carregarSkins(id, true); return }
  if (!E.skins.length) {
    const msg = E.skinsTentativas >= 10 ? 'As skins não vieram. Dá para trocar na janela do LoL (no topo, em Janela do LoL > Abrir).' : 'Carregando skins…'
    const html = `<span class="mini suave carregando-skins">${msg}</span>`
    if ($('skins').dataset.html !== html) { $('skins').innerHTML = html; $('skins').dataset.html = html }
    desenharCromas('')
    if (E.skinsTentativas < 10 && Date.now() - (E.skinsPedidoEm || 0) > 3000) carregarSkins(id, true)
    return
  }
  const atual = skinAtual(ms.skinId)
  const cromasDe = k => (k?.cromas || []).filter(liberada)
  const cromas = cromasDe(atual)
  if (!cromas.length) E.verCromas = false
  // a mesma faixa mostra as skins ou, no botão "Cromas", as variações da skin escolhida
  const html = E.verCromas
    ? `<button class="skin skin-acao" data-ver-cromas="0"><span class="avatar">←</span><small>Voltar às skins</small></button>`
      + [{ id: atual.id, nome: 'Original', preview: atual.tile, original: true }, ...cromas].map(c => `<button class="skin croma-op ${c.id === ms.skinId ? 'sel' : ''}" data-skin="${c.id}" ${(c.original ? atual.preview : c.preview) ? '' : `title="${esc(c.nome)}" `}aria-label="${esc(c.nome)}" data-nome="${esc(c.nome)}" data-preview="${esc((c.original ? atual.preview : c.preview) || '')}">
      ${c.original ? avatar(c.preview, atual.nome) : `<span class="croma-img" data-cor="${esc(c.cor || '')}">${c.preview && api.img(c.preview) ? `<img src="${esc(api.img(c.preview))}" alt="" loading="lazy">` : ''}</span>`}<small>${esc(c.nome.replace(/^.*\(([^)]+)\)$/, '$1'))}</small></button>`).join('')
    : (lista.length > 1 || cromas.length ? lista.map(k => { const n = cromasDe(k).length; return `<button class="skin ${atual && atual.id === k.id ? 'sel' : ''}" data-skin="${k.id}" title="${esc(k.nome)}${n ? ` · ${n} cromas` : ''}">
      ${avatar(k.tile, k.nome)}<small>${esc(/padr|default/i.test(k.nome || '') ? 'Padrão' : k.nome)}</small>${n ? `<i class="tem-croma" aria-hidden="true"></i>` : ''}</button>` }).join('') : '')
      + (cromas.length ? `<button class="skin skin-acao" data-ver-cromas="1"><span class="avatar"><i class="tem-croma"></i>${cromas.length}</span><small>Ver cromas</small></button>` : '')
  if ($('skins').dataset.html !== html) {
    const comFoco = $('skins').contains(document.activeElement) ? document.activeElement.dataset.skin : ''
    const aberta = $('skins').contains(cromaVisto) ? cromaVisto : null
    $('skins').innerHTML = html; $('skins').dataset.html = html
    acharCroma(comFoco)?.focus()
    // a faixa foi refeita com uma prévia aberta: continua na mesma opção, ou fecha
    if (aberta) { const b = acharCroma(aberta.dataset.skin); if (!b) esconderCroma(); else if (b.dataset.preview === aberta.dataset.preview) cromaVisto = b; else verCroma(b) }
  }
  // cromas (variações de cor) da skin escolhida: bolinhas com a cor de cada uma
  // com imagem, o nome vai no cartão da prévia (a dica do navegador ficaria por cima dele)
  const bolinha = (k, nome, cor) => `<button class="croma ${ms.skinId === k.id ? 'sel' : ''}" data-skin="${k.id}" ${k.preview ? '' : `title="${esc(nome)}" `}aria-label="${esc(nome)}" data-nome="${esc(nome)}" data-preview="${esc(k.preview || '')}" data-cor="${esc(cor)}"></button>`
  desenharCromas(cromas.length ? '<span class="mini suave">Cores:</span>' + bolinha(atual, 'Original', 'original') + cromas.map(c => bolinha(c, c.nome || 'Cor', c.cor || '')).join('') : '')
}
// Só refaz as bolinhas quando algo mudou: refazer a cada evento da seleção apagaria o foco do teclado e a prévia aberta.
function desenharCromas(html) {
  const box = $('cromas')
  if ((box.dataset.html || '') === html) return
  const comFoco = box.contains(document.activeElement) ? document.activeElement.dataset.skin : ''
  const aberta = cromaVisto?.dataset.skin
  box.innerHTML = html; box.dataset.html = html
  // cor via JS (a política de segurança da página não deixa usar style="..." no HTML)
  for (const b of box.querySelectorAll('[data-cor]')) if (/^#[0-9a-f]{3,8}$/i.test(b.dataset.cor)) b.style.background = b.dataset.cor
  const achar = id => id ? box.querySelector(`[data-skin="${id}"]`) : null // nunca "": sem isto a tela parava aqui, antes das runas e do botão Nexora
  achar(comFoco)?.focus()
  const b = achar(aberta)
  if (!b) esconderCroma()
  else if (b.dataset.preview === cromaVisto.dataset.preview) cromaVisto = b
  else verCroma(b)
}
const acharCroma = id => id ? $('skins').querySelector(`.croma-op[data-skin="${id}"]`) : null

// Prévia do croma: o boneco com aquela cor, ao passar o mouse na opção ou chegar nela com Tab.
// A imagem só é baixada nessa hora e é solta ao sair. Sem imagem, ou se ela falhar, fica só a opção.
let cromaVisto = null
function verCroma(b) {
  if (b === cromaVisto) return
  esconderCroma()
  cromaVisto = b
  const src = api.img(b.dataset.preview)
  if (!src) return
  const img = new Image()
  const meu = () => cromaVisto && cromaVisto.dataset.preview === b.dataset.preview
  img.alt = ''
  img.onload = () => {
    if (!meu()) return
    const cx = $('cromaPrevia'), nome = document.createElement('b')
    nome.textContent = b.dataset.nome
    cx.replaceChildren(img, nome); cx.hidden = false
    // logo acima da opção, sem sair da janela
    const r = cromaVisto.getBoundingClientRect()
    cx.style.left = Math.max(8, Math.min(r.left + r.width / 2 - cx.offsetWidth / 2, innerWidth - cx.offsetWidth - 8)) + 'px'
    cx.style.top = Math.max(8, r.top - cx.offsetHeight - 8) + 'px'
  }
  img.onerror = () => { if (meu()) b.title = b.dataset.nome } // falhou: volta a dica com o nome
  img.src = src
}
function esconderCroma() {
  cromaVisto = null
  const cx = $('cromaPrevia')
  if (!cx.hidden) { cx.hidden = true; cx.replaceChildren() }
}
// skin escolhida: pode ser a própria skin ou um croma dela
function skinAtual(skinId) {
  if (!skinId) return null
  return E.skins.find(k => k.id === skinId) || E.skins.find(k => (k.cromas || []).some(c => c.id === skinId)) || null
}
let pedidoSkins = 0
async function carregarSkins(id, deNovo) {
  E.skinsTentativas = deNovo ? (E.skinsTentativas || 0) + 1 : 0
  E.skinsPedidoEm = Date.now()
  E.skinsDe = id
  if (!deNovo) E.skins = [] // conferir de novo não apaga o que já veio (a arte voltaria para a padrão)
  const meu = ++pedidoSkins
  await new Promise(r => setTimeout(r, 350)) // dá tempo do client trocar o campeão marcado
  try {
    const r = await api.get('/api/selecao/skins')
    if (meu === pedidoSkins && Array.isArray(r)) { if (r.length || !E.skins.length) E.skins = r; renderSelecao() }
    // veio vazia: tenta de novo daqui a pouco (renderSkins decide se ainda vale)
    if (meu === pedidoSkins && (!Array.isArray(r) || !r.length)) setTimeout(() => E.fase === 'SelecaoCampeoes' && E.selecao && renderSelecao(), 3100)
  } catch { if (meu === pedidoSkins) setTimeout(() => E.fase === 'SelecaoCampeoes' && E.selecao && renderSelecao(), 3100) }
}

// filtros por função + favoritos
const FUNCOES = [['', 'Todos'], ['fav', '★ Favoritos'], ['fighter', 'Lutador'], ['tank', 'Tanque'], ['mage', 'Mago'],
  ['assassin', 'Assassino'], ['marksman', 'Atirador'], ['support', 'Suporte']]
// No Summoner's Rift a grade filtra por rota; nos outros modos, por função. Sem as rotas do LoL, fica por função.
const ROTAS_GRADE = [['rota:TOP', 'Topo'], ['rota:JUNGLE', 'Selva'], ['rota:MIDDLE', 'Meio'], ['rota:BOTTOM', 'Atirador'], ['rota:UTILITY', 'Suporte']]
const filtraPorRota = () => ['CLASSIC', 'SWIFTPLAY'].includes(E.selecao?.modo) && !E.selecao?.regras?.aram && E.campeoes.some(c => c.rotas?.length)
function renderFiltros() {
  const porRota = filtraPorRota()
  // filtro que sobrou do outro tipo de modo volta para "Todos"
  if (E.filtro && E.filtro !== 'fav' && E.filtro.startsWith('rota:') !== porRota) E.filtro = ''
  const chips = porRota ? [...FUNCOES.slice(0, 2), ...ROTAS_GRADE] : FUNCOES
  const favs = E.filtro === 'fav', rota = rotaFav()
  const html = (favs ? FUNCOES.slice(0, 2) : chips).map(([k, n]) => `<button class="chip ${E.filtro === k ? 'ativo' : ''}" data-filtro="${k}">${n}</button>`).join('')
    // com Favoritos aberto, a linha vira a escolha da rota (já começa na sua)
    + (favs ? '<span class="chips-sep"></span>' + [['', 'Todas'], ['TOP', 'Topo'], ['JUNGLE', 'Selva'], ['MIDDLE', 'Meio'], ['BOTTOM', 'Atirador'], ['UTILITY', 'Suporte']].map(([v, n]) =>
      `<button class="chip ${v === rota ? 'ativo' : ''}" data-fav-filtro="${v}" aria-pressed="${v === rota}">${n}</button>`).join('') : '')
  if ($('filtroFuncoes').dataset.html !== html) { $('filtroFuncoes').innerHTML = html; $('filtroFuncoes').dataset.html = html }
}
function salvarFavoritos() { salvarPref('favoritosRota', JSON.stringify(Object.fromEntries([...E.favRotas].map(([id, s]) => [id, [...s]])))) }
function alternarFav(id, rota) {
  const s = E.favRotas.get(id) || new Set()
  if (s.has(rota)) s.delete(rota); else s.add(rota)
  if (s.size) E.favRotas.set(id, s); else E.favRotas.delete(id)
  salvarFavoritos()
}
function minhaRota() { const p = String((E.selecao?.meuTime || []).find(m => m.souEu || m.eu)?.posicao || '').toUpperCase(); return ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].includes(p) ? p : '' }
// favorito na rota pedida; sem rota (ARAM, Arena), vale em qualquer uma
function ehFav(id, rota) { const s = E.favRotas.get(id); return !!s && (!rota || s.has(rota) || s.has('TODAS')) }
const rotaFav = () => E.favFiltro ?? minhaRota()
function preencherSelect(sel, itens, atual) {
  if (document.activeElement === sel) return
  const html = itens.map(i => `<option value="${esc(i.id)}">${esc(i.nome)}</option>`).join('')
  if (sel.dataset.html !== html) { sel.innerHTML = html; sel.dataset.html = html }
  if (atual != null && atual !== 0) sel.value = String(atual)
}

let ultimaGrade = ''
// bigornas (Arena) só depois da fase de ban, como no client
const bigornaNaGrade = s => !(s.fase === 'ban' && s.minhaVez) && s.fase !== 'planejamento' && s.fase !== 'ban' && typeof destaquesDe === 'function'
// lista de campeões que aparecem na grade agora (permitidos + busca + filtro)
function campeoesVisiveis() {
  const s = E.selecao
  const ehBan = s.fase === 'ban' && s.minhaVez
  const busca = normal($('buscaCampeao').value)
  // no ban, sem lista do client (null) = pode banir qualquer um (Arena 3x6 manda só [-1])
  const ids = ehBan ? s.campeoesBaniveis : s.campeoesDisponiveis
  const permitidos = Array.isArray(ids) ? new Set(ids) : null
  let lista
  if (Array.isArray(E.grade) && E.grade.length) {
    // v2: grade ao vivo do client. Na escolha aparecem os que você tem (ou grátis); no ban, todos.
    // Banidos e pegos por outro continuam visíveis, mas apagados e sem clique (como no client).
    const funcoes = new Map(E.campeoes.map(c => [c.id, c.funcoes]))
    // variantes de modo especial (ids 10000+) só aparecem se o client deixar escolher
    const foraDaFila = c => c.escolhivel === false || (permitidos && !permitidos.has(c.id))
    // Arena: os com bigorna aparecem mesmo se você não tem (apagados), para ver quem está em destaque
    const bigorna = bigornaNaGrade(s) ? new Set(destaquesDe(s)) : new Set()
    const banidos = banidosDe(s)
    lista = E.grade.filter(c => (!c.desativado || c.escolhivel === false) && (ehBan || c.tem || c.gratis || bigorna.has(c.id)) && (c.id < 10000 || permitidos?.has(c.id)))
      .map(c => ({ ...c, banido: !!(c.banido || banidos.has(c.id)) }))
      .map(c => ({ ...c, doAliado: ehBan && !c.banido && aliadoQuePretende(c.id) !== null }))
      .map(c => ({ ...c, funcoes: c.funcoes || funcoes.get(c.id), bloqueado: !!(c.banido || c.escolhidoPorOutro || c.doAliado || foraDaFila(c) || (!ehBan && !c.tem && !c.gratis)) }))
      .sort((a, b) => a.nome.localeCompare(b.nome))
  } else {
    lista = E.campeoes.length ? E.campeoes : (ids || []).map(id => ({ id, nome: 'Campeão ' + id }))
    // o client lista também variantes de modo especial (ids 60000+): só aparecem se o client disser que pode
    lista = permitidos ? lista.filter(c => permitidos.has(c.id)) : lista.filter(c => c.id > 0 && c.id < 10000)
  }
  // id -3 (bravura) e outros negativos nunca entram na grade
  lista = lista.filter(c => c.id > 0)
  const temIndisp = lista.some(c => c.bloqueado)
  $('rotSoDisp').hidden = !temIndisp
  if (temIndisp) {
    if ($('soDisp').checked) lista = [...lista.filter(c => !c.bloqueado), ...lista.filter(c => c.doAliado)] // o do aliado fica à vista, apagado, para dar para ver por que não dá para banir
    else lista = [...lista.filter(c => !c.bloqueado), ...lista.filter(c => c.bloqueado)] // apagados vão para o fim
  }
  // Arena (pedido 18/12): depois dos bans, os campeões com bigorna vão para o topo da grade, logo depois
  // da Bravura (mesmo os apagados, para ver quem está em destaque)
  if (bigornaNaGrade(s)) {
    const dest = new Set(destaquesDe(s))
    if (dest.size) lista = [...lista.filter(c => dest.has(c.id)), ...lista.filter(c => !dest.has(c.id))]
  }
  const base = lista.filter(c => !c.bloqueado)
  if (E.filtro === 'fav') lista = lista.filter(c => ehFav(c.id, rotaFav()))
  else if (E.filtro.startsWith('rota:')) {
    const rotas = new Map(E.campeoes.map(c => [c.id, c.rotas]))
    lista = lista.filter(c => (rotas.get(c.id) || []).includes(E.filtro.slice(5)))
  } else if (E.filtro) lista = lista.filter(c => (c.funcoes || []).includes(E.filtro))
  if (busca) lista = lista.filter(c => normal(c.nome).includes(busca)).sort((a, b) => normal(b.nome).startsWith(busca) - normal(a.nome).startsWith(busca))
  return { lista, base, busca }
}
const temIndispAgora = () => !$('rotSoDisp').hidden && $('soDisp').checked
let enviandoAram = false
// ARAM (visual 19/12): cartas em pé com a arte do campeão, como na tela de carregamento; banco em fileira
const arteCampeao = (id) => {
  const nome = nomeCampeao(id)
  // o LoL de hoje guarda a arte na pasta do campeão (nome interno, ex.: "MonkeyKing"); o caminho antigo é só reserva
  const ap = ((E.campeoes || []).find(c => c.id === id) || {}).apelido
  const antigo = `/lol-game-data/assets/v1/champion-splashes/${id}/${id * 1000}.jpg`
  const novo = ap && /^[A-Za-z0-9]+$/.test(ap)
  const src = api.img(novo ? `/lol-game-data/assets/ASSETS/Characters/${ap}/Skins/Base/Images/${ap.toLowerCase()}_splash_centered_0.jpg` : antigo)
  // se a arte nova falhar, o handler de erro de imagem tenta o caminho antigo (data-reserva) antes de desistir
  const reserva = novo ? api.img(antigo) : ''
  return `<span class="arte"><span class="arte-ini ${corDe(nome)}">${esc(iniciais(nome))}</span>${src ? `<img src="${esc(src)}" alt="" loading="lazy"${reserva ? ` data-reserva="${esc(reserva)}"` : ''}>` : ''}</span>`
}
function renderGradeAram(s) {
  const confirmado = s.minhaSelecao?.confirmado
  const ids = (l) => (l || []).filter(id => Number.isInteger(id) && id > 0)
  const banco = ids(s.regras.banco).map(id => {
    const nome = esc(nomeCampeao(id))
    return `<button class="camp banco-camp" data-banco="${id}" ${confirmado && !enviandoAram ? '' : 'disabled'}
      title="Trocar por ${nome}">${avatarCampeao(id)}<span>${nome}</span></button>`
  }).join('')
  const podeCarta = s.minhaVez && s.fase === 'pick' && !confirmado && !enviandoAram
  const cartas = ids(s.subconjunto).map(id => {
    const nome = esc(nomeCampeao(id))
    return `<button class="carta-aram" data-carta="${id}" ${podeCarta ? '' : 'disabled'} title="Escolher ${nome}">
      ${arteCampeao(id)}<span class="carta-nome">${nome}</span></button>`
  }).join('')
  // depois de escolher, o seu campeão aparece na arte grande (#previa), logo abaixo do banco
  const topo = confirmado ? ''
    :`<h3 class="aram-tit">Suas cartas</h3><div class="cartas-aram">${cartas || '<span class="suave">Aguardando as cartas do LoL…</span>'}</div>`
  // pedido 19/12: banco em cima, como no client ("Campeões disponíveis"), com as vagas vazias até 10
  const dicaBanco = confirmado ? 'clique para trocar' : 'escolha uma carta primeiro'
  const vagas = '<span class="banco-vaga"></span>'.repeat(Math.max(0, 10 - ids(s.regras.banco).length))
  const html = `<h3 class="aram-tit">Campeões disponíveis <small>${dicaBanco}</small></h3>
    <div class="banco-aram ${confirmado ? '' : 'espera'}">${banco}${vagas}</div>` + topo
  $('gradeCampeoes').classList.remove('poucos')
  if (html !== ultimaGrade) { $('gradeCampeoes').innerHTML = html; ultimaGrade = html }
}
function renderGrade() {
  const s = E.selecao
  if (!s) return
  if (s.regras?.aram) return renderGradeAram(s)
  const ms = s.minhaSelecao || {}
  if (ms.confirmado && ms.campeaoId > 0) { // a skin ocupa o lugar da grade: nem monta os ícones
    if (ultimaGrade !== '') { $('gradeCampeoes').innerHTML = ''; ultimaGrade = '' }
    return
  }
  const ehBan = s.fase === 'ban' && s.minhaVez
  const { lista: filtrada, base, busca } = campeoesVisiveis()
  const travado = ms.confirmado || s.podeTrocarCampeao === false && !ehBan
  $('btAleatorio').disabled = travado || !filtrada.some(c => !c.bloqueado)
  let html
  if (!filtrada.length) {
    const sug = busca ? sugerir(busca, base) : null
    const msg = busca ? `Nenhum campeão com "${esc($('buscaCampeao').value)}".`
      : E.filtro === 'fav' ? 'Nenhum favorito nessa rota ainda. Clique com o botão direito num campeão para favoritar.'
      : E.filtro ? E.filtro.startsWith('rota:') ? 'Nenhum campeão dessa rota disponível.' : 'Nenhum campeão dessa função disponível.'
      : temIndispAgora() ? 'Nenhum campeão disponível agora. Desmarque "Só disponíveis" para ver todos.' : 'Nenhum campeão disponível agora.'
    html = `<div class="vazio-grade">${msg}` +
      (sug ? ` Você quis dizer <button class="bt pequeno" data-camp="${sug.id}">${esc(sug.nome)}</button>?` : '') + '</div>'
  } else {
    const destaques = new Set(typeof destaquesDe === 'function' ? destaquesDe(s) : (s.destaques || []).map(d => typeof d === 'object' ? d.campeaoId : d))
    html = filtrada.map(c => {
      let dica = c.nome
      if (destaques.has(c.id)) dica += ' · com bigorna'
      if (c.banido) dica += ' (banido)'
      else if (c.escolhidoPorOutro) dica += ' (já escolhido)'
      else if (c.intencaoAliado) dica += ehBan ? ' (um aliado quer jogar: não dá para banir)' : ' (um aliado pretende jogar)'
      else if (c.intencaoBanAliado) dica += ' (um aliado quer banir)'
      if (c.gratis && !c.tem) dica += ' · grátis esta semana'
      const marca = c.intencaoBanAliado ? '<i class="marca-aliado ban"></i>' : c.intencaoAliado ? '<i class="marca-aliado"></i>' : ''
      return `<button class="camp ${E.escolhaLocal === c.id ? 'sel' : ''} ${c.banido ? 'banido' : ''} ${destaques.has(c.id) ? 'destaque' : ''}" data-camp="${c.id}" ${travado || c.bloqueado ? 'disabled' : ''} title="${esc(dica)}">
      ${avatar(c.icone || caminhoCampeao(c.id), c.nome)}<span>${esc(c.nome)}</span>${marca}${c.gratis && !c.tem ? '<i class="gratis">GRÁTIS</i>' : ''}${ehFav(c.id, minhaRota()) ? '<i class="fav" aria-label="favorito">★</i>' : ''}</button>`
    }).join('')
  }
  // fila com bravura: 1º quadrado da grade é a Bravura (abre a mesma confirmação do botão de cima)
  if (typeof bravuraNaGrade === 'function' && bravuraNaGrade(s) && !busca) {
    const ja = typeof bravuraEscolhida === 'function' && bravuraEscolhida(s)
    html = `<button class="camp camp-bravura ${ja ? 'sel' : ''}" data-bravura-grade ${travado || ja ? 'disabled' : ''} title="Bravura: o jogo sorteia seu campeão, com bônus. Trava na hora.">
      <span class="avatar bravura-av">?</span><span>${ja ? 'Escolhida' : 'Bravura'}</span></button>` + (filtrada.length ? html : '')
  }
  // poucas opções (ex.: os 5 campeões da Arena da Bravura): quadrados maiores
  $('gradeCampeoes').classList.toggle('poucos', filtrada.length > 0 && filtrada.length <= 8)
  if (html !== ultimaGrade) { $('gradeCampeoes').innerHTML = html; ultimaGrade = html }
}
function dist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
function sugerir(busca, lista) {
  const max = busca.length <= 4 ? 1 : 2
  let melhor = null, menor = 99
  for (const c of lista) {
    const n = normal(c.nome)
    const d = Math.min(dist(busca, n), dist(busca, n.slice(0, busca.length)))
    if (d < menor) { menor = d; melhor = c }
  }
  return menor <= max ? melhor : null
}

function renderFim() {
  if (typeof renderPosJogo === 'function') return renderPosJogo() // posjogo.js: tabela completa + histórico
  const f = E.fimDeJogo
  let titulo = 'Partida terminada'
  if (f?.colocacao) titulo = f.colocacao + 'º lugar' + (f.colocacao === 1 ? '!' : '') // Arena: 1º a 8º
  else if (f?.vitoria === true) titulo = 'Vitória!'
  else if (f?.vitoria === false) titulo = 'Derrota'
  $('fimTitulo').textContent = titulo
  const partes = []
  if (f?.campeaoId) partes.push('Você jogou de ' + nomeCampeao(f.campeaoId))
  if (f?.abates != null) partes.push(`${f.abates}/${f.mortes}/${f.assistencias}`)
  if (f?.duracaoSegundos) partes.push(mmss(f.duracaoSegundos) + ' de partida')
  $('fimTexto').textContent = partes.join(' · ')
}

// Voz da equipe: só aparece quando o LoL oferece. v.sala === 'time' = não há grupo, a sala principal é a da equipe.
function vozEquipe(v) {
  return v?.equipe || (v?.naSala && v.sala === 'time' ? v : null)
}
function renderEquipe() {
  const q = vozEquipe(E.voice)
  $('boxEquipe').hidden = !q
  if (!q) return
  $('equipeStatus').textContent = q.naSala ? 'Conectada' : 'Desconectada'
  $('btEquipeEntrar').textContent = q.naSala ? 'Sair da voz' : 'Entrar na voz'
  $('btEquipeEntrar').disabled = !(E.servidorOk && E.conexao === 'conectado')
  $('btEquipeMutar').hidden = !q.naSala
  $('btEquipeMutar').textContent = q.mudo ? 'Ligar mic' : 'Mutar mic'
  $('btEquipeMutar').classList.toggle('perigo', !!q.mudo)
  const lista = $('equipeLista')
  if (lista.contains(document.activeElement) && document.activeElement.type === 'range') return
  const chave = p => p.puuid || p.id || p.nome
  lista.innerHTML = (q.naSala ? q.participantes || [] : []).map(p => `<li class="${p.falando ? 'falando' : ''}" data-id="${esc(chave(p))}">
      <span class="bola"></span><span class="${p.mudo ? 'mudo' : ''}">${esc(p.nome)}${p.eu ? ' <span class="suave">(você)</span>' : ''}</span>
      ${p.eu ? '' : `<button class="bt-mini" data-silenciar="${esc(chave(p))}">${p.mudo ? 'Ouvir' : 'Silenciar'}</button>
        <input type="range" min="0" max="100" value="${Number(p.volume ?? 100)}" aria-label="Volume de ${esc(p.nome)}">`}
    </li>`).join('')
}
function renderVoice() {
  const v = E.voice
  renderEquipe()
  const naSala = !!(v && v.naSala && v.sala !== 'time')
  // sem evento de voice ainda = tratamos como "fora da sala"; se Entrar falhar, o aviso explica
  $('voiceStatus').textContent = naSala ? 'Conectada' : 'Desconectada'
  $('btVoiceEntrar').textContent = naSala ? 'Sair da voz' : 'Entrar na voz'
  $('btVoiceEntrar').disabled = !(E.servidorOk && E.conexao === 'conectado')
  $('btVoiceMutar').hidden = !naSala
  $('optVoiceMudo').checked = !!E.config?.voiceEntrarMudo
  $('btVoiceMutar').textContent = naSala && v.mudo ? 'Ligar mic' : 'Mutar mic'
  $('btVoiceMutar').classList.toggle('perigo', !!(naSala && v.mudo))
  const parts = naSala ? (v.participantes || []) : []
  const lista = $('voiceLista')
  const chave = p => p.puuid || p.id || p.nome
  if (lista.contains(document.activeElement) && document.activeElement.type === 'range') {
    // não redesenhar enquanto arrasta o volume; só atualiza quem está falando
    for (const li of lista.children) {
      const p = parts.find(x => String(chave(x)) === li.dataset.id)
      if (p) li.classList.toggle('falando', !!p.falando)
    }
    return
  }
  // na linha do próprio jogador (eu): volume do microfone (v.microfone; null = o LoL não informou). Mutar fica no botão lá em cima
  const outros = parts.filter(p => !p.eu)
  lista.innerHTML = parts.length ? parts.map(p => `<li class="${p.falando ? 'falando' : ''}" data-id="${esc(chave(p))}">
      <span class="bola"></span><span class="${p.mudo ? 'mudo' : ''}">${esc(p.nome)}${p.eu ? ' <span class="suave">(você)</span>' : ''}</span>
      ${p.eu ? `<span class="mini suave">${p.mudo ? 'mudo' : ''}</span>${Number.isFinite(v.microfone)
        ? `<label class="mic-volume mini suave" title="Volume do seu microfone: como os outros te ouvem">Meu microfone <input type="range" data-microfone min="0" max="100" value="${Number(v.microfone)}" aria-label="Volume do meu microfone"></label>` : ''}`
        : `<button class="bt-mini" data-silenciar="${esc(chave(p))}">${p.mudo ? 'Ouvir' : 'Silenciar'}</button>
           <input type="range" min="0" max="100" value="${Number(p.volume ?? 100)}" aria-label="Volume de ${esc(p.nome)}">`}
    </li>`).join('') : ''
  if (naSala && !outros.length) lista.insertAdjacentHTML('beforeend', '<li class="mini suave">Só você aqui.</li>')
}

function tipoStatus(s) {
  s = String(s || '').toLowerCase()
  if (s === 'chat' || s === 'online' || s === 'mobile') return 'online'
  if (s === 'dnd' || s === 'jogando') return 'jogando'
  if (s === 'away' || s === 'ausente') return 'ausente'
  return 'offline'
}
function textoAmigo(a, st) {
  if (a.jogo && a.jogo.startsWith('hosting')) return 'Numa sala'
  if (JOGO_TXT[a.jogo]) return JOGO_TXT[a.jogo]
  if (a.status === 'mobile') return 'No celular'
  if (a.outroJogo) return 'Jogando ' + a.outroJogo + (st === 'ausente' ? ' · ausente' : '')
  return { online: 'Online', jogando: 'Ocupado', ausente: 'Ausente', offline: 'Offline' }[st]
}
// "Nome#TAG" -> nome normal + tag apagadinha
function nomeComTag(n) {
  const i = String(n || '').lastIndexOf('#')
  return i > 0 ? esc(n.slice(0, i)) + `<span class="tag">#${esc(n.slice(i + 1))}</span>` : esc(n)
}
// Amigos favoritos (estrela): guardados pelo puuid, nunca pelo nome. Ficam sempre no topo, até offline.
const amigosFav = new Set(lerPref('amigosFav', '').split(',').filter(Boolean))
// Pastas de amigos: [{id, nome, membros:[puuid]}]. Cada amigo fica em uma só.
let pastas = []
try {
  const p = JSON.parse(lerPref('pastasAmigos', '[]'))
  if (Array.isArray(p)) pastas = p.filter(x => x && x.id && x.nome && Array.isArray(x.membros)).map(x => ({ id: String(x.id), nome: String(x.nome).slice(0, 24), membros: x.membros.map(String) }))
} catch {}
const gruposFechados = new Set(lerPref('gruposFechados', '').split(',').filter(Boolean))
let amigoArrastado = null
const pastaDe = id => pastas.find(p => p.membros.includes(id)) || null
function salvarPastas() { salvarPref('pastasAmigos', JSON.stringify(pastas)); renderAmigos() }
function porNaPasta(id, pastaId) {
  for (const p of pastas) p.membros = p.membros.filter(x => x !== id)
  pastas.find(p => p.id === pastaId)?.membros.push(id)
  salvarPastas()
}
function renderAmigos() {
  if (amigoArrastado) return // no meio de um arrasto: redesenha quando soltar
  const lista = (E.amigos || []).map(a => ({ ...a, st: tipoStatus(a.status), fav: !!a.puuid && amigosFav.has(a.puuid) }))
  const online = lista.filter(a => a.st !== 'offline')
  $('amigosQtd').textContent = `· ${online.length} online`
  // favoritos primeiro (na ordem que a lista já tem), depois os outros online;
  // com "Mostrar amigos offline" ligado, os offline vêm no fim, apagados
  const verOffline = lerPref('amigosOffline', '') === '1'
  const visivel = a => verOffline || a.st !== 'offline'
  const grupos = [{ id: 'fav', nome: '★ Favoritos', todos: lista.filter(a => a.fav), mostrarTodos: true },
    ...pastas.map(p => ({ id: p.id, nome: p.nome, todos: lista.filter(a => p.membros.includes(a.puuid)), pasta: true }))]
  const temGrupos = grupos.some(g => g.pasta || g.todos.length) || !!lerPref('amigosAgrupar', '')
  // como no menu do client: ordem e grupos à parte para offline, celular e outros jogos
  const porNome = lerPref('amigosOrdem', '') === 'nome', separar = lerPref('amigosAgrupar', '').split(',').filter(Boolean)
  if (porNome) for (const g of [lista, ...grupos.map(x => x.todos)]) g.sort((a, b) => a.nome.localeCompare(b.nome))
  const tipoGrupo = a => (a.st === 'offline' ? 'offline' : a.outroJogo ? 'jogos' : a.status === 'mobile' ? 'mobile' : '')
  const resto = lista.filter(a => !a.fav && !pastaDe(a.puuid)), aParte = a => separar.includes(tipoGrupo(a))
  grupos.push({ id: 'outros', nome: 'Outros', todos: resto.filter(a => !aParte(a)) })
  for (const [k, nome] of [['jogos', 'Outros jogos'], ['mobile', 'No celular'], ['offline', 'Offline']]) if (separar.includes(k)) grupos.push({ id: '_' + k, nome, todos: resto.filter(a => aParte(a) && tipoGrupo(a) === k), mostrarTodos: true })
  const podeConvidar = E.fase === 'Lobby' && E.lobby?.podeConvidar !== false
  // sala aberta de amigo: só fora de fila/seleção/partida (o backend confere de novo)
  const podeEntrar = ['Nenhuma', 'Lobby', 'FimDeJogo'].includes(E.fase)
  // quem já está na sala ou com convite esperando resposta não ganha Convidar (compara sem o #TAG).
  // O Entrar só some para quem já está na sala: convite meu pendente não impede de ir para a sala aberta do amigo.
  const membros = new Set((E.lobby?.membros || []).map(m => semTag(m.nome)))
  const naSala = new Set([...membros, ...(E.lobby?.convites || []).filter(conviteEsperando).map(m => semTag(m.nome))])
  const linhaAmigo = (a, g) => `<li data-amigo="${esc(a.puuid || '')}" data-grupo="${esc(g.id)}" draggable="${!!a.puuid}" class="${a.st === 'offline' ? 'amigo-off' : ''}">
      <span class="st ${(a.outroJogo || a.status === 'mobile') && a.st !== 'offline' ? 'outro' : a.st}"></span>
      ${document.documentElement.dataset.versao === '2' ? (a.iconeId ? avatar(caminhoIcone(a.iconeId), a.nome, 'peq') : avatarVazio()) : ''}
      <span class="nm" title="${esc(a.nome)}">${nomeComTag(a.nome)}<small>${esc(textoAmigo(a, a.st))}${a.sala ? ' · <span class="sala-aberta">sala aberta</span>' : ''}</small></span>
      ${podeEntrar && a.sala && a.puuid && !membros.has(semTag(a.nome))
        ? `<button class="bt-mini bt-entrar" data-entrar-sala="${esc(a.puuid)}" data-nome="${esc(a.nome)}" title="Sala aberta: ${esc(nomeFila(a.sala.fila))}${a.sala.vagas ? ` (${a.sala.ocupadas}/${a.sala.vagas})` : ''}">Entrar</button>`
        : podeConvidar && a.st !== 'offline' && a.status !== 'mobile' && !a.outroJogo && !naSala.has(semTag(a.nome)) && !['inGame', 'championSelect', 'inQueue'].includes(a.jogo)
        ? `<button class="bt-mini" data-convidar="${esc(a.nome)}">Convidar</button>` : ''}
      ${a.puuid ? `<button class="amigo-mais" data-amigo-mais title="Favoritar, mover para pasta…" aria-label="Opções de ${esc(a.nome)}">⋯</button>` : ''}</li>`
  pinta.amigosLista = !lista.length ? '<li class="mini suave">Nenhum amigo online agora.</li>' : grupos.map(g => {
    const mostrar = g.mostrarTodos ? g.todos : g.todos.filter(visivel).sort((a, b) => (a.st === 'offline') - (b.st === 'offline'))
    if (!g.pasta && !g.todos.length) return ''
    const fechado = temGrupos && gruposFechados.has(g.id)
    const cab = temGrupos ? `<li class="grupo-amigos" data-grupo="${esc(g.id)}"><button data-grupo-abrir="${esc(g.id)}" aria-expanded="${!fechado}"><span aria-hidden="true">${fechado ? '▸' : '▾'}</span> ${esc(g.nome)} <small>${g.todos.filter(a => a.st !== 'offline').length}/${g.todos.length}</small></button>${g.pasta ? `<button class="amigo-mais" data-pasta-editar="${esc(g.id)}" title="Editar pasta" aria-label="Editar pasta ${esc(g.nome)}">✎</button>` : ''}</li>` : ''
    return cab + (fechado ? '' : mostrar.map(a => linhaAmigo(a, g)).join('') || `<li class="mini suave" data-grupo="${esc(g.id)}">${g.todos.length ? 'Ninguém online agora.' : 'Arraste amigos para cá.'}</li>`)
  }).join('')
}
let relogioFechar = 0
const tempoFalta = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
// Botão do topo: mostra a situação real da janela (E.manterEstado.janela), não a opção "Manter fechada".
function botaoJanela(est, manter) {
  if (est?.janela === 'fechada') return { texto: 'Janela do LoL: fechada ✓', fechada: true,
    dica: manter && !est.pausado ? 'O app está mantendo a janela grande do LoL fechada.' : 'A janela grande do LoL está fechada.' }
  if (est?.janela === 'fechando') return { texto: 'Janela do LoL: fechando…', fechada: false,
    dica: est.fechaEm ? 'O LoL ainda está carregando. A janela fica escondida e fecha sozinha às ' + new Date(est.fechaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '.'
      : 'A janela fecha sozinha quando a fila ou a partida terminar.' }
  return { texto: 'Fechar janela do LoL', fechada: false,
    dica: manter ? 'Fecha a janela grande do LoL agora e volta a mantê-la fechada.' : 'Fecha a janela grande do LoL (loja, perfil, coleção) e libera memória. O LoL continua ligado por trás: fila, seleção e partida funcionam pelo Nexo.' }
}
function renderConfig() {
  const c = E.config || {}
  $('optAceite').checked = $('optAceite3').checked = !!c.aceiteAutomatico
  $('optFecharUx').checked = !!c.fecharUxAoConectar
  for (const x of document.querySelectorAll('[data-lite-partida]')) x.checked = !!c.descansarNaPartida
  for (const x of document.querySelectorAll('[data-build-auto]')) x.checked = !!c.buildAutomatica
  const volta = $('optVoltarSala'), seg = String(c.voltarSalaSegundos || 0)
  if (![...volta.options].some(o => o.value === seg)) volta.add(new Option(`Depois de ${seg} segundos`, seg)) // valor posto à mão no arquivo
  volta.value = seg
  $('optFecharRiot').checked = !!c.fecharRiotAoConectar
  $('optAmigosOffline').checked = lerPref('amigosOffline', '') === '1'
  $('optPosDetalhado').checked = lerPref('posDetalhado', '') === '1'
  document.body.classList.toggle('posDetalhado', $('optPosDetalhado').checked)
  // manter fechado (config manterUxFechada). Pausa quando o jogador abre o client pelo botão (o núcleo deixa aberto)
  $('optManter2').checked = !!c.manterUxFechada
  $('optAbrirLol').checked = c.abrirLolAoIniciar !== false // padrão: ligado
  // Avisos por fase (aba Client)
  for (const sel of document.querySelectorAll('select[data-aviso]')) {
    if (!sel.options.length) {
      for (const [v, t] of [['frente', 'Trazer para frente'], ['notificacao', 'Notificação'], ['nada', 'Não fazer nada']]) sel.add(new Option(t, v))
    }
    const padrao = sel.dataset.aviso === 'aceitar' ? 'frente' : 'nada'
    sel.value = c.avisos?.[sel.dataset.aviso] || padrao
  }
  // v7: estado da pausa vem de GET /api/client/manter-fechado e do evento janelaLolEstado {ligado, pausado, pausadoAte}
  const pausado = !!c.manterUxFechada && (E.manterEstado?.pausado ?? E.manterPausadoLocal ?? false)
  $('manterPausado').title = E.manterEstado?.pausadoAte
    ? 'Você abriu a janela do LoL. A opção volta a valer quando você clicar em Fechar, no topo (ou às ' + new Date(E.manterEstado.pausadoAte).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ').'
    : 'Você abriu a janela do LoL. A opção volta a valer quando você clicar em Fechar, no topo.'
  $('manterPausado').hidden = !pausado
  const bt = $('btFecharUx'), b = botaoJanela(E.manterEstado, !!c.manterUxFechada)
  bt.textContent = b.texto
  // no visual 2 o botão fica ao lado do rótulo "Janela do LoL": texto curto, com o tempo que falta
  clearTimeout(relogioFechar)
  if (visual2) {
    const est = E.manterEstado, falta = est?.janela === 'fechando' && est.fechaEm ? Math.max(0, Math.ceil((est.fechaEm - Date.now()) / 1000)) : 0
    bt.textContent = b.fechada ? 'Fechada ✓' : falta ? `Fecha em ${tempoFalta(falta)}` : est?.janela === 'fechando' ? 'Fechando…' : 'Fechar'
    if (falta) relogioFechar = setTimeout(renderConfig, 1000)
  }
  bt.dataset.janela = E.manterEstado?.janela || '' // o visual 2 usa para mostrar só o botão que faz sentido
  bt.classList.toggle('mantendo', b.fechada)
  bt.title = b.dica
  // o painel Automático mostra o que está ligado, sem precisar abrir cada janela
  if ($('resumoPrio')) {
    $('resumoPrio').textContent = c.prioridade?.ativo ? 'Ligado' : 'Desligado'
    $('resumoHonra').textContent = { amigos: 'Amigos', aliados: 'Aliado', todos: 'Aleatório', ignorar: 'Ignorar' }[c.modoHonra] || 'Eu escolho'
    for (const id of ['resumoPrio', 'resumoHonra']) $(id).classList.toggle('ligado', id === 'resumoPrio' ? !!c.prioridade?.ativo : ['amigos', 'aliados', 'todos'].includes(c.modoHonra))
  }
}

// ---------- Eventos do backend ----------
function aoEvento({ tipo, dados }) {
  switch (tipo) {
    case 'conexao':
      E.conexao = dados?.status || 'procurando'
      if (E.conexao === 'conectado') carregarListas()
      break
    case 'fase': {
      E.fase = dados?.fase || 'Nenhuma'
      if (E.fase !== 'SelecaoCampeoes') { if (typeof fecharBuild === 'function') fecharBuild(); esconderCroma(); E.escolhaLocal = null; $('buscaCampeao').value = ''; E.skinsDe = null; E.skins = []; E.grade = null; E.verCromas = false; E.favFiltro = null }
      if (E.fase === 'SelecaoCampeoes' && E.ultimaFase !== 'SelecaoCampeoes') carregarRunas()
      if (E.fase === 'PartidaEncontrada' && E.ultimaFase !== 'PartidaEncontrada') avisarJanela()
      if (E.fase !== 'FimDeJogo') E.fimDeJogo = null
      E.ultimaFase = E.fase
      break
    }
    case 'lobby': E.lobby = dados; if (dados && dados.fila != null && !dados.personalizada) E.ultimaFilaId = dados.fila; break
    case 'fila': E.fila = dados && { ...dados, em: agora() }; break
    case 'partidaEncontrada': E.partida = dados && { ...dados, em: agora() }; break
    case 'selecao': {
      const antes = E.selecao && E.selecao.fase + '/' + E.selecao.minhaVez
      E.selecao = dados && { ...dados, em: agora() }
      if (dados) {
        const depois = dados.fase + '/' + dados.minhaVez
        if (antes && antes !== depois) { E.escolhaLocal = null; $('buscaCampeao').value = '' }
        // na escolha, o campeão já marcado vira a seleção atual; no ban, a intenção de ban que o client guardou
        const ehBan = dados.fase === 'ban' && dados.minhaVez
        // logo depois de um clique, um aviso atrasado do client não desfaz a escolha do usuário (bug 17)
        const cliqueRecente = E.escolhaManualEm && Date.now() - E.escolhaManualEm < 2500
        if (!ehBan && dados.minhaSelecao?.campeaoId && !cliqueRecente) E.escolhaLocal = dados.minhaSelecao.campeaoId
        const banMarcado = dados.minhaSelecao?.banIntencaoId || (dados.acaoAtual?.tipo === 'ban' && dados.acaoAtual.campeaoId)
        if (ehBan && banMarcado && !E.escolhaLocal && aliadoQuePretende(banMarcado) === null) E.escolhaLocal = banMarcado
      }
      break
    }
    case 'selecaoGrade': E.grade = dados; break
    case 'amigos': E.amigos = dados || []; break
    case 'convitesRecebidos': {
      const antes = new Set((E.convitesRecebidos || []).map(c => c.id))
      E.convitesRecebidos = Array.isArray(dados) ? dados : []
      if (E.convitesRecebidos.some(c => !antes.has(c.id))) avisarJanela() // convite novo: chama atenção
      break
    }
    case 'voice': E.voice = dados; break
    case 'chatSala': E.chatSala = dados; if (typeof renderChatSala === 'function') renderChatSala(); return // chat.js
    case 'conversas': E.conversas = dados; if (typeof renderConversas === 'function') renderConversas(); return // conversas.js
    case 'perfil': E.perfil = dados; break
    case 'fimDeJogo': E.fimDeJogo = dados; break
    case 'voltaSala': // contagem para voltar sozinho à sala: {ate} | {falhou} | null
      E.voltaSala = dados
      if (dados?.falhou) aviso('Não consegui voltar para a sala sozinho. Use o botão "Jogar de novo".', 'erro')
      break
    case 'config': E.config = dados || {}; break
    case 'filas': if (Array.isArray(dados) && dados.length) E.filas = dados; break // a lista muda quando entra/sai um modo do momento
    case 'abrirLol': E.abrirLol = dados || null; break // v10: {status, mensagem}
    case 'janelaLolEstado': E.manterEstado = dados || null; if (dados && 'pausado' in dados) E.manterPausadoLocal = null; renderConfig(); break
    case 'janelaLol': // v5: o LoL reabriu a janela pesada e o app escondeu/fechou de novo
      E.janelaLol = dados || null
      // v7.1: toda ação traz {ligado, pausado, pausadoAte}; vale mais que o palpite local
      if (dados && 'pausado' in dados) { E.manterEstado = { ...E.manterEstado, ligado: dados.ligado, pausado: dados.pausado, pausadoAte: dados.pausadoAte ?? null, ...('janela' in dados ? { janela: dados.janela, fechaEm: dados.fechaEm } : {}) }; E.manterPausadoLocal = null }
      if (dados?.reabriu && dados.ok !== false) aviso(dados.acao === 'fechou' ? 'O LoL abriu a janela pesada sozinho; fechei de novo.' : 'O LoL abriu a janela pesada sozinho; escondi de novo.', 'ok')
      renderConfig(); break
    case 'buildAuto': aoBuildAuto(dados); break // build.js
    case 'penalidade': E.penalidade = dados && dados.segundosRestantes > 0 ? { ...dados, em: agora() } : null; break
    default: return
  }
  pedirDesenho()
}
function avisarJanela() {
  // pisca o título para chamar atenção se a janela estiver atrás de outra
  let n = 0
  const titulo = 'Nexo'
  const t = setInterval(() => {
    document.title = n++ % 2 ? titulo : '⚠ PARTIDA ENCONTRADA'
    if (n > 20 || E.fase !== 'PartidaEncontrada') { clearInterval(t); document.title = titulo }
  }, 700)
}
async function carregarListas() {
  try { const c = await api.get('/api/campeoes'); if (Array.isArray(c)) E.campeoes = c.slice().sort((a, b) => a.nome.localeCompare(b.nome)) } catch {}
  try { const f = await api.get('/api/feiticos'); if (Array.isArray(f) && f.length) E.feiticos = f } catch {}
  try { const q = await api.get('/api/filas'); if (Array.isArray(q) && q.length) E.filas = q } catch {}
  try { E.config = await api.get('/api/config') || {} } catch {}
  if (!E.voice) try { E.voice = await api.get('/api/voice/estado') } catch {}
  renderTudo()
}
async function carregarRunas() {
  try { const r = await api.get('/api/runas'); if (Array.isArray(r)) { E.runas = r; renderSelecao() } } catch {}
}

// ---------- Cliques ----------
document.addEventListener('dblclick', e => { if (e.target.closest('[data-escolher-fila]')) document.querySelector('.criar-sala [data-fila]')?.click() })
document.addEventListener('click', async e => {
  const t = e.target.closest('button')
  if (!t || t.disabled) return
  if (t.dataset.vaga || t.dataset.lado) { // trocar de equipe (Arena) ou de time (personalizada)
    const [equipe, lugar] = String(t.dataset.vaga || '').split(',').map(Number)
    t.disabled = true
    await acao('/api/lobby/equipe', t.dataset.lado ? { lado: t.dataset.lado } : { equipe, lugar })
    setTimeout(() => { t.disabled = false }, 1500)
    return
  }
  if (t.dataset.filaFav) {
    const id = Number(t.dataset.filaFav)
    if (filasFav.has(id)) filasFav.delete(id); else filasFav.add(id)
    salvarPref('filasFav', [...filasFav].join(',')); renderFilas(); return
  }
  if (t.dataset.abaFila) { abaFila = t.dataset.abaFila; salvarPref('abaFila', abaFila); renderFilas(); return }
  if (t.dataset.escolherFila) {
    filaEscolhida = Number(t.dataset.escolherFila); salvarPref('filaEscolhida', filaEscolhida); renderFilas()
    document.querySelector(`[data-escolher-fila="${filaEscolhida}"]`)?.focus()
    if (typeof renderPenalidade === 'function') renderPenalidade()
    return
  }
  if (t.dataset.fila) {
    E.ultimaFilaId = Number(t.dataset.fila)
    lembrarFila(E.ultimaFilaId)
    return acao('/api/lobby/criar', { filaId: E.ultimaFilaId })
  }
  if (t.dataset.treino) return acao('/api/lobby/personalizada', { modo: t.dataset.treino })
  if (t.dataset.carta || t.dataset.banco) {
    const s = E.selecao
    if (!s?.regras?.aram || enviandoAram) return
    const banco = !!t.dataset.banco
    const campeaoId = Number(t.dataset.banco || t.dataset.carta)
    if (banco ? !s.minhaSelecao.confirmado || !s.regras.banco?.includes(campeaoId)
      : !s.minhaVez || s.fase !== 'pick' || !s.subconjunto?.includes(campeaoId)) return
    enviandoAram = true
    if (!banco) buscarArte(campeaoId, caminhosArte(campeaoId)) // adianta a arte enquanto o LoL confirma a carta
    renderGrade()
    try { await acao(banco ? '/api/selecao/banco' : '/api/selecao/confirmar', { campeaoId }) }
    finally { enviandoAram = false; renderGrade() }
    return
  }
  if (t.dataset.camp) {
    const id = Number(t.dataset.camp)
    if (E.selecao.fase === 'ban' && E.selecao.minhaVez && aliadoQuePretende(id) !== null) return aviso('Um aliado quer jogar com esse campeão. Escolha outro para banir.')
    E.escolhaLocal = id
    E.escolhaManualEm = Date.now()
    renderSelecao()
    // ban: só marca a intenção (aliados veem); o ban de verdade é no botão "Banir". Escolha: marca o campeão.
    if (E.selecao.fase === 'ban' && E.selecao.minhaVez) acao('/api/selecao/intencao-ban', { campeaoId: id })
    else acao('/api/selecao/escolher', { campeaoId: id })
    return
  }
  if (t.dataset.favFiltro != null) { E.favFiltro = t.dataset.favFiltro; renderFiltros(); renderGrade(); return }
  if (t.dataset.filtro != null) { E.filtro = t.dataset.filtro; E.favFiltro = null; renderFiltros(); renderGrade(); return }
  if (t.dataset.fav) {
    const id = Number(t.dataset.fav)
    const r = t.getBoundingClientRect()
    return abrirPopFav(id, r.left, r.top - 150)
  }
  if (t.dataset.verCromas) { E.verCromas = t.dataset.verCromas === '1'; renderSelecao(); return }
  if (t.dataset.skin) return acao('/api/selecao/skin', { skinId: Number(t.dataset.skin) })
  if (t.id === 'btAleatorio') {
    const ehBan = E.selecao.fase === 'ban' && E.selecao.minhaVez
    const dicaFinal = E.selecao.minhaVez ? '. Clique em ' + (ehBan ? 'Banir' : 'Confirmar') + ' para valer.' : '.'
    // fila com "aleatório" do próprio client: o servidor sorteia. Nas outras, sorteamos aqui (só marca, não trava).
    if (!ehBan && E.selecao.regras?.permiteAleatorio === true && !E.filtro && !$('buscaCampeao').value) {
      // o servidor sorteia entre os que você pode jogar e já marca (sem o bônus de bravura da Arena, por enquanto)
      const r = await acao('/api/selecao/aleatorio', {})
      if (r && r.campeaoId) { E.escolhaLocal = r.campeaoId; aviso('Sorteado: ' + nomeCampeao(r.campeaoId) + dicaFinal, 'ok'); renderSelecao() }
      return
    }
    // com filtro/busca (ou no ban), sorteia aqui entre os que aparecem na grade
    const livres = campeoesVisiveis().lista.filter(c => !c.bloqueado)
    if (!livres.length) return
    const c = livres[Math.floor(Math.random() * livres.length)]
    aviso('Sorteado: ' + c.nome + dicaFinal, 'ok')
    E.escolhaLocal = c.id
    E.escolhaManualEm = Date.now()
    renderSelecao()
    acao(ehBan ? '/api/selecao/intencao-ban' : '/api/selecao/escolher', { campeaoId: c.id })
    return
  }
  if (t.dataset.entrarSala) return acao('/api/amigos/entrar-sala', { puuid: t.dataset.entrarSala }, 'Entrando na sala de ' + String(t.dataset.nome || 'seu amigo').split('#')[0] + '…')
  if (t.dataset.conviteAceitar) { t.disabled = true; return acao('/api/convites/aceitar', { id: t.dataset.conviteAceitar }, 'Convite aceito. Entrando na sala…') }
  if (t.dataset.conviteRecusar) { t.disabled = true; return acao('/api/convites/recusar', { id: t.dataset.conviteRecusar }, 'Convite recusado.') }
  if (t.dataset.verAmigos !== undefined) { // vaga livre: leva até a lista de amigos (abre o painel se estiver minimizado)
    const p = $('painelAmigos')
    if (p.classList.contains('recolhido')) p.querySelector('[data-recolher-painel]').click()
    p.scrollIntoView({ block: 'nearest' })
    p.classList.remove('chamando'); void p.offsetWidth; p.classList.add('chamando')
    const b = p.querySelector('[data-convidar]')
    if (b) b.focus(); else aviso('Nenhum amigo disponível para convidar agora.')
    return
  }
  if (t.dataset.convidar) return acao('/api/amigos/convidar', { nome: t.dataset.convidar }, 'Convite enviado para ' + t.dataset.convidar + '.')
  switch (t.id) {
    case 'btAbrirLol': E.abrirLol = { status: 'abrindo', mensagem: 'Abrindo o LoL… isso leva uns segundos.' }; renderConexao()
      return acao('/api/client/abrir-lol', {})
    case 'btFecharUx': E.manterPausadoLocal = false; renderConfig()
      return acao('/api/client/fechar-ux', {}, r => r?.adiadoMs > 0
        ? 'O LoL ainda está carregando. A janela fica escondida e fecha sozinha em até ' + Math.ceil(r.adiadoMs / 60000) + ' min.'
        : E.config?.manterUxFechada
        ? 'Janela do LoL fechada, e vou mantê-la fechada. Para usar, clique em "Abrir janela do LoL".'
        : 'Janela do LoL fechada. Para voltar, clique em "Abrir janela do LoL".')
    case 'btAbrirUx': E.manterPausadoLocal = true; renderConfig()
      return acao('/api/client/abrir-ux', {}, E.config?.manterUxFechada
        ? 'Abrindo a janela do LoL. "Manter sempre fechada" fica pausado até você clicar em Fechar, no topo.'
        : 'Abrindo a janela do LoL… pode demorar alguns segundos.')
    case 'btSairLobby': return acao('/api/lobby/sair')
    case 'btProcurar': return acao('/api/fila/entrar')
    case 'btSairFila': return acao('/api/fila/sair')
    case 'btAceitar': return acao('/api/partida/aceitar')
    case 'btRecusar': return acao('/api/partida/recusar')
    case 'btConfirmar':
      if (E.selecao.fase === 'ban' && E.selecao.minhaVez) {
        if (aliadoQuePretende(E.escolhaLocal) !== null) return renderSelecao() // desmarca e avisa
        return banirEscolhido()
      }
      // manda o campeão que o usuário vê selecionado: confirma o dele, nunca o da lista (bug 17)
      return acao('/api/selecao/confirmar', E.escolhaLocal > 0 ? { campeaoId: E.escolhaLocal } : {})
    case 'btInverterFeiticos': return mudarFeiticos('inverter')
    case 'btReconectar': return acao('/api/partida/reconectar')
    case 'btJogarDeNovo': return acao('/api/fim/voltar', { jogarNovamente: true }) // volta para a mesma sala, com o grupo
    case 'btVoltaCancelar': return acao('/api/fim/cancelar-volta', {}, 'Cancelado. Pode ver o placar com calma.')
    case 'btVoltarInicio': return acao('/api/fim/voltar', {})
    case 'btFecharRiot': return acao('/api/client/fechar-riot', {}, 'Janela da Riot fechada. Login e amigos continuam funcionando.')
    case 'btAbrirRiot': return acao('/api/client/abrir-riot', {}, 'Abrindo a janela da Riot…')
    case 'btVoiceEntrar': return acao(E.voice?.naSala && E.voice.sala !== 'time' ? '/api/voice/sair' : '/api/voice/entrar', { sala: 'grupo' })
    case 'btVoiceMutar': return acao('/api/voice/mutar', { mudo: !(E.voice && E.voice.mudo) })
    case 'btEquipeEntrar': return acao(vozEquipe(E.voice)?.naSala ? '/api/voice/sair' : '/api/voice/entrar', { sala: 'time' })
    case 'btEquipeMutar': return acao('/api/voice/mutar', { sala: 'time', mudo: !vozEquipe(E.voice)?.mudo })
  }
})
// Campeão que um aliado pretende jogar: no ban ele fica apagado e não pode ser banido (24/12; antes só avisava).
// Devolve null se nenhum aliado pretende; senão o nome do aliado ('' quando não dá para saber quem).
function aliadoQuePretende(id) {
  if (!(id > 0)) return null
  const s = E.selecao || {}
  const time = Array.isArray(s.jogadores) && s.jogadores.length ? s.jogadores.filter(j => j.meuTime) : (s.meuTime || [])
  const aliado = time.find(j => !(j.souEu || j.eu) && (j.intencaoId === id || (j.intencao && j.campeaoId === id)))
  if (aliado) return aliado.nome ? String(aliado.nome).split('#')[0] : ''
  return (E.grade || []).some(c => c.id === id && c.intencaoAliado) ? '' : null
}
async function banirEscolhido() {
  const r = await acao('/api/selecao/banir', { campeaoId: E.escolhaLocal })
  if (r) E.escolhaLocal = null
  return r
}
$('btTestarAviso').addEventListener('click', () => acao('/api/avisos/testar', { modo: 'notificacao', fase: 'aceitar' }, 'Olhe o canto de baixo da tela.'))
// Ícone personalizado da notificação: a imagem é reduzida aqui para um PNG pequeno e vai para o app, que guarda.
function mostrarIconeAviso(r) {
  const padrao = lerPref('iconeRaiz', '0') === '1' ? 'icone-raiz.png' : 'icone.png'
  $('avisoIconeImg').src = r?.personalizado && r.imagem ? r.imagem : padrao
  $('btAvisoIconePadrao').hidden = !r?.personalizado
}
;(async () => { try { mostrarIconeAviso(await api.get('/api/avisos/icone')) } catch { mostrarIconeAviso(null) } })()
$('btAvisoIconeEscolher').addEventListener('click', () => $('avisoIconeArquivo').click())
$('avisoIconeArquivo').addEventListener('change', async e => {
  const arq = e.target.files?.[0]
  e.target.value = ''
  if (!arq) return
  if (!arq.type.startsWith('image/') || arq.size > 20 * 1024 * 1024) return aviso('Escolha uma imagem (PNG, JPG, GIF, WebP...).', 'erro')
  let img
  try { img = await createImageBitmap(arq) } catch { return aviso('Não consegui abrir essa imagem. Tente outra.', 'erro') }
  let dados = ''
  for (const lado of [128, 96, 64]) {
    const cv = document.createElement('canvas'); cv.width = cv.height = lado
    const esc = Math.min(lado / img.width, lado / img.height), w = img.width * esc, h = img.height * esc
    cv.getContext('2d').drawImage(img, (lado - w) / 2, (lado - h) / 2, w, h)
    dados = cv.toDataURL('image/png')
    if (dados.length < 60000) break
  }
  img.close?.()
  const r = await acao('/api/avisos/icone', { imagem: dados }, 'Ícone da notificação trocado.')
  if (r) mostrarIconeAviso(r)
})
$('btAvisoIconePadrao').addEventListener('click', async () => {
  const r = await acao('/api/avisos/icone', { padrao: true }, 'Voltou ao ícone padrão.')
  if (r) mostrarIconeAviso(r)
})
document.addEventListener('change', async e => {
  const t = e.target
  if (t.id === 'optAceite' || t.id === 'optAceite3') {
    $('optAceite').checked = $('optAceite3').checked = t.checked
    const r = await acao('/api/config', { aceiteAutomatico: t.checked }, t.checked ? 'Vou aceitar as partidas sozinho.' : 'Aceite automático desligado.')
    if (r && typeof r === 'object' && 'aceiteAutomatico' in r) E.config = r
    else if (!r) renderConfig()
  } else if (t.matches?.('[data-build-auto]')) {
    const r = await acao('/api/config', { buildAutomatica: t.checked }, t.checked ? 'Combinado: ao confirmar o campeão, coloco as runas, os itens e os feitiços mais usados.' : 'Runas e build só quando você pedir.')
    if (r && typeof r === 'object' && 'aceiteAutomatico' in r) E.config = { ...r, buildAutomatica: t.checked }
    renderConfig()
    if (E.selecao) renderSelecao()
  } else if (t.id === 'optVoltarSala') {
    const r = await acao('/api/config', { voltarSalaSegundos: Number(t.value) },
      t.value === '0' ? 'Combinado: depois da partida, você decide quando sair do placar.' : 'Combinado: depois da partida, volto sozinho para a sala.')
    if (r && typeof r === 'object' && 'voltarSalaSegundos' in r) E.config = r
    renderConfig()
  } else if (t.id === 'optFecharUx') {
    const r = await acao('/api/config', { fecharUxAoConectar: t.checked },
      t.checked ? 'Ao conectar, vou fechar a janela do LoL sozinho.' : 'A janela do LoL fica aberta ao conectar.')
    if (r && typeof r === 'object' && 'fecharUxAoConectar' in r) E.config = r
    else if (!r) renderConfig()
  } else if (t.matches?.('[data-lite-partida]')) {
    const r = await acao('/api/config', { descansarNaPartida: t.checked },
      t.checked ? 'Combinado: fecho o Nexo quando a partida começar e abro de novo no fim.' : 'O Nexo fica aberto durante a partida.')
    if (r && typeof r === 'object' && 'descansarNaPartida' in r) E.config = r
    renderConfig()
  } else if (t.id === 'optAbrirLol') {
    const r = await acao('/api/config', { abrirLolAoIniciar: t.checked },
      t.checked ? 'Combinado: quando o Nexo abrir, eu abro o LoL junto.' : 'O Nexo não vai mais abrir o LoL sozinho.')
    if (r && typeof r === 'object' && 'abrirLolAoIniciar' in r) E.config = r
    else if (r && E.config) E.config.abrirLolAoIniciar = t.checked
    renderConfig()
  } else if (t.id === 'optManter2') {
    if (t.checked) E.manterPausadoLocal = false
    const r = await acao('/api/config', { manterUxFechada: t.checked },
      t.checked ? 'Combinado: se o LoL abrir a janela sozinho, eu fecho de novo.' : 'Pronto: o app não mexe mais na janela do LoL.')
    if (r && typeof r === 'object' && 'manterUxFechada' in r) E.config = r
    else if (r && E.config) E.config.manterUxFechada = t.checked
    renderConfig()
  } else if (t.dataset?.aviso) {
    const nome = { frente: 'trazer o Nexo para frente', notificacao: 'mostrar uma notificação', nada: 'não fazer nada' }[t.value] || ''
    const r = await acao('/api/config', { avisos: { [t.dataset.aviso]: t.value } }, `Combinado: nesse momento vou ${nome}.`)
    if (r && typeof r === 'object' && 'avisos' in r) E.config = r
    else if (r && E.config) E.config.avisos = { ...(E.config.avisos || {}), [t.dataset.aviso]: t.value }
    renderConfig()
  } else if (t.id === 'optVoiceMudo') {
    const r = await acao('/api/config', { voiceEntrarMudo: t.checked },
      t.checked ? 'Você vai entrar na voz com o microfone mutado.' : 'Você vai entrar na voz com o microfone ligado.')
    if (r && typeof r === 'object' && 'voiceEntrarMudo' in r) E.config = r
    renderVoice()
  } else if (t.id === 'optAmigosOffline') {
    salvarPref('amigosOffline', t.checked ? '1' : '0'); renderAmigos()
  } else if (t.id === 'optPosDetalhado') {
    salvarPref('posDetalhado', t.checked ? '1' : '0')
    document.body.classList.toggle('posDetalhado', t.checked)
    if (typeof renderTabela === 'function' && typeof dadosPartida === 'function' && dadosPartida()) renderTabela(dadosPartida())
  } else if (t.id === 'optFecharRiot') {
    const r = await acao('/api/config', { fecharRiotAoConectar: t.checked },
      t.checked ? 'Ao conectar, vou fechar a janela da Riot (login) sozinho.' : 'A janela da Riot (login) fica aberta ao conectar.')
    if (r && typeof r === 'object' && 'fecharRiotAoConectar' in r) E.config = r
    else if (!r) renderConfig()
  } else if (t.id === 'feitico1' || t.id === 'feitico2') {
    mudarFeiticos(t.id)
  } else if (t.id === 'paginaRunas') {
    acao('/api/selecao/runas', { paginaId: Number(t.value) || t.value })
  } else if (t.id === 'rota1' || t.id === 'rota2') {
    const p = $('rota1').value
    if (p === 'FILL') $('rota2').value = ''
    $('rota2').hidden = p === 'FILL'
    // escolheu a rota que estava na outra caixa: as duas trocam de lugar, como no LoL (nunca ficam iguais)
    const outra = $(t.id === 'rota1' ? 'rota2' : 'rota1')
    if (t.value && t.value === outra.value) outra.value = t.dataset.antes !== t.value ? t.dataset.antes || '' : ''
    for (const x of [t, outra]) x.dataset.antes = x.value
    acao('/api/lobby/rotas', { primaria: $('rota1').value, secundaria: $('rota2').value })
  } else if (t.dataset?.microfone !== undefined) {
    acao('/api/voice/microfone', { volume: Number(t.value) })
  } else if (t.type === 'range' && t.closest('#voiceLista, #equipeLista')) {
    const id = t.closest('li').dataset.id
    const equipe = !!t.closest('#equipeLista')
    const p = ((equipe ? vozEquipe(E.voice) : E.voice)?.participantes || []).find(x => String(x.puuid || x.id || x.nome) === id) || {}
    acao('/api/voice/volume', { ...(p.puuid ? { puuid: p.puuid } : { nome: p.nome || id }), ...(equipe ? { sala: 'time' } : {}), volume: Number(t.value) })
  }
})
// silenciar outra pessoa (só para mim)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-silenciar]')
  if (!b) return
  const equipe = !!b.closest('#equipeLista')
  const p = ((equipe ? vozEquipe(E.voice) : E.voice)?.participantes || []).find(x => String(x.puuid || x.id || x.nome) === b.dataset.silenciar)
  if (p) acao('/api/voice/mutar', { ...(p.puuid ? { puuid: p.puuid } : { nome: p.nome }), ...(equipe ? { sala: 'time' } : {}), mudo: !p.mudo })
})
$('buscaCampeao').addEventListener('input', () => renderGrade())
// funções numa linha só: se não couberem, a rodinha do mouse rola de lado
$('filtroFuncoes').addEventListener('wheel', e => {
  const el = e.currentTarget
  if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { el.scrollLeft += e.deltaY; e.preventDefault() }
}, { passive: false })
$('soDisp').addEventListener('change', () => renderGrade())
// prévia do croma: mouse, Tab ou toque; Esc fecha
// vale para a faixa "Ver cromas" e para as bolinhas de cor
for (const [id, alvo] of [['skins', '.croma-op'], ['cromas', '.croma']]) {
  const box = $(id), croma = e => e.target.closest?.(alvo)
  const focado = () => { const b = document.activeElement; return box.contains(b) && b.matches(alvo + ':focus-visible') ? b : null }
  box.addEventListener('pointerover', e => { const b = croma(e); if (b) verCroma(b) })
  box.addEventListener('pointerout', e => { if (croma(e) && !croma(e).contains(e.relatedTarget)) { const b = focado(); if (b) verCroma(b); else esconderCroma() } })
  box.addEventListener('focusin', () => { const b = focado(); if (b) verCroma(b) })
  box.addEventListener('focusout', () => esconderCroma())
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') esconderCroma() })
// setas ← → trocam a skin (quando não está digitando em nenhum campo)
document.addEventListener('keydown', e => {
  if (E.fase !== 'SelecaoCampeoes' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
  if (e.target.closest?.('input, select, textarea, dialog[open]')) return
  const b = $('previa').querySelector(e.key === 'ArrowLeft' ? '.previa-seta.esq' : '.previa-seta.dir')
  if (b) { e.preventDefault(); b.click() }
})
$('buscaCampeao').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.target.value = ''; renderGrade() }
  if (e.key === 'Enter') { const b = $('gradeCampeoes').querySelector('[data-camp]:not(:disabled)'); if (b) b.click() }
})

// ---------- Bipe: últimos 10 segundos da minha vez de escolher ----------
let som = null
// o navegador só deixa tocar depois de um clique ou tecla na janela
for (const tipo of ['pointerdown', 'keydown']) document.addEventListener(tipo, () => { som ||= new AudioContext(); som.resume() }, { capture: true })
function biparFimDoTempo() {
  const s = E.selecao
  if (E.fase !== 'SelecaoCampeoes' || s?.fase !== 'pick' || !s.minhaVez || s.minhaSelecao?.confirmado || s.tempo?.infinito) return
  const resta = Math.ceil(((s.tempo?.ate || s.em + s.segundos * 1000) - agora()) / 1000)
  if (!(resta > 0 && resta <= 10) || som?.state !== 'running') return
  const nota = som.createOscillator(), volume = som.createGain()
  nota.frequency.value = resta <= 3 ? 1175 : 880 // os três últimos, mais agudos
  volume.gain.setValueAtTime(0.12, som.currentTime)
  volume.gain.exponentialRampToValueAtTime(0.001, som.currentTime + 0.12)
  nota.connect(volume).connect(som.destination)
  nota.start(); nota.stop(som.currentTime + 0.13)
}

// ---------- Relógio: atualiza contagens 1x por segundo ----------
setInterval(() => {
  biparFimDoTempo() // antes do teste abaixo: toca mesmo com a janela minimizada
  if (document.hidden) return
  if (E.fase === 'Fila') renderFila()
  else if (E.fase === 'PartidaEncontrada') renderPartida()
  else if (E.fase === 'SelecaoCampeoes' && E.selecao) {
    renderRelogioSelecao()
    if (E.selecao.pedidosTroca?.length) atualizarTempoTroca()
  }
}, 1000)

// ---------- Início ----------
E.favRotas = new Map()
try { for (const [id, l] of Object.entries(JSON.parse(lerPref('favoritosRota', 'null')) || {})) if (Array.isArray(l) && l.length) E.favRotas.set(Number(id), new Set(l)) } catch {}
// favoritos da versão antiga (sem rota) continuam valendo em qualquer rota
if (lerPref('favoritosRota', '') === '') for (const id of lerPref('favoritos', '').split(',').filter(Boolean)) E.favRotas.set(Number(id), new Set(['TODAS']))
aplicarTema(params.get('tema') || lerPref('tema', 'escuro'))
renderTudo()
document.body.classList.toggle('posDetalhado', lerPref('posDetalhado', '') === '1')
document.addEventListener('visibilitychange', () => { if (!document.hidden) pedirDesenho() })
api.eventos(aoEvento, ok => { if (E.servidorOk !== ok) { E.servidorOk = ok; renderTudo() } })
