// Conexão com a API local do client do LoL (LCU).
// - Acha a pasta do LoL e lê o "lockfile" (porta + senha temporária).
// - Faz pedidos HTTPS e escuta eventos pelo WebSocket (protocolo WAMP).
// - Reconecta sozinho quando o client fecha e abre de novo.
// A senha fica só em memória: nunca vai para log, tela ou arquivo.
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { execFile } from 'node:child_process'
import WebSocket from 'ws'

const PASTAS_PADRAO = [
  'C:\\Riot Games\\League of Legends',
  'D:\\Riot Games\\League of Legends',
  'E:\\Riot Games\\League of Legends',
]
const YAML_RIOT = 'C:\\ProgramData\\Riot Games\\Metadata\\league_of_legends.live\\league_of_legends.live.product_settings.yaml'

// O client usa certificado próprio. Aceitamos só porque o destino é sempre 127.0.0.1.
const agente = new https.Agent({ rejectUnauthorized: false, keepAlive: true, maxSockets: 6 })

function pastaDoYamlRiot() {
  try {
    const txt = fs.readFileSync(YAML_RIOT, 'utf8')
    const m = txt.match(/product_install_full_path:\s*"?([^"\r\n]+)"?/)
    return m ? m[1].trim() : null
  } catch { return null }
}

// Confere se o LeagueClient.exe está rodando com o tasklist (bem mais leve que abrir um PowerShell).
function lolRodando() {
  return new Promise((ok) => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq LeagueClient.exe', '/NH', '/FO', 'CSV'], { windowsHide: true, timeout: 8000 },
      (e, out) => ok(e ? true : String(out).toLowerCase().includes('"leagueclient.exe"'))) // erro: não sabe, deixa conferir
  })
}

async function pastaDoProcesso() {
  // Pergunta ao Windows onde está o LeagueClient.exe que está rodando.
  if (process.platform !== 'win32') return null
  // Com o LoL fechado, não abre um PowerShell a cada 15 s à toa.
  if (!(await lolRodando())) return null
  return new Promise((ok) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "(Get-CimInstance Win32_Process -Filter \"Name='LeagueClient.exe'\" | Select-Object -First 1).ExecutablePath"],
    { windowsHide: true, timeout: 8000 }, (err, out) => {
      const p = String(out || '').trim()
      ok(!err && p ? path.dirname(p) : null)
    })
  })
}

export function lerLockfile(pasta) {
  try {
    const txt = fs.readFileSync(path.join(pasta, 'lockfile'), 'utf8').trim()
    const [, pid, porta, senha, protocolo] = txt.split(':')
    const p = Number(porta)
    if (!Number.isInteger(p) || p < 1 || p > 65535 || !senha || protocolo !== 'https') return null
    return { pid: Number(pid), porta: p, senha }
  } catch { return null }
}

export class Lcu extends EventEmitter {
  constructor() {
    super()
    this.setMaxListeners(50)
    this.conectado = false
    this.pasta = null
    this.lolDesde = 0 // quando o LoL aberto criou o lockfile (ou seja, quando ele abriu)
    this._cred = null
    this._ws = null
    this._assinaturas = new Set()
    this._timer = null
    this._parado = false
    this._ultimaBuscaProcesso = 0
  }

  // Liga o laço de procura/reconexão.
  iniciar() {
    this._parado = false
    this._procurar()
  }

  parar() {
    this._parado = true
    clearTimeout(this._timer)
    try { this._ws?.close() } catch {}
  }

  // Para o log de suporte: anota por que ainda não conectou (só quando o motivo muda, ou a cada 1 min).
  _anotar(motivo) {
    if (motivo === this._motivo && Date.now() - this._motivoEm < 60000) return
    this._motivo = motivo
    this._motivoEm = Date.now()
    console.log(`Ainda não conectou ao LoL: ${motivo}`)
  }

