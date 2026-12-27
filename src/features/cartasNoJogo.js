// Tier embaixo de cada carta do ARAM: Desordem, dentro do jogo (pedido 24/12/2026).
// O LoL não conta a nenhum programa quais cartas apareceram. Então, só durante essa partida, o próprio "nexo.exe"
// liga um ajudante (scripts/lancador/Cartas.cs) que lê o NOME das cartas na tela e desenha a letra por cima.
// Daqui vão para ele só o campeão e a lista nome -> tier. Fora do ARAM: Desordem nada disso fica ligado.
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'

const EM_JOGO = ['GameStart', 'InProgress', 'Reconnect']
const linha = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()

// O que o ajudante recebe, uma informação por linha.
export function mensagens({ nome, icone, cartas, rotulo }) {
  return [`campeao\t${linha(nome)}`, ...(rotulo ? [`rotulo\t${linha(rotulo)}`] : []), ...(icone ? [`icone\t${icone}`] : []),
    ...cartas.filter((c) => /^[A-ES-]$/.test(c.letra) && linha(c.nome)).map((c) => `carta\t${c.letra}\t${linha(c.nome)}${typeof c.vitoria === 'number' ? `\t${Math.round(c.vitoria)}% vit.` : ''}`), 'pronto', ''].join('\n')
}
// Só o nosso próprio programa, no caminho que o lançador informou.
export function ajudante(exe = process.env.NEXO_EXE) {
  return exe && path.isAbsolute(exe) && path.basename(exe).toLowerCase() === 'nexo.exe' && fs.existsSync(exe) ? exe : null
}

export function criarCartasNoJogo({ obterConfig, contexto, aprimoramentos, cartasArena, campeoes, icone, registrar = () => {}, exe = ajudante, abrir = spawn, conferirMs = 15 * 1000 }) {
  let emJogo = false, filho = null, ligando = false, falhas = 0, semResposta = 0, timer = null
  const avisar = (t) => { console.log(`[cartas] ${t}`); registrar(`cartas: ${t}`) }

  function desligar() { const f = filho; filho = null; try { f?.stdin.end() } catch {} }

  async function conferir() {
    if (!emJogo || !obterConfig().tierNasCartas) return desligar()
    if (filho || ligando || falhas >= 3) return
    const programa = exe()
    if (!programa) { falhas = 3; return avisar('sem o nexo.exe, as plaquinhas não ligam') }
    ligando = true
    try {
      const c = await contexto()
      if (!EM_JOGO.includes(c.fase)) return
      const arena = c.modo === 'arena' && !!cartasArena
      if (!c.desordem && !arena) { falhas = 3; return } // outro modo: não pergunta mais nesta partida
      if (!c.campeaoId) return
      const { cartas } = await (arena ? cartasArena : aprimoramentos)({ id: c.campeaoId })
      const nome = (await campeoes()).find((x) => x.id === c.campeaoId)?.nome || ''
      const img = await icone(c.campeaoId).catch(() => null)
      if (!emJogo || !obterConfig().tierNasCartas) return
      const f = abrir(programa, ['cartas'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: false })
      filho = f
      f.on('error', () => { if (filho === f) filho = null; falhas++ })
      f.on('exit', (codigo) => { if (filho === f) { filho = null; falhas++; avisar(codigo === 3 ? 'o Windows está sem o leitor de texto' : `o ajudante saiu (${codigo})`) } })
      // o que ele viu (tamanho do jogo e as cartas reconhecidas): é por aqui que se descobre por que não apareceu
      let resto = '', linhas = 0
      f.stdout?.on('data', (d) => { const p = (resto + d).split(/\r?\n/); resto = p.pop().slice(-500); for (const l of p) if (l && linhas++ < 200) avisar(l.slice(0, 200)) })
      f.stdin.on('error', () => {})
      f.stdin.write(mensagens({ nome, icone: img ? Buffer.from(img).toString('base64') : '', cartas, ...(arena && { rotulo: 'Tier (Nexo)' }) }))
      semResposta = 0
      avisar(`ligado (${arena ? 'Arena' : 'ARAM: Desordem'}, ${cartas.filter((x) => x.letra !== '-').length} cartas com letra)`)
    } catch (e) { // sem internet ou OP.GG fora: tenta de novo por uns 5 minutos
      if (++semResposta >= 20) falhas = 3
      avisar(String(e?.message).slice(0, 120))
    } finally { ligando = false }
  }

  return {
    observar(tipo, d) {
      if (tipo !== 'fase' && !(tipo === 'conexao' && d?.status !== 'conectado')) return
      const agora = tipo === 'fase' && EM_JOGO.includes(d?.faseClient)
      if (agora === emJogo) return
      emJogo = agora; falhas = 0; semResposta = 0
      clearInterval(timer); timer = null
      if (emJogo) { timer = setInterval(conferir, conferirMs); timer.unref?.() }
      conferir()
    },
    conferir, desligar,
    ligado: () => !!filho,
  }
}
