// Nexo — aparência: painéis recolhíveis, temas prontos, cores personalizadas e foto de fundo.
// Tudo fica LOCAL (localStorage + IndexedDB). A foto nunca vai para o servidor.
// Segurança (CSP sem mudança): a foto é lida com createImageBitmap (sem blob: URL), reduzida num canvas
// e mostrada como data: (o CSP já permite img-src data:). Só PNG/JPG/WebP; SVG e outros são recusados.
'use strict'

// ---------- 1. Painéis da lateral recolhíveis ----------
const paineisRec = new Set(lerPref('paineisRecolhidos', '').split(',').filter(Boolean))
function prepararPaineis() {
  for (const p of document.querySelectorAll('.lateral .painel, #painelChat')) { // o chat já pode estar dentro da sala
    const tit = p.querySelector(':scope > .linha-titulo, :scope > h3')
    if (!tit || p.querySelector(':scope > .painel-cab')) continue
    const h3 = tit.matches('h3') ? tit : tit.querySelector('h3')
    const chave = p.id || (h3 && h3.textContent.trim().split(' ')[0].toLowerCase()) || ''
    if (!chave) continue
    p.dataset.painel = chave
    const cab = document.createElement('div')
    cab.className = 'painel-cab'
    tit.replaceWith(cab)
    cab.append(tit)
    const bt = document.createElement('button')
    bt.className = 'bt-recolher'
    bt.dataset.recolherPainel = chave
    cab.append(bt)
  }
  aplicarPaineis()
}
function aplicarPaineis() {
  for (const p of document.querySelectorAll('.painel[data-painel]')) {
    const rec = paineisRec.has(p.dataset.painel)
    p.classList.toggle('recolhido', rec)
    const bt = p.querySelector('[data-recolher-painel]')
    bt.textContent = rec ? '▸' : '▾'
    bt.title = rec ? 'Mostrar' : 'Minimizar'
    bt.setAttribute('aria-label', bt.title)
    bt.setAttribute('aria-expanded', String(!rec))
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-recolher-painel]')
  if (!b) return
  const k = b.dataset.recolherPainel
  if (paineisRec.has(k)) paineisRec.delete(k); else paineisRec.add(k)
  salvarPref('paineisRecolhidos', [...paineisRec].join(','))
  aplicarPaineis()
  if (k === 'painelChat') renderChatSala() // zera o aviso de mensagens novas
})
prepararPaineis()

// ---------- 2. Temas prontos + cores personalizadas ----------
// escuro/claro usam as classes que já existem; os outros mudam as variáveis por cima do tema escuro
const TEMAS = [
  { id: 'nexo', nome: 'Nexo', base: 'escuro', amostra: ['#b100ed', '#b5ed42'] },
  { id: 'escuro', nome: 'Escuro', base: 'escuro', amostra: ['#121419', '#3ccf9b'] },
  { id: 'claro', nome: 'Claro', base: 'claro', amostra: ['#f3f4f7', '#12935f'] },
  { id: 'noite', nome: 'Meia-noite', base: 'escuro', amostra: ['#0d1424', '#5aa9f0'] },
  { id: 'ameixa', nome: 'Ameixa', base: 'escuro', amostra: ['#17111f', '#c58af9'] },
  { id: 'brasa', nome: 'Brasa', base: 'escuro', amostra: ['#1a1210', '#f08a4b'] },
  // skins: visual completo (cores + bordas + letras + efeitos), classe skin-<id> no body
  { id: 'classic', nome: 'Classic', base: 'escuro', skin: true, amostra: ['#1a2a3a', '#ff8a00'], desc: 'Clima do cliente antigo do LoL: botão laranja, botões cinza metálico, abas de pergaminho e campos brancos', efeitos: [{ tipo: 'brasas', quantidade: 25 }] },
  { id: 'dourada', nome: 'Dourada', base: 'escuro', skin: true, amostra: ['#010a13', '#c8aa6e'], desc: 'Azul-noite com molduras douradas e botões com relevo', efeitos: [{ tipo: 'poeira', cor: '#e8c878', quantidade: 60 }] },
  { id: 'arcano', nome: 'Arcano', base: 'escuro', skin: true, amostra: ['#0e0b1e', '#5fe3d1'], desc: 'Fantasia: roxo profundo, brilho mágico turquesa e cantos cortados', efeitos: [{ tipo: 'vagalumes', cor: '#5fe3d1', quantidade: 45 }, { tipo: 'raios', cor: '#b48cff', quantidade: 25 }] },
  { id: 'neon', nome: 'Neon', base: 'escuro', skin: true, amostra: ['#07060b', '#ff2bd6'], desc: 'Preto com rosa e ciano, bordas que brilham', efeitos: [{ tipo: 'codigo', cor: '#00f0ff', quantidade: 35, velocidade: 35 }] },
  { id: 'fliperama', nome: 'Fliperama', base: 'escuro', skin: true, amostra: ['#1a1033', '#ffd23f'], desc: 'Retrô 8 bits: bordas grossas, sombra dura e cores fortes', efeitos: [{ tipo: 'fogos', quantidade: 35 }] },
  { id: 'vidro', nome: 'Vidro', base: 'escuro', skin: true, amostra: ['#5a3df0', '#00b3a4'], desc: 'Painéis translúcidos e desfocados sobre um fundo colorido', efeitos: [{ tipo: 'bolhas', cor: '#ffffff', quantidade: 25 }] },
  { id: 'inverno', nome: 'Inverno', base: 'escuro', skin: true, amostra: ['#0c1622', '#bfe9ff'], desc: 'Azul-gelo e branco, com neve leve caindo' },
  { id: 'aranha', nome: 'Teia', base: 'escuro', skin: true, amostra: ['#0b1430', '#e2252b'], desc: 'Vermelho e azul, teias nos cantos, uma aranha balançando no fio e outra pequena no topo' },
  { id: 'toxico', nome: 'Tóxico', base: 'escuro', skin: true, amostra: ['#121212', '#1ed760'], desc: 'Estilo player de música: preto com verde tóxico, botões em pílula, equalizador pulando no logo e bolhas verdes subindo' },
]
const CORES_VAR = { destaque: '--destaque', fundo: '--fundo', texto: '--texto' }
const ehCor = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
// preferência antiga ou corrompida: fica só o que for cor #rrggbb
let cores = Object.fromEntries(Object.entries(lerJSON('cores', {}) || {}).filter(([k, v]) => k in CORES_VAR && ehCor(v)))

