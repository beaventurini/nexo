// Acompanha o client e traduz o que acontece nele para os eventos do contrato
// (conexao, fase, lobby, fila, partidaEncontrada, selecao, amigos, perfil).
// Guarda o último valor de cada evento para mandar a quem abrir a janela depois.
import { obterConfig } from './config.js'
import { criarPosJogo } from './posjogo.js'
import { filasDisponiveis } from './filas.js'
import { CARTAS, cartasAram, ehAram } from './aram.js'
import { configEquipes, ladoDe, montarTimes } from './equipes.js'

const FASES = {
  None: 'Nenhuma', Lobby: 'Lobby', Matchmaking: 'Fila', ReadyCheck: 'PartidaEncontrada',
  ChampSelect: 'SelecaoCampeoes', GameStart: 'EmJogo', InProgress: 'EmJogo',
  WaitingForStats: 'FimDeJogo', PreEndOfGame: 'FimDeJogo', EndOfGame: 'FimDeJogo',
  Reconnect: 'Reconectar',
}
const TEMPO_READY_CHECK = 12 // segundos que o client dá para aceitar

// Pistas de campos da Arena ainda não confirmados (bravura, bigorna/bônus, destaque).
const PISTA_DESTAQUE = /brave|bravery|anvil|bonus|featured|highlight|crowdFavorite|crowd-favorite|favored|boosted|reward/i
const PISTA_BRAVURA = /brave|bravery/i
export const BRAVURA = -3 // id especial do LoL para "Bravura" (campeão sorteado)
const CROWD = '/lol-lobby-team-builder/champ-select/v1/crowd-favorite-champion-list' // Arena: campeões com bigorna
// Campos conhecidos da sessão: qualquer outro vai para `selecao.extras` (para descobrir novidades da Arena).
const CAMPOS_SESSAO = new Set(['id', 'gameId', 'queueId', 'timer', 'chatDetails', 'myTeam', 'theirTeam', 'trades', 'pickOrderSwaps',
  'positionSwaps', 'actions', 'bans', 'localPlayerCellId', 'isSpectating', 'allowSkinSelection', 'allowSubsetChampionPicks',
  'allowDuplicatePicks', 'allowPlayerPickSameChampion', 'disallowBanningTeammateHoveredChampions', 'allowBattleBoost',
  'boostableSkinCount', 'allowRerolling', 'rerollsRemaining', 'allowLockedEvents', 'lockedEventIndex', 'benchEnabled',
  'benchChampions', 'counter', 'skipChampionSelect', 'hasSimultaneousBans', 'hasSimultaneousPicks', 'showQuitButton',
  'isLegacyChampSelect', 'isCustomGame', 'recoveryCounter', 'entitledFeatureState'])
// Tipos de troca com aliado: [nome no app, campo da sessão]. Exportado para as ações usarem o mesmo mapa.
export const TIPOS_TROCA = [['campeao', 'trades'], ['ordem', 'pickOrderSwaps'], ['rota', 'positionSwaps']]
const desdeTroca = new Map()

const nomeRiot = (o) => (o?.gameName ? (o.gameTag || o.tagLine ? `${o.gameName}#${o.gameTag || o.tagLine}` : o.gameName) : '')

// Identificador de alguém da sala (a tela manda de volta nas ações de líder).
export const idMembro = (m) => String((m?.isBot ? m.botUuid : m?.puuid || m?.summonerId) || '')

