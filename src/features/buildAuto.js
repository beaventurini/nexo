// Importar runas, itens e feitiços sozinho (ligado por padrão: config `buildAutomatica`).
// Quando o jogador confirma o campeão, busca a build uma vez e grava a primeira opção (a mais usada).
// Nunca apaga página do jogador: sem página livre, só avisa. Se ele importar na mão, o automático não passa por cima.
const ESPERA_MS = 900

export function criarBuildAuto(lcu, acoes, emitir, { obterConfig, espera = ESPERA_MS, registrar = () => {} } = {}) {
  let jogo = 0, timer = null
  let visto = '' // o último estado da minha escolha, para o log dizer por que não importou
  const feitos = new Set() // campeões já resolvidos nesta seleção (automático ou na mão)
  let feiticosNaMao = false // trocou feitiço na mão nesta seleção: o automático não mexe mais neles

  let ultimos = new Set() // o que ficou resolvido na seleção que acabou de fechar
  let esperandoPartida = false

  // Bravura: a seleção acaba sem eu saber o campeão. Quando a partida começa a carregar, o LoL revela.
  async function naPartida() {
    const cfg = obterConfig()
    if (!cfg.buildAutomatica || cfg.buildItens === false || !acoes.arsenalDaPartida) return
    try {
      const r = await acoes.arsenalDaPartida({ jaFeito: (c) => feitos.has(c) || ultimos.has(c) })
      if (r) registrar(`build: arsenal criado no carregamento, campeão ${r.campeaoId}`)
    } catch (e) { registrar(`build: arsenal no carregamento falhou: ${String(e.message).slice(0, 120)}`) }
  }

  function limpar() {
    if (jogo) ultimos = new Set(feitos)
    if (jogo && !feitos.size && obterConfig().buildAutomatica) registrar(`build: a seleção acabou sem importar (${visto})`)
    clearTimeout(timer); timer = null; feitos.clear(); feiticosNaMao = false; jogo = 0; visto = ''; emitir('buildAuto', null)
  }

  // campeão já confirmado por mim nesta sessão, ou 0
  function confirmado(s) {
    const eu = (s.myTeam || []).find((m) => m.cellId === s.localPlayerCellId)
    if (!(eu?.championId > 0)) return 0
    const minhas = (s.actions || []).flat().filter((a) => a.actorCellId === s.localPlayerCellId && a.type === 'pick')
    // Na reta final os picks já acabaram, mesmo que o LoL ainda não tenha marcado o meu como concluído.
    const pronto = s.timer?.phase === 'FINALIZATION' || (minhas.length > 0 && minhas.every((a) => a.completed))
    return pronto ? eu.championId : 0
  }

  async function importar(campeaoId) {
    if (feitos.has(campeaoId) || !obterConfig().buildAutomatica) return
    feitos.add(campeaoId)
    emitir('buildAuto', { campeaoId, etapa: 'buscando' })
    let runas = false, itens = false, feiticos = false, erro = ''
    try {
      const b = await acoes.verBuild()
      if (b.campeaoId !== campeaoId) { feitos.delete(campeaoId); return } // trocou no meio: o próximo aviso resolve
      const cfg = obterConfig()
      const o = cfg.buildRunas === false ? null : b.runas[0]
      if (o) try { await acoes.importarRunas({ campeaoId, rota: b.temRotas ? b.rota : undefined, origem: o.origem, indice: o.indice }); runas = true } catch (e) { erro = e.message }
      if (b.itens && cfg.buildItens !== false) try { await acoes.importarItens({ campeaoId, rota: b.temRotas ? b.rota : undefined }); itens = true } catch (e) { erro ||= e.message }
      if (b.temFeiticos !== false && !feiticosNaMao && cfg.buildFeiticos !== false) try { await acoes.importarFeiticos({ campeaoId }); feiticos = true } catch (e) { erro ||= e.message }
      if (!b.runas[0] && !b.itens) erro ||= 'Não achei a build deste campeão agora.'
    } catch (e) { erro = e.message }
    const resumo = `automático: campeão ${campeaoId}, runas=${runas} itens=${itens} feitiços=${feiticos}${erro ? ' erro: ' + String(erro).slice(0, 120) : ''}`
    console.log(`[build] ${resumo}`)
    registrar(`build: ${resumo}`)
    if (jogo) emitir('buildAuto', { campeaoId, etapa: erro ? 'falhou' : 'feito', runas, itens, feiticos, mensagem: String(erro || '').slice(0, 200) })
  }

  lcu.on('evento', ({ uri, eventType, data }) => {
    if (uri === '/lol-gameflow/v1/gameflow-phase') {
      if (data === 'ChampSelect') { esperandoPartida = true; ultimos = new Set() }
      else if ((data === 'GameStart' || data === 'InProgress') && esperandoPartida) { esperandoPartida = false; naPartida() }
      else if (data !== 'GameStart' && data !== 'InProgress') esperandoPartida = false // saiu da seleção sem jogo
      return
    }
    if (uri !== '/lol-champ-select/v1/session') return
    if (eventType === 'Delete' || !data) { if (jogo) limpar(); return }
    const id = data.gameId || 1
    if (id !== jogo) { if (jogo) limpar(); jogo = id }
    if (!obterConfig().buildAutomatica) return
    const c = confirmado(data)
    const eu = (data.myTeam || []).find((m) => m.cellId === data.localPlayerCellId)
    visto = `campeão ${eu?.championId || 0}, etapa ${String(data.timer?.phase || '?').slice(0, 30)}`
    if (!c || feitos.has(c)) return
    clearTimeout(timer) // no ARAM dá para trocar de campeão várias vezes: vale o último
    timer = setTimeout(() => importar(c).catch(() => {}), espera)
  })
  lcu.on('desconectado', limpar)

  return { manual(campeaoId) { if (Number.isInteger(campeaoId)) feitos.add(campeaoId) }, feiticosManuais() { feiticosNaMao = true } }
}