function lerJSON(k, padrao) { try { return JSON.parse(lerPref(k, '')) || padrao } catch { return padrao } }

function aplicarTemaPronto(id, salvar = true) {
  // "meu:<id>" = tema salvo/importado (Meus temas): usa o visual pronto da base + as cores dele por cima
  const meu = String(id).startsWith('meu:') ? meusTemas.find(m => 'meu:' + m.id === id) : null
  if (String(id).startsWith('meu:') && !meu) id = 'escuro'
  // escolher um tema/skin vale por inteiro: as cores feitas à mão em "Cores" saem (antes ficavam por cima e
  // o texto não mudava junto com a skin). Ajustadas depois, voltam a valer por cima do tema escolhido.
  if (salvar) { cores = {}; salvarPref('cores', '{}') }
  pessoal = meu
  const t = TEMAS.find(x => x.id === (meu ? meu.base : id)) || TEMAS[0]
  aplicarTema(t.base) // app.js: classe temaClaro/temaEscuro
  for (const x of TEMAS) document.body.classList.toggle((x.skin ? 'skin-' : 'tema-') + x.id, x.id === t.id && !['escuro', 'claro'].includes(t.id))
  document.body.classList.toggle('comSkin', !!t.skin) // não usar 'skin': já é a classe das skins de campeão
  if (salvar) salvarPref('temaPronto', meu ? 'meu:' + meu.id : t.id)
  aplicarCores()
  renderTemas()
  atualizarFundo() // a skin pode trazer a própria foto
  window.EfeitosSkin?.ligar((pessoal ? pessoal.efeitos : t.efeitos) || [])
}
// ?tema= (mock/prints) tem prioridade; senão o tema salvo em ⚙ Aparência
function temaAtual() { return params.get('tema') || lerPref('temaPronto', lerPref('tema', '') === 'claro' ? 'claro' : 'nexo') }
// identidade Nexo (25/12): quem estava no visual padrão passa para ela uma vez; skin ou tema escolhido continua
if (!lerPref('marcaNexo', '')) {
  salvarPref('marcaNexo', '1')
  if (lerPref('temaPronto', '') === 'escuro') salvarPref('temaPronto', 'nexo')
}
function renderTemas() {
  const atual = temaAtual()
  for (const [id, ehSkin] of [['temasProntos', false], ['skinsProntas', true]]) {
    const box = $(id)
    box.innerHTML = TEMAS.filter(t => !!t.skin === ehSkin).map(t => `<button class="tema-bt ${t.id === atual ? 'ativo' : ''}" data-tema="${t.id}" aria-pressed="${t.id === atual}"${t.desc ? ` title="${esc(t.desc)}"` : ''}>
    <span class="tema-amostra" data-c1="${t.amostra[0]}" data-c2="${t.amostra[1]}"></span>${esc(t.nome)}</button>`).join('')
    for (const s of box.querySelectorAll('.tema-amostra')) s.style.background = `linear-gradient(135deg, ${s.dataset.c1} 55%, ${s.dataset.c2} 55%)`
  }
  renderMeusTemas(atual)
}
// efeitos animados das skins (neve, brilhos): só '0' desliga
function aplicarEfeitos() {
  const ligado = lerPref('efeitos', '1') !== '0'
  document.body.classList.toggle('semEfeitos', !ligado)
  $('optEfeitos').checked = ligado
  window.EfeitosSkin?.atualizar()
}
$('optEfeitos').addEventListener('change', e => { salvarPref('efeitos', e.target.checked ? '1' : '0'); aplicarEfeitos() })
aplicarEfeitos()
document.addEventListener('click', e => { const b = e.target.closest('[data-tema]'); if (b) aplicarTemaPronto(b.dataset.tema) })

