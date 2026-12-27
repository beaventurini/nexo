// Janela de build: tier list, build de qualquer campeão, aprimoramentos do ARAM e a partida atual.
// Só leitura. Para o OP.GG vai nome de campeão, rota e modo; nunca nome, conta ou id de jogador.
import { chamarOpgg, ROTAS_OPGG } from './builds.js'
import { ErroUsuario } from './acoes.js'
import { cartasDoCampeao, cartasDaArena, itensDaArena, buildDaArena, LETRAS } from './cartasOpgg.js'
import { CARTAS, cartasAram } from './aram.js'

const VALIDADE = 60 * 60 * 1000
const MODOS = ['ranked', 'aram', 'urf']
const MODO_DO_LOL = { ARAM: 'aram', KIWI: 'aram', URF: 'urf', ARURF: 'urf', CHERRY: 'arena' }
const CAMPOS = [
  'data.summary.average_stats.{win_rate,pick_rate,ban_rate,tier,rank,play}',
  'data.summary.positions[].name', 'data.summary.positions[].stats.role_rate', 'data.summary.positions[].counters[].{champion_id,play,win}',
  'data.runes.{pick_rate,play,win,primary_page_id,primary_rune_ids[],secondary_page_id,secondary_rune_ids[],stat_mod_ids[]}',
  'data.summoner_spells.{ids[],play,win}', 'data.starter_items.{ids[],play,win}', 'data.boots.{ids[],play,win}',
  'data.core_items.{ids[],play,win}', 'data.fourth_items[].{ids[],play,win}', 'data.fifth_items[].{ids[],play,win}',
  'data.last_items[].{ids[],play,win}', 'data.skill_masteries.{ids[]}', 'data.skills.{order[],play,win}',
]

const campo = (o, ...nomes) => nomes.reduce((x, n) => (x instanceof Map ? x.get(n) : undefined), o)
const lista = (v) => (Array.isArray(v) ? v : [])
const ids = (v, max) => lista(v).filter((x) => Number.isInteger(x) && x > 0 && x < 1e6).slice(0, max)
const porcento = (v) => (typeof v === 'number' && v > 0 && v <= 1 ? Math.round(v * 1000) / 10 : null)
const vitoriaDe = (vitorias, jogos) => (jogos > 0 && vitorias <= jogos ? Math.round((vitorias / jogos) * 1000) / 10 : null)
const inteiro = (v) => (Number.isInteger(v) && v >= 0 ? v : null)
const chaveNome = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
// a mesma conta do ajudante (Cartas.cs): sem acento, espaço nem maiúscula
const chaveCarta = (s) => String(s || '').normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

