// Abas novas: Campeões (tabelas), Perfil, Notícias e Classic. Usa o que o janelaBuild.js já tem (window.Nexora).
'use strict'
;(() => {
  const N = window.Nexora
  const { TELAS, E, api, esc, rosto, foto, campeao, pct, cor, num, avisar, repintar } = N
  const tela = document.getElementById('tela')
  const ROTAS = { TOP: 'Topo', JUNGLE: 'Selva', MIDDLE: 'Meio', BOTTOM: 'Atirador', UTILITY: 'Suporte', OUTROS: 'Outros modos' }
  const TIERS = ['OP', 'S', 'A', 'B', 'C', 'D']
  const ELOS = { IRON: 'Ferro', BRONZE: 'Bronze', SILVER: 'Prata', GOLD: 'Ouro', PLATINUM: 'Platina', EMERALD: 'Esmeralda', DIAMOND: 'Diamante', MASTER: 'Mestre', GRANDMASTER: 'Grão-Mestre', CHALLENGER: 'Desafiante' }
  const opcoes = (l, atual) => l.map(([v, t]) => `<option value="${v}" ${v === atual ? 'selected' : ''}>${t}</option>`).join('')
  const botoes = (chave, l, atual) => `<div class="linha">${l.map(([v, t]) => `<button class="${v === atual ? 'ativo' : ''}" data-x="${chave}" data-v="${v}">${t}</button>`).join('')}</div>`

  // Carrega uma vez por chave; a tela é redesenhada a cada 2 s, então o pedido não pode repetir.
  const guardado = new Map()
  function dados(chave, pedir) {
    let d = guardado.get(chave)
    if (!d) {
      d = {}
      guardado.set(chave, d)
      pedir().then((v) => { d.v = v }, (e) => { d.erro = e.message }).then(repintar)
    }
    return d
  }
  const espera = (d, chave) => (d.erro ? `<p>${esc(d.erro)}</p><button data-x="denovo" data-v="${esc(chave)}">Tentar de novo</button>` : '<p>Carregando…</p>')

  // ---------- campeões ----------
  const T = { modo: 'ranked', regiao: 'br', elo: 'emerald_plus', rota: '', ordem: 'tier', busca: '' }
  TELAS.tabela = () => {
    const chave = `t/${T.modo}/${T.regiao}/${T.elo}`
    const d = dados(chave, () => api.post('/api/tabela', { modo: T.modo, regiao: T.regiao, elo: T.elo }))
    const filtros = botoes('modo', [['ranked', 'Ranqueada'], ['aram', 'ARAM'], ['urf', 'URF'], ['arena', 'Arena']], T.modo)
      + `<div class="linha"><select data-xs="regiao">${opcoes([['br', 'Brasil'], ['global', 'Mundo'], ['na', 'América do Norte'], ['euw', 'Europa'], ['kr', 'Coreia']], T.regiao)}</select>
      ${T.modo === 'ranked' ? `<select data-xs="elo">${opcoes([['all', 'Todos os elos'], ['gold_plus', 'Ouro+'], ['platinum_plus', 'Platina+'], ['emerald_plus', 'Esmeralda+'], ['diamond_plus', 'Diamante+'], ['master_plus', 'Mestre+']], T.elo)}</select>
      <select data-xs="rota">${opcoes([['', 'Todas as rotas'], ...Object.entries(ROTAS).slice(0, 5)], T.rota)}</select>` : ''}
      <select data-xs="ordem">${opcoes([['tier', 'Por tier'], ['vitoria', 'Mais vitória'], ['escolha', 'Mais escolhidos'], ['ban', 'Mais banidos'], ['jogos', 'Mais jogos']], T.ordem)}</select>
      <input id="buscaTabela" class="cresce" data-xi="busca" placeholder="Procurar…" value="${esc(T.busca)}"></div>`
    if (!d.v) return filtros + espera(d, chave)
    const q = T.busca.trim().toLowerCase()
    const l = d.v.linhas.filter((x) => (T.modo !== 'ranked' || !T.rota || x.rota === T.rota) && (!q || campeao(x.id).nome.toLowerCase().includes(q)))
    if (T.ordem !== 'tier') l.sort((a, b) => (b[T.ordem] || 0) - (a[T.ordem] || 0))
    const arena = T.modo === 'arena'
    return filtros + `<table><thead><tr><th>Campeão</th><th>Tier</th><th>${arena ? 'Posição' : 'Vitória'}</th><th>${arena ? '1º lugar' : 'Escolha'}</th><th>Ban</th><th>Jogos</th></tr></thead><tbody>${l.slice(0, 250).map((x) => `<tr>
      <td><button data-ver="${x.id}" data-ver-rota="${x.rota}">${rosto(x.id, 'redonda')}<span class="nome">${esc(campeao(x.id).nome)}</span></button></td>
      <td><span class="tier t${x.tier}">${TIERS[x.tier] || x.tier || '—'}</span></td>
      <td class="${arena ? '' : cor(x.vitoria)}">${arena ? (x.colocacao ?? '—') : pct(x.vitoria)}</td><td>${pct(arena ? x.primeiro : x.escolha)}</td><td>${pct(x.ban)}</td><td>${num(x.jogos)}</td></tr>`).join('')}</tbody></table>
      <p><small>Dados: OP.GG, versão ${esc(d.v.versao)}.</small></p>`
  }

  // barra de 0 a 100 (SVG: a proteção da página não deixa usar estilo na própria tag)
  const barra = (v, tipo = '') => `<svg class="barra ${tipo}" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="fundo" width="100" height="6"/><rect width="${Math.max(0, Math.min(100, v || 0))}" height="6"/></svg>`
  const taxa = (v, n) => (n ? Math.round((v / n) * 100) : 0)
  const painel = (titulo, corpo, classe = '') => `<section class="painel ${classe}">${titulo ? `<h3>${titulo}</h3>` : ''}${corpo}</section>`

  // O que cada marca quer dizer (aparece ao passar o mouse). As contas são as mesmas que criam a marca.
  const EXPLICA = [
    [/vitórias seguidas$/, 'Venceu todas essas partidas mais recentes, uma atrás da outra.'],
    [/derrotas seguidas$/, 'Perdeu todas essas partidas mais recentes, uma atrás da outra.'],
    [/^Em boa fase$/, 'Venceu 55% ou mais das partidas recentes.'],
    [/^Joga muito de /, 'Escolhe muito esse campeão: várias partidas recentes ou 100 mil pontos de maestria ou mais.'],
    [/^Só joga de /, 'Metade ou mais das partidas recentes foram com esse campeão.'],
    [/^Primeira vez de /, 'Não tem nenhum ponto de maestria com esse campeão.'],
    [/^Variado$/, 'Troca bastante de campeão nas partidas recentes.'],
    [/^Fora da rota principal$/, 'Está numa rota diferente da que mais joga.'],
    [/^Agressivo$/, 'Faz 8 abates ou mais por partida, em média.'],
    [/^Muito dano$/, 'Causa 1.000 de dano ou mais em campeões por minuto.'],
    [/^Muito ouro$/, 'Ganha 500 de ouro ou mais por minuto.'],
    [/^Morre bastante$/, 'Morre 8 vezes ou mais por partida, em média.'],
    [/^Ajuda o time$/, 'Dá 12 assistências ou mais por partida, em média.'],
    [/^Bom farm$/, 'Mata muitas tropas e monstros: 7 ou mais por minuto (8 numa partida só).'],
    [/^Boa visão$/, 'Coloca e destrói sentinelas acima da média.'],
    [/^Sem mortes$/, 'Terminou a partida sem morrer, com 5 ou mais abates e assistências.'],
    [/^Pentakill$/, 'Abateu os 5 inimigos em sequência.'],
    [/^Quadrakill$/, 'Abateu 4 inimigos em sequência.'],
    [/^Triplekill$/, 'Abateu 3 inimigos em sequência.'],
  ]
  const selo = (texto, tipo = '') => `<i class="${tipo}" title="${esc(EXPLICA.find(([r]) => r.test(texto))?.[1] || '')}">${esc(texto)}</i>`

  // ---------- meta ----------
  const M = { rota: '' }
  TELAS.meta = () => {
    const chave = 't/ranked/br/emerald_plus'
    const d = dados(chave, () => api.post('/api/tabela', { modo: 'ranked', regiao: 'br', elo: 'emerald_plus' }))
    const filtro = '<div class="titulo"><h2>Visão geral do meta</h2><small>Ranqueada · Brasil · Esmeralda+</small></div>' + botoes('rotaMeta', [['', 'Todas'], ...Object.entries(ROTAS).slice(0, 5)], M.rota)
    if (!d.v) return filtro + espera(d, chave)
    const l = d.v.linhas.filter((c) => !M.rota || c.rota === M.rota)
    const topo = (campoOrdem, base) => [...base].sort((a, b) => (b[campoOrdem] || 0) - (a[campoOrdem] || 0)).filter((c, i, a) => a.findIndex((o) => o.id === c.id) === i).slice(0, 6)
    const quadro = (titulo, campoOrdem, base, tipo) => { const t = topo(campoOrdem, base), maior = t[0]?.[campoOrdem] || 1; return painel(titulo, t.map((c, i) => `<button class="posto" data-ver="${c.id}" data-ver-rota="${c.rota}"><small>${i + 1}</small>${rosto(c.id, 'mini')}<span class="nome">${esc(campeao(c.id).nome)}</span>${barra(campoOrdem === 'vitoria' ? c[campoOrdem] : (c[campoOrdem] / maior) * 100, tipo)}<small>${pct(c[campoOrdem])}</small></button>`).join('')) }
    return filtro + `<div class="trio">${quadro('Mais escolhidos', 'escolha', l, 'roxo')}${quadro('Mais vitórias', 'vitoria', l.filter((c) => c.escolha >= 1), '')}${quadro('Mais banidos', 'ban', l, 'vermelha')}</div>`
      + `<p><small>Dados: OP.GG, versão ${esc(d.v.versao)}. O que mudou em cada campeão está nas notas de atualização, em Notícias.</small></p>`
  }

  // ---------- perfil ----------
  const P = { nome: '', parte: 'geral', quantas: 15, fila: '', campeao: '', filaCamp: '', filaRota: '', periodo: '30', ordemCamp: 'n', detalhe: '', filaDet: '' }
  const ROTA_FILAS = [['', 'Todas'], ['Solo/Duo', 'Solo/Duo'], ['Flex', 'Flex']]
  // as partidas do recorte escolhido: as últimas 30 ou tudo o que já foi guardado
  const recorte = (l) => (P.periodo === '30' ? l.slice(0, 30) : l)
  const FILTROS_FILA = [['', 'Todas'], ['Solo/Duo', 'Solo/Duo'], ['Flex', 'Flex'], ['ARAM', 'ARAM'], ['Arena', 'Arena']]
  const daFila = (j, f) => !f || (f === 'ARAM' ? j.filaNome.startsWith('ARAM') : j.filaNome === f)
  const jogadas = (p) => p.partidas.filter((j) => j.minutos > 3)

  // Marcas do jogador, tiradas das partidas recentes.
  function marcas(l) {
    if (!l.length) return []
    const r = [], v = l.filter((j) => j.vitoria).length, media = (k) => l.reduce((n, j) => n + j[k], 0) / l.length
    let seguidas = 0
    while (l[seguidas] && l[seguidas].vitoria === l[0].vitoria) seguidas++
    if (seguidas >= 3) r.push([l[0].vitoria ? 'boa' : 'ruim', `${seguidas} ${l[0].vitoria ? 'vitórias' : 'derrotas'} seguidas`])
    if (taxa(v, l.length) >= 55) r.push(['boa', 'Em boa fase'])
    const porCamp = new Map()
    for (const j of l) porCamp.set(j.campeaoId, (porCamp.get(j.campeaoId) || 0) + 1)
    const [fav, vezes] = [...porCamp].sort((a, b) => b[1] - a[1])[0]
    if (vezes >= 5) r.push(['', 'Joga muito de ' + campeao(fav).nome])
    if (porCamp.size >= l.length * 0.6 && l.length >= 10) r.push(['', 'Variado'])
    if (media('dpm') >= 1000) r.push(['boa', 'Muito dano'])
    if (media('mortes') >= 8) r.push(['ruim', 'Morre bastante'])
    if (media('assistencias') >= 12) r.push(['boa', 'Ajuda o time'])
    return r
  }

  function porRota(todas) {
    const l = recorte(todas.filter((j) => j.rota && daFila(j, P.filaRota)))
    const linhas = Object.entries(ROTAS).slice(0, 5).map(([k, t]) => { const g = l.filter((j) => j.rota === k); return { k, t, n: g.length, v: taxa(g.filter((j) => j.vitoria).length, g.length) } }).sort((a, b) => b.n - a.n)
    const maior = linhas[0]?.n || 1
    return botoes('filaRota', ROTA_FILAS, P.filaRota) + `<small>${l.length} partidas de Summoner’s Rift</small>` + '<div class="medida cab"><span></span><small>Jogadas</small><small></small><small>Vitória</small></div>' + linhas.map((x) => `<button class="medida abre" data-x="detalhe" data-v="r:${x.k}"><span>${x.t}</span>${barra((x.n / maior) * 100, 'roxo')}<small>${x.n}</small>${barra(x.v)}<small class="${x.n ? cor(x.v) : ''}">${x.n ? x.v + '%' : '—'}</small></button>`).join('')
  }

  function porCampeao(l) {
    const m = new Map()
    for (const j of recorte(l.filter((x) => daFila(x, P.filaCamp)))) {
      const c = m.get(j.campeaoId) || { id: j.campeaoId, n: 0, v: 0, a: 0, m: 0, s: 0, lugar: 0, lugares: 0 }
      if (j.colocacao) { c.lugar += j.colocacao; c.lugares++ }
      c.n++; c.v += j.vitoria ? 1 : 0; c.a += j.abates; c.m += j.mortes; c.s += j.assistencias
      m.set(j.campeaoId, c)
    }
    const t = [...m.values()].sort((a, b) => (P.ordemCamp === 'v' ? b.v / b.n - a.v / a.n || b.n - a.n : b.n - a.n)).slice(0, 10), maior = Math.max(1, ...t.map((c) => c.n))
    return botoes('filaCamp', FILTROS_FILA, P.filaCamp) + botoes('ordemCamp', [['n', 'Mais jogados'], ['v', 'Mais vitória']], P.ordemCamp) + (t.length ? t.map((c) => `<button class="posto" data-x="detalhe" data-v="c:${c.id}">${rosto(c.id, 'mini')}<span class="nome">${esc(campeao(c.id).nome)}<small>KDA ${((c.a + c.s) / Math.max(1, c.m)).toFixed(1).replace('.', ',')}${c.lugares ? ` · posição média ${(c.lugar / c.lugares).toFixed(1).replace('.', ',')}` : ''}</small></span>${barra((c.n / maior) * 100, 'roxo')}<small>${c.n}</small><small class="${cor(taxa(c.v, c.n))}">${taxa(c.v, c.n)}%</small></button>`).join('') : '<p>Nenhuma partida nessa fila.</p>')
  }

  // Padrões: como a pessoa vai em cada situação. l vem da mais nova para a mais velha.
  function padroes(l) {
    const de = (g) => ({ n: g.length, v: taxa(g.filter((j) => j.vitoria).length, g.length) })
    return [['Depois de uma vitória', de(l.filter((j, i) => l[i + 1]?.vitoria))], ['Depois de uma derrota', de(l.filter((j, i) => l[i + 1] && !l[i + 1].vitoria))],
      ['Partidas curtas (até 25 min)', de(l.filter((j) => j.minutos <= 25))], ['Partidas longas (mais de 25 min)', de(l.filter((j) => j.minutos > 25))]]
      .map(([t, x]) => `<div class="medida larga"><span>${t}</span>${barra(x.v)}<small class="${x.n ? cor(x.v) : ''}">${x.n ? `${x.v}% em ${x.n}` : '—'}</small></div>`).join('')
  }

  function historico(p) {
    const ids = [...new Set(p.partidas.map((j) => j.campeaoId))].sort((a, b) => campeao(a).nome.localeCompare(campeao(b).nome))
    const l = p.partidas.filter((j) => daFila(j, P.fila) && (!P.campeao || j.campeaoId === +P.campeao))
    const v = l.filter((j) => j.vitoria).length
    return `<div class="linha"><select data-xs="fila">${opcoes(FILTROS_FILA.map(([k, t]) => [k, k ? t : 'Todas as filas']), P.fila)}</select>
      <select data-xs="campeao">${opcoes([['', 'Todos os campeões'], ...ids.map((i) => [String(i), esc(campeao(i).nome)])], P.campeao)}</select><span class="cresce"></span><small>${l.length ? `${v}V ${l.length - v}D · ${taxa(v, l.length)}%` : ''}</small></div>`
      + (l.slice(0, P.quantas).map(linhaPartida).join('')
        || `<p>${p.semHistorico ? 'O LoL não mandou o histórico agora.' : 'Nenhuma partida com esse filtro.'}</p>`)
      + (l.length > P.quantas ? '<button data-x="mais" data-v="">Ver mais</button>' : '')
  }

  function linhaPartida(j) {
    return `<div class="partida ${j.vitoria ? 'ganhou' : 'perdeu'}">${rosto(j.campeaoId)}<span><b class="${j.vitoria ? 'boa' : 'ruim'}">${j.vitoria ? 'Vitória' : 'Derrota'}</b><small>${esc(j.filaNome)} · ${j.minutos} min · ${esc(String(j.data).slice(0, 10).split('-').reverse().join('/'))}</small></span>
        <span><b>${j.abates} / ${j.mortes} / ${j.assistencias}</b><small>${num(j.dpm)} dano · ${num(j.opm)} ouro · ${String(j.cspm).replace('.', ',')} farm por min</small></span>
        <span class="itens">${j.itens.map((i) => foto(i, '', 'item')).join('')}</span>${j.minutos >= 5 && j.marcas.length ? `<span class="selos">${j.marcas.map((m) => selo(m)).join('')}</span>` : ''}</div>`
  }

  function laboratorio(p) {
    const meta = dados('t/ranked/br/emerald_plus', () => api.post('/api/tabela', { modo: 'ranked', regiao: 'br', elo: 'emerald_plus' }))
    const rota = p.rotas.find((r) => r.rota !== 'OUTROS')
    if (!rota) return '<p>Jogue algumas partidas em Summoner’s Rift para a análise aparecer.</p>'
    const total = rota.campeoes.reduce((n, c) => n + c.vitorias + c.derrotas, 0), v = rota.campeoes.reduce((n, c) => n + c.vitorias, 0), top = rota.campeoes[0]
    const resumo = painel(ROTAS[rota.rota], `<p>${total} partidas com ${rota.campeoes.length} campeões. O mais jogado é ${esc(campeao(top.id).nome)} (${taxa(top.vitorias + top.derrotas, total)}%). Vitória na rota: <span class="${cor(taxa(v, total))}">${taxa(v, total)}%</span>.</p>`)
    if (!meta.v) return resumo + espera(meta, 't/ranked/br/emerald_plus')
    const tenho = new Set(rota.campeoes.map((c) => c.id))
    return resumo + painel('Fortes no meta que você não jogou', `<div class="grade">${meta.v.linhas.filter((c) => c.rota === rota.rota && !tenho.has(c.id)).slice(0, 8).map((c) => `<button class="cartao" data-ver="${c.id}" data-ver-rota="${c.rota}">${rosto(c.id)}<span><span class="nome">${esc(campeao(c.id).nome)}</span><small class="${cor(c.vitoria)}">${pct(c.vitoria)}</small></span></button>`).join('')}</div>`)
  }

  // ---------- gráficos e telas de detalhe ----------
  const media = (l, fn) => (l.length ? l.reduce((n, j) => n + fn(j), 0) / l.length : 0)
  const com1 = (v) => (Math.round(v * 10) / 10).toLocaleString('pt-BR')
  const porMin = (k) => (j) => (j[k] || 0) / Math.max(1, j.minutos)
  // partidas guardadas antes não têm os totais: saem das médias por minuto
  const completa = (j) => ({ dano: j.dpm * j.minutos, ouro: j.opm * j.minutos, farm: j.cspm * j.minutos, ...j })
  const NIVEIS = { ...ELOS, MASTER: 'Mestre', GRANDMASTER: 'Grão-Mestre', CHALLENGER: 'Desafiante' }
  const CATEGORIAS = { COLLECTION: 'Coleção', TEAMWORK: 'Trabalho em equipe', EXPERTISE: 'Especialização', VETERANCY: 'Vivência', IMAGINATION: 'Imaginação' }
  const dia = (d) => esc(String(d).slice(0, 10).split('-').reverse().join('/'))

  // linha do tempo em SVG (da partida mais antiga para a mais nova), com a média tracejada
  function grafico(titulo, valores, escrever = com1) {
    if (valores.length < 2) return ''
    const max = Math.max(...valores), min = Math.min(...valores), y = (v) => (max === min ? 25 : 46 - ((v - min) / (max - min)) * 42)
    const m = media(valores, (v) => v)
    return painel(titulo, `<svg class="grafico" viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="100" y1="${y(m)}" y2="${y(m)}"/><polyline points="${valores.map((v, i) => `${(i / (valores.length - 1)) * 100},${y(v)}`).join(' ')}"/></svg>
      <small>${valores.length} partidas · média ${escrever(m)} · de ${escrever(min)} a ${escrever(max)}</small>`)
  }
  const linhaVitoria = (t, g) => { const v = taxa(g.filter((j) => j.vitoria).length, g.length); return `<div class="medida larga"><span>${t}</span>${barra(v)}<small class="${g.length ? cor(v) : ''}">${g.length ? `${v}% em ${g.length}` : '—'}</small></div>` }
  function graficos(l) {
    const velhas = [...l].reverse()
    let v = 0
    const vitorias = velhas.map((j, i) => { v += j.vitoria ? 1 : 0; return (v / (i + 1)) * 100 })
    const rift = velhas.filter((j) => j.rota)
    return grafico('Taxa de vitória ao longo das partidas', vitorias, (n) => Math.round(n) + '%')
      + grafico('Ouro por minuto', velhas.map((j) => j.opm), (n) => num(Math.round(n)))
      + grafico('Farm por minuto (Summoner’s Rift)', rift.map((j) => j.cspm))
  }

  function comportamento(l) {
    const quando = (j) => new Date(j.data)
    const emSerie = (venceu, n) => l.filter((j, i) => l.slice(i + 1, i + 1 + n).length === n && l.slice(i + 1, i + 1 + n).every((x) => x.vitoria === venceu))
    const dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
    const horas = [['Madrugada (0h às 6h)', 0, 6], ['Manhã (6h às 12h)', 6, 12], ['Tarde (12h às 18h)', 12, 18], ['Noite (18h às 24h)', 18, 24]]
    return painel('Sequências', padroes(l) + linhaVitoria('Depois de 3 vitórias seguidas', emSerie(true, 3)) + linhaVitoria('Depois de 3 derrotas seguidas', emSerie(false, 3)))
      + painel('Vitória por dia da semana', dias.map((t, d) => linhaVitoria(t, l.filter((j) => quando(j).getDay() === d))).join(''))
      + painel('Vitória por hora do dia', horas.map(([t, de, ate]) => linhaVitoria(t, l.filter((j) => quando(j).getHours() >= de && quando(j).getHours() < ate))).join(''))
      + graficos(l)
  }

  function recordes(l) {
    const itens = [['Abates', 'abates'], ['Assistências', 'assistencias'], ['Dano em campeões', 'dano'], ['Ouro', 'ouro'], ['Tropas e monstros', 'farm'], ['Placar de visão', 'visao'], ['Sentinelas colocadas', 'colocadas'], ['Sentinelas destruídas', 'abatidas'], ['Partida mais longa (min)', 'minutos']]
    return painel('Recordes nas partidas guardadas', itens.map(([t, k]) => {
      const j = l.map(completa).reduce((m, x) => ((x[k] || 0) > (m?.[k] || 0) ? x : m), null)
      return j ? `<div class="recorde">${rosto(j.campeaoId, 'mini')}<span class="nome">${t}<small>${esc(campeao(j.campeaoId).nome)} · ${esc(j.filaNome)} · ${dia(j.data)}</small></span><b>${num(Math.round(j[k]))}</b></div>` : ''
    }).join('') || '<p>Ainda não há partidas guardadas.</p>')
  }

  function desafios() {
    const d = dados('desafios', () => api.get('/api/perfil/desafios'))
    if (!d.v) return espera(d, 'desafios')
    const v = d.v
    if (!v.nivel) return '<p>O LoL não mandou os desafios agora.</p>'
    return painel('Desafios', `<b class="elo">${NIVEIS[v.nivel] || esc(v.nivel)}</b><small> top ${com1(v.top)}%</small>` + v.categorias.map((c) => `<div class="medida larga"><span>${CATEGORIAS[c.categoria] || esc(c.categoria)}</span>${barra(c.max ? (c.atual / c.max) * 100 : 0, 'roxo')}<small>${num(c.atual)}/${num(c.max)}</small></div>`).join(''))
      + painel('Concluídos mais raros', v.raros.map((c) => `<div class="bloco" title="${esc(c.descricao)}"><span class="cresce">${esc(c.nome)}</span><small>${NIVEIS[c.nivel] || esc(c.nivel)} · top ${com1(c.top)}%</small><small>${c.em ? new Date(c.em).toLocaleDateString('pt-BR') : ''}</small></div>`).join(''))
  }

  // desempenho com um campeão ou numa rota, comparado com a média da própria pessoa
  function desempenho(p, todas) {
    const [tipo, v] = P.detalhe.split(':')
    const titulo = tipo === 'c' ? campeao(+v).nome : ROTAS[v]
    const geral = todas.filter((j) => daFila(j, P.filaDet))
    const l = geral.filter((j) => (tipo === 'c' ? j.campeaoId === +v : j.rota === v))
    const topo = `<div class="titulo">${tipo === 'c' ? rosto(+v, 'grande') : ''}<h2>${esc(titulo)}</h2><small>${esc(p.nome)}</small><span class="cresce"></span>${tipo === 'c' ? `<button data-ver="${+v}">Ver build</button>` : ''}</div>` + botoes('filaDet', FILTROS_FILA, P.filaDet)
    if (!l.length) return topo + '<p>Nenhuma partida nesse filtro.</p>'
    const vit = l.filter((j) => j.vitoria).length, a = media(l, (j) => j.abates), m = media(l, (j) => j.mortes), s = media(l, (j) => j.assistencias)
    const medidas = [['Ouro por minuto', (j) => j.opm], ['Tropas e monstros por minuto', (j) => j.cspm], ['Dano por minuto', (j) => j.dpm], ['Abates + assistências por minuto', (j) => (j.abates + j.assistencias) / Math.max(1, j.minutos)], ['Mortes por partida', (j) => j.mortes], ['Visão por minuto', porMin('visao')]]
    const compara = medidas.map(([t, fn]) => { const x = media(l, fn), y = media(geral, fn), maior = Math.max(x, y, 0.001), dif = y ? Math.round(((x - y) / y) * 100) : 0
      return `<div class="compara"><span>${t}</span><small>${com1(x)}</small>${barra((x / maior) * 100, 'roxo')}<small>${com1(y)}</small>${barra((y / maior) * 100)}<small class="${(t.startsWith('Mortes') ? dif <= 0 : dif >= 0) ? 'boa' : 'ruim'}">${dif > 0 ? '+' : ''}${dif}%</small></div>` }).join('')
    const outros = tipo === 'c' ? '' : (() => { const c = new Map(); for (const j of l) c.set(j.campeaoId, [...(c.get(j.campeaoId) || []), j]); return painel('Campeões nessa rota', [...c].sort((x, y) => y[1].length - x[1].length).slice(0, 8).map(([id, g]) => linhaVitoria(esc(campeao(id).nome), g)).join('')) })()
    return topo + `<div class="trio">${painel('Jogadas', `<b class="elo">${l.length}</b><small>${vit} vitórias · ${l.length - vit} derrotas</small>`)}${painel('Vitória', `<b class="elo">${taxa(vit, l.length)}%</b>${barra(taxa(vit, l.length))}`)}${painel('Média KDA', `<b class="elo">${com1(a)} / ${com1(m)} / ${com1(s)}</b><small>KDA ${com1((a + s) / Math.max(1, m))}</small>`)}</div>`
      + painel('Nessas partidas (roxo) x sua média geral (verde)', compara) + outros + graficos(l) + painel('Partidas analisadas', l.slice(0, 15).map(linhaPartida).join(''))
  }

  TELAS.perfil = () => {
    const chave = `p/${P.nome}`
    const d = dados(chave, () => api.post('/api/perfil', { nome: P.nome }))
    if (!d.v) return espera(d, chave)
    const p = d.v
    const cabeca = `<div class="titulo"><h2>${esc(p.nome)}</h2><small>nível ${num(p.nivel)}</small><span class="cresce"></span>${P.nome ? '<button data-x="eu" data-v="">Meu perfil</button>' : ''}<button data-x="denovo" data-v="${esc(chave)}">Atualizar</button></div>`
    if (p.privado) return cabeca + '<p>Perfil privado.</p>'
    const elos = `<div class="elos">${p.elos.map((e) => { const n = e.vitorias + e.derrotas, v = e.derrotas ? taxa(e.vitorias, n) : 0; return painel(e.fila, `<b class="elo">${ELOS[e.tier] || esc(e.tier)} ${e.divisao}</b><small>${e.pdl} PDL · ${e.vitorias} vitórias${e.derrotas ? ` · ${e.derrotas} derrotas · ${v}%` : ''}</small>${e.derrotas ? barra(v) : ''}`) }).join('') || painel('Ranqueada', '<p>Sem elo.</p>')}</div>`
    const outros = P.nome ? null : dados('inimigos', () => api.get('/api/perfil/inimigos'))
    const nomeElo = (tier, divisao) => `${ELOS[tier] || esc(tier)}${['I', 'II', 'III', 'IV'].includes(divisao) && !['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tier) ? ' ' + divisao : ''}`
    const temporadas = painel('Temporadas e adversários', ((p.passado || []).map((x) => `<p>${x.fila}: ${[x.anterior && `temporada passada ${nomeElo(x.anterior, x.anteriorDivisao)}`, x.maior && `maior elo ${nomeElo(x.maior, x.maiorDivisao)}`].filter(Boolean).join(' · ')}</p>`).join('') || '<p>Sem elo de temporadas anteriores.</p>')
      + (outros ? `<p>Elo médio dos inimigos: <b>${outros.v ? (outros.v.media ? nomeElo(outros.v.media.tier, outros.v.media.divisao) : 'sem dados') : outros.erro ? 'sem dados' : 'calculando…'}</b>${outros.v?.media ? ` <small>(últimas ${outros.v.partidas} ranqueadas solo)</small>` : ''}</p>` : ''))
    if (P.detalhe) return `<div class="pilha">${desempenho(p, jogadas(p))}</div>`
    const meu = !P.nome
    const abas = botoes('parte', [['geral', 'Visão geral'], ['analise', 'Análise'], ['padroes', 'Padrões'], ['recordes', 'Recordes'], ...(meu ? [['desafios', 'Desafios']] : []), ['pdl', 'PDL']], P.parte)
    if (P.parte === 'padroes') return cabeca + elos + abas + `<div class="pilha">${comportamento(jogadas(p))}</div>`
    if (P.parte === 'recordes') return cabeca + elos + abas + `<div class="pilha">${recordes(jogadas(p))}</div>`
    if (P.parte === 'desafios') return cabeca + elos + abas + `<div class="pilha">${desafios()}</div>`
    if (P.parte === 'analise') return cabeca + elos + abas + laboratorio(p)
    if (P.parte === 'pdl') return cabeca + elos + abas + painel('PDL anotado neste computador', p.pdl.length ? [...p.pdl].reverse().map((x) => `<div class="bloco"><span class="rotulo">${new Date(x.em).toLocaleDateString('pt-BR')}</span><span class="cresce">${x.fila}</span><b>${ELOS[x.tier] || esc(x.tier)} ${x.divisao} · ${x.pdl} PDL</b></div>`).join('') : '<p>O histórico de PDL começa a ser anotado agora, só na sua conta. O LoL não informa o passado.</p>')
    const l = jogadas(p)
    return cabeca + elos + temporadas + abas + `<div class="colunas"><div>${painel(`Últimas ${p.partidas.length} partidas`, historico(p))}</div>
      <div>${painel('Marcas do jogador', `<div class="selos">${marcas(l).map(([k, t]) => selo(t, k)).join('') || '<small>Poucas partidas para marcar.</small>'}</div>`)}
      ${botoes('periodo', [['30', 'Últimas 30'], ['tudo', `Tudo guardado (${l.length})`]], P.periodo)}
      ${painel('Por rota', porRota(l))}
      ${painel('Por campeão', porCampeao(l))}${painel('Seus padrões', padroes(l))}</div></div>`
  }

  // ---------- partida: um cartão por jogador ----------
  const partidaBasica = TELAS.partida
  const virgula = (v) => String(v ?? '—').replace('.', ',')
  // anel com a porcentagem (SVG com atributos: a proteção da página não deixa estilo na tag)
  const anel = (titulo, x) => {
    const v = x?.jogos ? taxa(x.vitorias, x.jogos) : null
    return `<div class="anel ${v == null ? 'nada' : v >= 50 ? 'boa' : 'ruim'}"><svg viewBox="0 0 40 40" aria-hidden="true"><circle class="fundo" cx="20" cy="20" r="17"/><circle class="valor" cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="${v || 0} 100" transform="rotate(-90 20 20)"/><text x="20" y="24">${v == null ? '—' : v + '%'}</text></svg><small>${titulo}</small><small>${x?.jogos || 0} jogos</small></div>`
  }
  function selosDe(f) {
    const r = f.recentes, d = f.detalhes, m = f.maestria, nome = campeao(f.id).nome, l = []
    if (m && !m.pontos) l.push(['ruim', 'Primeira vez de ' + nome])
    else if (r?.jogos >= 8 && r.campeao.jogos >= r.jogos * 0.5) l.push(['boa', 'Só joga de ' + nome])
    else if (m?.pontos >= 100000) l.push(['boa', 'Joga muito de ' + nome])
    if (r && r.sequencia >= 3) l.push(['boa', r.sequencia + ' vitórias seguidas'])
    if (r && r.sequencia <= -3) l.push(['ruim', -r.sequencia + ' derrotas seguidas'])
    if (f.rota && d?.rota && f.rota !== d.rota) l.push(['ruim', 'Fora da rota principal'])
    if (d?.media.abates >= 8) l.push(['boa', 'Agressivo'])
    if (d?.media.mortes >= 8) l.push(['ruim', 'Morre bastante'])
    if (d?.media.assistencias >= 12) l.push(['boa', 'Ajuda o time'])
    if (d?.media.farm >= 7) l.push(['boa', 'Bom farm'])
    if (d?.media.visao >= 1.5) l.push(['boa', 'Boa visão'])
    return l
  }
  function cartaoJogador(f) {
    const cabeca = `<header>${rosto(f.id)}<span><b>${esc(f.nome || campeao(f.id).nome)}</b><small>${f.nivel ? 'nível ' + num(f.nivel) : esc(campeao(f.id).nome)}</small></span></header>`
    if (f.oculto || f.privado) return `<article class="ficha">${cabeca}<p><small>${f.oculto ? 'Nome oculto' : 'Perfil privado'}</small></p></article>`
    const e = f.elo, r = f.recentes, d = f.detalhes, n = e && e.derrotas != null ? e.vitorias + e.derrotas : 0
    const rota = d?.rota || f.rota
    return `<article class="ficha ${f.eu ? 'meu' : ''}">${cabeca}
      <div class="meio"><div><small>Com ${esc(campeao(f.id).nome)}</small><b>${d?.com.abates != null ? `${virgula(d.com.abates)} / ${virgula(d.com.mortes)} / ${virgula(d.com.assistencias)}` : '—'}</b>
        <small>${r?.campeao.jogos ? `${taxa(r.campeao.vitorias, r.campeao.jogos)}% (${r.campeao.vitorias}/${r.campeao.jogos})` : f.carregando ? '…' : 'sem partidas recentes'}</small><small>${f.maestria ? 'Maestria ' + f.maestria.nivel : ''}</small></div>
        <div><small>${e?.nome || 'Ranqueada'}</small><b>${e ? `${ELOS[e.tier] || esc(e.tier)} ${e.divisao}` : e === null ? 'Sem elo' : f.carregando ? '…' : '—'}</b><small>${e ? e.pdl + ' PDL' : ''}</small><small>${e ? (n ? `${taxa(e.vitorias, n)}% (${e.vitorias}/${n})` : e.vitorias + ' vitórias') : ''}</small></div></div>
      <div class="aneis">${anel('12 horas', d?.horas12)}<div class="principal"><small>Rota principal</small><b>${rota ? ROTAS[rota] : '—'}</b></div>${anel('30 dias', d?.dias30)}</div>
      <div class="selos">${selosDe(f).map(([k, t]) => selo(t, k)).join('')}</div></article>`
  }
  TELAS.partida = () => {
    const j = E.jogadores
    if (!j?.meu.length) return partidaBasica()
    const time = (titulo, l, classe) => `<h3>${titulo}</h3><div class="fichas ${classe}">${l.map(cartaoJogador).join('')}</div>`
    return time('Seu time', j.meu, 'nosso') + time('Inimigos', j.inimigo, 'deles')
      + `<p><small>${j.pronto ? 'Contas feitas com até 40 partidas recentes do próprio LoL, sem as refeitas. Ctrl+Z ou Ctrl+X abre esta tela enquanto a partida carrega.' : 'Buscando os jogadores no LoL…'}</small></p>`
  }

  // ---------- cartinhas: ranking por tier no ARAM: Desordem e na Arena ----------
  const C = { modo: '', id: 0, busca: '' }
  TELAS.cartas = () => {
    const modo = C.modo || (E.ctx.modo === 'arena' ? 'arena' : 'aram')
    const id = C.id || E.ctx.campeaoId
    const topo = '<div class="titulo"><h2>Ranking das cartinhas</h2><small>Do tier S ao E, para o campeão escolhido</small></div>'
      + botoes('cartasModo', [['aram', 'ARAM: Desordem'], ['arena', 'Arena']], modo)
      + `<div class="linha"><input id="campeaoCartas" class="cresce" list="listaCampeoes" data-xc="campeao" placeholder="Procurar campeão…" autocomplete="off">
        ${C.id && E.ctx.campeaoId ? '<button data-x="meuCampeao" data-v="">Meu campeão</button>' : ''}
        <input id="buscaRanking" data-xi="carta" placeholder="Procurar carta…" autocomplete="off" value="${esc(C.busca)}"></div>`
    if (!id) return topo + '<p>Escolha um campeão no LoL ou procure um acima.</p>'
    const chave = `k/${modo}/${id}`
    const d = dados(chave, () => api.post(modo === 'arena' ? '/api/build/cartas-arena' : '/api/build/aprimoramentos', { id }))
    const nome = `<div class="linha">${rosto(id, 'grande')}<h2>${esc(campeao(id).nome)}</h2></div>`
    if (!d.v) return topo + nome + espera(d, chave)
    const q = C.busca.trim().toLowerCase()
    const l = d.v.cartas.filter((c) => !q || c.nome.toLowerCase().includes(q))
    const faixas = [...'SABCDE'].map((f) => [f, l.filter((c) => c.letra === f)]).filter(([, g]) => g.length)
    return topo + nome + (d.v.parcial ? '<p>O OP.GG não mandou as melhores cartas agora. Aqui estão só as outras.</p>' : '')
      + (faixas.map(([f, g]) => `<div class="faixa"><span class="tier t${'SABCDE'.indexOf(f) + 1}">${f}</span><div class="grade">${g.map((c) => `<div class="cartao carta" title="${esc(c.descricao || c.nome)}">${foto(c.icone, c.nome, 'mini')}<span><span class="nome">${esc(c.nome)}</span></span></div>`).join('')}</div></div>`).join('') || '<p>Nenhuma carta.</p>')
      + `<p><small>Dados: OP.GG.${modo === 'arena' ? ' Na Arena o tier é calculado pela Nexora com esses números.' : ''}</small></p>`
  }

  // ---------- notícias ----------
  let noticia = ''
  TELAS.noticias = () => {
    const d = dados('n', () => api.get('/api/novidades'))
    if (!d.v) return espera(d, 'n')
    const lista = `<div class="linha">${d.v.map((x) => `<button class="${x.id === noticia ? 'ativo' : ''}" data-x="noticia" data-v="${esc(x.id)}">${esc(x.titulo)}</button>`).join('')}</div>`
    const item = d.v.find((x) => x.id === noticia)
    if (!item) return lista + '<p>Escolha uma novidade ou as notas da atualização.</p>'
    if (item.notas) return lista + `<iframe class="notas" src="${esc(item.notas)}" sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer"></iframe>`
    const p = dados('n/' + noticia, () => api.post('/api/novidades', { id: noticia }))
    if (!p.v) return lista + espera(p, 'n/' + noticia)
    return lista + (p.v.arte ? `<img class="capa" src="${esc(api.img(p.v.arte))}" alt="">` : '') + `<h2>${esc(p.v.titulo)}</h2><p>${esc(p.v.texto)}</p>`
      + p.v.botoes.filter((b) => b.tipo === 'site').map((b) => `<button data-x="site" data-v="${esc(b.url)}">${esc(b.nome)}</button>`).join('')
  }

  // ---------- classic ----------
  let classic = 'campeoes'
  TELAS.classic = () => {
    const menu = botoes('classic', [['campeoes', 'Campeões'], ['runas', 'Runas']], classic)
    const chave = 'c/' + classic
    const d = dados(chave, () => api.get('/api/classico/' + classic))
    if (!d.v) return menu + espera(d, chave)
    if (classic === 'campeoes') return menu + `<div class="grade">${d.v.map((c) => `<div class="cartao">${foto(c.imagem, c.nome)}<span><span class="nome">${esc(c.nome)}</span><small>${c.tem ? 'Você tem' : c.gratis ? 'Grátis' : 'Não tem'}</small></span></div>`).join('')}</div>`
    const porId = new Map(d.v.runas.map((r) => [r.id, r]))
    const paginas = d.v.paginas.map((p) => `<h3>Página ${p.n}${p.ativa ? ' (em uso)' : ''}</h3><div class="bloco">${Object.values(p.casas).flat().filter((id) => porId.has(id)).map((id) => foto(porId.get(id).imagem, porId.get(id).nome, 'mini')).join('')}</div>`).join('')
    return menu + paginas + `<h3>Catálogo</h3><div class="grade">${d.v.runas.filter((r) => !r.vazia).map((r) => `<div class="cartao" title="${esc(r.dica)}">${foto(r.imagem, r.nome, 'mini')}<span><span class="nome">${esc(r.nome)}</span><small>${r.tem ? 'Você tem' : ''}</small></span></div>`).join('')}</div>`
  }

  // busca de jogador, sempre no topo
  document.getElementById('procurarJogador').addEventListener('change', (e) => {
    N.marcar()
    P.nome = e.target.value.trim(); P.quantas = 15; P.fila = P.campeao = P.filaCamp = P.filaRota = ''; P.parte = 'geral'; P.detalhe = ''
    e.target.value = ''; e.target.blur(); N.mudarAba('perfil', true)
  })
  // o Voltar também devolve o jogador que estava aberto no Perfil
  TELAS.guardar = () => ({ nome: P.nome, parte: P.parte, detalhe: P.detalhe })
  TELAS.fechar = () => { P.detalhe = '' }
  TELAS.restaurar = (g) => { if (g) Object.assign(P, g) }
  // tela inicial; na seleção e no carregamento o app troca sozinho (e, se já trocou antes de chegar aqui, não desfaz)
  if (!['ChampSelect', 'GameStart', 'InProgress'].includes(E.ctx.fase)) N.mudarAba('perfil', true)

  tela.addEventListener('click', (e) => {
    const b = e.target.closest('[data-x]')
    if (!b) return
    const { x, v } = b.dataset
    if (x === 'modo') T.modo = v
    else if (x === 'denovo') guardado.delete(v)
    else if (x === 'eu') P.nome = P.detalhe = ''
    else if (x === 'detalhe') { N.marcar(); P.detalhe = v; P.filaDet = ''; scrollTo(0, 0) }
    else if (x === 'filaDet') P.filaDet = v
    else if (x === 'parte') P.parte = v
    else if (x === 'mais') P.quantas += 15
    else if (x === 'filaCamp') P.filaCamp = v
    else if (x === 'filaRota') P.filaRota = v
    else if (x === 'periodo') P.periodo = v
    else if (x === 'ordemCamp') P.ordemCamp = v
    else if (x === 'rotaMeta') M.rota = v
    else if (x === 'cartasModo') C.modo = v
    else if (x === 'meuCampeao') C.id = 0
    else if (x === 'noticia') noticia = v
    else if (x === 'classic') classic = v
    else if (x === 'site') return api.post('/api/abrir-site', { url: v }).catch((err) => avisar(err.message, true))
    repintar()
  })
  tela.addEventListener('input', (e) => { if (e.target.dataset.xi === 'busca') { T.busca = e.target.value; repintar() } else if (e.target.dataset.xi === 'carta') { C.busca = e.target.value; repintar() } })
  tela.addEventListener('change', (e) => {
    const { xs, xc } = e.target.dataset
    if (xc === 'campeao') {
      const c = E.campeoes.find((o) => o.nome.toLowerCase() === e.target.value.trim().toLowerCase())
      if (c) { C.id = c.id; e.target.value = ''; e.target.blur(); repintar() }
      return
    }
    if (!xs) return
    if (xs === 'fila' || xs === 'campeao') { P[xs] = e.target.value; P.quantas = 15 } else T[xs] = e.target.value
    e.target.blur(); repintar()
  })
})()
