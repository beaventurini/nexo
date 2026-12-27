// Nexo - modo de teste de "Gerenciar amigos" (completa window.ApiMock). Só age com ?mock=1.
// &amigos=erro faz as listas e as mudanças falharem. Adicionar "Ninguem#BR1" mostra "não encontrei".
;(() => {
  const M = window.ApiMock
  if (!M) return
  const falha = new URLSearchParams(location.search).get('amigos') === 'erro'
  const L = {
    recebidos: [{ puuid: 'ga-r1', nome: 'Nina Suporte#BR1' }, { puuid: 'ga-r2', nome: 'Um Nome Bem Grande#LONGO' }],
    enviados: [{ puuid: 'ga-e1', nome: 'Pedro Topo#BR1' }],
    bloqueados: [{ puuid: 'ga-b1', nome: 'Chato <b>#BR1' }],
  }
  const fora = new Set() // excluídos ou bloqueados saem da lista
  let cb = null, amigos = [], n = 0
  const mandar = () => cb && cb({ tipo: 'amigos', dados: amigos })
  const tirar = (l, id) => { const i = L[l].findIndex(p => p.puuid === id); return i < 0 ? null : L[l].splice(i, 1)[0] }
  const ACOES = {
    '/api/amigos/adicionar': b => {
      if (/^ninguem#/i.test(b.nome)) throw new Error('Não encontrei ninguém com esse nome. Confira o nome e a tag.')
      if (amigos.some(a => a.nome.toLowerCase() === b.nome.split('#')[0].toLowerCase())) throw new Error('Essa pessoa já é sua amiga.')
      L.enviados.push({ puuid: 'ga-n' + ++n, nome: b.nome })
    },
    '/api/amigos/responder': b => {
      const p = tirar(b.resposta === 'cancelar' ? 'enviados' : 'recebidos', b.puuid)
      if (p && b.resposta === 'aceitar') { amigos = [...amigos, { nome: p.nome, puuid: p.puuid, status: 'chat', jogo: 'outOfGame', iconeId: 8 }]; mandar() }
    },
    '/api/amigos/excluir': b => { fora.add(b.puuid); amigos = amigos.filter(a => a.puuid !== b.puuid); mandar() },
    '/api/amigos/bloquear': b => {
      const a = amigos.find(x => x.puuid === b.puuid)
      if (a) L.bloqueados.push({ puuid: a.puuid, nome: a.nome })
      ACOES['/api/amigos/excluir'](b)
    },
    '/api/amigos/desbloquear': b => { tirar('bloqueados', b.puuid) },
  }
  const { post, get, eventos } = M
  M.post = async (c, b) => {
    if (!ACOES[c]) return post.call(M, c, b)
    await new Promise(r => setTimeout(r, 300))
    if (falha) throw new Error('O LoL recusou o pedido.')
    ACOES[c](b || {})
    return { ok: true }
  }
  M.get = async c => {
    if (c !== '/api/amigos/gerenciar') return get.call(M, c)
    await new Promise(r => setTimeout(r, 300))
    if (falha) throw new Error('indisponível')
    return JSON.parse(JSON.stringify(L))
  }
  M.eventos = (receber, servidor) => {
    cb = receber
    return eventos.call(M, ev => {
      if (ev.tipo === 'amigos') { amigos = (ev.dados || []).filter(a => !fora.has(a.puuid)); ev = { ...ev, dados: amigos } }
      receber(ev)
    }, servidor)
  }
})()
