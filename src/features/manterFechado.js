// "Manter o client pesado fechado" (config `manterUxFechada`): o LoL reabre a própria janela
// (LeagueClientUx) sozinho ao achar partida, na seleção e no fim da partida. Não há comando para
// proibir isso, e mexer nos arquivos do jogo é proibido. Com a opção ligada, o app reage quando a
// janela volta, e só nesses momentos (por EVENTO, sem laço de checagem):
//  - evento `/riotclient/ux-state/request` com estado de "mostrar" (ex.: ShowMain);
//  - troca de fase (ReadyCheck, ChampSelect, fim de jogo): vigia curta, conferindo o processo a cada
//    2 s por 30 s (a janela volta como programa novo e demora de 10 a 20 s para abrir).
// Na fila e na partida encontrada só MINIMIZA (não atrapalhar o aceite). Na seleção e nas outras
// fases FECHA (/riotclient/kill-ux; o usuário pediu em 16/12); o client continua rodando e o voice
// não depende dessa janela. Na entrada do jogo (GameStart/InProgress/Reconnect) não mexe.
// O botão "Abrir client completo" PAUSA a opção até o usuário fechar pelo app ("Fechar client
// pesado") ou até 2 h depois.
import { pastaDados } from './pastaDados.js'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { obterConfig } from './config.js'

// Só para testes: NEXO_TESTE_UX=aberta|fechada pula o tasklist (sem depender do LoL real).
const UX_TESTE = process.env.NEXO_TESTE_UX
const uxAbertaPadrao = () => (UX_TESTE === 'aberta' || UX_TESTE === 'fechada' ? Promise.resolve(UX_TESTE === 'aberta') : uxAbertaDeVerdade())
// true | false | null (não deu para saber: o tasklist falhou ou demorou)
const uxAbertaDeVerdade = () => new Promise((ok) => {
  execFile('tasklist', ['/FI', 'IMAGENAME eq LeagueClientUx.exe', '/NH', '/FO', 'CSV'], { windowsHide: true, timeout: 5000 },
    (erro, saida) => ok(erro ? null : /LeagueClientUx\.exe/i.test(saida || '')))
})

// 16/12 (o usuário pediu): na seleção também FECHA de vez (kill-ux). Só minimiza na fila e na
// partida encontrada (o aceite). Na entrada do jogo NÃO mexe: o LoL pode precisar da janela nessa
// hora; ela é fechada depois, no fim da partida.
const SO_MINIMIZAR = new Set(['Matchmaking', 'ReadyCheck'])
const NAO_MEXER = new Set(['GameStart', 'InProgress', 'Reconnect'])
const FASES_REABRE = new Set(['ReadyCheck', 'ChampSelect', 'PreEndOfGame', 'WaitingForStats', 'EndOfGame'])
const PAUSA_MAX_MS = 2 * 60 * 60 * 1000

// Registro em arquivo (%APPDATA%\Nexo\janela.log, até ~200 KB): o app costuma rodar sem
// console visível, e na Arena de 16/12 não deu para ver o que aconteceu. Sem nomes nem segredos.
const ARQ_LOG = path.join(pastaDados(), 'janela.log')
// Quebras de linha (inclusive U+2028/U+2029) e caracteres de controle: viram espaço.
const QUEBRAS = new RegExp('[' + String.fromCharCode(0x2028, 0x2029) + '\\x00-\\x1f\\x7f]+', 'g')
export function gravarLog(linha) {
  try {
    fs.mkdirSync(path.dirname(ARQ_LOG), { recursive: true })
    if ((fs.statSync(ARQ_LOG, { throwIfNoEntry: false })?.size || 0) > 200 * 1024) fs.renameSync(ARQ_LOG, ARQ_LOG + '.antigo')
    // Texto vindo do LoL não pode criar linhas falsas no registro.
    const limpa = String(linha).replace(QUEBRAS, ' ').slice(0, 300)
    fs.appendFileSync(ARQ_LOG, `${new Date().toISOString()} ${limpa}\n`)
  } catch { /* registro é opcional */ }
}

// Vigia curta depois de cada momento de risco: a janela volta como PROGRAMA NOVO, que leva
// de 10 a 20 s para abrir, e às vezes sem pedido "Show". Confere a cada 2 s por 30 s.
const VIGIA_SEGUNDOS = 30, VIGIA_PASSO_MS = 2000, INTERVALO_ACOES_MS = 4000