// contraste (WCAG): texto precisa de 4,5:1 sobre o fundo
function lum(hex) {
  const c = hex.replace('#', '').match(/../g).map(x => parseInt(x, 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
function contraste(a, b) { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const corVar = v => getComputedStyle(document.body).getPropertyValue(v).trim()
function hex6(c) { // aceita #abc, #aabbcc ou rgb(); devolve #aabbcc
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map(x => x + x).join('').toLowerCase()
  const m = c.match(/\d+/g); return m ? '#' + m.slice(0, 3).map(n => Number(n).toString(16).padStart(2, '0')).join('') : '#000000'
}
function aplicarCores() {
  aplicarPessoal() // limpa e põe o tema de "Meus temas" (se houver); as cores escolhidas abaixo vão por cima
  for (const [k, v] of Object.entries(CORES_VAR)) if (cores[k]) document.body.style.setProperty(v, cores[k])
  // texto sobre o botão de destaque: preto ou branco, o que ler melhor
  if (cores.destaque) document.body.style.setProperty('--destaque-texto', contraste(cores.destaque, '#000000') >= contraste(cores.destaque, '#ffffff') ? '#06140e' : '#ffffff')
  // painéis seguem o fundo personalizado (um pouco mais claros/escuros), para não ficar remendado
  if (cores.fundo) {
    const claro = lum(cores.fundo) > 0.4
    document.body.style.setProperty('--painel', misturar(cores.fundo, claro ? '#ffffff' : '#ffffff', claro ? 0.6 : 0.06))
    document.body.style.setProperty('--painel2', misturar(cores.fundo, claro ? '#000000' : '#ffffff', claro ? 0.05 : 0.11))
  }
  $('corDestaque').value = hex6(corVar('--destaque'))
  $('corFundo').value = hex6(corVar('--fundo'))
  $('corTexto').value = hex6(corVar('--texto'))
  const r = contraste(hex6(corVar('--texto')), hex6(corVar('--fundo')))
  const av = $('avisoContraste')
  av.hidden = r >= 4.5
  av.className = 'mini perigo-texto'
  av.textContent = `Pouco contraste entre texto e fundo (${r.toFixed(1).replace('.', ',')}:1). Fica difícil de ler; o ideal é 4,5:1 ou mais.`
}
function misturar(a, b, p) {
  const x = hex6(a).slice(1).match(/../g).map(h => parseInt(h, 16)), y = hex6(b).slice(1).match(/../g).map(h => parseInt(h, 16))
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * p).toString(16).padStart(2, '0')).join('')
}
for (const [id, k] of [['corDestaque', 'destaque'], ['corFundo', 'fundo'], ['corTexto', 'texto']]) {
  $(id).addEventListener('input', e => {
    if (!ehCor(e.target.value)) return
    const novo = { ...cores, [k]: e.target.value.toLowerCase() }
    // texto ilegível: não aplica a cor de texto/fundo que derruba o contraste abaixo de 3:1
    const txt = novo.texto || hex6(corVar('--texto')), fun = novo.fundo || hex6(corVar('--fundo'))
    if ((k === 'texto' || k === 'fundo') && contraste(txt, fun) < 3) {
      $('avisoContraste').hidden = false
      $('avisoContraste').className = 'mini perigo-texto'
      $('avisoContraste').textContent = 'Essa cor deixaria o texto quase invisível. Escolha uma mais clara ou mais escura.'
      return
    }
    cores = novo
    salvarPref('cores', JSON.stringify(cores))
    aplicarCores()
  })
}
$('btCoresPadrao').addEventListener('click', () => { cores = {}; salvarPref('cores', '{}'); aplicarCores(); aviso('Cores de volta ao padrão do tema.', 'ok') })

// ---------- 2a. Meus temas: salvar o visual atual e importar/exportar skins (.json) ----------
// O arquivo é só dados: cores #rrggbb, números com limite e palavras de listas fixas. Nada de CSS livre
// nem código. A foto (opcional) vem como data:image PNG/JPG/WebP: confere os bytes, redesenha num canvas
// (sai uma imagem nova, sem nada escondido) e fica no IndexedDB ('skin:<id>'), não no localStorage.
// Os efeitos são só nomes da lista do efeitos.js + números com limite.
// Tudo é validado de novo ao ler (arquivo importado E o que está guardado no localStorage).
// Formato documentado em docs/skins/TUTORIAL-COMPLETO.md.
const VARS_SKIN = { fundo: '--fundo', painel: '--painel', painel2: '--painel2', borda: '--borda', texto: '--texto', suave: '--suave', destaque: '--destaque', destaqueTexto: '--destaque-texto', perigo: '--perigo', aviso: '--aviso', azul: '--azul' }
const SOMBRAS = { nenhuma: () => 'none', leve: () => '0 2px 8px rgba(0,0,0,.35)', forte: () => '0 8px 24px rgba(0,0,0,.6)', brilho: c => `0 0 14px ${c}66` }
const LETRAS = { padrao: '', serifa: 'Georgia, "Palatino Linotype", "Book Antiqua", serif', mono: 'Consolas, "Cascadia Mono", "Courier New", monospace', arredondada: '"Segoe UI Rounded", Nunito, "Segoe UI", sans-serif', condensada: '"Bahnschrift Condensed", Bahnschrift, "Arial Narrow", sans-serif' }
const CAMPOS_SKIN = ['formato', 'versao', 'nome', 'autor', 'descricao', 'base', 'cores', 'cantos', 'sombra', 'letra', 'degrade', 'foto', 'fotoAjuste', 'efeitos']
const MAX_MEUS = 30, MAX_SKIN_BYTES = 4 * 1024 * 1024, MAX_FOTO_CHARS = 3.8 * 1024 * 1024, MAX_EFEITOS = 3
const TIPOS_EFEITO = window.EfeitosSkin?.TIPOS || []
// ajustes da foto: [mín, máx, padrão]; transp 0 = painéis do jeito do tema
const LIMITES_FUNDO = { x: [0, 100, 50], y: [0, 100, 50], zoom: [100, 250, 100], escuro: [0, 90, 55], blur: [0, 20, 4], transp: [0, 80, 0] }
// nomes no arquivo da skin (mais fáceis de entender) <-> nomes internos
const AJUSTE_NOMES = { x: 'x', y: 'y', zoom: 'zoom', escurecer: 'escuro', desfoque: 'blur', transparencia: 'transp' }
function validarFundoCfg(o) {
  const r = {}
  for (const [k, [min, max, pad]] of Object.entries(LIMITES_FUNDO)) {
    const v = Number(o?.[k])
    r[k] = Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : pad
  }
  return r
}
const cfgDeAjuste = a => validarFundoCfg(Object.fromEntries(Object.entries(AJUSTE_NOMES).map(([fora, dentro]) => [dentro, a?.[fora]])))
const ajusteDeCfg = c => Object.fromEntries(Object.entries(AJUSTE_NOMES).map(([fora, dentro]) => [fora, c[dentro]]))
function validarEfeitos(v, ign) {
  const lista = Array.isArray(v) ? v : [v], r = []
  for (const e of lista.slice(0, MAX_EFEITOS)) {
    if (!ehObj(e) || !TIPOS_EFEITO.includes(e.tipo)) { ign.push('efeitos.tipo'); continue }
    const x = { tipo: e.tipo }
    if (e.cor !== undefined) { if (ehCor(e.cor)) x.cor = e.cor.toLowerCase(); else ign.push('efeitos.cor') }
    for (const k of ['quantidade', 'velocidade', 'tamanho']) {
      if (e[k] === undefined) continue
      if (typeof e[k] === 'number' && e[k] >= 1 && e[k] <= 100) x[k] = Math.round(e[k]); else ign.push('efeitos.' + k)
    }
    r.push(x)
  }
  if (lista.length > MAX_EFEITOS) ign.push(`efeitos (máximo ${MAX_EFEITOS})`)
  return r
}
let pessoal = null // tema de "Meus temas" aplicado agora (ou null)

const textoLimpo = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max) : ''
const ehObj = o => !!o && typeof o === 'object' && !Array.isArray(o)
// devolve { skin, ignorados } ou { erro } (mensagem pronta para o usuário)
function validarSkin(o) {
  if (!ehObj(o)) return { erro: 'Esse arquivo não é uma skin do Nexo.' }
  if (!['nexo-skin', 'lollite-skin'].includes(o.formato)) return { erro: 'Esse arquivo não é uma skin do Nexo (falta "formato": "nexo-skin").' }
  if (o.versao !== 1) return { erro: 'Essa skin é de uma versão que este Nexo não conhece (precisa de "versao": 1).' }
  const nome = textoLimpo(o.nome, 40)
  if (!nome) return { erro: 'A skin precisa de um "nome".' }
  const ign = []
  const s = { nome, autor: textoLimpo(o.autor, 40), descricao: textoLimpo(o.descricao, 140), base: 'escuro', cores: {} }
  if (o.base !== undefined) { if (TEMAS.some(t => t.id === o.base)) s.base = o.base; else ign.push('base') }
  if (o.cores !== undefined && !ehObj(o.cores)) ign.push('cores')
  else for (const [k, v] of Object.entries(o.cores || {})) { if (Object.hasOwn(VARS_SKIN, k) && ehCor(v)) s.cores[k] = v.toLowerCase(); else ign.push('cores.' + k) }
  if (o.cantos !== undefined) { if (typeof o.cantos === 'number' && o.cantos >= 0 && o.cantos <= 24) s.cantos = Math.round(o.cantos); else ign.push('cantos') }
  if (o.sombra !== undefined) { if (Object.hasOwn(SOMBRAS, o.sombra)) s.sombra = o.sombra; else ign.push('sombra') }
  if (o.letra !== undefined) { if (Object.hasOwn(LETRAS, o.letra)) s.letra = o.letra; else ign.push('letra') }
  if (o.degrade !== undefined) {
    const d = o.degrade, ang = ehObj(d) && d.angulo !== undefined ? d.angulo : 180
    if (ehObj(d) && ehCor(d.de) && ehCor(d.para) && typeof ang === 'number' && ang >= 0 && ang <= 360) s.degrade = { de: d.de.toLowerCase(), para: d.para.toLowerCase(), angulo: Math.round(ang) }
    else ign.push('degrade')
  }
  if (o.foto !== undefined) {
    if (typeof o.foto === 'string' && o.foto.length <= MAX_FOTO_CHARS && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(o.foto)) s.fotoUrl = o.foto
    else ign.push('foto')
  }
  if (o.fotoAjuste !== undefined) { if (ehObj(o.fotoAjuste)) s.fotoAjuste = ajusteDeCfg(cfgDeAjuste(o.fotoAjuste)); else ign.push('fotoAjuste') }
  if (o.efeitos !== undefined) { const ef = validarEfeitos(o.efeitos, ign); if (ef.length) s.efeitos = ef }
  for (const k of Object.keys(o)) if (!CAMPOS_SKIN.includes(k)) ign.push(textoLimpo(k, 20))
  return { skin: s, ignorados: ign }
}
function carregarMeus() {
  const lista = lerJSON('meusTemas', [])
  if (!Array.isArray(lista)) return []
  const r = []
  for (const x of lista.slice(0, MAX_MEUS)) {
    if (!ehObj(x) || typeof x.id !== 'string' || !/^[a-z0-9]{1,16}$/.test(x.id)) continue
    const v = validarSkin({ ...x, formato: 'nexo-skin', versao: 1 })
    if (!v.skin) continue
    delete v.skin.fotoUrl // foto guardada fica no IndexedDB, nunca aqui
    r.push({ id: x.id, ...v.skin, ...(x.temFoto === true ? { temFoto: true } : {}) })
  }
  return r
}
let meusTemas = carregarMeus()
const guardarMeus = () => salvarPref('meusTemas', JSON.stringify(meusTemas))
const novoId = () => [...crypto.getRandomValues(new Uint8Array(5))].map(b => b.toString(16).padStart(2, '0')).join('')

// põe o tema pessoal por cima do visual pronto da base (estilo direto no body: o CSP não muda)
function aplicarPessoal() {
  const st = document.body.style
  for (const v of [...Object.values(VARS_SKIN), '--raio', '--sombra', 'font-family', 'background', 'background-attachment']) st.removeProperty(v)
  if (!pessoal) return
  for (const [k, v] of Object.entries(pessoal.cores)) st.setProperty(VARS_SKIN[k], v)
  if (pessoal.cantos !== undefined) st.setProperty('--raio', pessoal.cantos + 'px')
  if (pessoal.sombra) st.setProperty('--sombra', SOMBRAS[pessoal.sombra](hex6(corVar('--destaque'))))
  if (pessoal.letra && LETRAS[pessoal.letra]) st.setProperty('font-family', LETRAS[pessoal.letra])
  if (pessoal.degrade) {
    st.setProperty('background', `linear-gradient(${pessoal.degrade.angulo}deg, ${pessoal.degrade.de}, ${pessoal.degrade.para})`)
    st.setProperty('background-attachment', 'fixed')
  }
}
function renderMeusTemas(atual) {
  const box = $('meusTemas')
  if (!meusTemas.length) { box.innerHTML = '<span class="mini suave">Nenhum ainda.</span>'; return }
  box.innerHTML = meusTemas.map(m => {
    const ativo = atual === 'meu:' + m.id
    const am = (TEMAS.find(t => t.id === m.base) || TEMAS[0]).amostra
    const dica = [m.descricao, m.autor && 'por ' + m.autor].filter(Boolean).join(' — ')
    return `<span class="meu-tema"><button class="tema-bt ${ativo ? 'ativo' : ''}" data-tema="meu:${m.id}" aria-pressed="${ativo}"${dica ? ` title="${esc(dica)}"` : ''}>
      <span class="tema-amostra" data-c1="${m.cores.fundo || am[0]}" data-c2="${m.cores.destaque || am[1]}"></span>${esc(m.nome)}</button><button class="meu-tema-acao" data-exportar-tema="${m.id}" title="Exportar: baixa o arquivo .json para compartilhar ou editar" aria-label="Exportar ${esc(m.nome)}">⬇</button><button class="meu-tema-acao" data-apagar-tema="${m.id}" title="Apagar este tema" aria-label="Apagar ${esc(m.nome)}">✕</button></span>`
  }).join('')
  for (const s of box.querySelectorAll('.tema-amostra')) s.style.background = `linear-gradient(135deg, ${s.dataset.c1} 55%, ${s.dataset.c2} 55%)`
}
// guarda na lista (nome igual substitui) e já aplica
// foto: Blob já redesenhado (ou null = tema sem foto)
async function guardarNaLista(s, msg, foto = null) {
  const igual = meusTemas.find(m => m.nome.toLowerCase() === s.nome.toLowerCase())
  if (!igual && meusTemas.length >= MAX_MEUS) return aviso(`Você já tem ${MAX_MEUS} temas guardados. Apague algum antes.`, 'erro')
  const { fotoUrl: _f, temFoto: _t, ...limpo } = s
  const item = { id: igual ? igual.id : novoId(), ...limpo }
  try {
    if (foto) { await idb('readwrite', st => st.put(foto, 'skin:' + item.id)); item.temFoto = true }
    else await idb('readwrite', st => st.delete('skin:' + item.id))
  } catch { if (foto) msg += ' (Não consegui guardar a foto dela neste computador.)' }
  const agora = meusTemas.find(m => m.nome.toLowerCase() === s.nome.toLowerCase()) // pode ter mudado durante o await
  if (agora) meusTemas[meusTemas.indexOf(agora)] = item; else meusTemas.push(item)
  guardarMeus()
  aplicarTemaPronto('meu:' + item.id)
  aviso(msg + (igual ? ' (substituiu o que tinha o mesmo nome)' : ''), 'ok')
}
// o visual que está na tela agora: base + todas as cores + o resto do tema pessoal, se houver
function capturarAtual(nome) {
  const atual = temaAtual()
  const base = pessoal ? pessoal.base : (TEMAS.some(t => t.id === atual) ? atual : 'escuro')
  const c = {}
  for (const [k, v] of Object.entries(VARS_SKIN)) c[k] = hex6(corVar(v))
  const s = { formato: 'nexo-skin', versao: 1, nome, base, cores: c }
  if (pessoal) for (const k of ['autor', 'descricao', 'cantos', 'sombra', 'letra', 'degrade', 'efeitos']) if (pessoal[k] !== undefined && pessoal[k] !== '') s[k] = pessoal[k]
  if (fundoBlobAtual) s.fotoAjuste = ajusteDeCfg(cfgAtiva()) // a foto na tela vai junto (guardada à parte)
  return s
}
$('btSalvarTema').addEventListener('click', () => {
  const nome = textoLimpo($('nomeTemaNovo').value, 40)
  if (!nome) { aviso('Escreva um nome para o tema antes de salvar.', 'erro'); $('nomeTemaNovo').focus(); return }
  const v = validarSkin(capturarAtual(nome))
  if (v.erro) return aviso('Não consegui salvar esse tema.', 'erro')
  $('nomeTemaNovo').value = ''
  const foto = fundoBlobAtual
  guardarNaLista(v.skin, `Tema "${nome}" salvo${foto ? ' com a foto de fundo' : ''}. Ele está em "Meus temas".`, foto)
})
// data:image/...;base64 -> Blob (sem fetch: o CSP não deixa buscar data:)
function blobDeDataUrl(url) {
  const [cab, dados] = url.split(',')
  const bin = atob(dados), b = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i)
  return new Blob([b], { type: cab.slice(5, cab.indexOf(';')) })
}
// foto vinda de um arquivo de skin: confere os bytes e redesenha (mesmos limites da foto de fundo)
async function fotoDaSkinImportada(url) {
  const bruto = blobDeDataUrl(url)
  const tipo = await tipoReal(bruto)
  if (!TIPOS.includes(tipo)) throw new Error('tipo')
  return reduzir(bruto, tipo)
}
$('nomeTemaNovo').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('btSalvarTema').click() } })
$('arqSkin').addEventListener('change', async e => {
  const arq = e.target.files[0]
  e.target.value = ''
  if (!arq) return
  if (arq.size > MAX_SKIN_BYTES) return aviso('Esse arquivo é grande demais para ser uma skin (o máximo é 4 MB, já contando a foto).', 'erro')
  let o
  try { o = JSON.parse((await arq.text()).replace(/^\uFEFF/, '')) } // Bloco de Notas às vezes põe BOM no começo
  catch { return aviso('Não consegui ler a skin: o texto tem algum erro (aspas, vírgula sobrando ou chave faltando). Veja o tutorial na pasta Skins, ao lado do nexo.exe.', 'erro') }
  const v = validarSkin(o)
  if (v.erro) return aviso(v.erro, 'erro')
  let foto = null
  if (v.skin.fotoUrl) {
    try { foto = await fotoDaSkinImportada(v.skin.fotoUrl) } catch { v.ignorados.push('foto') }
  }
  const ign = v.ignorados.length ? ` Ignorei o que estava errado: ${v.ignorados.slice(0, 6).join(', ')}${v.ignorados.length > 6 ? '…' : ''}.` : ''
  guardarNaLista(v.skin, `Skin "${v.skin.nome}" importada e aplicada.${ign}`, foto)
})
function nomeArquivo(nome) { return 'skin-' + (nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'minha') }
async function exportarTema(id) {
  const m = meusTemas.find(x => x.id === id)
  if (!m) return
  const { id: _id, temFoto, ...resto } = m
  const obj = { formato: 'nexo-skin', versao: 1, ...resto }
  if (!obj.autor) delete obj.autor
  if (!obj.descricao) delete obj.descricao
  if (temFoto) {
    try {
      const b = await idb('readonly', s => s.get('skin:' + id))
      if (b instanceof Blob) obj.foto = await paraDataUrl(b)
    } catch {}
  }
  if (!obj.foto) delete obj.fotoAjuste
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }))
  a.download = nomeArquivo(m.nome) + '.json'
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  aviso(`Tema "${m.nome}" exportado: o arquivo ${a.download} foi para a pasta Downloads.`, 'ok')
}
let apagarPendente = null // apagar pede um segundo clique
document.addEventListener('click', e => {
  const ex = e.target.closest('[data-exportar-tema]')
  if (ex) return exportarTema(ex.dataset.exportarTema)
  const ap = e.target.closest('[data-apagar-tema]')
  if (!ap) return
  const id = ap.dataset.apagarTema
  if (apagarPendente !== id) {
    apagarPendente = id
    ap.textContent = 'Apagar?'; ap.classList.add('confirmar'); ap.title = 'Clique de novo para apagar'
    setTimeout(() => { if (apagarPendente === id) { apagarPendente = null; renderTemas() } }, 4000)
    return
  }
  apagarPendente = null
  const m = meusTemas.find(x => x.id === id)
  meusTemas = meusTemas.filter(x => x.id !== id)
  guardarMeus()
  idb('readwrite', s => s.delete('skin:' + id)).catch(() => {})
  if (temaAtual() === 'meu:' + id) aplicarTemaPronto(m ? m.base : 'escuro'); else renderTemas()
  if (m) aviso(`Tema "${m.nome}" apagado.`, 'ok')
})

