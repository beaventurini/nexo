// Jogo Dinâmico: como no client, você escolhe dois campeões (com rota, feitiços, skin e runas) antes da fila.
// Só é carregado quando a sala é desse modo; a lista de campeões e as skins só quando você usa.
'use strict'
;(() => {
  const css = document.createElement('link')
  css.rel = 'stylesheet'; css.href = 'dinamico.css'
  document.head.append(css)
  const caixa = document.createElement('div')
  caixa.id = 'dinamico'; caixa.hidden = true
  $('lobbyMembros').before(caixa) // em cima, para o chat da sala não cobrir
  const janela = document.createElement('dialog')
  janela.id = 'dlgDinamico'
  document.body.append(janela)

  const ROTAS_DIN = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY', 'FILL']
  let sala = null, runas = null, meus = null, pintado = '', casa = 0
  const skins = new Map() // campeão -> skins que você tem
  const vaga = (i) => sala.escolhas[i] || {}

  async function carregar(campeaoId) {
    if (skins.has(campeaoId)) return
    skins.set(campeaoId, [])
    try { skins.set(campeaoId, (await api.post('/api/colecao/skins', { campeaoId })).filter((k) => k.tem)); pintar() } catch { skins.delete(campeaoId) }
  }
  const opcoes = (lista, atual) => lista.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(atual) ? 'selected' : ''}>${esc(n)}</option>`).join('')
  function cartao(i) {
    const v = vaga(i), parado = E.fase !== 'Lobby' ? 'disabled' : ''
    if (v.campeaoId) carregar(v.campeaoId)
    const feiticos = !v.campeaoId ? [['', 'Feitiço']] : E.feiticos.filter((f) => !f.modos?.length || f.modos.includes('CLASSIC')).map((f) => [f.id, f.nome])
    const runa = (runas || []).find((r) => r.perks?.length && String(r.perks) === String(v.perks))
    const select = (campo, rotulo, lista, atual) => `<select class="busca" data-din="${campo}" data-vaga="${i}" aria-label="${rotulo} do campeão ${i + 1}" ${parado || (v.campeaoId ? '' : 'disabled')}>${opcoes(lista, atual)}</select>`
    return `<div class="din-vaga ${v.campeaoId ? '' : 'vazia'}">
      <button type="button" class="din-campeao" data-din-escolher="${i}" ${parado}>${v.campeaoId ? avatarCampeao(v.campeaoId) : avatarVazio('')}<b>${v.campeaoId ? esc(nomeCampeao(v.campeaoId)) : `Escolher campeão ${i + 1}`}</b></button>
      ${select('rota', 'Rota', [...(ROTAS_DIN.includes(v.rota) ? [] : [['', 'Rota…']]), ...ROTAS_DIN.map((r) => [r, ROTAS[r]])], v.rota)}
      <div class="din-par">${select('f1', 'Primeiro feitiço', feiticos, v.f1)}${select('f2', 'Segundo feitiço', feiticos, v.f2)}</div>
      ${select('skinId', 'Skin', (skins.get(v.campeaoId) || []).length ? skins.get(v.campeaoId).map((k) => [k.id, k.nome]) : [[v.skinId || '', 'Skin atual']], v.skinId)}
      ${select('paginaId', 'Runas', [...(runa ? [] : [['', 'Runas atuais']]), ...(runas || []).map((r) => [r.id, r.nome])], runa?.id || '')}
    </div>`
  }
  function pintar() {
    if (!sala?.escolhas) return
    const html = `<p class="suave">Escolha seus dois campeões antes de procurar partida:</p><div class="din-vagas">${cartao(0)}${cartao(1)}</div>`
    if (html !== pintado) { pintado = html; caixa.innerHTML = html }
  }
  async function salvar(i, mudanca) {
    const v = { ...vaga(i), ...mudanca }
    const corpo = { indice: i, campeaoId: v.campeaoId, rota: v.rota || '', f1: v.f1, f2: v.f2, skinId: v.skinId }
    if (mudanca.paginaId) corpo.paginaId = mudanca.paginaId
    pintado = '' // se o LoL recusar, o campo volta ao que estava
    try { await api.post('/api/lobby/escolhas', corpo) } catch (e) { aviso(e?.message || 'O LoL não aceitou.', 'erro'); pintar() }
  }

  function listaCampeoes(busca) {
    const b = normal(busca), outro = vaga(1 - casa).campeaoId
    const l = E.campeoes.filter((c) => c.id < 10000 && c.id !== outro && (!meus || meus.has(c.id)) && (!b || normal(c.nome).includes(b)))
    janela.querySelector('.din-grade').innerHTML = l.map((c) => `<button type="button" data-din-campeao="${c.id}">${avatarCampeao(c.id)}<small>${esc(c.nome)}</small></button>`).join('') || '<p class="suave">Nenhum campeão.</p>'
  }
  async function abrirCampeoes(i) {
    casa = i
    janela.innerHTML = '<h3>Escolher campeão</h3><input class="busca" type="search" placeholder="Buscar campeão" aria-label="Buscar campeão" autocomplete="off"><div class="din-grade"></div><button type="button" class="bt pequeno" data-din-fechar>Fechar</button>'
    listaCampeoes('')
    janela.showModal()
    if (!meus) try { // só os seus e os grátis da semana; sem essa lista, aparecem todos
      meus = new Set((await api.get('/api/colecao/campeoes')).filter((c) => c.tem || c.gratis).map((c) => c.id))
      listaCampeoes(janela.querySelector('input').value)
    } catch {}
  }
  janela.addEventListener('input', (e) => listaCampeoes(e.target.value))
  janela.addEventListener('click', (e) => {
    const t = e.target.closest('button')
    if (!t) return
    if (t.dataset.dinCampeao) {
      const id = Number(t.dataset.dinCampeao)
      if (id !== vaga(casa).campeaoId) salvar(casa, { campeaoId: id, skinId: id * 1000 })
    }
    janela.close()
  })
  caixa.addEventListener('click', (e) => { const t = e.target.closest('[data-din-escolher]'); if (t) abrirCampeoes(Number(t.dataset.dinEscolher)) })
  caixa.addEventListener('change', (e) => {
    const t = e.target
    if (t.dataset.din && t.value) salvar(Number(t.dataset.vaga), { [t.dataset.din]: t.dataset.din === 'rota' ? t.value : Number(t.value) })
  })

  window.renderDinamico = (l) => {
    sala = l
    caixa.hidden = !l?.escolhas
    if (caixa.hidden) { pintado = ''; caixa.innerHTML = ''; skins.clear(); runas = null; if (janela.open) janela.close(); return }
    if (!runas) { runas = []; api.get('/api/runas').then((r) => { runas = r || []; pintar() }, () => { runas = null }) }
    pintar()
  }
  window.renderDinamico(E.lobby)
})()
