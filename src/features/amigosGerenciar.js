// Adicionar, excluir e bloquear amigos (pedido 24/12).
// - Só age por clique, uma pessoa por vez; o alvo vem pelo puuid e é procurado de novo no LoL antes de agir.
// - Nada fica guardado aqui e nenhum nome vai para o log (as mensagens de erro também não citam nomes).
// - Formatos conferidos por GET no LoL real em 24/12/2026: friends, friend-requests, blocked-players e alias/lookup.
//   Os pedidos que mudam algo ainda NÃO foram feitos no LoL real: por isso, depois de cada um, a lista é relida e
//   só dizemos "pronto" se a mudança apareceu.
import { ErroUsuario } from './acoes.js'

const AMIGOS = '/lol-chat/v1/friends'
const PEDIDOS = '/lol-chat/v2/friend-requests'
const BLOQUEADOS = '/lol-chat/v1/blocked-players'
const INVISIVEIS = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g // vêm junto ao copiar o nome no LoL

const ok = (r) => r.status >= 200 && r.status < 300
const nomeDe = (p) => (p.gameName ? p.gameName + (p.tagLine || p.gameTag ? `#${p.tagLine || p.gameTag}` : '') : p.name || 'Jogador')
const resumo = (p) => ({ puuid: p.puuid, nome: nomeDe(p) })
const com = (lista, puuid) => lista.find((p) => p.puuid === puuid)

