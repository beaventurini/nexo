// Configuração do usuário, validada campo a campo e gravada de forma atômica.
// Fica em %APPDATA%\Nexo\config.json (fora da pasta do app, sobrevive a atualizações).
import { pastaDados } from './pastaDados.js'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const PASTA = pastaDados()
const ARQ = path.join(PASTA, 'config.json')

// Mensagens prontas do chat da sala: "botao" é o que aparece no botão, "texto" é o que vai no chat (pedido 23/12).
export const MENSAGENS_PADRAO = Object.freeze([
  Object.freeze({ botao: '✅ Pronto', texto: '✅ Pronto!' }),
  Object.freeze({ botao: '⏳ Espera', texto: '⏳ Espera 1 minuto' }),
  Object.freeze({ botao: '❌ Agora não', texto: '❌ Agora não dá' }),
  Object.freeze({ botao: '🎮 Bora?', texto: '🎮 Bora jogar?' }),
])
const MAX_BOTAO = 20
const MAX_TEXTO_CHAT = 200 // igual ao limite de envio (chatSala.js)

const PADRAO = Object.freeze({
  mensagensChat: MENSAGENS_PADRAO,
  aceiteAutomatico: false,
  modoHonra: 'manual',
  // Depois da partida, volta sozinho para a sala após tantos segundos vendo o placar (pedido 24/12). 0 = desligado.
  voltarSalaSegundos: 0,
  amigosHonra: Object.freeze([]),
  fecharUxAoConectar: false,
  // fecha a janela grande do LoL quando a partida começa
  fecharUxNaPartida: false,
  // Fecha a janelinha do Nexo durante a partida e abre de novo no fim (pedido 24/12, descanso.js).
  descansarNaPartida: false,
  fecharRiotAoConectar: false,
  // Se a janela do LoL reabrir sozinha (partida encontrada, seleção), fecha de novo.
  manterUxFechada: false,
  // Abre o LoL (pelo Riot Client oficial) quando o Nexo inicia e o LoL está fechado.
  abrirLolAoIniciar: true,
  // Lista de prioridade automática na seleção de campeões.
  // bans: até 3 campeões (em ordem); picks: até 10 (em ordem); segundos: contagem antes de confirmar.
  // rotas (pedido 23/12): {picks: {id: ['BOTTOM', ...]}, bans: {...}} = em que rotas SUAS o campeão vale. Sem nada = todas.
  prioridade: Object.freeze({ ativo: false, bans: [], picks: [], rotas: Object.freeze({ picks: {}, bans: {} }), segundos: 5 }),
  // Entrar na sala de voz já com o microfone mutado (pedido 23/12).
  voiceEntrarMudo: false,
  // Ao confirmar o campeão, importar runas e itens mais usados sozinho (buildAuto.js).
  buildAutomatica: true,
  // O que o automático importa, onde fica o Flash e quando a janela de build abre sozinha (pedido 24/12).
  buildRunas: true,
  buildItens: true,
  buildFeiticos: true,
  flashTecla: 'manter',
  buildAbrirSelecao: false,
  buildAbrirCarregamento: false,
  // Letra do tier embaixo de cada carta do ARAM: Desordem, dentro do jogo (cartasNoJogo.js, pedido 24/12).
  tierNasCartas: true,
  // Tela cheia não deixa nada aparecer por cima: nessa partida o jogo vai para "sem bordas" e volta depois (telaCheia.js).
  cartasTelaCheia: true,
  // O Nexora fecha quando a partida começa de verdade, depois do carregamento (bliteNaPartida.js).
  buildFecharNaPartida: true,
  // Placar por cima do jogo (hud.js).
  hudObjetivos: true,
  hudFarm: true,
  hudOuro: true,
  hudHabilidade: true,
  hudVisao: true,
  hudItem: true,
  // Gravar a partida (gravacao.js): 'nao', 'partida' (toda) ou 'destaques' (só os lances).
  gravar: 'nao',
  // Escolher e banir sozinho pelos melhores da tier list da sua rota (depois da sua lista, se ela estiver ligada).
  melhorPickAuto: false,
  melhorBanAuto: false,
  // Janela do app: tamanho que vale da próxima vez (arrastado ou um dos 3 do LoL), com ou sem a barra do Windows.
  tamanhoJanela: '1280x720',
  semMoldura: false,
  // Aviso por fase (aba Client): 'frente' (traz a janela para frente), 'notificacao' (aviso no canto da tela)
  // ou 'nada'. Pedido 20/12.
  avisos: Object.freeze({ fila: 'nada', aceitar: 'frente', intencao: 'nada', banimento: 'nada', escolha: 'nada', preparacao: 'nada' }),
})