// BUG 2 (17/12): FECHAR a janela pesada no primeiro minuto do LoL mata o LoL inteiro ~3 min depois.
// Nos logs do LoL (12 sessões, 13 a 17/12), toda vez que a janela foi fechada 1-2 s depois de o
// Vanguard conectar (~15-30 s após abrir), o LoL registrou "Disconnecting from Vanguard client:
// '7003'" e saiu sozinho; o Riot Client então encerrou a sessão (era preciso abrir tudo de novo).
// Fechada com 60 s ou mais, o LoL durou horas. Por isso, no começo só MINIMIZA e fecha depois.
// BUG 14 (17/12): 75 s NÃO bastou. Nos logs de 17/12, o 7003 vem SEMPRE ~147 s depois de
// "Successfully logged in to Vanguard client" (que sai 15-26 s após o LoL abrir), ou seja,
// ~170 s após abrir. É uma checagem única: com a janela fechada nesse instante o LoL caiu em
// 4 de 6 sessões (fechada aos 27, 90, 92 e 100 s); fechada depois dela, durou horas.
// Por isso a janela só é fechada de vez 3,5 min após conectar (passada a checagem, com folga).
// Testes com LoL falso (LOL_DIR) usam 0, salvo NEXO_CARGA_MS.
export const CARGA_PADRAO_MS = 210 * 1000
const CARGA_ENV = Number.parseInt(process.env.NEXO_CARGA_MS, 10)
const CARGA_SEGURA_MS = Number.isFinite(CARGA_ENV) ? CARGA_ENV : process.env.LOL_DIR ? 0 : CARGA_PADRAO_MS

// O app aberto com o LoL já ligado há tempo não precisa esperar de novo: 5 min depois de o LoL abrir
// (hora do lockfile) a checagem já passou. A espera contada da conexão continua valendo no caso comum.
const FOLGA_ABERTURA_MS = 90 * 1000
// Repetição do "minimizar" na carga: a cada 2 s nos primeiros 90 s, depois a cada 10 s, só até fechar.
const ESCONDER_PASSO_MS = 2000, ESCONDER_RAPIDO_MS = 90 * 1000
const deuCerto = (r) => r.status >= 200 && r.status < 300

