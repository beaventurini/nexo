// Aba Gravações da Nexora: escolher o que gravar e rever a partida ou os lances.
'use strict'
;(() => {
  const N = window.Nexora
  const { TELAS, E, api, esc, avisar, pintar } = N // pintar só redesenha se algo mudou: o vídeo não reinicia
  const tela = document.getElementById('tela')
  const chave = () => encodeURIComponent(decodeURIComponent(location.hash.slice(1)))
  const MODOS = [['nao', 'Não gravar'], ['partida', 'Partida toda'], ['destaques', 'Só os highlights']]
  const MARCAS = { abate: '⚔ Abate', morte: '✖ Morte', assistencia: '✚ Assistência', multi: '★ Multiabate', objetivo: '◆ Objetivo' }
  const relogio = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  const G = { dados: null, pedido: 0, aberta: '', video: '' }

  // Pede a lista de novo no máximo a cada 5 s (a janela redesenha a cada 2 s).
  function carregar() {
    if (Date.now() - G.pedido < 5000) return
    G.pedido = Date.now()
    api.get('/api/gravacoes').then((d) => { G.dados = d; pintar() }, (e) => avisar(e.message, true))
  }

  TELAS.gravacoes = () => {
    carregar()
    const atual = E.config.gravar || 'nao'
    const topo = `<h3>Gravar as partidas</h3><div class="linha">${MODOS.map(([v, t]) => `<button class="${v === atual ? 'ativo' : ''}" data-grav-modo="${v}">${t}</button>`).join('')}</div>
      <p><small>Grava o monitor principal em 720p com o som do PC (inclui a chamada de voz), usando o codificador da placa de vídeo. Começa e para junto com a partida. Gravar pesa um pouco no jogo: se cair o FPS, desligue. “Só os highlights” grava tudo e, no fim, guarda os trechos em volta de cada abate, morte, assistência e objetivo seu.</small></p>`
    const d = G.dados
    if (!d) return topo + '<p>Carregando…</p>'
    const estado = (d.gravando ? '<p><b>● Gravando a partida agora.</b></p>' : d.cortando ? '<p>Separando os lances da última partida…</p>' : '') + (d.aviso ? `<p>${esc(d.aviso)}</p>` : '')
    const item = (g) => {
      const aberta = g.id === G.aberta
      const video = aberta ? g.videos.find((v) => v.arquivo === G.video) || g.videos[0] : null
      return `<div class="gravacao"><div class="linha"><button class="cresce" data-grav-abrir="${g.id}"><b>${esc(g.campeao || 'Partida')}</b> · ${esc(new Date(g.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))} · ${g.modo === 'destaques' ? `${g.videos.length} lance${g.videos.length === 1 ? '' : 's'}` : relogio(g.duracao)} · ${g.mb} MB</button></div>${!aberta ? '' : `
        <video controls preload="metadata" src="/api/gravacao/video?id=${g.id}&a=${video.arquivo}&k=${chave()}"></video>
        ${g.videos.length > 1 ? `<div class="linha">${g.videos.map((v, i) => `<button class="${v === video ? 'ativo' : ''}" data-grav-video="${v.arquivo}">${i + 1}. ${esc(v.titulo)}</button>`).join('')}</div>` : ''}
        ${video.marcas.length ? `<div class="linha">${video.marcas.map((m) => `<button data-grav-ir="${Math.max(0, m.t - 8)}">${MARCAS[m.tipo] || ''} ${relogio(m.t)}</button>`).join('')}</div>` : ''}
        <div class="linha"><button data-grav-pasta="${g.id}">Abrir a pasta</button><button data-grav-apagar="${g.id}">Apagar</button></div>`}</div>`
    }
    return topo + estado + '<h3>Suas gravações</h3>' + (d.itens.length ? d.itens.map(item).join('') : '<p><small>Nenhuma ainda. Ficam em Vídeos\\Nexora.</small></p>')
      + '<div class="linha"><button data-grav-pasta="">Abrir a pasta das gravações</button></div>'
  }

  tela.addEventListener('click', async (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const d = b.dataset
    try {
      if (d.gravModo) E.config = await api.post('/api/config', { gravar: d.gravModo })
      else if (d.gravAbrir) { G.aberta = G.aberta === d.gravAbrir ? '' : d.gravAbrir; G.video = '' }
      else if (d.gravVideo) G.video = d.gravVideo
      else if (d.gravIr) { const v = tela.querySelector('video'); if (v) { v.currentTime = +d.gravIr; v.play().catch(() => {}) } return }
      else if (d.gravPasta !== undefined) return await api.post('/api/gravacoes/pasta', d.gravPasta ? { id: d.gravPasta } : {})
      else if (d.gravApagar) {
        if (!confirm('Apagar esta gravação do seu PC? Não dá para desfazer.')) return
        await api.post('/api/gravacoes/apagar', { id: d.gravApagar })
        G.pedido = 0
      } else return
      pintar()
    } catch (x) { avisar(x.message, true) }
  })
})()
