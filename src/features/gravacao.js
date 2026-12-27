// Gravação das partidas (aba Gravações da Nexora): a partida toda ou só os lances.
// O vídeo é do "nexo.exe gravar" (Gravador.cs); os lances vêm da porta oficial do jogo (Live Client Data).
// Desligado por padrão. Nada é enviado: fica na pasta Vídeos\Nexora deste PC, sem nomes de jogadores.
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { ajudante } from './cartasNoJogo.js'
import { ErroUsuario } from './acoes.js'

export const ANTES = 15, DEPOIS = 6 // segundos guardados em volta de cada lance
const NOMES = { abate: 'Abate', morte: 'Morte', assistencia: 'Assistência', multi: 'Multiabate', objetivo: 'Objetivo' }

const ler = (caminho) => new Promise((ok) => {
  const q = https.get({ host: '127.0.0.1', port: 2999, path: caminho, rejectUnauthorized: false, timeout: 1500 }, (r) => {
    let s = ''
    r.on('data', (c) => { if (s.length < 500000) s += c })
    r.on('end', () => { try { ok(r.statusCode === 200 ? JSON.parse(s) : null) } catch { ok(null) } })
  })
  q.on('error', () => ok(null))
  q.on('timeout', () => q.destroy())
})

// Um evento do jogo -> o que ele é para você ('' se não é seu).
export function lance(e, eu) {
  const sou = (n) => !!eu && String(n || '').split('#')[0].toLowerCase() === eu
  if (e?.EventName === 'ChampionKill') return sou(e.KillerName) ? 'abate' : sou(e.VictimName) ? 'morte' : (e.Assisters || []).some(sou) ? 'assistencia' : ''
  if (e?.EventName === 'Multikill') return sou(e.KillerName) ? 'multi' : ''
  if (['DragonKill', 'BaronKill', 'HeraldKill'].includes(e?.EventName)) return sou(e.KillerName) || (e.Assisters || []).some(sou) ? 'objetivo' : ''
  return ''
}

// Marcas (em segundos do vídeo) -> trechos; lances colados viram um trecho só.
export function trechos(marcas, antes = ANTES, depois = DEPOIS) {
  const r = []
  for (const m of [...marcas].sort((a, b) => a.t - b.t)) {
    const de = Math.max(0, m.t - antes), ate = m.t + depois, u = r.at(-1)
    if (u && de <= u.ate) { u.ate = Math.max(u.ate, ate); u.marcas.push(m) } else r.push({ de, ate, marcas: [m] })
  }
  return r
}

export const titulo = (marcas) => {
  const n = new Map()
  for (const m of marcas) n.set(m.tipo, (n.get(m.tipo) || 0) + 1)
  return [...n].map(([t, q]) => NOMES[t] + (q > 1 ? ` x${q}` : '')).join(' e ')
}

