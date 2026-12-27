// Nexo - modo de teste dos chats (completa window.ApiMock). Só age com ?mock=1.
// &chat=conectando ou &chat=problema mostra esses estados no chat da sala.
;(() => {
  const M = window.ApiMock
  if (!M) return
  const NOMES = { 'mock-p1': 'Bia Mago', 'mock-p2': 'Caio', 'mock-p3': 'Tutu', 'mock-p4': 'Duda', 'mock-p5': 'Rafa Jungle', 'mock-p6': 'Leo' }
  const forcado = new URLSearchParams(location.search).get('chat')
  const msgs = {
    'mock-p2': [{ id: 'x1', eu: false, texto: 'e aí, joga hoje?', hora: Date.now() - 86400000 }, { id: 'x2', eu: true, texto: 'depois das 20h', hora: Date.now() - 86000000 },
      { id: 'x3', eu: false, texto: 'fechou, me chama <b>aqui</b>', hora: Date.now() - 60000 }],
  }
  const novas = { 'mock-p2': 1, 'mock-p6': 12 }
  let aberta = null, cb = null, n = 0
  const estado = () => ({
    naoLidas: Object.entries(novas).filter(([, q]) => q > 0).map(([puuid, q]) => ({ puuid, nome: NOMES[puuid], n: q })),
    aberta: aberta && { puuid: aberta, nome: NOMES[aberta], mensagens: [...(msgs[aberta] || [])], problema: null },
  })
  const emitir = () => cb && cb({ tipo: 'conversas', dados: estado() })
  const por = (id, eu, texto) => (msgs[id] ||= []).push({ id: 'n' + ++n, eu, texto, hora: Date.now() })
  const ACOES = {
    '/api/conversas/abrir': b => { aberta = b.puuid; novas[aberta] = 0 },
    '/api/conversas/fechar': () => { aberta = null },
    '/api/conversas/enviar': b => {
      por(b.puuid, true, b.texto)
      setTimeout(() => { por(b.puuid, false, 'blz 👍'); if (aberta !== b.puuid) novas[b.puuid] = (novas[b.puuid] || 0) + 1; emitir() }, 1500)
    },
  }
  const { post, get, eventos } = M
  M.post = async (c, b) => { if (!ACOES[c]) return post.call(M, c, b); ACOES[c](b || {}); return estado() }
  M.get = async c => (c === '/api/conversas' ? estado() : get.call(M, c))
  M.eventos = (receber, servidor) => {
    cb = ev => receber(forcado && ev.tipo === 'chatSala' && ev.dados?.ativo
      ? { ...ev, dados: { ...ev.dados, mensagens: [], estado: forcado, motivo: forcado === 'problema' ? 'O LoL não deixou entrar no chat ainda. Tentando de novo sozinho…' : null } } : ev)
    return eventos.call(M, cb, servidor)
  }
})()
