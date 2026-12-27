// As configurações do client do LoL que os vídeos do usuário mostram: conversa, notificações, voz e as da partida.
// Só as da lista abaixo podem ser lidas ou mudadas; cada mudança é um clique e é conferida relendo o LoL.
import { ErroUsuario } from './acoes.js'

const EM_PARTIDA = new Set(['GameStart', 'InProgress', 'Reconnect', 'WaitingForStats'])
const VOZ = '/lol-premade-voice/v1/'
const bool = { tipo: 'bool' }
const jogo = (secao, chave, nome, extra = bool) => [`jogo.${secao}.${chave}`, { grupo: extra.grupo, onde: 'jogo', secao, chave, nome, ...extra }]
const volume = (chave, nome) => [`jogo.Volume.${chave}Volume`, { grupo: 'somJogo', onde: 'jogo', secao: 'Volume', chave: chave + 'Volume', nome, tipo: 'pct', mudo: chave + 'Mute' }]
const chat = (chave, nome, inverso = false) => ['chat.' + chave, { grupo: 'conversa', onde: 'chat', chave, nome, tipo: 'bool', inverso }]
const nota = (chave, nome) => ['nota.' + chave, { grupo: 'notificacoes', onde: 'nota', chave, nome, tipo: 'bool', inverso: true }]
const voz = (chave, nome, caminho, corpo = bool) => ['voz.' + chave, { grupo: 'voz', onde: 'voz', chave, nome, caminho, ...corpo }]
const tela = { grupo: 'interface', tipo: 'bool' }, jogar = { grupo: 'jogo', tipo: 'bool' }

