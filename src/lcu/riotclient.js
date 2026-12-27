// API local do Riot Client (o programa de login, separado do LoL).
// Usada só para fechar/abrir a janela dele: o comando oficial "hide" encerra os processos
// "Riot Client" (~600 MB) e mantém o RiotClientServices (login, chat e voice) funcionando.
// Testado em 16/12/2026: LoL, amigos e chat continuaram conectados; "show" reabre a janela.
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const LOCKFILE = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Riot Games', 'Riot Client', 'Config', 'lockfile')
const agente = new https.Agent({ rejectUnauthorized: false })

function credenciais() {
  // Em testes (LOL_DIR aponta para um client falso) nunca tocar no Riot Client real:
  // só usa o lockfile passado em RIOT_LOCKFILE.
  const arq = process.env.RIOT_LOCKFILE || (process.env.LOL_DIR ? null : LOCKFILE)
  if (!arq) return null
  try {
    const [, , porta, senha, protocolo] = fs.readFileSync(arq, 'utf8').trim().split(':')
    const p = Number(porta)
    if (!Number.isInteger(p) || p < 1 || p > 65535 || !senha || protocolo !== 'https') return null
    return { porta: p, senha }
  } catch { return null }
}

function pedir(metodo, caminho, comDados = false) {
  return new Promise((ok, falha) => {
    const c = credenciais()
    if (!c) return falha(new Error('Riot Client não encontrado'))
    const req = https.request({
      host: '127.0.0.1', port: c.porta, path: caminho, method: metodo, agent: agente, timeout: 8000,
      headers: { Authorization: 'Basic ' + Buffer.from('riot:' + c.senha).toString('base64'), 'Content-Length': 0 },
    }, (res) => {
      if (!comDados) { res.resume(); res.on('end', () => ok(res.statusCode)); return }
      const partes = []
      res.on('data', (d) => partes.push(d))
      res.on('end', () => { try { ok({ status: res.statusCode, dados: JSON.parse(Buffer.concat(partes).toString('utf8')) }) } catch (e) { falha(e) } })
    })
    req.on('timeout', () => req.destroy(new Error('o Riot Client demorou para responder')))
    req.on('error', falha)
    req.end()
  })
}
const post = (caminho) => pedir('POST', caminho)

export async function fecharJanelaRiot() { return post('/riot-client-lifecycle/v1/hide') }
export async function abrirJanelaRiot() { return post('/riot-client-lifecycle/v1/show') }

// Conta já entrou no Riot Client? true / false / null (Riot Client ainda não responde).
// Só lê o código da resposta (200 = logado, 404 = não): nenhum dado da conta é guardado.
export async function riotLogado() {
  try {
    const s = await pedir('GET', '/rso-auth/v1/authorization')
    if (s === 200) return true
    if (s === 404 || s === 401) return false
    return null
  } catch { return null }
}

// Mesmo efeito do botão "Jogar" do Riot Client: abre o LoL (patchline live). Só funciona logado.
export async function lancarLolPeloRiot() {
  try { const s = await pedir('POST', '/product-launcher/v1/products/league_of_legends/patchlines/live'); return s >= 200 && s < 300 }
  catch { return false }
}

// Endereços dos chats de sala (grupo/seleção) que o Riot Client ainda tem abertos. Só o endereço: conversas com
// amigos ficam de fora e nenhuma mensagem é lida. Lista vazia se ele não responder.
export async function chatsDeSalaAbertos() {
  try {
    const r = await pedir('GET', '/chat/v6/conversations', true)
    const l = r.status === 200 && Array.isArray(r.dados?.conversations) ? r.dados.conversations : []
    return l.map((c) => String(c?.cid || '')).filter((id) => /^[\w-]+@lol-[\w-]+\.[\w.-]+$/.test(id))
  } catch { return [] }
}
