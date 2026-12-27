// Nexo — modo de teste. Só liga com ?mock=1 na URL.
// Imita o backend (docs/contrato-api.md v2 + campos propostos em docs/pedidos.md: ícones, prioridade, bravura, bigorna) para testar a interface sem o LoL aberto.
// Barra amarela no topo pula direto para qualquer tela. Com &tela=pick (etc.) abre já naquela tela.
'use strict'
;(function () {
  const params = new URLSearchParams(location.search)
  if (params.get('mock') !== '1') return

  // funções aproximadas, só para testar os filtros
  const FUNC = {
    103: ['mage', 'assassin'], 84: ['assassin'], 32: ['tank'], 1: ['mage', 'support'], 22: ['marksman', 'support'], 51: ['marksman'],
    245: ['assassin', 'mage'], 81: ['marksman', 'mage'], 3: ['tank', 'mage'], 86: ['fighter', 'tank'], 104: ['marksman'],
    222: ['marksman'], 7: ['assassin', 'mage'], 89: ['tank', 'support'], 236: ['marksman'], 117: ['support', 'mage'], 99: ['mage', 'support'],
    11: ['assassin', 'fighter'], 21: ['marksman'], 25: ['mage', 'support'], 267: ['support', 'mage'], 412: ['support', 'tank'],
    157: ['fighter', 'assassin'], 238: ['assassin'], 143: ['mage', 'support'], 893: ['mage', 'assassin'], 145: ['marksman', 'assassin'], 55: ['assassin', 'mage'],
  }
  const CAMPEOES = [
    [266, 'Aatrox'], [103, 'Ahri'], [84, 'Akali'], [32, 'Amumu'], [1, 'Annie'], [22, 'Ashe'], [51, 'Caitlyn'],
    [122, 'Darius'], [245, 'Ekko'], [81, 'Ezreal'], [3, 'Galio'], [86, 'Garen'], [104, 'Graves'], [120, 'Hecarim'],
    [222, 'Jinx'], [7, 'LeBlanc'], [64, 'Lee Sin'], [89, 'Leona'], [236, 'Lucian'], [117, 'Lulu'], [99, 'Lux'],
    [11, 'Master Yi'], [21, 'Miss Fortune'], [25, 'Morgana'], [267, 'Nami'], [58, 'Renekton'], [412, 'Thresh'],
    [19, 'Warwick'], [157, 'Yasuo'], [238, 'Zed'], [143, 'Zyra'], [893, 'Aurora'], [145, "Kai'Sa"], [55, 'Katarina'],
  ].map(([id, nome]) => ({ id, nome, icone: `/lol-game-data/assets/v1/champion-icons/${id}.png`, funcoes: FUNC[id] || ['fighter'] }))
  // igual a OPCOES_SALA de src/features/acoes.js
  const OPCOES_SALA = {
    mapas: [
      { id: 'rift', nome: "Summoner's Rift", escolhas: [{ id: 'cegas', nome: 'Escolha às cegas' }, { id: 'alternada', nome: 'Escolha alternada (com bans)' }, { id: 'aleatorio', nome: 'Todos aleatórios' }, { id: 'torneio', nome: 'Alternada de torneio' }] },
      { id: 'aram', nome: 'Abismo Uivante (ARAM)', escolhas: [{ id: 'aleatorio', nome: 'Todos aleatórios' }, { id: 'cegas', nome: 'Escolha às cegas' }, { id: 'alternada', nome: 'Escolha alternada (com bans)' }, { id: 'torneio', nome: 'Alternada de torneio' }, { id: 'desordem', nome: 'ARAM: Desordem' }] },
      { id: 'classico', nome: 'Rift Clássico', escolhas: [{ id: 'cegas', nome: 'Escolha às cegas' }, { id: 'alternada', nome: 'Escolha alternada (com bans)' }] },
      { id: 'treino', nome: 'Ferramenta de treino', escolhas: [{ id: 'cegas', nome: 'Escolha às cegas' }] },
    ],
    espectadores: [{ id: 'sala', nome: 'Só quem está na sala' }, { id: 'amigos', nome: 'Amigos' }, { id: 'todos', nome: 'Todos' }, { id: 'ninguem', nome: 'Ninguém' }],
    tamanhoMin: 1, tamanhoMax: 5, nomeMax: 30, senhaMax: 20,
    padrao: { mapa: 'rift', escolha: 'cegas', tamanho: 5, espectadores: 'sala', nome: 'Nexo' },
  }
  // formato proposto (docs/pedidos.md): {id, nome, descricao, mapa, modo, categoria, rotativo}. Os nomes aqui são só de teste.
  const FILAS = [
    { id: 1750, nome: 'Arena', descricao: 'Equipes de 3, várias rodadas.', modo: 'CHERRY', categoria: 'destaque', rotativo: true },
    { id: 1740, nome: 'Arena da Bravura', descricao: 'Arena com 5 campeões oferecidos.', modo: 'CHERRY', categoria: 'destaque', rotativo: true },
    { id: 2400, nome: 'ARAM: Desordem', descricao: 'ARAM com aumentos.', modo: 'KIWI', categoria: 'destaque', rotativo: true },
    { id: 430, nome: 'Normal às cegas', modo: 'CLASSIC', categoria: 'normal' }, { id: 400, nome: 'Normal alternada', modo: 'CLASSIC', categoria: 'normal' },
    { id: 480, nome: 'Jogo Dinâmico', modo: 'CLASSIC', categoria: 'normal' },
    { id: 450, nome: 'ARAM', modo: 'ARAM', categoria: 'normal' },
    { id: 420, nome: 'Ranqueada Solo/Duo', modo: 'CLASSIC', categoria: 'ranqueada' },
    { id: 440, nome: 'Ranqueada Flex', modo: 'CLASSIC', categoria: 'ranqueada' },
    { id: 1090, nome: 'TFT Normal', descricao: 'Batalha de 8 jogadores.', modo: 'TFT', categoria: 'normal' },
    { id: 1100, nome: 'TFT Ranqueada', modo: 'TFT', categoria: 'ranqueada' },
    { id: 1160, nome: 'TFT Duplas Dinâmicas', modo: 'TFT', categoria: 'normal' },
    { id: 870, nome: 'Introdução', descricao: 'Contra bots bem fáceis.', modo: 'CLASSIC', categoria: 'coop' },
    { id: 880, nome: 'Iniciante', descricao: 'Contra bots fáceis.', modo: 'CLASSIC', categoria: 'coop' },
    { id: 890, nome: 'Intermediário', descricao: 'Contra bots mais espertos.', modo: 'CLASSIC', categoria: 'coop' },
  ]
  const RUNAS = [{ id: 1, nome: 'Conquistador (topo)', atual: true }, { id: 2, nome: 'Eletrocutar (meio)' }, { id: 3, nome: 'Aery (suporte)' }]
  const EU = 'Invocador Teste'

  let cb = null, srv = null, timers = []
  const S = {
    privacidade: { ChatChannelVisibility: 2, HidePlayerNames: false, ShowSummonerNames: 2, ShowSummonerNamesInScoreboard: false, HideEnemySummonerEmotes: false },
    fila: 430, personalizada: false, membros: [], config: { aceiteAutomatico: false, fecharUxAoConectar: false, descansarNaPartida: false, voltarSalaSegundos: 0, fecharRiotAoConectar: false, manterUxFechada: false, abrirLolAoIniciar: true,
      prioridade: { ativo: false, bans: [157], picks: [103, 99, 236], segundos: 5 } }, convites: [], iconeId: 29,
    fase: 'Nenhuma', sel: null, bans: { meuTime: [], inimigo: [] },
    filtroVoz: { disponivel: true, motivo: null, voz: '', quem: 'ninguem', testando: false, vozes: ['Markus', 'Bexter', 'Tarys', 'Raghul', 'Jayra'].map(nome => ({ id: 'mock-' + nome, nome, pronta: true })) },
    voice: { naSala: false, mudo: false, sala: null, participantes: [] },
    chat: [{ id: 'c1', nome: 'Bia Mago', eu: false, texto: 'bora? já tô pronta', hora: Date.now() - 90000 }],
  }
  const emit = (tipo, dados) => cb && cb({ tipo, dados })
  const depois = (ms, fn) => timers.push(setTimeout(fn, ms))
  const limpar = () => { timers.forEach(clearTimeout); timers = [] }
  // chat da sala: ativo na sala, na fila, no aceite e na seleção (igual ao servidor)
  const chat = () => emit('chatSala', ['Lobby', 'Fila', 'PartidaEncontrada', 'SelecaoCampeoes'].includes(S.fase)
    ? { ativo: true, sala: S.fase === 'SelecaoCampeoes' ? 'selecao' : 'grupo', mensagens: S.chat.slice(-50) }
    : { ativo: false, sala: null, mensagens: [] })
  const fase = f => { S.fase = f; emit('fase', { fase: f, faseClient: 'mock' }); chat() }
  const ehArena = () => [1750, 1740].includes(Number(S.fila)) // 1740 = Arena da Bravura
  const ehBravura = () => Number(S.fila) === 1740
  const OFERTAS_BRAVURA = [103, 84, 81, 99, 143] // na Arena da Bravura o client oferece só 5 campeões
  const comBan = () => !S.personalizada && [400, 420, 440, 1750].includes(Number(S.fila)) // a Bravura (1740) não tem ban
  // skins de teste: sem imagens no modo teste, só nomes
  const NOMES_SKIN = ['Padrão', 'Noite Estrelada', 'Guardião', 'Fliperama', 'Ano Novo Lunar']
  // v2: skins com `liberada` e `cromas` (bolinhas de cor)
  const CORES = ['#d33f49', '#3f7bd3', '#46b06a', '#e0b13a']
  // &imgs=1: caminho no formato real do client (ASSETS/Characters/...), para conferir o enquadramento com a arte de verdade
  const splashReal = (id, i) => { const n = (CAMPEOES.find(c => c.id === id)?.nome || '').replace(/[^A-Za-z]/g, '')
    return `/lol-game-data/assets/ASSETS/Characters/${n}/Skins/${i ? 'Skin' + String(i).padStart(2, '0') : 'Base'}/Images/${n.toLowerCase()}_splash_uncentered_${i}.jpg` }
  // imagem do boneco com a cor (formato real); o "Croma 3" vem sem imagem de propósito
  const fotoCroma = (id, i) => `/lol-game-data/assets/ASSETS/Characters/C${id}/Skins/Skin${String(i).padStart(2, '0')}/ChromaPreview.ChromaAssetMigration.png`
  const skinsDe = id => NOMES_SKIN.slice(0, 2 + (id % 4)).map((n, i) => ({
    id: id * 1000 + i, nome: i ? n + ' ' + (CAMPEOES.find(c => c.id === id)?.nome || '') : 'Padrão',
    tile: `/lol-game-data/assets/v1/champion-tiles/${id}/${id * 1000 + i}.jpg`,
    splash: params.get('imgs') ? splashReal(id, i) : `/lol-game-data/assets/v1/champion-splashes/${id}/${id * 1000 + i}.jpg`, liberada: i !== 3,
    preview: i === 1 ? fotoCroma(id, i) : '',
    cromas: i === 1 ? CORES.map((cor, k) => ({ id: id * 1000 + 100 + k, nome: 'Croma ' + (k + 1), liberada: k !== 3, cor, preview: k === 2 ? '' : fotoCroma(id, 100 + k) })) : [],
  }))
  const eu = () => S.membros.find(m => m.souEu)
  function lobby() {
    const r = eu()
    const precisaRota = [400, 420, 440].includes(Number(S.fila)) && !S.personalizada
    emit('lobby', {
      fila: S.fila, modo: ehArena() ? 'CHERRY' : Number(S.fila) === 480 ? 'SWIFTPLAY' : 'CLASSIC', escolhas: Number(S.fila) === 480 ? S.escolhas || (S.escolhas = [{ campeaoId: CAMPEOES[0].id, rota: 'JUNGLE', f1: 4, f2: 11, skinId: CAMPEOES[0].id * 1000, perks: [] }, null]) : null, personalizada: S.personalizada, ...(S.personalizada && { nome: 'Partida de Invocador Teste', mapaId: 11, escolha: 'GAME_CFG_PICK_BLIND' }), souLider: !!r?.lider, podeConvidar: true, acesso: S.acesso || 'fechada',
      vagas: S.personalizada ? 0 : ehArena() ? 6 : 5, tamanhoTime: ehArena() ? 3 : 5, mostrarRotas: precisaRota,
      podeBuscar: !precisaRota || !!(r && r.posicao && (r.posicao2 || r.posicao === 'FILL')), ...(S.personalizada && { personalizada: true, nome: 'Sala de teste', mapaId: Number(params.get('mapa')) || 11, escolha: 'GAME_CFG_PICK_BLIND' }), membros: S.membros.map(m => ({ nivel: m.bot ? 0 : 100 + m.nome.length * 7, ...m, id: m.bot ? 'bot-' + m.nome : 'mock-' + m.nome, ...(m.bot && { nome: 'Bot' }) })), convites: S.convites || [],
      times: timesMock(),
    })
  }
  // Arena: 6 trios (vagas); personalizada: Time 1 / Time 2 / Espectadores. Mesma regra do servidor (equipes.js).
  function timesMock() {
    if (S.personalizada) return { tipo: 'lados', meuLado: eu()?.lado || '', lados: [
      { id: 'TEAM1', nome: 'Time 1 (azul)', max: 5 }, { id: 'TEAM2', nome: 'Time 2 (vermelho)', max: 5 }, { id: 'SPECTATOR', nome: 'Espectadores', max: 4 }] }
    if (!ehArena()) return null
    const n = new Map(); S.membros.forEach(m => m.equipe && n.set(m.equipe, (n.get(m.equipe) || 0) + 1))
    const inc = [...n].filter(([, q]) => q < 3).sort((a, b) => a[0] - b[0])
    return { tipo: 'equipes', quantidade: 6, vagas: 3, minhaEquipe: eu()?.equipe || 0, problemas: inc.length > 1
      ? [`Só pode haver uma equipe incompleta, e agora são ${inc.length} (${inc.map(([e, q]) => `Equipe ${e}: ${q}/3`).join(', ')}). Juntem-se nas mesmas equipes.`] : [] }
  }

  function amigos() {
    emit('amigos', [
      { nome: 'Bia Mago', puuid: 'mock-p1', status: 'chat', jogo: 'outOfGame', iconeId: 7 },
      { nome: 'Caio', puuid: 'mock-p2', status: 'chat', jogo: 'outOfGame', iconeId: 9 },
      { nome: 'Tutu', puuid: 'mock-p3', status: 'dnd', jogo: 'inGame', iconeId: 12 },
      { nome: 'Duda', puuid: 'mock-p4', status: 'mobile', jogo: '', iconeId: 3 },
      { nome: 'Rafa Jungle', puuid: 'mock-p5', status: 'away', jogo: 'outOfGame', iconeId: 5 },
      { nome: 'Leo', puuid: 'mock-p6', status: 'offline', jogo: '', iconeId: 1 },
    ])
  }
  const voice = () => emit('voice', JSON.parse(JSON.stringify(S.voice)))

  const emitPerfil = () => emit('perfil', { nome: EU, nivel: 187, iconeId: S.iconeId, ranque: {
    solo: { tier: 'GOLD', divisao: 'II', pdl: 45, vitorias: 30, derrotas: 27 }, flex: null } })
  // ícones "que você tem" no modo de teste (sem imagens: aparecem as iniciais)
  const ICONES = Array.from({ length: 180 }, (_, i) => ({ id: i < 30 ? i : 4000 + i * 7, nome: i < 30 ? 'Ícone clássico ' + i : 'Ícone de evento ' + (i - 29) }))
  function conectar() {
    emit('conexao', { status: 'conectado' })
    emitPerfil()
    emit('config', S.config)
    amigos(); voice(); emit('lobby', null); fase('Nenhuma')
  }

  function irLobby(personalizada) {
    S.personalizada = !!personalizada
    S.membros = [{ nome: EU, lider: true, posicao: '', posicao2: '', iconeId: S.iconeId, souEu: true, equipe: 1, lugar: 1, lado: 'TEAM1' },
      { nome: 'Bia Mago', posicao: 'TOP', posicao2: 'MIDDLE', iconeId: 7, equipe: 1, lugar: 2, lado: 'TEAM2' }]
    // Arena: a sala pode ter mais gente que a equipe da partida; aqui de propósito em 3 equipes incompletas
    if (ehArena() && !personalizada) S.membros.push({ nome: 'Caio', iconeId: 9, equipe: 2, lugar: 1 }, { nome: 'Rafa Jungle', iconeId: 5, equipe: 3, lugar: 1 }, { nome: 'Duda', iconeId: 3, equipe: 3, lugar: 2 })
    if (personalizada) S.membros.push({ nome: 'Bot', bot: true, lado: 'TEAM2', campeaoId: CAMPEOES[0].id, dificuldade: 'RSINTERMEDIATE', rota: '' })
    lobby(); fase('Lobby')
  }
  function irFila() {
    fase('Fila'); emit('fila', { tempoSegundos: 0, estimativaSegundos: 95 })
    depois(5000, irPartida)
  }
  function irPartida() {
    fase('PartidaEncontrada'); emit('partidaEncontrada', { segundosRestantes: 10, aceitou: false, recusou: false })
    if (S.config.aceiteAutomatico) depois(1000, aceitar)
    depois(10500, () => { if (S.fase === 'PartidaEncontrada') { limpar(); irFila() } })
  }
  function aceitar() {
    emit('partidaEncontrada', { segundosRestantes: 8, aceitou: true, recusou: false })
    depois(2000, () => { novaSelecao(); comBan() ? passo('ban', true) : passo('pick', true) })
  }
  function novaSelecao() {
    S.aram = null
    S.trocas = null // trocas com aliados: {slot: {campeao|ordem|rota: {id, estado, desde?}}}
    S.sel = { campeaoId: 0, intencao: 0, feitico1: 4, feitico2: 14, confirmado: false, fase: 'pick', minhaVez: false, skinId: 0, banIntencaoId: 0 }
    S.bans = { meuTime: [], inimigo: [] }
  }
  // v2: campos comuns a toda seleção (tempo, ação atual, regras) + evento selecaoGrade
  const GRATIS = new Set([22, 89, 117])   // grátis da semana (não "tem")
  const NAO_TEM = new Set([22, 89, 117, 254])
  function extrasV2(b, usadosPorOutros, cartoes) {
    const total = b.fase === 'espera' ? 10 : 30
    const todosBans = new Set([...S.bans.meuTime, ...S.bans.inimigo])
    emit('selecaoGrade', CAMPEOES.map(c => ({
      // v6: na Arena da Bravura, quem não está entre os 5 oferecidos vem escolhivel: false e desativado: true
      id: c.id, nome: c.nome, icone: c.icone, tem: !NAO_TEM.has(c.id), gratis: GRATIS.has(c.id),
      escolhivel: !ehBravura() || OFERTAS_BRAVURA.includes(c.id), desativado: ehBravura() && !OFERTAS_BRAVURA.includes(c.id),
      banido: todosBans.has(c.id), escolhidoPorOutro: usadosPorOutros.has(c.id),
      intencaoAliado: cartoes.some(j => j.meuTime && !j.souEu && j.intencao && j.campeaoId === c.id),
      intencaoBanAliado: cartoes.some(j => j.meuTime && !j.souEu && j.banIntencaoId === c.id),
      maestria: 0, rotas: [],
    })))
    return {
      tempo: { segundos: total, total, infinito: false },
      acaoAtual: b.minhaVez ? { tipo: b.fase, campeaoId: b.fase === 'ban' ? b.banIntencaoId : b.campeaoId } : null,
      regras: { temBan: !ehBravura(), listaRestrita: ehBravura(), banSimultaneo: ehArena(), pickSimultaneo: false, permiteSkin: true, permiteDuplicados: false,
        permiteAleatorio: true, rerolls: null, banco: null, personalizada: S.personalizada, bravura: ehArena() },
      destaques: ehBravura() ? [103, 143] : ehArena() ? [103, 1, 236, 143] : [],   // "com bigorna"
      auto: b.auto || null,                             // contagem da lista de prioridade
      penalidadeDodgeSegundos: S.dodges ? 1800 : 300,   // 1º dodge do dia: 5 min; depois, 30 min
      jogadores: cartoes,
    }
  }
  const cartao = (o) => ({ slot: 0, nome: '', souEu: false, meuTime: true, posicao: '', campeaoId: 0, campeaoNome: '', skinId: 0,
    splash: o.campeaoId > 0 ? `/lol-game-data/assets/v1/champion-splashes/${o.campeaoId}/${o.campeaoId * 1000}.jpg` : '',
    banIntencaoId: 0, agindoAgora: false, acao: '', intencao: false, terminou: false, autofill: false, ...o })
  // Arena 3x6: minha equipe (trio) + 5 outras equipes de 3
  function emitSelArena() {
    const b = S.sel
    const outras = [[86, 0, 222], [0, 51, 0], [25, 0, 0], [0, 0, 0], [7, 89, 0]]
    const intencoes = [[0, 32, 0], [117, 0, 0], [0, 245, 0], [0, 0, 0], [0, 0, 145]]
    const usados = new Set([...S.bans.meuTime, ...S.bans.inimigo, 266, ...outras.flat()].filter(Boolean))
    const livres = CAMPEOES.map(c => c.id).filter(id => !usados.has(id) && !NAO_TEM.has(id) || GRATIS.has(id) && !usados.has(id))
    const agindo = b.fase !== 'espera'
    const cartoes = [
      cartao({ slot: 0, nome: EU, souEu: true, campeaoId: b.campeaoId, intencao: !b.confirmado && !!b.campeaoId, terminou: b.confirmado,
        skinId: b.skinId, banIntencaoId: b.fase === 'ban' ? b.banIntencaoId : 0, agindoAgora: b.minhaVez, acao: b.minhaVez ? b.fase : '' }),
      cartao({ slot: 1, nome: 'Bia Mago', campeaoId: 266, terminou: true }),
      cartao({ slot: 2, nome: 'Caio', campeaoId: 81, intencao: true, agindoAgora: agindo, acao: b.fase === 'ban' ? 'ban' : 'pick',
        banIntencaoId: b.fase === 'ban' ? 157 : 0 }),
    ]
    // Arena da Bravura: o client manda as 18 pessoas como "meu time" (como na gravação real); o trio é 15, 16 e 17
    const brava = ehBravura()
    const cartoesB = brava ? [
      ...Array.from({ length: 15 }, (_, i) => cartao({ slot: i, meuTime: false })),
      cartao({ slot: 15, nome: 'Bia Mago', campeaoId: 236, terminou: true }),
      cartao({ slot: 16, nome: 'Caio', campeaoId: 0, bravura: true, terminou: true }), // v6: -3 vira 0 + bravura
      cartao({ ...cartoes[0], slot: 17, ...(b.bravura ? { campeaoId: 0, bravura: true, intencao: false } : {}) }),
    ] : cartoes
    emit('selecao', {
      ...extrasV2(b, new Set([266, ...outras.flat()].filter(Boolean)), cartoesB),
      ...(brava ? { temBravura: true, tamanhoEquipe: 3, campeoesDisponiveis: OFERTAS_BRAVURA, campeoesBaniveis: [],
        bravura: { disponivel: !b.confirmado, escolhida: !!b.bravura } } : {}),
      fila: S.fila, modo: 'CHERRY', fase: b.fase, etapaClient: b.fase === 'espera' ? 'FINALIZATION' : 'BAN_PICK', minhaVez: b.minhaVez,
      segundos: b.fase === 'espera' ? 10 : 30,
      meuTime: [
        { nome: EU, campeaoId: b.confirmado ? b.campeaoId : 0, intencaoId: b.confirmado ? 0 : b.campeaoId, souEu: true },
        { nome: 'Bia Mago', campeaoId: 266, intencaoId: 0 },
        { nome: 'Caio', campeaoId: 0, intencaoId: 81 },
      ],
      outrasEquipes: outras.map((eq, i) => ({ id: i + 2, jogadores: eq.map((c, j) => ({ campeaoId: c, intencaoId: c ? 0 : intencoes[i][j] })) })),
      bans: S.bans,
      minhaSelecao: { campeaoId: b.campeaoId, feitico1: 0, feitico2: 0, confirmado: b.confirmado, skinId: b.skinId },
      temFeiticos: false, temRunas: false,
      ...(brava ? {} : { campeoesDisponiveis: livres, campeoesBaniveis: livres }),
      podeTrocarCampeao: !b.confirmado,
    })
  }
  // Trocas com aliados (cenários trocas, trocasOrdem, trocasAram). S.trocas: {slot: {tipo: {id, estado, desde}}}
  let timeMock = []
  function comTrocas(lista) {
    timeMock = lista
    return lista.map(m => ({ ...m, trocas: m.souEu ? {} : Object.fromEntries(Object.entries(S.trocas?.[m.slot] || {}).map(([t, x]) => [t, { id: x.id, estado: x.estado }])) }))
  }
  function pedidosTrocaMock() {
    const r = []
    for (const [slot, ts] of Object.entries(S.trocas || {})) {
      const m = timeMock.find(x => x.slot === Number(slot)) || {}
      for (const [tipo, x] of Object.entries(ts)) {
        if (x.estado !== 'RECEIVED' && x.estado !== 'SENT') continue
        r.push({ tipo, id: x.id, slot: Number(slot), recebido: x.estado === 'RECEIVED', desde: x.desde || Date.now(),
          nome: m.nome || '', posicao: m.posicao || '', campeaoId: m.campeaoId || 0 })
      }
    }
    return r
  }
  function acharTroca(tipo, id) {
    for (const [slot, ts] of Object.entries(S.trocas || {})) if (ts[tipo]?.id === id) return { slot: Number(slot), t: ts[tipo] }
    return null
  }
  // aliado (slot) com um mapa de tipos → estado; id = 100 + slot*10 + n
  function montarTrocas(def) {
    const ids = { campeao: 1, ordem: 2, rota: 3 }
    S.trocas = {}
    for (const [slot, tipos] of Object.entries(def)) {
      S.trocas[slot] = {}
      for (const [tipo, estado] of Object.entries(tipos)) S.trocas[slot][tipo] = { id: 100 + Number(slot) * 10 + ids[tipo], estado, desde: Date.now() - 4000 }
    }
  }

  function emitSel() {
    if (ehArena()) return emitSelArena()
    const b = S.sel
    const usados = new Set([...S.bans.meuTime, ...S.bans.inimigo, 266, 412, 99])
    const cartoes = [
      cartao({ slot: 0, nome: 'Bia Mago', posicao: 'TOP', campeaoId: 266, terminou: true }),
      cartao({ slot: 1, nome: 'Rafa Jungle', posicao: 'JUNGLE', campeaoId: 64, intencao: true }),
      cartao({ slot: 2, nome: EU, posicao: 'MIDDLE', souEu: true, campeaoId: b.campeaoId, intencao: !b.confirmado && !!b.campeaoId,
        terminou: b.confirmado, skinId: b.skinId, banIntencaoId: b.fase === 'ban' ? b.banIntencaoId : 0, agindoAgora: b.minhaVez, acao: b.minhaVez ? b.fase : '' }),
      cartao({ slot: 3, nome: 'Caio', posicao: 'BOTTOM' }),
      cartao({ slot: 4, nome: 'Tutu', posicao: 'UTILITY', campeaoId: 412, terminou: true }),
    ]
    emit('selecao', {
      ...extrasV2(b, new Set([266, 412, 99]), cartoes),
      fila: S.fila, modo: 'CLASSIC',
      fase: b.fase, etapaClient: b.fase === 'espera' ? 'FINALIZATION' : 'BAN_PICK', minhaVez: b.minhaVez,
      segundos: b.fase === 'espera' ? 10 : 30,
      meuTime: comTrocas([
        { slot: 0, nome: 'Bia Mago', posicao: 'TOP', campeaoId: 266, intencaoId: 0 },
        { slot: 1, nome: 'Rafa Jungle', posicao: 'JUNGLE', campeaoId: 0, intencaoId: 64 },
        { slot: 2, nome: EU, posicao: 'MIDDLE', campeaoId: b.confirmado ? b.campeaoId : 0, intencaoId: b.confirmado ? 0 : b.campeaoId, souEu: true },
        { slot: 3, nome: 'Caio', posicao: 'BOTTOM', campeaoId: 0, intencaoId: 0 },
        { slot: 4, nome: 'Tutu', posicao: 'UTILITY', campeaoId: 412, intencaoId: 0 },
      ]),
      pedidosTroca: pedidosTrocaMock(),
      timeInimigo: [{ campeaoId: 99 }, { campeaoId: 0 }, { campeaoId: 0 }, { campeaoId: 0 }, { campeaoId: 0 }],
      bans: S.bans,
      minhaSelecao: { campeaoId: b.campeaoId, feitico1: b.feitico1, feitico2: b.feitico2, confirmado: b.confirmado, skinId: b.skinId },
      campeoesDisponiveis: CAMPEOES.map(c => c.id).filter(id => !usados.has(id)),
      campeoesBaniveis: CAMPEOES.map(c => c.id).filter(id => !usados.has(id)),
      podeTrocarCampeao: !b.confirmado,
      ...(S.aram ? aramExtras(b) : {}),
    })
  }
  // ARAM / ARAM Desordem (pedido 19/12): 2 cartas para escolher e o banco do time
  function aramExtras(b) {
    const r = { temBan: false, listaRestrita: true, banSimultaneo: false, pickSimultaneo: true, permiteSkin: true, permiteDuplicados: false,
      aram: true, permiteAleatorio: false, rerolls: S.aram === 'desordem' ? null : 1, banco: S.aramBanco, personalizada: false, podeSair: false }
    return { regras: r, modo: S.aram === 'desordem' ? 'KIWI' : 'ARAM', subconjunto: S.aramCartas, temRunas: S.aram !== 'desordem', temFeiticos: true,
      tempo: { segundos: 52, total: 60, infinito: false } }
  }
  let timerAuto = null
  function passo(f, minhaVez) {
    S.sel.fase = f; S.sel.minhaVez = minhaVez
    S.sel.auto = null; clearTimeout(timerAuto)
    if (S.fase !== 'SelecaoCampeoes') fase('SelecaoCampeoes')
    // lista de prioridade: na sua vez, marca o 1º livre e trava depois da contagem (dá para cancelar)
    const p = S.config.prioridade
    if (minhaVez && p?.ativo && (f === 'ban' || f === 'pick')) {
      const fora = new Set([...S.bans.meuTime, ...S.bans.inimigo, 266, 412, 99, 86, 222, 51, 25, 7, 89])
      // -3 = Bravura: só vale na Arena da Bravura; nas outras filas é pulada. Na Bravura, só os 5 oferecidos contam.
      const pode = x => x === -3 ? ehBravura() : !fora.has(x) && (!ehBravura() || OFERTAS_BRAVURA.includes(x))
      const id = (f === 'ban' ? p.bans : p.picks).find(pode)
      if (id) {
        S.sel.auto = { tipo: f, campeaoId: id, segundos: p.segundos || 5 }
        if (id === -3) { /* bravura: só trava no fim da contagem */ }
        else if (f === 'pick') { S.sel.campeaoId = id; S.sel.skinId = id * 1000 } else S.sel.banIntencaoId = id
        timerAuto = setTimeout(() => {
          if (!S.sel.auto) return
          S.sel.auto = null
          if (id === -3) ACOES['/api/selecao/bravura']({ confirmar: true })
          else if (f === 'ban') ACOES['/api/selecao/banir']({ campeaoId: id }); else ACOES['/api/selecao/confirmar']()
        }, (p.segundos || 5) * 1000)
      }
    }
    emitSel()
  }
  // ---- pós-jogo de teste: estatísticas de todos (números inventados, mas com cara de partida real) ----
  const ITENS = ['Lâmina do Rei', 'Chama Sombria', 'Botas', 'Égide', 'Capuz da Morte', 'Gume do Infinito', 'Coração de Aço', 'Ampulheta', 'Hidra', 'Mandato']
  const AUMENTOS = ['Mestre da Fúria', 'Escudo Quântico', 'Vampirismo', 'Celeridade', 'Dança das Lâminas', 'Gigantismo']
  const NOMES = ['Bia Mago', 'Caio', 'Tutu', 'Duda', 'Rafa Jungle', 'Leo', 'Nina', 'Gui', 'Mel', 'Teo', 'Lia', 'Davi', 'Ana', 'Rui', 'Bel', 'Igor', 'Malu']
  function partidaTeste({ gameId, arena, vitoria, colocacao, campeaoId, semente = 7, data = new Date().toISOString() }) {
    let s = semente
    const rnd = (a, b) => { s = (s * 9301 + 49297) % 233280; return a + Math.floor((s / 233280) * (b - a + 1)) }
    const ids = CAMPEOES.map(c => c.id)
    const usados = new Set([campeaoId])
    const outroCamp = () => { let id; do id = ids[rnd(0, ids.length - 1)]; while (usados.has(id)); usados.add(id); return id }
    let nomeI = 0
    const jogador = (eu, forte) => ({
      puuid: eu ? '' : 'mock-p' + (nomeI % NOMES.length + 1), nome: eu ? EU : NOMES[nomeI++ % NOMES.length], souEu: !!eu, campeaoId: eu ? campeaoId : outroCamp(), nivel: arena ? rnd(14, 18) : rnd(11, 18),
      abates: rnd(1, 9) + forte, mortes: rnd(1, 8), assistencias: rnd(2, 14),
      danoCampeoes: rnd(8, 30) * 1000 + rnd(0, 999) + forte * 4000, danoRecebido: rnd(10, 35) * 1000 + rnd(0, 999),
      danoMitigado: rnd(5, 40) * 1000 + rnd(0, 999), cura: rnd(0, 12) * 1000 + rnd(0, 999), escudos: rnd(0, 4) * 1000 + rnd(0, 999),
      ouro: rnd(8, 16) * 1000 + rnd(0, 999), farm: arena ? null : rnd(20, 240),
      itens: Array.from({ length: 6 }, (_, i) => i < rnd(3, 6) ? { id: 3000 + rnd(1, 99), nome: ITENS[rnd(0, ITENS.length - 1)] } : 0),
      aumentos: arena ? Array.from({ length: rnd(3, 4) }, () => ({ id: rnd(1, 200), nome: AUMENTOS[rnd(0, AUMENTOS.length - 1)] })) : [],
    })
    let times
    if (arena) {
      // Arena 3x6: 6 trios, colocação de 1 a 6; o seu trio fica na colocação pedida
      times = Array.from({ length: 6 }, (_, i) => {
        const col = i + 1, meu = col === colocacao
        return { id: col, nome: NOMES_EQUIPE[(col + semente) % NOMES_EQUIPE.length], colocacao: col, vitoria: col === 1, rodadasVencidas: Math.max(0, 9 - col * 2 + rnd(0, 1)),
          jogadores: Array.from({ length: 3 }, (_, k) => jogador(meu && k === 0, Math.max(0, 4 - col))) }
      })
    } else {
      times = [100, 200].map(id => {
        const meu = id === 100
        const venceu = meu ? vitoria : !vitoria
        return { id, vitoria: venceu, jogadores: Array.from({ length: 5 }, (_, k) => jogador(meu && k === 2, venceu ? 2 : 0)) }
      })
    }
    const eu = times.flatMap(t => t.jogadores).find(j => j.souEu)
    return { gameId, modo: arena ? 'CHERRY' : 'CLASSIC', fila: arena ? 1750 : 430, data, duracaoSegundos: arena ? 1104 : 1937,
      vitoria: arena ? colocacao === 1 : vitoria, colocacao: arena ? colocacao : null, campeaoId,
      abates: eu.abates, mortes: eu.mortes, assistencias: eu.assistencias, itens: eu.itens, times }
  }
  const horasAtras = h => new Date(Date.now() - h * 3600000).toISOString()
  // Passe de batalha. &passe=vazio, falha (não carrega) ou erro (resgate recusado)
  const PASSES = (() => {
    const premio = (nome, estado, pago = false) => ({ nome, descricao: '', imagem: '', pago, estado })
    const daqui = dias => new Date(Date.now() + dias * 86400000).toISOString()
    const nomes = ['3 Orbes do evento', 'Ícone do evento', '750 Essências Azuis', 'Emote Poro', 'Baú Hextec', '25 Essências Laranja']
    return { incompleto: false, prontas: 3, passes: [
      { id: 'a', nome: 'Temporada de teste', nivel: 9, totalNiveis: 24, xp: 320, xpNivel: 500, fim: daqui(13.5), fimProgresso: daqui(12), comprado: false, temPago: true, prontas: 3, escolhas: 0,
        niveis: Array.from({ length: 24 }, (_, i) => ({ nivel: String(i + 1), extra: false, premios: [premio(nomes[i % 6], i % 2 ? (i < 4 ? 'resgatada' : i < 9 ? 'pronta' : 'futura') : i === 8 ? 'pronta' : 'bloqueada', !(i % 2) && i !== 8)] })) },
      { id: 'b', nome: 'Jornada de teste', nivel: 2, totalNiveis: 3, xp: 10, xpNivel: 100, fim: daqui(0.3), fimProgresso: null, comprado: false, temPago: false, prontas: 1, escolhas: 1,
        niveis: [{ nivel: '1', extra: false, premios: [premio('Emote', 'resgatada')] }, { nivel: '2', extra: false, premios: [premio('Skin A', 'escolha'), premio('Skin B', 'escolha')] }, { nivel: '3', extra: false, premios: [premio('Título', 'futura')] }] },
    ] }
  })()
  const HISTORICO = [
    { gameId: 'h1', arena: true, colocacao: 2, campeaoId: 103, semente: 11, data: horasAtras(1) },
    { gameId: 'h2', arena: false, vitoria: true, campeaoId: 99, semente: 23, data: horasAtras(3) },
    { gameId: 'h3', arena: true, colocacao: 5, campeaoId: 157, semente: 5, data: horasAtras(20) },
    { gameId: 'h4', arena: false, vitoria: false, campeaoId: 236, semente: 42, data: horasAtras(30) },
    { gameId: 'h5', arena: true, colocacao: 1, campeaoId: 84, semente: 9, data: horasAtras(52) },
  ]
  // nomes de equipe de teste (o client manda os dele em times[].nome)
  var NOMES_EQUIPE = ['Lobos', 'Corujas', 'Tubarões', 'Raposas', 'Ursos', 'Falcões', 'Lontras', 'Tigres']
  // Arena: eliminado cedo, a partida segue para os outros. Primeiro só a colocação; depois de 6 s, tudo.
  function fimEsperando() {
    limpar(); fase('FimDeJogo')
    emit('fimDeJogo', { aguardando: true, gameId: 'agora', modo: 'CHERRY', fila: S.fila, colocacao: 3, campeaoId: 103, times: [], mensagem: 'Esperando a partida acabar' })
    depois(6000, () => emit('fimDeJogo', partidaTeste({ gameId: 'agora', arena: true, colocacao: 3, campeaoId: 103, semente: 8 })))
  }
  function fim(vitoria, comHonra = false) {
    limpar()
    const partida = partidaTeste({ gameId: 'agora', arena: ehArena(), vitoria, colocacao: vitoria ? 1 : 4, campeaoId: S.sel?.campeaoId || 103, semente: vitoria ? 3 : 8 })
    S.honra = comHonra ? { gameId: partida.gameId, restantes: 2, jogadores: partida.times.flatMap(t =>
      t.jogadores.filter(j => !j.souEu).map(j => ({ nome: j.nome, campeaoId: j.campeaoId, puuid: 'teste-' + j.campeaoId, aliado: t.jogadores.some(x => x.souEu) }))) } : null
    fase('FimDeJogo')
    emit('fimDeJogo', partida)
    const seg = S.config.voltarSalaSegundos
    clearTimeout(timerVolta)
    if (seg) { emit('voltaSala', { ate: Date.now() + seg * 1000 }); timerVolta = setTimeout(() => ACOES['/api/fim/voltar']({ jogarNovamente: true }), seg * 1000) }
  }
  let timerVolta = null
  // fila bloqueada (dodge etc.): avisa a UI e libera sozinho no fim
  let timerPen = null
  function penalidade(seg, motivo) {
    S.penalidadeAte = Date.now() + seg * 1000
    emit('penalidade', { segundosRestantes: seg, motivo, fila: S.fila })
    clearTimeout(timerPen)
    timerPen = setTimeout(() => { S.penalidadeAte = 0; emit('penalidade', null) }, seg * 1000)
  }
  const erro = (msg, status) => { const e = new Error(msg); e.status = status; throw e }

  // Ações (POST)
  const ACOES = {
    '/api/novidades': b => (b.id === 'skins' ? { titulo: '', sobre: '', texto: '', arte: '', botoes: [], skins: ['Skin de teste A', 'Skin de teste B', 'Skin de teste C'].map((nome, i) => ({ tipo: 'CHAMPION_SKIN', id: 900 + i, nome, imagem: '', rp: 1350, ea: null, antes: i ? null : 1820, tem: i === 2 })) }
      : { titulo: 'Ranqueadas', sobre: 'Temporada de teste', texto: 'Texto de teste da novidade, com uma ou duas frases como as do LoL.', arte: '', botoes: [{ tipo: 'jogar', fila: 420, nome: 'Jogar ranqueadas' }, { tipo: 'santuario', nome: 'Santuário' }, { tipo: 'site', url: 'https://www.leagueoflegends.com/', nome: 'Saiba mais' }], skins: [] }),
    '/api/abrir-site': () => {},
    '/api/clash/vencedores': b => ({ copas: [{ id: 2, nome: 'Copa Dois · Dia 2', fim: Date.now() - 9e8 }, { id: 1, nome: 'Copa Um · Dia 1', fim: Date.now() - 4e9 }], copa: b.id || 2, total: 140, times: Array.from({ length: 140 }, (_, i) => ({ nome: 'Time de teste ' + (i + 1), sigla: 'T' + i, tier: 1 + i % 4, logo: i, tempo: 900 + i * 7 })) }),
    '/api/espolios/chances': () => ({ niveis: [{ nome: 'S', chance: 0.5, premios: 1 }, { nome: 'A', chance: 10, premios: 13 }, { nome: 'B', chance: 89.5, premios: 745 }], moeda: 'Emblema de teste', garantiaS: 40, garantiaA: 10, feitas: 12 }),
    '/api/sua-loja/revelar': () => { S.revelada = true },
    '/api/sua-loja/comprar': b => { if (b.confirmar !== true) erro('Confirme a compra na tela.') },
    '/api/colecao/salvarArsenal': () => {},
    '/api/config-lol': () => {}, '/api/config-lol/microfone': () => {}, '/api/config-lol/atalhos': b => { if (b.tecla === '[q]') erro('Essa tecla já é de "Habilidade 1 (Q)". Mude aquele primeiro.', 409) },
    '/api/config-lol/restaurar': () => window.ApiMock.get('/api/config-lol'),
    '/api/lobby/torneio': b => { if (b.codigo.length < 6) erro('Código de torneio inválido.') },
    '/api/lobby/posicoes': () => {},
    '/api/logs': b => ({ ligado: (S.logs = b.ligado === true) }),
    '/api/logs/abrir-pasta': () => {},
    '/api/client/iniciar-com-windows': b => ({ ligado: (S.comWindows = b.ligado === true) }),
    '/api/lobby/modo': b => { S.fila = b.filaId; irLobby(false) },
    '/api/lobby/criar': b => { S.fila = b.filaId; irLobby(false) },
    '/api/lobby/personalizada': b => {
      // validação parecida com a do servidor (só para o teste mostrar erros)
      if (b.mapa !== undefined) {
        const m = OPCOES_SALA.mapas.find(x => x.id === b.mapa)
        if (!m) erro('Mapa inválido.')
        if (b.mapa !== 'treino' && !m.escolhas.some(e => e.id === b.escolha)) erro('Esse tipo de escolha não existe nesse mapa.')
        if (!(Number.isInteger(b.tamanho) && b.tamanho >= 1 && b.tamanho <= 5)) erro('Tamanho do time deve ser de 1 a 5.')
        if ([...String(b.nome || '')].length > 30) erro('Nome da sala muito longo (máximo 30 letras).')
        if ([...String(b.senha || '')].length > 20) erro('Senha muito longa (máximo 20 letras).')
      }
      S.salaPersonalizada = b; S.fila = 'Personalizada'; irLobby(true)
    },
    '/api/lobby/sair': () => { emit('lobby', null); fase('Nenhuma') },
    '/api/lobby/escolhas': b => { const { indice, paginaId, ...v } = b; S.escolhas[indice] = { ...v, perks: [] }; lobby() },
    '/api/lobby/rotas': b => { Object.assign(eu(), { posicao: b.primaria, posicao2: b.secundaria }); lobby() },
    '/api/lobby/equipe': b => {
      const e = eu()
      if (b.lado) e.lado = b.lado
      else { // vaga ocupada = troca
        const o = S.membros.find(m => m !== e && m.equipe === b.equipe && m.lugar === b.lugar)
        if (o) Object.assign(o, { equipe: e.equipe, lugar: e.lugar })
        Object.assign(e, { equipe: b.equipe, lugar: b.lugar })
      }
      lobby()
    },
    '/api/fila/entrar': () => {
      if (S.penalidadeAte > Date.now() && !S.personalizada) erro('A fila está bloqueada por mais ' + Math.ceil((S.penalidadeAte - Date.now()) / 60000) + ' min', 409)
      if (comBan() && !ehArena() && !(eu().posicao === 'FILL' || (eu().posicao && eu().posicao2))) erro('Escolha suas duas rotas primeiro', 409) // "Qualquer" (preencher) vale sozinho
      if (S.personalizada) { aceitar(); return }
      irFila()
    },
    '/api/fila/sair': () => { limpar(); fase('Lobby') },
    '/api/partida/aceitar': () => aceitar(),
    '/api/partida/recusar': () => { emit('partidaEncontrada', { segundosRestantes: 5, aceitou: false, recusou: true }); limpar(); depois(1500, () => fase('Lobby')) },
    '/api/selecao/banir': b => {
      if (!(S.sel.fase === 'ban' && S.sel.minhaVez)) erro('Não é sua vez de banir', 409)
      S.bans = ehArena() ? { meuTime: [b.campeaoId, 157, 238], inimigo: [64, 11, 21, 55, 104, 3] } : { meuTime: [b.campeaoId, 157], inimigo: [238, 64] }
      passo('ban', false)
      depois(1500, () => passo('pick', false))
      depois(3500, () => passo('pick', true))
    },
    '/api/selecao/intencao-ban': b => {
      if (!(S.sel.fase === 'ban' && S.sel.minhaVez)) erro('Não é sua vez de banir', 409)
      S.sel.banIntencaoId = b.campeaoId; emitSel()
    },
    '/api/selecao/escolher': b => { S.sel.campeaoId = b.campeaoId; S.sel.skinId = b.campeaoId * 1000; emitSel() },
    '/api/selecao/aleatorio': () => {
      const pode = CAMPEOES.map(c => c.id).filter(id => ![...S.bans.meuTime, ...S.bans.inimigo, 266, 412, 99].includes(id) && (!NAO_TEM.has(id) || GRATIS.has(id)))
      const id = pode[Math.floor(Math.random() * pode.length)]
      S.sel.campeaoId = id; S.sel.skinId = id * 1000; emitSel()
      return { ok: true, campeaoId: id }
    },
    '/api/selecao/dodge': b => {
      if (b.confirmar !== true) erro('Faltou confirmar a saída', 400)
      if (S.fase !== 'SelecaoCampeoes') erro('Você não está numa seleção de campeões', 409)
      limpar(); clearTimeout(timerAuto)
      penalidade(S.dodges ? 1800 : 300, 'dodge')
      S.dodges = (S.dodges || 0) + 1
      emit('selecao', null); lobby(); fase('Lobby')
    },
    '/api/selecao/auto/cancelar': () => { S.sel.auto = null; clearTimeout(timerAuto); emitSel() },
    '/api/selecao/bravura': (b = {}) => {
      if (!ehArena()) erro('Bravura só existe na Arena', 409)
      if (S.sel.confirmado) erro('Você já travou o campeão', 409)
      // Arena da Bravura: o client marca o campeão -3 ("surpresa"); nas outras, sorteia um
      if (ehBravura() && b.confirmar !== true) erro('Faltou confirmar a Bravura', 400)
      const r = ehBravura() ? (S.sel.campeaoId = 0, S.sel.skinId = 0, S.sel.bravura = true, { ok: true }) : ACOES['/api/selecao/aleatorio']()
      S.sel.auto = null; clearTimeout(timerAuto)
      S.sel.confirmado = true; passo('espera', false); depois(4000, () => fase('EmJogo'))
      return r
    },
    // perfis de teste: Tutu é privado; Duda falha sempre; Leo não tem elo, maestria nem partida; o histórico dos outros demora
    '/api/perfil/ver': b => {
      const n = Number(String(b.puuid || '').replace('mock-p', '')), nome = b.puuid ? NOMES[n - 1] : EU
      if (!nome || nome === 'Duda') throw new Error('Não consegui carregar o perfil agora.')
      const base = { eu: !b.puuid, privado: nome === 'Tutu', nome: b.puuid ? nome + '#BR1' : nome, nivel: b.puuid ? 40 + n * 13 : 187, iconeId: b.puuid ? n : S.iconeId }
      if (base.privado) return base
      const novo = nome === 'Leo'
      return { ...base, fundo: CAMPEOES[(n || 1) + 2].id * 1000, maestriaTotal: 380 + n * 17, ...(base.eu && { honra: { nivel: 3, etapa: 0 } }), ranque: { solo: novo ? null : { tier: 'GOLD', divisao: 'II', pdl: 45, vitorias: 30, derrotas: 27 }, flex: null },
        maestrias: novo ? [] : CAMPEOES.slice(n || 0, (n || 0) + 6).map((c, i) => ({ campeaoId: c.id, nivel: 32 - i * 4, pontos: 412345 - i * 61234 })) }
    },
    '/api/replays/situacao': () => ({ estado: 'download', progresso: 0 }),
    '/api/replays/baixar': () => ({ estado: 'watch', progresso: 100 }),
    '/api/replays/assistir': () => ({ estado: 'watch', progresso: 100 }),
    '/api/destaques/mostrar': () => ({ ok: true }),
    '/api/tft/visual': b => ({ chave: b.tipo, nome: b.tipo, itens: ['Pinguim', 'Pengu Noel', 'Choncc', 'Bicho-da-seda', 'Featherknight'].map((nome, i) => ({ id: i + 1, nome, nivel: 3, imagem: '', sel: i === (S.tftSel?.[b.tipo] ?? 0) })) }),
    '/api/tft/visual/escolher': b => { (S.tftSel ||= {})[b.tipo] = b.id - 1; return { ok: true } },
    '/api/loja/aba': b => ({ total: 3, mais: false, banner: b?.parte === 'destaques' ? [{ tipo: 'CHAMPION_SKIN', id: 1, nome: 'Skin de teste', rp: 975, antes: 1350, desconto: 27, fim: Date.now() + 3e8, arte: '' }, { tipo: 'CHAMPION_SKIN', id: 2, nome: 'Outra skin', rp: 1350, arte: '' }] : undefined, itens: [
        { tipo: 'CHAMPION_SKIN', id: 1, nome: 'Nami Inverno Mágico', imagem: '', rp: 1350, ea: null, antes: null, desconto: 0, fim: 0, tem: false },
        { tipo: 'BUNDLES', id: 2, nome: 'Pacote Croma Yorick Noel', imagem: '', rp: 2795, ea: null, antes: 3670, desconto: 24, fim: Date.now() + 28 * 86400000, tem: false },
        { tipo: 'CHAMPION_SKIN', id: 3, nome: 'Urfwick', imagem: '', rp: null, ea: 150000, antes: null, desconto: 0, fim: Date.now() + 5 * 86400000, tem: true }] }),
    '/api/loja/comprar': () => { throw new Error('No modo de teste nada é comprado.') },
    '/api/colecao/lista': b => Array.from({ length: 180 }, (_, i) => ({ id: i + 1, nome: b.tipo + ' ' + (i + 1), imagem: '', tem: i < 150, data: i < 150 ? (2026 - Math.floor(i / 60)) + '0101T000000.000Z' : '', raridade: b.tipo === 'skins' ? ['Epic', 'Legendary', ''][i % 3] : '',
      ...(b.tipo === 'skins' && { id: (CAMPEOES[i % 9].id * 1000) + 1 + Math.floor(i / 9), lancado: Date.UTC(2026 - (i % 4), 0, 1 + i % 27) / 1000, conjunto: ['Curtindo o Verão', 'Florescer Espiritual', 'PROJETO', ''][i % 4], universo: ['Verão', 'Florescer', 'Futuro', ''][i % 4] }) })),
    '/api/colecao/skins': b =>['Original', 'Noite Estrelada', 'Guardião'].map((nome, i) => ({ id: b.campeaoId * 1000 + i, nome, tem: i < 2, imagem: '', arte: '',
      cromas: i === 1 ? ['Rubi', 'Safira', 'Esmeralda'].map((c, j) => ({ id: b.campeaoId * 1000 + 10 + j, nome: c, tem: j === 0, imagem: '', cor: '#e5484d' })) : [] })),
    '/api/perfil/historico': async b => {
      if (b.puuid) await new Promise(r => setTimeout(r, 1500))
      return b.puuid === 'mock-p6' ? [] : window.ApiMock.get('/api/historico')
    },
    '/api/perfil/icone': b => { S.iconeId = b.iconeId; emitPerfil() },
    '/api/passe/resgatar': () => {
      if (params.get('passe') === 'erro') erro('O LoL não confirmou o resgate. Confira no client completo.', 409)
      const resgatadas = []
      for (const p of PASSES.passes) if (!p.escolhas) { p.prontas = 0; for (const n of p.niveis) for (const x of n.premios) if (x.estado === 'pronta') { x.estado = 'resgatada'; resgatadas.push(x.nome) } }
      PASSES.prontas = 0
      return { quantidade: resgatadas.length, resgatadas, restantes: 0, passe: PASSES }
    },
    '/api/selecao/skin': b => {
      const k = skinsDe(S.sel.campeaoId).flatMap(s => [s, ...s.cromas]).find(s => s.id === b.skinId)
      if (k && k.liberada === false) erro('Você não tem essa skin.', 409)
      S.sel.skinId = b.skinId; emitSel()
    },
    '/api/selecao/confirmar': b => {
      if (!S.sel.minhaVez) erro('Ainda não é sua vez', 409)
      if (S.aram && b?.campeaoId) { // ARAM: a carta escolhida trava; a outra vai para o banco
        S.sel.campeaoId = b.campeaoId; S.aramBanco = [...S.aramBanco, ...S.aramCartas.filter(id => id !== b.campeaoId)]
      }
      if (!S.sel.campeaoId) erro('Escolha um campeão primeiro', 400)
      S.sel.confirmado = true
      if (S.config.buildAutomatica) {
        const id = S.sel.campeaoId
        emit('buildAuto', { campeaoId: id, etapa: 'buscando' })
        setTimeout(() => emit('buildAuto', { campeaoId: id, etapa: 'feito', runas: true, itens: true, feiticos: true, mensagem: '' }), 1200)
      }
      if (S.aram) { emitSel(); return }
      passo('espera', false)
      depois(4000, () => fase('EmJogo'))
    },
    '/api/selecao/banco': b => {
      if (!S.aram || !S.aramBanco.includes(b.campeaoId)) erro('Esse campeão não está no banco.', 409)
      S.aramBanco = [...S.aramBanco.filter(id => id !== b.campeaoId), S.sel.campeaoId]; S.sel.campeaoId = b.campeaoId; emitSel()
    },
    // Trocas: o mesmo que o servidor confere (estado certo para cada ação); o aliado "responde" sozinho só no mock.
    '/api/selecao/troca': b => {
      const achou = acharTroca(b.tipo, b.id)
      const precisa = { pedir: 'AVAILABLE', aceitar: 'RECEIVED', recusar: 'RECEIVED', cancelar: 'SENT' }[b.acao]
      if (!achou || !precisa) erro('Esse pedido de troca não existe mais.', 409)
      if (achou.t.estado !== precisa) erro(b.acao === 'pedir' ? 'Essa troca não está disponível agora.' : 'Esse pedido de troca já acabou (foi respondido, cancelado ou expirou).', 409)
      const t = achou.t
      if (b.acao === 'pedir') { t.estado = 'SENT'; t.desde = Date.now() }
      else if (b.acao === 'cancelar' || b.acao === 'recusar') t.estado = 'AVAILABLE'
      else if (b.acao === 'aceitar') {
        const m = timeMock.find(x => x.slot === achou.slot)
        if (b.tipo === 'campeao' && m?.campeaoId) S.sel.campeaoId = m.campeaoId
        t.estado = 'INVALID'
      }
      emitSel()
    },
    '/api/selecao/feiticos': b => { S.sel.feitico1 = b.f1; S.sel.feitico2 = b.f2; emitSel() },
    '/api/selecao/build/itens': () => ({ ok: true }),
    '/api/selecao/build/runas': b => { if (params.get('semPagina') && !b.confirmar) erro('Sem página livre para as runas recomendadas. Escolha uma página para substituir.', 409) },
    '/api/selecao/runas': b => { RUNAS.forEach(r => { r.atual = r.id === b.paginaId }) },
    '/api/lobby/acesso': b => { S.acesso = b.acesso; lobby() },
    '/api/lobby/link': () => ({ url: 'https://exemplo.invalid/sala' }),
    '/api/lobby/promover': b => { S.membros.forEach(m => { m.lider = 'mock-' + m.nome === b.id }); lobby() },
    '/api/lobby/bot': b => {
      const bot = b.id ? S.membros.find(m => 'bot-' + m.nome === b.id) : null
      if (bot) Object.assign(bot, b.campeaoId && { campeaoId: b.campeaoId }, b.dificuldade && { dificuldade: b.dificuldade }, b.rota && { rota: b.rota })
      else S.membros.push({ nome: 'B' + S.membros.length + Math.floor(Math.random() * 1000), bot: true, lado: b.lado, campeaoId: CAMPEOES[S.membros.length].id, dificuldade: 'RSINTERMEDIATE', rota: ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'][S.membros.length % 5] })
      lobby()
    },
    '/api/lobby/expulsar': b => { S.membros = S.membros.filter(m => (m.bot ? 'bot-' + m.nome : 'mock-' + m.nome) !== b.id); lobby() },
    '/api/voice/microfone': b => { S.voice.microfone = b.volume; voice() },
    '/api/amigos/convidar': b => {
      S.convites = [...(S.convites || []), { nome: b.nome, estado: 'Pending' }]; lobby()
      depois(1500, () => { S.convites = S.convites.filter(c => c.nome !== b.nome); S.membros.push({ nome: b.nome, posicao: '', posicao2: '', iconeId: 4 }); lobby() })
    },
    '/api/config': b => { const av = b.avisos ? { ...(S.config.avisos || {}), ...b.avisos } : S.config.avisos; Object.assign(S.config, b); if (av) S.config.avisos = av; emit('config', S.config); return S.config },
    '/api/avisos/testar': () => ({ ok: true }),
    '/api/avisos/icone': b => (S.iconeAviso = b.padrao ? null : b.imagem) ? { personalizado: true, imagem: S.iconeAviso } : { personalizado: false, imagem: null },
    '/api/privacidade/voz': b => { if (b.voz && !b.quem && S.filtroVoz.quem === 'ninguem') S.filtroVoz.quem = 'grupoETime'; Object.assign(S.filtroVoz, b); return { ...S.filtroVoz } },
    '/api/privacidade/voz/testar': b => ({ testando: b.ligado, limiteMs: 30000 }),
    '/api/privacidade': b => { S.privacidade[b.nome] = b.valor; return { opcoes: { ...S.privacidade }, emPartida: false } },
    '/api/chat-sala/enviar': b => {
      S.chat.push({ id: 'c' + Date.now(), nome: 'Você', eu: true, texto: String(b.texto || '').slice(0, 200), hora: Date.now() }); chat()
      depois(1200, () => { S.chat.push({ id: 'c' + Date.now(), nome: 'Bia Mago', eu: false, texto: 'fechou 👍', hora: Date.now() }); chat() })
    },
    '/api/voice/entrar': () => {
      S.voice = { naSala: true, mudo: !!S.config.voiceEntrarMudo, sala: 'grupo', microfone: 70, participantes: [
        { nome: EU, tag: 'BR1', puuid: 'eu', eu: true, falando: false, mudo: false, volume: 100 },
        { nome: 'Bia Mago', tag: 'BR1', puuid: 'b', falando: true, mudo: false, volume: 80 },
        { nome: 'Caio', tag: 'BR1', puuid: 'c', falando: false, mudo: true, volume: 100 },
      ] }
      voice()
    },
    '/api/voice/sair': () => { S.voice = { naSala: false, mudo: false, sala: null, participantes: [] }; voice() },
    '/api/voice/mutar': b => {
      const alvo = b.puuid || b.nome ? S.voice.participantes.find(x => x.puuid === b.puuid || x.nome === b.nome) : null
      if (alvo) alvo.mudo = 'mudo' in b ? !!b.mudo : !alvo.mudo
      else { S.voice.mudo = 'mudo' in b ? !!b.mudo : !S.voice.mudo; S.voice.participantes[0].mudo = S.voice.mudo }
      voice()
    },
    '/api/voice/volume': b => { const p = S.voice.participantes.find(x => x.puuid === b.puuid || x.nome === b.nome); if (p) p.volume = b.volume; voice() },
    // v7: abrir pausa o "manter fechado" (até 2 h); fechar retoma. Avisa pelo evento janelaLolEstado.
    // v10: abrir o LoL — abrindo → carregando → esperandoLogin (&tela=semRiot simula falta do Riot Client)
    '/api/client/abrir-lol': () => {
      if (params.get('tela') === 'semRiot') return emit('abrirLol', { status: 'semRiotClient', mensagem: 'Não encontrei o Riot Client neste computador. Instale o LoL pelo site oficial e tente de novo.' })
      emit('abrirLol', { status: 'abrindo', mensagem: 'Abrindo o Riot Client…' })
      setTimeout(() => emit('abrirLol', { status: 'carregando', mensagem: 'O Riot Client está carregando. Isso pode levar até 1 minuto.' }), 1500)
      setTimeout(() => emit('abrirLol', { status: 'esperandoLogin', mensagem: 'Entre com sua conta na janela da Riot. Depois disso o LoL abre sozinho.' }), 3500)
      return { ok: true }
    },
    '/api/client/fechar-ux': () => { S.manterPausado = false; emit('janelaLolEstado', { ligado: !!S.config.manterUxFechada, pausado: false, pausadoAte: null, janela: S.janelaLol = 'fechada', fechaEm: null }) },
    '/api/client/abrir-ux': () => { S.manterPausado = !!S.config.manterUxFechada; emit('janelaLolEstado', { ligado: !!S.config.manterUxFechada, pausado: S.manterPausado, pausadoAte: S.manterPausado ? Date.now() + 7200000 : null, janela: S.janelaLol = 'aberta', fechaEm: null }) },
    '/api/client/fechar-riot': () => {},
    '/api/client/abrir-riot': () => {},
    '/api/partida/reconectar': () => fase('EmJogo'),
    '/api/fim/cancelar-volta': () => { clearTimeout(timerVolta); emit('voltaSala', null) },
    '/api/fim/voltar': b => { clearTimeout(timerVolta); emit('voltaSala', null); if (b.jogarNovamente) irLobby(S.personalizada); else { emit('lobby', null); fase('Nenhuma') } },
    '/api/honra/concluir': () => { S.honra = null; return { ok: true } },
    '/api/honra': b => {
      const h = S.honra
      if (!h || b.gameId !== h.gameId || !h.jogadores.some(j => j.puuid === b.puuid)) throw new Error('Voto indisponível.')
      S.honra = h.restantes > 1 ? { ...h, restantes: h.restantes - 1, jogadores: h.jogadores.filter(j => j.puuid !== b.puuid) } : null
      return S.honra
    },
  }

  // "Falando" muda sozinho de vez em quando, como num voice de verdade
  setInterval(() => {
    if (!S.voice.naSala) return
    for (const p of S.voice.participantes.filter(x => !x.eu)) p.falando = !p.mudo && Math.random() < 0.4
    voice()
  }, 1500)

  window.ApiMock = {
    async post(caminho, corpo) {
      await new Promise(r => setTimeout(r, 120))
      const f = ACOES[caminho]
      if (!f) throw new Error('Ação desconhecida no modo de teste (' + caminho + ')')
      return f(corpo || {}) || { ok: true }
    },
    async get(caminho) {
      if (caminho === '/api/honra') return S.honra
      if (caminho === '/api/novidades') return params.get('novidades') === 'nao' ? [] : [{ id: 'ranked', titulo: 'Ranqueadas', arte: '' }, { id: 'skins', titulo: 'Skins de teste', arte: '' }, { id: 'notas', titulo: 'Notas de Atualização', arte: '', notas: 'about:blank' }]
      if (caminho === '/api/modos') return [[11, 'CLASSIC', "Summoner's Rift", 'Domine sua rota e destrua o nexus inimigo.'], [12, 'ARAM', 'ARAM', 'Dez campeões aleatórios numa ponte estreita.'], [30, 'CHERRY', 'Arena', 'Batalhas entre equipes pequenas.'], [22, 'TFT', 'Teamfight Tactics', 'Monte uma equipe para uma batalha entre 8.']].map(([mapa, modo, nome, descricao]) => ({ mapa, modo, nome, descricao, fundo: '' }))
      if (caminho === '/api/clash/historico') return [3, 2, 1].map(n => ({ fim: Date.now() - n * 3e9, copa: 'Copa de teste ' + n, tier: 4, time: 'Time de teste', sigla: 'TST', logo: 1, jogos: 3, vitorias: n - 1, chave: 8, abates: 12, mortes: 9, assistencias: 20, partidas: [true, false, true].map((venceu, i) => ({ venceu, contra: 'AD' + i, nos: 30, eles: 21, minutos: 27, campeao: CAMPEOES[i].id })) }))
      if (caminho === '/api/clash/recompensas') return { pontos: 3750, itens: Array.from({ length: 70 }, (_, i) => ({ tipo: ['trofeu', 'bandeira', 'logo'][i % 3], nome: ['Troféu', 'Bandeira', 'Logo'][i % 3] + ' de teste ' + i, detalhe: i % 3 === 2 ? '' : 'Nível 4', imagem: '', data: '20260101T000000', logo: i })) }
      if (caminho === '/api/classico/resumo') return { nivel: { agora: 6, xp: 5, total: 150 }, ip: 32015, passe: { id: 'x', nome: 'Passe Clássico de teste', fim: Date.now() + 9e8 } }
      if (caminho === '/api/classico/campeoes') return CAMPEOES.slice(0, 30).map((c, i) => ({ id: c.id, nome: c.nome, imagem: '', funcoes: [i % 2 ? 'mage' : 'fighter'], tem: i % 5 > 0, gratis: i === 5 }))
      if (caminho === '/api/classico/runas') { const casas = { RED: 9, YELLOW: 9, BLUE: 9, QUINT: 3 }, runas = Object.keys(casas).flatMap((casa, i) => [0, 1, 2].map(k => ({ id: i * 10 + k + 1, casa, nome: 'Runa de teste ' + (i * 10 + k), dica: '+1 de Armadura', imagem: '', vazia: k === 2, stats: { Armadura: 1.25 + k }, porNivel: k === 1, tem: k === 0 }))); return { runas, paginas: [1, 2].map(n => ({ n, ativa: n === 1, casas: Object.fromEntries(Object.entries(casas).map(([c, q], i) => [c, Array.from({ length: q }, (_, j) => i * 10 + 1 + (j % 3))])) })) } }
      if (caminho === '/api/colecao/campeoes') return CAMPEOES.map((c, i) => ({ id: c.id, tem: i % 4 > 0, gratis: i % 6 === 0 }))
      if (caminho === '/api/amigos/recentes') return ['Pessoa Um#TST', 'Pessoa Dois#TST'].map((nome, i) => ({ puuid: 'r' + i, nome, campeaoId: CAMPEOES[i].id, quando: Date.now() }))
      if (caminho === '/api/amigos/sugeridos') return ['Sugestão Um#TST', 'Sugestão Dois#TST'].map((nome, i) => ({ puuid: 's' + i, nome, iconeId: 0 }))
      // mesmos grupos e nomes de src/features/clienteLol.js (só os valores são de mentira)
      if (caminho === '/api/config-lol') return { emPartida: false, microfones: [{ id: 'a', nome: 'Microfone de teste', atual: true }], grupos: [
        ['conversa', 'Conversa e amigos', [['chat.chatFilterDisabled', 'Filtro de linguagem na conversa'], ['chat.linkClickWarningEnabled', 'Avisar antes de abrir um link'], ['chat.messageNotificationsEnabled', 'Avisar quando chegar mensagem'], ['chat.friendRequestToastsDisabled', 'Avisar quando chegar pedido de amizade'], ['chat.showWhenTypingEnabled', 'Mostrar quando estou digitando'], ['chat.moreUnreadsEnabled', 'Mostrar o aviso de mais mensagens não lidas']]],
        ['notificacoes', 'Notificações', [['nota.disableEsportsNotifications', 'Notificações de eSports'], ['nota.disableCollectionsNotifications', 'Notificações da Coleção']]],
        ['voz', 'Voz', [['voz.autoJoin', 'Entrar sozinho na voz do grupo'], ['voz.autoJoinTeamVoice', 'Entrar sozinho na voz da equipe'], ['voz.muteOnConnect', 'Entrar com o microfone mutado']]],
        ['somJogo', 'Áudio da partida', [['jogo.Volume.MasterVolume', 'Volume geral'], ['jogo.Volume.MusicVolume', 'Música'], ['jogo.Volume.AnnouncerVolume', 'Locutor'], ['jogo.Volume.VoiceVolume', 'Vozes dos campeões'], ['jogo.Volume.SfxVolume', 'Efeitos sonoros'], ['jogo.Volume.AmbienceVolume', 'Som ambiente'], ['jogo.Volume.PingsVolume', 'Alertas'], ['jogo.Volume.NotificationsVolume', 'Notificações']]],
        ['interface', 'Interface da partida', [['jogo.HUD.ShowTimestamps', 'Mostrar a hora na conversa'], ['jogo.HUD.ShowTeamFramesOnLeft', 'Quadros da equipe à esquerda'], ['jogo.HUD.FlipMiniMap', 'Minimapa à esquerda'], ['jogo.HUD.MirroredScoreboard', 'Placar espelhado'], ['jogo.HUD.ShowSpellCosts', 'Mostrar o custo das habilidades'], ['jogo.HUD.DrawHealthBars', 'Mostrar barras de vida'], ['jogo.HUD.ShowNeutralCamps', 'Mostrar acampamentos no minimapa'], ['jogo.HUD.FlashScreenWhenDamaged', 'Piscar a tela ao levar dano'], ['jogo.HUD.FlashScreenWhenStunned', 'Piscar a tela ao levar controle'], ['jogo.LossOfControl.LossOfControlEnabled', 'Avisar perda de controle']]],
        ['jogo', 'Jogo', [['jogo.General.AutoAcquireTarget', 'Ataque automático'], ['jogo.General.PredictMovement', 'Previsão de movimento'], ['jogo.General.ShowTurretRangeIndicators', 'Alcance das torres'], ['jogo.General.RecommendJunglePaths', 'Caminhos recomendados na selva'], ['jogo.General.SnapCameraOnRespawn', 'Câmera volta ao campeão ao renascer'], ['jogo.General.RelativeTeamColors', 'Cores relativas da equipe'], ['jogo.General.HideEyeCandy', 'Esconder enfeites do mapa'], ['jogo.HUD.ShowAttackRadius', 'Mostrar alcance do ataque'], ['jogo.General.WaitForVerticalSync', 'Sincronização vertical']]],
      ].map(([id, nome, opcoes]) => ({ id, nome, opcoes: opcoes.map(([oid, n], i) => ({ id: oid, nome: n, tipo: id === 'somJogo' ? 'pct' : 'bool', valor: id === 'somJogo' ? 80 : i % 2 === 0 })) })) }
      if (caminho === '/api/config-lol/atalhos') return { emPartida: false, lista: [['Habilidade 1 (Q)', '[q]'], ['Feitiço 1', '[d]'], ['Voltar à base', '[b]'], ['Placar', '[Tab]'], ['Alerta', '[Alt][Button1]'], ['Manter posição', '']].map(([nome, tecla], i) => ({ id: 'a' + i, nome, tecla })) }
      if (caminho === '/api/campeoes') return CAMPEOES
      if (caminho === '/api/filas') return FILAS
      if (caminho === '/api/lobby/personalizada/opcoes') return OPCOES_SALA
      if (caminho === '/api/runas') return RUNAS
      if (caminho === '/api/lobby/elos') return Object.fromEntries(S.membros.filter(m => !m.bot).map((m, i) => ['mock-' + m.nome, { tier: ['GOLD', 'PLATINUM', 'MASTER'][i % 3], divisao: 'II', vitorias: 40 + i * 31, fila: 'RANKED_SOLO_5x5' }]))
      if (caminho === '/api/lobby/bots') return CAMPEOES.map(c => ({ campeaoId: c.id, dificuldades: ['RSINTRO', 'RSBEGINNER', 'RSINTERMEDIATE'] }))
      if (caminho.startsWith('/api/selecao/build')) {
        const l = (...n) => n.map((nome, i) => ({ id: i + 1, nome, icone: '' }))
        const r = l('Eletrocutar', 'Gosto de Sangue', 'Coleção', 'Caça', 'Manto', 'Transcendência', 'Velocidade', 'Força', 'Vida')
        return { campeaoId: S.sel?.campeaoId > 0 ? S.sel.campeaoId : CAMPEOES[0].id, rota: new URLSearchParams(caminho.split('?')[1]).get('rota') || 'MIDDLE', mapa: 11, temRotas: true, opgg: true,
          runas: [{ origem: 'opgg', indice: 0, estiloPrincipal: 'Dominação', estiloSecundario: 'Feitiçaria', runas: r, jogos: 64371, vitoria: 50.7, uso: 49 },
            ...[0, 1, 2].map(indice => ({ origem: 'lol', indice, estiloPrincipal: 'Precisão', estiloSecundario: 'Dominação', runas: r }))],
          itens: { inicio: { itens: l('Anel de Doran', 'Poção', 'Poção'), jogos: 2051, vitoria: 49.3 }, botas: { itens: l('Sapatos do Feiticeiro'), jogos: 65114, vitoria: 51.8 },
            principais: { itens: l('Malevolência', 'Chama Sombria', 'Ampulheta de Zhonya'), jogos: 38, vitoria: 52.2, uso: 12 }, quarto: l('Capuz da Morte'), finais: l('Perdição de Lich', 'Véu') },
          habilidades: ['Q', 'W', 'E'] }
      }
      if (caminho === '/api/config') return S.config
      if (caminho === '/api/privacidade/voz') return { ...S.filtroVoz }
      if (caminho === '/api/privacidade') return { opcoes: { ...S.privacidade }, emPartida: false }
      if (caminho === '/api/client/iniciar-com-windows') return { ligado: !!S.comWindows }
      if (caminho === '/api/logs') return { ligado: !!S.logs }
      if (caminho === '/api/avisos/icone') return S.iconeAviso ? { personalizado: true, imagem: S.iconeAviso } : { personalizado: false, imagem: null }
      if (caminho === '/api/client/abrir-lol') return { status: 'parado', mensagem: 'O LoL está fechado.' }
      if (caminho === '/api/client/manter-fechado') return { ligado: !!S.config.manterUxFechada, pausado: !!S.manterPausado, pausadoAte: S.manterPausado ? Date.now() + 7200000 : null, janela: S.janelaLol || 'aberta', fechaEm: null }
      // &tela=bravuraTravado: as 2 primeiras respostas vêm vazias, como no client real logo depois de travar
      if (caminho === '/api/selecao/skins') { if (S.skinsVazias > 0) { S.skinsVazias--; return [] } return S.sel?.campeaoId > 0 ? skinsDe(S.sel.campeaoId) : [] }
      if (caminho === '/api/missoes') {
        const p = (nome) => [{ nome, quantidade: 1, imagem: '' }], m = (titulo, objetivos, premio, extra) => ({ id: titulo, titulo, detalhe: '', feita: false, escolher: false, fim: Date.now() + 78e6, ou: false, objetivos, premios: p(premio), arte: '', ...extra })
        return { faltam: 4, abas: [{ chave: 'lol', nome: 'LoL', categorias: [
          { id: 'a', nome: 'Temporada de teste', icone: '', arte: '', passe: true, nivel: { agora: 95, xp: 409, total: 500 }, grupos: [
            { nome: 'Eventos', renova: false, faltam: 0, missoes: [m('', [{ texto: 'Jogue uma partida', agora: 1, total: 1 }], '100 de EXP do Passe', { feita: true })] },
            { nome: 'Diário', renova: true, faltam: 1, missoes: [m('', [{ texto: 'Vença uma partida de League of Legends', agora: 0, total: 1 }, { texto: 'Jogue 2 partidas de League of Legends', agora: 0, total: 2 }], '100 de EXP do Passe', { ou: true })] },
            { nome: 'Semanais', renova: true, faltam: 1, missoes: [m('Empreitada Semanal', [{ texto: 'Jogue 8 partidas em qualquer modo do League of Legends', agora: 7, total: 8 }], '500 de EXP do Passe')] }] },
          { id: 'b', nome: 'ARAM: Desordem', icone: '', arte: '', passe: false, grupos: [{ nome: 'Semanais', renova: true, faltam: 2, missoes: [m('', [{ texto: 'Jogue 6 partidas de Desordem', agora: 4, total: 6 }], '300 de Fama'), m('', [{ texto: 'Jogue 10 partidas de Desordem', agora: 4, total: 10 }], '300 de Fama')] }] }] },
          { chave: 'jade', nome: 'Classic', categorias: [{ id: 'c', nome: 'Passe Clássico', icone: '', arte: '', passe: false, grupos: [{ nome: 'Diário', renova: true, faltam: 0, missoes: [m('Diária', [{ texto: 'Vença 1 partida', agora: 1, total: 1 }], '20 Moedas', { feita: true })] }] }] }] }
      }
      if (caminho === '/api/passe') { if (params.get('passe') === 'falha') throw new Error('indisponível'); return params.get('passe') === 'vazio' ? { passes: [], prontas: 0, incompleto: false } : JSON.parse(JSON.stringify(PASSES)) }
      if (caminho === '/api/destaques') return [{ id: 1, nome: 'Pentakill na Arena', tamanho: 8400000 }]
      if (caminho === '/api/clash') return { torneios: [{ id: 1, inicio: Date.now() + 3 * 86400000, inscrito: false }], eu: { ingressos: 2, banido: false, nivel: 3 } }
      if (caminho === '/api/colecao') return CAMPEOES.slice(0, 8).map((c, i) => ({ campeaoId: c.id, nivel: 30 - i * 3, pontos: 400000 - i * 45000 }))
      if (caminho === '/api/colecao/retratos') return {}
      if (caminho === '/api/selecao/runas-recomendadas') return { opcoes: [0, 1, 2].map(i => ({ indice: i, estiloPrincipal: 'Precisão', estiloSecundario: 'Dominação', chave: { id: 1, nome: ['Conquistador', 'Aperto dos Imortais', 'Réplica'][i], icone: '' }, runas: [1, 2, 3, 4, 5, 6].map(n => ({ id: n, nome: 'Runa ' + n, icone: '' })), feiticos: [4, 14] })) }
      if (caminho === '/api/lobby/saguoes') return [['ARENA X1', 'Jogador Um', "Summoner's Rift", 1, 2, 0, false], ['Nexo', 'Jogador Dois', "Summoner's Rift", 1, 10, 15, false], ['Partida fechada', 'Jogador Três', 'Howling Abyss', 4, 10, 15, true]].map(([nome, dono, mapa, jogadores, max, me, senha], i) => ({ id: 'p' + i, nome, dono, mapa, jogadores, max, espectadores: 0, maxEspectadores: me, senha }))
      if (caminho === '/api/colecao/eternos') return { marcos: 3581, porCampeao: Object.fromEntries(CAMPEOES.slice(0, 6).map((c, i) => [c.id, { marcos: i * 3, series: [] }])) }
      if (caminho === '/api/colecao/equipado') return { EMOTES_WHEEL_CENTER: 1, EMOTES_WHEEL_UPPER: 2, WARD_SKIN_SLOT: 1 }
      if (caminho === '/api/colecao/feiticos') return ['Curar', 'Fantasma', 'Golpear', 'Barreira', 'Exaustão', 'Flash'].map((nome, i) => ({ id: i + 1, nome, descricao: 'Descrição de teste.', nivel: 1, recarga: 240, modos: ['CLASSIC', 'ARAM'], imagem: '' }))
      if (caminho === '/api/colecao/runas') return { max: 2, paginas: [{ id: 1, nome: 'Página de teste', atual: true, estilo: 8000, sub: 8100, perks: [1] }], estilos: [{ id: 8000, nome: 'Precisão', icone: '', sub: [8100], linhas: [{ tipo: 'kKeyStone', perks: [1, 2] }, { tipo: 'r', perks: [3, 4] }, { tipo: 'r', perks: [5, 6] }, { tipo: 'r', perks: [7, 8] }, { tipo: 'kStatMod', perks: [9, 10] }, { tipo: 'kStatMod', perks: [11, 12] }, { tipo: 'kStatMod', perks: [13, 14] }] }, { id: 8100, nome: 'Dominação', icone: '', sub: [8000], linhas: [{ tipo: 'kKeyStone', perks: [15] }, { tipo: 'r', perks: [16, 17] }, { tipo: 'r', perks: [18, 19] }] }], perks: Object.fromEntries(Array.from({ length: 19 }, (_, i) => [i + 1, { nome: 'Runa ' + (i + 1), icone: '' }])) }
      if (caminho === '/api/colecao/arsenais') return { itens: Array.from({ length: 140 }, (_, i) => ({ id: 1001 + i, nome: 'Item de teste ' + (i + 1), imagem: '', preco: 300 + i * 25, categorias: [['Boots', 'Damage', 'Health'][i % 3]], de: i > 5 ? [1001, 1002] : [], para: i < 2 ? [1010, 1011] : [], naLista: true, descricao: '40 de Dano de Ataque\n10% de teste' })), conjuntos: [{ uid: 'a', nome: 'Nexora: Aurora', campeoes: [CAMPEOES[0].id], mapas: [12], blocos: [{ type: 'Início', items: [{ id: '1001', count: 1 }, { id: '1003', count: 2 }] }, { type: 'Núcleo', items: [{ id: '1020', count: 1 }] }] }] }
      if (caminho === '/api/espolios') return { moedas: { essenciaLaranja: 3459, essenciaAzul: 3317, chaves: 0, essenciaMitica: 130 },
        itens: [{ categoria: 'materiais', nome: 'Baú hextec', quantidade: 2, imagem: '' }, { categoria: 'skins', nome: 'Fragmento de skin', quantidade: 1, imagem: '' }],
        santuario: [{ id: 'banner1', nome: 'DJ Sona Remix Supremo', arte: '', fim: Date.now() + 13 * 86400000 }] }
      if (caminho === '/api/carteira') return { rp: 93, essencia: 3317 }
      if (caminho === '/api/sua-loja') return params.get('sualoja') === 'nao' ? { ativa: false } : { ativa: true, fim: new Date(Date.now() + 20 * 86400000).toISOString(), ofertas: [...['Janna Rainha de Batalha', 'LeBlanc Mundial', 'Sona Guardiã Estelar', 'Zilean Time Warp', 'Lux Porcelana'].map((nome, i) => ({ id: 'o' + i, revelada: true, campeaoId: CAMPEOES[i].id, raridade: 'Epic', nome, de: 1350, por: i > 2 ? 1080 : 675, tem: false, imagem: '' })), S.revelada ? { id: 'o9', revelada: true, campeaoId: CAMPEOES[0].id, raridade: 'Epic', nome: 'Skin revelada', de: 975, por: 487, tem: false, imagem: '' } : { id: 'o9', revelada: false }] }
      if (caminho === '/api/tft/visual') return [['bonequinho', 'Bonequinho'], ['mapa', 'Mapa'], ['explosao', 'Explosão'], ['zoom', 'Zoom'], ['livro', 'Livro de táticas']].map(([chave, nome]) => ({ chave, nome }))
      if (caminho === '/api/perfil/icones') return ICONES
      if (caminho === '/api/historico') return HISTORICO.map(h => { const p = partidaTeste(h); p.itens = ['', '', '', '', '', '', '']; p.ouro = 9000 + h.semente * 310; p.farm = h.arena ? null : 120 + h.semente * 7; p.filaNome = h.arena ? (h.semente % 2 ? 'Arena da Bravura' : 'Arena') : 'Normal às cegas'; p.fila = h.arena ? (h.semente % 2 ? 1740 : 1750) : 430; delete p.times; return p })
      if (caminho.startsWith('/api/historico/')) {
        const h = HISTORICO.find(x => x.gameId === decodeURIComponent(caminho.split('/').pop()))
        if (!h) throw new Error('Partida não encontrada')
        return partidaTeste(h)
      }
      if (caminho === '/api/voice/estado') return JSON.parse(JSON.stringify(S.voice))
      throw new Error('indisponível')
    },
    eventos(aoReceber, aoServidor) {
      cb = aoReceber; srv = aoServidor
      srv(true)
      emit('conexao', { status: 'procurando' })
      const t = params.get('tela')
      if (t) { conectar(); pular(t) } else depois(1200, conectar)
      // &janela=dlgPrioridade (ou dlgIcones, dlgBravura) abre a janela direto, para prints de teste
      const j = params.get('janela')
      if (j) setTimeout(() => window.abrirJanela?.(j), 400)
    },
    // sem LoL não há imagens (a interface mostra as iniciais). Com &imgs=1 aberto pelo servidor real (#CHAVE), usa as imagens do LoL: só para conferir enquadramento.
    img(c) { return c && params.get('imgs') && location.hash.length > 1 ? '/api/img?p=' + encodeURIComponent(c) + '&k=' + encodeURIComponent(location.hash.slice(1)) : null },
  }

  // Barra de atalhos do modo de teste
  function pular(t) {
    limpar()
    srv(true)
    if (!['procurando', 'fechado', 'caiu', 'semRiot'].includes(t)) emit('conexao', { status: 'conectado' })
    switch (t) {
      case 'procurando': emit('conexao', { status: 'procurando' }); break
      case 'fechado': emit('conexao', { status: 'desconectado' }); emit('abrirLol', { status: 'parado', mensagem: 'O LoL está fechado. Clique em "Abrir LoL" ou abra pelo atalho de sempre.' }); break
      case 'semRiot': emit('conexao', { status: 'desconectado' }); emit('abrirLol', { status: 'desistiu', mensagem: 'Tentei abrir o LoL 3 vezes e ele não abriu. Abra pelo atalho de sempre ou tente de novo.' }); break
      case 'caiu': srv(false); break
      case 'inicio': emit('lobby', null); fase('Nenhuma'); break
      case 'lobby': S.fila = 420; irLobby(false); break
      case 'fila': S.fila = 430; irLobby(false); fase('Fila'); emit('fila', { tempoSegundos: 47, estimativaSegundos: 95 }); break
      case 'partida': fase('PartidaEncontrada'); emit('partidaEncontrada', { segundosRestantes: 10, aceitou: false, recusou: false }); break
      case 'ban': S.fila = 420; S.personalizada = false; S.fase = ''; novaSelecao(); passo('ban', true); break
      case 'pick': S.fila = 420; S.personalizada = false; S.fase = ''; novaSelecao(); S.bans = { meuTime: [157, 64], inimigo: [238, 22] }; passo('pick', true); break
      case 'arenaLobby': S.fila = 1750; irLobby(false); break
      case 'arenaBan': S.fila = 1750; S.personalizada = false; S.fase = ''; novaSelecao(); passo('ban', true); break
      case 'arenaPick': S.fila = 1750; S.personalizada = false; S.fase = ''; novaSelecao()
        S.bans = { meuTime: [157, 238, 64], inimigo: [11, 21, 55, 104, 3, 120] }
        Object.assign(S.sel, { campeaoId: 103, skinId: 103001 }); passo('pick', true); break
      case 'bravura': S.fila = 1740; S.personalizada = false; S.fase = ''; novaSelecao(); S.bans = { meuTime: [], inimigo: [] }
        Object.assign(S.sel, { campeaoId: 103, skinId: 103001 }); passo('pick', true); break
      case 'bravuraTravado': S.fila = 1740; S.personalizada = false; S.fase = ''; novaSelecao(); S.skinsVazias = 2
        Object.assign(S.sel, { campeaoId: 99, skinId: 99000, confirmado: true }); passo('espera', false); break
      case 'aram': case 'desordem': S.fila = t === 'aram' ? 450 : 2400; S.personalizada = false; S.fase = ''; novaSelecao()
        S.aram = t; S.aramCartas = [103, 86]; S.aramBanco = [157, 25, 51, 222, 89]; passo('pick', true); break
      case 'espera': S.fila = 420; S.fase = ''; novaSelecao(); Object.assign(S.sel, { campeaoId: 103, confirmado: true }); passo('espera', false); break
      // Trocas com aliados. Finalização: campeão (só com quem travou) e rota; pedido de campeão recebido da Tutu.
      case 'trocas': S.fila = 420; S.personalizada = false; S.fase = ''; novaSelecao(); S.bans = { meuTime: [157, 64], inimigo: [238, 22] }
        Object.assign(S.sel, { campeaoId: 103, skinId: 103000, confirmado: true })
        montarTrocas({ 0: { campeao: 'AVAILABLE', rota: 'AVAILABLE' }, 1: { rota: 'AVAILABLE' }, 3: { rota: 'SENT' }, 4: { campeao: 'RECEIVED', rota: 'AVAILABLE' } })
        passo('espera', false); break
      // Antes de travar: ordem de escolha e rota; pedido de ordem recebido do Caio.
      case 'trocasOrdem': S.fila = 420; S.personalizada = false; S.fase = ''; novaSelecao(); S.bans = { meuTime: [157, 64], inimigo: [238, 22] }
        montarTrocas({ 0: { rota: 'AVAILABLE' }, 1: { ordem: 'AVAILABLE', rota: 'AVAILABLE' }, 3: { ordem: 'RECEIVED', rota: 'AVAILABLE' }, 4: { rota: 'BUSY' } })
        passo('pick', false); break
      // ARAM: troca de campeão com aliado; pedido recebido da Bia.
      case 'trocasAram': S.fila = 450; S.personalizada = false; S.fase = ''; novaSelecao()
        S.aram = 'aram'; S.aramCartas = [103, 86]; S.aramBanco = [157, 25, 51, 222, 89]
        Object.assign(S.sel, { campeaoId: 103, skinId: 103000, confirmado: true })
        montarTrocas({ 0: { campeao: 'RECEIVED' }, 1: { campeao: 'AVAILABLE' }, 4: { campeao: 'AVAILABLE' } })
        passo('pick', false); break
      case 'jogo': fase('EmJogo'); break
      case 'reconectar': fase('Reconectar'); break
      case 'vitoria': fim(true); break
      case 'honra': S.fila = 450; fim(true, true); break
      case 'derrota': fim(false); break
      case 'arenaFim': S.fila = 1750; fim(false); break
      case 'arenaEspera': S.fila = 1740; fimEsperando(); break
      case 'penalidade': limpar(); emit('lobby', null); fase('Nenhuma'); penalidade(15, 'dodge'); break // 15 s, para ver liberar
    }
  }
  const barra = document.createElement('div')
  barra.className = 'barra-mock'
  barra.innerHTML = '<b>MODO TESTE</b>' + [
    ['procurando', 'Procurando'], ['fechado', 'LoL fechado'], ['semRiot', 'LoL não abriu'], ['caiu', 'App parado'], ['inicio', 'Início'],
    ['lobby', 'Sala'], ['fila', 'Fila'], ['partida', 'Partida achada'], ['ban', 'Ban'], ['pick', 'Escolha'], ['arenaLobby', 'Arena: sala'], ['arenaBan', 'Arena: ban'], ['arenaPick', 'Arena: escolha'], ['bravura', 'Arena da Bravura'], ['bravuraTravado', 'Bravura: travado'], ['aram', 'ARAM'], ['desordem', 'ARAM Desordem'],
    ['espera', 'Esperando'], ['trocas', 'Trocas'], ['trocasOrdem', 'Trocas: ordem'], ['trocasAram', 'Trocas: ARAM'], ['jogo', 'Em jogo'], ['reconectar', 'Reconectar'], ['vitoria', 'Vitória'], ['derrota', 'Derrota'], ['arenaFim', 'Arena: fim'], ['arenaEspera', 'Arena: eliminado'], ['penalidade', 'Fila bloqueada'],
  ].map(([k, n]) => `<button data-mock="${k}">${n}</button>`).join('')
  barra.addEventListener('click', e => { const b = e.target.closest('[data-mock]'); if (b) { e.stopPropagation(); pular(b.dataset.mock) } })
  if (params.get('barra') !== '0') document.body.prepend(barra) // &barra=0 esconde a barra (para prints)
})()
