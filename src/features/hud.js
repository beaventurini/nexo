// Placar pequeno por cima do jogo: objetivos, farm por minuto, ouro em itens, próxima habilidade e visão.
// Os dados vêm da porta oficial do próprio jogo (Live Client Data). O desenho é do "nexo.exe hud" (Hud.cs),
// que só aparece com o jogo em janela ou "sem bordas".
import https from 'node:https'
import { spawn } from 'node:child_process'
import { ajudante } from './cartasNoJogo.js'

// Tempos em segundos. Mudam de temporada para temporada: conferir no jogo.
export const TEMPOS = { dragao: 300, voltaDragao: 300, anciao: 360, barao: 1200, voltaBarao: 360, arauto: 900, fimArauto: 1185, voltaInibidor: 300 }
const relogio = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const ler = (caminho) => new Promise((ok) => {
  const q = https.get({ host: '127.0.0.1', port: 2999, path: caminho, rejectUnauthorized: false, timeout: 1500 }, (r) => {
    let s = ''
    r.on('data', (c) => { if (s.length < 500000) s += c })
    r.on('end', () => { try { ok(r.statusCode === 200 ? JSON.parse(s) : null) } catch { ok(null) } })
  })
  q.on('error', () => ok(null))
  q.on('timeout', () => q.destroy())
})

const virg = (v, c = 1) => v.toFixed(c).replace('.', ',')
const mil = (v) => virg(v / 1000) + ' mil'
const sinal = (v, texto) => (v >= 0 ? '+' : '−') + texto
const LADO = [['ORDER', /_T1_|_TOrder_/i], ['CHAOS', /_T2_|_TChaos_/i]]
const donoDe = (nome) => LADO.find(([, r]) => r.test(String(nome || '')))?.[0] || ''

// Quanto ouro falta para um item, descontando os componentes que já estão na mochila.
export function falta(id, itens, mochila) {
  const bolsa = [...mochila]
  const custo = (i, nivel) => {
    const n = bolsa.indexOf(i)
    if (n >= 0) { bolsa.splice(n, 1); return 0 }
    const x = itens.get(i)
    if (!x) return 0
    if (!x.de?.length || nivel > 4) return x.total
    const partes = x.de.reduce((s, p) => s + (itens.get(p)?.total || 0), 0)
    return x.total - partes + x.de.reduce((s, p) => s + custo(p, nivel + 1), 0)
  }
  return custo(id, 0)
}

