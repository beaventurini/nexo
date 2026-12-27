// O Nexora fecha sozinho quando a partida começa de verdade (pedido 24/12/2026): fica aberto no carregamento,
// para dar tempo de ver os jogadores. Quem diz que começou é o relógio do jogo, na porta oficial dele (Live Client Data).
// Fecha uma vez só: se a pessoa abrir de novo no meio do jogo, fica aberto.
import https from 'node:https'

export const tempoDeJogo = () => new Promise((ok) => {
  const q = https.get({ host: '127.0.0.1', port: 2999, path: '/liveclientdata/gamestats', rejectUnauthorized: false, timeout: 1500 }, (r) => {
    let s = ''
    r.on('data', (c) => { if (s.length < 5000) s += c })
    r.on('end', () => { try { ok(Number(JSON.parse(s).gameTime) || 0) } catch { ok(0) } })
  })
  q.on('error', () => ok(0))
  q.on('timeout', () => q.destroy())
})

export function criarBliteNaPartida({ obterConfig, fechar, tempo = tempoDeJogo, cadaMs = 2000, limiteMs = 6 * 60 * 1000 }) {
  let fase = '', timer = null, vez = 0
  const parar = () => { clearTimeout(timer); timer = null; vez++ }
  function vigiar() {
    const minha = ++vez, desde = Date.now()
    const olhar = async () => {
      const t = await tempo()
      if (minha !== vez) return
      if (t > 0 || Date.now() - desde > limiteMs) { parar(); if (obterConfig().buildFecharNaPartida) fechar(); return }
      timer = setTimeout(olhar, cadaMs); timer.unref?.()
    }
    olhar()
  }
  return {
    observar(tipo, d) {
      if (tipo === 'conexao' && d?.status !== 'conectado') { fase = ''; return parar() }
      if (tipo !== 'fase' || !d?.faseClient || d.faseClient === fase) return
      const antes = fase
      fase = d.faseClient
      if (fase === 'InProgress') { if (antes && antes !== 'Reconnect') vigiar() } // app aberto no meio do jogo: não mexe
      else if (fase !== 'GameStart') parar()
    },
  }
}