export function criarEstatisticas(lcu, acoes) {
  const cache = new Map()
  // Guarda por 1 hora; falha não fica guardada.
  function guardado(chave, fazer) {
    const c = cache.get(chave)
    if (c && Date.now() - c.em < VALIDADE) return c.promessa
    const promessa = fazer()
    cache.set(chave, { em: Date.now(), promessa })
    promessa.catch(() => cache.delete(chave))
    if (cache.size > 120) cache.delete(cache.keys().next().value)
    return promessa
  }
  const doLol = (chave, caminho, montar) => guardado(chave, async () => {
    const d = await lcu.obter(caminho)
    if (!Array.isArray(d) || !d.length) throw new Error(`LoL sem ${chave}`)
    return montar(d)
  }).catch(() => new Map())
  const perks = () => doLol('perks', '/lol-perks/v1/perks', (d) => new Map(d.map((p) => [p.id, { nome: p.name, icone: p.iconPath }])))
  const itens = () => doLol('itens', '/lol-game-data/assets/v1/items.json', (d) => new Map(d.map((x) => [x.id, { nome: x.name || '', icone: x.iconPath || '' }])))
  const cartasLol = () => doLol('cartas', '/lol-game-data/assets/v1/cherry-augments.json', (d) => new Map(d.map((x) => [x.id, { nome: x.nameTRA || '', icone: x.augmentSmallIconPath || '' }])))
  const feiticos = async () => new Map((await acoes.feiticos().catch(() => [])).map((f) => [f.id, f]))

  async function exigirCampeao(id) {
    const c = (await acoes.campeoes()).find((x) => x.id === id)
    if (!c?.apelido) throw new ErroUsuario('Campeão não encontrado.', 404)
    return c
  }

  async function tier() {
    const campeoes = await acoes.campeoes()
    const porNome = new Map()
    for (const c of campeoes) { porNome.set(chaveNome(c.apelido), c.id); porNome.set(chaveNome(c.nome), c.id) }
    const resposta = await guardado('tier', () => chamarOpgg('lol_list_lane_meta_champions', {
      position: 'all',
      desired_output_fields: Object.values(ROTAS_OPGG).map((r) => `data.positions.${r}[].{champion,tier,rank,win_rate,pick_rate,ban_rate,play}`),
    })).catch(() => { throw new ErroUsuario('O OP.GG não respondeu. Tente de novo daqui a pouco.', 503) })
    const rotas = {}
    for (const [rota, nome] of Object.entries(ROTAS_OPGG)) {
      rotas[rota] = lista(campo(resposta, 'data', 'positions', nome)).map((o) => ({
        id: porNome.get(chaveNome(campo(o, 'champion'))) || 0, tier: inteiro(campo(o, 'tier')), posicao: inteiro(campo(o, 'rank')),
        vitoria: porcento(campo(o, 'win_rate')), escolha: porcento(campo(o, 'pick_rate')), ban: porcento(campo(o, 'ban_rate')), jogos: inteiro(campo(o, 'play')),
      })).filter((x) => x.id).sort((a, b) => (a.posicao ?? 999) - (b.posicao ?? 999))
    }
    return { rotas }
  }

  function analise(apelido, posicao, modo) {
    return guardado(`${apelido}/${posicao}/${modo}`, () => chamarOpgg('lol_get_champion_analysis',
      { champion: apelido.toUpperCase(), position: posicao, game_mode: modo, desired_output_fields: CAMPOS }))
  }

  async function campeaoNaArena(id) {
    await exigirCampeao(id)
    const a = await buildDaArena({ id }).catch((e) => {
      console.warn(`[estatisticas] OP.GG falhou: ${String(e?.message).slice(0, 120)}`)
      throw new ErroUsuario('O OP.GG não respondeu. Tente de novo daqui a pouco.', 503)
    })
    const catalogo = await itens(), item = (i) => ({ id: i, ...catalogo.get(i) })
    const grupo = (g) => ({ itens: g.ids.filter((i) => catalogo.has(i)).map(item), jogos: g.jogos, vitoria: g.vitoria })
    const opcoes = (l, max) => l.filter((g) => catalogo.has(g.ids[0])).slice(0, max).map((g) => ({ item: item(g.ids[0]), jogos: g.jogos, vitoria: g.vitoria, ...(g.letra && { letra: g.letra }) }))
    return { id, modo: 'arena', rota: 'NONE', rotas: [], media: a.media, runas: null, feiticos: [], inicio: grupo(a.inicio), botas: grupo(a.botas), principais: grupo(a.principais),
      quarto: [], quinto: [], prismaticos: opcoes(a.prismaticos, 6), finais: opcoes(a.finais.filter((g) => !a.principais.ids.includes(g.ids[0]) && !a.botas.ids.includes(g.ids[0])), 6),
      prioridade: a.habilidades, ordem: a.ordem, ruimContra: [], bomContra: [] }
  }

  async function campeao({ id, modo = 'ranked', rota = '' } = {}) {
    if (modo === 'arena') return campeaoNaArena(id)
    if (!MODOS.includes(modo)) throw new ErroUsuario('Ainda não há dados desse modo.', 404)
    const c = await exigirCampeao(id)
    let resposta, usada = 'NONE', rotas = []
    try {
      resposta = await analise(c.apelido, modo === 'ranked' && ROTAS_OPGG[rota] ? ROTAS_OPGG[rota] : 'mid', modo)
      if (modo === 'ranked') {
        const posicoes = lista(campo(resposta, 'data', 'summary', 'positions'))
          .map((p) => ({ rota: Object.keys(ROTAS_OPGG).find((k) => ROTAS_OPGG[k] === String(campo(p, 'name')).toLowerCase()), taxa: Number(campo(p, 'stats', 'role_rate')) || 0 }))
          .filter((p) => p.rota).sort((a, b) => b.taxa - a.taxa)
        rotas = posicoes.map((p) => p.rota)
        usada = ROTAS_OPGG[rota] ? rota : rotas[0] || 'MIDDLE'
        if (!ROTAS_OPGG[rota] && usada !== 'MIDDLE') resposta = await analise(c.apelido, ROTAS_OPGG[usada], modo)
      }
    } catch (e) {
      console.warn(`[estatisticas] OP.GG falhou: ${String(e?.message).slice(0, 120)}`)
      throw new ErroUsuario('O OP.GG não respondeu. Tente de novo daqui a pouco.', 503)
    }
    const d = campo(resposta, 'data')
    const [nomesPerks, nomesItens, nomesFeiticos] = await Promise.all([perks(), itens(), feiticos()])
    const item = (i) => ({ id: i, ...nomesItens.get(i) })
    const numeros = (o) => ({ jogos: inteiro(campo(o, 'play')), vitoria: vitoriaDe(campo(o, 'win'), campo(o, 'play')) })
    const grupo = (nome, max) => { const o = campo(d, nome); return { itens: ids(campo(o, 'ids'), max).map(item), ...numeros(o) } }
    const opcoes = (nome) => lista(campo(d, nome)).slice(0, 4).map((o) => ({ item: item(ids(campo(o, 'ids'), 1)[0]), ...numeros(o) })).filter((o) => o.item.id)
    const m = campo(d, 'summary', 'average_stats'), r = campo(d, 'runes')
    const runas = [...ids(campo(r, 'primary_rune_ids'), 4), ...ids(campo(r, 'secondary_rune_ids'), 2), ...ids(campo(r, 'stat_mod_ids'), 3)]
    const posicao = lista(campo(d, 'summary', 'positions')).find((p) => String(campo(p, 'name')).toLowerCase() === ROTAS_OPGG[usada])
    const contra = lista(campo(posicao, 'counters')).map((o) => ({ id: inteiro(campo(o, 'champion_id')), ...numeros(o) })).filter((x) => x.id && x.vitoria != null)
      .sort((a, b) => a.vitoria - b.vitoria)
    const letras = (v) => lista(v).filter((h) => /^[QWER]$/.test(h))
    return {
      id, modo, rota: usada, rotas,
      media: { vitoria: porcento(campo(m, 'win_rate')), escolha: porcento(campo(m, 'pick_rate')), ban: porcento(campo(m, 'ban_rate')), tier: inteiro(campo(m, 'tier')), posicao: inteiro(campo(m, 'rank')), jogos: inteiro(campo(m, 'play')) },
      runas: runas.length ? { runas: runas.map((i) => ({ id: i, ...nomesPerks.get(i) })), ...numeros(r) } : null,
      feiticos: ids(campo(d, 'summoner_spells', 'ids'), 2).map((i) => ({ id: i, nome: nomesFeiticos.get(i)?.nome || '', icone: nomesFeiticos.get(i)?.icone || '' })),
      inicio: grupo('starter_items', 6), botas: grupo('boots', 1), principais: grupo('core_items', 6),
      quarto: opcoes('fourth_items'), quinto: opcoes('fifth_items'), finais: opcoes('last_items'),
      prioridade: letras(campo(d, 'skill_masteries', 'ids')).slice(0, 4),
      ordem: letras(campo(d, 'skills', 'order')).slice(0, 18),
      ruimContra: contra.slice(0, 5), bomContra: contra.slice(-5).reverse().filter((x) => x.vitoria >= 50),
    }
  }

  // Aprimoramentos do ARAM: Desordem para o campeão: todas as cartas, da melhor para a pior.
  // Nome e ícone vêm do LoL (é o que aparece no jogo); o tier, do OP.GG.
  async function aprimoramentos({ id } = {}) {
    const c = await exigirCampeao(id)
    const r = await guardado(`aug/${id}`, () => cartasDoCampeao({ id, apelido: c.apelido })).catch(() => { throw new ErroUsuario('O OP.GG não respondeu. Tente de novo daqui a pouco.', 503) })
    if (r.parcial) cache.delete(`aug/${id}`) // tenta a lista completa da próxima vez
    const doJogo = await cartasLol()
    return { parcial: r.parcial, cartas: r.cartas.map((a) => ({
      id: a.id, nome: doJogo.get(a.id)?.nome || a.nome, descricao: a.descricao, icone: doJogo.get(a.id)?.icone || '',
      tier: a.tier, letra: LETRAS[a.tier], nota: a.nota == null ? null : Math.round(a.nota * 10) / 10, uso: a.uso == null ? null : Math.round(a.uso * 100) / 100,
    })).filter((a) => a.nome).sort((a, b) => a.tier - b.tier || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, 400) }
  }

  // Para as plaquinhas dentro do jogo: um nome, uma letra. O LoL repete nomes (a mesma carta existe na Arena e na
  // Desordem, com outro número) e, com duas letras para o mesmo nome, o ajudante não saberia qual mostrar.
  // As cartas sem número entram com "-", para ele reconhecer as três e dizer "sem dado" em vez de sumir com todas.
  async function paraOJogo(letras) {
    const doJogo = await cartasLol(), por = new Map()
    for (const [i, l] of letras) { const nome = doJogo.get(i)?.nome || l.nome; if (nome && !por.has(chaveCarta(nome))) por.set(chaveCarta(nome), { id: i, nome, letra: l.letra }) }
    for (const [i, c] of doJogo) if (c.nome && !por.has(chaveCarta(c.nome))) por.set(chaveCarta(c.nome), { id: i, nome: c.nome, letra: '-' })
    return { cartas: [...por.values()] }
  }
  async function cartasDesordem({ id } = {}) {
    return paraOJogo(new Map((await aprimoramentos({ id })).cartas.map((a) => [a.id, a])))
  }
  // Arena: letra calculada por nós (ver cartasOpgg.js).
  async function cartasArena({ id } = {}) {
    await exigirCampeao(id)
    const l = await guardado(`arena/${id}`, () => cartasDaArena({ id })).catch(() => { throw new ErroUsuario('O OP.GG não respondeu. Tente de novo daqui a pouco.', 503) })
    const { cartas } = await paraOJogo(new Map(l.map((a) => [a.id, { letra: LETRAS[a.tier] }])))
    return { cartas: await comItens(id, cartas) }
  }
  // Na bigorna da Arena as três cartas são ITENS prismáticos: entram na mesma lista, pelo nome.
  async function comItens(id, cartas) {
    const [tiers, catalogo] = await Promise.all([itensDaArena({ id }).catch(() => []), itens().catch(() => new Map())])
    const letraDe = new Map(tiers.map((x) => [x.id, LETRAS[x.tier]])), vitDe = new Map(tiers.map((x) => [x.id, x.vitoria])), por = new Map(cartas.map((c) => [chaveCarta(c.nome), c]))
    for (const [i, { nome }] of catalogo) {
      if (!nome || i < 440000 || i >= 450000) continue // 44xxxx = itens da Arena
      const chave = chaveCarta(nome), ja = por.get(chave), letra = letraDe.get(i)
      // nome repetido (carta e item): vale a carta, a não ser que só o item tenha letra
      if (!ja || (ja.letra === '-' && letra)) por.set(chave, { id: i, nome, letra: letra || '-', ...(vitDe.get(i) != null && { vitoria: vitDe.get(i) }) })
    }
    return [...por.values()]
  }

  // Ranking das cartas da Arena para o campeão (tela Cartinhas).
  async function rankingArena({ id } = {}) {
    await exigirCampeao(id)
    const l = await guardado(`arena/${id}`, () => cartasDaArena({ id })).catch(() => { throw new ErroUsuario('O OP.GG não respondeu. Tente de novo daqui a pouco.', 503) })
    const doJogo = await cartasLol()
    return { cartas: l.map((a) => ({ id: a.id, nome: doJogo.get(a.id)?.nome || '', icone: doJogo.get(a.id)?.icone || '', letra: LETRAS[a.tier] })).filter((a) => a.nome).sort((a, b) => a.letra.localeCompare(b.letra).valueOf() || a.nome.localeCompare(b.nome, 'pt-BR')) }
  }

  // Em que pé está o jogo: fase, meu campeão, banco do ARAM e os times (só campeões, sem nomes).
  async function contexto() {
    const ler = (p) => (lcu.conectado ? lcu.obter(p).catch(() => null) : null)
    const fluxo = await ler('/lol-gameflow/v1/session')
    const fase = fluxo?.phase || (lcu.conectado ? 'None' : 'Fechado')
    const modoLol = fluxo?.gameData?.queue?.gameMode || fluxo?.map?.gameMode || ''
    const r = { fase, modo: MODO_DO_LOL[modoLol] || 'ranked', desordem: modoLol === 'KIWI', campeaoId: 0, rota: '', banco: [], cartas: [], banidos: [], meu: [], inimigo: [] }
    const um = (m) => ({ id: m.championId > 0 ? m.championId : 0, rota: ROTAS_OPGG[String(m.assignedPosition || m.selectedPosition || '').toUpperCase()] ? String(m.assignedPosition || m.selectedPosition).toUpperCase() : '' })
    if (fase === 'ChampSelect') {
      const s = await ler('/lol-champ-select/v1/session')
      const eu = lista(s?.myTeam).find((m) => m.cellId === s.localPlayerCellId)
      r.meu = lista(s?.myTeam).map(um)
      r.inimigo = lista(s?.theirTeam).map(um).filter((m) => m.id)
      r.banco = ids(lista(s?.benchChampions).map((b) => b.championId), 20)
      if (r.modo === 'aram') r.cartas = cartasAram(await ler(CARTAS)) // os campeões oferecidos para escolher
      r.banidos = ids(lista(s?.actions).flat().filter((a) => a.type === 'ban' && a.completed).map((a) => a.championId), 20)
      if (eu) { const m = um(eu); r.campeaoId = m.id || eu.championPickIntent || 0; r.rota = m.rota }
    } else if (['GameStart', 'InProgress', 'Reconnect'].includes(fase)) {
      const eu = await ler('/lol-summoner/v1/current-summoner')
      const g = fluxo?.gameData || {}
      const escolhas = lista(g.playerChampionSelections)
      const completar = (m) => ({ ...um(m), id: um(m).id || escolhas.find((x) => x.puuid && x.puuid === m.puuid)?.championId || 0, eu: !!eu?.puuid && m.puuid === eu.puuid })
      let um1 = lista(g.teamOne).map(completar), um2 = lista(g.teamTwo).map(completar)
      if (um2.some((m) => m.eu)) [um1, um2] = [um2, um1]
      r.meu = um1; r.inimigo = um2
      const m = um1.find((x) => x.eu)
      if (m) { r.campeaoId = m.id; r.rota = m.rota }
    }
    return r
  }

  return { tier, campeao, aprimoramentos, rankingArena, cartasDesordem, cartasArena, contexto }
}