  async _acharPasta() {
    // Com LOL_DIR definido, procura SÓ lá (testes com client falso nunca caem no client real).
    if (process.env.LOL_DIR) return fs.existsSync(path.join(process.env.LOL_DIR, 'lockfile')) ? process.env.LOL_DIR : null
    const candidatas = [process.env.LOL_DIR, this.pasta, pastaDoYamlRiot(), ...PASTAS_PADRAO].filter(Boolean)
    for (const p of candidatas) if (fs.existsSync(path.join(p, 'lockfile'))) return p
    // Busca pelo processo no máximo a cada 15 s (é mais lenta).
    if (Date.now() - this._ultimaBuscaProcesso > 15000) {
      this._ultimaBuscaProcesso = Date.now()
      const p = await pastaDoProcesso()
      if (p && fs.existsSync(path.join(p, 'lockfile'))) return p
      // LoL como administrador esconde o caminho do processo: aparece aqui como "aberto, sem a pasta".
      this._processo = p ? `LoL aberto em ${p}, mas sem o arquivo "lockfile" lá`
        : (await lolRodando()) ? 'LoL aberto, mas o Windows não informou a pasta dele (LoL aberto como administrador?)'
          : 'o LeagueClient.exe não está aberto neste PC'
    }
    return null
  }

  async _procurar() {
    if (this._parado || this.conectado) return
    try {
      const pasta = await this._acharPasta()
      const cred = pasta && lerLockfile(pasta)
      if (cred) {
        this.pasta = pasta
        this._cred = cred
        try { this.lolDesde = fs.statSync(path.join(pasta, 'lockfile')).mtimeMs } catch { this.lolDesde = 0 }
        await this._abrirWs()
        return
      }
      this._anotar(pasta ? `não consegui ler o "lockfile" em ${pasta}` : this._processo || 'pasta do LoL não encontrada')
    } catch (e) { this._anotar(`erro ao procurar o LoL (${e.code || e.message})`) }
    this._timer = setTimeout(() => this._procurar(), 2000)
  }

  _auth() {
    return 'Basic ' + Buffer.from('riot:' + this._cred.senha).toString('base64')
  }

  _abrirWs() {
    return new Promise((ok) => {
      const ws = new WebSocket(`wss://127.0.0.1:${this._cred.porta}/`, 'wamp', {
        headers: { Authorization: this._auth() },
        rejectUnauthorized: false,
        handshakeTimeout: 5000,
      })
      let abriu = false
      ws.on('open', () => {
        abriu = true
        this._ws = ws
        this.conectado = true
        for (const nome of this._assinaturas) this._enviarAssinatura(nome)
        this.emit('conectado')
        ok()
      })
      ws.on('message', (buf) => this._mensagem(buf))
      ws.on('error', (e) => { if (!abriu) this._anotar(`achei o LoL, mas a conexão falhou (${e.code || e.message})`) }) // o 'close' trata
      ws.on('close', () => {
        this._ws = null
        if (abriu) {
          this.conectado = false
          this._cred = null
          this.emit('desconectado')
        } else {
          this._cred = null // não guarda a senha de um lockfile velho que não conectou
          ok()
        }
        if (!this._parado) this._timer = setTimeout(() => this._procurar(), 2000)
      })
    })
  }

  _mensagem(buf) {
    let msg
    try { msg = JSON.parse(buf.toString()) } catch { return }
    // Formato WAMP de evento: [8, "OnJsonApiEvent_...", { uri, eventType, data }]
    if (!Array.isArray(msg) || msg[0] !== 8 || !msg[2] || typeof msg[2].uri !== 'string') return
    // A assinatura geral (gravador) chega separada para não duplicar os eventos dos outros módulos.
    this.emit(msg[1] === 'OnJsonApiEvent' ? 'eventoTodos' : 'evento', msg[2])
  }

