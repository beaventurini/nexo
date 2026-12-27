// Passe de batalha: ver os passes ativos e resgatar o que já está pronto. Nada de compra.
// Só busca quando a janela do passe pede. Formato conferido no LoL em 24/12/2026 (client 26.x):
//  - /lol-event-hub/v1/events, .../reward-track/{items, bonus-items, progress, unclaimed-rewards}
//  - estados de cada recompensa: Locked=0, Unlocked=1, Unselected=2, Selected=3 (Selected = já é sua).
//    "Unlocked" aparece também em nível que ainda não foi alcançado: por isso comparamos com o nível atual.
//    (Não usar progressRequired: nos níveis extras ele não acompanha o passProgress.)
//  - claim-all não recebe corpo nem devolve nada; o que ele faz só dá para conferir relendo o passe.
import { ErroUsuario } from './acoes.js'

const FASES_BLOQUEADAS = new Set(['ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'])
const espera = (ms) => new Promise((r) => setTimeout(r, ms))
const lista = (v) => (Array.isArray(v) ? v : [])
const inteiro = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
const imagem = (v) => (typeof v === 'string' && /\.(png|jpe?g|webp|svg)$/i.test(v) ? v : '')
const data = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null)
// O LoL deixa itens de rascunho em passes que ele mesmo não mostra.
const deVerdade = (o) => !!o?.rewardName && !/DO NOT TRANSLATE/i.test(o.rewardName)

function lerNivel(n, nivelAtual, extra) {
  const opcoes = lista(n?.rewardOptions).filter(deVerdade)
  const tags = lista(n?.rewardTags)
  // Várias recompensas no mesmo nível: "Multiple" = vêm todas; senão, é uma escolha do jogador.
  const escolha = tags.includes('Choice') || (opcoes.length > 1 && !tags.includes('Multiple'))
  const jaEscolheu = escolha && opcoes.some((o) => o.state === 'Selected')
  const alcancado = Number(n?.threshold) <= nivelAtual
  return {
    nivel: String(n?.threshold ?? ''), extra,
    premios: opcoes.map((o) => ({
      nome: o.rewardName, descricao: o.rewardDescription || '', imagem: imagem(o.thumbIconPath), pago: o.headerType === 'PREMIUM',
      estado: o.state === 'Selected' ? 'resgatada' : jaEscolheu ? 'naoEscolhida' : o.state === 'Locked' ? 'bloqueada'
        : !alcancado ? 'futura' : escolha ? 'escolha' : 'pronta',
    })),
  }
}

