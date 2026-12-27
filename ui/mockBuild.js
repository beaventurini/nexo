// Só no modo teste (janelaBuild.html?mock=1): dados inventados para ver a janela sem o LoL.
'use strict'
;(() => {
  const q = new URLSearchParams(location.search)
  if (q.get('mock') !== '1') return
  const nomes = ['Ahri', 'Annie', 'Lux', 'Sion', 'Gwen', 'Vex', 'Zed', 'Jinx', 'Thresh', 'Leona', 'Yasuo', 'Ekko']
  const campeoes = nomes.map((nome, i) => ({ id: i + 1, nome }))
  const item = (i) => ({ id: i, nome: 'Item ' + i, icone: '' })
  const grupo = (n) => ({ itens: Array.from({ length: n }, (_, i) => item(i + 1)), jogos: 12000, vitoria: 52.3 })
  const opcoes = () => [1, 2, 3].map((i) => ({ item: item(i), jogos: 3000, vitoria: 48 + i * 2 }))
  const build = ({ id, modo = 'ranked', rota }) => ({
    id, modo, rota: rota || (modo === 'ranked' ? 'MIDDLE' : 'NONE'), rotas: ['MIDDLE'],
    media: { vitoria: 46 + (id % 8), escolha: 7.2, ban: 3.1, tier: (id % 4) + 1, posicao: id, jogos: 100000 },
    runas: { runas: Array.from({ length: 9 }, (_, i) => ({ id: i, nome: 'Runa ' + i })), jogos: 9000, vitoria: 53 },
    feiticos: [{ nome: 'Flash' }, { nome: 'Incendiar' }], inicio: grupo(2), botas: grupo(1), principais: grupo(3), quarto: opcoes(), quinto: opcoes(), finais: opcoes(),
    prioridade: ['Q', 'W', 'E'], ordem: 'QWEQQRQWQWRWWEERE'.split(''), ruimContra: [{ id: 7, vitoria: 44.1, jogos: 800 }], bomContra: [{ id: 8, vitoria: 55.4, jogos: 900 }],
  })
  const modo = q.get('modo') || 'ranked'
  const contexto = {
    fase: q.get('fase') || 'ChampSelect', modo, campeaoId: 1, rota: modo === 'ranked' ? 'MIDDLE' : '', banco: modo === 'aram' ? [2, 3, 7] : [], cartas: modo === 'aram' ? [5, 6] : [], banidos: [4],
    meu: [1, 2, 3, 9, 10].map((id, i) => ({ id, rota: ['MIDDLE', 'TOP', 'JUNGLE', 'UTILITY', 'BOTTOM'][i] })),
    inimigo: [7, 8, 11, 12, 5].map((id, i) => ({ id, rota: ['MIDDLE', 'BOTTOM', 'TOP', 'JUNGLE', 'UTILITY'][i] })),
  }
  const linhas = nomes.map((_, i) => ({ id: i + 1, tier: 1 + Math.floor(i / 4), posicao: i + 1, vitoria: 54 - i * 0.6, escolha: 8, ban: 4, jogos: 90000 - i * 100 }))
  let config = { buildAutomatica: true, buildRunas: true, buildItens: true, buildFeiticos: true, flashTecla: 'manter', buildAbrirSelecao: false, buildAbrirCarregamento: false, tierNasCartas: true, cartasTelaCheia: true, buildFecharNaPartida: true }
  window.ApiBuildMock = {
    img: () => '',
    async get(c) {
      if (c === '/api/campeoes') return campeoes
      if (c === '/api/build/contexto') return contexto
      if (c === '/api/build/jogadores') {
        const f = (m, i, eu) => (i === 3 ? { id: m.id, oculto: true } : i === 4 && !eu ? { id: m.id, nome: 'Jogador Privado', nivel: 88, privado: true } : {
          id: m.id, eu: eu && i === 0, nome: ['Invocador com Nome Grande', 'Teste', 'Outro Teste'][i] || 'Jogador ' + i, nivel: 120 + i * 90, carregando: false,
          elo: i === 1 ? null : { nome: 'Solo/Duo', tier: ['GRANDMASTER', '', 'EMERALD'][i] || 'GOLD', divisao: i ? 'II' : '', pdl: 312, vitorias: 240, derrotas: eu && i === 0 ? 201 : null },
          maestria: { nivel: [42, 0, 7][i] || 5, pontos: [1240000, 0, 61000][i] ?? 3000 }, recentes: { jogos: 20, vitorias: [14, 6, 10][i] ?? 11, kda: 3.4, sequencia: [5, -4, 1][i] ?? 1, campeao: { jogos: 6, vitorias: 4 } } })
        return { pronto: true, meu: contexto.meu.map((m, i) => f(m, i, true)), inimigo: contexto.inimigo.map((m, i) => f(m, i, false)) }
      }
      if (c === '/api/build/tier') return { rotas: { TOP: linhas, JUNGLE: linhas, MIDDLE: linhas, BOTTOM: linhas, UTILITY: linhas } }
      if (c === '/api/config') return config
      return []
    },
    async post(c, b) {
      if (c === '/api/build/campeao') return b.modo === 'arena' ? { ...build(b), runas: null, feiticos: [], quarto: [], quinto: [], prismaticos: opcoes().map((o, i) => ({ ...o, letra: 'BSA'[i] })) } : build(b)
      if (c === '/api/build/cartas-arena') return { cartas: Array.from({ length: 24 }, (_, i) => ({ id: i, nome: 'Carta ' + (i + 1), icone: '', letra: 'SABCD'[Math.floor(i / 5)] })) }
      if (c === '/api/build/aprimoramentos') return { parcial: false, cartas: Array.from({ length: 203 }, (_, i) => (i < 18 ? 0 : i < 53 ? 1 : i < 81 ? 2 : i < 85 ? 3 : i < 124 ? 4 : 5)).map((tier, i) => ({ id: i, nome: 'Aprimoramento ' + (i + 1), descricao: 'Descrição de teste.', icone: '', tier, letra: 'SABCDE'[tier], nota: 80 - tier, uso: 1.2 })) }
      if (c === '/api/config') return (config = { ...config, ...b })
      return { ok: true }
    },
  }
})()