export const GRUPOS = [['conversa', 'Conversa e amigos'], ['notificacoes', 'Notificações'], ['voz', 'Voz'], ['somJogo', 'Áudio da partida'], ['interface', 'Interface da partida'], ['jogo', 'Jogo']]
export const OPCOES = Object.freeze(Object.fromEntries([
  chat('chatFilterDisabled', 'Filtro de linguagem na conversa', true), chat('linkClickWarningEnabled', 'Avisar antes de abrir um link'),
  chat('messageNotificationsEnabled', 'Avisar quando chegar mensagem'), chat('friendRequestToastsDisabled', 'Avisar quando chegar pedido de amizade', true),
  chat('showWhenTypingEnabled', 'Mostrar quando estou digitando'), chat('moreUnreadsEnabled', 'Mostrar o aviso de mais mensagens não lidas'),
  nota('disableEsportsNotifications', 'Notificações de eSports'), nota('disableCollectionsNotifications', 'Notificações da Coleção'),
  voz('autoJoin', 'Entrar sozinho na voz do grupo', 'self/autoJoin'), voz('autoJoinTeamVoice', 'Entrar sozinho na voz da equipe', 'self/autoJoinTeamVoice'),
  voz('muteOnConnect', 'Entrar com o microfone mutado', 'self/muteOnConnect'),
  volume('Master', 'Volume geral'), volume('Music', 'Música'), volume('Announcer', 'Locutor'), volume('Voice', 'Vozes dos campeões'), volume('Sfx', 'Efeitos sonoros'),
  volume('Ambience', 'Som ambiente'), volume('Pings', 'Alertas'), volume('Notifications', 'Notificações'),
  jogo('HUD', 'ShowTimestamps', 'Mostrar a hora na conversa', tela), jogo('HUD', 'ShowTeamFramesOnLeft', 'Quadros da equipe à esquerda', tela), jogo('HUD', 'FlipMiniMap', 'Minimapa à esquerda', tela),
  jogo('HUD', 'MirroredScoreboard', 'Placar espelhado', tela), jogo('HUD', 'ShowSpellCosts', 'Mostrar o custo das habilidades', tela), jogo('HUD', 'DrawHealthBars', 'Mostrar barras de vida', tela),
  jogo('HUD', 'ShowNeutralCamps', 'Mostrar acampamentos no minimapa', tela), jogo('HUD', 'FlashScreenWhenDamaged', 'Piscar a tela ao levar dano', tela),
  jogo('HUD', 'FlashScreenWhenStunned', 'Piscar a tela ao levar controle', tela), jogo('LossOfControl', 'LossOfControlEnabled', 'Avisar perda de controle', tela),
  jogo('General', 'AutoAcquireTarget', 'Ataque automático', jogar), jogo('General', 'PredictMovement', 'Previsão de movimento', jogar), jogo('General', 'ShowTurretRangeIndicators', 'Alcance das torres', jogar),
  jogo('General', 'RecommendJunglePaths', 'Caminhos recomendados na selva', jogar), jogo('General', 'SnapCameraOnRespawn', 'Câmera volta ao campeão ao renascer', jogar),
  jogo('General', 'RelativeTeamColors', 'Cores relativas da equipe', jogar), jogo('General', 'HideEyeCandy', 'Esconder enfeites do mapa', jogar), jogo('HUD', 'ShowAttackRadius', 'Mostrar alcance do ataque', jogar),
  jogo('General', 'WaitForVerticalSync', 'Sincronização vertical', jogar),
]))
const evento = (chave, nome, secao = 'GameEvents') => [chave, { chave, nome, secao }]
export const ATALHOS = Object.freeze(Object.fromEntries([
  evento('evtCastSpell1', 'Habilidade 1 (Q)'), evento('evtCastSpell2', 'Habilidade 2 (W)'), evento('evtCastSpell3', 'Habilidade 3 (E)'), evento('evtCastSpell4', 'Ultimate (R)'),
  evento('evtCastAvatarSpell1', 'Feitiço 1'), evento('evtCastAvatarSpell2', 'Feitiço 2'), evento('evtUseItem1', 'Item 1'), evento('evtUseItem2', 'Item 2'), evento('evtUseItem3', 'Item 3'), evento('evtUseItem4', 'Item 4'),
  evento('evtUseItem5', 'Item 5'), evento('evtUseItem6', 'Item 6'), evento('evtUseVisionItem', 'Sentinela'), evento('evtUseItem7', 'Voltar à base'), evento('evtOpenShop', 'Abrir a loja'), evento('evtShowScoreBoard', 'Placar'),
  evento('evtPlayerStopPosition', 'Parar'), evento('evtPlayerHoldPosition', 'Manter posição'), evento('evtPlayerAttackMove', 'Mover atacando'), evento('evtCameraLockToggle', 'Travar a câmera'), evento('evtCameraSnap', 'Centralizar a câmera'),
  evento('evtShowCharacterMenu', 'Dados do campeão'), evento('evtChatHistory', 'Histórico da conversa'), evento('evtRadialEmoteOpen', 'Roda de emotes'), evento('evntPlayerPingCursor', 'Alerta'), evento('evtPlayerPingMIA', 'Alerta: sumiu'),
  evento('evtPlayerPingOMW', 'Alerta: a caminho'), evento('evtPlayerPingComeHere', 'Alerta: ajuda'), evento('evtPushToTalk', 'Falar com o grupo'), evento('evtPushToTalkTeam', 'Falar com a equipe'),
]))
export const TECLA = /^(?:\[(?:Ctrl|Shift|Alt)\])?\[(?:[a-z0-9]|F(?:[1-9]|1[0-2])|Space|Tab)\]$/
const ENTRADAS = '/lol-game-settings/v1/input-settings'
const CAMINHO = { jogo: '/lol-game-settings/v1/game-settings', chat: '/lol-chat/v1/settings', nota: '/lol-settings/v2/account/LCUPreferences/lol-notifications', voz: VOZ + 'settings' }

