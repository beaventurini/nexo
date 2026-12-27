// Janela de build (por cima do LoL). Abas: Build, Tier list, ARAM, Partida e Opções.
// Leveza: só a aba na tela fica montada. Pergunta a situação do jogo a cada 2 s (não usa o canal de eventos,
// para não contar como "janela principal aberta").
'use strict'
;(() => {
  const CHAVE = decodeURIComponent(location.hash.slice(1))
  async function pedir(metodo, caminho, corpo) {
    const r = await fetch(caminho, { method: metodo, headers: { 'x-chave': CHAVE, 'Content-Type': 'application/json' }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.erro || (r.status === 401 ? 'A janela perdeu a autorização. Abra de novo pelo Nexo.' : 'O Nexo não respondeu.'))
    return d
  }
  const api = window.ApiBuildMock || {
    get: (c) => pedir('GET', c), post: (c, b) => pedir('POST', c, b),
    img: (p) => (p ? '/api/img?p=' + encodeURIComponent(p) + '&k=' + encodeURIComponent(CHAVE) : ''),
  }

  const $ = (id) => document.getElementById(id)
  const tela = $('tela')
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const ROTAS = [['TOP', 'Topo'], ['JUNGLE', 'Selva'], ['MIDDLE', 'Meio'], ['BOTTOM', 'Atirador'], ['UTILITY', 'Suporte']]
  const MODOS = [['ranked', 'Summoner’s Rift'], ['aram', 'ARAM'], ['arena', 'Arena']]
  const TIERS = ['OP', 'S', 'A', 'B', 'C', 'D']
  const pct = (v) => (v == null ? '—' : String(v).replace('.', ',') + '%')
  const cor = (v) => (v == null ? '' : v >= 51 ? 'boa' : v < 49 ? 'ruim' : '')
  const num = (v) => (v == null ? '' : v.toLocaleString('pt-BR'))
  const nomeRota = (r) => ROTAS.find((x) => x[0] === r)?.[1] || ''

  const E = {
    aba: 'build', campeoes: [], ctx: { fase: 'Fechado', banco: [], meu: [], inimigo: [], banidos: [] }, config: {},
    ver: { id: 0, modo: 'ranked', rota: '' }, seguindo: true, build: null, erroBuild: '',
    tier: null, rotaTier: 'MIDDLE', tabela: false, aramId: 0, buscaCarta: '', paginas: null, jogadores: null,
  }
  const campeao = (id) => E.campeoes.find((c) => c.id === id) || { id, nome: id ? 'Campeão ' + id : '—' }
  const foto = (p, nome, extra = '') => (p ? `<img class="foto ${extra}" src="${esc(api.img(p))}" alt="${esc(nome)}" title="${esc(nome)}">`
    : `<span class="foto vazia ${extra}" title="${esc(nome)}">${esc(String(nome || '?').slice(0, 3))}</span>`)
  const rosto = (id, extra = '') => foto(id ? campeao(id).icone || `/lol-game-data/assets/v1/champion-icons/${id}.png` : '', campeao(id).nome, extra)

  function avisar(texto, erro) {
    const a = $('aviso')
    a.textContent = texto || ''
    a.hidden = !texto
    a.classList.toggle('erro', !!erro)
  }

  // ---------- build ----------
  let pedidoBuild = 0
  async function carregarBuild() {
    const n = ++pedidoBuild
    const { id, modo, rota } = E.ver
    E.build = null; E.erroBuild = ''
    if (!id) return pintar()
    pintar()
    try {
      const b = await api.post('/api/build/campeao', { id, modo, rota })
      if (n !== pedidoBuild) return
      E.build = b
    } catch (e) { if (n !== pedidoBuild) return; E.erroBuild = e.message }
    pintar()
  }
  function ver(id, mais = {}) {
    E.ver = { ...E.ver, rota: '', ...mais, id }
    E.paginas = null
    carregarBuild()
  }
  // telas por onde passou, para o botão Voltar
  const passos = []
  function marcar() {
    passos.push({ aba: E.aba, extra: TELAS.guardar?.() })
    if (passos.length > 30) passos.shift()
    $('voltar').disabled = false
  }
  function voltar() {
    const p = passos.pop()
    if (!p) return
    TELAS.restaurar?.(p.extra)
    mudarAba(p.aba, true)
    $('voltar').disabled = !passos.length
  }
  function mudarAba(aba, semMarcar) {
    if (!semMarcar && aba !== E.aba) marcar()
    E.aba = aba
    avisar('')
    if (aba === 'tier' && !E.tier) carregarTier()
    if (aba === 'partida' && !E.tier) carregarTier()
    if (aba === 'aram') carregarAram()
    if (aba === 'arena') carregarArena()
    pintar()
    scrollTo(0, 0)
  }

  const linhaItens = (titulo, grupo) => (grupo?.itens?.length ? `<div class="bloco"><span class="rotulo">${titulo}</span>${grupo.itens.map((i) => foto(i.icone, i.nome)).join('')}
    <span class="cresce"></span><small><span class="${cor(grupo.vitoria)}">${pct(grupo.vitoria)}</span><br>${num(grupo.jogos)} jogos</small></div>` : '')
  const linhaOpcoes = (titulo, l) => (l?.length ? `<div class="bloco"><span class="rotulo">${titulo}</span>${l.map((o) => `<span class="opcao">${foto(o.item.icone, o.item.nome)}${o.letra ? `<span class="tier t${'SABCDE'.indexOf(o.letra) + 1}">${o.letra}</span>` : ''}<small class="${cor(o.vitoria)}">${pct(o.vitoria)}</small></span>`).join('')}</div>` : '')
  const contraLista = (titulo, l) => (l?.length ? `<h3>${titulo}</h3><div class="grade">${l.map((x) => `<button class="cartao" data-ver="${x.id}">${rosto(x.id, 'redonda')}<span><span class="nome">${esc(campeao(x.id).nome)}</span><small class="${cor(x.vitoria)}">${pct(x.vitoria)} · ${num(x.jogos)} jogos</small></span></button>`).join('')}</div>` : '')

  function telaBuild() {
    const b = E.build, id = E.ver.id
    const busca = `<div class="linha"><input id="busca" class="cresce" list="listaCampeoes" placeholder="Procurar campeão…" autocomplete="off">
      ${E.ctx.campeaoId && E.ctx.campeaoId !== id ? '<button data-seguir>Voltar ao meu campeão</button>' : ''}</div>`
    if (!id) return busca + '<p>Escolha um campeão no LoL ou procure um acima.</p>'
    const modos = `<div class="linha">${MODOS.map(([v, t]) => `<button class="${v === E.ver.modo ? 'ativo' : ''}" data-modo="${v}">${t}</button>`).join('')}</div>`
    const rotas = E.ver.modo === 'ranked' ? `<div class="linha">${ROTAS.map(([v, t]) => `<button class="${v === (b?.rota || E.ver.rota) ? 'ativo' : ''}" data-rota="${v}">${t}</button>`).join('')}</div>` : ''
    const m = b?.media
    const cabeca = `<div class="linha">${rosto(id, 'grande')}<div class="cresce"><h2>${esc(campeao(id).nome)}</h2>
      ${m ? `<small>Vitória <span class="${cor(m.vitoria)}">${pct(m.vitoria)}</span> · Escolha ${pct(m.escolha)}${m.ban != null ? ' · Ban ' + pct(m.ban) : ''}${m.jogos ? ' · ' + num(m.jogos) + ' jogos' : ''}</small>` : ''}</div>
      ${m?.tier != null ? `<span class="tier t${m.tier}">${TIERS[m.tier] || m.tier}</span>` : ''}</div>`
    const topo = busca + cabeca + modos + rotas
    if (E.erroBuild) return topo + `<p>${esc(E.erroBuild)}</p><button data-tentar>Tentar de novo</button>`
    if (!b) return topo + '<p>Procurando a build…</p>'
    const pode = E.ctx.fase === 'ChampSelect' && E.ctx.campeaoId === id
    const comRunas = pode && b.runas && !E.ctx.desordem // ARAM: Desordem não usa runas
    const importar = `<div class="linha"><button class="ativo" data-importar="tudo" ${pode ? '' : 'disabled'}>Importar tudo</button>
      <button data-importar="runas" ${comRunas ? '' : 'disabled'}>Runas</button><button data-importar="itens" ${pode ? '' : 'disabled'}>Itens</button>
      <button data-importar="feiticos" ${pode && b.feiticos.length ? '' : 'disabled'}>Feitiços</button></div>
      ${pode ? '' : '<small>Para importar, esteja na seleção de campeões com este campeão.</small>'}
      ${E.paginas ? `<div class="linha"><small>Sem página de runas livre. Trocar qual?</small><select id="pagina">${E.paginas.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select><button data-trocar>Trocar</button></div>` : ''}`
    const r = b.runas
    const runas = r ? `<h3>Runas</h3><div class="bloco">${r.runas.slice(0, 4).map((x) => foto(x.icone, x.nome, 'redonda')).join('')}<span class="separa"></span>
      ${r.runas.slice(4, 6).map((x) => foto(x.icone, x.nome, 'redonda')).join('')}<span class="separa"></span>${r.runas.slice(6).map((x) => foto(x.icone, x.nome, 'redonda')).join('')}
      <span class="cresce"></span><small><span class="${cor(r.vitoria)}">${pct(r.vitoria)}</span><br>${num(r.jogos)} jogos</small></div>` : ''
    const feiticos = b.feiticos.length ? `<h3>Feitiços</h3><div class="bloco">${b.feiticos.map((f) => foto(f.icone, f.nome)).join('')}</div>` : ''
    const habilidades = b.prioridade.length ? `<h3>Habilidades</h3><div class="linha">${b.prioridade.map((h) => `<kbd>${h}</kbd>`).join(' → ')}</div>
      ${b.ordem.length ? `<div class="ordem">${['Q', 'W', 'E', 'R'].map((h) => `<span>${h}</span>` + Array.from({ length: 18 }, (_, i) => `<span class="${b.ordem[i] === h ? 'on' : ''}">${b.ordem[i] === h ? i + 1 : ''}</span>`).join('')).join('')}</div>` : ''}` : ''
    return topo + '<h3>Importar para o LoL</h3>' + importar + runas + feiticos + '<h3>Itens</h3>' + linhaItens('Início', b.inicio) + linhaItens('Botas', b.botas)
      + linhaItens('Principais', b.principais) + linhaOpcoes('Prismáticos', b.prismaticos) + linhaOpcoes('4º item', b.quarto) + linhaOpcoes('5º item', b.quinto) + linhaOpcoes('Outros', b.finais) + habilidades
      + contraLista('Difícil contra', b.ruimContra) + contraLista('Vai bem contra', b.bomContra) + '<p><small>Dados: OP.GG, partidas recentes.</small></p>'
  }

  async function importar(oque, extra = {}) {
    const b = E.build
    if (!b) return
    const base = { campeaoId: b.id, ...(b.modo === 'ranked' && E.ctx.modo === 'ranked' ? { rota: b.rota } : {}) }
    const passos = oque === 'tudo' ? ['itens', ...(b.feiticos.length ? ['feiticos'] : []), ...(b.runas && !E.ctx.desordem ? ['runas'] : [])] : [oque]
    const feitos = [], erros = []
    E.paginas = null
    for (const p of passos) {
      try {
        if (p === 'feiticos') await api.post('/api/selecao/build/feiticos', { campeaoId: b.id })
        else await api.post('/api/selecao/build/' + p, p === 'runas' ? { ...base, origem: 'opgg', indice: 0, ...extra } : base)
        feitos.push({ itens: 'itens', feiticos: 'feitiços', runas: 'runas' }[p])
      } catch (e) {
        if (p === 'runas' && /^Sem página livre/.test(e.message)) {
          E.paginas = (await api.get('/api/runas').catch(() => [])).filter((x) => x.editavel !== false)
        }
        erros.push(e.message)
      }
    }
    pintar()
    if (erros.length) avisar((feitos.length ? 'Importei ' + feitos.join(', ') + '. ' : '') + erros[0], true)
    else avisar(feitos.join(', ') + ' no LoL!')
  }

  // ---------- tier list ----------
  async function carregarTier() {
    try { E.tier = await api.get('/api/build/tier') } catch (e) { E.tier = { erro: e.message, rotas: {} } }
    pintar()
  }
  const cartaoTier = (x) => `<button class="cartao ${E.ctx.banidos.includes(x.id) ? 'fora' : ''} ${x.id === E.ctx.campeaoId ? 'meu' : ''}" data-ver="${x.id}" data-ver-rota="${E.rotaTier}">
    ${rosto(x.id)}<span><span class="nome">${esc(campeao(x.id).nome)}</span><small class="${cor(x.vitoria)}">${pct(x.vitoria)}</small></span></button>`
  function telaTier() {
    const filtros = `<div class="linha">${ROTAS.map(([v, t]) => `<button class="${v === E.rotaTier ? 'ativo' : ''}" data-rota-tier="${v}">${t}</button>`).join('')}
      <span class="cresce"></span><button data-tabela>${E.tabela ? 'Ver em cartões' : 'Ver em tabela'}</button></div>`
    if (!E.tier) return filtros + '<p>Carregando…</p>'
    if (E.tier.erro) return filtros + `<p>${esc(E.tier.erro)}</p><button data-tentar-tier>Tentar de novo</button>`
    const l = E.tier.rotas[E.rotaTier] || []
    if (E.tabela) {
      return filtros + `<table><thead><tr><th>#</th><th>Campeão</th><th>Tier</th><th>Vitória</th><th>Ban</th><th>Escolha</th><th>Jogos</th></tr></thead><tbody>${l.map((x) => `<tr><td>${x.posicao ?? ''}</td>
        <td><button data-ver="${x.id}" data-ver-rota="${E.rotaTier}">${rosto(x.id, 'redonda')}<span class="nome">${esc(campeao(x.id).nome)}</span></button></td>
        <td><span class="tier t${x.tier}">${TIERS[x.tier] || x.tier}</span></td><td class="${cor(x.vitoria)}">${pct(x.vitoria)}</td><td>${pct(x.ban)}</td><td>${pct(x.escolha)}</td><td>${num(x.jogos)}</td></tr>`).join('')}</tbody></table>`
    }
    return filtros + '<h3>Melhores campeões</h3>' + [...new Set(l.map((x) => x.tier))].sort().map((t) =>
      `<div class="faixa"><span class="tier t${t}">${TIERS[t] || t}</span><div class="grade">${l.filter((x) => x.tier === t).map(cartaoTier).join('')}</div></div>`).join('')
  }

  // ---------- ARAM: melhores escolhas e aprimoramentos ----------
  const aram = new Map() // id -> build ARAM (ou {erro})
  const augments = new Map()
  let aramManual = 0
  function opcoesAram() {
    const meus = E.ctx.modo === 'aram' ? [E.ctx.campeaoId, ...(E.ctx.cartas || []), ...E.ctx.banco] : []
    return [...new Set([...meus, aramManual].filter(Boolean))]
  }
  const alvoAram = () => E.aramId || E.ctx.campeaoId || aramManual || opcoesAram()[0] || 0
  async function carregarAram() {
    for (const id of opcoesAram()) {
      if (aram.has(id)) continue
      aram.set(id, null)
      api.post('/api/build/campeao', { id, modo: 'aram' }).then((b) => aram.set(id, b), (e) => aram.set(id, { erro: e.message })).then(pintar)
    }
    const alvo = alvoAram()
    if (alvo && !augments.has(alvo)) {
      augments.set(alvo, null)
      api.post('/api/build/aprimoramentos', { id: alvo }).then((l) => augments.set(alvo, l), (e) => augments.set(alvo, { erro: e.message })).then(pintar)
    }
  }
  // Todas as cartas, da melhor faixa para a pior. Achou poucas pela busca: mostra também o que cada uma faz.
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  function cartasPorTier(todas) {
    const q = semAcento(E.buscaCarta).trim()
    const l = q ? todas.filter((x) => semAcento(x.nome).includes(q)) : todas
    const campoBusca = `<div class="linha"><input id="buscaCarta" class="cresce" placeholder="Procurar carta…" autocomplete="off" value="${esc(E.buscaCarta)}"></div>`
    if (!l.length) return campoBusca + '<p>Nenhuma carta com esse nome.</p>'
    const detalhe = l.length <= 6
    return campoBusca + [...'SABCDE'].map((f) => [f, l.filter((x) => x.letra === f)]).filter(([, g]) => g.length).map(([f, g]) =>
      `<div class="faixa"><span class="tier t${'SABCDE'.indexOf(f) + 1}">${f}</span><div class="grade ${detalhe ? 'larga' : ''}">${g.map((x) => `<div class="cartao carta" title="${esc(x.descricao)}">${foto(x.icone, x.nome, 'mini')}<span><span class="nome">${esc(x.nome)}</span>
        <small>${[x.nota != null && 'nota ' + String(x.nota).replace('.', ','), x.uso != null && pct(x.uso) + ' usam'].filter(Boolean).join(' · ')}</small>${detalhe && x.descricao ? `<small>${esc(x.descricao)}</small>` : ''}</span></div>`).join('')}</div></div>`).join('')
  }
  function telaAram() {
    const busca = '<div class="linha"><input id="buscaAram" class="cresce" list="listaCampeoes" placeholder="Procurar campeão…" autocomplete="off"></div>'
    const ids = opcoesAram()
    if (!ids.length) return busca + '<p>Na seleção do ARAM aparecem aqui o seu campeão e os do banco, do melhor para o pior. Fora dela, procure um campeão.</p>'
    const l = ids.map((id) => ({ id, b: aram.get(id) })).sort((a, b) => (b.b?.media?.vitoria || 0) - (a.b?.media?.vitoria || 0))
    const alvo = alvoAram()
    const lista = `<h3>Melhores escolhas</h3><div class="grade">${l.map(({ id, b }) => `<button class="cartao ${id === alvo ? 'meu' : ''}" data-aram="${id}">${rosto(id)}<span><span class="nome">${esc(campeao(id).nome)}</span>
      <small class="${cor(b?.media?.vitoria)}">${b === undefined || b === null ? '…' : b.erro ? 'sem dados' : pct(b.media.vitoria)}${id === E.ctx.campeaoId ? ' · seu' : (E.ctx.cartas || []).includes(id) ? ' · carta' : ''}</small></span></button>`).join('')}</div>`
    const a = augments.get(alvo)
    const corpo = !a ? '<p>Carregando…</p>' : a.erro ? `<p>${esc(a.erro)}</p>` : !a.cartas.length ? '<p>Sem aprimoramentos para este campeão.</p>'
      : (a.parcial ? '<p>O OP.GG não mandou as melhores cartas agora (S, A e B). Aqui estão só as outras.</p>' : '') + cartasPorTier(a.cartas.filter((c) => c.nome))
    return busca + lista + `<div class="linha"><button data-build-aram="${alvo}">Ver build de ${esc(campeao(alvo).nome)} no ARAM</button></div><h3>Aprimoramentos (ARAM: Desordem)</h3>` + corpo
  }

  // ---------- Arena: itens prismáticos, itens e cartas do campeão ----------
  const arena = new Map(), cartasDaArena = new Map() // id -> resposta (ou {erro})
  let arenaManual = 0
  const alvoArena = () => arenaManual || (E.ctx.modo === 'arena' ? E.ctx.campeaoId : 0)
  function carregarArena() {
    const id = alvoArena()
    if (!id) return
    const pedir = (mapa, caminho, corpo) => {
      if (mapa.has(id)) return
      mapa.set(id, null)
      api.post(caminho, corpo).then((r) => mapa.set(id, r), (e) => mapa.set(id, { erro: e.message })).then(pintar)
    }
    pedir(arena, '/api/build/campeao', { id, modo: 'arena' })
    pedir(cartasDaArena, '/api/build/cartas-arena', { id })
  }
  function telaArena() {
    const busca = `<div class="linha"><input id="buscaArena" class="cresce" list="listaCampeoes" placeholder="Procurar campeão…" autocomplete="off">
      ${arenaManual && E.ctx.modo === 'arena' && E.ctx.campeaoId && E.ctx.campeaoId !== arenaManual ? '<button data-meu-arena>Voltar ao meu campeão</button>' : ''}</div>`
    const id = alvoArena()
    if (!id) return busca + '<p>Numa partida de Arena aparece aqui o seu campeão (na Bravura, quando o jogo carrega). Fora dela, procure um campeão.</p>'
    const b = arena.get(id), c = cartasDaArena.get(id), m = b?.media
    const cabeca = `<div class="linha">${rosto(id, 'grande')}<div class="cresce"><h2>${esc(campeao(id).nome)}</h2>
      ${m ? `<small>Vitória <span class="${cor(m.vitoria)}">${pct(m.vitoria)}</span> · Escolha ${pct(m.escolha)}${m.jogos ? ' · ' + num(m.jogos) + ' jogos' : ''}</small>` : ''}</div></div>`
    // prismáticos da melhor letra para a pior; sem letra fica no fim
    const nota = (o) => (o.letra ? 'SABCDE'.indexOf(o.letra) : 9)
    const itens = !b ? '<p>Procurando os itens…</p>' : b.erro ? `<p>${esc(b.erro)}</p>`
      : linhaOpcoes('Prismáticos', [...(b.prismaticos || [])].sort((x, y) => nota(x) - nota(y))) + linhaItens('Botas', b.botas) + linhaItens('Principais', b.principais) + linhaOpcoes('Outros', b.finais)
        + `<div class="linha"><button data-build-arena="${id}">Ver build completa</button></div>`
    const cartas = !c ? '<p>Carregando…</p>' : c.erro ? `<p>${esc(c.erro)}</p>` : !c.cartas.length ? '<p>Sem cartas para este campeão.</p>' : cartasPorTier(c.cartas)
    return busca + cabeca + '<h3>Itens</h3>' + itens + '<h3>Cartas</h3>' + cartas + '<p><small>Dados: OP.GG. As letras são calculadas pela Nexora pela colocação média.</small></p>'
  }

  // ---------- partida ----------
  function doTier(id, rota) {
    const l = E.tier?.rotas?.[rota]
    if (l) return l.find((x) => x.id === id)
    return Object.values(E.tier?.rotas || {}).flat().filter((x) => x.id === id).sort((a, b) => b.jogos - a.jogos)[0]
  }
  function telaPartida() {
    const c = E.ctx
    if (!c.meu.length) return '<p>Aqui aparecem os dois times na seleção de campeões e no carregamento do jogo.</p>'
    const linha = (m, inimigo) => {
      if (!m.id) return `<div class="cartao bloco">${rosto(0)}<span><span class="nome">Escolhendo…</span><small>${nomeRota(m.rota)}</small></span></div>`
      const t = c.modo === 'ranked' ? doTier(m.id, m.rota) : null
      const meu = E.build && E.build.id === c.campeaoId ? [...E.build.ruimContra, ...E.build.bomContra].find((x) => x.id === m.id) : null
      return `<button class="cartao ${m.id === c.campeaoId && !inimigo ? 'meu' : ''}" data-ver="${m.id}" data-ver-rota="${m.rota}">${rosto(m.id)}<span><span class="nome">${esc(campeao(m.id).nome)}</span>
        <small>${[nomeRota(m.rota), t && `<span class="${cor(t.vitoria)}">${pct(t.vitoria)}</span>`, inimigo && meu && `você: <span class="${cor(meu.vitoria)}">${pct(meu.vitoria)}</span>`].filter(Boolean).join(' · ')}</small></span></button>`
    }
    if (E.jogadores?.meu.length) return telaJogadores(E.jogadores)
    return `<div class="times"><div><h3>Seu time</h3>${c.meu.map((m) => linha(m)).join('')}</div><div><h3>Inimigos</h3>${c.inimigo.length ? c.inimigo.map((m) => linha(m, true)).join('') : '<p>O LoL ainda não mostrou.</p>'}</div></div>
      <p><small>A análise dos jogadores aparece no carregamento do jogo. Na seleção a Riot não permite.</small></p>`
  }
  const ELOS = { IRON: 'Ferro', BRONZE: 'Bronze', SILVER: 'Prata', GOLD: 'Ouro', PLATINUM: 'Platina', EMERALD: 'Esmeralda', DIAMOND: 'Diamante', MASTER: 'Mestre', GRANDMASTER: 'Grão-Mestre', CHALLENGER: 'Desafiante' }
  const taxa = (v, n) => (n ? Math.round((v / n) * 100) : null)
  const pontos = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' mi' : n >= 1000 ? Math.round(n / 1000) + ' mil' : String(n))
  function telaJogadores(j) {
    const ficha = (f) => {
      const cab = `${rosto(f.id)}<span class="quem"><span class="nome">${esc(f.nome || campeao(f.id).nome)}</span><small>${esc(campeao(f.id).nome)}${f.nivel ? ' · nível ' + num(f.nivel) : ''}</small></span>`
      const caixa = (corpo) => `<div class="jogador ${f.eu ? 'meu' : ''}"><div class="topo">${cab}</div>${corpo}</div>`
      if (f.oculto || f.privado) return caixa(`<small>${f.oculto ? 'Nome oculto' : 'Perfil privado'}</small>`)
      const e = f.elo, r = f.recentes, m = f.maestria, total = e && e.derrotas != null ? e.vitorias + e.derrotas : 0, v = r?.jogos ? taxa(r.vitorias, r.jogos) : null
      const dado = (titulo, valor, ...sub) => `<div><small>${titulo}</small><b>${valor}</b>${sub.filter(Boolean).map((x) => `<small>${x}</small>`).join('')}</div>`
      const marcas = [r && Math.abs(r.sequencia) >= 3 && [r.sequencia > 0 ? 'boa' : 'ruim', `${Math.abs(r.sequencia)} ${r.sequencia > 0 ? 'vitórias' : 'derrotas'} seguidas`],
        m && !m.pontos && ['ruim', 'Primeira vez de ' + campeao(f.id).nome], m && m.pontos >= 100000 && ['boa', 'Joga muito de ' + campeao(f.id).nome]].filter(Boolean)
      return caixa(`<div class="dados">
        ${dado(e?.nome || 'Ranqueada', e === undefined ? (f.carregando ? '…' : '—') : e ? `${ELOS[e.tier] || esc(e.tier)} ${e.divisao}` : 'Sem elo', e && `${e.pdl} PDL`, e && (total ? `${taxa(e.vitorias, total)}% em ${num(total)}` : e.vitorias ? `${num(e.vitorias)} vitória${e.vitorias === 1 ? '' : 's'}` : ''))}
        ${dado('Recentes', v == null ? (f.carregando ? '…' : '—') : `<span class="${cor(v)}">${v}%</span>`, r?.jogos && `${r.vitorias}V ${r.jogos - r.vitorias}D`, r?.jogos && `KDA ${String(r.kda).replace('.', ',')}`)}
        ${dado('Com ' + esc(campeao(f.id).nome), m ? `Maestria ${m.nivel}` : f.carregando ? '…' : '—', m && pontos(m.pontos) + ' pts', r?.campeao.jogos && `${r.campeao.vitorias}V ${r.campeao.jogos - r.campeao.vitorias}D`)}
      </div>${marcas.length ? `<div class="marcas">${marcas.map(([k, x]) => `<span class="${k}">${esc(x)}</span>`).join('')}</div>` : ''}`)
    }
    return `<div class="times jogadores"><div><h3>Seu time</h3>${j.meu.map(ficha).join('')}</div><div><h3>Inimigos</h3>${j.inimigo.map(ficha).join('')}</div></div>
      <p><small>${j.pronto ? 'Recentes = até 20 partidas, sem contar as refeitas. Tudo vem do próprio LoL e some no fim da partida.' : 'Buscando os jogadores no LoL…'}</small></p>`
  }

  // ---------- opções ----------
  function telaOpcoes() {
    const c = E.config
    const caixa = (k, titulo, texto) => `<label><span><b>${titulo}</b><small>${texto}</small></span><input type="checkbox" data-cfg="${k}" ${c[k] ? 'checked' : ''}></label>`
    const TUDO = ['aceiteAutomatico', 'melhorPickAuto', 'melhorBanAuto', 'buildAutomatica', 'buildRunas', 'buildItens', 'buildFeiticos', 'buildAbrirSelecao', 'buildAbrirCarregamento']
    const tudo = TUDO.every((k) => c[k]) && !!c.prioridade?.ativo
    return `<div class="opcoes"><label><span><b>Fazer tudo sozinho</b><small>Liga ou desliga todas as opções de uma vez.</small></span><input type="checkbox" data-cfg="tudo" ${tudo ? 'checked' : ''}></label>
      <h3>Seleção de campeões</h3>
      ${caixa('aceiteAutomatico', 'Aceitar a partida', 'Aceita assim que a partida é encontrada.')}
      ${caixa('melhorPickAuto', 'Escolher pelos melhores', 'O melhor da tier list na sua rota que você tenha. Dá para cancelar na contagem.')}
      ${caixa('melhorBanAuto', 'Banir pelos mais banidos', 'Os mais banidos da sua rota, sem tirar o que um aliado quer.')}
      <h3>Importar sozinho</h3>
      ${caixa('buildAutomatica', 'Importar ao confirmar o campeão', 'Desligado, nada é importado sem você clicar.')}
      ${caixa('buildRunas', 'Runas', 'Grava numa página livre; nunca apaga as suas.')}
      ${caixa('buildItens', 'Itens', 'Cria o arsenal “Nexora: campeão” na loja, com início, ordem de compra, build final e situacionais.')}
      ${caixa('buildFeiticos', 'Feitiços de invocador', 'Os mais usados com o campeão.')}
      <label><span><b>Tecla do Flash</b><small>Onde o Flash fica quando os feitiços são importados.</small></span><select data-cfg="flashTecla">
        ${[['manter', 'Onde já uso'], ['d', 'No D'], ['f', 'No F']].map(([v, t]) => `<option value="${v}" ${c.flashTecla === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <h3>Abrir esta janela sozinha</h3>
      ${caixa('buildAbrirSelecao', 'Na seleção de campeões', 'Quando começam os picks e bans.')}
      ${caixa('buildAbrirCarregamento', 'No carregamento do jogo', 'Mostra a análise dos 10 jogadores enquanto o jogo carrega. Com o jogo em “tela cheia”, dê alt+tab para ver.')}
      ${caixa('buildFecharNaPartida', 'Fechar quando a partida começar', 'Fecha sozinha depois do carregamento. Se você abrir de novo no meio do jogo, ela fica.')}
      <h3>Durante o jogo</h3>
      ${caixa('tierNasCartas', 'Tier embaixo das cartas', 'No ARAM: Desordem e na Arena, mostra a letra (S a E) de cada carta para o seu campeão. Na Arena a letra é calculada pela Nexora com os números do OP.GG, e "-" é carta sem dado. Para isso o app lê o nome das cartas na tela, só nessa partida. A imagem não é salva nem enviada.')}
      ${caixa('cartasTelaCheia', 'Funcionar com o jogo em tela cheia', 'Em “tela cheia” o Windows não deixa nada aparecer por cima do jogo. Então, só no ARAM: Desordem, o jogo passa para “sem bordas” (ocupa a mesma tela) e volta para “tela cheia” no fim.')}
      <h3>Placar por cima do jogo</h3>
      <p><small>No jogo, o placar tem um cadeado para travar no lugar (destravado, arraste pela barra) e um X para fechar. Alt+Shift+N esconde e mostra.</small></p>
      ${caixa('hudObjetivos', 'Objetivos', 'Dragão, Arauto, Barão, inibidores e torres. Só em Summoner’s Rift.')}
      ${caixa('hudFarm', 'Seus números', 'Farm, ouro e visão por minuto contra a sua média, participação em abates e nível.')}
      ${caixa('hudOuro', 'Ouro dos times', 'Soma do valor dos itens de cada time. O jogo não informa o ouro guardado dos outros.')}
      ${caixa('hudItem', 'Próximo item', 'O próximo item da build mais usada e quanto ouro falta.')}
      ${caixa('hudHabilidade', 'Ordem das habilidades', 'Avisa qual subir, pela build mais usada.')}
      ${caixa('hudVisao', 'Lembrete de visão', 'Avisa se você estiver sem o item de visão.')}
      <p><small>O placar aparece com o jogo em janela ou “sem bordas”.</small></p>
      <h3>Itens salvos</h3><button data-apagar-itens>Apagar os conjuntos criados pelo Nexo</button></div>`
  }

  // ---------- desenho ----------
  const TELAS = { build: telaBuild, tier: telaTier, aram: telaAram, arena: telaArena, partida: telaPartida, opcoes: telaOpcoes }
  let ultimo = ''
  function pintar() {
    for (const b of $('abas').children) b.classList.toggle('ativo', b.dataset.aba === E.aba)
    const html = TELAS[E.aba]()
    if (html === ultimo) return
    const focado = document.activeElement?.id, texto = document.activeElement?.value
    ultimo = html
    tela.innerHTML = html
    if (focado === 'busca' || focado === 'buscaAram' || focado === 'buscaArena' ||focado === 'buscaCarta' || focado === 'buscaTabela' || focado === 'buscaRanking' || focado === 'campeaoCartas' || focado === 'buscaJogador') { const c = $(focado); if (c) { c.value = texto; c.focus() } }
  }

  $('voltar').addEventListener('click', voltar)
  $('abas').addEventListener('click', (e) => { const a = e.target.closest('[data-aba]')?.dataset.aba; if (a) { if (TELAS.fechar) { if (a === E.aba) marcar(); TELAS.fechar() } mudarAba(a) } })
  tela.addEventListener('click', async (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const d = b.dataset
    if (d.ver) { E.seguindo = +d.ver === E.ctx.campeaoId; mudarAba('build'); ver(+d.ver, { modo: E.ctx.modo, rota: d.verRota || '' }) }
    else if (d.modo) ver(E.ver.id, { modo: d.modo })
    else if (d.rota) ver(E.ver.id, { rota: d.rota })
    else if ('seguir' in d) { E.seguindo = true; ver(E.ctx.campeaoId, { modo: E.ctx.modo, rota: E.ctx.rota }) }
    else if ('tentar' in d) carregarBuild()
    else if (d.importar) { b.disabled = true; await importar(d.importar); b.disabled = false }
    else if ('trocar' in d) await importar('runas', { substituirPaginaId: +$('pagina').value, confirmar: true })
    else if (d.rotaTier) { E.rotaTier = d.rotaTier; pintar() }
    else if ('tabela' in d) { E.tabela = !E.tabela; pintar() }
    else if ('tentarTier' in d) { E.tier = null; pintar(); carregarTier() }
    else if (d.aram) { E.aramId = +d.aram; carregarAram(); pintar() }
    else if (d.buildAram) { E.seguindo = +d.buildAram === E.ctx.campeaoId; mudarAba('build'); ver(+d.buildAram, { modo: 'aram' }) }
    else if ('meuArena' in d) { arenaManual = 0; carregarArena(); pintar() }
    else if (d.buildArena) { E.seguindo = +d.buildArena === E.ctx.campeaoId; mudarAba('build'); ver(+d.buildArena, { modo: 'arena' }) }
    else if ('apagarItens' in d) {
      try { const r = await api.post('/api/build/apagar-itens'); avisar(r.apagados ? 'Apaguei os conjuntos do Nexo.' : 'Não havia conjunto do Nexo para apagar.') } catch (x) { avisar(x.message, true) }
    }
  })
  tela.addEventListener('input', (e) => { if (e.target.id === 'buscaCarta') { E.buscaCarta = e.target.value; pintar() } })
  tela.addEventListener('change', async (e) => {
    const alvo = e.target
    if (alvo.id === 'buscaArena') {
      const c = E.campeoes.find((x) => x.nome.toLowerCase() === alvo.value.trim().toLowerCase())
      if (!c) return
      alvo.value = ''; alvo.blur(); arenaManual = c.id; carregarArena(); pintar()
    } else if (alvo.id === 'busca' || alvo.id === 'buscaAram') {
      const c = E.campeoes.find((x) => x.nome.toLowerCase() === alvo.value.trim().toLowerCase())
      if (!c) return
      alvo.value = ''; alvo.blur()
      if (alvo.id === 'busca') { E.seguindo = c.id === E.ctx.campeaoId; ver(c.id) }
      else { aramManual = E.aramId = c.id; carregarAram(); pintar() }
    } else if (alvo.dataset.cfg) {
      const valor = alvo.type === 'checkbox' ? alvo.checked : alvo.value
      const tudo = ['aceiteAutomatico', 'melhorPickAuto', 'melhorBanAuto', 'buildAutomatica', 'buildRunas', 'buildItens', 'buildFeiticos', 'buildAbrirSelecao', 'buildAbrirCarregamento']
      const mudanca = alvo.dataset.cfg === 'tudo' ? { ...Object.fromEntries(tudo.map((k) => [k, valor])), prioridade: { ativo: valor } } : { [alvo.dataset.cfg]: valor }
      try { E.config = await api.post('/api/config', mudanca) } catch (x) { avisar(x.message, true) }
      ultimo = ''; pintar()
    }
  })

  // ---------- acompanhar o jogo ----------
  let faseAntes = '', campeaoAntes = 0, pedidosAntes = null
  async function acompanhar() {
    let c
    try { c = await api.get('/api/build/contexto') } catch { return }
    E.ctx = c
    if (!E.campeoes.length && c.fase !== 'Fechado') await carregarCampeoes()
    if (c.fase !== faseAntes) {
      const antes = faseAntes
      faseAntes = c.fase
      if (c.fase === 'ChampSelect') { E.seguindo = true; campeaoAntes = 0; E.aramId = 0; aramManual = 0; if (c.modo === 'aram') mudarAba('aram'); else mudarAba('build') }
      // é a hora de ver os jogadores; as cartas aparecem dentro do jogo. O LoL fica só 0,2 s em GameStart: quase
      // sempre a janela já vê direto InProgress (só não muda numa reconexão)
      else if (c.fase === 'GameStart' || (c.fase === 'InProgress' && antes !== 'GameStart' && antes !== 'Reconnect')) mudarAba('partida')
    }
    // Ctrl+Z ou Ctrl+X no carregamento (ou janela recém-aberta por ele)
    const pedidos = c.verJogadores || 0
    if (pedidos !== pedidosAntes) { if (pedidos && (pedidosAntes !== null || c.fase === 'InProgress' || c.fase === 'GameStart')) mudarAba('partida'); pedidosAntes = pedidos }
    if (c.campeaoId && c.campeaoId !== campeaoAntes) {
      campeaoAntes = c.campeaoId
      E.aramId = 0
      if (c.meu.length && c.modo === 'ranked' && c.rota) E.rotaTier = c.rota
      if (E.seguindo) ver(c.campeaoId, { modo: c.modo, rota: c.rota })
    }
    if (!['GameStart', 'InProgress', 'Reconnect'].includes(c.fase)) E.jogadores = null
    else if (E.aba === 'partida' && !E.jogadores?.pronto) { try { E.jogadores = await api.get('/api/build/jogadores') } catch {} }
    if (E.aba === 'aram') carregarAram()
    if (E.aba === 'arena') carregarArena()
    if (E.aba !== 'opcoes') pintar()
  }
  async function carregarCampeoes() {
    try {
      E.campeoes = await api.get('/api/campeoes')
      $('listaCampeoes').innerHTML = E.campeoes.map((c) => `<option value="${esc(c.nome)}">`).join('')
    } catch { E.campeoes = [] }
  }
  // as telas novas (extras.js) usam o que já existe aqui
  window.Nexora = { TELAS, E, api, esc, rosto, foto, campeao, pct, cor, num, avisar, pintar, mudarAba, marcar, ver, repintar: () => { ultimo = ''; pintar() } }

  document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('vazia') }, true)

  
  pintar()
  api.get('/api/config').then((c) => { E.config = c; if (E.aba === 'opcoes') pintar() }, (e) => avisar(e.message, true))
  async function volta() { await acompanhar(); setTimeout(volta, 2000) }
  volta()
})()

// Cores da identidade.
function pintarPaleta() {
  // sem nada guardado ainda (ex.: primeira vez), vale a identidade do Nexo
  let p = { '--cl-ciano': '#b5ed42', '--cl-fundo': '#000000', '--cl-claro': '#ffffff', '--cl-ouro': '#b100ed', '--cl-ouro-escuro': '#6a008e' }
  try { p = JSON.parse(localStorage.getItem('nexo.paleta')) || p } catch {}
  const st = document.body.style
  let ligado = false
  for (const v of ['--cl-ouro', '--cl-ouro-escuro', '--cl-ciano', '--cl-fundo', '--cl-claro']) {
    if (/^#[0-9a-f]{6}$/i.test(p[v] || '')) { st.setProperty(v, p[v]); ligado = true } else st.removeProperty(v)
  }
  document.body.classList.toggle('coresMinhas', ligado)
  document.body.classList.toggle('marcaNexo', ligado && p['--cl-ouro'] === '#b100ed') // paleta da identidade
}
pintarPaleta()
window.addEventListener('storage', pintarPaleta)
