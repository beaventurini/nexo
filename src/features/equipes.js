// Escolha de equipe/time dentro da sala (pedido 20/12/2026).
// Regras tiradas do próprio client do LoL (plugin rcp-fe-lol-parties, versão 16.24):
// - Arena (e outras filas "multi-equipe"): cada pessoa ocupa uma vaga [equipe, lugar].
//   Pedido: PUT /lol-lobby/v2/lobby/subteamData {subteamIndex, intraSubteamPosition}.
//   Vaga ocupada = as duas pessoas trocam de lugar. O client não deixa: trocar durante a busca,
//   clicar na própria vaga, nem trocar com alguém que não está "pronto".
//   O servidor da Riot só deixa procurar com NO MÁXIMO UMA equipe incompleta
//   (restrição TooManyIncompleteSubteamsRestriction: "Só pode haver uma equipe incompleta").
//   E o tamanho do grupo tem de estar em gameConfig.allowablePremadeSizes (2v2: 1-8 ou 16).
// - Sala personalizada: Time 1, Time 2 ou Espectadores.
//   Pedido: POST /lol-lobby/v2/lobby/team/{TEAM1|TEAM2|SPECTATOR}.

// Tabela do client (QUEUE_ID_TO_MULTITEAM_LOBBY_CONFIG): fila → [nº de equipes, vagas por equipe].
// Inclui Arena (17xx), TFT Double Up e filas de evento; só as com mais de uma equipe viram escolha.
export const EQUIPES_POR_FILA = {
  1700: [8, 2], 1701: [1, 1], 1702: [1, 2], 1704: [2, 2], 1710: [8, 2], 1720: [8, 2], 1731: [1, 1], 1732: [1, 2],
  1734: [2, 2], 1736: [3, 2], 1738: [4, 2], 1740: [6, 3], 1741: [5, 2], 1742: [6, 2], 1744: [7, 2], 1750: [6, 3],
  1751: [1, 1], 1753: [1, 3], 1756: [2, 3], 1759: [3, 3], 1762: [4, 3], 1765: [5, 3], 1767: [8, 2],
  1160: [4, 2], 1162: [2, 2], 1602: [5, 2], 1603: [5, 3], 1604: [2, 2], 1605: [4, 2], 1606: [4, 3], 1608: [6, 2],
  1609: [7, 2], 1611: [3, 3], 1614: [8, 3], 1615: [12, 2], 1616: [9, 2], 1617: [6, 3], 1618: [1, 3], 3020: [4, 2],
  4015: [6, 3], 4016: [8, 2], 4018: [2, 1], 4019: [6, 3], 4020: [4, 3], 4021: [4, 3], 4030: [4, 3], 4031: [4, 3],
  6090: [4, 2], 6092: [1, 2], 6094: [2, 2],
}

export const LADOS = ['TEAM1', 'TEAM2', 'SPECTATOR']
const NOME_LADO = { TEAM1: 'Time 1 (azul)', TEAM2: 'Time 2 (vermelho)', SPECTATOR: 'Espectadores' }

// Quantas equipes e vagas a sala tem; null = este modo não tem escolha de vaga.
export function configEquipes(g, membrosCrus = [], tamanhoTime = 0) {
  const t = EQUIPES_POR_FILA[g?.queueId]
  if (t) return t[0] > 1 ? { quantidade: t[0], vagas: t[1] } : null
  // Fila nova que o client ainda não tinha na tabela, mas que já usa vagas (ex.: Arena nova).
  const usaVagas = membrosCrus.some((m) => (m?.subteamIndex || 0) > 0)
  if ((g?.gameMode === 'CHERRY' || usaVagas) && tamanhoTime > 0 && (g?.maxLobbySize || 0) > tamanhoTime) {
    return { quantidade: Math.ceil(g.maxLobbySize / tamanhoTime), vagas: tamanhoTime }
  }
  return null
}

// "1 a 8 ou 16" a partir de [1,2,...,8,16]
export function descreverTamanhos(lista) {
  const ns = [...new Set(lista.map(Number).filter((n) => n > 0))].sort((a, b) => a - b)
  const partes = []
  for (let i = 0; i < ns.length; i++) {
    let j = i
    while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++
    partes.push(j > i ? `${ns[i]} a ${ns[j]}` : String(ns[i]))
    i = j
  }
  return partes.length > 1 ? partes.slice(0, -1).join(', ') + ' ou ' + partes.at(-1) : partes[0] || ''
}