// ---------- 2b. Ícone raiz (troca o ícone da aba/janela) ----------
// só '1' liga; qualquer outro valor salvo (corrompido/antigo) conta como desligado
const iconeRaizLigado = () => lerPref('iconeRaiz', '0') === '1'
function aplicarIconeRaiz() {
  const raiz = iconeRaizLigado()
  $('iconeJanela').setAttribute('href', raiz ? 'icone-raiz.ico?v=3' : 'icone.ico?v=3')
  $('usarIconeRaiz').checked = raiz
}
$('usarIconeRaiz').addEventListener('change', e => {
  salvarPref('iconeRaiz', e.target.checked ? '1' : '0')
  aplicarIconeRaiz()
  // O Windows/Edge guarda o ícone da janela: o app fecha a janelinha, limpa esse cache e abre de novo.
  aviso('Trocando o ícone: a janela vai fechar e abrir de novo...', 'ok')
  Promise.resolve().then(() => api.post('/api/janela/reabrir', {})).catch(() => {})
})
aplicarIconeRaiz()
// pedido 19/12: ícone nítido na barra de tarefas (o app põe o .ico no tamanho certo na janela)
if (new URLSearchParams(location.search).get('mock') !== '1') {
  Promise.resolve().then(() => api.post('/api/janela/icone', { raiz: iconeRaizLigado() })).catch(() => {})
}