export function criarManterFechado(lcu, emitir, { cargaSeguraMs = CARGA_SEGURA_MS, esconderPassoMs = ESCONDER_PASSO_MS, uxAberta = uxAbertaPadrao } = {}) {
  let pausadoAte = 0, ocupado = false, ultimaAcao = 0, vigia = null, vigiaAte = 0
  // Ao conectar a um LoL que já estava aberto havia tempo, isto só faz minimizar no 1º minuto: inofensivo.
  let conectadoEm = lcu.conectado ? Date.now() : 0
  let seguroEm = conectadoEm + cargaSeguraMs, faseAtual = null
  // Situação da janela pesada: 'aberta' (na tela ou minimizada) | 'fechada' | null (ainda não se sabe).
  let janela = null, mudancas = 0, ultimoAviso = ''
  const faltaCarga = () => Math.max(0, seguroEm - Date.now())
  function lolAbertoEm() {
    try { return fs.statSync(path.join(lcu.pasta, 'lockfile')).mtimeMs } catch { return Infinity }
  }
  const timers = new Set()
  const log = (...a) => { console.log('[manter janela fechada]', ...a); gravarLog(a.join(' ')) }
  const ativo = () => obterConfig().manterUxFechada && lcu.conectado && Date.now() >= pausadoAte

  function estado() {
    const pausado = Date.now() < pausadoAte
    return { ligado: !!obterConfig().manterUxFechada, pausado, pausadoAte: pausado ? pausadoAte : null,
      janela: !lcu.conectado ? null : fechamento ? 'fechando' : janela,
      fechaEm: lcu.conectado && fechamento && !fechamento.esperandoFase ? seguroEm : null }
  }
  // Avisa a tela só quando a situação da janela muda.
  function avisarJanela() {
    const e = estado(), chave = e.janela + '|' + e.fechaEm
    if (chave === ultimoAviso) return
    ultimoAviso = chave
    emitir('janelaLolEstado', e)
  }
  function definirJanela(situacao) { janela = situacao; mudancas++; avisarJanela() }
  // Olha o processo UMA vez. No começo do LoL a janela pode ainda nem existir: aí confere de novo depois.
  async function conferirJanela() {
    const antes = mudancas, aberta = await uxAberta()
    if (!lcu.conectado || antes !== mudancas || aberta === null) return
    if (aberta) definirJanela('aberta')
    else if (faltaCarga() > 0) agendarConferencia(10000)
    else definirJanela('fechada')
  }
  function agendarConferencia(ms) {
    const t = setTimeout(() => { timers.delete(t); conferirJanela().catch(() => {}) }, ms)
    timers.add(t)
  }
  // Também vai em `janelaLol` (o design usa esse evento): {pausado, pausadoAte, ligado, reabriu:false}.
  const avisarEstado = () => { const e = estado(); emitir('janelaLolEstado', e); emitir('janelaLol', { ...e, reabriu: false, quando: Date.now() }) }

  async function agir(motivo, { conferirProcesso = true, intervalo = INTERVALO_ACOES_MS } = {}) {
    if (!ativo() || ocupado) return
    if (fechamento && faltaCarga() > 0) { if (!NAO_MEXER.has(faseAtual)) minimizar(); return } // já marcado para fechar: só some com ela
    // Evita repetir em rajada (o LoL manda vários pedidos seguidos; a vigia confere a cada 2 s).
    if (Date.now() - ultimaAcao < intervalo) return
    ocupado = true
    try {
      if (conferirProcesso && !(await uxAberta())) return
      definirJanela('aberta')
      // Espera a janela terminar de abrir: mexer no meio do carregamento às vezes não pega.
      await new Promise((r) => setTimeout(r, 1500))
      if (!ativo()) return
      const fase = (await lcu.obter('/lol-gameflow/v1/gameflow-phase')) || 'None'
      if (NAO_MEXER.has(fase)) { log(`janela aberta na fase ${fase}: deixada como está (entrada no jogo)`); return }
      const cedo = faltaCarga() > 0
      const acao = SO_MINIMIZAR.has(fase) || cedo ? 'ux-minimize' : 'kill-ux'
      const r = await lcu.pedir('POST', `/riotclient/${acao}`).catch((e) => ({ status: 0, erro: e.message }))
      ultimaAcao = Date.now()
      log(`janela reabriu (${motivo}, fase ${fase}); ${acao}${cedo ? ' (LoL ainda carregando: fecha depois)' : ''}:`, r.status)
      if (cedo && !SO_MINIMIZAR.has(fase)) fecharQuandoSeguro(motivo)
      if (acao === 'kill-ux' && deuCerto(r)) terminarFechamento('fechada')
      emitir('janelaLol', { ...estado(), reabriu: true, acao: acao === 'kill-ux' ? 'fechou' : 'minimizou', fase, ok: r.status >= 200 && r.status < 300, quando: Date.now() })
    } finally { ocupado = false }
  }

  function agendar(ms, motivo, opcoes) {
    const t = setTimeout(() => { timers.delete(t); agir(motivo, opcoes).catch(() => {}) }, ms)
    timers.add(t)
  }

  // Fecha a janela pesada só quando for seguro (fim da carga inicial); até lá ela fica minimizada.
  // Usado ao abrir o LoL pelo app, por "fechar ao conectar" e pelo botão "Fechar client pesado".
  // `depois` roda logo após fechar (ex.: esconder a janela do Riot Client).
  // O pedido só some quando a janela fecha, o usuário manda abrir ou o LoL sai: se a hora segura cair
  // na fila ou no jogo, ele espera a fase passar.
  let fechamento = null // {motivo, timer, laco, esperandoFase, falhas}
  // Todos os `depois` pedidos até o fechamento: um novo pedido troca o timer, mas não pode perder
  // o `depois` de um pedido anterior (ex.: o que esconde o Riot Client ao abrir o LoL pelo app).
  let depoisPendentes = []
  function soltarFechamento() {
    if (fechamento) { clearTimeout(fechamento.timer); clearTimeout(fechamento.laco) }
    fechamento = null
  }
  function cancelarFechamento() { soltarFechamento(); depoisPendentes = [] }
  function terminarFechamento(situacao) {
    const fila = depoisPendentes
    cancelarFechamento()
    definirJanela(situacao)
    for (const f of fila) { try { f() } catch {} }
  }

  const minimizar = () => lcu.pedir('POST', '/riotclient/ux-minimize').catch(() => {})
  // O app conecta uns segundos ANTES de a janela aparecer, e o LoL não avisa quando ela aparece
  // (visto em 24/12: minimizar às 10:33:36, janela na tela às 10:33:40, e lá ficou). Um pedido só se
  // perde. Por isso repete enquanto espera: pedido local e leve, sem olhar processos, e só até fechar.
  function esconder(f) {
    if (fechamento !== f || !lcu.conectado || faltaCarga() <= 0) return
    if (!NAO_MEXER.has(faseAtual)) minimizar()
    f.laco = setTimeout(() => esconder(f), Date.now() - conectadoEm < ESCONDER_RAPIDO_MS ? esconderPassoMs : esconderPassoMs * 5)
  }

  async function fecharAgora(f) {
    if (fechamento !== f || !lcu.conectado) return
    const fase = (await lcu.obter('/lol-gameflow/v1/gameflow-phase').catch(() => null)) || 'None'
    if (fechamento !== f) return // o usuário mandou abrir enquanto isso
    if (NAO_MEXER.has(fase) || SO_MINIMIZAR.has(fase)) {
      log(`fechar adiado: fase ${fase}, espera ela passar`)
      f.esperandoFase = true; avisarJanela()
      return
    }
    f.esperandoFase = false
    const r = await lcu.pedir('POST', '/riotclient/kill-ux').catch((e) => ({ status: 0, erro: e.message }))
    ultimaAcao = Date.now()
    log(`fim da carga do LoL (${f.motivo}); kill-ux:`, r.status)
    if (fechamento !== f) return
    if (deuCerto(r)) return terminarFechamento('fechada')
    if (++f.falhas < 3) f.timer = setTimeout(() => fecharAgora(f), 3000)
    else terminarFechamento('aberta')
  }

  function fecharQuandoSeguro(motivo, depois) {
    const falta = faltaCarga()
    soltarFechamento()
    if (typeof depois === 'function') depoisPendentes.push(depois)
    const f = fechamento = { motivo, esperandoFase: false, falhas: 0 }
    f.timer = setTimeout(() => fecharAgora(f), falta)
    esconder(f)
    avisarJanela()
    return { adiadoMs: falta }
  }

  function pararVigia() { clearInterval(vigia); vigia = null; vigiaAte = 0 }
  function vigiar(motivo, segundos = VIGIA_SEGUNDOS) {
    if (!ativo()) return
    vigiaAte = Math.max(vigiaAte, Date.now() + segundos * 1000)
    if (vigia) return
    vigia = setInterval(() => {
      if (!ativo() || Date.now() > vigiaAte) { pararVigia(); return }
      agir(motivo).catch(() => {})
    }, VIGIA_PASSO_MS)
  }

  lcu.on('evento', ({ uri, data }) => {
    if (uri === '/riotclient/ux-state/request' || uri === '/riotclient/ux-state') {
      const st = String((typeof data === 'string' ? data : data?.state) || '')
      // Os "minimizar" repetidos na carga são do próprio app: não enchem o registro.
      if (!(fechamento && st === 'MinimizeAll')) log('o LoL pediu para mudar a janela:', st)
      if (/^Show/i.test(st)) definirJanela('aberta')
      else if (st === 'Quit') definirJanela('fechada')
      // Só os pedidos de MOSTRAR a janela (o app mesmo gera HideAll/Quit/MinimizeAll ao fechar/minimizar).
      // O próprio LoL avisou que vai mostrar a janela: age já, sem conferir o processo, e vigia um pouco.
      if (/^Show/i.test(st)) { agendar(0, `pedido ${st}`, { conferirProcesso: false, intervalo: 2000 }); vigiar(`pedido ${st}`, 15) }
    } else if (uri === '/lol-gameflow/v1/gameflow-phase') {
      log('fase', data)
      faseAtual = data
      if (fechamento?.esperandoFase && !NAO_MEXER.has(data) && !SO_MINIMIZAR.has(data)) fecharAgora(fechamento)
      // Sem a opção ligada não há vigia: confere uma vez se o LoL reabriu a janela (o botão depende disso).
      if (FASES_REABRE.has(data) && !ativo()) agendarConferencia(20000)
      if (NAO_MEXER.has(data)) pararVigia() // o jogo está abrindo: não mexe até o fim da partida
      else if (FASES_REABRE.has(data)) vigiar(`fase ${data}`)
    }
  })
  lcu.assinar('/riotclient/ux-state/request')
  lcu.assinar('/riotclient/ux-state')
  lcu.on('conectado', () => {
    conectadoEm = Date.now()
    seguroEm = Math.min(conectadoEm + cargaSeguraMs, Math.max(conectadoEm, lolAbertoEm() + cargaSeguraMs + FOLGA_ABERTURA_MS))
    faseAtual = null; janela = null; mudancas++
    lcu.obter('/lol-gameflow/v1/gameflow-phase').then((f) => { faseAtual ??= f }).catch(() => {})
    conferirJanela().catch(() => {})
  })
  lcu.on('desconectado', () => { for (const t of timers) clearTimeout(t); timers.clear(); cancelarFechamento(); pararVigia(); definirJanela(null) })

  return {
    estado,
    fecharQuandoSeguro,
    // LoL ainda na carga inicial (fechar a janela agora derrubaria o LoL)?
    carregando: () => lcu.conectado && faltaCarga() > 0,
    // Botão "Abrir client completo": pausa a opção enquanto o usuário usa a janela.
    pausar(ms = PAUSA_MAX_MS, motivo = 'pausado pelo botão abrir') {
      pausadoAte = Date.now() + Math.min(ms, PAUSA_MAX_MS); for (const t of timers) clearTimeout(t); timers.clear(); cancelarFechamento(); pararVigia(); log(motivo); avisarEstado()
    },
    // O botão abriu ou fechou a janela de verdade (o LoL aceitou o pedido).
    janelaAberta: () => definirJanela('aberta'),
    janelaFechada: () => terminarFechamento('fechada'),
    // Botão "Fechar client pesado": volta a valer.
    retomar() { if (pausadoAte) { pausadoAte = 0; avisarEstado() } },
  }
}
