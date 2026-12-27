// Builds do OP.GG (serviço público deles para outros programas: https://mcp-api.op.gg/mcp).
// Só vai para fora: nome do campeão, rota e modo. Nunca nome, conta ou id do jogador.
// A resposta é tratada como não confiável: só números e letras Q/W/E/R saem daqui.
const ENDERECO = 'https://mcp-api.op.gg/mcp'
const VALIDADE = 60 * 60 * 1000
const MAX_TEXTO = 200 * 1024
const CAMPOS = [
  'data.runes.{pick_rate,play,win,primary_page_id,primary_rune_ids[],secondary_page_id,secondary_rune_ids[],stat_mod_ids[]}',
  'data.starter_items.{ids[],play,win}', 'data.boots.{ids[],play,win}', 'data.core_items.{ids[],pick_rate,play,win}',
  'data.fourth_items[].{ids[],play,win}', 'data.fifth_items[].{ids[],play,win}', 'data.last_items[].{ids[],play,win}', 'data.skill_masteries.{ids[]}',
  'data.summary.positions[].name', 'data.summary.positions[].stats.role_rate', 'data.summoner_spells.{ids[],play,win}',
]
export const ROTAS_OPGG = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'adc', UTILITY: 'support' }
const ROTA_DE = { TOP: 'TOP', JUNGLE: 'JUNGLE', MID: 'MIDDLE', MIDDLE: 'MIDDLE', ADC: 'BOTTOM', BOTTOM: 'BOTTOM', SUPPORT: 'UTILITY', UTILITY: 'UTILITY' }

// Os testes apontam para um servidor falso; fora de 127.0.0.1 a variável é ignorada.
const endereco = () => (/^http:\/\/127\.0\.0\.1:\d+\//.test(process.env.NEXO_TESTE_OPGG || '') ? process.env.NEXO_TESTE_OPGG : ENDERECO)

// A resposta vem num texto próprio: linhas "class Nome: campo,campo" e depois "Nome(valor,[valor],Outro(...))".
export function lerResposta(texto) {
  const t = String(texto)
  const classes = new Map()
  let i = 0
  for (;;) {
    const m = /^\s*class (\w+): ?([\w,]*)[ \t]*(?:\r?\n|$)/.exec(t.slice(i, i + 5000))
    if (!m) break
    classes.set(m[1], m[2].split(',').filter(Boolean)); i += m[0].length
  }
  const ruim = () => new Error('resposta do OP.GG em formato desconhecido')
  const pular = () => { while (/\s/.test(t[i] || '')) i++ }
  function lista(fim, nivel) {
    const r = []
    i++; pular()
    if (t[i] === fim) { i++; return r }
    for (;;) {
      r.push(valor(nivel + 1)); pular()
      if (t[i] === ',') { i++; continue }
      if (t[i] === fim) { i++; return r }
      throw ruim()
    }
  }
  function valor(nivel) {
    if (nivel > 20) throw ruim()
    pular()
    if (t[i] === '[') return lista(']', nivel)
    const resto = t.slice(i, i + 20000)
    let m = /^"(?:[^"\\]|\\.)*"/.exec(resto)
    if (m) { i += m[0].length; return JSON.parse(m[0]) }
    m = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(resto)
    if (m) { i += m[0].length; return Number(m[0]) }
    m = /^\w+/.exec(resto)
    if (!m) throw ruim()
    i += m[0].length
    if (t[i] !== '(') {
      if (/^(None|null)$/.test(m[0])) return null
      if (/^true$/i.test(m[0])) return true
      if (/^false$/i.test(m[0])) return false
      throw ruim()
    }
    const campos = classes.get(m[0])
    if (!campos) throw ruim()
    const valores = lista(')', nivel)
    if (valores.length > campos.length) throw ruim()
    return new Map(valores.map((v, n) => [campos[n], v]))
  }
  const r = valor(0)
  pular()
  if (i !== t.length) throw ruim()
  return r
}

const campo = (o, ...nomes) => nomes.reduce((x, n) => (x instanceof Map ? x.get(n) : undefined), o)
const ids = (v, max) => (Array.isArray(v) ? v.filter((x) => Number.isInteger(x) && x > 0 && x < 1e6).slice(0, max) : [])
function numeros(o) {
  const jogos = Number(campo(o, 'play')) || 0, vitorias = Number(campo(o, 'win')) || 0, uso = Number(campo(o, 'pick_rate')) || 0
  return { jogos, vitoria: jogos > 0 && vitorias <= jogos ? Math.round((vitorias / jogos) * 1000) / 10 : null, uso: uso > 0 && uso <= 1 ? Math.round(uso * 1000) / 10 : null }
}