export function criarPasse(lcu, estado, { pausa = 700 } = {}) {
  let ocupado = false
  const base = (id) => `/lol-event-hub/v1/events/${encodeURIComponent(id)}/reward-track`

  function conferir() {
    if (!lcu.conectado) throw new ErroUsuario('O LoL está fechado. Abra o LoL e faça login.', 503)
    if (FASES_BLOQUEADAS.has(estado.faseAtual())) throw new ErroUsuario('O passe fica disponível depois da partida.', 409)
  }

  async function lerPasse(ev) {
    const info = ev.eventInfo || {}, b = base(ev.eventId)
    const [itens, extras, prog, pend] = await Promise.all(['/items', '/bonus-items', '/progress', '/unclaimed-rewards'].map((c) => lcu.obter(b + c)))
    if (!Array.isArray(itens) || !prog) return null
    const nivelAtual = inteiro(prog.level)
    const niveis = [...itens.map((n) => lerNivel(n, nivelAtual, false)), ...lista(extras).map((n) => lerNivel(n, nivelAtual, true))].filter((n) => n.premios.length)
    // Quem manda na contagem é o LoL. Sem nada pendente para ele, não prometemos recompensa pronta.
    const prontas = inteiro(pend?.rewardsCount ?? info.unclaimedRewardCount)
    if (!prontas) for (const n of niveis) for (const p of n.premios) if (p.estado === 'pronta') p.estado = 'alcancada'
    const xp = inteiro(prog.currentLevelXP), xpNivel = inteiro(prog.totalLevelXP)
    return {
      id: ev.eventId, nome: info.eventName || 'Passe', nivel: nivelAtual, totalNiveis: inteiro(prog.totalLevels), xp, xpNivel,
      fim: data(info.endDate), fimProgresso: data(info.progressEndDate),
      comprado: !!info.isPassPurchased, temPago: niveis.some((n) => n.premios.some((p) => p.pago)),
      prontas, escolhas: niveis.filter((n) => n.premios.some((p) => p.estado === 'escolha')).length, niveis,
    }
  }

  async function ler() {
    const eventos = await lcu.obter('/lol-event-hub/v1/events')
    if (!Array.isArray(eventos)) throw new ErroUsuario('Não consegui carregar o passe agora.', 503)
    const agora = Date.now()
    const ativos = eventos.filter((e) => typeof e?.eventId === 'string' && e.eventId && !(Date.parse(e.eventInfo?.endDate) < agora))
    const lidos = await Promise.all(ativos.map(lerPasse))
    const passes = lidos.filter((p) => p && (p.niveis.length || p.prontas))
    const incompleto = lidos.includes(null)
    if (incompleto && !passes.length) throw new ErroUsuario('Não consegui carregar o passe agora.', 503)
    // Com escolha pendente não resgatamos aquele passe: não sabemos se o LoL escolheria sozinho.
    return { passes, incompleto, prontas: passes.reduce((t, p) => t + (p.escolhas ? 0 : p.prontas), 0) }
  }

  async function consultar() { conferir(); return ler() }

  async function resgatar() {
    if (ocupado) throw new ErroUsuario('O resgate já está em andamento.', 409)
    ocupado = true
    try {
      conferir()
      const antes = await ler()
      const alvos = antes.passes.filter((p) => p.prontas && !p.escolhas)
      if (!alvos.length) throw new ErroUsuario('Não há recompensas prontas para resgatar aqui.', 409)
      // Um pedido por passe, sem repetir: resposta perdida pode ter sido um resgate que deu certo.
      for (const p of alvos) {
        const r = await lcu.pedir('POST', base(p.id) + '/claim-all', undefined, { timeout: 20000 }).catch(() => null)
        if (!(r?.status >= 200 && r.status < 300)) console.warn(`[passe] resgate recusado (${r?.status ?? 'sem resposta'})`)
      }
      // O LoL entrega aos poucos: espera zerar, com limite.
      for (let i = 0; i < 6; i++) {
        const faltam = await Promise.all(alvos.map((p) => lcu.obter(base(p.id) + '/unclaimed-rewards')))
        if (faltam.every((f) => f && !inteiro(f.rewardsCount))) break
        await espera(pausa)
      }
      const depois = await ler().catch(() => null)
      if (!depois) throw new ErroUsuario('Pedi o resgate, mas o LoL parou de responder. Abra o passe de novo para conferir.', 503)
      const resgatadas = []
      let quantidade = 0, restantes = 0
      for (const a of alvos) {
        const d = depois.passes.find((p) => p.id === a.id)
        if (!d) continue
        quantidade += Math.max(0, a.prontas - d.prontas); restantes += d.prontas
        const chave = (n, i) => `${n.extra}|${n.nivel}|${i}`
        const tinha = new Set(a.niveis.flatMap((n) => n.premios.map((p, i) => (p.estado === 'resgatada' ? chave(n, i) : ''))))
        for (const n of d.niveis) n.premios.forEach((p, i) => { if (p.estado === 'resgatada' && !tinha.has(chave(n, i))) resgatadas.push(p.nome) })
      }
      quantidade = Math.max(quantidade, resgatadas.length)
      if (!quantidade) throw new ErroUsuario('O LoL não confirmou o resgate. Confira no client completo.', 409)
      return { quantidade, resgatadas, restantes, passe: depois }
    } finally { ocupado = false }
  }

  return { consultar, resgatar }
}
