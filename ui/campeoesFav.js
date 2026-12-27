// Nexo — campeões favoritos por rota (ex.: Lulu em Atirador e Suporte) e cromas com imagem.
// Fica só neste PC. E.favRotas: Map id -> Set de rotas; 'TODAS' = favorito em qualquer rota.
'use strict'

// ---------- janelinha para marcar as rotas (abre na ☆ da prévia ou com o botão direito no campeão) ----------
let favAberto = 0
function pintarPopFav() {
  const r = E.favRotas.get(favAberto) || new Set()
  $('popFavTitulo').textContent = 'Favoritar ' + nomeCampeao(favAberto)
  $('popFavRotas').innerHTML = [['TODAS', 'Qualquer rota'], ...PRIO_ROTAS].map(([v, t]) => `<button class="chip ${r.has(v) ? 'ativo' : ''}" data-fav-rota="${v}" aria-pressed="${r.has(v)}">${r.has(v) ? '★ ' : ''}${t}</button>`).join('')
}
function abrirPopFav(id, x, y) {
  favAberto = id
  pintarPopFav()
  const p = $('popFav')
  if (!p.matches(':popover-open')) p.showPopover()
  const r = p.getBoundingClientRect()
  p.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px'
  p.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px'
}
$('popFav').addEventListener('click', e => {
  const v = e.target.closest('[data-fav-rota]')?.dataset.favRota
  if (!v) return
  alternarFav(favAberto, v)
  pintarPopFav()
  $('popFav').querySelector(`[data-fav-rota="${v}"]`).focus()
  if (E.selecao) renderSelecao()
})
$('gradeCampeoes').addEventListener('contextmenu', e => {
  const b = e.target.closest('[data-camp]')
  if (!b) return
  e.preventDefault()
  const r = b.getBoundingClientRect()
  abrirPopFav(Number(b.dataset.camp), e.clientX || r.left, e.clientY || r.bottom)
})

// ---------- Configurações → Campeões favoritos ----------
let favTela = 'TOP'
function renderFavoritos() {
  const qtd = v => [...E.favRotas.values()].filter(s => s.has(v)).length
  $('favAbas').innerHTML = [...PRIO_ROTAS, ['TODAS', 'Qualquer rota']].map(([v, t]) => `<button class="aba ${v === favTela ? 'ativa' : ''}" role="tab" aria-selected="${v === favTela}" data-fav-aba="${v}">${t} <span class="qtd">${qtd(v) || ''}</span></button>`).join('')
  const b = normal($('buscaFav').value), marcado = c => !!E.favRotas.get(c.id)?.has(favTela)
  const lista = E.campeoes.filter(c => c.id < 10000 && (!b || normal(c.nome).includes(b))).sort((x, y) => marcado(y) - marcado(x) || x.nome.localeCompare(y.nome))
  $('gradeFav').innerHTML = lista.map(c => `<button class="camp ${marcado(c) ? 'na-lista estrela' : ''}" data-fav-camp="${c.id}" aria-pressed="${marcado(c)}" title="${esc(c.nome)}">${avatar(c.icone || caminhoCampeao(c.id), c.nome)}<span>${esc(c.nome)}</span></button>`).join('') || '<div class="vazio-grade">Nenhum campeão com esse nome.</div>'
}
function abrirFavoritos() { $('buscaFav').value = ''; favTela = minhaRota() || favTela; renderFavoritos() }
$('buscaFav').addEventListener('input', renderFavoritos)
$('dlgFavoritos').addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset
  if (!d) return
  if (d.favAba) { favTela = d.favAba; renderFavoritos() }
  else if (d.favCamp) {
    const id = Number(d.favCamp), b = e.target.closest('button')
    alternarFav(id, favTela)
    const on = !!E.favRotas.get(id)?.has(favTela) // sem reordenar na hora: a grade não pula debaixo do mouse
    b.classList.toggle('na-lista', on); b.classList.toggle('estrela', on); b.setAttribute('aria-pressed', on)
    const n = [...E.favRotas.values()].filter(s => s.has(favTela)).length
    $('favAbas').querySelector('.ativa .qtd').textContent = n || ''
  }
})
$('dlgFavoritos').addEventListener('close', () => { if (E.selecao) renderSelecao() })
