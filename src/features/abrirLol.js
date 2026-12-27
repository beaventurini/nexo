// Abre o LoL pelo próprio Nexo, com o MESMO comando do atalho oficial:
//   RiotClientServices.exe --launch-product=league_of_legends --launch-patchline=live
// O login é sempre do Riot Client oficial: aqui nada toca em senha nem automatiza o login.
// Se o Riot Client lembrar a conta ("Manter conectado"), o LoL abre sozinho; senão a tela
// do Nexo pede para o usuário entrar no Riot Client e espera.
//
// Testes: com LOL_DIR (client falso) nunca abre nada de verdade, a não ser que
// NEXO_TESTE_ABRIR=simular (aí só finge, registra e emite os eventos).
import fs from 'node:fs'
import path from 'node:path'
import { spawn, execFile } from 'node:child_process'
import { riotLogado, lancarLolPeloRiot } from '../lcu/riotclient.js'

const INSTALACOES = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Riot Games', 'RiotClientInstalls.json')
const PADROES = ['C:\\Riot Games\\Riot Client\\RiotClientServices.exe', 'D:\\Riot Games\\Riot Client\\RiotClientServices.exe']
const ESPERA_LOGIN_MS = 25000 // sem o LoL depois disso: provavelmente pede login no Riot Client
const ESPERA_SESSAO_MS = 10000 // Riot Client recém-aberto leva alguns segundos para restaurar o login salvo
const ESPERA_LANCAR_MS = 20000 // entre um pedido de "Jogar" e outro
const MAX_TENTATIVAS = 4
const LIMITE_MS =10 * 60000 // desiste de esperar depois de 10 min (o botão tenta de novo)

// Caminho do RiotClientServices.exe: RiotClientInstalls.json (rc_live/rc_default) ou padrões.
export function acharRiotClient() {
  const cands = []
  try {
    const j = JSON.parse(fs.readFileSync(INSTALACOES, 'utf8'))
    cands.push(j.rc_live, j.rc_default, ...Object.values(j.associated_client || {}))
  } catch {}
  cands.push(...PADROES)
  for (const c of cands) {
    if (typeof c !== 'string') continue
    const p = path.normalize(c)
    // Só aceita o executável oficial com esse nome (o JSON é de outro programa: não confiar cego).
    if (path.basename(p).toLowerCase() === 'riotclientservices.exe' && fs.existsSync(p)) return p
  }
  return null
}

// Abre só a janela do Riot Client (para entrar em outra conta). Com client falso (testes) não abre nada.
export function abrirRiotClient() {
  if (process.env.LOL_DIR) return false
  const exe = acharRiotClient()
  if (!exe) return false
  spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: false }).on('error', () => {}).unref()
  return true
}

function processoRodando(nome) {
  return new Promise((ok) => {
    if (process.platform !== 'win32') return ok(false)
    execFile('tasklist', ['/FI', `IMAGENAME eq ${nome}`, '/NH', '/FO', 'CSV'], { windowsHide: true, timeout: 8000 },
      (e, out) => ok(!e && String(out).toLowerCase().includes(`"${nome.toLowerCase()}"`)))
  })
}

