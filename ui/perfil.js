// Nexo - tela de perfil (o próprio e o de outros jogadores).
// POST /api/perfil/ver {puuid?} -> {eu, privado, nome, nivel, iconeId, ranque, maestrias, honra?} · sem puuid = o próprio
// POST /api/perfil/historico {puuid?} -> mesma lista de GET /api/historico
// Busca só ao abrir; ao fechar, solta dados e imagens. O histórico de outra pessoa só carrega no botão.
'use strict'
;(() => {
  const FASES_LIVRES = ['Nenhuma', 'Lobby', 'Fila', 'FimDeJogo']
  const dlg = $('dlgPerfil'), corpo = $('perfilCorpo')
  let atual = null // {puuid, dados, erro, jogos, histErro, histCarregando}; null = fechado

  const livre = () => E.servidorOk && E.conexao === 'conectado' && FASES_LIVRES.includes(E.fase)

  function textoElo(r) {
    const t = textoRanque(r)
    if (!t) return '<b>Sem elo</b>'
    const total = r.vitorias + r.derrotas
    return `<b>${esc(t)}</b>${total ? `<small class="suave">${r.vitorias} V · ${r.derrotas} D · ${Math.round(100 * r.vitorias / total)}%</small>` : ''}`
  }
  // honra ausente = perfil de outra pessoa (o LoL não informa); null = falhou
  function textoHonra(h) {
    if (h === undefined) return ''
    return `<div class="suave">${h ? `Honra: nível ${esc(h.nivel)}${h.etapa ? ` · etapa ${esc(h.etapa)}` : ''}` : 'Não consegui carregar a honra.'}</div>`
  }
  function linhaJogo(m, abre) {
    const res = m.colocacao ? m.colocacao + 'º' : m.vitoria ? 'Vitória' : 'Derrota'
    const cls = (m.colocacao ? m.colocacao <= 4 : m.vitoria) ? 'venceu' : 'perdeu'
    const itens = m.itens?.length ? `<span class="hist-itens">${m.itens.map(i => i ? `<img src="${esc(api.img(i))}" alt="" loading="lazy">` : '<i></i>').join('')}</span>` : ''
    const extra = itens + (m.ouro != null ? `<span class="hist-num suave">${m.farm != null ? m.farm + ' CS · ' : ''}${Number(m.ouro).toLocaleString('pt-BR')} ouro</span>` : '')
    const dentro = `${avatarCampeao(m.campeaoId, 'peq')}<span class="hist-res">${esc(res)}</span>
      <span class="hist-info"><b>${esc(nomeModo(m))}</b><small>${esc(nomeCampeao(m.campeaoId))} · ${m.abates}/${m.mortes}/${m.assistencias}</small></span>
      ${extra}<span class="hist-quando suave">${esc(quando(m.data))}${m.duracaoSegundos ? ' · ' + mmss(m.duracaoSegundos) : ''}</span>`
        return `<li>${abre ? `<button class="hist ${cls}" data-partida="${esc(m.gameId)}">${dentro}</button>` : `<div class="hist ${cls}">${dentro}</div>`}</li>`
  }
  function htmlHistorico(a) {
    if (a.histCarregando) return `<p class="suave" role="status">Carregando partidas…${a.puuid ? ' Pode levar alguns segundos.' : ''}</p>`
    if (a.histErro) return `<p class="suave" role="status">${esc(a.histErro)}</p><button class="bt" data-perfil-hist>Tentar de novo</button>`
    if (!a.jogos) return '<button class="bt" data-perfil-hist>Ver partidas recentes</button>'
    if (!a.jogos.length) return '<p class="suave">Nenhuma partida recente.</p>'
    // só as próprias partidas abrem a tabela completa, e só onde ela pode aparecer (posjogo.js cuida do clique)
    const abre = !a.puuid && ['Nenhuma', 'Lobby'].includes(E.fase)
    const vezes = new Map()
    for (const m of a.jogos) vezes.set(m.campeaoId, (vezes.get(m.campeaoId) || 0) + 1)
    const top = [...vezes].sort((x, y) => y[1] - x[1]).slice(0, 3)
    return `<ul class="lista-historico">${a.jogos.slice(0, 20).map(m => linhaJogo(m, abre)).join('')}</ul>
      <aside class="perfil-recentes"><h3>Campeões jogados recentemente</h3><div>${top.map(([id, v]) => `<span>${avatarCampeao(id)}<b>${Math.round(100 * v / a.jogos.length)}%</b></span>`).join('')}</div><small class="suave">% de partidas jogadas</small></aside>`
  }
  // arte do fundo: a que a pessoa escolheu; sem ela, o campeão de maior maestria
  function arte(p) {
    const id = p?.fundo || (p?.maestrias?.[0]?.campeaoId || 0) * 1000
    return id && typeof api.img === 'function' ? api.img(`/lol-game-data/assets/v1/champion-splashes/${Math.floor(id / 1000)}/${id}.jpg`) : ''
  }
  const selo = (rotulo, r) => `<div class="perfil-selo"><small>${rotulo}</small>${textoElo(r)}<i data-elo="${esc(r?.tier || '')}"></i></div>`
  function desenhar() {
    const a = atual
    if (!a) return
    const p = a.dados
    $('perfilTitulo').textContent = p?.nome ? String(p.nome).split('#')[0] : a.puuid ? 'Perfil do jogador' : 'Seu perfil'
    if (a.erro) { corpo.innerHTML = `<p role="status">${esc(a.erro)}</p><button class="bt" data-perfil-tentar>Tentar de novo</button>`; return }
    if (!p) { corpo.innerHTML = '<p class="suave" role="status">Carregando perfil…</p>'; return }
    const faixa = `<div class="perfil-faixa"><span class="perfil-nivel">${esc(p.nivel)}</span>${avatar(caminhoIcone(p.iconeId), p.nome)}<div class="nome">${nomeComTag(p.nome)}</div><div class="suave">Nível ${esc(p.nivel)}</div></div>`
    if (p.privado) { corpo.innerHTML = `<div class="perfil-visao">${faixa}<p class="suave">Este perfil é privado. Elo, maestrias e partidas não aparecem.</p></div>`; return }
    const fundo = arte(p), aba = a.aba || 'visao'
    const elos = p.ranque ? selo('Solo/Duo', p.ranque.solo) + selo('Flex', p.ranque.flex) : '<div class="perfil-selo"><p class="suave">Não consegui carregar o elo.</p></div>'
    const honra = p.honra === undefined ? '' : `<div class="perfil-selo"><small>Honra</small>${textoHonra(p.honra)}<i class="honra"></i></div>`
    const maior = p.maestrias?.[0]
    const maestria = !p.maestrias ? '<div class="perfil-selo"><p class="suave">Não consegui carregar as maestrias.</p></div>'
      : `<div class="perfil-selo"><small>Pontuação de maestria</small><b>${p.maestriaTotal != null ? esc(p.maestriaTotal) : ''}</b>${maior ? `${avatarCampeao(maior.campeaoId)}<small class="suave">${esc(nomeCampeao(maior.campeaoId))} · ${esc(Number(maior.pontos).toLocaleString('pt-BR'))} pontos</small>` : '<small class="suave">Nenhuma maestria ainda.</small>'}</div>`
    corpo.innerHTML = `<div class="perfil-abas" role="tablist"><button type="button" role="tab" data-perfil-aba="visao" class="${aba === 'visao' ? 'on' : ''}">Visão geral</button><button type="button" role="tab" data-perfil-aba="hist" class="${aba === 'hist' ? 'on' : ''}">Histórico de partidas</button></div>
      <div class="perfil-visao"${aba === 'visao' ? '' : ' hidden'}>${fundo ? `<img class="perfil-fundo" src="${esc(fundo)}" alt="">` : ''}${faixa}<div class="perfil-selos">${elos}${honra}${maestria}</div></div>
      <div class="perfil-historico"${aba === 'hist' ? '' : ' hidden'}><h3>Partidas recentes</h3><div id="perfilHist">${htmlHistorico(a)}</div></div>`
  }
  // só a parte das partidas muda: o resto (e as imagens já abertas) fica como está
  function desenharHistorico() { const h = $('perfilHist'); if (h && atual) h.innerHTML = htmlHistorico(atual) }

  async function carregarHist(a) {
    if (a.histCarregando) return
    a.histCarregando = true; a.histErro = ''
    desenharHistorico()
    let jogos = null, erro = ''
    try {
      jogos = await api.post('/api/perfil/historico', a.puuid ? { puuid: a.puuid } : {})
      if (!Array.isArray(jogos)) throw new Error('Não consegui carregar as partidas agora.')
    } catch (e) { jogos = null; erro = e.message }
    if (a !== atual) return // fechou ou abriu outro perfil enquanto esperava
    a.histCarregando = false; a.jogos = jogos; a.histErro = erro
    desenharHistorico()
  }
  async function carregar(a) {
    a.erro = ''
    desenhar()
    let dados = null, erro = ''
    try { dados = await api.post('/api/perfil/ver', a.puuid ? { puuid: a.puuid } : {}) } catch (e) { erro = e.message || 'Não consegui carregar o perfil agora.' }
    if (a !== atual) return
    a.dados = dados; a.erro = erro
    desenhar()
    if (dados && !a.puuid) carregarHist(a) // o próprio histórico é rápido; o dos outros espera o clique
  }
  function abrir(puuid) {
    if (!livre()) return aviso('O perfil não abre durante a seleção nem na partida.', 'erro')
    atual = { puuid: puuid || '' }
    // ocupa a área do meio, como no client: abaixo do topo e ao lado da lista de amigos
    if (dlg.style) {
      const lado = document.querySelector('.lateral')?.getBoundingClientRect()
      const topo = document.querySelector('.topo')?.getBoundingClientRect()
      dlg.style.setProperty('--perfil-larg', (lado?.left || innerWidth) + 'px')
      dlg.style.setProperty('--perfil-topo', (topo?.bottom || 0) + 'px')
    }
    if (!dlg.open) dlg.showModal()
    carregar(atual)
  }

  dlg.addEventListener('close', () => { if (dlg.open) return; atual = null; corpo.innerHTML = '' }) // solta dados e imagens
  dlg.addEventListener('click', e => {
    if (!atual) return
    const aba = e.target.closest('[data-perfil-aba]')
    if (aba) {
      atual.aba = aba.dataset.perfilAba; desenhar()
      if (atual.aba === 'hist' && !atual.jogos) carregarHist(atual)
    } else if (e.target.closest('[data-perfil-tentar]')) carregar(atual)
    else if (e.target.closest('[data-perfil-hist]')) carregarHist(atual)
    else if (e.target.closest('[data-partida]')) dlg.close() // a tabela da partida abre na tela de trás
  })
  function cliqueFora(e) {
    const outro = e.target.closest('[data-ver-perfil]')
    if (outro) abrir(outro.dataset.verPerfil)
    else if (e.target.closest('#perfil') && !e.target.closest('.avatar')) document.querySelector('[data-aba-fila="perfil"]')?.click() // no ícone continua a troca de ícone (extras.js)
  }

  // clicar no amigo (fora dos botões) abre o perfil dele
  document.addEventListener('click', e => {
    const li = e.target.closest('#amigosLista li[data-amigo]')
    if (li?.dataset.amigo && !e.target.closest('button') && livre()) abrir(li.dataset.amigo)
    else cliqueFora(e)
  })

  window.abrirPerfil = abrir
  window.arteDoPerfil = arte
  window.perfilLivre = livre
  // chamado pelo renderTudo: partida encontrada, seleção, jogo ou LoL fechado tiram o perfil da frente
  window.conferirPerfilAberto = () => { if (dlg.open && !livre()) dlg.close() }
})()