// Monta as linhas do placar a partir do que o jogo informa.
// itens: id -> {nome, total, de}. build: {ordem, itens}. media: as suas médias recentes {farm, ouro, visao}.
export function linhas(jogo, config, itens, build, media) {
  const { gameData, activePlayer, allPlayers, events } = jogo || {}
  // no carregamento o jogo já responde, com o relógio parado em zero: ainda não há o que mostrar
  if (!gameData || !Array.isArray(allPlayers) || !(gameData.gameTime >= 5)) return []
  const t = gameData.gameTime, min = t / 60, r = []
  const eu = allPlayers.find((p) => [p.riotId, p.summonerName].includes(activePlayer?.riotId || activePlayer?.summonerName))
  const rift = gameData.gameMode === 'CLASSIC'
  const todos = (nome) => (events?.Events || []).filter((e) => e.EventName === nome)
  const outro = eu?.team === 'ORDER' ? 'CHAOS' : 'ORDER'

  if (config.hudObjetivos && rift) {
    const quando = (nome, primeiro, volta) => { const u = todos(nome).pop(); return (u ? u.EventTime + volta : primeiro) - t }
    const dragoes = todos('DragonKill')
    const time = (nome) => allPlayers.find((p) => [p.riotIdGameName, p.summonerName].includes(nome))?.team
    const anciao = dragoes.some((e) => e.DragonType === 'Elder') || ['ORDER', 'CHAOS'].some((lado) => dragoes.filter((e) => time(e.KillerName) === lado).length >= 4)
    const d = quando('DragonKill', TEMPOS.dragao, anciao ? TEMPOS.anciao : TEMPOS.voltaDragao)
    const b = quando('BaronKill', TEMPOS.barao, TEMPOS.voltaBarao)
    r.push(`${anciao ? 'Ancião' : 'Dragão'}  ${d > 0 ? relogio(d) : 'vivo'}`)
    if (!todos('HeraldKill').length && t < TEMPOS.fimArauto) r.push(`Arauto  ${t < TEMPOS.arauto ? relogio(TEMPOS.arauto - t) : 'vivo'}`)
    r.push(`Barão  ${b > 0 ? relogio(b) : 'vivo'}`)
    for (const e of todos('InhibKilled')) {
      const volta = e.EventTime + TEMPOS.voltaInibidor - t, dono = donoDe(e.InhibKilled)
      if (volta > 0 && dono) r.push(`Inibidor ${dono === eu?.team ? 'nosso' : 'deles'}  ${relogio(volta)}`)
    }
    if (eu) {
      const caidas = todos('TurretKilled').map((e) => donoDe(e.TurretKilled))
      r.push(`Torres  ${caidas.filter((x) => x === outro).length} x ${caidas.filter((x) => x === eu.team).length}`)
    }
  }

  const valor = (p) => (p.items || []).reduce((n, i) => n + (itens?.get(i.itemID)?.total || 0) * (i.count || 1), 0)
  if (config.hudOuro && eu && itens?.size) {
    const soma = (lado) => allPlayers.filter((p) => p.team === lado).reduce((n, p) => n + valor(p), 0)
    const nosso = soma(eu.team), deles = soma(outro)
    r.push(`Ouro em itens  ${mil(nosso)} x ${mil(deles)}`, `Diferença  ${sinal(nosso - deles, mil(Math.abs(nosso - deles)))}`)
  }

  // Seus números, comparados com a sua própria média recente.
  if (config.hudFarm && eu && t >= 90) {
    const contra = (agora, antes, casas) => (antes > 0 ? `  (${sinal(agora - antes, virg(Math.abs(agora - antes), casas))})` : '')
    const s = eu.scores || {}
    if (rift) {
      const farm = (s.creepScore || 0) / min, visao = (s.wardScore || 0) / min
      r.push(`Farm/min  ${virg(farm)}${contra(farm, media?.farm, 1)}`)
      if (itens?.size) { const ouro = (valor(eu) + (activePlayer.currentGold || 0)) / min; r.push(`Ouro/min  ~${Math.round(ouro)}${contra(ouro, media?.ouro, 0)}`) }
      r.push(`Visão/min  ${virg(visao, 2)}${contra(visao, media?.visao, 2)}`)
    }
    const doTime = allPlayers.filter((p) => p.team === eu.team).reduce((n, p) => n + (p.scores?.kills || 0), 0)
    if (doTime) r.push(`Participação  ${Math.round((((s.kills || 0) + (s.assists || 0)) / doTime) * 100)}%`)
    const rival = eu.position && allPlayers.find((p) => p.team === outro && p.position === eu.position)
    r.push(`Nível  ${activePlayer.level || eu.level || 0}${rival ? `  (${sinal((activePlayer.level || 0) - (rival.level || 0), String(Math.abs((activePlayer.level || 0) - (rival.level || 0))))})` : ''}`)
  }

  if (config.hudItem && eu && itens?.size && build?.itens?.length) {
    const mochila = (eu.items || []).map((i) => i.itemID)
    // bota é uma só: com qualquer bota pronta na mochila (mesmo diferente da sugerida), não sugere outra
    const calcado = mochila.some((i) => itens.get(i)?.bota && itens.get(i).total > 500)
    const proximo = build.itens.find((i) => itens.has(i) && !mochila.includes(i) && !(calcado && itens.get(i).bota))
    if (proximo) {
      const f = falta(proximo, itens, mochila) - (activePlayer.currentGold || 0)
      r.push(`Próximo: ${itens.get(proximo).nome}`, f > 0 ? `faltam ${Math.ceil(f)} de ouro` : 'já dá para comprar')
    }
  }
  if (config.hudHabilidade && build?.ordem?.length && activePlayer?.abilities) {
    const tenho = ['Q', 'W', 'E', 'R'].reduce((n, h) => n + (activePlayer.abilities[h]?.abilityLevel || 0), 0)
    if (tenho < Math.min(18, activePlayer.level || 0) && build.ordem[tenho]) r.push(`Suba o ${build.ordem[tenho]}`)
  }
  if (config.hudVisao && rift && eu && t >= 60 && !(eu.items || []).some((i) => [3330, 3340, 3363, 3364].includes(i.itemID))) r.push('Pegue a visão')
  return r
}

export function criarHud({ obterConfig, itens, build, media = async () => null, ler: pedir = ler, exe = ajudante, abrir = spawn, cadaMs = 1000 }) {
  let timer = null, filho = null, falhou = false, mapa = null, plano = null, minhaMedia = null, campeao = '', ocupado = false
  const desligar = () => { const f = filho; filho = null; try { f?.stdin.end() } catch {} }
  const ligado = () => { const c = obterConfig(); return c.hudObjetivos || c.hudFarm || c.hudOuro || c.hudHabilidade || c.hudVisao || c.hudItem }

  async function olhar() {
    if (ocupado) return
    ocupado = true
    try {
      if (!ligado()) return desligar()
      const jogo = await pedir('/liveclientdata/allgamedata')
      if (!jogo || !timer) return
      mapa ||= await itens().catch(() => null)
      const meu = jogo.allPlayers?.find((p) => p.riotId === jogo.activePlayer?.riotId)?.championName || ''
      if (meu && meu !== campeao) { campeao = meu; plano = null; build(meu).then((o) => { plano = o }, () => { campeao = '' }) }
      const texto = linhas(jogo, obterConfig(), mapa, plano, minhaMedia)
      if (!texto.length) return
      if (!filho) {
        const programa = exe()
        if (!programa || falhou) return
        const f = abrir(programa, ['hud'], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: false })
        filho = f
        f.on('error', () => { falhou = true; if (filho === f) filho = null })
        f.on('exit', () => { if (filho === f) { filho = null; falhou = true } })
        f.stdin.on('error', () => {})
      }
      filho.stdin.write(texto.join('|') + '\n')
    } finally { ocupado = false }
  }

  return {
    observar(tipo, d) {
      if (tipo !== 'fase' && !(tipo === 'conexao' && d?.status !== 'conectado')) return
      const emJogo = tipo === 'fase' && ['InProgress', 'Reconnect'].includes(d?.faseClient)
      if (emJogo === !!timer) return
      if (emJogo) { falhou = false; campeao = ''; plano = null; minhaMedia = null; media().then((m) => { minhaMedia = m }, () => {}); timer = setInterval(() => olhar().catch(() => {}), cadaMs); timer.unref?.() }
      else { clearInterval(timer); timer = null; desligar() }
    },
    olhar, desligar,
  }
}