export const FASES_AVISO = Object.freeze(['fila', 'aceitar', 'intencao', 'banimento', 'escolha', 'preparacao'])
const MODOS_AVISO = ['frente', 'notificacao', 'nada']

const listaIds = (l, max) => (Array.isArray(l) ? [...new Set(l.filter((x) => Number.isInteger(x) && x > 0 && x < 10000))].slice(0, max) : [])

export const ROTAS_PRIORIDADE = Object.freeze(['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'])
// Só campeões que estão na lista e rotas conhecidas, sempre na mesma ordem. Todas marcadas = nenhuma restrição.
function rotasDosCampeoes(r, ids) {
  const v = {}
  for (const id of ids) {
    const pedidas = id > 0 && r && Array.isArray(r[id]) ? ROTAS_PRIORIDADE.filter((x) => r[id].includes(x)) : []
    if (pedidas.length && pedidas.length < ROTAS_PRIORIDADE.length) v[id] = pedidas
  }
  return v
}

// Uma linha só, sem caracteres invisíveis; corta por caractere inteiro (não parte um emoji no meio).
const linhaLimpa = (t, max) => [...(typeof t === 'string' ? t : '').replace(/[\p{Cc}\u2028-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()]
  .reduce((s, ch) => (s.length + ch.length <= max ? s + ch : s), '').trim()

// Reconstrói o objeto só com campos conhecidos e tipos certos. O resto é descartado.
export function validar(c) {
  const v = { ...PADRAO, prioridade: { ...PADRAO.prioridade }, avisos: { ...PADRAO.avisos } }
  if (!c || typeof c !== 'object') return v
  // qualquer tamanho que o usuário deixar arrastando, dentro de limites
  const tam = /^(\d{3,4})x(\d{3,4})$/.exec(String(c.tamanhoJanela || ''))
  if (tam && +tam[1] >= 900 && +tam[1] <= 3840 && +tam[2] >= 560 && +tam[2] <= 2160) v.tamanhoJanela = c.tamanhoJanela
  if (c.avisos && typeof c.avisos === 'object') {
    for (const f of FASES_AVISO) if (MODOS_AVISO.includes(c.avisos[f])) v.avisos[f] = c.avisos[f]
  }
  // Sempre 4; campo vazio volta ao padrão daquele botão.
  if (Array.isArray(c.mensagensChat)) {
    v.mensagensChat = MENSAGENS_PADRAO.map((d, i) => ({
      botao: linhaLimpa(c.mensagensChat[i]?.botao, MAX_BOTAO) || d.botao,
      texto: linhaLimpa(c.mensagensChat[i]?.texto, MAX_TEXTO_CHAT) || d.texto,
    }))
  }
  const p = c.prioridade
  if (p && typeof p === 'object') {
    if (typeof p.ativo === 'boolean') v.prioridade.ativo = p.ativo
    v.prioridade.bans = listaIds(p.bans, 3)
    // Picks aceitam a Bravura da Arena: -3, 'bravura' ou {tipo:'bravura'} (sempre salva como -3).
    const ehBravura = (x) => x === -3 || x === 'bravura' || (x && typeof x === 'object' && x.tipo === 'bravura')
    const picks = Array.isArray(p.picks) ? p.picks.map((x) => (ehBravura(x) ? -3 : x)) : []
    v.prioridade.picks = [...new Set(picks.filter((x) => x === -3 || (Number.isInteger(x) && x > 0 && x < 10000)))].slice(0, 10)
    v.prioridade.rotas = { picks: rotasDosCampeoes(p.rotas?.picks, v.prioridade.picks), bans: rotasDosCampeoes(p.rotas?.bans, v.prioridade.bans) }
    const seg = Number.isInteger(p.segundos) ? p.segundos : p.segundosParaTravar // nome antigo: segundosParaTravar
    if (Number.isInteger(seg)) v.prioridade.segundos = Math.min(15, Math.max(2, seg))
  }
  if (typeof c.buildAutomatica === 'boolean') v.buildAutomatica = c.buildAutomatica
  if (['nao', 'partida', 'destaques'].includes(c.gravar)) v.gravar = c.gravar
  for (const k of ['buildRunas', 'buildItens', 'buildFeiticos', 'buildAbrirSelecao', 'buildAbrirCarregamento', 'tierNasCartas', 'cartasTelaCheia', 'buildFecharNaPartida', 'hudObjetivos', 'hudFarm', 'hudOuro', 'hudHabilidade', 'hudVisao', 'hudItem', 'melhorPickAuto', 'melhorBanAuto', 'semMoldura', 'fecharUxNaPartida', 'descansarNaPartida']) if (typeof c[k] === 'boolean') v[k] = c[k]
  if (c.fecharLiteNaPartida === true && !('descansarNaPartida' in c)) v.descansarNaPartida = true // nome usado num ZIP de 24/12
  if (['manter', 'd', 'f'].includes(c.flashTecla)) v.flashTecla = c.flashTecla
  if (typeof c.voiceEntrarMudo === 'boolean') v.voiceEntrarMudo = c.voiceEntrarMudo
  if (typeof c.aceiteAutomatico === 'boolean') v.aceiteAutomatico = c.aceiteAutomatico
  if (['manual', 'amigos', 'aliados', 'todos', 'ignorar'].includes(c.modoHonra)) v.modoHonra = c.modoHonra
  if (Number.isInteger(c.voltarSalaSegundos)) v.voltarSalaSegundos = c.voltarSalaSegundos <= 0 ? 0 : Math.min(600, Math.max(5, c.voltarSalaSegundos))
  if (Array.isArray(c.amigosHonra)) {
    v.amigosHonra = [...new Set(c.amigosHonra.filter(id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id)))].slice(0, 20)
  }
  if (typeof c.fecharUxAoConectar === 'boolean') v.fecharUxAoConectar = c.fecharUxAoConectar
  if (typeof c.fecharRiotAoConectar === 'boolean') v.fecharRiotAoConectar = c.fecharRiotAoConectar
  if (typeof c.manterUxFechada === 'boolean') v.manterUxFechada = c.manterUxFechada
  if (typeof c.abrirLolAoIniciar === 'boolean') v.abrirLolAoIniciar = c.abrirLolAoIniciar
  return v
}

let atual = carregar()

function carregar() {
  try { return validar(JSON.parse(fs.readFileSync(ARQ, 'utf8'))) } catch { return { ...PADRAO } }
}

export function obterConfig() { return { ...atual, amigosHonra: [...atual.amigosHonra], prioridade: { ...atual.prioridade }, avisos: { ...atual.avisos } } }

// Aplica só os campos enviados (mesclando com o atual, inclusive dentro de "prioridade") e salva.
export function salvarConfig(parcial) {
  const p = parcial && typeof parcial === 'object' ? parcial : {}
  const mescla = { ...atual, ...p }
  if (p.prioridade && typeof p.prioridade === 'object') {
    const novo = { ...p.prioridade }
    // Nome antigo: vale só se o novo não veio (senão o "segundos" já salvo ganharia na mescla).
    if (novo.segundos === undefined && novo.segundosParaTravar !== undefined) novo.segundos = novo.segundosParaTravar
    delete novo.segundosParaTravar
    mescla.prioridade = { ...atual.prioridade, ...novo }
  }
  // Avisos: mudar uma fase só não apaga as outras.
  if (p.avisos && typeof p.avisos === 'object') mescla.avisos = { ...atual.avisos, ...p.avisos }
  const nova = validar(mescla)
  fs.mkdirSync(PASTA, { recursive: true })
  const tmp = ARQ + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(nova, null, 2))
  if (fs.existsSync(ARQ)) { try { fs.copyFileSync(ARQ, ARQ + '.bak') } catch {} }
  fs.renameSync(tmp, ARQ)
  atual = nova
  return obterConfig()
}