function simplificar(resposta) {
  const d = campo(resposta, 'data')
  const r = campo(d, 'runes')
  const perks = [...ids(campo(r, 'primary_rune_ids'), 4), ...ids(campo(r, 'secondary_rune_ids'), 2), ...ids(campo(r, 'stat_mod_ids'), 3)]
  const estilos = ids([campo(r, 'primary_page_id'), campo(r, 'secondary_page_id')], 2)
  const um = (nome, max) => { const o = campo(d, nome); return { ids: ids(campo(o, 'ids'), max), ...numeros(o) } }
  const varios = (nome) => { const l = campo(d, nome); return [...new Set((Array.isArray(l) ? l : []).flatMap((o) => ids(campo(o, 'ids'), 1)))].slice(0, 12) }
  const posicoes = campo(d, 'summary', 'positions')
  const rotas = (Array.isArray(posicoes) ? posicoes : [])
    .map((p) => ({ rota: ROTA_DE[String(campo(p, 'name')).toUpperCase()], taxa: Number(campo(p, 'stats', 'role_rate')) || 0 }))
    .filter((p) => p.rota).sort((a, b) => b.taxa - a.taxa).map((p) => p.rota)
  const habilidades = campo(d, 'skill_masteries', 'ids')
  return {
    rotas,
    feiticos: ids(campo(d, 'summoner_spells', 'ids'), 2),
    runas: perks.length === 9 && estilos.length === 2 ? { principalId: estilos[0], secundarioId: estilos[1], perks, ...numeros(r) } : null,
    inicio: um('starter_items', 6), botas: um('boots', 1), principais: um('core_items', 6),
    quarto: varios('fourth_items'), quinto: varios('fifth_items'), finais: varios('last_items'),
    habilidades: (Array.isArray(habilidades) ? habilidades : []).filter((h) => /^[QWER]$/.test(h)).slice(0, 4),
  }
}

// Uma chamada ao serviço do OP.GG; devolve a resposta já lida (ver lerResposta).
export async function chamarOpgg(nome, argumentos) {
  const r = await fetch(endereco(), {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nome, arguments: argumentos } }),
  })
  if (!r.ok) throw new Error(`OP.GG respondeu ${r.status}`)
  let txt = await r.text()
  if (txt.length > MAX_TEXTO) throw new Error('resposta do OP.GG grande demais')
  if (/^text\/event-stream/.test(r.headers.get('content-type') || '')) txt = txt.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('')
  const j = JSON.parse(txt)
  const conteudo = j?.result?.content?.find?.((c) => c.type === 'text')?.text
  if (j?.error || j?.result?.isError || !conteudo) throw new Error('OP.GG recusou o pedido')
  return lerResposta(conteudo)
}

async function pedir(apelido, posicao, modo) {
  return simplificar(await chamarOpgg('lol_get_champion_analysis', { champion: apelido.toUpperCase(), position: posicao, game_mode: modo, desired_output_fields: CAMPOS }))
}

export function criarBuilds() {
  const cache = new Map()
  function buscarUma(apelido, posicao, modo) {
    const chave = `${apelido}/${posicao}/${modo}`
    const c = cache.get(chave)
    if (c && Date.now() - c.em < VALIDADE) return c.promessa
    const promessa = pedir(apelido, posicao, modo)
    cache.set(chave, { em: Date.now(), promessa })
    promessa.catch(() => cache.delete(chave)) // falha não fica guardada: o próximo clique tenta de novo
    if (cache.size > 100) cache.delete(cache.keys().next().value)
    return promessa
  }
  // rota: TOP/JUNGLE/... ou NONE (usa a mais jogada do campeão). Devolve também a rota usada.
  return async function buscar(apelido, rota, modo) {
    if (!apelido) throw new Error('campeão sem nome interno')
    if (modo !== 'ranked') return { ...(await buscarUma(apelido, 'mid', modo)), rota: 'NONE', rotas: [] }
    if (ROTAS_OPGG[rota]) return { ...(await buscarUma(apelido, ROTAS_OPGG[rota], modo)), rota }
    const b = await buscarUma(apelido, 'mid', modo)
    const melhor = b.rotas[0] || 'MIDDLE'
    return { ...(melhor === 'MIDDLE' ? b : await buscarUma(apelido, ROTAS_OPGG[melhor], modo)), rota: melhor }
  }
}
