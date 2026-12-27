// Ações que a janela pode pedir. Toda entrada é validada aqui (nunca confiar na UI).
// Cada ação devolve dados simples ou lança ErroUsuario com uma frase em português.
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { obterConfig, salvarConfig } from './config.js'
import { fecharJanelaRiot, abrirJanelaRiot } from '../lcu/riotclient.js'
import { BRAVURA, TIPOS_TROCA, idMembro } from './estado.js'
import { filasDisponiveis } from './filas.js'
import { ehAram } from './aram.js'
import { criarBuilds, ROTAS_OPGG } from './builds.js'
import { buildDaArena } from './cartasOpgg.js'
import { motivoNaoTrocarLado, motivoNaoTrocarVaga } from './equipes.js'

async function chamarRiot(fn) {
  let status
  try { status = await fn() } catch { throw new ErroUsuario('Não achei o Riot Client aberto.', 503) }
  if (status >= 300) throw new ErroUsuario(`O Riot Client recusou (erro ${status}).`, 409)
  return { ok: true }
}

export class ErroUsuario extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status }
}

// Caminhos das trocas, do mais novo para o mais antigo (lcu.kebs.dev, client 26.20: champion-swaps,
// pick-order-swaps, position-swaps; clients antigos: trades e swaps).
const CAMINHOS_TROCA = { campeao: ['champion-swaps', 'trades'], ordem: ['pick-order-swaps', 'swaps'], rota: ['position-swaps'] }

const idValido = (v, max = 1e7) => Number.isInteger(v) && v > 0 && v <= max
function exigirId(v, nome) {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v
  if (!idValido(n, 1e13)) throw new ErroUsuario(`${nome} inválido`)
  return n
}

// ---------- sala personalizada ----------
// queueId de cada combinação (LoL 16.22, gravado por outros projetos no LoL real). Com o queueId,
// é a fila que decide o tipo de escolha; mutators.id só acompanha (mandamos o valor antigo que já funcionava).
const SALA_MAPAS = {
  rift: { nome: "Summoner's Rift", mapId: 11, jogo: 'CLASSIC', escolhas: {
    cegas: { fila: 3100, mutator: 1 }, alternada: { fila: 3110, mutator: 2 },
    aleatorio: { fila: 3120, mutator: 4 }, torneio: { fila: 3130, mutator: 6 } } },
  aram: { nome: 'Abismo Uivante (ARAM)', mapId: 12, jogo: 'ARAM', escolhas: {
    aleatorio: { fila: 3220, mutator: 4 }, cegas: { fila: 3200, mutator: 1 }, alternada: { fila: 3210, mutator: 2 },
    torneio: { fila: 3230, mutator: 6 }, desordem: { fila: 3270, mutator: 4, jogo: 'KIWI' } } },
  classico: { nome: 'Rift Clássico', mapId: 453, jogo: 'JADE', escolhas: { cegas: { fila: 3260, mutator: 1 }, alternada: { fila: 3262, mutator: 2 } } },
  treino: { nome: 'Ferramenta de treino', mapId: 11, jogo: 'PRACTICETOOL', escolhas: { cegas: { fila: 3140, mutator: 1 } } },
}
const SALA_ESCOLHAS = { cegas: 'Escolha às cegas', alternada: 'Escolha alternada (com bans)', aleatorio: 'Todos aleatórios',
  torneio: 'Alternada de torneio', desordem: 'ARAM: Desordem' }
const SALA_ESPECTADORES = { sala: 'LobbyAllowed', amigos: 'FriendsAllowed', todos: 'AllAllowed', ninguem: 'NotAllowed' }
// mapa da personalizada de ARAM (conferido em /lol-maps/v2/maps); sem escolha, o LoL sorteia
const SALA_MAPAS_ARAM = { koeshin: 'MapSkin_Map12_Bloom', carnificina: 'MapSkin_HA_Bilgewater' }
const SALA_NOME_MAX = 30
const SALA_SENHA_MAX = 20
// Botões rápidos antigos (continuam iguais).
const SALA_MODOS_ANTIGOS = { treino: { mapa: 'treino' }, classico: { mapa: 'rift', escolha: 'cegas' },
  alternada: { mapa: 'rift', escolha: 'alternada' }, torneio: { mapa: 'rift', escolha: 'torneio' } }

// Lista para a tela montar a janelinha (sem queueId: isso fica só no servidor).
export const OPCOES_SALA = {
  mapas: Object.entries(SALA_MAPAS).map(([id, m]) => ({ id, nome: m.nome,
    escolhas: Object.keys(m.escolhas).map((e) => ({ id: e, nome: SALA_ESCOLHAS[e] })) })),
  espectadores: [{ id: 'sala', nome: 'Só quem está na sala' }, { id: 'amigos', nome: 'Amigos' },
    { id: 'todos', nome: 'Todos' }, { id: 'ninguem', nome: 'Ninguém' }],
  mapasAram: [{ id: '', nome: 'Mapa aleatório' }, { id: 'koeshin', nome: 'Travessia de Koeshin' }, { id: 'carnificina', nome: 'Ponte da Carnificina' }],
  tamanhoMin: 1, tamanhoMax: 5, nomeMax: SALA_NOME_MAX, senhaMax: SALA_SENHA_MAX,
  padrao: { mapa: 'rift', escolha: 'cegas', tamanho: 5, espectadores: 'sala', nome: 'Nexo' },
}

// Texto livre curto: tira caracteres de controle e espaços das pontas; recusa se passar do limite.
// As mensagens nunca repetem o que foi digitado (nome/senha não vão para log).
function textoCurto(v, max, nome) {
  if (v == null) return ''
  if (typeof v !== 'string') throw new ErroUsuario(`${nome} inválido.`)
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim()
  if ([...t].length > max) throw new ErroUsuario(`${nome} muito longo (máximo ${max} letras).`)
  return t
}

// Monta o corpo do POST /lol-lobby/v2/lobby. Só aceita valores da lista acima.
export function montarSalaPersonalizada(opcoes = {}) {
  const o = opcoes && typeof opcoes === 'object' ? opcoes : {}
  // Sem "mapa": é um botão rápido antigo (modo desconhecido ou ausente cai no treino, como antes).
  const base = o.mapa === undefined ? (Object.hasOwn(SALA_MODOS_ANTIGOS, String(o.modo)) ? SALA_MODOS_ANTIGOS[o.modo] : SALA_MODOS_ANTIGOS.treino) : o
  if (typeof base.mapa !== 'string' || !Object.hasOwn(SALA_MAPAS, base.mapa)) throw new ErroUsuario('Mapa inválido.')
  const mapa = SALA_MAPAS[base.mapa]
  const idEscolha = base.mapa === 'treino' ? 'cegas' : (base.escolha ?? OPCOES_SALA.padrao.escolha)
  const escolha = Object.hasOwn(mapa.escolhas, idEscolha) ? mapa.escolhas[idEscolha] : null
  if (!escolha) throw new ErroUsuario('Esse tipo de escolha não existe nesse mapa.')
  const mapaAram = base.mapa === 'aram' && o.mapaAram ? o.mapaAram : ''
  if (mapaAram && !Object.hasOwn(SALA_MAPAS_ARAM, mapaAram)) throw new ErroUsuario('Esse mapa do ARAM não existe.')
  const tamanho = o.tamanho === undefined ? 5 : Number(o.tamanho)
  if (!Number.isInteger(tamanho) || tamanho < 1 || tamanho > 5) throw new ErroUsuario('Tamanho do time deve ser de 1 a 5.')
  const idEsp = o.espectadores === undefined ? OPCOES_SALA.padrao.espectadores : o.espectadores
  if (!Object.hasOwn(SALA_ESPECTADORES, idEsp)) throw new ErroUsuario('Opção de espectadores inválida.')
  const nome = textoCurto(o.nome, SALA_NOME_MAX, 'Nome da sala') || OPCOES_SALA.padrao.nome
  const senha = textoCurto(o.senha, SALA_SENHA_MAX, 'Senha')
  return {
    isCustom: true, queueId: escolha.fila,
    customGameLobby: {
      lobbyName: nome, lobbyPassword: senha || null,
      configuration: {
        gameMode: escolha.jogo || mapa.jogo, gameMutator: '', gameServerRegion: '',
        mapId: mapa.mapId, mutators: { id: escolha.mutator },
        spectatorPolicy: SALA_ESPECTADORES[idEsp], teamSize: base.mapa === 'treino' ? 5 : tamanho, // treino: sempre 5, como antes
        ...(typeof o.intervalo === 'boolean' ? { spectatorDelayEnabled: o.intervalo } : {}),
        ...(o.esconder === true ? { hidePublicly: true } : {}),
        ...(mapaAram ? { aramMapMutator: SALA_MAPAS_ARAM[mapaAram] } : {}),
      },
    },
  }
}

// Arsenal da loja com as mesmas seções do Blitz (pedido 24/12): iniciais, ordem de compra (com os componentes),
// build final (6 itens) e situacionais. `itens` = catálogo do LoL: id -> {de: componentes}.
const NOSSO_ARSENAL = /^(LoL Lite|blite|nexo|nexora): /i
export function secoesDoArsenal(b, itens = new Map()) {
  const secao = (titulo, lista) => (lista.length ? [{ type: titulo, hideIfSummonerSpell: '', showIfSummonerSpell: '', items: lista }] : [])
  const um = (id) => ({ id: String(id), count: 1 })
  const juntos = (lista) => { const n = new Map(); for (const id of lista) n.set(id, (n.get(id) || 0) + 1); return [...n].map(([id, count]) => ({ id: String(id), count })) }
  const existe = (id) => Number.isInteger(id) && (!itens.size || itens.has(id))
  // bota é uma só: se os principais já têm uma, a outra não entra; e nenhuma vira opção de fim de jogo
  const ehBota = (id) => !!itens.get(id)?.bota
  const principais = b.principais.ids, botas = principais.some(ehBota) ? [] : b.botas.ids.filter((id) => !principais.includes(id)).slice(0, 1)
  // bota depois do primeiro item, como as pessoas costumam comprar
  const compra = [...principais.slice(0, 1), ...botas, ...principais.slice(1)]
  const ordem = compra.flatMap((id) => [...(itens.get(id)?.de || []).filter(existe), id])
  const opcoes = [...new Set([...b.quarto, ...(b.quinto || []), ...b.finais])].filter((id) => !compra.includes(id) && !ehBota(id))
  const faltam = Math.max(0, 6 - compra.length)
  // um de cada etapa (4º, 5º, final), na ordem; o que sobrar é situacional
  const fim = []
  for (const etapa of [b.quarto, b.quinto || [], b.finais, opcoes, opcoes]) { const id = etapa.find((x) => opcoes.includes(x) && !fim.includes(x)); if (id && fim.length < faltam) fim.push(id) }
  return [...secao('Itens iniciais', juntos(b.inicio.ids)), ...secao('Ordem de compra', ordem.map(um)), ...secao('Build final', [...compra, ...fim].map(um)),
    ...secao('Itens prismáticos', (b.prismaticos || []).map(um)), ...secao('Itens situacionais que também são bons', opcoes.filter((id) => !fim.includes(id)).map(um))]
}

