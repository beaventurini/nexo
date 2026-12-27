// Nexo — Clash como no client: Hub (agenda e histórico), Vencedores, Recompensas e Como funciona.
// Só leitura: montar o time e jogar a chave é na janela do LoL. Só carrega com a aba Clash aberta; uma parte por vez.
'use strict'
;(() => {
  const ABAS = [['hub', 'Hub'], ['vencedores', 'Vencedores'], ['recompensas', 'Recompensas'], ['ajuda', 'Como funciona']]
  const TIERS = ['', 'I', 'II', 'III', 'IV']
  const TIPOS = [['', 'Tudo'], ['trofeu', 'Troféus'], ['bandeira', 'Bandeiras'], ['logo', 'Logos']]
  const AJUDA = 'https://support.riotgames.com/pt-br/league-of-legends/events/clash-faq'
  const numero = n => Number(n || 0).toLocaleString('pt-BR')
  const data = ms => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
  const dia = ms => new Date(ms).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const compacta = d => (/^\d{8}/.test(d) ? `${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}` : '')
  const POR_VEZ = 60

  let raiz = null, vez = 0, aba = 'hub', E2 = {}
  const corpo = () => raiz.querySelector('[data-ck-corpo]')
  const vivo = v => v === vez && raiz?.isConnected
  const erro = e => `<p class="suave">${esc(e?.message || 'Não consegui carregar agora.')} <button type="button" class="bt pequeno" data-ck-aba="${aba}">Tentar de novo</button></p>`

  // ---------- Hub ----------
  function pintarHub() {
    const { c, historico, ver } = E2
    const agenda = c.torneios.map(t => `<li><span><b>${esc(dia(t.inicio))}</b><small class="suave">${t.inscrito ? '✓ Você está num time' : 'Sem time'}</small></span></li>`).join('') || '<li class="suave">Nenhum torneio marcado agora.</li>'
    const partidas = t => `<div class="ck-partidas">${t.partidas.map(p => `<span class="${p.venceu ? 'v' : 'd'}">${p.campeao ? avatarCampeao(p.campeao, 'peq') : ''}<b>${p.venceu ? 'Vitória' : 'Derrota'}</b><small>contra ${esc(p.contra || '?')} · ${p.nos} x ${p.eles} · ${p.minutos} min</small></span>`).join('')}</div>`
    const feitos = !historico ? '<p class="suave">Carregando…</p>' : !historico.length ? '<p class="suave">Você ainda não jogou o Clash.</p>'
      : `<ul class="ck-historico">${historico.map(t => `<li><details><summary><span class="ck-sigla">${esc(t.sigla || '?')}</span><span><b>${esc(t.copa || 'Clash')}</b><small class="suave">${esc(data(t.fim))} · ${esc(t.time)} · Nível ${TIERS[t.tier] || t.tier}</small></span>
          <span class="ck-placar">${t.vitorias}V ${t.jogos - t.vitorias}D</span><span class="suave">${t.abates}/${t.mortes}/${t.assistencias}</span></summary>${partidas(t)}</details></li>`).join('')}</ul>`
    corpo().innerHTML = `<div class="ck-hub"><aside>${c.eu ? `<div class="ck-numero"><b>${esc(c.eu.ingressos)}</b><small>Ingressos</small></div>` : ''}<div class="ck-numero"><b data-ck-pontos>${E2.pontos == null ? '…' : numero(E2.pontos)}</b><small>Pontos de vitória da temporada</small></div>
        ${c.eu?.banido ? '<p class="perigo-texto">Sua conta está bloqueada no Clash.</p>' : ''}<button type="button" class="bt pequeno" data-cl="loja">Comprar ingressos</button></aside>
      <div><div class="ck-troca"><button type="button" class="${ver === 'agenda' ? 'on' : ''}" data-ck-ver="agenda">Agenda</button><button type="button" class="${ver === 'historico' ? 'on' : ''}" data-ck-ver="historico">Histórico</button></div>
        ${ver === 'agenda' ? `<ul class="col-lista">${agenda}</ul><p class="suave mini">Encontrar time, confirmar presença e a chave aparecem na janela do LoL quando um torneio está aberto.</p><button type="button" class="bt" data-ck-lol>Abrir o LoL</button>` : feitos}</div></div>`
  }
  async function abrirHub(v) {
    const c = await api.get('/api/clash')
    if (!vivo(v)) return
    E2 = { c, historico: null, ver: 'agenda', pontos: null }
    pintarHub()
    api.get('/api/clash/recompensas').then(r => { if (vivo(v)) { E2.pontos = r.pontos; const x = raiz.querySelector('[data-ck-pontos]'); if (x) x.textContent = numero(r.pontos) } }, () => {})
  }
  async function verHub(ver) {
    const v = vez
    E2.ver = ver; pintarHub()
    if (ver !== 'historico' || E2.historico) return
    try { const h = await api.get('/api/clash/historico'); if (vivo(v)) { E2.historico = h; pintarHub() } } catch (e) { if (vivo(v)) corpo().querySelector('.ck-hub > div').insertAdjacentHTML('beforeend', erro(e)) }
  }

  // ---------- Vencedores ----------
  function linhasVencedores() {
    const b = normal(E2.busca), l = E2.d.times.filter(t => t.tier === E2.tier && (!b || normal(t.nome + t.sigla).includes(b)))
    return l.slice(0, E2.quantos).map(t => `<li><span class="ck-sigla">${esc(t.sigla || '?')}</span><b>${esc(t.nome)}</b><span class="suave">${mmss(t.tempo)}</span></li>`).join('')
      + (l.length > E2.quantos ? '<li class="ck-mais"><button type="button" class="bt pequeno" data-ck-mais>Mostrar mais</button></li>' : '') || '<li class="suave">Nenhum time aqui.</li>'
  }
  function pintarVencedores() {
    const { d } = E2, tiers = [1, 2, 3, 4].filter(t => d.times.some(x => x.tier === t))
    if (!tiers.includes(E2.tier)) E2.tier = tiers[0] || 1
    corpo().innerHTML = `<div class="ck-filtros"><select class="busca" data-ck-copa aria-label="Copa">${d.copas.map(c => `<option value="${c.id}" ${c.id === d.copa ? 'selected' : ''}>${esc(c.nome)} · ${esc(data(c.fim))}</option>`).join('')}</select>
        <div class="ck-troca">${tiers.map(t => `<button type="button" class="${t === E2.tier ? 'on' : ''}" data-ck-tier="${t}">Nível ${TIERS[t]}</button>`).join('')}</div>
        <input class="busca" type="search" data-ck-busca placeholder="Buscar time" aria-label="Buscar time" autocomplete="off" value="${esc(E2.busca)}"></div>
      <p class="suave mini">${numero(d.total)} times venceram. Aqui, os mais rápidos de cada nível, com o tempo médio de vitória.</p>
      <ol class="ck-vencedores">${linhasVencedores()}</ol>`
  }
  async function abrirVencedores(v, id) {
    const d = await api.post('/api/clash/vencedores', id ? { id } : {})
    if (!vivo(v)) return
    E2 = { d, tier: E2.tier || 1, busca: '', quantos: POR_VEZ }
    pintarVencedores()
  }

  // ---------- Recompensas ----------
  function cartasRecompensa() {
    const b = normal(E2.busca), l = E2.itens.filter(i => (!E2.tipo || i.tipo === E2.tipo) && (!b || normal(i.nome).includes(b)))
    if (E2.ordem === 'nome') l.sort((x, y) => x.nome.localeCompare(y.nome))
    return l.slice(0, E2.quantos).map(i => `<figure title="${esc([i.nome, i.detalhe, compacta(i.data) && 'Recebido em ' + compacta(i.data)].filter(Boolean).join('\n'))}">${i.imagem ? `<img alt="" loading="lazy" src="${esc(api.img(i.imagem) || '')}">` : `<i>${esc(i.logo || iniciais(i.nome))}</i>`}<figcaption>${esc(i.nome)}<small class="suave">${esc(i.detalhe || compacta(i.data))}</small></figcaption></figure>`).join('')
      + (l.length > E2.quantos ? '<button type="button" class="bt pequeno" data-ck-mais>Mostrar mais</button>' : '') || '<p class="suave">Nada por aqui ainda.</p>'
  }
  async function abrirRecompensas(v) {
    const d = await api.get('/api/clash/recompensas')
    if (!vivo(v)) return
    E2 = { itens: d.itens, tipo: '', busca: '', ordem: 'data', quantos: POR_VEZ }
    corpo().innerHTML = `<div class="ck-filtros"><input class="busca" type="search" data-ck-busca placeholder="Buscar" aria-label="Buscar recompensa" autocomplete="off">
        <select class="busca" data-ck-tipo aria-label="Tipo">${TIPOS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
        <select class="busca" data-ck-ordem aria-label="Ordem"><option value="data">Mais recentes</option><option value="nome">Nome</option></select><span class="suave">${numero(d.itens.length)} no total</span></div>
      <div class="ck-recompensas" data-ck-lista>${cartasRecompensa()}</div>`
  }

  // ---------- Como funciona ----------
  function abrirAjuda() {
    corpo().innerHTML = `<div class="ck-ajuda"><h3>O básico</h3><ol><li>Monte um time de cinco pessoas e escolha a posição de cada uma.</li><li>Cada pessoa põe um ingresso, o seu ou um de presente.</li>
        <li>No dia, todo mundo confirma presença na hora marcada para o nível do time.</li><li>Antes de cada jogo dá para estudar o outro time e combinar os banimentos.</li><li>Quem vence avança na chave; no fim, todos ganham recompensas conforme as vitórias.</li></ol>
      <p class="suave">As regras completas mudam de tempos em tempos e ficam no site da Riot.</p><button type="button" class="bt" data-ck-site>Perguntas frequentes ↗</button></div>`
  }

  async function abrir(qual) {
    const v = ++vez
    aba = qual; if (qual !== 'vencedores') E2 = {}
    for (const b of raiz.querySelectorAll('.es-abas button')) b.classList.toggle('on', b.dataset.ckAba === qual)
    corpo().innerHTML = '<p class="suave" role="status">Carregando…</p>'
    try { await { hub: abrirHub, vencedores: abrirVencedores, recompensas: abrirRecompensas, ajuda: abrirAjuda }[qual](v) } catch (e) { if (vivo(v)) corpo().innerHTML = erro(e) }
  }
  function lista() {
    if (aba === 'vencedores') raiz.querySelector('.ck-vencedores').innerHTML = linhasVencedores()
    else raiz.querySelector('[data-ck-lista]').innerHTML = cartasRecompensa()
  }
  window.telaClash = caixa => {
    raiz = document.createElement('div')
    raiz.className = 'es ck'
    raiz.innerHTML = `<nav class="es-abas">${ABAS.map(([k, n]) => `<button type="button" data-ck-aba="${k}">${n}</button>`).join('')}</nav><div data-ck-corpo></div>`
    caixa.replaceChildren(raiz)
    raiz.addEventListener('click', e => {
      const t = e.target.closest('button'), d = t?.dataset
      if (!t) return
      if (d.ckAba) abrir(d.ckAba)
      else if (d.ckVer) verHub(d.ckVer)
      else if (d.ckTier) { E2.tier = Number(d.ckTier); E2.quantos = POR_VEZ; pintarVencedores() }
      else if ('ckMais' in d) { E2.quantos += POR_VEZ; lista() }
      else if ('ckLol' in d) $('btAbrirUx').click()
      else if ('ckSite' in d) acao('/api/abrir-site', { url: AJUDA })
    })
    raiz.addEventListener('input', e => { if (e.target.matches('[data-ck-busca]')) { E2.busca = e.target.value; E2.quantos = POR_VEZ; lista() } })
    raiz.addEventListener('change', async e => {
      const t = e.target
      if (t.matches('[data-ck-tipo]')) { E2.tipo = t.value; lista() }
      else if (t.matches('[data-ck-ordem]')) { E2.ordem = t.value; lista() }
      else if (t.matches('[data-ck-copa]')) {
        const v = ++vez, id = Number(t.value)
        raiz.querySelector('.ck-vencedores').innerHTML = '<li class="suave">Carregando…</li>'
        try { await abrirVencedores(v, id) } catch (x) { if (vivo(v)) corpo().innerHTML = erro(x) }
      }
    })
    abrir('hub')
  }
  // ao sair da aba, nada fica guardado
  window.soltarClash = () => { vez++; raiz = null; E2 = {} }
})()