  // Assinatura de TODOS os eventos (gravador; e o estado durante a seleção, porque a lista de bigornas
  // da Arena só chega por ela, visto em 18/12). Contada: só desliga quando o último que pediu desligar.
  assinarTodos() {
    this._todos = (this._todos || 0) + 1
    if (this._todos > 1) return
    this._assinaturas.add('OnJsonApiEvent')
    if (this.conectado) this._enviarAssinatura('OnJsonApiEvent')
  }
  desassinarTodos() {
    if (!this._todos) return
    this._todos--
    if (this._todos > 0) return
    this._assinaturas.delete('OnJsonApiEvent')
    try { this._ws?.send(JSON.stringify([6, 'OnJsonApiEvent'])) } catch {}
    // Garantia: reassina os caminhos específicos, caso o client tenha largado junto (fim de jogo, 18/12).
    if (this.conectado) for (const nome of this._assinaturas) this._enviarAssinatura(nome)
  }

  _enviarAssinatura(nome) {
    try { this._ws?.send(JSON.stringify([5, nome])) } catch {}
  }

  // Assina eventos de um caminho da API, ex.: '/lol-gameflow/v1/gameflow-phase'.
  assinar(caminho) {
    const nome = 'OnJsonApiEvent' + caminho.replace(/\//g, '_')
    if (this._assinaturas.has(nome)) return
    this._assinaturas.add(nome)
    if (this.conectado) this._enviarAssinatura(nome)
  }

  // Pedido à API do client. Devolve { status, dados } e nunca lança por status HTTP.
  pedir(metodo, caminho, corpo, { timeout = 10000 } = {}) {
    return new Promise((ok, falha) => {
      if (!this._cred) return falha(new Error('client do LoL não está conectado'))
      if (typeof caminho !== 'string' || !caminho.startsWith('/')) return falha(new Error('caminho inválido'))
      const dadosCorpo = corpo === undefined ? null : Buffer.from(JSON.stringify(corpo))
      const req = https.request({
        host: '127.0.0.1', port: this._cred.porta, path: caminho, method: metodo, agent: agente,
        headers: {
          Authorization: this._auth(), Accept: 'application/json',
          ...(dadosCorpo ? { 'Content-Type': 'application/json', 'Content-Length': dadosCorpo.length } : {}),
        },
        timeout,
      }, (res) => {
        const partes = []
        res.on('data', (c) => partes.push(c))
        res.on('end', () => {
          const txt = Buffer.concat(partes).toString('utf8')
          let dados = null
          try { dados = txt ? JSON.parse(txt) : null } catch { dados = txt }
          ok({ status: res.statusCode, dados })
        })
      })
      req.on('timeout', () => req.destroy(new Error('o client demorou para responder')))
      req.on('error', falha)
      if (dadosCorpo) req.write(dadosCorpo)
      req.end()
    })
  }

  // Atalho: GET que devolve os dados ou null (404, erro, desconectado).
  async obter(caminho) {
    try {
      const r = await this.pedir('GET', caminho)
      return r.status >= 200 && r.status < 300 ? r.dados : null
    } catch { return null }
  }

  // Busca binária (imagens), só para o proxy de imagens.
  obterBinario(caminho, limite = 5 * 1024 * 1024) {
    return new Promise((ok, falha) => {
      if (!this._cred) return falha(new Error('desconectado'))
      const req = https.request({
        host: '127.0.0.1', port: this._cred.porta, path: caminho, method: 'GET', agent: agente,
        headers: { Authorization: this._auth() }, timeout: 10000,
      }, (res) => {
        const partes = []; let total = 0
        res.on('data', (c) => {
          total += c.length
          if (total > limite) { req.destroy(new Error('imagem grande demais')); return }
          partes.push(c)
        })
        res.on('end', () => ok({ status: res.statusCode, tipo: String(res.headers['content-type'] || ''), corpo: Buffer.concat(partes) }))
      })
      req.on('timeout', () => req.destroy(new Error('tempo esgotado')))
      req.on('error', falha)
      req.end()
    })
  }
}