export function criarAcoes(lcu, estado) {
  // Faz o pedido ao client e transforma recusa em erro legível.
  async function client(metodo, caminho, corpo) {
    if (!lcu.conectado) throw new ErroUsuario('O client do LoL não está aberto.', 503)
    let r
    try { r = await lcu.pedir(metodo, caminho, corpo) } catch {
      throw new ErroUsuario(lcu.conectado ? 'O LoL não respondeu. Tente de novo.' : 'O client do LoL não está aberto.', 503)
    }
    if (r.status >= 200 && r.status < 300) return r.dados
    // O motivo do LoL vem em inglês: vai só para o log (numa linha só); o jogador vê uma frase em português.
    const motivo = (r.dados && typeof r.dados === 'object' && r.dados.message) || ''
    console.log(`[client] ${metodo} ${caminho.split('?')[0]} recusado: ${r.status} ${String(motivo).slice(0, 200).replace(/[\r\n]+/g, ' ')}`)
    throw new ErroUsuario(`O LoL recusou o pedido (erro ${r.status}). Tente de novo.`, 409)
  }

  // Fase perguntada direto ao LoL (a dos eventos pode estar atrasada). Sem resposta: usa a dos eventos.
  async function faseReal() {
    if (!lcu.conectado) return 'None'
    const f = await lcu.obter('/lol-gameflow/v1/gameflow-phase')
    return typeof f === 'string' ? f : estado.faseAtual()
  }

  // Entrar em sala (convite ou sala aberta) tira o jogador da fila/seleção: só fora de partida.
  const FASES_OCUPADO = { Matchmaking: 'na fila', ReadyCheck: 'com partida encontrada', ChampSelect: 'na seleção de campeões',
    GameStart: 'entrando na partida', InProgress: 'em partida', Reconnect: 'com partida para reconectar' }
  function exigirForaDePartida(oque) {
    const f = FASES_OCUPADO[estado.faseAtual()]
    if (f) throw new ErroUsuario(`Não dá para ${oque} agora: você está ${f}.`)
  }
  async function responderConvite(id, resposta) {
    if (typeof id !== 'string' || !/^[\w-]{8,80}$/.test(id)) throw new ErroUsuario('Convite inválido.')
    if (resposta === 'accept') exigirForaDePartida('aceitar o convite')
    const lista = await client('GET', '/lol-lobby/v2/received-invitations')
    const c = (lista || []).find((x) => String(x.invitationId) === id)
    if (!c || c.state !== 'Pending') throw new ErroUsuario('Esse convite não vale mais (foi cancelado ou já respondido).')
    if (resposta === 'accept' && c.canAcceptInvitation === false) throw new ErroUsuario('O LoL não deixa aceitar esse convite agora.')
    try {
      await client('POST', `/lol-lobby/v2/received-invitations/${encodeURIComponent(id)}/${resposta}`)
    } catch (e) {
      if (e instanceof ErroUsuario && e.status === 409) throw new ErroUsuario(resposta === 'accept' ? 'O LoL não deixou aceitar o convite. A sala pode ter fechado ou enchido.' : 'O LoL não deixou recusar o convite. Tente de novo.', 409)
      throw e
    }
    return { ok: true }
  }

  // Caches que só mudam com atualização do jogo.
  let cache = {}
  let ultimaTrocaEquipe = 0 // trocas de equipe/time na sala: uma a cada 1,5 s
  lcu.on('conectado', () => { cache = {} })
  async function emCache(chave, fn) {
    if (!cache[chave]) cache[chave] = await fn()
    return cache[chave]
  }

  async function sessaoSelecao() {
    const s = await lcu.obter('/lol-champ-select/v1/session')
    if (!s) throw new ErroUsuario('Você não está na seleção de campeões.')
    return s
  }
  // Confirma uma ação e confere se o client aceitou. No client de 16/12/2026,
  // "POST .../complete" responde 204 e é ignorado; o que funciona é
  // PATCH {championId, completed: true}. O POST fica como reserva para versões antigas.
  async function completarAcao(acaoId, championId) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      await new Promise((ok) => setTimeout(ok, tentativa === 0 ? 150 : 600))
      if (tentativa < 2) await client('PATCH', `/lol-champ-select/v1/session/actions/${acaoId}`, { championId, completed: true })
      else await client('POST', `/lol-champ-select/v1/session/actions/${acaoId}/complete`)
      await new Promise((ok) => setTimeout(ok, 400))
      const s = await lcu.obter('/lol-champ-select/v1/session')
      const a = (s?.actions || []).flat().find((x) => x.id === acaoId)
      if (!a || a.completed) return
    }
    throw new ErroUsuario('O client não confirmou. Tente de novo.', 409)
  }

  // Recusa do client na seleção (vem em inglês) vira uma frase clara (bug 17). Confere o
  // estado da ação para dizer o porquê: já confirmada, fora da vez ou campeão indisponível.
  async function emPortugues(acaoId, tipo, fn) {
    try { return await fn() } catch (e) {
      if (!(e instanceof ErroUsuario) || !/^O LoL recusou|^O client não confirmou/.test(e.message)) throw e
      const s = await lcu.obter('/lol-champ-select/v1/session').catch(() => null)
      const a = (s?.actions || []).flat().find((x) => x.id === acaoId)
      const nome = tipo === 'ban' ? 'banimento' : 'campeão'
      if (!s) throw new ErroUsuario('A seleção de campeões já acabou.', 409)
      if (!a || a.completed) throw new ErroUsuario(`Seu ${nome} já foi confirmado; não dá mais para trocar.`, 409)
      if (!a.isInProgress) throw new ErroUsuario(tipo === 'ban' ? 'Ainda não é sua vez de banir.' : 'Ainda não é sua vez de escolher.', 409)
      throw new ErroUsuario(tipo === 'ban' ? 'O LoL não aceitou banir esse campeão agora. Tente outro.' : 'O LoL não aceitou esse campeão agora (pode estar banido ou escolhido). Tente outro.', 409)
    }
  }

  // Coleção de skins de um campeão (com posse). Só leitura; vazio se o client não responder.
  async function colecaoSkins(campeaoId) {
    const eu = await lcu.obter('/lol-summoner/v1/current-summoner')
    if (!eu?.summonerId) return []
    const r = await lcu.obter(`/lol-champions/v1/inventories/${eu.summonerId}/champions/${campeaoId}/skins`)
    return Array.isArray(r) ? r : []
  }

  // Meu campeão (marcado ou travado), rota, mapa e modo de agora.
  async function momentoSelecao() {
    const s = await sessaoSelecao()
    const eu = (s.myTeam || []).find((m) => m.cellId === s.localPlayerCellId) || {}
    const acao = (s.actions || []).flat().find((a) => a.actorCellId === s.localPlayerCellId && a.type === 'pick')
    const campeaoId = eu.championId > 0 ? eu.championId : eu.championPickIntent > 0 ? eu.championPickIntent : acao?.championId > 0 ? acao.championId : 0
    if (!campeaoId) throw new ErroUsuario('Escolha um campeão primeiro.')
    const sessao = await lcu.obter('/lol-gameflow/v1/session')
    const mapa = sessao?.map?.id || sessao?.gameData?.queue?.mapId || 11
    const ROTAS = { top: 'TOP', jungle: 'JUNGLE', middle: 'MIDDLE', bottom: 'BOTTOM', utility: 'UTILITY' }
    const rota = ROTAS[String(eu.assignedPosition || '').toLowerCase()] || 'NONE'
    return { campeaoId, rota, mapa, modo: String(sessao?.gameData?.queue?.gameMode || sessao?.map?.gameMode || 'CLASSIC') }
  }
  async function listaRecomendadas({ campeaoId, rota, mapa }) {
    let lista = await lcu.obter(`/lol-perks/v1/recommended-pages/champion/${campeaoId}/position/${rota}/map/${mapa}`)
    if ((!Array.isArray(lista) || !lista.length) && rota !== 'NONE') lista = await lcu.obter(`/lol-perks/v1/recommended-pages/champion/${campeaoId}/position/NONE/map/${mapa}`)
    return Array.isArray(lista) ? lista.slice(0, 6) : []
  }
  // Recomendações do LoL para o meu campeão, na rota e no mapa atuais.
  async function recomendadasDoMomento() {
    const m = await momentoSelecao()
    const lista = await listaRecomendadas(m)
    if (!lista.length) throw new ErroUsuario('O LoL não tem runas recomendadas para este campeão aqui.', 404)
    return { ...m, lista }
  }

  const nomesEstilos = () => emCache('estilosRunas', async () => new Map(((await lcu.obter('/lol-perks/v1/styles')) || []).map((s) => [s.id, s.name])))
  const nomesPerks = () => emCache('perks', async () => new Map(((await lcu.obter('/lol-perks/v1/perks')) || []).map((p) => [p.id, { nome: p.name, icone: p.iconPath }])))
  const nomesItens = () => emCache('itens', async () => new Map(((await lcu.obter('/lol-game-data/assets/v1/items.json')) || []).map((x) => [x.id, { nome: x.name || '', icone: x.iconPath || '', de: Array.isArray(x.from) ? x.from : [], ...(x.categories?.includes('Boots') && { bota: true }) }])))
  async function descreverRecomendadas(lista) {
    const estilos = await nomesEstilos(), perks = await nomesPerks()
    return lista.map((x, i) => ({
      indice: i, estiloPrincipal: estilos.get(x.primaryPerkStyleId) || '', estiloSecundario: estilos.get(x.secondaryPerkStyleId) || '',
      principalId: x.primaryPerkStyleId, secundarioId: x.secondaryPerkStyleId,
      chave: { id: x.keystone?.id || x.perks?.[0]?.id || 0, nome: x.keystone?.name || perks.get(x.perks?.[0]?.id)?.nome || '', icone: x.keystone?.iconPath || perks.get(x.perks?.[0]?.id)?.icone || '' },
      runas: (x.perks || []).map((p) => ({ id: p.id, nome: p.name || perks.get(p.id)?.nome || '', icone: p.iconPath || perks.get(p.id)?.icone || '' })),
      feiticos: x.summonerSpellIds || [],
    }))
  }

  // Grava as runas numa página e a deixa ativa. NUNCA sobrescreve uma página do jogador sem
  // pedir: usa (1) uma página chamada "Nexo", (2) uma página vazia/inválida, (3) uma página nova
  // se o LoL deixar; senão só com {substituirPaginaId, confirmar:true}.
  async function gravarRunas(campeaoId, { principalId, secundarioId, perks }, { substituirPaginaId, confirmar } = {}) {
    const nomeCamp = (await acoes.campeoes()).find((c) => c.id === campeaoId)?.nome || 'campeão'
    const corpo = {
      name: `Nexo: ${nomeCamp}`.slice(0, 25), primaryStyleId: principalId, subStyleId: secundarioId,
      selectedPerkIds: perks, current: true,
    }
    const paginas = (await lcu.obter('/lol-perks/v1/pages')) || []
    const inv = (await lcu.obter('/lol-perks/v1/inventory')) || {}
    let alvo = paginas.find((p) => p.isEditable && /^(LoL Lite|Nexo)/i.test(p.name || ''))
      || paginas.find((p) => p.isEditable && p.isDeletable && (p.selectedPerkIds || []).every((x) => x <= 0))
    // (inválida COM runas = página real que uma atualização estragou: só com confirmação)
    if (!alvo && substituirPaginaId !== undefined) {
      const id = exigirId(substituirPaginaId, 'Página de runas')
      if (confirmar !== true) throw new ErroUsuario('Confirme: a página escolhida vai ser substituída.', 400)
      alvo = paginas.find((p) => p.id === id && p.isEditable)
      if (!alvo) throw new ErroUsuario('Essa página não pode ser trocada.')
    }
    if (alvo) {
      await client('PUT', `/lol-perks/v1/pages/${alvo.id}`, { ...corpo, id: alvo.id })
      await client('PUT', '/lol-perks/v1/currentpage', alvo.id)
    } else if (inv.canAddCustomPage) {
      await client('POST', '/lol-perks/v1/pages', corpo)
    } else {
      throw new ErroUsuario('Sem página livre para as runas recomendadas. Escolha uma página para substituir.', 409)
    }
    let atual, ok = false
    for (let n = 0; n < 4 && !ok; n++) { // o LoL às vezes demora um instante para mostrar a página nova
      if (n) await new Promise((r) => setTimeout(r, 250))
      atual = await lcu.obter('/lol-perks/v1/currentpage')
      ok = !!atual && (atual.selectedPerkIds || []).join() === corpo.selectedPerkIds.join()
    }
    if (!ok) throw new ErroUsuario('O LoL não aplicou as runas. Tente de novo.', 409)
    return { ok: true, paginaId: atual.id, nome: atual.name }
  }

  // ---------- builds do OP.GG ----------
  const buscarBuild = criarBuilds()
  const SEM_RUNAS = ['KIWI', 'CHERRY'] // ARAM: Desordem e Arena
  const MODO_OPGG = { ARAM: 'aram', KIWI: 'aram', URF: 'urf', ARURF: 'urf', NEXUSBLITZ: 'nexus_blitz' }
  function exigirRota(rota) {
    if (rota === undefined || rota === null || rota === '') return null
    if (typeof rota !== 'string' || !Object.hasOwn(ROTAS_OPGG, rota)) throw new ErroUsuario('Rota inválida.')
    return rota
  }
  // Runa ou item que este LoL não conhece (dado velho ou estranho) nunca é mostrado nem gravado.
  async function buildDoMomento({ campeaoId, rota } = {}, momento) {
    const pedida = exigirRota(rota)
    const m = momento || await momentoSelecao()
    if (campeaoId !== undefined && exigirId(campeaoId, 'Campeão') !== m.campeaoId) throw new ErroUsuario('Seu campeão mudou. Confira a build nova e importe de novo.', 409)
    m.modoOpgg = MODO_OPGG[m.modo] || 'ranked'
    if (m.modoOpgg !== 'ranked') m.rota = 'NONE'
    else if (pedida) m.rota = pedida
    if (m.modo === 'CHERRY') m.modoOpgg = 'arena'
    let build = null
    if (m.modo === 'CHERRY') {
      m.rota = 'NONE'
      try {
        const a = await buildDaArena({ id: m.campeaoId }), um = (l) => l.map((g) => g.ids[0])
        build = { ...a, runas: null, feiticos: [], quarto: [], finais: um(a.finais), prismaticos: um(a.prismaticos), rota: 'NONE' }
      } catch (e) { console.warn(`[build] OP.GG falhou: ${String(e?.message).slice(0, 120)}`) }
    } else try {
      const apelido = (await acoes.campeoes()).find((c) => c.id === m.campeaoId)?.apelido
      build = await buscarBuild(apelido, m.rota, m.modoOpgg)
    } catch (e) { console.warn(`[build] OP.GG falhou: ${String(e?.message).slice(0, 120)}`) }
    if (!build) return { ...m, build: null }
    const perks = await nomesPerks(), itens = await nomesItens()
    const conhecidos = (l) => l.filter((id) => itens.has(id))
    const grupo = (g) => ({ ...g, ids: conhecidos(g.ids) })
    const principais = grupo(build.principais)
    const extras = (l) => conhecidos(l).filter((id) => !principais.ids.includes(id))
    return { ...m, rota: build.rota, build: { ...build, runas: build.runas?.perks.every((p) => perks.has(p)) ? build.runas : null,
      inicio: grupo(build.inicio), botas: grupo(build.botas), principais, quarto: extras(build.quarto), finais: extras(build.finais), prismaticos: extras(build.prismaticos || []) } }
  }

  // Grava o nosso arsenal da build já buscada, sem tocar nos conjuntos do jogador.
  async function gravarArsenal(m) {
    const b = m.build
    if (!b?.principais.ids.length) throw new ErroUsuario('Não achei a build deste campeão agora. Tente de novo.', 404)
    const eu = await client('GET', '/lol-summoner/v1/current-summoner')
    // O número do jogador vem do próprio LoL e pode passar do limite dos outros ids (no LoL real dava "Jogador inválido").
    if (!Number.isSafeInteger(eu?.summonerId) || eu.summonerId <= 0) throw new ErroUsuario('Não consegui identificar sua conta. Nada foi mudado.', 409)
    const caminho = `/lol-item-sets/v1/item-sets/${eu.summonerId}/sets`
    const atual = await client('GET', caminho)
    if (!atual || !Array.isArray(atual.itemSets)) throw new ErroUsuario('Não consegui ler seus conjuntos de itens. Nada foi mudado.', 409)
    const meu = (x) => NOSSO_ARSENAL.test(x?.title || '')
    const nomeCamp = (await acoes.campeoes()).find((c) => c.id === m.campeaoId)?.nome || 'campeão'
    const novo = {
      uid: atual.itemSets.find(meu)?.uid || randomUUID(), title: `Nexora: ${nomeCamp}`, type: 'custom', map: 'any', mode: 'any', startedFrom: 'blank',
      sortrank: 0, associatedChampions: [m.campeaoId], associatedMaps: [m.mapa], preferredItemSlots: [],
      blocks: secoesDoArsenal(b, await nomesItens()),
    }
    const doJogador = atual.itemSets.filter((x) => !meu(x))
    await client('PUT', caminho, { ...atual, timestamp: Date.now(), itemSets: [novo, ...doJogador] })
    const depois = await lcu.obter(caminho)
    if (!(depois?.itemSets || []).some((x) => x.title === novo.title && x.associatedChampions?.includes(m.campeaoId))) throw new ErroUsuario('O LoL não guardou os itens. Tente de novo.', 409)
    return { ok: true, nome: novo.title }
  }

  function minhaAcao(s, tipo, { soNaVez = false } = {}) {
    const a = (s.actions || []).flat().find((x) => x.actorCellId === s.localPlayerCellId && x.type === tipo && !x.completed && (!soNaVez || x.isInProgress))
    if (!a) throw new ErroUsuario(tipo === 'ban' ? 'Não é sua vez de banir.' : 'Não há escolha de campeão pendente para você.')
    return a
  }

  // Campeão que um aliado escolheu ou está mostrando que quer jogar: não dá para banir (pedido 24/12). Confere na seleção de AGORA.
  function exigirQueNaoSejaDoAliado(s, id) {
    if ((s.myTeam || []).some((m) => m.cellId !== s.localPlayerCellId && (m.championPickIntent === id || m.championId === id))) {
      throw new ErroUsuario('Um aliado quer jogar com esse campeão. Escolha outro para banir.', 409)
    }
  }

  function exigirCartaOferecida(s, id) {
    const atual = estado.selecaoAtual()
    // Lista ainda vazia (não chegou do LoL): deixa o próprio LoL decidir, em vez de recusar tudo.
    if ((ehAram(s) || atual?.regras?.aram) && atual?.subconjunto?.length && !atual.subconjunto.includes(id)) {
      throw new ErroUsuario('Esse campeão não está entre as suas cartas. Escolha uma das cartas disponíveis.', 409)
    }
  }

  // Ações do líder: confere na sala de AGORA (perguntada ao LoL), não na última que a tela mostrou.
  async function salaComoLider(oque) {
    if (!estado.lobbyAtual()) throw new ErroUsuario('Você não está numa sala.')
    if (estado.faseAtual() !== 'Lobby') throw new ErroUsuario(`Só dá para ${oque} na sala, antes de procurar partida.`)
    const l = await client('GET', '/lol-lobby/v2/lobby')
    if (l?.localMember?.isLeader !== true) throw new ErroUsuario(`Só o líder da sala pode ${oque}.`, 403)
    return l
  }
  const elos = new Map() // puuid -> elo do Rift, só para a sala personalizada
  function acharNaSala(l, id) {
    if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id)) throw new ErroUsuario('Jogador inválido.')
    const g = l.gameConfig || {}
    const listas = [[l.members, 0], [g.customTeam100, 100], [g.customTeam200, 200], [g.customSpectators, 0]]
    // o bot é procurado primeiro nos times: é de lá que sai o número do time, preciso para tirá-lo
    for (const [lista, time] of [...listas.slice(1), listas[0]]) {
      const m = (Array.isArray(lista) ? lista : []).find((x) => idMembro(x) === id)
      if (!m) continue
      if (!m.isBot && l.localMember && idMembro(m) === idMembro(l.localMember)) throw new ErroUsuario('Essa opção não vale para você mesmo.')
      return { m, time }
    }
    throw new ErroUsuario('Essa pessoa não está mais na sala.', 404)
  }
  const invocador = (m) => {
    if (!idValido(m.summonerId, Number.MAX_SAFE_INTEGER)) throw new ErroUsuario('O LoL não informou os dados dessa pessoa. Tente de novo.', 409)
    return m.summonerId
  }

  // Fim dos pedidos de troca. No LoL quem faz isto é a janela grande (plugin rcp-fe-lol-champ-select 16.24):
  // cancela o pedido que EU mandei se ninguém responder em 15 s e limpa o que já acabou. Com ela fechada, faz o app.
  // Nunca responde ao pedido de um aliado.
  const fimTroca = new Map() // nome (champion...) -> { chave, timer }
  const TIPO_DO_AVISO = { champion: 'campeao', 'pick-order': 'ordem', position: 'rota' }
  function soltarTroca(nome) { clearTimeout(fimTroca.get(nome)?.timer); fimTroca.delete(nome) }
  function acompanharTroca(ev) {
    const nome = /^\/lol-champ-select\/v1\/ongoing-(champion|pick-order|position)-swap$/.exec(ev?.uri || '')?.[1]
    if (!nome) return
    const { id, state } = ev.data || {}
    if (ev.eventType === 'Delete' || !Number.isInteger(id)) return soltarTroca(nome)
    const st = String(state || '').toUpperCase(), chave = `${id}:${st}`
    if (fimTroca.get(nome)?.chave === chave) return // repetido: o relógio já está correndo
    soltarTroca(nome)
    let ms = 0, passo = null
    if (st === 'SENT') {
      const sel = estado.selecaoAtual(), resta = sel?.tempo?.ate ? sel.tempo.ate - Date.now() : Infinity
      // como no LoL: 15 s, ou 5 s antes do fim quando a etapa está acabando
      ms = sel?.etapaClient === 'PLANNING' || resta >= 15000 ? 15000 : Math.max(0, resta - 5000)
      passo = () => acoes.troca({ tipo: TIPO_DO_AVISO[nome], id, acao: 'cancelar' })
    } else if (['ACCEPTED', 'DECLINED', 'CANCELLED', 'BUSY'].includes(st)) {
      ms = st === 'ACCEPTED' ? 200 : 1700
      passo = () => lcu.pedir('POST', `/lol-champ-select/v1/ongoing-${nome}-swap/${id}/clear`)
    }
    // já respondido ou seleção encerrada: o erro não importa
    const timer = passo && setTimeout(() => { if (estado.faseAtual() === 'ChampSelect') passo().catch(() => {}) }, ms)
    timer?.unref?.()
    fimTroca.set(nome, { chave, timer })
  }
  for (const nome of Object.keys(TIPO_DO_AVISO)) lcu.assinar?.(`/lol-champ-select/v1/ongoing-${nome}-swap`)
  lcu.on('evento', acompanharTroca)
  lcu.on('desconectado', () => { for (const n of [...fimTroca.keys()]) soltarTroca(n) })

  const acoes = {
    // ---------- listas (GET) ----------
    // Lista real do client. Sem cache longo: o estado.js avisa (evento `filas`) quando ela muda.
    async filas() {
      return filasDisponiveis(await client('GET', '/lol-game-queues/v1/queues'))
    },
    async campeoes() {
      return emCache('campeoes', async () => {
        const c = await client('GET', '/lol-game-data/assets/v1/champion-summary.json')
        // Rotas que o próprio LoL recomenda para cada campeão (filtro da grade no Summoner's Rift).
        const pos = (await lcu.obter('/lol-perks/v1/recommended-champion-positions')) || {}
        const rotasDe = (id) => (pos[id]?.recommendedPositions || []).filter((r) => Object.hasOwn(ROTAS_OPGG, r))
        console.log(`[campeoes] rotas do LoL para ${Object.keys(pos).length} campeões`)
        // ids >= 10000 são variantes internas de modos especiais (ex.: 60001 "Jade_Annie").
        return (c || []).filter((x) => x.id > 0 && x.id < 10000).map((x) => ({ id: x.id, nome: x.name, icone: x.squarePortraitPath, funcoes: x.roles || [], rotas: rotasDe(x.id),
          apelido: /^[A-Za-z0-9]{1,40}$/.test(x.alias || '') ? x.alias : '' })) // nome interno (pasta das artes)
          .sort((a, b) => a.nome.localeCompare(b.nome))
      })
    },
    async feiticos() {
      return emCache('feiticos', async () => {
        const f = await client('GET', '/lol-game-data/assets/v1/summoner-spells.json')
        return (f || []).filter((x) => x.id > 0 && x.iconPath).map((x) => ({ id: x.id, nome: x.name, icone: x.iconPath, modos: x.gameModes || [] }))
      })
    },
    async runas() {
      const p = await client('GET', '/lol-perks/v1/pages')
      return (p || []).filter((x) => x.isValid !== false).map((x) => ({
        id: x.id, nome: x.name, atual: !!x.current, editavel: !!x.isEditable,
        estiloPrincipal: x.primaryStyleName || '', estiloSecundario: x.secondaryStyleName || '',
        iconePrincipal: x.primaryStyleIconPath || '', chaveId: x.selectedPerkIds?.[0] || 0, perks: x.selectedPerkIds || [],
      }))
    },
    config: async () => obterConfig(),

    // ---------- sala e fila ----------
    async criarLobby({ filaId } = {}) {
      const id = exigirId(filaId, 'Fila')
      const validas = await acoes.filas()
      // Personalizada e treino não entram por aqui (têm a ação criarPersonalizada).
      if (!validas.some((f) => f.id === id && f.tipo !== 'personalizada' && f.tipo !== 'treino')) throw new ErroUsuario('Essa fila não está disponível agora.')
      await client('POST', '/lol-lobby/v2/lobby', { queueId: id })
      return { ok: true }
    },
    // Troca o modo da sala sem desfazer o grupo (pedido 23/12). É o mesmo pedido da janela oficial
    // (rcp-fe-lol-parties, changePartyGameConfig): POST da sala com a nova fila, SEM sair antes.
    async trocarModo({ filaId } = {}) {
      const id = exigirId(filaId, 'Fila')
      const l = await salaComoLider('mudar o modo')
      if (!l.gameConfig?.isCustom && l.gameConfig?.queueId === id) return { ok: true, igual: true }
      const f = (await acoes.filas()).find((x) => x.id === id && x.tipo !== 'personalizada' && x.tipo !== 'treino')
      if (!f) throw new ErroUsuario('Essa fila não está disponível agora.')
      const pessoas = (l.members || []).filter((m) => !m.isBot).length
      if (f.tamanhoGrupo && pessoas > f.tamanhoGrupo) throw new ErroUsuario(`Esse modo aceita até ${f.tamanhoGrupo} na sala, e vocês são ${pessoas}.`, 409)
      await client('POST', '/lol-lobby/v2/lobby', { queueId: id })
      return { ok: true }
    },
    // Sala personalizada: janelinha "Criar sala personalizada" (mapa, tipo de escolha, tamanho, nome,
    // senha, espectadores) ou os botões rápidos antigos ({ modo: 'treino' | 'classico' | ... }).
    // Tudo validado em montarSalaPersonalizada (só valores da lista).
    async criarPersonalizada(opcoes = {}) {
      await client('POST', '/lol-lobby/v2/lobby', montarSalaPersonalizada(opcoes))
      return { ok: true }
    },
    opcoesSalaPersonalizada: () => OPCOES_SALA,
    async entrarFila() {
      const lobby = estado.lobbyAtual()
      if (!lobby) throw new ErroUsuario('Crie uma sala primeiro.')
      if (lobby.personalizada) await client('POST', '/lol-lobby/v1/lobby/custom/start-champ-select')
      else await client('POST', '/lol-lobby/v2/lobby/matchmaking/search')
      return { ok: true }
    },
    // Só em sala personalizada: volta da seleção de campeões para a sala (sem punição).
    async cancelarSelecaoPersonalizada() {
      await client('POST', '/lol-lobby/v1/lobby/custom/cancel-champ-select')
      return { ok: true }
    },
    // Dodge: sai da seleção do mesmo jeito que o LoL trata quando o jogador sai.
    // A punição normal do LoL vale (nada aqui evita ou encurta a punição). Só com {confirmar:true}.
    async dodge(c) {
      if (c?.confirmar !== true) throw new ErroUsuario('Confirme o dodge: ele dá punição de fila.', 400)
      if (estado.faseAtual() !== 'ChampSelect') throw new ErroUsuario('Você não está na seleção de campeões.', 409)
      const s = await lcu.obter('/lol-champ-select/v1/session')
      if (s?.isCustomGame) {
        // Partida personalizada não tem punição: volta para a sala.
        await client('POST', '/lol-lobby/v1/lobby/custom/cancel-champ-select')
        return { ok: true, personalizada: true }
      }
      // 1º: o "sair" oficial. Na Arena (e em outras filas) o LoL desliga esse botão
      // (showQuitButton:false) e responde "Current champ select does not allow quitting".
      // 2º: o mesmo pedido que o client faz por dentro ao sair (teambuilder-draft quitV2).
      // A punição normal do LoL vale nos dois casos.
      // Log de suporte: status e o começo da resposta (a resposta do LoL não tem senha nem chave).
      const resumo = (r) => `${r.status} ${JSON.stringify(r.dados ?? '').slice(0, 200).replace(/[\r\n]+/g, ' ')}`
      // Timeout ou queda não pode interromper o dodge no meio: vira {status 0} e segue para a conferência.
      const pedirSemLancar = (caminho) => lcu.pedir('POST', caminho).catch((e) => ({ status: 0, dados: e.message }))
      const sel = estado.selecaoAtual()
      const r1 = await pedirSemLancar('/lol-lobby-team-builder/champ-select/v1/session/quit')
      console.log(`[dodge] fila=${sel?.fila ?? '?'} modo=${sel?.modo ?? '?'} etapa=${s?.timer?.phase ?? '?'} quit=${resumo(r1)}`)
      let aceito = r1.status >= 200 && r1.status < 300
      if (!aceito) {
        const args = encodeURIComponent(JSON.stringify(['', 'teambuilder-draft', 'quitV2', '']))
        const r2 = await pedirSemLancar(`/lol-login/v1/session/invoke?destination=lcdsServiceProxy&method=call&args=${args}`)
        console.log(`[dodge] quitV2=${resumo(r2)}`)
        aceito = r2.status >= 200 && r2.status < 300
      }
      // Confere se saiu de verdade, MESMO quando o LoL respondeu erro (log de 18/12, ARAM Desordem: os dois pedidos
      // voltaram com erro e a seleção acabou 1 s depois). O aceite automático fica como o jogador deixou (pedido 19/12).
      // Olha a fase dos eventos a cada 0,5 s e pergunta a fase real ao LoL a cada 2 s (evento pode atrasar ou se perder).
      const saiu = async (ms) => {
        for (let t = 500; t <= ms; t += 500) {
          await new Promise((ok) => setTimeout(ok, 500))
          if (estado.faseAtual() !== 'ChampSelect') return estado.faseAtual()
          if (t % 2000 === 0 || t === ms) { const f = await faseReal(); if (f !== 'ChampSelect') return f }
        }
        return null
      }
      const saida = (fase) => {
        console.log(`[dodge] saiu da seleção (fase ${fase}, pedido ${aceito ? 'aceito' : 'com erro'})`)
        // De volta à fila = foi o LoL que devolveu todos para a fila (alguém saiu), não o dodge deste jogador.
        if (fase === 'Matchmaking' || fase === 'ReadyCheck') return { ok: true, voltouFila: true }
        return { ok: true }
      }
      let fase = await saiu(aceito ? 5000 : 2000)
      // O LoL aceitou o pedido de saída: dá mais um tempo antes de pensar em fechar o LoL.
      if (!fase && aceito) fase = await saiu(4000)
      if (fase) return saida(fase)
      // Último recurso (pedido 19/12): o LoL não deixou sair (ARAM, Arena...). Fecha o client do LoL, que é o mesmo
      // que o jogador faria à mão (sem precisar abrir a janela pesada). A punição normal do LoL vale.
      // Depois abre o LoL de novo pelo Riot Client.
      const r = await this.fecharLolParaDodge()
      if (r.fase) return saida(r.fase) // a seleção acabou enquanto o LoL fechava: não fechou nada
      if (!r.fechou) throw new ErroUsuario('O LoL não deixou sair e eu não consegui fechar o LoL. Feche o LoL pela janela dele.', 409)
      return { ok: true, fechouLol: true }
    },
    // Fecha o client do LoL (LeagueClient). 1º pelo pedido oficial do próprio client; se não fechar, encerra o processo
    // (com os processos filhos, como o LeagueClientUx). Só fecha se o LoL ainda está na seleção de campeões.
    // Devolve { fechou } ou { fase } (a seleção já tinha acabado: nada foi fechado).
    async fecharLolParaDodge() {
      const antes = await faseReal()
      if (antes !== 'ChampSelect') { console.log(`[dodge] fechar o LoL: cancelado, fase ${antes}`); return { fechou: false, fase: antes } }
      const r = await lcu.pedir('POST', '/process-control/v1/process/quit').catch((e) => ({ status: 0, dados: e.message }))
      console.log(`[dodge] fechar o LoL: process-control=${r.status}`)
      for (let i = 0; i < 16 && lcu.conectado; i++) await new Promise((ok) => setTimeout(ok, 500))
      let fechou = !lcu.conectado
      // Testes com client falso (LOL_DIR) nunca encerram o LoL de verdade do PC.
      if (!fechou && process.env.LOL_DIR) {
        console.log('[dodge] fechar o LoL: teste com client falso, não encerrei o processo')
        return { fechou: true, teste: true } // finge que fechou (e não reabre nada)
      }
      if (!fechou) {
        // Confere de novo logo antes de encerrar: a seleção pode ter acabado durante a espera.
        const agora = await faseReal()
        if (agora !== 'ChampSelect') { console.log(`[dodge] fechar o LoL: cancelado antes do taskkill, fase ${agora}`); return { fechou: false, fase: agora } }
        await new Promise((ok) => execFile('taskkill', ['/IM', 'LeagueClient.exe', '/T', '/F'], { windowsHide: true, timeout: 10000 }, (e) => {
          console.log(`[dodge] fechar o LoL: taskkill ${e ? 'falhou: ' + e.message : 'ok'}`); ok()
        }))
        for (let i = 0; i < 10 && lcu.conectado; i++) await new Promise((ok) => setTimeout(ok, 500))
        fechou = !lcu.conectado
      }
      if (!fechou) { console.log('[dodge] fechar o LoL: o LoL continua aberto, não vou reabrir'); return { fechou: false } }
      // Só depois de confirmar que fechou: reabre o LoL depois de uns segundos (o Riot Client continua aberto e logado).
      setTimeout(() => { Promise.resolve(this.abrirLol?.()).catch((e) => console.warn('[dodge] não consegui reabrir o LoL:', e.message)) }, 6000)
      return { fechou: true }
    },
    // Bravura da Arena: travar o campeão especial -3 ("campeão sorteado"). Visto na gravação da
    // Arena da Bravura (16/12): um jogador marcou -3 e confirmou. Trava na hora e não dá para
    // desfazer, por isso exige {confirmar:true}. Ainda não testado ao vivo pelo app.
    async bravura(c) {
      if (c?.confirmar !== true) throw new ErroUsuario('Confirme a Bravura: ela trava um campeão sorteado e não dá para desfazer.', 400)
      const s = await sessaoSelecao()
      if (estado.selecaoAtual()?.modo !== 'CHERRY') throw new ErroUsuario('A Bravura só existe na Arena.', 409)
      const a = minhaAcao(s, 'pick')
      await completarAcao(a.id, BRAVURA)
      return { ok: true }
    },
    async sairFila() { await client('DELETE', '/lol-lobby/v2/lobby/matchmaking/search'); return { ok: true } },
    async sairLobby() { await client('DELETE', '/lol-lobby/v2/lobby'); return { ok: true } },
    async aceitar() { await client('POST', '/lol-matchmaking/v1/ready-check/accept'); return { ok: true } },
    async recusar() { await client('POST', '/lol-matchmaking/v1/ready-check/decline'); return { ok: true } },
    async salvarConfig(c) { return salvarConfig(c) },

    // ---------- seleção de campeões ----------
    // "Escolher" só marca o campeão (como passar o mouse); "confirmar" trava a escolha.
    async escolher({ campeaoId } = {}) {
      const id = exigirId(campeaoId, 'Campeão')
      const s = await sessaoSelecao()
      const a = minhaAcao(s, 'pick')
      exigirCartaOferecida(s, id)
      await emPortugues(a.id, 'pick', () => client('PATCH', `/lol-champ-select/v1/session/actions/${a.id}`, { championId: id }))
      return { ok: true }
    },
    // campeaoId (opcional) = o que o usuário está vendo selecionado no Nexo. Assim
    // confirma o que ELE escolheu, mesmo que o client ainda mostre outro (bug 17).
    async confirmar({ campeaoId } = {}) {
      const s = await sessaoSelecao()
      const a = minhaAcao(s, 'pick', { soNaVez: true })
      const id = Number.isInteger(campeaoId) && campeaoId > 0 ? exigirId(campeaoId, 'Campeão') : a.championId
      if (!id) throw new ErroUsuario('Escolha um campeão antes de confirmar.')
      exigirCartaOferecida(s, id)
      await emPortugues(a.id, 'pick', () => completarAcao(a.id, id))
      return { ok: true }
    },
    // Banir já confirma o banimento (é o que o usuário espera de um botão "Banir").
    async banir({ campeaoId } = {}) {
      const id = exigirId(campeaoId, 'Campeão')
      const s = await sessaoSelecao()
      const a = minhaAcao(s, 'ban', { soNaVez: true })
      exigirQueNaoSejaDoAliado(s, id)
      await emPortugues(a.id, 'ban', () => client('PATCH', `/lol-champ-select/v1/session/actions/${a.id}`, { championId: id }))
      await emPortugues(a.id, 'ban', () => completarAcao(a.id, id))
      return { ok: true }
    },
    async feiticosSelecao({ f1, f2 } = {}) {
      const a = exigirId(f1, 'Feitiço'), b = exigirId(f2, 'Feitiço')
      if (a === b) throw new ErroUsuario('Escolha dois feitiços diferentes.')
      await sessaoSelecao()
      await client('PATCH', '/lol-champ-select/v1/session/my-selection', { spell1Id: a, spell2Id: b })
      return { ok: true }
    },
    async runasSelecao({ paginaId } = {}) {
      const id = exigirId(paginaId, 'Página de runas')
      const paginas = await acoes.runas()
      if (!paginas.some((p) => p.id === id)) throw new ErroUsuario('Página de runas não encontrada.')
      await client('PUT', '/lol-perks/v1/currentpage', id)
      // Confere se pegou (o client às vezes ignora em silêncio).
      const atual = await lcu.obter('/lol-perks/v1/currentpage')
      if (atual?.id !== id) throw new ErroUsuario('O LoL não trocou a página de runas. Tente de novo.', 409)
      return { ok: true }
    },

    // ---------- runas recomendadas (16/12) ----------
    // O LoL tem 3 páginas recomendadas por campeão/rota/mapa (as mesmas do client normal).
    async runasRecomendadas() {
      const r = await recomendadasDoMomento()
      return { campeaoId: r.campeaoId, rota: r.rota, mapa: r.mapa, opcoes: await descreverRecomendadas(r.lista) }
    },
    async aplicarRunasRecomendadas({ indice = 0, substituirPaginaId, confirmar } = {}) {
      if (!Number.isInteger(indice) || indice < 0 || indice > 5) throw new ErroUsuario('Opção de runas inválida.')
      const r = await recomendadasDoMomento()
      const rec = r.lista[indice]
      if (!rec) throw new ErroUsuario('Essa opção de runas não existe para este campeão.')
      return gravarRunas(r.campeaoId, { principalId: rec.primaryPerkStyleId, secundarioId: rec.secondaryPerkStyleId, perks: (rec.perks || []).map((p) => p.id) }, { substituirPaginaId, confirmar })
    },

    // ---------- runas e build (23/12) ----------
    // Junta a build do OP.GG com as runas recomendadas do LoL (que servem de reserva se o OP.GG cair).
    async verBuild({ rota } = {}) {
      const m = await buildDoMomento({ rota })
      const b = m.build
      const semRunas = SEM_RUNAS.includes(m.modo)
      const doLol = semRunas ? [] : await descreverRecomendadas(await listaRecomendadas(m))
      const estilos = await nomesEstilos(), perks = await nomesPerks(), itens = await nomesItens()
      const item = (id) => ({ id, ...itens.get(id) })
      const grupo = (g) => ({ itens: g.ids.map(item), jogos: g.jogos, vitoria: g.vitoria, uso: g.uso })
      return {
        campeaoId: m.campeaoId, rota: m.rota, mapa: m.mapa, temRotas: m.modoOpgg === 'ranked', temFeiticos: m.modo !== 'CHERRY', opgg: !!b,
        runas: [
          ...(b?.runas && !semRunas ? [{ origem: 'opgg', indice: 0, estiloPrincipal: estilos.get(b.runas.principalId) || '', estiloSecundario: estilos.get(b.runas.secundarioId) || '',
            runas: b.runas.perks.map((id) => ({ id, ...perks.get(id) })), jogos: b.runas.jogos, vitoria: b.runas.vitoria, uso: b.runas.uso }] : []),
          ...doLol.map((o) => ({ origem: 'lol', indice: o.indice, estiloPrincipal: o.estiloPrincipal, estiloSecundario: o.estiloSecundario, runas: o.runas })),
        ],
        itens: b && b.principais.ids.length ? { inicio: grupo(b.inicio), botas: grupo(b.botas), principais: grupo(b.principais), quarto: b.quarto.map(item), finais: b.finais.map(item), ...(b.prismaticos?.length && { prismaticos: b.prismaticos.map(item) }) } : null,
        habilidades: b?.habilidades || [],
      }
    },
    async importarRunas({ campeaoId, rota, origem, indice = 0, substituirPaginaId, confirmar } = {}) {
      if (origem !== 'opgg' && origem !== 'lol') throw new ErroUsuario('Opção de runas inválida.')
      if (!Number.isInteger(indice) || indice < 0 || indice > 5) throw new ErroUsuario('Opção de runas inválida.')
      const m = await buildDoMomento({ campeaoId: exigirId(campeaoId, 'Campeão'), rota })
      if (SEM_RUNAS.includes(m.modo)) throw new ErroUsuario('Este modo não usa runas.', 409)
      let runas = m.build?.runas
      if (origem === 'lol') {
        const rec = (await listaRecomendadas(m))[indice]
        runas = rec && { principalId: rec.primaryPerkStyleId, secundarioId: rec.secondaryPerkStyleId, perks: (rec.perks || []).map((p) => p.id) }
      }
      if (!runas) throw new ErroUsuario('Não achei essas runas agora. Tente outra opção.', 404)
      return gravarRunas(m.campeaoId, runas, { substituirPaginaId, confirmar })
    },
    // Feitiços mais usados (OP.GG; na falta, os da primeira sugestão do LoL). O Flash fica na tecla em que você já usa.
    async importarFeiticos({ campeaoId } = {}) {
      const m = await buildDoMomento({ campeaoId: exigirId(campeaoId, 'Campeão') })
      if (m.modo === 'CHERRY') throw new ErroUsuario('Na Arena não dá para escolher feitiços.', 409)
      const existentes = new Set((await acoes.feiticos()).map((f) => f.id))
      const validos = (l) => Array.isArray(l) && l.length === 2 && l[0] !== l[1] && l.every((id) => existentes.has(id))
      let par = m.build?.feiticos
      if (!validos(par)) par = (await listaRecomendadas(m))[0]?.summonerSpellIds
      if (!validos(par)) throw new ErroUsuario('Não achei os feitiços deste campeão agora.', 404)
      const s = await sessaoSelecao()
      const eu = (s.myTeam || []).find((x) => x.cellId === s.localPlayerCellId) || {}
      let [f1, f2] = par
      const FLASH = 4
      const tecla = obterConfig().flashTecla // 'd' = primeira posição, 'f' = segunda, 'manter' = onde você já usa
      if (tecla === 'd' ? f2 === FLASH : tecla === 'f' ? f1 === FLASH : (eu.spell1Id === FLASH && f2 === FLASH) || (eu.spell2Id === FLASH && f1 === FLASH)) [f1, f2] = [f2, f1]
      await client('PATCH', '/lol-champ-select/v1/session/my-selection', { spell1Id: f1, spell2Id: f2 })
      return { ok: true }
    },
    // Conjunto de itens que aparece na loja, dentro da partida. O LoL só aceita a lista inteira de uma vez:
    // relemos na hora, trocamos só o nosso ("Nexora: ...", ou "Nexo: ..." nas versões antigas) e devolvemos os do jogador como vieram.
    async importarItens({ campeaoId, rota } = {}) {
      return gravarArsenal(await buildDoMomento({ campeaoId: exigirId(campeaoId, 'Campeão'), rota }))
    },
    // Bravura (campeão sorteado): o LoL só revela quem é quando a partida começa a carregar, já sem seleção.
    // Quem chama é só o automático (buildAuto.js); não é uma rota da janela.
    async arsenalDaPartida({ jaFeito = () => false } = {}) {
      const s = await lcu.obter('/lol-gameflow/v1/session')
      const eu = (await lcu.obter('/lol-summoner/v1/current-summoner'))?.puuid
      const g = s?.gameData || {}
      const meu = (l) => (Array.isArray(l) ? l : []).find((x) => eu && x.puuid === eu)?.championId
      const campeaoId = [meu(g.playerChampionSelections), meu(g.teamOne), meu(g.teamTwo)].find((x) => x > 0)
      if (!campeaoId || jaFeito(campeaoId)) return null
      const momento = { campeaoId, rota: 'NONE', mapa: s.map?.id || g.queue?.mapId || 11, modo: String(g.queue?.gameMode || s.map?.gameMode || 'CLASSIC') }
      return { campeaoId, ...(await gravarArsenal(await buildDoMomento({}, momento))) }
    },

    // Tira da loja os conjuntos de itens que o Nexo criou; os seus ficam como estão.
    async apagarItens() {
      const eu = await client('GET', '/lol-summoner/v1/current-summoner')
      if (!Number.isSafeInteger(eu?.summonerId) || eu.summonerId <= 0) throw new ErroUsuario('Não consegui identificar sua conta. Nada foi mudado.', 409)
      const caminho = `/lol-item-sets/v1/item-sets/${eu.summonerId}/sets`
      const atual = await client('GET', caminho)
      if (!atual || !Array.isArray(atual.itemSets)) throw new ErroUsuario('Não consegui ler seus conjuntos de itens. Nada foi mudado.', 409)
      const doJogador = atual.itemSets.filter((x) => !NOSSO_ARSENAL.test(x?.title || ''))
      const apagados = atual.itemSets.length - doJogador.length
      if (apagados) await client('PUT', caminho, { ...atual, timestamp: Date.now(), itemSets: doJogador })
      return { ok: true, apagados }
    },

    // Marca o campeão que pretende banir, sem confirmar (como passar o mouse no client).
    async intencaoBan({ campeaoId } = {}) {
      const id = campeaoId === 0 ? 0 : exigirId(campeaoId, 'Campeão') // 0 = desmarcar
      const s = await sessaoSelecao()
      const a = minhaAcao(s, 'ban')
      if (id) exigirQueNaoSejaDoAliado(s, id)
      await client('PATCH', `/lol-champ-select/v1/session/actions/${a.id}`, { championId: id })
      return { ok: true }
    },
    // Skins do campeão marcado: o mesmo carrossel que o client mostra (com cromas).
    // Arena da Bravura (16/12): depois de travar, o carrossel veio sem a skin que o usuário tem
    // liberada (ele tem "Taric Embalos no Espaço" e a tela não mostrou). Por isso a posse também é
    // conferida na coleção (/lol-champions/.../skins, ownership.owned), e se o carrossel vier vazio
    // ou de outro campeão, a lista sai da coleção.
    async skins() {
      const s = await sessaoSelecao()
      const eu = (s.myTeam || []).find((m) => m.cellId === s.localPlayerCellId)
      const acao = (s.actions || []).flat().find((a) => a.actorCellId === s.localPlayerCellId && a.type === 'pick')
      const campeao = eu?.championId > 0 ? eu.championId : acao?.championId > 0 ? acao.championId : 0
      const [carrossel, inv] = await Promise.all([
        client('GET', '/lol-champ-select/v1/skin-carousel-skins').catch(() => null),
        campeao ? colecaoSkins(campeao) : null,
      ])
      const possui = new Set()
      const fotos = new Map() // id da skin ou do croma -> imagem do boneco com aquela cor
      for (const k of inv || []) {
        if (k.ownership?.owned || k.isBase) possui.add(k.id)
        if (k.chromaPath) fotos.set(k.id, k.chromaPath)
        for (const c of k.chromas || []) {
          if (c.ownership?.owned) possui.add(c.id)
          if (c.chromaPath) fotos.set(c.id, c.chromaPath)
        }
      }
      // id da skin = campeão*1000 + n
      let lista = Array.isArray(carrossel) ? carrossel.filter((k) => !campeao || (k.championId || Math.floor(k.id / 1000)) === campeao) : []
      if (!lista.length && inv?.length) {
        lista = inv.map((k) => ({ id: k.id, name: k.name, unlocked: possui.has(k.id), splashPath: k.splashPath, uncenteredSplashPath: k.uncenteredSplashPath,
          tilePath: k.tilePath, loadScreenPath: k.loadScreenPath,
          childSkins: (k.chromas || []).map((c) => ({ id: c.id, name: c.name, unlocked: possui.has(c.id), colors: c.colors })) }))
      }
      const foto = (k) => k.chromaPreviewPath || fotos.get(k.id) || ''
      const livre = (k) => possui.has(k.id) || (!!k.unlocked && !k.disabled)
      return lista.map((k) => ({
        id: k.id, nome: k.name, liberada: livre(k),
        splash: k.uncenteredSplashPath || k.splashPath || '', splashCentralizado: k.splashPath || '', tile: k.tilePath || '', telaCarregamento: k.loadScreenPath || '', preview: foto(k),
        cromas: (k.childSkins || []).map((c) => ({
          id: c.id, nome: c.name, liberada: livre(c),
          cor: (c.colors || [])[0] || '', preview: foto(c),
        })),
      }))
    },
    async skinSelecao({ skinId } = {}) {
      const id = exigirId(skinId, 'Skin')
      const lista = await acoes.skins()
      const todas = lista.flatMap((k) => [k, ...k.cromas])
      const alvo = todas.find((k) => k.id === id)
      if (!alvo) throw new ErroUsuario('Essa skin não é deste campeão.')
      if (!alvo.liberada) throw new ErroUsuario('Você não tem essa skin.')
      await client('PATCH', '/lol-champ-select/v1/session/my-selection', { selectedSkinId: id })
      return { ok: true }
    },
    // Campeão aleatório. Com "rolar de novo" (ARAM) usa o recurso do client;
    // nos outros modos sorteia entre os disponíveis e só MARCA (não confirma).
    // Atenção: isso NÃO é a "bravura" da Arena (bônus do jogo); ver docs/contrato-api.md.
    async aleatorio() {
      const s = await sessaoSelecao()
      if (s.allowRerolling) {
        if (!s.rerollsRemaining) throw new ErroUsuario('Você não tem mais rolagens.')
        await client('POST', '/lol-champ-select/v1/session/my-selection/reroll')
        return { ok: true, modo: 'rolagem' }
      }
      const a = minhaAcao(s, 'pick')
      const lidos = await client('GET', '/lol-champ-select/v1/pickable-champion-ids')
      // Só campeões de verdade (-1 = "nenhum", -3 = Bravura), fora os banidos e os já escolhidos por outros.
      const acoesFeitas = (s.actions || []).flat().filter((x) => x.completed && x.championId > 0 && x.id !== a.id)
      const fora = new Set([...(s.bans?.myTeamBans || []), ...(s.bans?.theirTeamBans || []),
        ...acoesFeitas.filter((x) => x.type === 'ban' || !s.allowDuplicatePicks).map((x) => x.championId),
        ...(s.allowDuplicatePicks ? [] : [...(s.myTeam || []), ...(s.theirTeam || [])]
          .filter((m) => m.cellId !== s.localPlayerCellId && m.championId > 0).map((m) => m.championId))])
      // Arena com lista restrita: só os da lista que a tela mostra.
      const sel = estado.selecaoAtual()
      const restrita = sel?.regras?.listaRestrita && Array.isArray(sel.campeoesDisponiveis) && sel.campeoesDisponiveis.length > 1 ? new Set(sel.campeoesDisponiveis) : null
      const ids = (Array.isArray(lidos) ? lidos : []).filter((x) => Number.isInteger(x) && x > 0 && x < 10000 && !fora.has(x) && (!restrita || restrita.has(x)))
      if (!ids.length) throw new ErroUsuario('Nenhum campeão disponível para sortear.')
      const id = ids[Math.floor(Math.random() * ids.length)]
      await client('PATCH', `/lol-champ-select/v1/session/actions/${a.id}`, { championId: id })
      return { ok: true, modo: 'sorteio', campeaoId: id }
    },
    // ARAM: pegar um campeão do banco.
    async banco({ campeaoId } = {}) {
      const id = exigirId(campeaoId, 'Campeão')
      const s = await sessaoSelecao()
      if (!s.benchEnabled || !(s.benchChampions || []).some((b) => b.championId === id)) throw new ErroUsuario('Esse campeão não está no banco.')
      await client('POST', `/lol-champ-select/v1/session/bench/swap/${id}`)
      return { ok: true }
    },

    // Trocas com aliado (campeão, ordem de escolha, rota). Só age se o pedido existir na sessão
    // atual e no estado certo: pedir = AVAILABLE, aceitar/recusar = RECEIVED, cancelar = SENT.
    // Nunca é chamado sozinho pelo app: só quando o usuário clica.
    async troca({ tipo, id, acao } = {}) {
      const campo = Object.fromEntries(TIPOS_TROCA)[tipo]
      if (!campo || !Object.hasOwn(CAMINHOS_TROCA, tipo)) throw new ErroUsuario('Tipo de troca inválido.')
      const verbo = { pedir: 'request', aceitar: 'accept', recusar: 'decline', cancelar: 'cancel' }[acao]
      if (!verbo || !Object.hasOwn({ pedir: 1, aceitar: 1, recusar: 1, cancelar: 1 }, acao)) throw new ErroUsuario('Ação de troca inválida.')
      const n = exigirId(id, 'Troca')
      const s = await sessaoSelecao()
      const t = (Array.isArray(s[campo]) ? s[campo] : []).find((x) => x?.id === n)
      if (!t || t.cellId === s.localPlayerCellId) throw new ErroUsuario('Esse pedido de troca não existe mais.')
      const precisa = { pedir: 'AVAILABLE', aceitar: 'RECEIVED', recusar: 'RECEIVED', cancelar: 'SENT' }[acao]
      if (String(t.state || '').toUpperCase() !== precisa) {
        throw new ErroUsuario(acao === 'pedir' ? 'Essa troca não está disponível agora.' : 'Esse pedido de troca já acabou (foi respondido, cancelado ou expirou).', 409)
      }
      // O nome do caminho mudou entre versões do client: tenta o atual e, se não existir (404), o antigo.
      let ultimo
      for (const base of CAMINHOS_TROCA[tipo]) {
        if (!lcu.conectado) throw new ErroUsuario('O client do LoL não está aberto.', 503)
        ultimo = await lcu.pedir('POST', `/lol-champ-select/v1/session/${base}/${n}/${verbo}`)
        if (ultimo.status >= 200 && ultimo.status < 300) return { ok: true }
        if (ultimo.status !== 404) break
      }
      throw new ErroUsuario(`O LoL não deixou ${{ pedir: 'pedir a troca', aceitar: 'aceitar a troca', recusar: 'recusar a troca', cancelar: 'cancelar o pedido' }[acao]}. Ele pode ter expirado.`, 409)
    },

    // ---------- sala: rotas, reconectar, fim de jogo ----------
    // Jogo Dinâmico: muda uma das duas escolhas. O LoL recebe as duas juntas, então a outra vai como está lá agora.
    async escolhasRapidas({ indice, campeaoId, rota, f1, f2, skinId, paginaId } = {}) {
      if (indice !== 0 && indice !== 1) throw new ErroUsuario('Vaga inválida.')
      const campeao = exigirId(campeaoId, 'Campeão')
      const posicao = String(rota || 'UNSELECTED').toUpperCase()
      if (!['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY', 'FILL', 'UNSELECTED'].includes(posicao)) throw new ErroUsuario('Rota inválida.')
      if (!estado.lobbyAtual()) throw new ErroUsuario('Você não está numa sala.')
      const l = await client('GET', '/lol-lobby/v2/lobby')
      if (l?.gameConfig?.gameMode !== 'SWIFTPLAY') throw new ErroUsuario('Essa escolha é só do Jogo Dinâmico.', 409)
      const vagas = [0, 1].map((i) => l.localMember?.playerSlots?.[i])
      const antes = vagas[indice]?.championId ? vagas[indice] : null, outra = vagas[1 - indice]
      if (outra?.championId === campeao) throw new ErroUsuario('Escolha dois campeões diferentes.')
      const feitico = (v, padrao) => (v == null ? padrao : exigirId(v, 'Feitiço'))
      const spell1 = feitico(f1, antes?.spell1 || outra?.spell1 || 4), spell2 = feitico(f2, antes?.spell2 || outra?.spell2 || 14)
      if (spell1 === spell2) throw new ErroUsuario('Escolha dois feitiços diferentes.')
      let perks = antes?.perks
      if (paginaId != null || !perks) {
        const id = paginaId == null ? null : exigirId(paginaId, 'Página de runas')
        const p = id == null ? await lcu.obter('/lol-perks/v1/currentpage') : (await client('GET', '/lol-perks/v1/pages')).find((x) => x.id === id)
        if (!p?.selectedPerkIds?.length) throw new ErroUsuario('Página de runas não encontrada.')
        perks = JSON.stringify({ perkIds: p.selectedPerkIds, perkStyle: p.primaryStyleId, perkSubStyle: p.subStyleId })
      }
      // skin de outro campeão não vale: cai na original
      const skin = Math.floor(skinId / 1000) === campeao ? skinId : campeao * 1000
      vagas[indice] = { championId: campeao, positionPreference: posicao, perks, skinId: skin, spell1, spell2 }
      // só existe na v1 (conferido na lista de funções do LoL, 25/12). Vão sempre as duas vagas, como o client manda:
      // a que ainda está vazia segue como o LoL a deixou, senão a segunda escolha viraria a primeira.
      await client('PUT', '/lol-lobby/v1/lobby/members/localMember/player-slots', vagas.filter(Boolean))
      return { ok: true }
    },
    async rotas({ primaria, secundaria } = {}) {
      const ROTAS = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY', 'FILL', 'UNSELECTED']
      const p = String(primaria || '').toUpperCase(), s2 = String(secundaria || 'UNSELECTED').toUpperCase()
      if (!ROTAS.includes(p) || !ROTAS.includes(s2)) throw new ErroUsuario('Rota inválida.')
      if (p === s2 && p !== 'FILL') throw new ErroUsuario('Escolha duas rotas diferentes.')
      if (!estado.lobbyAtual()) throw new ErroUsuario('Você não está numa sala.')
      await client('PUT', '/lol-lobby/v2/lobby/members/localMember/position-preferences', { firstPreference: p, secondPreference: s2 })
      return { ok: true }
    },
    // Clássico: a ordem das cinco posições, da preferida à última
    async ordemPosicoes({ ordem } = {}) {
      const CINCO = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
      if (!estado.lobbyAtual()) throw new ErroUsuario('Você não está numa sala.')
      const qualquer = Array.isArray(ordem) && ordem.length === 1 && ordem[0] === 'FILL'
      if (!qualquer && !(Array.isArray(ordem) && ordem.length === 5 && CINCO.every((r) => ordem.includes(r)))) throw new ErroUsuario('Ponha as cinco posições em ordem.', 400)
      const [a, b, c, d, e] = qualquer ? ['FILL', 'UNSELECTED', 'UNSELECTED', 'UNSELECTED', 'UNSELECTED'] : ordem
      await client('PUT', '/lol-lobby/v2/lobby/members/localMember/position-preferences', { firstPreference: a, secondPreference: b, thirdPreference: c, fourthPreference: d, fifthPreference: e })
      return { ok: true }
    },
    // o troféu da tela de modos: entra na sala de um código de torneio
    async codigoTorneio({ codigo } = {}) {
      const c = String(codigo || '').trim()
      if (!/^[\w-]{4,120}$/.test(c)) throw new ErroUsuario('Código de torneio inválido.', 400)
      exigirForaDePartida('entrar num torneio')
      await client('POST', `/lol-lobby/v1/tournaments/${encodeURIComponent(c)}/join`)
      return { ok: true }
    },
    // Arena: {equipe, lugar} (vaga ocupada = troca com a pessoa). Personalizada: {lado: TEAM1|TEAM2|SPECTATOR}.
    // Mesmos pedidos e limites do client do LoL (ver equipes.js).
    async trocarEquipe({ equipe, lugar, lado } = {}) {
      const lobby = estado.lobbyAtual()
      if (!lobby) throw new ErroUsuario('Você não está numa sala.')
      if (estado.faseAtual() !== 'Lobby') throw new ErroUsuario('Só dá para trocar de equipe na sala, antes de procurar partida.')
      // o client espera 3 s entre trocas; aqui 1,5 s já evita cliques repetidos
      if (Date.now() - ultimaTrocaEquipe < 1500) throw new ErroUsuario('Espere um instante antes de trocar de novo.', 429)
      if (lado !== undefined) {
        const L = String(lado).toUpperCase()
        const motivo = motivoNaoTrocarLado(lobby, L)
        if (motivo) throw new ErroUsuario(motivo)
        ultimaTrocaEquipe = Date.now()
        await client('POST', `/lol-lobby/v2/lobby/team/${L}`)
      } else {
        const e = Number(equipe), p = Number(lugar)
        const motivo = motivoNaoTrocarVaga(lobby, e, p)
        if (motivo) throw new ErroUsuario(motivo)
        ultimaTrocaEquipe = Date.now()
        await client('PUT', '/lol-lobby/v2/lobby/subteamData', { subteamIndex: e, intraSubteamPosition: p })
      }
      return { ok: true }
    },
    // Sala aberta (amigos entram sem convite) ou fechada. Só o líder, como no LoL.
    async acessoSala({ acesso } = {}) {
      const tipo = acesso === 'aberta' ? 'open' : acesso === 'fechada' ? 'closed' : ''
      if (!tipo) throw new ErroUsuario('Escolha sala aberta ou fechada.')
      const l = await salaComoLider('abrir ou fechar a sala')
      if (!l.partyType) throw new ErroUsuario('Esta sala não tem a opção de abrir ou fechar.')
      if (l.partyType !== tipo) await client('PUT', '/lol-lobby/v2/lobby/partyType', tipo)
      return { ok: true }
    },
    async promoverMembro({ id } = {}) {
      const { m } = acharNaSala(await salaComoLider('passar a liderança'), id)
      if (m.isBot) throw new ErroUsuario('Um bot não pode ser líder.')
      await client('POST', `/lol-lobby/v2/lobby/members/${invocador(m)}/promote`)
      return { ok: true }
    },
    // Pessoa: kick. Bot (só em personalizada): o LoL usa outro pedido, com o time (100/200).
    async expulsarMembro({ id } = {}) {
      const { m, time } = acharNaSala(await salaComoLider('tirar alguém'), id)
      if (!m.isBot) await client('POST', `/lol-lobby/v2/lobby/members/${invocador(m)}/kick`)
      else {
        const bot = m.botId || m.summonerInternalName
        if (!bot || !time) throw new ErroUsuario('O LoL não informou os dados desse bot. Tire pela janela do LoL.', 409)
        await client('DELETE', `/lol-lobby/v1/lobby/custom/bots/${encodeURIComponent(bot)}/${encodeURIComponent(m.botUuid)}/${time}`)
      }
      return { ok: true }
    },
    // Bots da sala personalizada: os que o LoL oferece, e pôr ou mudar um deles (só o líder, como no client).
    async botsDisponiveis() {
      const l = await client('GET', '/lol-lobby/v2/lobby/custom/available-bots')
      return (Array.isArray(l) ? l : []).filter((b) => b.active !== false && b.id > 0).map((b) => ({ campeaoId: b.id, dificuldades: b.botDifficulties || [] }))
    },
    // sem id: entra um bot novo no time. Com id: muda o campeão, a rota ou a dificuldade dele. Iguais ao client
    // (rcp-fe-lol-parties, 25/12): bot novo = campeão ao acaso que combine com uma rota livre, na dificuldade Intermediário.
    async bot({ lado, id, campeaoId, dificuldade, rota } = {}) {
      const sala = await salaComoLider('mexer nos bots')
      const g = sala.gameConfig || {}
      if (!g.isCustom) throw new ErroUsuario('Bots só na sala personalizada.', 409)
      const ativos = await acoes.botsDisponiveis()
      if (!ativos.length) throw new ErroUsuario('Este modo não tem bots.', 409)
      const antes = id == null ? null : acharNaSala(sala, id)
      if (antes && !antes.m.isBot) throw new ErroUsuario('Essa vaga não é de um bot.')
      const time = antes ? String(antes.time) : { TEAM1: '100', TEAM2: '200' }[lado]
      if (!['100', '200'].includes(time)) throw new ErroUsuario('Time inválido.')
      const doTime = g[`customTeam${time}`] || []
      const cabem = g.maxTeamSize || g.numPlayersPerTeam || 5
      if (!antes && doTime.length >= cabem) throw new ErroUsuario('Esse time já está cheio.', 409)
      const CINCO = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
      const recomendadas = (await lcu.obter('/lol-perks/v1/recommended-champion-positions').catch(() => null)) || {}
      const rotasDe = (c) => (recomendadas[c]?.recommendedPositions || []).filter((r) => CINCO.includes(r))
      const tomadas = new Set(doTime.filter((m) => m !== antes?.m).map((m) => String((m.isBot ? m.botPosition : m.firstPositionPreference) || '').toUpperCase()))
      const vagas = CINCO.filter((r) => !tomadas.has(r))
      let campeao = campeaoId != null ? exigirId(campeaoId, 'Campeão') : antes?.m.botChampionId
      if (!campeao) {
        // no mesmo time não repete campeão
        const usados = new Set(doTime.map((m) => m.botChampionId)), livres = ativos.filter((b) => !usados.has(b.campeaoId))
        const bons = livres.filter((b) => rotasDe(b.campeaoId).some((r) => vagas.includes(r)))
        const de = bons.length ? bons : livres.length ? livres : ativos
        campeao = de[Math.floor(Math.random() * de.length)].campeaoId
      }
      const escolhido = ativos.find((b) => b.campeaoId === campeao)
      if (!escolhido) throw new ErroUsuario('Esse campeão não está disponível como bot.')
      if (dificuldade && !escolhido.dificuldades.includes(dificuldade)) throw new ErroUsuario('Dificuldade inválida para esse bot.')
      const nivel = dificuldade || [antes?.m.botDifficulty, 'RSINTERMEDIATE', escolhido.dificuldades[0]].find((d) => escolhido.dificuldades.includes(d))
      let posicao = String(rota || antes?.m.botPosition || '').toUpperCase()
      if (rota && !CINCO.includes(posicao)) throw new ErroUsuario('Rota inválida.')
      if (!CINCO.includes(posicao)) posicao = rotasDe(campeao).find((r) => vagas.includes(r)) || vagas[0] || rotasDe(campeao)[0] || 'TOP'
      const bot = { botDifficulty: nivel, championId: campeao, teamId: time, position: posicao, botUuid: antes?.m.botUuid || randomUUID() }
      const nomeBot = antes && (antes.m.botId || antes.m.summonerInternalName)
      if (antes && !nomeBot) throw new ErroUsuario('O LoL não informou os dados desse bot. Tire e coloque de novo.', 409)
      await client('POST', antes ? `/lol-lobby/v1/lobby/custom/bots/${encodeURIComponent(nomeBot)}/${encodeURIComponent(bot.botUuid)}` : '/lol-lobby/v1/lobby/custom/bots', bot)
      return { ok: true }
    },
    // Elo de quem está na sala personalizada, como o client mostra ao lado do nome: o maior do Rift e as vitórias.
    async elosSala() {
      const l = await client('GET', '/lol-lobby/v2/lobby')
      const g = l?.gameConfig || {}
      const gente = [...(g.customTeam100 || []), ...(g.customTeam200 || []), ...(g.customSpectators || [])].filter((m) => !m.isBot && /^[\w-]{10,100}$/.test(m.puuid || '')).slice(0, 14)
      const r = {}
      await Promise.all(gente.map(async (m) => {
        const guardado = elos.get(m.puuid)
        const e = guardado && Date.now() - guardado.em < 10 * 60 * 1000 ? guardado.e
          : (await lcu.obter(`/lol-ranked/v1/ranked-stats/${m.puuid}`).catch(() => null))?.highestRankedEntrySR
        if (elos.size > 60) elos.clear()
        elos.set(m.puuid, { em: guardado?.e === e ? guardado.em : Date.now(), e })
        if (e?.tier && !/^(NONE|NA|UNRANKED)$/.test(e.tier)) r[idMembro(m)] = { tier: e.tier, divisao: e.division || '', vitorias: Number(e.wins) || 0, fila: e.queueType || '' }
      }))
      return r
    },
    // O botão redondo de copiar da sala: o link para chamar alguém de fora. O LoL cria o link no primeiro pedido.
    async linkSala() {
      if (!estado.lobbyAtual()) throw new ErroUsuario('Você não está numa sala.')
      const id = await lcu.obter('/lol-lobby/v2/ags/agsActivityId').catch(() => null)
      if (typeof id !== 'string' || !/^[^\s/?#]{1,300}$/.test(id)) throw new ErroUsuario('O LoL não tem um link para esta sala.', 409)
      const caminho = `/lol-lobby/v2/ags/${encodeURIComponent(id)}/joinCode`
      const dados = (await lcu.obter(caminho).catch(() => null)) || await client('POST', caminho)
      if (!dados?.isActive || !/^https:\/\/[^\s"'<>]{4,400}$/.test(dados.smartUrl || '')) throw new ErroUsuario('O LoL não liberou o link. Abra a sala ("Aberta para amigos") e tente de novo.', 409)
      return { url: dados.smartUrl }
    },
    async reconectar() {
      if (estado.faseAtual() !== 'Reconnect') throw new ErroUsuario('Não há partida para reconectar.')
      await client('POST', '/lol-gameflow/v1/reconnect')
      return { ok: true }
    },
    // Sai da tela pós-jogo. jogarNovamente=true volta para a mesma sala (com o grupo).
    async fimVoltar({ jogarNovamente } = {}) {
      if (jogarNovamente === true) await client('POST', '/lol-lobby/v2/play-again')
      else await client('POST', '/lol-end-of-game/v1/state/dismiss-stats')
      return { ok: true }
    },

    // ---------- perfil: ícone ----------
    // Ícones que o usuário tem (id, nome). Imagem: /lol-game-data/assets/v1/profile-icons/<id>.jpg
    async icones() {
      const [inv, nomes] = await Promise.all([
        client('GET', '/lol-inventory/v2/inventory/SUMMONER_ICON'),
        emCache('nomesIcones', async () => {
          const l = await lcu.obter('/lol-game-data/assets/v1/summoner-icons.json')
          return new Map((Array.isArray(l) ? l : []).map((i) => [i.id, i.title || '']))
        }),
      ])
      const ids = [...new Set((inv || []).filter((i) => i.ownershipType === 'OWNED' || i.owned).map((i) => i.itemId))]
      return ids.filter((id) => Number.isInteger(id) && id >= 0).sort((a, b) => b - a)
        .map((id) => ({ id, nome: nomes.get(id) || '', imagem: `/lol-game-data/assets/v1/profile-icons/${id}.jpg` }))
    },
    async trocarIcone({ iconeId } = {}) {
      const id = typeof iconeId === 'number' ? iconeId : Number(iconeId)
      if (!Number.isInteger(id) || id < 0 || id > 1e6) throw new ErroUsuario('Ícone inválido.')
      const meus = await acoes.icones()
      if (!meus.some((i) => i.id === id)) throw new ErroUsuario('Você não tem esse ícone.')
      await client('PUT', '/lol-summoner/v1/current-summoner/icon', { profileIconId: id })
      return { ok: true }
    },

    // ---------- amigos ----------
    async convidar({ nome } = {}) {
      if (typeof nome !== 'string' || !nome.trim() || nome.length > 60) throw new ErroUsuario('Nome inválido.')
      if (!estado.lobbyAtual()) throw new ErroUsuario('Crie uma sala antes de convidar.')
      const lista = await client('GET', '/lol-chat/v1/friends')
      const alvo = nome.trim().toLowerCase()
      const amigo = (lista || []).find((a) => `${a.gameName}#${a.gameTag}`.toLowerCase() === alvo || String(a.gameName).toLowerCase() === alvo)
      if (!amigo || !amigo.summonerId) throw new ErroUsuario('Amigo não encontrado na sua lista.')
      await client('POST', '/lol-lobby/v2/lobby/invitations', [{ toSummonerId: amigo.summonerId }])
      return { ok: true }
    },

    // ---------- convites recebidos e sala aberta de amigo (sempre um clique do jogador) ----------
    async aceitarConvite({ id } = {}) { return responderConvite(id, 'accept') },
    async recusarConvite({ id } = {}) { return responderConvite(id, 'decline') },
    async entrarSalaAmigo({ puuid } = {}) {
      if (typeof puuid !== 'string' || !/^[\w-]{1,100}$/.test(puuid)) throw new ErroUsuario('Amigo inválido.')
      exigirForaDePartida('entrar na sala de um amigo')
      const lista = await client('GET', '/lol-chat/v1/friends')
      const amigo = (lista || []).find((a) => a.puuid === puuid)
      if (!amigo) throw new ErroUsuario('Amigo não encontrado na sua lista.')
      let pty = null
      try { pty = typeof amigo.lol?.pty === 'string' ? JSON.parse(amigo.lol.pty) : amigo.lol?.pty } catch {}
      if (!pty?.partyId || pty.isPartyOpen !== true) throw new ErroUsuario('A sala desse amigo não está mais aberta. Peça um convite.')
      if (Number(pty.maxPlayers) && Array.isArray(pty.summoners) && pty.summoners.length >= Number(pty.maxPlayers)) throw new ErroUsuario('A sala desse amigo está cheia.')
      if (!/^[\w-]{8,80}$/.test(String(pty.partyId))) throw new ErroUsuario('Não deu para ler a sala desse amigo.')
      try {
        await client('POST', `/lol-lobby/v2/party/${encodeURIComponent(pty.partyId)}/join`)
      } catch (e) {
        if (e instanceof ErroUsuario && e.status === 409) throw new ErroUsuario('O LoL não deixou entrar nessa sala. Ela pode ter fechado ou enchido. Peça um convite ao amigo.', 409)
        throw e
      }
      return { ok: true }
    },

    // ---------- janela pesada do client ----------
    async fecharUx() { await client('POST', '/riotclient/kill-ux'); return { ok: true } },
    // "Encerrar sessão" do client: esquece o login salvo e fecha o LoL. Na seleção ou na partida não (seria abandono).
    async encerrarSessao() {
      const fase = await faseReal()
      if (fase === 'ChampSelect' || fase === 'InProgress') throw new ErroUsuario('Não dá para encerrar a sessão na seleção de campeões nem na partida.', 409)
      await client('POST', '/lol-login/v1/delete-rso-on-close')
      await client('POST', '/process-control/v1/process/quit')
      return { ok: true }
    },
    async abrirUx() {
      await client('POST', '/riotclient/launch-ux')
      // Com a janela só minimizada, o launch-ux não faz nada ("already running" no log do LoL): traz de volta.
      await lcu.pedir('POST', '/riotclient/ux-show').catch(() => {})
      return { ok: true }
    },
    // Janela do Riot Client (login). Fechar mantém login, chat e voice.
    async fecharRiot() { return chamarRiot(fecharJanelaRiot) },
    async abrirRiot() { return chamarRiot(abrirJanelaRiot) },
  }
  return acoes
}