export function criarEstado(lcu, emitir) {
  const posJogo = criarPosJogo(lcu)
  const ultimo = new Map()
  const enviar = (tipo, dados) => {
    const txt = JSON.stringify(dados)
    if (ultimo.get(tipo)?.txt === txt) return // nada mudou
    ultimo.set(tipo, { dados, txt })
    emitir(tipo, dados)
  }

  let faseCrua = 'None'
  let readyCheckAceito = null // id da partida já aceita automaticamente
  let vigiaReadyCheck = null
  let listasSelecao = { pick: [], ban: [] }
  let temporizadorAmigos = null

  // ---------- leitores ----------
  let assinouTodos = false
  async function atualizarFase(f) {
    const anterior = faseCrua
    faseCrua = typeof f === 'string' ? f : (await lcu.obter('/lol-gameflow/v1/gameflow-phase')) || 'None'
    enviar('fase', { fase: FASES[faseCrua] || 'Nenhuma', faseClient: faseCrua })
    // Assinatura geral só da partida encontrada até o fim da seleção (a lista de bigornas chega por ela).
    const querTodos = faseCrua === 'ReadyCheck' || faseCrua === 'ChampSelect'
    if (querTodos !== assinouTodos && typeof lcu.assinarTodos === 'function') {
      assinouTodos = querTodos
      if (querTodos) lcu.assinarTodos(); else lcu.desassinarTodos()
    }
    if (faseCrua !== 'ReadyCheck') {
      readyCheckAceito = null; clearInterval(vigiaReadyCheck); vigiaReadyCheck = null
      if (ultimo.get('partidaEncontrada')?.dados) enviar('partidaEncontrada', null)
    } else if (!vigiaReadyCheck) {
      // Não depende só do evento do ready-check (no teste real de 16/12 ele não chegou ao app):
      // confere a cada segundo enquanto a fase for ReadyCheck.
      tratarReadyCheck()
      vigiaReadyCheck = setInterval(() => tratarReadyCheck().catch(() => {}), 1000)
    }
    if (faseCrua !== 'Matchmaking' && faseCrua !== 'ReadyCheck' && ultimo.get('fila')?.dados) enviar('fila', null)
    if (faseCrua !== 'ChampSelect' && ultimo.get('selecao')?.dados) enviar('selecao', null)
    // Bigornas da Arena valem só para a seleção em que chegaram (o Delete pode não chegar: a assinatura
    // geral é desligada ao sair da seleção).
    if (faseCrua !== 'ChampSelect' && faseCrua !== 'ReadyCheck') { favoritos = []; destaques = [] }
    if (faseCrua === 'EndOfGame' || faseCrua === 'None') atualizarPerfil()
    // De volta ao início: confere se a lista de filas mudou (garantia, caso o evento não chegue).
    if (faseCrua === 'None' && typeof agendarFilas === 'function') agendarFilas(500)
    // Entrou agora no fim de jogo: sempre busca o placar (o que estiver guardado pode ser de outra partida).
    if (FASES[faseCrua] === 'FimDeJogo') { if (FASES[anterior] !== 'FimDeJogo' || !temJogadores(ultimo.get('fimDeJogo')?.dados)) atualizarFimDeJogo() }
    else {
      pararVigiaPosJogo(); posJogoGameId = 0
      if (ultimo.get('fimDeJogo')?.dados) enviar('fimDeJogo', null)
    }
  }

  // O client nem sempre manda o nome Riot junto; buscamos pelo puuid (com cache).
  const nomesPorPuuid = new Map()
  async function nomePorPuuid(m) {
    const direto = nomeRiot(m)
    if (direto || !m?.puuid) return direto
    if (nomesPorPuuid.has(m.puuid)) return nomesPorPuuid.get(m.puuid)
    const s = await lcu.obter(`/lol-summoner/v2/summoners/puuid/${encodeURIComponent(m.puuid)}`)
    const nome = nomeRiot({ gameName: s?.gameName, tagLine: s?.tagLine })
    if (nome) nomesPorPuuid.set(m.puuid, nome)
    return nome
  }

  // Jogadores por equipe na partida. A Arena diz "18 por time" na fila, mas o nome traz "3x6".
  const tamanhos = new Map()
  async function tamanhoTime(g) {
    if (!g.queueId || g.queueId < 0) return g.maxTeamSize || 0
    if (!tamanhos.has(g.queueId)) {
      const q = await lcu.obter(`/lol-game-queues/v1/queues/${g.queueId}`)
      const m = /(\d+)\s*x\s*(\d+)/i.exec(q?.name || '')
      tamanhos.set(g.queueId, m ? Number(m[1]) : (g.gameMode === 'CHERRY' ? 2 : q?.numPlayersPerTeam || g.maxTeamSize || 0))
    }
    return tamanhos.get(g.queueId)
  }

  function escolhaRapida(v) {
    if (!v?.championId) return null
    let perks = []
    try { perks = JSON.parse(v.perks).perkIds || [] } catch {} // o LoL guarda as runas como texto
    return { campeaoId: v.championId, rota: String(v.positionPreference || '').toUpperCase(), f1: v.spell1, f2: v.spell2, skinId: v.skinId, perks }
  }

  async function traduzirLobby(l) {
    if (!l || typeof l !== 'object' || !l.gameConfig) return null
    const g = l.gameConfig
    const euPuuid = l.localMember?.puuid
    const tamanho = await tamanhoTime(g)
    // Sala personalizada: bots só aparecem nas listas dos times (gameConfig.customTeam100/200).
    const crus = [...(l.members || [])]
    for (const b of [...(g.customTeam100 || []), ...(g.customTeam200 || [])]) {
      if (b?.isBot && !crus.some((m) => m.isBot && m.botUuid && m.botUuid === b.botUuid)) crus.push(b)
    }
    const cfgEquipes = configEquipes(g, crus, tamanho)
    const membros = await Promise.all(crus.map(async (m) => ({
      // Em MAIÚSCULAS, como a rota da seleção (a tela só reconhece maiúsculas).
      id: idMembro(m), // para passar a liderança / expulsar
      nome: m.isBot ? 'Bot' : await nomePorPuuid(m), posicao: String(m.firstPositionPreference || '').toUpperCase(), posicao2: String(m.secondPositionPreference || '').toUpperCase(),
      nivel: m.isBot ? 0 : Number(m.summonerLevel) || 0,
      lider: !!m.isLeader, iconeId: m.isBot ? null : m.summonerIconId || 0, souEu: !m.isBot && !!euPuuid && m.puuid === euPuuid,
      ...(m.isBot ? { bot: true, campeaoId: m.botChampionId || 0, dificuldade: m.botDifficulty || '', rota: String(m.botPosition || '').toUpperCase() } : {}),
      // Arena: vaga [equipe, lugar] (0 = sem vaga). Personalizada: TEAM1 / TEAM2 / SPECTATOR.
      equipe: cfgEquipes ? Math.max(0, Number(m.subteamIndex) || 0) : 0, lugar: cfgEquipes ? Math.max(0, Number(m.intraSubteamPosition) || 0) : 0,
      lado: g.isCustom ? ladoDe(g, m) : '', pronto: m.ready !== false,
    })))
    return {
      fila: g.queueId,
      modo: g.gameMode || '', // CHERRY = Arena, ARAM, CLASSIC...
      personalizada: !!g.isCustom,
      ...(g.isCustom ? { nome: g.customLobbyName || '', mapaId: g.mapId || 0, escolha: g.customMutatorName || '' } : {}),
      podeBuscar: !!l.canStartActivity,
      souLider: !!l.localMember?.isLeader,
      // partyType do LoL: open / closed; vazio = esta sala não tem a opção.
      acesso: { open: 'aberta', closed: 'fechada' }[l.partyType] || '',
      podeConvidar: !!l.localMember?.allowedInviteOthers,
      vagas: g.maxLobbySize || 0,
      tamanhoTime: tamanho,
      mostrarRotas: !!g.showPositionSelector,
      // Jogo Dinâmico: os dois campeões que você leva para a fila (null nos outros modos).
      escolhas: g.gameMode === 'SWIFTPLAY' ? [0, 1].map((i) => escolhaRapida(l.localMember?.playerSlots?.[i])) : null,
      // Por que o LoL não deixa procurar (pedido 20/12: na Arena o app culpava as rotas, que nem existem lá).
      restricoes: [...new Set([...(l.restrictions || []), ...(l.warnings || [])]
        .map((r) => String(r?.restrictionCode || r?.warningCode || r || '')).filter((c) => /^[A-Za-z0-9_]{1,60}$/.test(c)))].slice(0, 5),
      membros,
      // Escolha de equipe (Arena) ou de time (personalizada); null nos outros modos.
      times: montarTimes(g, membros, cfgEquipes),
      // Convites que ainda não viraram membro. estado: Pending, Accepted, Declined, Error...
      convites: await Promise.all((l.invitations || []).filter((c) => c.state !== 'Accepted').map(async (c) => ({
        nome: c.toSummonerName || await nomePorPuuid({ puuid: c.toPuuid }), estado: c.state || '',
      }))),
    }
  }
  // Contador de ordem: uma tradução antiga (mais lenta) não pode sobrescrever uma mais nova
  // (ex.: a sala voltar na tela depois de o jogador sair).
  let seqLobby = 0
  let ultimoMotivoBloqueio = ''
  async function atualizarLobby(dados) {
    const meu = ++seqLobby
    const l = await traduzirLobby(dados === undefined ? await lcu.obter('/lol-lobby/v2/lobby') : dados)
    if (meu !== seqLobby) return
    // registra o motivo quando o LoL bloqueia a busca (ajuda a entender filas novas pelo log)
    const motivo = l && !l.podeBuscar ? `${l.fila}:${l.restricoes.join(',') || 'sem motivo'}` : ''
    if (motivo && motivo !== ultimoMotivoBloqueio) console.log(`[sala] o LoL não deixa procurar: fila ${motivo}`)
    ultimoMotivoBloqueio = motivo
    enviar('lobby', l)
  }

  function traduzirFila(s) {
    if (!s || s.searchState !== 'Searching') return null
    return { tempoSegundos: Math.round(s.timeInQueue || 0), estimativaSegundos: Math.round(s.estimatedQueueTime || 0) }
  }
  async function atualizarFila(dados) {
    const s = dados === undefined ? await lcu.obter('/lol-matchmaking/v1/search') : dados
    enviar('fila', traduzirFila(s))
    atualizarPenalidade('busca', s)
  }
  async function atualizarEstadoBusca(dados) {
    atualizarPenalidade('sala', dados === undefined ? await lcu.obter('/lol-lobby/v2/lobby/matchmaking/search-state') : dados)
  }

  // ---------- punição de fila (dodge) e baixa prioridade ----------
  // Fontes: /lol-matchmaking/v1/search e /lol-lobby/v2/lobby/matchmaking/search-state
  // (errors[].penaltyTimeRemaining, lowPriorityData.penaltyTimeRemaining).
  const fontesPenalidade = { busca: null, sala: null }
  const MOTIVOS = { QUEUE_DODGER: 'dodge', READY_CHECK_DECLINED: 'recusou', LEAVER_BUSTED: 'afk', LEAVER_BUSTER: 'afk' }
  function atualizarPenalidade(fonte, dados) {
    fontesPenalidade[fonte] = dados && typeof dados === 'object' ? dados : null
    const fs = Object.values(fontesPenalidade).filter(Boolean)
    const s = { errors: fs.flatMap((f) => (Array.isArray(f.errors) ? f.errors : [])), queueId: fs.find((f) => f.queueId)?.queueId,
      lowPriorityData: fs.map((f) => f.lowPriorityData).find((l) => l && (l.penaltyTimeRemaining || 0) > 0) }
    const erros = s.errors.filter((e) => (e.penaltyTimeRemaining || 0) > 0)
    const lp = s.lowPriorityData || null
    if (!erros.length && !lp) { if (ultimo.get('penalidade')?.dados) enviar('penalidade', null); return }
    const maior = erros.reduce((a, e) => (e.penaltyTimeRemaining > (a?.penaltyTimeRemaining || 0) ? e : a), null)
    const seg = Math.ceil(Math.max(maior?.penaltyTimeRemaining || 0, lp?.penaltyTimeRemaining || 0))
    enviar('penalidade', {
      segundosRestantes: seg, ate: Date.now() + seg * 1000, // a UI conta até `ate`
      // motivo: dodge | recusou | afk | baixaPrioridade | o código cru do client
      motivo: maior ? (MOTIVOS[maior.errorType] || maior.errorType || '') : 'baixaPrioridade', mensagem: maior?.message || '',
      fila: s.queueId || ultimo.get('lobby')?.dados?.fila || 0,
      baixaPrioridade: lp ? { segundosRestantes: Math.ceil(lp.penaltyTimeRemaining), motivo: lp.reason || '' } : null,
    })
  }

  async function tratarReadyCheck(rc) {
    if (rc === undefined) rc = await lcu.obter('/lol-matchmaking/v1/ready-check')
    // Evento atrasado pode chegar depois do dodge; nunca aceitar fora da fase atual.
    if (faseCrua !== 'ReadyCheck' || !rc || rc.state !== 'InProgress') { enviar('partidaEncontrada', null); return }
    enviar('partidaEncontrada', {
      segundosRestantes: Math.max(0, Math.round(TEMPO_READY_CHECK - (rc.timer || 0))),
      aceitou: rc.playerResponse === 'Accepted',
      recusou: rc.playerResponse === 'Declined',
    })
    // Aceite automático: só uma vez por partida e só se ainda não respondeu.
    // Aceite automático: tenta até o client registrar a resposta (o POST pode falhar sem lançar).
    if (obterConfig().aceiteAutomatico && rc.playerResponse === 'None' && readyCheckAceito !== 'enviando') {
      readyCheckAceito = 'enviando'
      try {
        // A fase pode mudar enquanto processamos o evento. Revalide estado e fase antes do POST.
        const faseReal = await lcu.obter('/lol-gameflow/v1/gameflow-phase')
        const estadoAtual = faseCrua === 'ReadyCheck' && faseReal === 'ReadyCheck'
          ? await lcu.obter('/lol-matchmaking/v1/ready-check') : null
        if (estadoAtual?.state === 'InProgress' && estadoAtual.playerResponse === 'None' && obterConfig().aceiteAutomatico) {
          const r = await lcu.pedir('POST', '/lol-matchmaking/v1/ready-check/accept')
          console.log(`[aceite automático] resposta do client: ${r.status}`)
        }
      } catch (e) { console.log(`[aceite automático] erro: ${e.message}`) }
      readyCheckAceito = null // a próxima conferência repete se ainda estiver "None"
    }
  }

  let subconjunto = null, favoritos = []
  async function carregarListasSelecao() {
    const [pick, ban, sub, fav] = await Promise.all([
      lcu.obter('/lol-champ-select/v1/pickable-champion-ids'),
      lcu.obter('/lol-champ-select/v1/bannable-champion-ids'),
      lcu.obter(CARTAS),
      // Arena: "favoritos da torcida" = os campeões com bigorna/destaque (confirmado na gravação de 16/12).
      lcu.obter(CROWD),
    ])
    // Só ids de campeão de verdade. Arena 3x6 (18/12): bannable-champion-ids veio só [-1] ("Nenhum")
    // a fase de ban inteira, embora todos pudessem banir qualquer um.
    const ids = (l) => (Array.isArray(l) ? l.filter((x) => Number.isInteger(x) && x > 0) : [])
    listasSelecao = { pick: ids(pick), ban: ids(ban) }
    if (Array.isArray(sub) && sub.length) subconjunto = sub
    // Só troca se a consulta trouxe algo: a lista também chega por evento (ver CROWD) e não pode ser apagada
    // por uma consulta que voltou vazia (Arena 3x6, 18/12: a lista veio no evento e as bigornas não apareceram).
    const lidos = Array.isArray(fav) ? fav.filter((x) => Number.isInteger(x) && x > 0) : []
    if (lidos.length) favoritos = lidos
    if (infoPartida.modo === 'CHERRY') console.log(`[bigornas] consulta: ${Array.isArray(fav) ? fav.length : 'sem resposta'} · em uso: ${favoritos.length}`)
  }

  // Dados da partida (fila/modo) e regras do client: buscados uma vez por seleção.
  let infoPartida = { fila: 0, modo: '' }
  let filasComAleatorio = []
  async function carregarInfoPartida() {
    const [sessao, cfg] = await Promise.all([
      lcu.obter('/lol-gameflow/v1/session'),
      lcu.obter('/lol-platform-config/v1/namespaces/LcuChampionSelect'),
    ])
    const q = sessao?.gameData?.queue
    infoPartida = { fila: q?.id || 0, modo: q?.gameMode || sessao?.map?.gameMode || '' }
    filasComAleatorio = Array.isArray(cfg?.RandomChampionEnabledGameQueues) ? cfg.RandomChampionEnabledGameQueues : []
  }

  // Cartões de jogador prontos do próprio client (/summoners/<slot>): é o que a tela original usa.
  // Não buscamos nome de quem o client esconde (nameVisibilityType oculto vem sem nome).
  let jogadores = []
  async function carregarJogadores(s) {
    const total = (s.myTeam?.length || 0) + (s.theirTeam?.length || 0)
    // Arena 3x6 tem 18 jogadores; o limite só evita loop com dados estranhos.
    const lista = await Promise.all(Array.from({ length: Math.min(total, 24) }, (_, i) => lcu.obter(`/lol-champ-select/v1/summoners/${i}`)))
    jogadores = lista.filter((x) => x && !x.isPlaceholder).map((x) => ({
      // as trocas usam cellId; nas gravações reais é igual ao slotId (só difere em lugar vazio)
      slot: Number.isInteger(x.cellId) && x.cellId >= 0 ? x.cellId : x.slotId, nome: nomeRiot(x), souEu: !!x.isSelf, meuTime: !!x.isOnPlayersTeam,
      posicao: String(x.assignedPosition || '').toUpperCase(), campeaoId: x.championId || 0, campeaoNome: x.championName || '',
      skinId: x.skinId || 0, splash: x.skinSplashPath || '', banIntencaoId: x.banIntentChampionId || 0,
      agindoAgora: !!x.isActingNow, acao: x.activeActionType || '', // 'ban' | 'pick' | ''
      intencao: !!x.isPickIntenting, terminou: !!x.isDonePicking, autofill: !!x.isAutofilled,
      feitico1Icone: x.spell1IconPath || '', feitico2Icone: x.spell2IconPath || '',
    }))
  }

  // Contagem da lista automática (vem do automatico.js): entra em selecao.auto.
  let autoAtual = null
  function definirAuto(v) {
    autoAtual = v && v.etapa === 'contando' ? { tipo: v.tipo, campeaoId: v.campeaoId, segundos: v.travaEmSegundos, ate: Date.now() + v.travaEmSegundos * 1000 } : null
    const s = ultimo.get('selecao')?.dados
    if (s) enviar('selecao', { ...s, auto: autoAtual })
  }

  // Grade de campeões com o status de cada um (dono, banido, escolhido, intenção de aliado).
  let destaques = []
  async function atualizarGrade() {
    const g = await lcu.obter('/lol-champ-select/v1/all-grid-champions')
    if (!Array.isArray(g)) return
    // Bigornas ("favoritos da torcida") só existem na Arena: nunca marcar em outro modo.
    const fav = infoPartida.modo === 'CHERRY' ? favoritos : []
    destaques = [...new Set([...fav,
      ...g.filter((c) => c.id > 0 && c.id < 10000 && Object.keys(c).some((k) => PISTA_DESTAQUE.test(k) && c[k] && !Array.isArray(c[k]))).map((c) => c.id)])]
    // Arena da Bravura (16/12): pickable-champion-ids trouxe só 5 campeões (os mesmos dos favoritos).
    // Lista com 0/1 item = transitória (virada de etapa): aí não restringe.
    const restrita = infoPartida.modo === 'CHERRY' && listasSelecao.pick.length > 1
    enviar('selecaoGrade', g.filter((c) => c.id > 0 && c.id < 10000).map((c) => {
      const st = c.selectionStatus || {}
      const escolhivel = !restrita || listasSelecao.pick.includes(c.id)
      // Arena: campeões "com bigorna"/bônus. Campos ainda não confirmados numa partida real:
      // qualquer campo verdadeiro com nome de bônus/destaque vira `destaque`.
      const motivos = Object.keys(c).filter((k) => PISTA_DESTAQUE.test(k) && c[k] && !Array.isArray(c[k]))
      return {
        destaque: motivos.length > 0 || fav.includes(c.id),
        motivoDestaque: fav.includes(c.id) ? ['favoritoDaTorcida', ...motivos] : motivos,
        id: c.id, nome: c.name, icone: c.squarePortraitPath,
        tem: !!(c.owned || c.freeToPlay || c.freeToPlayForQueue || c.rented), gratis: !!(c.freeToPlay || c.freeToPlayForQueue),
        escolhivel, desativado: !!c.disabled || !escolhivel, banido: !!st.isBanned, escolhidoPorOutro: !!st.pickedByOtherOrBanned,
        intencaoAliado: !!st.pickIntented && !st.pickIntentedByMe, intencaoBanAliado: !!st.banIntented && !st.banIntentedByMe,
        maestria: c.masteryLevel || 0, rotas: c.roles || [],
      }
    }))
  }

  // Trocas com aliados. A sessão traz uma lista por tipo, uma entrada por aliado: {id, cellId, state}
  // (visto na gravação de 18/12: trades, pickOrderSwaps, positionSwaps). state: AVAILABLE = dá para
  // pedir; RECEIVED = o aliado me pediu; SENT = eu pedi; BUSY/INVALID = não dá agora.
  // `desdeTroca` guarda quando cada pedido apareceu (o LoL não manda o tempo do pedido).
  function trocasDaSessao(s, eu) {
    const porCelula = new Map(), pedidos = [], vistos = new Set()
    for (const [tipo, campo] of TIPOS_TROCA) {
      for (const t of Array.isArray(s[campo]) ? s[campo] : []) {
        if (!t || !Number.isInteger(t.id) || !Number.isInteger(t.cellId) || t.cellId === eu) continue
        const st = String(t.state || '').toUpperCase()
        if (!porCelula.has(t.cellId)) porCelula.set(t.cellId, {})
        porCelula.get(t.cellId)[tipo] = { id: t.id, estado: st }
        if (st !== 'RECEIVED' && st !== 'SENT') continue
        const k = `${tipo}:${t.id}:${st}`
        vistos.add(k)
        if (!desdeTroca.has(k)) desdeTroca.set(k, Date.now())
        pedidos.push({ tipo, id: t.id, slot: t.cellId, recebido: st === 'RECEIVED', desde: desdeTroca.get(k) })
      }
    }
    for (const k of desdeTroca.keys()) if (!vistos.has(k)) desdeTroca.delete(k)
    return { porCelula, pedidos }
  }

  // Hora (ms) em que a etapa da seleção acaba. Só confia no relógio do LoL se ele bater com o deste PC
  // (mesma máquina; tolerância de 10 min), senão devolve 0 e a UI usa a contagem antiga.
  function fimDaEtapa(t) {
    const base = Number(t?.internalNowInEpochMs) || 0, resta = Number(t?.adjustedTimeLeftInPhase) || 0
    if (!base || t?.isInfinite || Math.abs(Date.now() - base) > 10 * 60 * 1000) return 0
    return base + Math.max(0, resta)
  }

  function traduzirSelecao(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.myTeam)) return null
    const eu = s.localPlayerCellId
    const acoes = (s.actions || []).flat()
    const minha = acoes.find((a) => a.actorCellId === eu && a.isInProgress && !a.completed)
    const etapa = s.timer?.phase || ''
    let fase = 'espera'
    // PLANNING = etapa de "intenção" antes dos bans: dá para marcar, mas não confirmar.
    if (etapa === 'PLANNING') fase = 'planejamento'
    else if (minha?.type === 'ban') fase = 'ban'
    else if (minha?.type === 'pick') fase = 'pick'
    const bansMeu = [], bansInimigo = []
    for (const a of acoes) {
      if (a.type === 'ban' && a.completed && a.championId > 0) (a.isAllyAction ? bansMeu : bansInimigo).push(a.championId)
    }
    // Versões antigas do client guardam os bans aqui:
    if (!bansMeu.length && !bansInimigo.length && s.bans) {
      bansMeu.push(...(s.bans.myTeamBans || []).filter((x) => x > 0))
      bansInimigo.push(...(s.bans.theirTeamBans || []).filter((x) => x > 0))
    }
    const euNoTime = s.myTeam.find((m) => m.cellId === eu) || {}
    // Ação de pick que ainda é minha (para "confirmar" e "escolher" mesmo antes da minha vez).
    const meuPick = acoes.find((a) => a.actorCellId === eu && a.type === 'pick' && !a.completed)
    const meuBan = acoes.find((a) => a.actorCellId === eu && a.type === 'ban' && !a.completed)
    const arena = infoPartida.modo === 'CHERRY'
    const aram = ehAram(s, infoPartida)
    const desordem = infoPartida.modo === 'KIWI' || s.gameMode === 'KIWI' || (infoPartida.fila || s.queueId) === 2400
    const cartas = aram && meuPick ? cartasAram(subconjunto) : []
    // Arena: o LoL manda os 16/18 jogadores TODOS em myTeam (team=1, theirTeam vazio). Na gravação
    // da Arena da Bravura (16/12) o meu trio eram os lugares 15,16,17 (eu 17): cada equipe ocupa
    // lugares seguidos (dupla = 2, trio = 3). Ids negativos (-3 = Bravura) não são campeões de verdade.
    const tamEquipe = arena && !(s.theirTeam || []).length && s.myTeam.length >= 8 ? (s.myTeam.length >= 18 ? 3 : 2) : 0
    const equipeDe = (cell) => (tamEquipe ? Math.floor(cell / tamEquipe) : 0)
    const mesmaEquipe = (cell) => !tamEquipe || equipeDe(cell) === equipeDe(eu)
    const campeaoReal = (id) => (id > 0 ? id : 0)
    const grupos = new Map()
    const outros = tamEquipe ? s.myTeam.filter((m) => !mesmaEquipe(m.cellId)).map((m) => ({ ...m, team: equipeDe(m.cellId) + 1 })) : (s.theirTeam || [])
    for (const m of outros) {
      const k = m.team ?? 0
      if (!grupos.has(k)) grupos.set(k, [])
      grupos.get(k).push({ campeaoId: campeaoReal(m.championId), intencaoId: campeaoReal(m.championPickIntent), bravura: m.championId === BRAVURA })
    }
    // Campos novos/desconhecidos da sessão (ex.: bravura da Arena) vão crus para a UI e para depurar.
    const extras = {}
    for (const [k, v] of Object.entries(s)) if (!CAMPOS_SESSAO.has(k)) extras[k] = v
    const trocas = trocasDaSessao(s, eu)
    const bravuraCampos = Object.keys(extras).filter((k) => PISTA_BRAVURA.test(k))
    return {
      auto: autoAtual, // contagem da lista automática: {tipo, campeaoId, segundos, ate} ou null
      destaques, // Arena: "favoritos da torcida" (campeões com bigorna), da lista crowd-favorite do LoL
      extras,
      // Arena: Bravura = escolher o campeão especial -3 (campeão sorteado). Visto na gravação de 16/12
      // (um aliado marcou -3 e confirmou). `escolhida`: eu já escolhi a Bravura.
      bravura: arena ? {
        disponivel: !!meuPick && !meuPick.completed && etapa !== 'PLANNING',
        escolhida: (meuPick?.championId === BRAVURA) || (euNoTime.championId === BRAVURA),
        campos: Object.fromEntries(bravuraCampos.map((k) => [k, extras[k]])),
      } : null,
      subconjunto: aram ? cartas : s.allowSubsetChampionPicks ? subconjunto : null,
      fila: infoPartida.fila || s.queueId || 0, modo: infoPartida.modo || s.gameMode || '',
      outrasEquipes: [...grupos.entries()].map(([id, jogadores]) => ({ id, jogadores })),
      temFeiticos: !arena, temRunas: !arena && !desordem,
      fase, etapaClient: etapa, minhaVez: !!minha,
      segundos: Math.max(0, Math.ceil((s.timer?.adjustedTimeLeftInPhase || 0) / 1000)),
      tempo: {
        segundos: Math.max(0, Math.ceil((s.timer?.adjustedTimeLeftInPhase || 0) / 1000)),
        total: Math.ceil((s.timer?.totalTimeInPhase || 0) / 1000), infinito: !!s.timer?.isInfinite,
        // O LoL repete o mesmo adjustedTimeLeftInPhase em cada atualização (vale para o instante
        // internalNowInEpochMs, não para agora). Sem esta hora final o relógio reiniciava e ficava parado.
        ate: fimDaEtapa(s.timer),
      },
      // A minha ação em andamento: o que está marcado (hover) agora.
      acaoAtual: minha ? { tipo: minha.type, campeaoId: minha.championId || 0 } : null,
      regras: {
        banSimultaneo: !!s.hasSimultaneousBans, pickSimultaneo: !!s.hasSimultaneousPicks,
        permiteSkin: s.allowSkinSelection !== false, permiteDuplicados: !!s.allowDuplicatePicks,
        aram, permiteAleatorio: !aram && filasComAleatorio.includes(infoPartida.fila),
        rerolls: s.allowRerolling ? (s.rerollsRemaining || 0) : null, // ARAM: rolar de novo
        banco: s.benchEnabled ? (s.benchChampions || []).map((b) => b.championId) : null,
        personalizada: !!s.isCustomGame,
        // false = o próprio client esconde o botão de sair nesta seleção (ex.: Arena, ARAM)
        podeSair: s.showQuitButton !== false,
        // false = essa seleção não tem fase de ban (ex.: Arena da Bravura: numBans 0, só ações de pick).
        temBan: acoes.some((a) => a.type === 'ban') || (s.bans?.numBans || 0) > 0,
        // Arena: só dá para escolher os campeões de `campeoesDisponiveis` (5 na Bravura) ou a Bravura.
        listaRestrita: aram || (arena && listasSelecao.pick.length > 1),
      },
      // Arena: só a minha dupla/trio fica com meuTime=true; ids negativos viram 0 (+ bravura:true).
      jogadores: jogadores.map((j) => ({
        ...j, meuTime: tamEquipe ? mesmaEquipe(j.slot) : j.meuTime,
        campeaoId: campeaoReal(j.campeaoId), bravura: j.campeaoId === BRAVURA,
      })),
      tamanhoEquipe: tamEquipe || null, // Arena: 2 (duplas) ou 3 (trios)
      meuTime: s.myTeam.filter((m) => mesmaEquipe(m.cellId)).map((m) => ({
        campeaoId: campeaoReal(m.championId), intencaoId: campeaoReal(m.championPickIntent), bravura: m.championId === BRAVURA,
        posicao: String(m.assignedPosition || '').toUpperCase(), nome: nomeRiot(m), souEu: m.cellId === eu,
        slot: m.cellId, trocas: trocas.porCelula.get(m.cellId) || {}, // {campeao|ordem|rota: {id, estado}}
      })),
      // Pedidos de troca em andamento (recebidos e enviados), com quem é o aliado.
      pedidosTroca: trocas.pedidos.filter((p) => mesmaEquipe(p.slot)).map((p) => {
        const m = s.myTeam.find((x) => x.cellId === p.slot) || {}
        return { ...p, nome: nomeRiot(m), posicao: String(m.assignedPosition || '').toUpperCase(), campeaoId: campeaoReal(m.championId) }
      }),
      // Do time inimigo só o que o client normal também mostra: os campeões já escolhidos.
      timeInimigo: tamEquipe ? [] : (s.theirTeam || []).map((m) => ({ campeaoId: campeaoReal(m.championId) })),
      bans: { meuTime: bansMeu, inimigo: bansInimigo },
      minhaSelecao: {
        campeaoId: campeaoReal(euNoTime.championId), feitico1: euNoTime.spell1Id || 0, feitico2: euNoTime.spell2Id || 0,
        skinId: euNoTime.selectedSkinId || 0,
        confirmado: !meuPick && ((euNoTime.championId || 0) > 0 || euNoTime.championId === BRAVURA),
        banPendente: !!meuBan, banIntencaoId: meuBan?.championId || 0,
      },
      campeoesDisponiveis: aram ? cartas : listasSelecao.pick,
      // null = sem restrição (lista vazia ou de 1 item = o client não mandou a lista de verdade).
      campeoesBaniveis: listasSelecao.ban.length > 1 ? listasSelecao.ban : null,
      podeTrocarCampeao: !!meuPick,
      // A skin dá para trocar até a partida começar, inclusive depois de travar (como no client normal).
      podeTrocarSkin: s.allowSkinSelection !== false,
    }
  }
  let ultimaEtapa = ''
  let ultimoJogo = null
  let pendente = null, rodando = false
  // A sessão muda várias vezes por segundo: processamos a mais recente, uma de cada vez.
  async function atualizarSelecao(s) {
    if (s === undefined) s = await lcu.obter('/lol-champ-select/v1/session')
    pendente = { s }
    if (rodando) return
    rodando = true
    try {
      while (pendente) {
        const atual = pendente.s; pendente = null
        if (!atual) {
          if (ultimoJogo !== null) console.log('[selecao] saiu da seleção de campeões')
          enviar('selecao', null); enviar('selecaoGrade', null); ultimoJogo = null; subconjunto = null; continue
        }
        if (atual.gameId !== ultimoJogo) {
          ultimoJogo = atual.gameId; ultimaEtapa = ''; subconjunto = null
          console.log(`[selecao] nova seleção: jogo ${atual.gameId} fila ${atual.queueId ?? '?'} banco=${atual.benchEnabled ? 'sim' : 'não'} trocas=${atual.allowRerolling ? 'sim' : 'não'} meuLugar=${atual.localPlayerCellId}`)
          await carregarInfoPartida()
        }
        const etapa = `${atual.timer?.phase}|${(atual.actions || []).flat().filter((a) => a.isInProgress).map((a) => a.id).join(',')}`
        if (etapa !== ultimaEtapa) {
          ultimaEtapa = etapa
          // Log curto de cada etapa (para achar falhas da seleção nos logs de suporte).
          const eu = (atual.myTeam || []).find((j) => j.cellId === atual.localPlayerCellId)
          const vez = (atual.actions || []).flat().filter((a) => a.isInProgress).map((a) => `${a.type}#${a.id} lugar${a.actorCellId}${a.championId ? ' camp' + a.championId : ''}`).join(', ') || 'ninguém'
          const banco = (atual.benchChampions || []).map((b) => b.championId ?? b).join(',')
          console.log(`[selecao] etapa ${atual.timer?.phase || '?'} | vez: ${vez} | meu campeão ${eu?.championId || 0} | banco [${banco}] | trocas ${atual.rerollsRemaining ?? '-'}`)
          // ARAM: descobrir se o LoL manda um "tempo bloqueado" do banco (campos além de championId).
          const extraBanco = (atual.benchChampions || []).find((b) => b && typeof b === 'object' && Object.keys(b).some((k) => k !== 'championId'))
          if (extraBanco) console.log(`[selecao] banco (campos): ${JSON.stringify(extraBanco).slice(0, 300)}`)
          await carregarListasSelecao()
        } else if (ehAram(atual, infoPartida) && !cartasAram(subconjunto).length &&
            (atual.actions || []).flat().some(a => a.actorCellId === atual.localPlayerCellId && a.type === 'pick' && !a.completed)) {
          // A primeira leitura pode ser prematura e o evento específico pode não chegar.
          const cartas = cartasAram(await lcu.obter(CARTAS))
          if (cartas.length) subconjunto = cartas
        }
        if (ehAram(atual, infoPartida)) {
          // A lista pode chegar depois da sessão. O banco vem em cada atualização da sessão.
          enviar('selecaoGrade', null)
          await carregarJogadores(atual)
        } else await Promise.all([carregarJogadores(atual), atualizarGrade()])
        enviar('selecao', traduzirSelecao(atual))
      }
    } finally { rodando = false }
  }

  // ---------- fim de jogo ----------
  // Arena (16/12): quem é eliminado sai antes do fim; as estatísticas só existem quando a partida
  // acaba para todos. Enquanto isso mandamos {aguardando:true, ...} e tentamos de novo a cada 8 s,
  // por até 10 min (além do evento do eog). No fim, se nada chegar, usamos o último jogo do histórico.
  const ESPERA_POSJOGO_MS = 8000, LIMITE_POSJOGO_MS = 10 * 60 * 1000
  let vigiaPosJogo = null, posJogoDesde = 0, posJogoGameId = 0
  const temJogadores = (r) => !!r && Array.isArray(r.times) && r.times.some((t) => t.jogadores?.length)
  function pararVigiaPosJogo() { clearTimeout(vigiaPosJogo); vigiaPosJogo = null; posJogoDesde = 0 }
  function agendarPosJogo() {
    if (vigiaPosJogo) return
    if (!posJogoDesde) posJogoDesde = Date.now()
    vigiaPosJogo = setTimeout(async () => {
      vigiaPosJogo = null
      if (FASES[faseCrua] !== 'FimDeJogo') { pararVigiaPosJogo(); return }
      if (Date.now() - posJogoDesde < LIMITE_POSJOGO_MS) { await atualizarFimDeJogo().catch(() => {}); return }
      // Passou do limite: último jogo do histórico como reserva.
      const lista = await posJogo.historico().catch(() => [])
      const alvo = (posJogoGameId && lista.find((g) => g.gameId === posJogoGameId)) || lista[0]
      const r = alvo ? await posJogo.partida(alvo.gameId).catch(() => null) : null
      pararVigiaPosJogo()
      enviar('fimDeJogo', temJogadores(r) ? { ...r, reserva: 'historico' } : { ...(ultimo.get('fimDeJogo')?.dados || {}), aguardando: false, semDados: true })
    }, ESPERA_POSJOGO_MS)
  }
  async function atualizarFimDeJogo(b) {
    // Fora do fim de jogo (ex.: ao conectar), o bloco guardado no LoL é de uma partida antiga: não mostrar
    // nem guardar o número dela (ao entrar no fim de jogo, atualizarFase busca de novo).
    if (FASES[faseCrua] !== 'FimDeJogo') { if (ultimo.get('fimDeJogo')?.dados) enviar('fimDeJogo', null); return }
    if (b === undefined) b = await lcu.obter('/lol-end-of-game/v1/eog-stats-block')
    const p = b?.localPlayer
    let r = p ? await posJogo.deEog(b).catch(() => null) : null
    if (p && b.gameId) posJogoGameId = b.gameId
    // Arena 3x6 (18/12): o client mostrou o placar, mas o app ficou preso no "esperando" sem saber
    // qual partida era. Sem o bloco do fim de jogo, pega o número da partida na sessão do gameflow
    // e lê a partida no histórico (que já tem colocação, trios e K/D/A de todos).
    if (!posJogoGameId && FASES[faseCrua] === 'FimDeJogo') {
      const s = await lcu.obter('/lol-gameflow/v1/session').catch(() => null)
      if (s?.gameData?.gameId) posJogoGameId = s.gameData.gameId
    }
    if (FASES[faseCrua] === 'FimDeJogo' && !temJogadores(r) && !posJogoDesde) console.log(`[pos-jogo] bloco do fim de jogo: ${p ? 'com' : 'sem'} jogador local; partida ${posJogoGameId || '?'}`)
    // Sem jogadores no bloco (formato diferente ou partida ainda rolando): tenta o histórico da mesma partida.
    if (!temJogadores(r) && posJogoGameId) r = (await posJogo.partida(posJogoGameId).catch(() => null)) || r
    if (FASES[faseCrua] !== 'FimDeJogo') return // a fase mudou enquanto buscava
    if (temJogadores(r)) { pararVigiaPosJogo(); enviar('fimDeJogo', { ...r, aguardando: false }); return }
    // Ainda sem tabela: avisa "aguardando" (com o que já se sabe, ex.: colocação) e tenta de novo.
    const ant = ultimo.get('fimDeJogo')?.dados
    if (!ant || ant.aguardando !== true || (r?.colocacao && ant.colocacao !== r.colocacao)) {
      enviar('fimDeJogo', {
        aguardando: true, gameId: posJogoGameId || null, colocacao: r?.colocacao ?? null, campeaoId: r?.campeaoId ?? 0,
        fila: r?.fila ?? null, modo: r?.modo ?? null, times: [],
        mensagem: 'Esperando a partida acabar para todos para mostrar o resultado.',
      })
    }
    agendarPosJogo()
  }

  async function atualizarPerfil() {
    const [inv, rank] = await Promise.all([
      lcu.obter('/lol-summoner/v1/current-summoner'),
      lcu.obter('/lol-ranked/v1/current-ranked-stats'),
    ])
    if (!inv) return
    const fila = (q) => {
      const e = rank?.queueMap?.[q]
      if (!e || !e.tier || e.tier === 'NONE') return null
      return { tier: e.tier, divisao: e.division && e.division !== 'NA' ? e.division : '', pdl: e.leaguePoints || 0, vitorias: e.wins || 0, derrotas: e.losses || 0 }
    }
    enviar('perfil', {
      nome: nomeRiot({ gameName: inv.gameName, tagLine: inv.tagLine }) || inv.displayName || '',
      nivel: inv.summonerLevel || 0, iconeId: inv.profileIconId || 0,
      ranque: { solo: fila('RANKED_SOLO_5x5'), flex: fila('RANKED_FLEX_SR') },
    })
  }

  // Sala aberta de um amigo: a presença traz lol.pty (texto JSON) com isPartyOpen, partyId,
  // queueId, maxPlayers e summoners (quem já está). Conferido no LoL em 17/12/2026.
  // O partyId não vai para a tela: para entrar, o backend relê a presença pelo puuid.
  function salaAberta(a) {
    if (a.product !== 'league_of_legends' || !a.lol?.pty) return null
    let p
    try { p = typeof a.lol.pty === 'string' ? JSON.parse(a.lol.pty) : a.lol.pty } catch { return null }
    if (!p || p.isPartyOpen !== true || !p.partyId) return null
    const ocupadas = Array.isArray(p.summoners) ? p.summoners.length : 0
    const vagas = Number(p.maxPlayers) || 0
    if (vagas && ocupadas >= vagas) return null // sala cheia: não dá para entrar
    return { fila: Number(p.queueId) || 0, ocupadas, vagas }
  }

  // Convites recebidos (evento `convitesRecebidos`): só os pendentes. Aceitar/recusar é sempre
  // um clique do jogador (POST /api/convites/aceitar|recusar), nunca automático.
  let seqConvites = 0
  async function atualizarConvitesRecebidos(dados) {
    const meu = ++seqConvites
    const lista = dados === undefined ? await lcu.obter('/lol-lobby/v2/received-invitations') : dados
    if (meu !== seqConvites) return
    if (!Array.isArray(lista)) { if (dados === null) enviar('convitesRecebidos', []); return }
    const pendentes = lista.filter((c) => c && c.state === 'Pending' && c.invitationId && !c.isSelfInvite)
    const convites = await Promise.all(pendentes.map(async (c) => ({
      id: String(c.invitationId),
      de: c.fromSummonerName || await nomePorPuuid({ puuid: c.fromPuuid }) || 'Um amigo',
      fila: Number(c.gameConfig?.queueId) || 0,
      modo: c.gameConfig?.gameMode || '',
      podeAceitar: c.canAcceptInvitation !== false,
    })))
    if (meu === seqConvites) enviar('convitesRecebidos', convites)
  }

  const ORDEM_STATUS = { chat: 0, dnd: 1, away: 2, mobile: 3, offline: 4 }
  // amigo em outro jogo da Riot: o chat traz o "product". Sem nome conhecido vira "outro jogo";
  // o próprio Riot Client e o celular não contam como jogo.
  const NOME_JOGO = { valorant: 'VALORANT', bacon: 'Legends of Runeterra', lion: '2XKO' }
  const NAO_E_JOGO = new Set(['', 'league_of_legends', 'keystone', 'riot_client', 'riot_mobile'])
  const produtosVistos = new Set()
  function outroJogo(a) {
    const p = String(a.product || '').toLowerCase()
    if (NAO_E_JOGO.has(p) || a.availability === 'offline') return ''
    if (!NOME_JOGO[p] && !produtosVistos.has(p)) { produtosVistos.add(p); console.log(`[amigos] jogo desconhecido: ${p}`) }
    return NOME_JOGO[p] || 'outro jogo'
  }
  async function atualizarAmigos() {
    const lista = await lcu.obter('/lol-chat/v1/friends')
    if (!Array.isArray(lista)) return
    const amigos = lista.map((a) => ({
      nome: nomeRiot(a),
      puuid: a.puuid || a.id || '', // chave fixa para os favoritos (o nome pode mudar)
      status: a.availability || 'offline', // chat=online, away=ausente, dnd=em jogo/ocupado, mobile, offline
      jogo: a.product === 'league_of_legends' ? (a.lol?.gameStatus || '') : '',
      outroJogo: outroJogo(a),
      iconeId: a.icon || 0,
      sala: salaAberta(a),
      ...(a.availability !== 'offline' && a.lol ? { ficha: { recado: String(a.statusMessage || '').slice(0, 120), nivel: Number(a.lol.level) || 0, elo: a.lol.rankedLeagueTier || '', divisao: a.lol.rankedLeagueDivision || '', desafio: a.lol.challengeCrystalLevel || '', maestria: Number(a.lol.legendaryMasteryScore) || 0, pontos: Number(a.lol.challengePoints) || 0 } } : {}),
    })).sort((x, y) => (ORDEM_STATUS[x.status] ?? 5) - (ORDEM_STATUS[y.status] ?? 5) || x.nome.localeCompare(y.nome))
    enviar('amigos', amigos)
  }
  function agendarAmigos() {
    clearTimeout(temporizadorAmigos)
    temporizadorAmigos = setTimeout(atualizarAmigos, 1000) // junta várias mudanças seguidas
  }

  // ---------- eventos do client ----------
  const ASSINAR = [
    '/lol-gameflow/v1/gameflow-phase', '/lol-lobby/v2/lobby', '/lol-matchmaking/v1/search',
    '/lol-matchmaking/v1/ready-check', '/lol-champ-select/v1/session', '/lol-chat/v1/friends',
    '/lol-summoner/v1/current-summoner', '/lol-end-of-game/v1/eog-stats-block',
    '/lol-lobby/v2/lobby/matchmaking/search-state', '/lol-game-queues/v1/queues', CROWD, CARTAS,
    '/lol-lobby/v2/received-invitations',
  ]
  ASSINAR.forEach((c) => lcu.assinar(c))

  // Filas disponíveis (evento `filas`): reenviadas só quando a lista muda (ex.: quarta-feira a
  // Arena comum desliga e fica só a da Bravura). O LoL manda vários eventos seguidos: espera 2 s.
  let temporizadorFilas = null, ultimasFilas = ''
  function agendarFilas(ms = 2000) { clearTimeout(temporizadorFilas); temporizadorFilas = setTimeout(() => atualizarFilas().catch(() => {}), ms) }
  async function atualizarFilas() {
    const lista = filasDisponiveis(await lcu.obter('/lol-game-queues/v1/queues'))
    if (!lista.length) return
    const chave = JSON.stringify(lista)
    if (chave !== ultimasFilas) { ultimasFilas = chave; enviar('filas', lista) }
  }

  lcu.on('evento', ({ uri, eventType, data }) => {
    const apagado = eventType === 'Delete'
    if (uri === '/lol-gameflow/v1/gameflow-phase') atualizarFase(apagado ? 'None' : data)
    else if (uri === '/lol-lobby/v2/lobby') atualizarLobby(apagado ? null : data)
    else if (uri === '/lol-matchmaking/v1/search') atualizarFila(apagado ? null : data)
    else if (uri === '/lol-matchmaking/v1/ready-check') { console.log(`[evento] ready-check ${eventType} ${data?.state} ${data?.playerResponse}`); tratarReadyCheck(apagado ? null : data) }
    else if (uri === '/lol-champ-select/v1/session') atualizarSelecao(apagado ? null : data)
    else if (uri.startsWith('/lol-chat/v1/friends')) agendarAmigos()
    else if (uri === '/lol-summoner/v1/current-summoner') atualizarPerfil()
    else if (uri === '/lol-end-of-game/v1/eog-stats-block') atualizarFimDeJogo(apagado ? null : data)
    else if (uri === '/lol-lobby/v2/lobby/matchmaking/search-state') atualizarEstadoBusca(apagado ? null : data)
    else if (uri.startsWith('/lol-game-queues/v1/queues')) agendarFilas()
    else if (uri === '/lol-lobby/v2/received-invitations') atualizarConvitesRecebidos(apagado ? null : data).catch(() => {})
    else if (uri === CROWD) aoBigornas(eventType, data)
    else if (uri === CARTAS) {
      subconjunto = !apagado && Array.isArray(data) ? data : null
      const selecao = ultimo.get('selecao')?.dados
      if (selecao?.regras.aram && selecao.podeTrocarCampeao) {
        const cartas = cartasAram(subconjunto)
        enviar('selecao', { ...selecao, subconjunto: cartas, campeoesDisponiveis: cartas })
      }
    }
  })
  // Arena: campeões com bigorna ("favoritos da torcida"). Chega no começo da seleção, e no client real
  // (18/12) SÓ pela assinatura geral: a do caminho nunca disparou e a consulta direta volta vazia.
  // Delete (fim da seleção): só limpa para a próxima partida, sem redesenhar a seleção que está acabando.
  function aoBigornas(eventType, data) {
    const apagado = eventType === 'Delete'
    favoritos = !apagado && Array.isArray(data) ? data.filter((x) => Number.isInteger(x) && x > 0) : []
    console.log(`[bigornas] evento ${eventType}: ${favoritos.length} campeões`)
    if (!apagado && faseCrua === 'ChampSelect') atualizarSelecao()
  }
  lcu.on('eventoTodos', ({ uri, eventType, data }) => { if (uri === CROWD) aoBigornas(eventType, data) })

  let pollAmigos = null, pollFase = null
  lcu.on('conectado', async () => {
    enviar('conexao', { status: 'conectado' })
    await Promise.allSettled([atualizarFase(), atualizarLobby(), atualizarFila(), tratarReadyCheck(),
      atualizarSelecao(), atualizarPerfil(), atualizarAmigos(), atualizarFimDeJogo(), atualizarEstadoBusca(), atualizarFilas(), atualizarConvitesRecebidos()])
    // Garantia: atualiza amigos de tempos em tempos, caso algum evento não chegue.
    clearInterval(pollAmigos); pollAmigos = setInterval(atualizarAmigos, 30000)
    // Garantia 2 (16/12: o app ficou em "Nenhuma" com o LoL já na sala de um amigo, sem o
    // evento de fase chegar): a cada 10 s confere a fase direto no LoL e, se divergir, relê tudo.
    clearInterval(pollFase); pollFase = setInterval(async () => {
      const real = await lcu.obter('/lol-gameflow/v1/gameflow-phase')
      if (typeof real !== 'string' || real === faseCrua) return
      console.log(`[ressincronizar] fase no app "${faseCrua}" ≠ fase no LoL "${real}": relendo tudo`)
      await Promise.allSettled([atualizarFase(real), atualizarLobby(), atualizarFila(), atualizarSelecao(), atualizarEstadoBusca()])
    }, 10000)
  })
  lcu.on('desconectado', () => {
    clearInterval(pollAmigos); clearInterval(pollFase); pararVigiaPosJogo()
    // O LoL fechou: nada da sessão antiga vale mais (dodge, honra e "fora de partida" leem a fase).
    faseCrua = 'None'
    readyCheckAceito = null; clearInterval(vigiaReadyCheck); vigiaReadyCheck = null
    clearTimeout(temporizadorAmigos); clearTimeout(temporizadorFilas)
    if (assinouTodos) { assinouTodos = false; if (typeof lcu.desassinarTodos === 'function') lcu.desassinarTodos() }
    favoritos = []; destaques = []; subconjunto = null; ultimoJogo = null; ultimaEtapa = ''; pendente = null
    posJogoGameId = 0; autoAtual = null
    seqLobby++; seqConvites++ // respostas atrasadas da sessão antiga não voltam para a tela
    enviar('conexao', { status: 'desconectado' })
    for (const t of ['lobby', 'fila', 'partidaEncontrada', 'selecao', 'selecaoGrade', 'fimDeJogo']) enviar(t, null)
    if (ultimo.get('convitesRecebidos')?.dados?.length) enviar('convitesRecebidos', [])
    enviar('fase', { fase: 'Nenhuma', faseClient: 'None' })
    // Volta a procurar o client sozinho; avisa a UI.
    setTimeout(() => { if (!lcu.conectado) enviar('conexao', { status: 'procurando' }) }, 500)
  })

  enviar('conexao', { status: 'procurando' })

  return {
    // Fotografia de todos os eventos atuais, para quem acabou de abrir a janela.
    fotografia: () => [...ultimo.entries()].map(([tipo, v]) => ({ tipo, dados: v.dados })),
    faseAtual: () => faseCrua,
    definirAuto, posJogo,
    selecaoAtual: () => ultimo.get('selecao')?.dados || null,
    lobbyAtual: () => ultimo.get('lobby')?.dados || null,
  }
}