export function separarNome(texto) {
  const m = /^([^#]{1,24})#([^\s#]{2,8})$/u.exec(String(texto ?? '').replace(INVISIVEIS, '').trim())
  const nome = m?.[1].trim()
  return nome ? { gameName: nome, tagLine: m[2] } : null
}

export function criarAmigosGerenciar(lcu, { tentativas = 8, intervaloMs = 300 } = {}) {
  let ocupado = false

  async function pedir(metodo, caminho, corpo) {
    if (!lcu.conectado) throw new ErroUsuario('O LoL não está conectado.', 409)
    try { return await lcu.pedir(metodo, caminho, corpo) } catch { throw new ErroUsuario('O LoL não respondeu.', 503) }
  }
  async function ler(caminho) {
    const r = await pedir('GET', caminho)
    if (!ok(r) || !Array.isArray(r.dados)) throw new ErroUsuario('O LoL não mostrou essa lista agora.', 503)
    return r.dados.filter((p) => p && p.puuid)
  }
  async function mudar(metodo, caminho, corpo) {
    const r = await pedir(metodo, caminho, corpo)
    if (ok(r)) return
    console.warn(`[amigos] ${metodo} recusado pelo LoL (${r.status})`)
    throw new ErroUsuario('O LoL recusou o pedido.', 409)
  }
  // O chat do LoL aplica a mudança um pouco depois de responder.
  async function esperar(pronto) {
    for (let i = 0; i < tentativas; i++) {
      if (i) await new Promise((r) => setTimeout(r, intervaloMs))
      if (await pronto().catch(() => false)) return
    }
    throw new ErroUsuario('O LoL recebeu o pedido, mas ainda não mostrou a mudança. Confira antes de repetir.', 502)
  }

  function exigirPuuid(puuid) {
    if (typeof puuid !== 'string' || !/^[\w-]{1,128}$/.test(puuid)) throw new ErroUsuario('Jogador inválido.')
    return puuid
  }
  async function exigirAmigo(puuid) {
    const a = com(await ler(AMIGOS), exigirPuuid(puuid))
    if (!a?.id) throw new ErroUsuario('Essa pessoa não está mais na sua lista de amigos.', 409)
    return a
  }

  async function listar() {
    const [pedidos, bloqueados] = await Promise.all([ler(PEDIDOS), ler(BLOQUEADOS)])
    return {
      recebidos: pedidos.filter((p) => p.direction === 'in').map(resumo),
      enviados: pedidos.filter((p) => p.direction === 'out').map(resumo),
      bloqueados: bloqueados.map(resumo),
    }
  }

  // com quem você jogou há pouco, sem quem já é amigo
  async function recentes() {
    const [l, amigos, pedidos] = await Promise.all([ler('/lol-match-history/v1/recently-played-summoners'), ler(AMIGOS), ler(PEDIDOS)])
    const fora = new Set([...amigos, ...pedidos].map((p) => p.puuid)), vistos = new Set()
    return l.filter((p) => p.gameName && !fora.has(p.puuid) && !vistos.has(p.puuid) && vistos.add(p.puuid)).slice(0, 20)
      .map((p) => ({ puuid: p.puuid, nome: nomeDe(p), campeaoId: Number(p.championId) || 0, quando: Date.parse(p.gameCreationDate) || 0 }))
  }
  // "Sugeridos" da sala: amigos online que o LoL sugere chamar
  async function sugeridos() {
    const [r, amigos] = await Promise.all([pedir('GET', '/lol-suggested-players/v1/suggested-players'), ler(AMIGOS)])
    const porId = new Map(amigos.map((a) => [a.summonerId, a]))
    return (Array.isArray(r.dados) ? r.dados : []).map((s) => porId.get(s.summonerId)).filter((a) => a && a.availability !== 'offline').slice(0, 8).map((a) => ({ ...resumo(a), iconeId: a.icon || 0 }))
  }

  async function adicionar({ nome } = {}) {
    const id = separarNome(nome)
    if (!id) throw new ErroUsuario('Escreva o nome com a tag, assim: Nome#BR1.')
    const r = await pedir('GET', `/lol-summoner/v1/alias/lookup?gameName=${encodeURIComponent(id.gameName)}&tagLine=${encodeURIComponent(id.tagLine)}`)
    if (!ok(r) && r.status !== 404) throw new ErroUsuario('Não consegui procurar esse nome agora.', 503)
    const puuid = ok(r) && r.dados?.puuid // nome que não existe: o LoL responde 200 com puuid vazio
    if (!puuid) throw new ErroUsuario('Não encontrei ninguém com esse nome. Confira o nome e a tag.', 404)
    const [eu, amigos, pedidos, bloqueados] = await Promise.all([
      pedir('GET', '/lol-summoner/v1/current-summoner'), ler(AMIGOS), ler(PEDIDOS), ler(BLOQUEADOS)])
    if (eu.dados?.puuid === puuid) throw new ErroUsuario('Esse nome é o seu.')
    if (com(amigos, puuid)) throw new ErroUsuario('Essa pessoa já é sua amiga.', 409)
    if (com(bloqueados, puuid)) throw new ErroUsuario('Você bloqueou essa pessoa. Desbloqueie antes de adicionar.', 409)
    const pedido = com(pedidos, puuid)
    if (pedido?.direction === 'in') throw new ErroUsuario('Essa pessoa já te mandou um pedido. É só aceitar.', 409)
    if (pedido) throw new ErroUsuario('Você já mandou um pedido para essa pessoa.', 409)
    await mudar('POST', PEDIDOS, { gameName: r.dados.alias?.gameName || id.gameName, tagLine: r.dados.alias?.tagLine || id.tagLine })
    await esperar(async () => com(await ler(PEDIDOS), puuid) || com(await ler(AMIGOS), puuid))
  }

  async function responder({ puuid, resposta } = {}) {
    if (!['aceitar', 'recusar', 'cancelar'].includes(resposta)) throw new ErroUsuario('Resposta inválida.')
    const p = com(await ler(PEDIDOS), exigirPuuid(puuid))
    if (!p || p.direction !== (resposta === 'cancelar' ? 'out' : 'in')) throw new ErroUsuario('Esse pedido não existe mais.', 409)
    const caminho = `${PEDIDOS}/${encodeURIComponent(puuid)}`
    if (resposta === 'aceitar') {
      await mudar('PUT', caminho, { ...p, direction: 'both' })
      return esperar(async () => com(await ler(AMIGOS), puuid))
    }
    await mudar('DELETE', caminho)
    await esperar(async () => !com(await ler(PEDIDOS), puuid))
  }

  async function excluir({ puuid } = {}) {
    const a = await exigirAmigo(puuid)
    await mudar('DELETE', `${AMIGOS}/${encodeURIComponent(a.id)}`)
    await esperar(async () => !com(await ler(AMIGOS), puuid))
  }

  async function bloquear({ puuid } = {}) {
    const a = await exigirAmigo(puuid)
    if (!com(await ler(BLOQUEADOS), puuid)) {
      const { id, pid, summonerId, icon, name, gameName, gameTag } = a
      await mudar('POST', BLOQUEADOS, { id, pid, puuid, summonerId, icon, name, gameName, gameTag })
      await esperar(async () => com(await ler(BLOQUEADOS), puuid))
    }
  }

  async function desbloquear({ puuid } = {}) {
    const b = com(await ler(BLOQUEADOS), exigirPuuid(puuid))
    if (!b?.id) throw new ErroUsuario('Essa pessoa não está mais bloqueada.', 409)
    await mudar('DELETE', `${BLOQUEADOS}/${encodeURIComponent(b.id)}`)
    await esperar(async () => !com(await ler(BLOQUEADOS), puuid))
  }

  // Uma mudança por vez: clique duplo não manda dois pedidos.
  const umPorVez = (fn) => async (corpo) => {
    if (ocupado) throw new ErroUsuario('Espere o pedido anterior terminar.', 409)
    ocupado = true
    try { await fn(corpo); return { ok: true } } finally { ocupado = false }
  }

  return { listar, recentes, sugeridos, adicionar: umPorVez(adicionar), responder: umPorVez(responder),
    excluir: umPorVez(excluir), bloquear: umPorVez(bloquear), desbloquear: umPorVez(desbloquear) }
}