// (2c. Logs e "iniciar com o Windows": janelaClient.js)

// ---------- 3. Foto de fundo (local) ----------
const MAX_ARQ = 20 * 1024 * 1024 // 20 MB do arquivo original
const MAX_LADO = 1920
const TIPOS = ['image/png', 'image/jpeg', 'image/webp']
// (LIMITES_FUNDO e validarFundoCfg ficam na seção 2a: as skins também usam)
let fundoCfg = validarFundoCfg(lerJSON('fundoCfg', {}))
let fundoBlobAtual = null // foto que está na tela agora (da skin ou a sua)
let fundoVez = 0 // troca de tema rápida: só a última leitura vale
// a skin de "Meus temas" em uso tem foto própria? Então ela manda (a sua foto continua guardada e volta depois)
const fotoDaSkin = () => !!(pessoal && pessoal.temFoto)
const cfgAtiva = () => fotoDaSkin() ? cfgDeAjuste(pessoal.fotoAjuste || {}) : fundoCfg
function infoFundo() {
  if (!fundoBlobAtual) return 'PNG, JPG ou WebP, até 20 MB.'
  const kb = Math.round(fundoBlobAtual.size / 1024)
  return fotoDaSkin() ? `Foto da skin "${pessoal.nome}" (${kb} KB). Trocar ou remover aqui muda só essa skin.` : `Foto salva neste computador (${kb} KB).`
}
async function atualizarFundo() {
  const vez = ++fundoVez
  let b = null
  try { b = await idb('readonly', s => s.get(fotoDaSkin() ? 'skin:' + pessoal.id : 'imagem')) } catch {}
  if (vez !== fundoVez) return
  await mostrarFundo(b instanceof Blob ? b : null)
  $('fundoInfo').textContent = infoFundo()
}

