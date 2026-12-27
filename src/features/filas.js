// Filas do LoL: a lista REAL do client (/lol-game-queues/v1/queues) e os nomes para o histórico.
// Lido ao vivo em 16/12/2026: 105 filas, 48 "Available". O client agrupa por gameSelectCategory
// (kPvP, kVersusAI, kTraining, CreateCustom) e gameSelectModeGroup (kSummonersRift, kARAM,
// kAlternativeLeagueGameModes = modos rotativos como Arena e ARAM: Desordem, kJade).
// Tutoriais ficam de fora. O TFT entra, numa coluna própria.

// Nomes amigáveis para filas internas ou sem nome no client.
const NOMES_FIXOS = { 3140: 'Ferramenta de treino', 0: 'Personalizada' }
const NOME_POR_MODO = {
  CHERRY: 'Arena', ARAM: 'ARAM', KIWI: 'ARAM: Desordem', PRACTICETOOL: 'Ferramenta de treino',
  TFT: 'Teamfight Tactics', CLASSIC: "Summoner's Rift", SWIFTPLAY: 'Jogo Dinâmico', URF: 'URF', TUTORIAL: 'Tutorial',
}

const MODOS_FIXOS = new Set(['CLASSIC', 'ARAM', 'SWIFTPLAY', 'PRACTICETOOL', 'JADE', 'TFT'])
const TIPO = { CreateCustom: 'personalizada', kTraining: 'treino', kVersusAI: 'coop' }
const GRUPO = { kSummonersRift: 'summonersRift', kARAM: 'aram', kAlternativeLeagueGameModes: 'rotativo', kJade: 'jade' }

// Descrição legível: a do client, se houver e não repetir o nome; senão o nome do mapa; senão vazio.
// Nunca um número cru (mapId / id de fila).
const NOME_MAPA = { 11: "Summoner's Rift", 12: 'Howling Abyss', 30: 'Arena' }
export function descricaoDaFila(f) {
  const nome = nomeDaFila(f)
  const ok = (t) => typeof t === 'string' && t.trim() && !/^\s*\d+\s*$/.test(t) && t.trim().toLowerCase() !== nome.trim().toLowerCase()
  return [f?.detailedDescription, f?.description].find(ok) || NOME_MAPA[f?.mapId] || ''
}

export function nomeDaFila(f) {
  if (!f) return ''
  return NOMES_FIXOS[f.id] || f.name || f.description || f.shortName || NOME_POR_MODO[f.gameMode] || `Fila ${f.id}`
}

// Uma fila do client → formato do app. `categoria` continua sendo a do LoL (PvP, VersusAi, Custom).
export function traduzirFila(f) {
  const tipo = TIPO[f.gameSelectCategory] || (f.isCustom ? 'personalizada' : f.isRanked ? 'ranqueada' : 'normal')
  const grupo = GRUPO[f.gameSelectModeGroup] || 'outro'
  const tamanhos = (f.allowablePremadeSizes || []).filter((n) => Number.isInteger(n) && n > 0)
  const rotativo = tipo !== 'personalizada' && tipo !== 'treino' && (grupo === 'rotativo' || !MODOS_FIXOS.has(f.gameMode))
  // `categoria` no formato do design: 'evento' | 'destaque' (rotativo) | 'normal' | 'ranqueada' | 'coop' | 'treino' | 'personalizada'.
  const categoria = f.isLimitedTimeQueue ? 'evento' : rotativo ? 'destaque' : tipo
  return {
    id: f.id, nome: nomeDaFila(f), descricao: descricaoDaFila(f),
    mapa: f.mapId, modo: f.gameMode || '', categoria, categoriaLol: f.category || '',
    disponivel: true, // só vêm filas disponíveis agora
    tipo, // 'normal' | 'ranqueada' | 'coop' | 'treino' | 'personalizada'
    grupo, // 'summonersRift' | 'aram' | 'rotativo' | 'jade' | 'outro'
    // Rotativo = modo do momento (Arena, ARAM: Desordem, URF...). A ARAM: Desordem (KIWI) vem no
    // grupo kARAM, por isso também conta o modo de jogo fora dos fixos.
    rotativo,
    evento: !!f.isLimitedTimeQueue,
    ranqueada: !!f.isRanked,
    tamanhoGrupo: tamanhos.length ? Math.max(...tamanhos) : (f.maximumParticipantListSize || 0),
    jogadoresPorTime: f.numPlayersPerTeam || 0,
    ordem: f.gameSelectPriority || 0,
  }
}

// O LoL marca as filas do TFT (Normal, Ranqueada, Duplas, Desafios da Horuja) como "invisíveis" na lista geral,
// porque elas só aparecem quando se clica em TFT. O grupo e a categoria dizem que são de jogar (conferido em 24/12/2026).
const doTft = (f) => f.gameMode === 'TFT' && f.gameSelectModeGroup === 'kTeamfightTactics' && f.gameSelectCategory === 'kPvP'
const ORDEM_TIPO = { normal: 0, ranqueada: 1, coop: 2, treino: 3, personalizada: 4 }
// Só o que o client mostra para jogar agora (disponível, visível e sem tutorial).
export function filasDisponiveis(todas) {
  return (Array.isArray(todas) ? todas : [])
    .filter((f) => f && f.id > 0 && f.queueAvailability === 'Available' && (f.isVisible !== false || doTft(f))
      && !/TUTORIAL/i.test(`${f.gameMode} ${f.type} ${f.name}`) && nomeDaFila(f) !== `Fila ${f.id}`)
    .map(traduzirFila)
    .sort((a, b) => ORDEM_TIPO[a.tipo] - ORDEM_TIPO[b.tipo] || (a.rotativo - b.rotativo) || (b.ordem - a.ordem) || a.nome.localeCompare(b.nome))
}

// Mapa id → nome de TODAS as filas (inclusive as desligadas hoje), para o histórico.
export function mapaNomes(todas) {
  const m = new Map()
  for (const f of Array.isArray(todas) ? todas : []) if (f?.id >= 0) m.set(f.id, nomeDaFila(f))
  return m
}
export function nomeParaHistorico(mapa, filaId, modo) {
  return NOMES_FIXOS[filaId] || mapa?.get(filaId) || NOME_POR_MODO[modo] || (filaId ? `Fila ${filaId}` : '')
}
