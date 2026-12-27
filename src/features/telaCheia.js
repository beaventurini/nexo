// Em "tela cheia" o Windows não deixa nenhuma janela aparecer por cima do jogo, então o tier das cartas não aparece.
// (Outros programas entram no processo do jogo para isso; o Nexo não faz isso.)
// Na seleção do ARAM: Desordem e da Arena o vídeo do jogo passa para "sem bordas", que ocupa a mesma tela, e volta para "tela cheia"
// depois. Usa a mesma porta oficial da tela de Configurações do LoL (igual à privacidade.js) e só mexe nessa opção.
import fs from 'node:fs'

const CAMINHO = '/lol-game-settings/v1/game-settings'
const CHEIA = 0, SEM_BORDAS = 2
const PARTIDA = ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect', 'WaitingForStats']

// marca = arquivo que lembra que fomos nós que trocamos, para devolver mesmo se o app fechar no meio.
export function criarTelaCheia(lcu, { obterConfig, contexto, marca }) {
  let fila = Promise.resolve(), ultima = ''
  const trocamos = () => fs.existsSync(marca)
  const modo = async () => { const v = (await lcu.obter(CAMINHO))?.General?.WindowMode; return Number.isInteger(v) ? v : null }
  async function mudar(valor) {
    const r = await lcu.pedir('PATCH', CAMINHO, { General: { WindowMode: valor } })
    if (r.status < 200 || r.status >= 300) return false
    try { await lcu.pedir('POST', '/lol-game-settings/v1/save') } catch {}
    return (await modo()) === valor
  }
  async function preparar() {
    const c = obterConfig()
    if (!c.tierNasCartas || !c.cartasTelaCheia || trocamos()) return
    const jogo = await contexto()
    if ((!jogo.desordem && jogo.modo !== 'arena') || (await modo()) !== CHEIA) return
    fs.writeFileSync(marca, '1')
    if (await mudar(SEM_BORDAS)) console.log('[tela] jogo em "sem bordas" nesta partida, para as cartas aparecerem')
    else fs.rmSync(marca, { force: true })
  }
  async function devolver() {
    if (!trocamos()) return
    // se a pessoa mudou no meio do jogo, vale a escolha dela
    if ((await modo()) === SEM_BORDAS && !await mudar(CHEIA)) return
    fs.rmSync(marca, { force: true })
    console.log('[tela] modo de tela do jogo de volta como estava')
  }
  return {
    observar(tipo, d) {
      if (tipo !== 'fase' || !d?.faseClient || d.faseClient === ultima) return
      ultima = d.faseClient
      const fazer = ultima === 'ChampSelect' ? preparar : PARTIDA.includes(ultima) ? null : devolver
      if (fazer) fila = fila.then(fazer).catch((e) => console.warn(`[tela] ${String(e?.message).slice(0, 120)}`))
    },
    pronto: () => fila,
  }
}
