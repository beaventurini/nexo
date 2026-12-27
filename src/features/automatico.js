// Lista de prioridade automática na seleção de campeões.
// Faz só o que o usuário faria clicando: marca a intenção e, depois de uma contagem
// que ele pode cancelar, confirma. Pula campeão banido, já escolhido, marcado por um
// aliado (ex.: o parceiro da Arena) e que o usuário não pode escolher/banir.
// Evento emitido: 'automatico' = null ou
//   {tipo: 'ban'|'pick'|'intencao', campeaoId, travaEmSegundos, etapa: 'contando'|'marcado'|'feito'|'cancelado'|'sem-opcao'}
import { obterConfig, ROTAS_PRIORIDADE } from './config.js'
import { CARTAS, cartasAram, ehAram } from './aram.js'

export function criarAutomatico(lcu, emitir, { melhores } = {}) {
  const ligado = () => { const c = obterConfig(); return !!(c.prioridade?.ativo || c.melhorPickAuto || c.melhorBanAuto) }
  // A lista que vale nesta seleção: a sua (se ligada) e, depois dela, os melhores da sua rota (se pedido).
  async function listaDaVez(s) {
    const c = obterConfig(), sua = c.prioridade
    const base = { ...sua, ativo: ligado(), picks: sua.ativo ? sua.picks : [], bans: sua.ativo ? sua.bans : [] }
    if (!(c.melhorPickAuto || c.melhorBanAuto) || !melhores) return base
    const rota = String((s.myTeam || []).find((m) => m.cellId === s.localPlayerCellId)?.assignedPosition || '').toUpperCase()
    if (!ROTAS_PRIORIDADE.includes(rota)) return base // sem rota (ARAM, às cegas): não há o que indicar
    const m = await melhores(rota).catch(() => null)
    if (!m) return base
    const juntar = (a, b) => [...new Set([...a, ...b])]
    return { ...base, picks: c.melhorPickAuto ? juntar(base.picks, m.picks) : base.picks, bans: c.melhorBanAuto ? juntar(base.bans, m.bans) : base.bans }
  }
  let contagem = null          // { acaoId, tipo, campeaoId, timer, fim }
  const canceladas = new Set() // ids de ação em que o usuário cancelou o automático
  const feitas = new Set()     // ids de ação já resolvidas (intenção de planejamento, ban/pick confirmados)
  let rodando = false, pendente = null
  let listas = { chave: '', pick: [], ban: [] }
  // Bug 17 (18/12): a escolha manual sempre vence. Quando o usuário escolhe/bane na mão
  // (no Nexo ou no client pesado), o automático daquele tipo para até o fim da seleção.
  const paradas = { pick: false, ban: false }
  const ultimoAuto = new Map() // id da ação -> Set dos campeões que o automático marcou nela
  const tipoDe = (t) => (t === 'ban' ? 'ban' : 'pick') // 'intencao' conta como pick

  const avisar = (d) => emitir('automatico', d)

  function pararContagem() {
    if (contagem) { clearTimeout(contagem.timer); contagem = null }
  }

  // Sempre busca na hora: na virada de etapa o client manda por um instante listas
  // vazias ou com 1 item (visto em 16/12/2026), então nada de guardar em cache.
  async function listasDaEtapa(chave, s) {
    if (ehAram(s)) {
      const cartas = cartasAram(await lcu.obter(CARTAS))
      return { podePick: id => cartas.includes(id), podeBan: () => false }
    }
    const [pick, ban] = await Promise.all([
      lcu.obter('/lol-champ-select/v1/pickable-champion-ids'),
      lcu.obter('/lol-champ-select/v1/bannable-champion-ids'),
    ])
    listas = { chave, pick: Array.isArray(pick) ? pick : [], ban: Array.isArray(ban) ? ban : [] }
    // Lista vazia ou com 1 item = transitória (visto na virada de etapa): não filtra por ela.
    // Lista curta de verdade existe: na Arena da Bravura só dá para escolher 5 campeões (16/12).
    listas.podePick = (id) => listas.pick.length <= 1 || listas.pick.includes(id)
    listas.podeBan = (id) => listas.ban.length <= 1 || listas.ban.includes(id)
    return listas
  }

  // Bravura (-3) na lista de picks: só nas filas em que ela foi vista funcionando.
  // 1740 = Arena da Bravura (gravação de 16/12). Em outra fila, pula para o próximo da lista.
  const BRAVURA = -3
  // 18/12: o usuário pediu a Bravura também na Arena normal (1700/1710) e na Arena 3x6 (1750).
  const FILAS_BRAVURA = new Set([1700, 1710, 1740, 1750])
  const aceitaBravura = (s) => FILAS_BRAVURA.has(s.queueId)
  // Rota por campeão (pedido 23/12): vale só se a MINHA rota nesta partida estiver marcada para ele.
  // Modo sem rota (ARAM, Arena, às cegas): o LoL não diz a rota, então vale a lista inteira.
  function serveNaRota(cfg, tipo, id, s) {
    const rotas = cfg.rotas?.[tipo === 'ban' ? 'bans' : 'picks']?.[id]
    if (!rotas?.length) return true
    const minha = String((s.myTeam || []).find((m) => m.cellId === s.localPlayerCellId)?.assignedPosition || '').toUpperCase()
    return !ROTAS_PRIORIDADE.includes(minha) || rotas.includes(minha)
  }
  function primeiroPick(cfg, l, s, { banidos, escolhidos, intencaoAliados }) {
    return cfg.picks.find((id) => (id === BRAVURA ? aceitaBravura(s)
      : serveNaRota(cfg, 'pick', id, s) && l.podePick(id) && !banidos.has(id) && !escolhidos.has(id) && !intencaoAliados.has(id)))
  }

  function ocupados(s) {
    const acoes = (s.actions || []).flat()
    const eu = s.localPlayerCellId
    const banidos = new Set(acoes.filter((a) => a.type === 'ban' && a.completed && a.championId > 0).map((a) => a.championId))
    for (const x of [...(s.bans?.myTeamBans || []), ...(s.bans?.theirTeamBans || [])]) if (x > 0) banidos.add(x)
    const escolhidos = new Set()
    for (const m of [...(s.myTeam || []), ...(s.theirTeam || [])]) if (m.cellId !== eu && m.championId > 0) escolhidos.add(m.championId)
    for (const a of acoes) if (a.type === 'pick' && a.completed && a.actorCellId !== eu && a.championId > 0) escolhidos.add(a.championId)
    const intencaoAliados = new Set((s.myTeam || []).filter((m) => m.cellId !== eu && m.championPickIntent > 0).map((m) => m.championPickIntent))
    for (const m of s.myTeam || []) if (m.cellId !== eu && m.championId > 0) intencaoAliados.add(m.championId)
    return { banidos, escolhidos, intencaoAliados }
  }

  // tipo: 'pick' ou 'ban'. Não manda nada se o usuário já assumiu esse tipo na mão.
  async function patch(acaoId, corpo, tipo) {
    if (paradas[tipo] || canceladas.has(acaoId)) return false
    if (!ultimoAuto.has(acaoId)) ultimoAuto.set(acaoId, new Set())
    ultimoAuto.get(acaoId).add(corpo.championId)
    // Timeout ou queda não pode travar o automático (contagem presa em "travando"): conta como falha.
    const r = await lcu.pedir('PATCH', `/lol-champ-select/v1/session/actions/${acaoId}`, corpo).catch(() => ({ status: 0 }))
    return r.status >= 200 && r.status < 300
  }

  // O usuário assumiu (pick ou ban): para o automático desse tipo e a contagem dele.
  function assumirManual(tipo, campeaoId = 0) {
    paradas[tipo] = true
    if (contagem && tipoDe(contagem.tipo) === tipo) {
      canceladas.add(contagem.acaoId)
      const t = contagem.tipo
      pararContagem()
      avisar({ tipo: t, campeaoId, travaEmSegundos: 0, etapa: 'cancelado' })
    }
  }

  // Campeão na ação que não foi o automático que pôs = o usuário mexeu (client pesado ou Nexo).
  // Guarda todos os que o automático já pôs na ação: um aviso atrasado do client com a
  // intenção antiga não pode parecer "mexida manual".
  function mexidaManual(a) {
    return !!a && a.championId > 0 && !ultimoAuto.get(a.id)?.has(a.championId)
  }

  function iniciarContagem(acao, tipo, campeaoId, s) {
    const cfg = obterConfig().prioridade
    const restante = Math.floor((s.timer?.adjustedTimeLeftInPhase || 0) / 1000)
    // Nunca deixa a contagem passar do tempo: trava com folga de 2 s.
    const segundos = Math.max(1, Math.min(cfg.segundos, restante - 2))
    pararContagem()
    const fim = Date.now() + segundos * 1000
    contagem = {
      acaoId: acao.id, tipo, campeaoId, fim,
      timer: setTimeout(() => travar(acao.id, tipo, campeaoId).catch((e) => {
        console.log(`[automático] erro ao travar: ${e.message}`)
        if (contagem?.acaoId === acao.id) contagem = null
        avisar({ tipo, campeaoId, travaEmSegundos: 0, etapa: 'falhou' })
      }), segundos * 1000),
    }
    avisar({ tipo, campeaoId, travaEmSegundos: segundos, etapa: 'contando' })
  }

  async function travar(acaoId, tipo, campeaoId) {
    if (!contagem || contagem.acaoId !== acaoId) return
    // A contagem continua "viva" (travando) até a confirmação: assim o Cancelar do
    // último meio segundo ainda vale.
    contagem.travando = true
    const fim = () => { if (contagem?.acaoId === acaoId) contagem = null }
    // Lista desligada durante a contagem também cancela (nunca travar depois que o jogador desligou).
    const cancelada = () => canceladas.has(acaoId) || paradas[tipoDe(tipo)] || !ligado()
    // Confere de novo antes de travar: a seleção pode ter mudado durante a contagem.
    const s = await lcu.obter('/lol-champ-select/v1/session')
    const a = (s?.actions || []).flat().find((x) => x.id === acaoId)
    if (cancelada()) { fim(); return }
    if (a && !a.completed && a.championId > 0 && a.championId !== campeaoId) { fim(); assumirManual(tipoDe(tipo), a.championId); return }
    if (!a || a.completed || !a.isInProgress || a.championId !== campeaoId) { fim(); avisar(null); return }
    const { banidos, escolhidos, intencaoAliados } = ocupados(s)
    // vale para ban também (pedido 20/12): aliado declarou o campeão durante a contagem → não bane, vai para o próximo
    // e a rota pode ter mudado (troca de rota com um aliado)
    if (banidos.has(campeaoId) || escolhidos.has(campeaoId) || intencaoAliados.has(campeaoId) || !serveNaRota(obterConfig().prioridade, tipo, campeaoId, s)) {
      fim()
      processar(s) // o campeão ficou indisponível: tenta o próximo da lista
      return
    }
    for (let i = 0; i < 2; i++) {
      if (cancelada()) { fim(); return }
      await patch(acaoId, { championId: campeaoId, completed: true }, tipoDe(tipo))
      await new Promise((ok) => setTimeout(ok, 500))
      const s2 = await lcu.obter('/lol-champ-select/v1/session')
      const a2 = (s2?.actions || []).flat().find((x) => x.id === acaoId)
      if (!a2 || a2.completed) { fim(); feitas.add(acaoId); avisar({ tipo, campeaoId, travaEmSegundos: 0, etapa: 'feito' }); return }
      // Não travou e o usuário trocou o campeão nesse meio-tempo: a escolha dele vence.
      if (a2.championId !== campeaoId && a2.championId > 0) { fim(); assumirManual(tipoDe(tipo), a2.championId); return }
    }
    fim()
    avisar({ tipo, campeaoId, travaEmSegundos: 0, etapa: 'falhou' })
  }

  async function decidir(s) {
    const cfg = s && Array.isArray(s.myTeam) && ligado() ? await listaDaVez(s) : { ativo: false }
    // Lista desligada (ou seleção acabou) no meio da contagem: para e tira a faixa "Banindo X em N" da tela.
    if (!cfg.ativo || !s || !Array.isArray(s.myTeam)) { if (contagem) { pararContagem(); avisar(null) } return }
    const eu = s.localPlayerCellId
    const acoes = (s.actions || []).flat()
    const etapa = s.timer?.phase || ''
    const minhaVez = acoes.find((a) => a.actorCellId === eu && a.isInProgress && !a.completed)
    const meuPick = acoes.find((a) => a.actorCellId === eu && a.type === 'pick' && !a.completed)
    const { banidos, escolhidos, intencaoAliados } = ocupados(s)

    // O usuário mexeu na mão (client pesado ou Nexo)? Então ele assume aquele tipo.
    for (const a of acoes) {
      if (a.actorCellId !== eu || a.completed || (a.type !== 'pick' && a.type !== 'ban')) continue
      if (!paradas[a.type] && mexidaManual(a)) assumirManual(a.type, a.championId)
    }
    if (contagem && paradas[tipoDe(contagem.tipo)]) pararContagem()

    const l = await listasDaEtapa(`${s.gameId}|${etapa}|${minhaVez?.id ?? ''}`, s)

    // Contagem em andamento: se o campeão ficou indisponível, cancela e escolhe outro.
    if (contagem?.travando) return // travar() cuida do resto
    if (contagem) {
      const ainda = minhaVez && minhaVez.id === contagem.acaoId
      const c = contagem.campeaoId
      const indisponivel = banidos.has(c) || escolhidos.has(c) || intencaoAliados.has(c) || !serveNaRota(cfg, contagem.tipo, c, s)
      if (ainda && !indisponivel && minhaVez.championId === c) return
      const tipoContagem = contagem.tipo
      pararContagem()
      if (ainda && minhaVez.championId !== c && !indisponivel) {
        // O usuário trocou o campeão na mão: respeita e desliga o automático para esta ação.
        canceladas.add(minhaVez.id); avisar({ tipo: tipoContagem, campeaoId: minhaVez.championId, travaEmSegundos: 0, etapa: 'cancelado' })
        return
      }
    }

    // Planejamento: só marca a intenção do primeiro pick disponível (nunca trava).
    if (etapa === 'PLANNING' && meuPick && !paradas.pick && !meuPick.championId && !feitas.has(`i${meuPick.id}`) && !canceladas.has(meuPick.id)) {
      // Intenção nunca é a Bravura (ela não tem "marcar sem travar" útil).
      const alvo = cfg.picks.find((id) => id > 0 && serveNaRota(cfg, 'pick', id, s) && l.podePick(id) && !banidos.has(id) && !escolhidos.has(id) && !intencaoAliados.has(id))
      feitas.add(`i${meuPick.id}`)
      if (alvo && await patch(meuPick.id, { championId: alvo }, 'pick') && !paradas.pick) avisar({ tipo: 'intencao', campeaoId: alvo, travaEmSegundos: 0, etapa: 'marcado' })
      return
    }

    if (!minhaVez || etapa === 'PLANNING' || feitas.has(minhaVez.id) || canceladas.has(minhaVez.id)) return
    if (paradas[tipoDe(minhaVez.type)]) return // o usuário assumiu: nada automático
    if (minhaVez.type === 'ban') {
      if (!cfg.bans.length) return
      const alvo = cfg.bans.find((id) => serveNaRota(cfg, 'ban', id, s) && l.podeBan(id) && !banidos.has(id) && !intencaoAliados.has(id))
      if (!alvo) { avisar({ tipo: 'ban', campeaoId: 0, travaEmSegundos: 0, etapa: 'sem-opcao' }); return }
      if (await patch(minhaVez.id, { championId: alvo }, 'ban') && !paradas.ban) iniciarContagem(minhaVez, 'ban', alvo, s)
    } else if (minhaVez.type === 'pick') {
      if (!cfg.picks.length) return
      // Se o usuário já marcou outro campeão por conta própria, não mexe.
      const minhaIntencaoManual = minhaVez.championId && !cfg.picks.includes(minhaVez.championId)
      if (minhaIntencaoManual) { canceladas.add(minhaVez.id); return }
      const alvo = primeiroPick(cfg, l, s, { banidos, escolhidos, intencaoAliados })
      if (!alvo) { avisar({ tipo: 'pick', campeaoId: 0, travaEmSegundos: 0, etapa: 'sem-opcao' }); return }
      if (await patch(minhaVez.id, { championId: alvo }, 'pick') && !paradas.pick) iniciarContagem(minhaVez, 'pick', alvo, s)
    }
  }

  // Processa só a sessão mais recente, uma de cada vez.
  async function processar(s) {
    pendente = { s }
    if (rodando) return
    rodando = true
    try {
      while (pendente) { const atual = pendente.s; pendente = null; try { await decidir(atual) } catch { /* tenta na próxima */ } }
    } finally { rodando = false }
  }

  lcu.on('evento', ({ uri, eventType, data }) => {
    if (uri !== '/lol-champ-select/v1/session') return
    if (eventType === 'Delete' || !data) { limparTudo(); return }
    // Os ids das ações recomeçam a cada partida: se o Delete se perder, limpa pela troca de gameId.
    if (data.gameId && data.gameId !== jogoAtual) { if (jogoAtual) limparTudo(); jogoAtual = data.gameId }
    processar(data)
  })
  let jogoAtual = 0
  function limparTudo() { pararContagem(); feitas.clear(); canceladas.clear(); ultimoAuto.clear(); paradas.pick = paradas.ban = false; jogoAtual = 0; avisar(null) }
  lcu.on('desconectado', limparTudo)

  return {
    // O usuário escolheu/baniu na mão pelo Nexo: chamado ANTES de mandar o pedido ao
    // client, para o automático não passar por cima no meio do caminho.
    manual(tipo) { assumirManual(tipoDe(tipo)) },
    // Botão "cancelar" da contagem: desliga o automático só para a ação atual.
    cancelar() {
      if (!contagem) return { ok: true, nadaParaCancelar: true }
      canceladas.add(contagem.acaoId)
      const { tipo, campeaoId } = contagem
      pararContagem()
      avisar({ tipo, campeaoId, travaEmSegundos: 0, etapa: 'cancelado' })
      return { ok: true }
    },
  }
}