export function criarGravacao({ obterConfig, pasta, campeao = async () => '', registrar = () => {}, exe = ajudante, abrir = spawn, pedir = ler, cadaMs = 2000 }) {
  let g = null // gravação em andamento
  let cortando = 0, aviso = ''

  const salvar = (dir, dados) => fs.writeFileSync(path.join(dir, 'gravacao.json'), JSON.stringify(dados))
  const cortar = (programa, de, para, a, b) => new Promise((ok) => {
    const p = abrir(programa, ['cortar', de, para, a.toFixed(1), b.toFixed(1)], { stdio: 'ignore', windowsHide: true })
    p.on('error', () => ok(false))
    p.on('exit', (c) => ok(c === 0))
  })

  async function olhar() {
    const minha = g
    if (!minha || minha.ocupado) return
    minha.ocupado = true
    try {
      if (!minha.eu) {
        const nome = await pedir('/liveclientdata/activeplayername')
        if (typeof nome !== 'string') return
        minha.eu = nome.split('#')[0].toLowerCase()
      }
      const [jogo, eventos] = await Promise.all([pedir('/liveclientdata/gamestats'), pedir('/liveclientdata/eventdata')])
      if (!jogo || !eventos?.Events || !(jogo.gameTime > 0)) return
      for (const e of eventos.Events) {
        if (minha.vistos.has(e.EventID)) continue
        minha.vistos.add(e.EventID)
        const tipo = lance(e, minha.eu)
        // quando aconteceu no vídeo: agora, menos o tempo de jogo que passou desde o evento
        if (tipo) minha.marcas.push({ tipo, t: Math.max(0, Math.round(((Date.now() - minha.inicio) / 1000 - (jogo.gameTime - e.EventTime)) * 10) / 10) })
      }
    } finally { minha.ocupado = false }
  }

  function comecar() {
    const modo = obterConfig().gravar
    if (g || !['partida', 'destaques'].includes(modo)) return
    const programa = exe()
    if (!programa) { aviso = 'Gravar precisa do nexo.exe (a versão instalada).'; return }
    const id = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    const dir = path.join(pasta, id)
    try { fs.mkdirSync(dir, { recursive: true }) } catch (e) { aviso = 'Não consegui criar a pasta da gravação.'; return }
    const filho = abrir(programa, ['gravar', path.join(dir, 'partida.mp4')], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
    const minha = g = { id, dir, modo, programa, filho, inicio: Date.now(), marcas: [], vistos: new Set(), eu: '', campeao: '', erro: '' }
    aviso = ''
    filho.stderr?.on('data', (d) => { minha.erro = (minha.erro + d).slice(-200) })
    filho.stdin.on('error', () => {})
    minha.fim = new Promise((ok) => { filho.on('exit', (c) => ok(c)); filho.on('error', (e) => { minha.erro = e.message; ok(1) }) })
    campeao().then((n) => { minha.campeao = n || '' }, () => {})
    minha.timer = setInterval(() => olhar().catch(() => {}), cadaMs)
    minha.timer.unref?.()
    registrar(`gravacao: começou (${modo})`)
  }

  async function parar() {
    const minha = g
    if (!minha) return
    g = null
    clearInterval(minha.timer)
    cortando++
    try {
      try { minha.filho.stdin.end() } catch {}
      const codigo = await minha.fim
      const inteiro = path.join(minha.dir, 'partida.mp4')
      if (codigo !== 0 || !fs.existsSync(inteiro) || !fs.statSync(inteiro).size) {
        aviso = 'A gravação da última partida falhou.'
        registrar(`gravacao: falhou (${codigo}) ${minha.erro.trim()}`)
        return
      }
      const dados = { id: minha.id, quando: minha.inicio, campeao: minha.campeao, modo: minha.modo, duracao: Math.round((Date.now() - minha.inicio) / 1000), videos: [{ arquivo: 'partida.mp4', titulo: 'Partida toda', marcas: minha.marcas }] }
      salvar(minha.dir, dados)
      if (minha.modo !== 'destaques') return
      const videos = []
      for (const [i, t] of trechos(minha.marcas).entries()) {
        const arquivo = `lance-${String(i + 1).padStart(2, '0')}.mp4`
        if (!await cortar(minha.programa, inteiro, path.join(minha.dir, arquivo), t.de, t.ate)) { aviso = 'Não consegui cortar os lances: ficou a partida toda.'; return }
        videos.push({ arquivo, titulo: titulo(t.marcas), marcas: t.marcas.map((m) => ({ tipo: m.tipo, t: Math.round((m.t - t.de) * 10) / 10 })) })
      }
      if (!videos.length) { aviso = 'Nenhum lance na última partida: ficou a partida toda.'; return }
      salvar(minha.dir, { ...dados, videos })
      fs.rmSync(inteiro, { force: true }) // o vídeo inteiro que este app acabou de gravar; os lances ficam
    } finally { cortando-- }
  }

  const ID = /^[0-9]{4}(-[0-9]{2}){5}$/, ARQ = /^(partida|lance-[0-9]{2,3})\.mp4$/
  const dirDe = (id) => { if (!ID.test(String(id))) throw new ErroUsuario('Gravação inválida.'); return path.join(pasta, String(id)) }

  function lista() {
    let nomes = []
    try { nomes = fs.readdirSync(pasta).filter((n) => ID.test(n)).sort().reverse() } catch {}
    const itens = []
    for (const id of nomes.slice(0, 50)) {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(pasta, id, 'gravacao.json'), 'utf8'))
        const videos = d.videos.filter((v) => ARQ.test(v.arquivo) && fs.existsSync(path.join(pasta, id, v.arquivo)))
        if (videos.length) itens.push({ ...d, id, videos, mb: Math.round(videos.reduce((n, v) => n + fs.statSync(path.join(pasta, id, v.arquivo)).size, 0) / 1048576) })
      } catch { /* gravação em andamento ou incompleta */ }
    }
    return { itens, gravando: !!g, cortando: cortando > 0, aviso }
  }

  return {
    observar(tipo, d) {
      if (tipo !== 'fase' && !(tipo === 'conexao' && d?.status !== 'conectado')) return
      if (tipo === 'fase' && ['InProgress', 'Reconnect'].includes(d?.faseClient)) comecar()
      else if (g) parar().catch((e) => registrar('gravacao: ' + e.message))
    },
    lista, olhar, parar,
    arquivo(id, nome) { return ARQ.test(String(nome)) ? path.join(dirDe(id), String(nome)) : null },
    apagar({ id } = {}) {
      const dir = dirDe(id)
      if (g?.id === id) throw new ErroUsuario('Essa partida ainda está sendo gravada.')
      // só o que este app criou; se a pessoa guardou outra coisa na pasta, ela fica
      let nomes = []
      try { nomes = fs.readdirSync(dir) } catch {}
      for (const n of nomes) if (ARQ.test(n) || n === 'gravacao.json') fs.rmSync(path.join(dir, n), { force: true })
      try { fs.rmdirSync(dir) } catch {}
      return { ok: true }
    },
    pasta(id) { return id ? dirDe(id) : pasta },
  }
}