export function criarClienteLol(lcu, estado) {
  let ocupado = false
  async function pedir(metodo, caminho, corpo) {
    if (!lcu.conectado) throw new ErroUsuario('O LoL não está conectado.', 409)
    try { return await lcu.pedir(metodo, caminho, corpo) } catch { throw new ErroUsuario('O LoL não respondeu.', 503) }
  }
  async function ler(onde) {
    const r = await pedir('GET', CAMINHO[onde])
    return r.status === 200 && r.dados ? r.dados : null
  }
  function valorDe(o, dados) {
    if (!dados) return null
    const v = o.onde === 'jogo' ? dados[o.secao]?.[o.chave] : o.onde === 'nota' ? !!dados.data?.[o.chave] : dados[o.chave]
    if (o.tipo === 'pct') return typeof v === 'number' ? Math.round(Math.min(1, Math.max(0, v)) * 100) : null
    return typeof v === 'boolean' ? v !== !!o.inverso : null
  }
  async function consultar() {
    const lidos = Object.fromEntries(await Promise.all(Object.keys(CAMINHO).map(async (k) => [k, await ler(k).catch(() => null)])))
    if (!Object.values(lidos).some(Boolean)) throw new ErroUsuario('O LoL ainda não carregou as configurações.', 503)
    const microfones = await pedir('GET', VOZ + 'capturedevices').then((r) => (Array.isArray(r.dados) ? r.dados : []), () => [])
    return {
      emPartida: EM_PARTIDA.has(estado.faseAtual()),
      grupos: GRUPOS.map(([id, nome]) => ({ id, nome, opcoes: Object.entries(OPCOES).filter(([, o]) => o.grupo === id).map(([k, o]) => ({ id: k, nome: o.nome, tipo: o.tipo, valor: valorDe(o, lidos[o.onde]) })).filter((o) => o.valor !== null) })).filter((g) => g.opcoes.length),
      microfones: microfones.filter((m) => m.usable !== false).map((m) => ({ id: m.handle, nome: m.name, atual: !!m.is_current_device })),
    }
  }
  async function alterar({ id, valor } = {}) {
    const o = Object.hasOwn(OPCOES, id) ? OPCOES[id] : null
    const certo = o && (o.tipo === 'pct' ? Number.isInteger(valor) && valor >= 0 && valor <= 100 : typeof valor === 'boolean')
    if (!certo) throw new ErroUsuario('Opção inválida.', 400)
    if (o.onde === 'jogo' && EM_PARTIDA.has(estado.faseAtual())) throw new ErroUsuario('Durante a partida, mude pelo menu do próprio jogo.', 409)
    if (ocupado) throw new ErroUsuario('Espere a mudança anterior terminar.', 409)
    ocupado = true
    try {
      const cru = o.tipo === 'pct' ? valor / 100 : valor !== !!o.inverso
      let r
      if (o.onde === 'jogo') {
        r = await pedir('PATCH', CAMINHO.jogo, { [o.secao]: { [o.chave]: cru } })
        if (r.status < 300) await pedir('POST', '/lol-game-settings/v1/save').catch(() => {})
      } else if (o.onde === 'chat') r = await pedir('PUT', CAMINHO.chat, { [o.chave]: cru })
      else if (o.onde === 'nota') r = await pedir('PATCH', CAMINHO.nota, { schemaVersion: 1, data: { [o.chave]: cru } })
      else r = await pedir('PUT', VOZ + o.caminho, cru)
      if (r.status >= 300) throw new ErroUsuario('O LoL recusou a mudança.', 409)
      let agora = null
      for (let i = 0; i < 5; i++) {
        agora = valorDe(o, await ler(o.onde))
        if (agora === valor) return { ok: true, valor: agora }
        await new Promise((f) => setTimeout(f, 200))
      }
      throw new ErroUsuario('O LoL não confirmou a mudança. Confira antes de repetir.', 502)
    } finally { ocupado = false }
  }
  async function microfone({ id } = {}) {
    const l = await pedir('GET', VOZ + 'capturedevices')
    if (!Array.isArray(l.dados) || !l.dados.some((m) => m.handle === id && m.usable !== false)) throw new ErroUsuario('Microfone não encontrado.', 400)
    const r = await pedir('PUT', VOZ + 'capturedevices', id)
    if (r.status >= 300) throw new ErroUsuario('O LoL não aceitou esse microfone.', 409)
    return { ok: true }
  }
  // volta ao padrão do LoL só as opções desse grupo (as da partida; o LoL informa o padrão de cada uma)
  async function restaurar({ grupo } = {}) {
    const lista = Object.values(OPCOES).filter((o) => o.onde === 'jogo' && o.grupo === grupo)
    if (!lista.length) throw new ErroUsuario('Esse grupo não tem padrão para restaurar.', 400)
    if (EM_PARTIDA.has(estado.faseAtual())) throw new ErroUsuario('Durante a partida, mude pelo menu do próprio jogo.', 409)
    const e = await pedir('GET', '/lol-game-settings/v1/game-settings-schema')
    const mudanca = {}
    for (const o of lista) {
      const p = e.dados?.[o.secao]?.[o.chave]?.default
      if (typeof p === (o.tipo === 'pct' ? 'number' : 'boolean')) (mudanca[o.secao] ??= {})[o.chave] = p
    }
    if (!Object.keys(mudanca).length) throw new ErroUsuario('O LoL não informou os padrões.', 503)
    const r = await pedir('PATCH', CAMINHO.jogo, mudanca)
    if (r.status >= 300) throw new ErroUsuario('O LoL recusou a mudança.', 409)
    await pedir('POST', '/lol-game-settings/v1/save').catch(() => {})
    return consultar()
  }

  // ---------- atalhos de teclado da partida ----------
  async function lerEntradas() {
    const r = await pedir('GET', ENTRADAS)
    if (r.status !== 200 || !r.dados?.GameEvents) throw new ErroUsuario('O LoL ainda não carregou os atalhos.', 503)
    return r.dados
  }
  const limpa = (v) => (typeof v === 'string' && !/<unbound>/i.test(v) ? v.replace(/\s+/g, '').replace(/,$/, '') : '')
  async function atalhos() {
    const d = await lerEntradas()
    return { emPartida: EM_PARTIDA.has(estado.faseAtual()), lista: Object.values(ATALHOS).filter((a) => a.chave in (d[a.secao] || {})).map((a) => ({ id: a.chave, nome: a.nome, tecla: limpa(d[a.secao][a.chave]) })) }
  }
  async function mudarAtalho({ id, tecla } = {}) {
    const a = Object.hasOwn(ATALHOS, id) ? ATALHOS[id] : null
    if (!a || typeof tecla !== 'string' || !TECLA.test(tecla)) throw new ErroUsuario('Esse atalho não dá para usar. Tente uma letra, número, F1 a F12, espaço ou Tab.', 400)
    if (EM_PARTIDA.has(estado.faseAtual())) throw new ErroUsuario('Durante a partida, mude pelo menu do próprio jogo.', 409)
    if (ocupado) throw new ErroUsuario('Espere a mudança anterior terminar.', 409)
    ocupado = true
    try {
      const d = await lerEntradas()
      if (!(a.chave in (d[a.secao] || {}))) throw new ErroUsuario('O LoL não tem mais esse atalho.', 409)
      // tecla já em uso: não rouba de outro comando sem a pessoa saber
      for (const [s, l] of Object.entries(d)) for (const [k, v] of Object.entries(l || {})) {
        if (s === 'WASD' || s === 'ShopEvents' || k === a.chave || !limpa(v).toLowerCase().split(',').includes(tecla.toLowerCase())) continue
        throw new ErroUsuario(`Essa tecla já é de "${ATALHOS[k]?.nome || 'outro comando do jogo'}". Mude aquele primeiro.`, 409)
      }
      const r = await pedir('PATCH', ENTRADAS, { [a.secao]: { [a.chave]: tecla } })
      if (r.status >= 300) throw new ErroUsuario('O LoL recusou a mudança.', 409)
      await pedir('POST', '/lol-game-settings/v1/save').catch(() => {})
      if (limpa((await lerEntradas())[a.secao]?.[a.chave]).toLowerCase() !== tecla.toLowerCase()) throw new ErroUsuario('O LoL não confirmou a mudança.', 502)
      return { ok: true }
    } finally { ocupado = false }
  }
  return { consultar, alterar, microfone, restaurar, atalhos, mudarAtalho }
}