function bancoFundo() {
  return new Promise((ok, falha) => {
    const r = indexedDB.open('nexo', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('fundo')
    r.onsuccess = () => ok(r.result)
    r.onerror = () => falha(r.error)
  })
}
async function idb(modo, fn) {
  await window.fundoMigrado // foto de fundo guardada com o nome antigo (migrar.js)
  const db = await bancoFundo()
  return new Promise((ok, falha) => {
    const tx = db.transaction('fundo', modo)
    const req = fn(tx.objectStore('fundo'))
    tx.oncomplete = () => { ok(req?.result); db.close() }
    tx.onerror = () => { falha(tx.error); db.close() }
  })
}
// confere os primeiros bytes (não confia só na extensão/tipo informado)
async function tipoReal(arq) {
  const b = new Uint8Array(await arq.slice(0, 12).arrayBuffer())
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp'
  return ''
}
// largura x altura lidas do cabeçalho, sem decodificar (uma foto pequena em MB pode ter 30000x30000 px e travar a aba)
async function tamanhoCabecalho(arq, tipo) {
  const b = new Uint8Array(await arq.slice(0, 512 * 1024).arrayBuffer())
  const be16 = i => (b[i] << 8) | b[i + 1], le16 = i => b[i] | (b[i + 1] << 8), le24 = i => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
  if (tipo === 'image/png' && b.length >= 24) return { w: be16(16) * 65536 + be16(18), h: be16(20) * 65536 + be16(22) }
  if (tipo === 'image/webp' && b.length >= 30) {
    const fourcc = String.fromCharCode(b[12], b[13], b[14], b[15])
    if (fourcc === 'VP8X') return { w: le24(24) + 1, h: le24(27) + 1 }
    if (fourcc === 'VP8L') { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 } }
    if (fourcc === 'VP8 ') return { w: le16(26) & 0x3fff, h: le16(28) & 0x3fff }
    return null
  }
  if (tipo === 'image/jpeg') {
    let i = 2
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue }
      const m = b[i + 1]
      if (m === 0xff) { i++; continue }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue }
      // SOF0..SOF15, exceto DHT (C4), JPG (C8) e DAC (CC)
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: be16(i + 5), w: be16(i + 7) }
      if (m === 0xda || m === 0xd9) break
      i += 2 + be16(i + 2)
    }
    return null
  }
  return null
}
async function reduzir(arq, tipo) {
  const tam = await tamanhoCabecalho(arq, tipo)
  if (!tam || !tam.w || !tam.h) throw new Error('ilegivel')
  if (tam.w * tam.h > 60e6) throw new Error('grande') // recusa ANTES de decodificar
  const bmp = await createImageBitmap(arq)
  if (bmp.width * bmp.height > 60e6) { bmp.close(); throw new Error('grande') } // segunda conferência
  const esc_ = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * esc_); c.height = Math.round(bmp.height * esc_)
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  const blob = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.85))
  return blob && blob.type === 'image/webp' ? blob : await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85))
}
function paraDataUrl(blob) {
  return new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => falha(r.error); r.readAsDataURL(blob) })
}
async function mostrarFundo(blob) {
  const el = $('fundoImg')
  fundoBlobAtual = blob || null
  if (!blob) {
    el.hidden = true; el.style.backgroundImage = ''
    document.body.classList.remove('comFundo', 'paineisTransp')
    $('btRemoverFundo').disabled = true; $('fundoAjustes').hidden = true
    return
  }
  const url = await paraDataUrl(blob)
  if (!/^data:image\/(webp|jpeg|png);base64,/.test(url)) return // só imagem, nunca outro tipo
  el.style.backgroundImage = `url("${url}")`
  el.hidden = false
  document.body.classList.add('comFundo')
  $('btRemoverFundo').disabled = false; $('fundoAjustes').hidden = false
  ajustarFundo()
}
function ajustarFundo() {
  const el = $('fundoImg'), c = cfgAtiva()
  el.style.backgroundPosition = `${c.x}% ${c.y}%`
  el.style.backgroundSize = c.zoom > 100 ? `${c.zoom}%` : 'cover'
  el.style.setProperty('--escurecer', String(c.escuro / 100))
  el.style.setProperty('--desfoque', c.blur + 'px')
  // painéis transparentes: 0 = do jeito do tema; 80 = quase só a foto (fica no mínimo 8% de painel)
  document.body.classList.toggle('paineisTransp', c.transp > 0 && !!fundoBlobAtual)
  document.body.style.setProperty('--paineis-alfa', Math.max(8, 88 - c.transp) + '%')
  for (const [id, k] of CONTROLES_FUNDO) $(id).value = c[k]
}
const CONTROLES_FUNDO = [['fundoX', 'x'], ['fundoY', 'y'], ['fundoZoom', 'zoom'], ['fundoEscuro', 'escuro'], ['fundoBlur', 'blur'], ['fundoTransp', 'transp']]
for (const [id, k] of CONTROLES_FUNDO) {
  $(id).addEventListener('input', e => {
    const novo = validarFundoCfg({ ...cfgAtiva(), [k]: e.target.value })
    if (fotoDaSkin()) { pessoal.fotoAjuste = ajusteDeCfg(novo); guardarMeus() } // ajusta a foto da skin
    else { fundoCfg = novo; salvarPref('fundoCfg', JSON.stringify(fundoCfg)) }
    ajustarFundo()
  })
}
$('arqFundo').addEventListener('change', async e => {
  const arq = e.target.files[0]
  e.target.value = ''
  if (!arq) return
  if (arq.size > MAX_ARQ) return aviso(`Essa foto tem ${(arq.size / 1048576).toFixed(0)} MB. O máximo é 20 MB: escolha outra ou diminua ela antes.`, 'erro')
  const tipo = await tipoReal(arq)
  if (!TIPOS.includes(tipo)) return aviso('Esse arquivo não é uma foto PNG, JPG ou WebP. Escolha outra imagem.', 'erro')
  $('fundoInfo').textContent = 'Preparando a foto…'
  try {
    const blob = await reduzir(arq, tipo)
    const daSkin = fotoDaSkin()
    await idb('readwrite', s => s.put(blob, daSkin ? 'skin:' + pessoal.id : 'imagem'))
    fundoVez++ // uma leitura antiga em andamento não deve trocar esta foto
    await mostrarFundo(blob)
    $('fundoInfo').textContent = infoFundo()
    aviso(daSkin ? `Foto da skin "${pessoal.nome}" trocada.` : 'Fundo trocado. Ajuste posição, escurecimento e desfoque logo abaixo.', 'ok')
  } catch (err) {
    $('fundoInfo').textContent = 'PNG, JPG ou WebP, até 20 MB.'
    aviso(err && err.message === 'grande' ? 'Essa foto é grande demais para usar de fundo. Escolha uma menor.' : 'Não consegui abrir essa foto. Tente outra imagem.', 'erro')
  }
})
$('btRemoverFundo').addEventListener('click', async () => {
  if (fotoDaSkin()) {
    const m = pessoal
    try { await idb('readwrite', s => s.delete('skin:' + m.id)) } catch {}
    delete m.temFoto; delete m.fotoAjuste; guardarMeus()
    await atualizarFundo() // a sua foto (se tiver) volta
    return aviso(`Foto tirada da skin "${m.nome}".`, 'ok')
  }
  try { await idb('readwrite', s => s.delete('imagem')) } catch {}
  fundoVez++
  await mostrarFundo(null)
  $('fundoInfo').textContent = infoFundo()
  aviso('Fundo removido.', 'ok')
})

// ao abrir: tema, cores, fundo (da skin ou o seu) e efeitos salvos
aplicarTemaPronto(temaAtual(), false)

// ---------- visual 1: menu da engrenagem ----------
if ($('menuConfig')) {
function menuConfig(abrir) {
  const m = $('menuConfig')
  m.hidden = !abrir
  $('btAparencia').setAttribute('aria-expanded', abrir ? 'true' : 'false')
  if (!abrir) return
  // centralizado no ⚙; se a janela for estreita, empurra só o necessário para caber na tela
  m.style.setProperty('--menu-desvio', '0px')
  const r = m.getBoundingClientRect(), folga = 8
  const desvio = r.left < folga ? folga - r.left : r.right > innerWidth - folga ? innerWidth - folga - r.right : 0
  m.style.setProperty('--menu-desvio', desvio + 'px')
}
$('btAparencia').addEventListener('click', () => menuConfig($('menuConfig').hidden))
// qualquer clique fora da engrenagem fecha o menu (clicar num botão do menu abre a janela e fecha o menu)
document.addEventListener('click', e => { if (!e.target.closest('#btAparencia')) menuConfig(false) })
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('menuConfig').hidden) { menuConfig(false); $('btAparencia').focus() }
})
}
