// Ctrl+Z ou Ctrl+X no carregamento abre os jogadores. O atalho só existe até a partida começar.
// Quem registra a tecla é o "nexo.exe atalho" (Atalho.cs), que escreve uma linha a cada aperto.
import { spawn } from 'node:child_process'
import { ajudante } from './cartasNoJogo.js'
import { tempoDeJogo } from './bliteNaPartida.js'

export function criarAtalho({ abrir, tempo = tempoDeJogo, exe = ajudante, iniciar = spawn, cadaMs = 2000, limiteMs = 6 * 60 * 1000 }) {
  let fase = '', filho = null, timer = null, vez = 0
  function parar() {
    vez++; clearTimeout(timer); timer = null
    const f = filho; filho = null
    try { f?.stdin.end() } catch {}
  }
  function ligar() {
    parar()
    const programa = exe()
    if (!programa) return
    const minha = vez, desde = Date.now()
    const f = iniciar(programa, ['atalho'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true })
    filho = f
    f.on('error', () => {})
    f.stdin.on('error', () => {})
    f.stdout.on('data', () => { if (minha === vez) abrir() })
    const olhar = async () => {
      const t = await tempo()
      if (minha !== vez) return
      if (t > 0 || Date.now() - desde > limiteMs) return parar()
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
      if (fase === 'GameStart' || (fase === 'InProgress' && antes !== 'GameStart' && antes !== 'Reconnect')) ligar()
      else if (fase !== 'InProgress') parar()
    },
    parar,
  }
}