// Avisos em português do que impede a Arena de começar. Vazio = tudo certo.
export function problemasEquipes(membros, cfg, tamanhosPermitidos = []) {
  const avisos = []
  const humanos = membros.filter((m) => !m.bot)
  const ok = tamanhosPermitidos.map(Number).filter((n) => n > 0)
  if (ok.length && !ok.includes(humanos.length)) {
    avisos.push(`Neste modo o grupo precisa ter ${descreverTamanhos(ok)} pessoas (agora são ${humanos.length}).`)
  }
  if (!cfg) return avisos
  const porEquipe = new Map()
  for (const m of membros) if (m.equipe > 0) porEquipe.set(m.equipe, (porEquipe.get(m.equipe) || 0) + 1)
  const incompletas = [...porEquipe].filter(([, n]) => n < cfg.vagas).sort((a, b) => a[0] - b[0])
  if (incompletas.length > 1) {
    avisos.push(`Só pode haver uma equipe incompleta, e agora são ${incompletas.length} ` +
      `(${incompletas.map(([e, n]) => `Equipe ${e}: ${n}/${cfg.vagas}`).join(', ')}). Juntem-se nas mesmas equipes.`)
  }
  return avisos
}

// Uma vaga ruim antes de trocar: devolve o motivo (texto) ou '' se pode.
export function motivoNaoTrocarVaga(lobby, equipe, lugar) {
  const t = lobby?.times
  if (!t || t.tipo !== 'equipes') return 'Este modo não tem escolha de equipe.'
  if (!Number.isInteger(equipe) || equipe < 1 || equipe > t.quantidade) return 'Equipe inválida.'
  if (!Number.isInteger(lugar) || lugar < 1 || lugar > t.vagas) return 'Vaga inválida.'
  const eu = lobby.membros.find((m) => m.souEu)
  if (eu && eu.equipe === equipe && eu.lugar === lugar) return 'Você já está nessa vaga.'
  if (eu?.lado === 'SPECTATOR') return 'Entre num time antes de escolher uma vaga. Espectadores não trocam de lugar com jogadores.'
  const dono = lobby.membros.find((m) => m.equipe === equipe && m.lugar === lugar)
  if (dono && dono.pronto === false) return 'Essa pessoa ainda não está pronta. Escolha uma vaga livre ou espere.'
  return ''
}

export function motivoNaoTrocarLado(lobby, lado) {
  const t = lobby?.times
  if (!t || t.tipo !== 'lados') return 'Este modo não tem escolha de time.'
  const L = t.lados.find((x) => x.id === lado)
  if (!L) return 'Time inválido.'
  if (t.meuLado === lado) return `Você já está em ${L.nome}.`
  if (L.max && lobby.membros.filter((m) => m.lado === lado).length >= L.max) return `${L.nome} está cheio.`
  return ''
}

// Lado de cada membro numa sala personalizada (as listas vêm em gameConfig).
export function ladoDe(g, m) {
  const igual = (x) => (m.puuid && x?.puuid === m.puuid) || (m.summonerId && x?.summonerId === m.summonerId) ||
    (m.botUuid && x?.botUuid === m.botUuid)
  if ((g?.customTeam100 || []).some(igual)) return 'TEAM1'
  if ((g?.customTeam200 || []).some(igual)) return 'TEAM2'
  if ((g?.customSpectators || []).some(igual) || m.isSpectator) return 'SPECTATOR'
  return ''
}

// Monta lobby.times (o que a tela precisa para desenhar e trocar).
export function montarTimes(g, membros, cfg) {
  const eu = membros.find((m) => m.souEu)
  if (g?.isCustom && (g.numberOfTeamsInLobby || 0) >= 2 && !cfg) {
    const max = g.maxTeamSize || g.numPlayersPerTeam || 0
    return {
      tipo: 'lados', meuLado: eu?.lado || '',
      lados: LADOS.filter((id) => id !== 'SPECTATOR' || (g.maxLobbySpectatorCount || 0) > 0)
        .map((id) => ({ id, nome: NOME_LADO[id], max: id === 'SPECTATOR' ? g.maxLobbySpectatorCount || 0 : max })),
    }
  }
  if (!cfg) return null
  return {
    tipo: 'equipes', quantidade: cfg.quantidade, vagas: cfg.vagas, minhaEquipe: eu?.equipe || 0,
    problemas: problemasEquipes(membros, cfg, g?.allowablePremadeSizes || []),
  }
}
