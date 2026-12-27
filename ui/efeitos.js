// Efeitos animados nativos para as skins importadas (pedido 20/12).
// A skin só escolhe da lista abaixo e ajusta cor, quantidade, velocidade e tamanho: nada de código vindo do arquivo.
// Tudo é desenhado num <canvas> atrás dos painéis (z-index -1, sem clique). Para quando:
// "Efeitos animados" está desligado, o Windows pede "reduzir movimento" ou a janela está escondida.
'use strict'
window.EfeitosSkin = (() => {
  // cor padrão de cada efeito (null = várias cores)
  const TIPOS = {
    neve: '#ffffff', chuva: '#9ec9ff', estrelas: '#fff6d5', vagalumes: '#d8ff6a', bolhas: '#9fe8ff',
    folhas: '#e0892b', petalas: '#ffb7d0', brasas: '#ff8a3d', confete: null, poeira: '#e8dcc0',
    meteoros: '#ffffff', coracoes: '#ff5d8f', aurora: '#5fffb0', fumaca: '#c8c8d0',
    raios: '#bfe3ff', fogos: null, codigo: '#3dff7a',
  }
  const CONFETE = ['#ff5d6c', '#ffd23f', '#3ccf9b', '#7fb8ff', '#ff8cf0', '#ffffff']
  // quantas partículas com "quantidade": 50 numa janela de 1280x720
  const BASE = { neve: 90, chuva: 110, estrelas: 90, vagalumes: 28, bolhas: 30, folhas: 26, petalas: 34, brasas: 50, confete: 60, poeira: 70, meteoros: 3, coracoes: 18, aurora: 3, fumaca: 14, raios: 2, fogos: 3, codigo: 40 }
  const MAX_PARTICULAS = 260
  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)')

  let cv = null, ctx = null, w = 0, h = 0, dpr = 1
  let lista = [], grupos = [], raf = 0, ultimo = 0, t = 0
  const brilhos = new Map() // cor -> sprite com brilho (desenhar degradê por partícula pesaria)

  const rnd = (a, b) => a + Math.random() * (b - a)
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`
  function brilho(cor) {
    let s = brilhos.get(cor)
    if (s) return s
    s = document.createElement('canvas'); s.width = s.height = 64
    const c = s.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, rgba(cor, 1)); g.addColorStop(0.25, rgba(cor, 0.6)); g.addColorStop(1, rgba(cor, 0))
    c.fillStyle = g; c.fillRect(0, 0, 64, 64)
    brilhos.set(cor, s)
    return s
  }

  // ---------- cada efeito: nascer (n) e desenhar um passo (p) ----------
  // e = { tipo, cor, q (0..2), v (0..2), s (0..2) }; o = partícula; dt em segundos
  const EF = {
    neve: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? rnd(-20, -5) : rnd(0, h), r: rnd(1, 3) * e.s, vy: rnd(18, 55), f: rnd(0, 6), al: rnd(0.45, 0.9) }),
      p: (e, o, dt) => {
        o.y += o.vy * e.v * dt; o.x += Math.sin(t * 0.8 + o.f) * 18 * dt
        ctx.globalAlpha = o.al; ctx.fillStyle = e.cor
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.283); ctx.fill()
        return o.y < h + 10
      },
    },
    chuva: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(-50, w), y: topo ? rnd(-60, -10) : rnd(0, h), c: rnd(10, 22) * e.s, vy: rnd(420, 700), al: rnd(0.2, 0.45) }),
      p: (e, o, dt) => {
        const vy = o.vy * e.v, vx = vy * 0.12
        o.y += vy * dt; o.x += vx * dt
        ctx.globalAlpha = o.al; ctx.strokeStyle = e.cor; ctx.lineWidth = Math.max(1, e.s)
        ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x - o.c * 0.12, o.y - o.c); ctx.stroke()
        return o.y < h + 30
      },
    },
    estrelas: {
      n: (e, o) => Object.assign(o, { x: rnd(0, w), y: rnd(0, h), r: rnd(0.6, 1.8) * e.s, f: rnd(0, 6), vel: rnd(0.6, 2) }),
      p: (e, o) => {
        const a = 0.25 + 0.75 * Math.abs(Math.sin(t * o.vel * e.v + o.f))
        ctx.globalAlpha = a; ctx.fillStyle = e.cor
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.283); ctx.fill()
        if (o.r > 1.4 * e.s) { const b = o.r * 6; ctx.drawImage(brilho(e.cor), o.x - b / 2, o.y - b / 2, b, b) }
        return true
      },
    },
    vagalumes: {
      n: (e, o) => Object.assign(o, { x: rnd(0, w), y: rnd(h * 0.2, h), vx: rnd(-15, 15), vy: rnd(-15, 15), f: rnd(0, 6), r: rnd(10, 20) * e.s }),
      p: (e, o, dt) => {
        o.vx += rnd(-30, 30) * dt; o.vy += rnd(-30, 30) * dt
        o.vx = Math.max(-25, Math.min(25, o.vx)); o.vy = Math.max(-25, Math.min(25, o.vy))
        o.x += o.vx * e.v * dt; o.y += o.vy * e.v * dt
        if (o.x < -20) o.x = w + 20; if (o.x > w + 20) o.x = -20
        if (o.y < -20) o.y = h + 20; if (o.y > h + 20) o.y = -20
        ctx.globalAlpha = 0.15 + 0.85 * Math.max(0, Math.sin(t * 1.5 + o.f))
        ctx.drawImage(brilho(e.cor), o.x - o.r, o.y - o.r, o.r * 2, o.r * 2)
        return true
      },
    },
    bolhas: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? h + rnd(10, 40) : rnd(0, h), r: rnd(3, 11) * e.s, vy: rnd(20, 55), f: rnd(0, 6) }),
      p: (e, o, dt) => {
        o.y -= o.vy * e.v * dt; o.x += Math.sin(t * 1.6 + o.f) * 14 * dt
        ctx.globalAlpha = 0.5; ctx.strokeStyle = e.cor; ctx.lineWidth = 1.2
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.283); ctx.stroke()
        ctx.globalAlpha = 0.35; ctx.fillStyle = e.cor
        ctx.beginPath(); ctx.arc(o.x - o.r * 0.35, o.y - o.r * 0.35, o.r * 0.22, 0, 6.283); ctx.fill()
        return o.y > -20
      },
    },
    folhas: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? rnd(-30, -10) : rnd(0, h), r: rnd(5, 9) * e.s, vy: rnd(25, 60), a: rnd(0, 6.283), va: rnd(-2, 2), f: rnd(0, 6), tom: rnd(-0.25, 0.25) }),
      p: (e, o, dt) => desenharFolha(e, o, dt, 0.5),
    },
    petalas: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? rnd(-30, -10) : rnd(0, h), r: rnd(3, 6) * e.s, vy: rnd(20, 45), a: rnd(0, 6.283), va: rnd(-3, 3), f: rnd(0, 6), tom: rnd(-0.15, 0.15) }),
      p: (e, o, dt) => desenharFolha(e, o, dt, 0.65),
    },
    brasas: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? h + rnd(5, 30) : rnd(h * 0.3, h), r: rnd(4, 9) * e.s, vy: rnd(35, 90), vx: rnd(-12, 12), f: rnd(0, 6), vida: rnd(0.5, 1) }),
      p: (e, o, dt) => {
        o.y -= o.vy * e.v * dt; o.x += (o.vx + Math.sin(t * 3 + o.f) * 10) * dt
        o.vida -= dt * 0.12 * e.v
        ctx.globalAlpha = Math.max(0, Math.min(1, o.vida)) * (0.6 + 0.4 * Math.sin(t * 12 + o.f))
        ctx.drawImage(brilho(e.cor), o.x - o.r, o.y - o.r, o.r * 2, o.r * 2)
        return o.y > -20 && o.vida > 0
      },
    },
    confete: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? rnd(-30, -10) : rnd(0, h), lw: rnd(4, 8) * e.s, lh: rnd(2, 4) * e.s, vy: rnd(40, 90), a: rnd(0, 6.283), va: rnd(-5, 5), f: rnd(0, 6), c: e.cor || CONFETE[Math.floor(Math.random() * CONFETE.length)] }),
      p: (e, o, dt) => {
        o.y += o.vy * e.v * dt; o.x += Math.sin(t * 2 + o.f) * 25 * dt; o.a += o.va * dt
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a); ctx.scale(1, Math.cos(t * 4 + o.f))
        ctx.globalAlpha = 0.9; ctx.fillStyle = o.c; ctx.fillRect(-o.lw / 2, -o.lh / 2, o.lw, o.lh)
        ctx.restore()
        return o.y < h + 20
      },
    },
    poeira: {
      n: (e, o) => Object.assign(o, { x: rnd(0, w), y: rnd(0, h), r: rnd(0.6, 1.6) * e.s, vx: rnd(-8, 8), vy: rnd(-6, 6), f: rnd(0, 6) }),
      p: (e, o, dt) => {
        o.x += o.vx * e.v * dt; o.y += o.vy * e.v * dt
        if (o.x < -5) o.x = w + 5; if (o.x > w + 5) o.x = -5
        if (o.y < -5) o.y = h + 5; if (o.y > h + 5) o.y = -5
        ctx.globalAlpha = 0.15 + 0.35 * Math.abs(Math.sin(t * 0.5 + o.f)); ctx.fillStyle = e.cor
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.283); ctx.fill()
        return true
      },
    },
    meteoros: {
      // cada "partícula" espera um tempo, cruza a tela e volta a esperar
      n: (e, o) => Object.assign(o, { espera: rnd(0.5, 6) / Math.max(0.3, e.q), x: rnd(w * 0.1, w * 1.1), y: rnd(-40, h * 0.4), vel: rnd(650, 1000), c: rnd(80, 160) * e.s }),
      p: (e, o, dt) => {
        if (o.espera > 0) { o.espera -= dt; return true }
        o.x -= o.vel * e.v * dt * 0.8; o.y += o.vel * e.v * dt * 0.45
        const tx = o.x + o.c * 0.8, ty = o.y - o.c * 0.45
        const g = ctx.createLinearGradient(o.x, o.y, tx, ty)
        g.addColorStop(0, rgba(e.cor, 0.95)); g.addColorStop(1, rgba(e.cor, 0))
        ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 2 * Math.max(0.6, e.s)
        ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(tx, ty); ctx.stroke()
        ctx.drawImage(brilho(e.cor), o.x - 6, o.y - 6, 12, 12)
        return o.x > -o.c && o.y < h + o.c
      },
    },
    coracoes: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? h + rnd(10, 40) : rnd(0, h), r: rnd(5, 10) * e.s, vy: rnd(18, 40), f: rnd(0, 6) }),
      p: (e, o, dt) => {
        o.y -= o.vy * e.v * dt; o.x += Math.sin(t * 1.2 + o.f) * 12 * dt
        ctx.globalAlpha = Math.max(0, Math.min(0.8, o.y / h)); ctx.fillStyle = e.cor
        const r = o.r
        ctx.beginPath(); ctx.moveTo(o.x, o.y + r * 0.9)
        ctx.bezierCurveTo(o.x - r * 1.6, o.y - r * 0.2, o.x - r * 0.6, o.y - r * 1.3, o.x, o.y - r * 0.4)
        ctx.bezierCurveTo(o.x + r * 0.6, o.y - r * 1.3, o.x + r * 1.6, o.y - r * 0.2, o.x, o.y + r * 0.9)
        ctx.fill()
        return o.y > -20
      },
    },
    aurora: {
      // faixas de luz ondulando no alto da tela
      n: (e, o) => Object.assign(o, { i: rnd(0, 6), alt: rnd(0.08, 0.3), larg: rnd(40, 110) * e.s, amp: rnd(15, 45), k: rnd(0.002, 0.006) }),
      p: (e, o) => {
        const base = h * o.alt, fase = t * 0.35 * e.v + o.i
        const g = ctx.createLinearGradient(0, base - o.amp, 0, base + o.larg + o.amp)
        g.addColorStop(0, rgba(e.cor, 0)); g.addColorStop(0.35, rgba(e.cor, 0.16)); g.addColorStop(1, rgba(e.cor, 0))
        ctx.globalAlpha = 1; ctx.fillStyle = g
        ctx.beginPath()
        for (let x = 0; x <= w + 40; x += 40) { const y = base + Math.sin(x * o.k + fase) * o.amp; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
        for (let x = w + 40; x >= 0; x -= 40) ctx.lineTo(x, base + o.larg + Math.sin(x * o.k + fase + 0.8) * o.amp)
        ctx.closePath(); ctx.fill()
        return true
      },
    },
    fumaca: {
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? h + rnd(40, 120) : rnd(h * 0.3, h), r: rnd(60, 140) * e.s, vy: rnd(8, 20), vx: rnd(-6, 6), f: rnd(0, 6) }),
      p: (e, o, dt) => {
        o.y -= o.vy * e.v * dt; o.x += (o.vx + Math.sin(t * 0.3 + o.f) * 6) * dt
        ctx.globalAlpha = 0.12 * Math.max(0, Math.min(1, o.y / h + 0.2))
        ctx.drawImage(brilho(e.cor), o.x - o.r, o.y - o.r, o.r * 2, o.r * 2)
        return o.y > -o.r
      },
    },
    raios: {
      // um raio de vez em quando: espera, pisca por um instante e volta a esperar
      n: (e, o) => {
        let x = rnd(w * 0.05, w * 0.95), y = 0
        const pontos = [[x, y]]
        while (y < h * rnd(0.45, 0.85)) { x += rnd(-30, 30); y += rnd(18, 45); pontos.push([x, y]) }
        return Object.assign(o, { espera: rnd(1.5, 7) / Math.max(0.3, e.q), vida: 0.28, pontos })
      },
      p: (e, o, dt) => {
        if (o.espera > 0) { o.espera -= dt; return true }
        o.vida -= dt * Math.max(0.5, e.v)
        ctx.globalAlpha = Math.max(0, o.vida / 0.28) * 0.85
        ctx.strokeStyle = e.cor; ctx.lineWidth = 2 * Math.max(0.6, e.s)
        ctx.beginPath(); o.pontos.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke()
        return o.vida > 0
      },
    },
    fogos: {
      // cada "partícula" é uma explosão: espera, abre em círculo e cai um pouco
      n: (e, o) => Object.assign(o, { espera: rnd(0.3, 4) / Math.max(0.3, e.q), x: rnd(w * 0.1, w * 0.9), y: rnd(h * 0.1, h * 0.55), idade: 0, c: e.cor || CONFETE[Math.floor(Math.random() * CONFETE.length)], vel: rnd(60, 120) * e.s }),
      p: (e, o, dt) => {
        if (o.espera > 0) { o.espera -= dt; return true }
        o.idade += dt * Math.max(0.3, e.v)
        const raio = o.vel * (1 - Math.exp(-o.idade * 2.5)), queda = 25 * o.idade * o.idade, b = 9 * Math.max(0.6, e.s)
        ctx.globalAlpha = Math.max(0, 1 - o.idade / 1.6)
        for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; ctx.drawImage(brilho(o.c), o.x + Math.cos(a) * raio - b / 2, o.y + Math.sin(a) * raio + queda - b / 2, b, b) }
        return o.idade < 1.6
      },
    },
    codigo: {
      // letras descendo em colunas, com rastro que some
      n: (e, o, topo) => Object.assign(o, { x: rnd(0, w), y: topo ? rnd(-200, -20) : rnd(-100, h), vy: rnd(60, 170), tam: rnd(11, 15) * e.s, letras: Array.from({ length: 9 }, () => String.fromCharCode(0x30a0 + Math.floor(rnd(0, 96)))) }),
      p: (e, o, dt) => {
        o.y += o.vy * e.v * dt
        ctx.font = o.tam + 'px monospace'; ctx.fillStyle = e.cor
        for (let i = 0; i < o.letras.length; i++) { ctx.globalAlpha = 0.55 * (1 - i / o.letras.length); ctx.fillText(o.letras[i], o.x, o.y - i * o.tam) }
        return o.y - o.letras.length * o.tam < h
      },
    },
  }
  function desenharFolha(e, o, dt, magro) {
    o.y += o.vy * e.v * dt; o.x += Math.sin(t * 0.9 + o.f) * 30 * dt; o.a += o.va * dt
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a)
    ctx.globalAlpha = 0.85; ctx.fillStyle = o.tom > 0 ? misturar(e.cor, '#ffffff', o.tom) : misturar(e.cor, '#000000', -o.tom)
    ctx.beginPath(); ctx.ellipse(0, 0, o.r, o.r * magro, 0, 0, 6.283); ctx.fill()
    ctx.restore()
    return o.y < h + 20
  }
  function misturar(a, b, p) {
    const x = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), y = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16))
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * p).toString(16).padStart(2, '0')).join('')
  }

  // ---------- motor ----------
  function podeAnimar() {
    if (document.body.classList.contains('emJogo')) return false // em partida o PC é do jogo
    return lista.length > 0 && !document.body.classList.contains('semEfeitos') && !movimentoReduzido.matches
  }
  function medir() {
    if (!cv) return
    dpr = Math.min(2, window.devicePixelRatio || 1)
    w = innerWidth; h = innerHeight
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  function criarGrupos() {
    const area = Math.max(0.4, Math.min(2.5, (w * h) / (1280 * 720)))
    let total = 0
    grupos = lista.map(x => {
      const e = { tipo: x.tipo, cor: x.cor || TIPOS[x.tipo], q: (x.quantidade ?? 50) / 50, v: (x.velocidade ?? 50) / 50, s: (x.tamanho ?? 50) / 50 }
      const fixo = ['meteoros', 'aurora', 'raios', 'fogos'].includes(x.tipo)
      let n = fixo ? Math.max(1, Math.round(BASE[x.tipo] * Math.max(0.4, e.q))) : Math.round(BASE[x.tipo] * e.q * area)
      n = Math.max(1, Math.min(n, MAX_PARTICULAS - total)); total += n
      const ps = []
      for (let i = 0; i < n; i++) ps.push(EF[x.tipo].n(e, {}, false))
      return { e, ps }
    })
  }
  function passo(agora) {
    raf = requestAnimationFrame(passo)
    if (agora - ultimo < 22) return // ~45 quadros por segundo bastam e poupam o PC
    const dt = Math.min(0.05, (agora - ultimo) / 1000)
    ultimo = agora; t += dt
    ctx.clearRect(0, 0, w, h)
    for (const { e, ps } of grupos) {
      for (let i = 0; i < ps.length; i++) if (!EF[e.tipo].p(e, ps[i], dt)) EF[e.tipo].n(e, ps[i], true)
    }
    ctx.globalAlpha = 1
  }
  function parar() {
    cancelAnimationFrame(raf); raf = 0
    if (cv) { cv.hidden = true; ctx.clearRect(0, 0, w, h) }
  }
  function reiniciar() {
    parar()
    if (!podeAnimar()) return
    if (!cv) {
      cv = document.createElement('canvas')
      cv.className = 'efeitos-canvas'; cv.setAttribute('aria-hidden', 'true')
      const fundo = document.getElementById('fundoImg')
      if (fundo) fundo.after(cv); else document.body.prepend(cv)
      ctx = cv.getContext('2d')
      addEventListener('resize', () => { if (raf) { medir(); criarGrupos() } })
    }
    cv.hidden = false
    medir(); criarGrupos()
    ultimo = performance.now()
    raf = requestAnimationFrame(passo)
  }
  movimentoReduzido.addEventListener?.('change', reiniciar)

  return {
    TIPOS: Object.keys(TIPOS),
    // lista já validada pelo visual.js: [{ tipo, cor?, quantidade?, velocidade?, tamanho? }]
    ligar(efeitos) { lista = (Array.isArray(efeitos) ? efeitos : []).filter(x => x && Object.hasOwn(EF, x.tipo)); reiniciar() },
    atualizar: reiniciar,
  }
})()
