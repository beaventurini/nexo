// Missões (a janela "Objetivos" do client). Só leitura: o progresso e a entrega dos prêmios são do próprio LoL.
// Formato conferido no LoL em 24/12/2026: /lol-objectives/v1/objectives/{lol|jade|tft}
//   [{ objectivesCategories: [{ id, categoryName, objectives: [{ localizedTitle, missions: [...] }] }] }]
// Nas categorias de passe, o id é o mesmo do evento em /lol-event-hub: é de lá que vem o nível.
import { ErroUsuario } from './acoes.js'

const FASES_BLOQUEADAS = new Set(['ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'])
const ABAS = [['lol', 'LoL'], ['jade', 'Classic'], ['tft', 'TFT']]
const lista = (v) => (Array.isArray(v) ? v : [])
const inteiro = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
const texto = (t, max = 160) => String(t || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const imagem = (v) => (typeof v === 'string' && /^\/lol-game-data\/assets\/.+\.(png|jpe?g|webp|svg)$/i.test(v) ? v : '')

function traduzirMissao(m) {
  const crus = lista(m?.objectives)
  const contagem = (o) => ({ agora: inteiro(o?.progress?.currentProgress), total: inteiro(o?.progress?.totalCount) || 1 })
  const comTexto = crus.map((o) => ({ texto: texto(o?.description), ...contagem(o) })).filter((o) => o.texto)
  // "3 of ALL": dezenas de objetivos sem texto (um por campeão). Vira um só: quantos dos 3 já foram.
  const deTodos = /^(\d+) of ALL$/i.exec(m?.completionExpression || '')
  const objetivos = deTodos && !comTexto.length
    ? [{ texto: texto(m.description), agora: Math.min(Number(deTodos[1]), crus.map(contagem).filter((o) => o.agora >= o.total).length), total: Number(deTodos[1]) }]
    : comTexto
  if (!objetivos.length && !texto(m?.title)) return null
  return {
    id: String(m.id || ''), titulo: texto(m.title, 90), detalhe: deTodos ? '' : texto(m.description, 220),
    feita: m.status === 'COMPLETED', escolher: m.status === 'SELECT_REWARDS', fim: inteiro(m.endTime),
    ou: / OR /i.test(m.completionExpression || ''), objetivos,
    premios: lista(m.rewards).map((r) => ({ nome: texto(r?.description, 70), quantidade: inteiro(r?.quantity), imagem: imagem(r?.iconUrl) })).filter((r) => r.nome).slice(0, 4),
    arte: imagem(m.media?.backgroundUrl),
  }
}

export function traduzirObjetivos(dados, agora = Date.now()) {
  return lista(dados).flatMap((x) => lista(x?.objectivesCategories))
    .filter((c) => c && !(c.endDate < agora))
    .map((c) => ({
      id: String(c.id || ''), nome: texto(c.categoryName, 60), icone: imagem(c.categorySectionImage), arte: imagem(c.overrideBackgroundImage),
      passe: c.categoryType === 'kEventHubConfiguration',
      grupos: lista(c.objectives).filter((g) => g && g.isEnabled !== false && !(g.endDate < agora))
        .sort((a, b) => (a.priority || 0) - (b.priority || 0))
        .map((g) => {
          // missão que venceu sem ser feita já não conta
          const missoes = lista(g.missions).filter((m) => m?.status === 'COMPLETED' || m?.status === 'SELECT_REWARDS' || (m?.status === 'PENDING' && !(m.endTime < agora))).map(traduzirMissao).filter(Boolean)
          return { nome: texto(lista(g.localizedTitle)[0], 40), renova: !!g.isPooledMission, faltam: missoes.filter((m) => !m.feita).length, missoes }
        }).filter((g) => g.nome && g.missoes.length),
    })).filter((c) => c.nome && c.grupos.length)
}

export function criarMissoes(lcu, estado) {
  return {
    async ver() {
      if (!lcu.conectado) throw new ErroUsuario('O LoL está fechado. Abra o LoL e faça login.', 503)
      if (FASES_BLOQUEADAS.has(estado.faseAtual())) throw new ErroUsuario('As missões voltam depois da partida.', 409)
      const abas = [], lidas = await Promise.all(ABAS.map(([k]) => lcu.obter('/lol-objectives/v1/objectives/' + k)))
      if (!lidas.some(Array.isArray)) throw new ErroUsuario('Não consegui carregar as missões agora.', 503)
      for (const [i, [chave, nome]] of ABAS.entries()) {
        const categorias = traduzirObjetivos(lidas[i])
        await Promise.all(categorias.filter((c) => c.passe).map(async (c) => {
          const p = await lcu.obter(`/lol-event-hub/v1/events/${encodeURIComponent(c.id)}/reward-track/progress`)
          if (inteiro(p?.totalLevelXP)) c.nivel = { agora: inteiro(p.level), xp: inteiro(p.currentLevelXP), total: inteiro(p.totalLevelXP) }
        }))
        if (categorias.length) abas.push({ chave, nome, categorias })
      }
      return { abas, faltam: abas.reduce((t, a) => t + a.categorias.reduce((n, c) => n + c.grupos.reduce((q, g) => q + g.faltam, 0), 0), 0) }
    },
  }
}