// riot: { logado(), lancar() } da API local do Riot Client. Nos testes vem um falso.
export function criarAbrirLol(lcu, emitir, { obterConfig, riot, lolRodando, abrirExe } = {}) {
  const simular = process.env.NEXO_TESTE_ABRIR === 'simular'
  const bloqueado = !!process.env.LOL_DIR && !simular && !riot // testes com client falso: nunca o real
  riot = riot || (simular ? { logado: async () => null, lancar: async () => false } : { logado: riotLogado, lancar: lancarLolPeloRiot })
  lolRodando = lolRodando || (() => simular ? Promise.resolve(false) : processoRodando('LeagueClient.exe'))
  let est = { status: 'parado', quando: 0, mensagem: '', abriuPeloApp: false }
  let temporizador = null, desde = 0, ultimoLancar = 0, tentativas = 0
  const simulacoes = []

  function definir(status, mensagem = '') {
    est = { ...est, status, mensagem, quando: Date.now() }
    emitir('abrirLol', estado())
  }
  function estado() {
    return { status: est.status, mensagem: est.mensagem, abriuPeloApp: est.abriuPeloApp, quando: est.quando,
      riotClientEncontrado: simular || !!acharRiotClient(), ligado: !!obterConfig().abrirLolAoIniciar }
  }

  function vigiar() {
    clearTimeout(temporizador)
    temporizador = setTimeout(async () => {
      if (lcu.conectado) return
      const passou = Date.now() - desde
      if (passou > LIMITE_MS) return definir('desistiu', 'O LoL não abriu. Abra o Riot Client e entre na sua conta, depois toque em "Abrir LoL".')
      const rodando = await lolRodando()
      if (lcu.conectado) return // conectou durante a consulta: não volta para "carregando"
      if (rodando) { definir('carregando', 'O LoL está abrindo...'); return vigiar() }
      // Pergunta ao Riot Client se a conta já entrou. Logado e sem LoL: aperta o "Jogar" por ele.
      const logado = await riot.logado()
      if (logado === true) {
        if (Date.now() - ultimoLancar > ESPERA_LANCAR_MS && tentativas < MAX_TENTATIVAS) await lancar()
        if (est.status === 'esperandoLogin') definir('abrindo', 'Abrindo o LoL...')
      } else if (logado === false && passou > ESPERA_SESSAO_MS) {
        definir('esperandoLogin', 'Faça login no Riot Client. O Nexo espera e conecta sozinho.')
      } else if (logado === null && passou > ESPERA_LOGIN_MS && est.status === 'abrindo') {
        definir('abrindo', 'Esperando o Riot Client responder...')
      }
      vigiar()
    }, 3000)
  }

  async function lancar() {
    ultimoLancar = Date.now(); tentativas++
    const ok = await riot.lancar()
    if (ok) console.log('[abrirLol] Riot Client já logado: pedi para abrir o LoL (sem clicar em Jogar)')
    return ok
  }

  // Abre o LoL se ele não estiver aberto. origem: 'inicio' | 'botao'.
  async function abrir({ origem = 'botao' } = {}) {
    if (lcu.conectado) return { ok: true, jaAberto: true }
    if (bloqueado) return { ok: false, motivo: 'teste' }
    if (await lolRodando()) {
      definir('carregando', 'O LoL já está abrindo...'); desde = Date.now(); vigiar()
      return { ok: true, jaAberto: true }
    }
    tentativas = 0
    // Riot Client já aberto e logado: abre o LoL direto pela API dele (nem mostra a janela do Riot).
    if (await riot.logado() === true && await lancar()) {
      console.log(`[abrirLol] abrindo o LoL pela API do Riot Client (${origem})`)
      est.abriuPeloApp = true; desde = Date.now()
      definir('abrindo', 'Abrindo o LoL...')
      vigiar()
      return { ok: true }
    }
    const exe = simular ? 'RiotClientServices.exe' : acharRiotClient()
    if (!exe) {
      definir('semRiotClient', 'Não achei o Riot Client. Abra o LoL pelo atalho de sempre.')
      return { ok: false, motivo: 'semRiotClient' }
    }
    const args = ['--launch-product=league_of_legends', '--launch-patchline=live']
    if (simular) simulacoes.push({ exe, args, origem })
    else if (abrirExe) abrirExe(exe, args)
    else spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false }).unref()
    console.log(`[abrirLol] abrindo o LoL pelo Riot Client (${origem})`)
    est.abriuPeloApp = true; desde = Date.now()
    definir('abrindo', 'Abrindo o LoL...')
    vigiar()
    return { ok: true }
  }

  lcu.on('conectado', () => { clearTimeout(temporizador); if (est.status !== 'parado') definir('conectado') })
  // O LoL fechou: volta ao começo (o botão "Abrir LoL" aparece de novo, e uma abertura manual depois
  // não é tratada como se o app tivesse aberto o LoL).
  lcu.on('desconectado', () => {
    clearTimeout(temporizador)
    est.abriuPeloApp = false
    definir('parado', '')
  })

  // Ao iniciar: espera a 1ª procura do client (até 6 s). Se não achou e a opção está ligada, abre.
  function aoIniciar() {
    setTimeout(() => {
      if (!lcu.conectado && obterConfig().abrirLolAoIniciar) abrir({ origem: 'inicio' }).catch(() => {})
    }, 6000)
  }

  return { abrir, estado, aoIniciar, abriuPeloApp: () => est.abriuPeloApp, _simulacoes: simulacoes }
}
