// Logs em arquivo (opcional, para suporte). Liga/desliga na engrenagem da janelinha,
// que cria/apaga o arquivo %APPDATA%\Nexo\logs\LIGADO. Vale na hora, sem reiniciar.
// Tudo que vai para a janela preta (console) também vai para logs\nexo-AAAA-MM-DD.txt,
// com senhas/chaves e o nome do usuário do Windows mascarados. Guarda só os últimos 7 dias.
import { pastaDados } from './features/pastaDados.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import util from 'node:util'

const PASTA = path.join(pastaDados(), 'logs')
const MARCA = path.join(PASTA, 'LIGADO')
const DIAS = 7

let ligado = false
let ultimaChecagem = 0
function estaLigado() {
  const agora = Date.now()
  if (agora - ultimaChecagem > 3000) { ultimaChecagem = agora; ligado = fs.existsSync(MARCA) }
  return ligado
}

// Mascara o que não pode sair do PC: chave do painel (#...), senha do lockfile, Basic auth, tokens e pasta do usuário.
export function mascarar(t) {
  return String(t)
    .replace(/(https?:\/\/(?:127\.0\.0\.1|localhost)[^\s#]*)#[^\s"']+/gi, '$1#***')
    .replace(/(riot:)[^\s@"']+/gi, '$1***')
    .replace(/(basic|bearer)[\s:="']+[a-z0-9+/=._-]{8,}/gi, '$1 ***')
    // base64 de "riot:senha" mesmo sem "Basic" na frente ("riot:" em base64 vira cmlvdD + o/p/q/r)
    .replace(/cmlvdD[o-r][A-Za-z0-9+/=]*/g, '***')
    // linha do lockfile: Nome:pid:porta:senha:https
    .replace(/(\b[\w ]+:\d+:\d+:)[^:\s"']+(:https?\b)/gi, '$1***$2')
    // chave do painel na URL (?k=... ou k=...)
    .replace(/((?:^|[?&\s"'(])k=)[^\s&#"')]+/gi, '$1***')
    .replace(/("?(?:x-chave|chave|password|senha|token|authorization)"?\s*[:=]\s*"?)[^\s",}]+/gi, '$1***')
    // pasta do usuário (disco + Users), com barra invertida, normal ou dupla (JSON)
    .replace(/([a-z]:(?:\\{1,2}|\/)users(?:\\{1,2}|\/))[^\\/\s"']+/gi, '$1***')
}

function limparAntigos() {
  try {
    const limite = Date.now() - DIAS * 864e5
    for (const f of fs.readdirSync(PASTA)) {
      if (!/^(nexo|lollite)-\d{4}-\d{2}-\d{2}\.txt$/.test(f)) continue
      const p = path.join(PASTA, f)
      if (fs.statSync(p).mtimeMs < limite) fs.unlinkSync(p)
    }
  } catch {}
}

const doisDig = (n) => String(n).padStart(2, '0')
function escrever(nivel, args) {
  if (!estaLigado()) return
  try {
    const d = new Date()
    const dia = `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}`
    const hora = `${doisDig(d.getHours())}:${doisDig(d.getMinutes())}:${doisDig(d.getSeconds())}`
    // Quebras de linha viram linhas recuadas: uma mensagem do LoL não consegue forjar uma linha "HH:MM:SS INFO" falsa.
    const texto = mascarar(util.format(...args)).replace(/\r?\n/g, '\r\n    ')
    fs.appendFileSync(path.join(PASTA, `nexo-${dia}.txt`), `${hora} ${nivel} ${texto}\r\n`)
  } catch {}
}

// Liga/desliga pela engrenagem da janelinha (antes eram os .bat "Logs - ...").
export const pastaLogs = PASTA
export function logsLigados() { return fs.existsSync(MARCA) }
export function definirLogs(on) {
  // Responde com o resultado da própria ação: logo depois de apagar, o Windows (antivírus) pode ainda
  // mostrar o arquivo por um instante, e conferir com existsSync daria a resposta errada.
  if (on) { fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(MARCA, 'ligado') }
  else { try { fs.unlinkSync(MARCA) } catch (e) { if (e.code !== 'ENOENT') return logsLigados() } }
  ligado = !!on
  ultimaChecagem = Date.now()
  if (on) { limparAntigos(); escrever('INFO', [`--- Logs ligados (Nexo, Node ${process.version}, Windows ${os.release()}) ---`]) }
  return !!on
}

export function ligarLogArquivo() {
  for (const [nome, nivel] of [['log', 'INFO'], ['info', 'INFO'], ['warn', 'AVISO'], ['error', 'ERRO']]) {
    const original = console[nome].bind(console)
    console[nome] = (...args) => { original(...args); escrever(nivel, args) }
  }
  if (estaLigado()) {
    limparAntigos()
    escrever('INFO', [`--- Nexo iniciado (Node ${process.version}, Windows ${os.release()}) ---`])
  }
}
