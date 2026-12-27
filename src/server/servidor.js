// Servidor local da janelinha. Só o dono do PC acessa:
// escuta só em 127.0.0.1, confere o Host (anti DNS-rebinding) e exige a chave aleatória
// em toda rota de dados. A chave chega à página pelo fragmento da URL (#CHAVE), que nunca vai para log.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { ErroUsuario } from '../features/acoes.js'
import { criarHonra } from '../features/honra.js'
import { criarPerfil } from '../features/perfil.js'
import { criarColecao } from '../features/colecao.js'
import { criarInventario } from '../features/inventario.js'
import { criarSaguoes } from '../features/personalizada.js'
import { criarTftVisual } from '../features/tftVisual.js'
import { criarEstatisticas } from '../features/estatisticas.js'
import { criarJogadores } from '../features/jogadores.js'
import { criarReplays } from '../features/replays.js'
import { criarPrivacidade } from '../features/privacidade.js'
import { criarPasse } from '../features/passe.js'
import { criarMissoes } from '../features/missoes.js'
import { criarVoltaSala } from '../features/voltaSala.js'
import { obterConfig } from '../features/config.js'
import { criarFiltroVoz } from '../features/filtroVoz.js'
import { criarChatSala } from '../features/chatSala.js'
import { chatsDeSalaAbertos } from '../lcu/riotclient.js'
import { criarConversas } from '../features/conversas.js'
import { criarAmigosGerenciar } from '../features/amigosGerenciar.js'
import { criarLoja } from '../features/loja.js' // loja
import { criarEspolios } from '../features/espolios.js'
import { criarVitrine, imagemDaLoja } from '../features/vitrine.js'
import { criarNovidades, imagemDaNoticia, siteDaRiot } from '../features/novidades.js'
import { criarClash } from '../features/clash.js'
import { criarClassico } from '../features/classico.js'
import { criarClienteLol } from '../features/clienteLol.js'

const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'",
  "connect-src 'self'", "img-src 'self' data:", "font-src 'self'", "media-src 'self'",
  'frame-src https://embed.rgpub.io', // só as notas de atualização, que o client também mostra assim
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ')
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ttf': 'font/ttf','.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
}
const MAX_CORPO = 64 * 1024
const MAX_CLIENTES_SSE = 10
// Caminho de imagem do client: só a área de recursos do jogo, só caracteres seguros.
// as imagens só mudam com o patch: a janela guarda por um dia em vez de pedir de novo a cada desenho
const GUARDAR_IMG = 'private, max-age=86400'
// arte animada (vídeo sem som) do Santuário: mesma área de recursos, só .webm
const CAMINHO_VIDEO = /^\/lol-game-data\/assets\/[A-Za-z0-9_\-./]+\.webm$/i
const CAMINHO_IMG = /^\/lol-game-data\/assets\/[A-Za-z0-9_\-./]+\.(png|jpg|jpeg|webp|svg)$/i

export function criarServidor({ lcu, estado, acoes, automatico, gravador, pastaUi, porta, chave, pedidosPartida = () => 0, gravacao, aoAbrirJanela, aoFecharJanela, esperaJanelaMs = 12000 }) {
  let semJanela = null
  const CHAVE = chave || randomBytes(24).toString('base64url')
  const bufChave = Buffer.from(CHAVE)
  let hosts = new Set()
  const clientes = new Set()
  const honra = criarHonra(lcu, estado)
  const voltaSala = criarVoltaSala({ obterConfig, voltar: () => acoes.fimVoltar({ jogarNovamente: true }), emitir: (t, d) => emitir(t, d) })
  const perfil = criarPerfil(lcu, estado)
  const colecao = criarColecao(lcu)
  const inventario = criarInventario(lcu)
  const saguoes = criarSaguoes(lcu)
  const tftVisual = criarTftVisual(lcu)
  const estatisticas = criarEstatisticas(lcu, acoes)
  const jogadores = criarJogadores(lcu)
  const replays = criarReplays(lcu, estado)
  const privacidade = criarPrivacidade(lcu, estado)
  const filtroVoz = criarFiltroVoz(lcu)

  function chaveOk(valor) {
    const a = Buffer.from(String(valor || ''))
    return a.length === bufChave.length && timingSafeEqual(a, bufChave)
  }

  // ---------- eventos (SSE) ----------
  function emitir(tipo, dados) {
    if (tipo === 'fase') honra.mudarFase(dados.faseClient)
    const linha = `data: ${JSON.stringify({ tipo, dados })}\n\n`
    for (const res of clientes) { try { res.write(linha) } catch {} }
    voltaSala.observar(tipo, dados)
  }
  // Tudo o que uma janela recém-aberta precisa saber.
  const fotografia = () => [...estado.fotografia(), { tipo: 'voltaSala', dados: voltaSala.estado() }]
  setInterval(() => { for (const res of clientes) { try { res.write(': ok\n\n') } catch {} } }, 20000).unref()

  // ---------- rotas ----------
  const rotas = new Map() // "METODO caminho" -> fn(corpo, req)
  const rota = (metodo, caminho, fn) => rotas.set(`${metodo} ${caminho}`, fn)

  rota('GET', '/api/estado', async () => fotografia())
  rota('GET', '/api/filas', () => acoes.filas())
  rota('GET', '/api/campeoes', () => acoes.campeoes())
  rota('GET', '/api/feiticos', () => acoes.feiticos())
  rota('GET', '/api/runas', () => acoes.runas())
  rota('GET', '/api/config', () => acoes.config())
  rota('GET', '/api/honra', () => honra.consultar())
  rota('POST', '/api/honra', (c) => honra.votar(c))
  rota('POST', '/api/honra/concluir', (c) => honra.concluir(c))
  rota('POST', '/api/config', async (c) => { const r = await acoes.salvarConfig(c); voltaSala.configMudou(); return r })
  rota('POST', '/api/lobby/criar', (c) => acoes.criarLobby(c))
  rota('POST', '/api/lobby/modo', (c) => acoes.trocarModo(c))
  rota('POST', '/api/lobby/personalizada', (c) => acoes.criarPersonalizada(c))
  rota('GET', '/api/lobby/personalizada/opcoes', () => acoes.opcoesSalaPersonalizada())
  rota('POST', '/api/lobby/torneio', (c) => acoes.codigoTorneio(c))
  rota('POST', '/api/lobby/posicoes', (c) => acoes.ordemPosicoes(c))
  rota('GET', '/api/lobby/saguoes', () => saguoes.lista())
  rota('POST', '/api/lobby/saguoes/entrar', (c) => saguoes.entrar(c))
  rota('POST', '/api/lobby/sair', () => acoes.sairLobby())
  rota('POST', '/api/lobby/cancelar-selecao', () => acoes.cancelarSelecaoPersonalizada())
  rota('POST', '/api/fila/entrar', () => acoes.entrarFila())
  rota('POST', '/api/fila/sair', () => acoes.sairFila())
  rota('POST', '/api/partida/aceitar', () => acoes.aceitar())
  rota('POST', '/api/partida/recusar', () => acoes.recusar())
  // Bug 17: clique manual na seleção desliga o automático daquele tipo ANTES do pedido ao client.
  const manual = (tipo) => { try { automatico?.manual?.(tipo) } catch { /* nunca bloqueia a ação */ } }
  rota('POST', '/api/selecao/escolher', (c) => { manual('pick'); return acoes.escolher(c) })
  rota('POST', '/api/selecao/banir', (c) => { manual('ban'); return acoes.banir(c) })
  rota('POST', '/api/selecao/confirmar', (c) => { manual('pick'); return acoes.confirmar(c) })
  rota('POST', '/api/selecao/feiticos', (c) => acoes.feiticosSelecao(c))
  rota('POST', '/api/selecao/runas', (c) => acoes.runasSelecao(c))
  rota('GET', '/api/selecao/runas-recomendadas', () => acoes.runasRecomendadas())
  rota('POST', '/api/selecao/runas-recomendadas', (c) => acoes.aplicarRunasRecomendadas(c))
  rota('GET', '/api/selecao/build', (c, req) => acoes.verBuild({ rota: new URL(req.url, 'http://127.0.0.1').searchParams.get('rota') }))
  rota('POST', '/api/selecao/build/runas', (c) => acoes.importarRunas(c))
  rota('POST', '/api/selecao/build/itens', (c) => acoes.importarItens(c))
  // janela de build (só leitura, fora apagar os itens do próprio app)
  rota('GET', '/api/build/contexto', async () => ({ ...(await estatisticas.contexto()), verJogadores: pedidosPartida() })) // muda a cada Ctrl+X
  rota('GET', '/api/build/jogadores', () => jogadores.ver())
  rota('GET', '/api/build/tier', () => estatisticas.tier())
  rota('POST', '/api/build/campeao', (c) => estatisticas.campeao(c))
  rota('POST', '/api/build/aprimoramentos', (c) => estatisticas.aprimoramentos(c))
  rota('POST', '/api/build/cartas-arena', (c) => estatisticas.rankingArena(c))
  rota('POST', '/api/selecao/build/feiticos', (c) => acoes.importarFeiticos(c))
  rota('POST', '/api/build/apagar-itens', () => acoes.apagarItens())
  rota('POST', '/api/selecao/intencao-ban', (c) => { manual('ban'); return acoes.intencaoBan(c) })
  rota('GET', '/api/selecao/skins', () => acoes.skins())
  rota('POST', '/api/selecao/skin', (c) => acoes.skinSelecao(c))
  rota('POST', '/api/selecao/aleatorio', () => { manual('pick'); return acoes.aleatorio() })
  rota('POST', '/api/selecao/banco', (c) => { manual('pick'); return acoes.banco(c) })
  rota('POST', '/api/selecao/troca', (c) => acoes.troca(c)) // trocas com aliado: só por clique do usuário
  rota('POST', '/api/lobby/rotas', (c) => acoes.rotas(c))
  rota('GET', '/api/lobby/bots', () => acoes.botsDisponiveis())
  rota('POST', '/api/lobby/bot', (c) => acoes.bot(c))
  rota('GET', '/api/lobby/elos', () => acoes.elosSala())
  rota('POST', '/api/lobby/link', () => acoes.linkSala())
  rota('POST', '/api/lobby/escolhas', (c) => acoes.escolhasRapidas(c)) // Jogo Dinâmico
  rota('POST', '/api/lobby/equipe', (c) => acoes.trocarEquipe(c)) // Arena: vaga; personalizada: time
  rota('POST', '/api/lobby/acesso', (c) => acoes.acessoSala(c)) // sala aberta/fechada
  rota('POST', '/api/lobby/promover', (c) => acoes.promoverMembro(c))
  rota('POST', '/api/lobby/expulsar', (c) => acoes.expulsarMembro(c))
  rota('POST', '/api/partida/reconectar', () => acoes.reconectar())
  rota('POST', '/api/fim/voltar', (c) => { voltaSala.cancelar(); return acoes.fimVoltar(c) })
  rota('POST', '/api/fim/cancelar-volta', () => voltaSala.cancelar())
  rota('POST', '/api/amigos/convidar', (c) => acoes.convidar(c))
  rota('POST', '/api/amigos/entrar-sala', (c) => acoes.entrarSalaAmigo(c))
  rota('POST', '/api/convites/aceitar', (c) => acoes.aceitarConvite(c))
  rota('POST', '/api/convites/recusar', (c) => acoes.recusarConvite(c))
  if (automatico) {
    rota('POST', '/api/automatico/cancelar', () => automatico.cancelar())
    rota('POST', '/api/selecao/auto/cancelar', () => automatico.cancelar()) // nome usado pela UI
  }
  rota('POST', '/api/selecao/dodge', (c) => acoes.dodge(c))
  rota('POST', '/api/selecao/bravura', (c) => { manual('pick'); return acoes.bravura(c) })
  rota('GET', '/api/historico', () => estado.posJogo.historico().catch((e) => {
    console.warn('[historico] não carregou:', e.message)
    throw new ErroUsuario('Não consegui carregar o histórico agora.', 503)
  }))
  if (gravador) {
    rota('POST', '/api/gravador/iniciar', (c) => gravador.iniciar(c))
    rota('POST', '/api/gravador/parar', () => gravador.parar())
    rota('GET', '/api/gravador/estado', () => gravador.estado())
  }
  // POST só para o puuid ir no corpo (nem endereço nem log); as duas apenas leem
  rota('POST', '/api/perfil/ver', (c) => perfil.ver(c))
  rota('GET', '/api/colecao', () => colecao.maestrias())
  rota('GET', '/api/colecao/retratos', () => colecao.retratos())
  rota('GET', '/api/carteira', () => colecao.carteira())
  rota('GET', '/api/colecao/eternos', () => inventario.eternos())
  rota('GET', '/api/colecao/feiticos', () => inventario.feiticos())
  rota('GET', '/api/colecao/runas', () => inventario.runas())
  rota('GET', '/api/colecao/arsenais', () => inventario.arsenais())
  rota('GET', '/api/colecao/equipado', () => inventario.equipado())
  for (const acao of ['lista', 'equipar', 'criarRuna', 'salvarRuna', 'usarRuna', 'apagarRuna', 'criarArsenal', 'apagarArsenal']) rota('POST', `/api/colecao/${acao}`, (c) => inventario[acao](c))
  rota('POST', '/api/colecao/salvarArsenal', (c) => inventario.salvarArsenal(c))
  rota('GET', '/api/colecao/campeoes', () => colecao.campeoes())
  rota('GET', '/api/sua-loja', () => colecao.suaLoja())
  rota('POST', '/api/sua-loja/revelar', (c) => colecao.revelarOferta(c))
  rota('POST', '/api/sua-loja/comprar', (c) => colecao.comprarOferta(c)) // gasta RP: só com confirmar: true
  const novidades = criarNovidades(lcu) // a página inicial do client, só leitura
  rota('GET', '/api/novidades', () => novidades.lista())
  rota('GET', '/api/modos', () => novidades.modos())
  rota('POST', '/api/abrir-site', ({ url } = {}) => { // só páginas da Riot, no navegador da pessoa
    const site = siteDaRiot(url)
    if (!site) throw new ErroUsuario('Endereço inválido.', 400)
    if (!process.env.SEM_NAVEGADOR) spawn('explorer.exe', [site], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
    return { ok: true }
  })
  rota('POST', '/api/novidades', (c) => novidades.pagina(c))
  const clash = criarClash(lcu) // só leitura
  rota('GET', '/api/clash/historico', () => clash.historico())
  rota('POST', '/api/clash/vencedores', (c) => clash.vencedores(c))
  rota('GET', '/api/clash/recompensas', () => clash.recompensas())
  const classico = criarClassico(lcu) // só leitura
  for (const a of ['resumo', 'campeoes', 'runas']) rota('GET', `/api/classico/${a}`, () => classico[a]())
  const clienteLol = criarClienteLol(lcu, estado)
  rota('GET', '/api/config-lol', () => clienteLol.consultar())
  rota('POST', '/api/config-lol', (c) => clienteLol.alterar(c))
  rota('POST', '/api/config-lol/microfone', (c) => clienteLol.microfone(c))
  rota('POST', '/api/config-lol/restaurar', (c) => clienteLol.restaurar(c))
  rota('GET', '/api/config-lol/atalhos', () => clienteLol.atalhos())
  rota('POST', '/api/config-lol/atalhos', (c) => clienteLol.mudarAtalho(c))
  rota('GET', '/api/tft/visual', () => tftVisual.tipos())
  rota('POST', '/api/tft/visual', (c) => tftVisual.ver(c))
  rota('POST', '/api/tft/visual/escolher', (c) => tftVisual.escolher(c))
  for (const a of ['situacao', 'baixar', 'assistir']) rota('POST', `/api/replays/${a}`, (c) => replays[a](c))
  rota('GET', '/api/destaques', () => replays.destaques())
  rota('POST', '/api/destaques/mostrar', (c) => replays.mostrarDestaque(c))
  rota('GET', '/api/clash', () => replays.clash())
  rota('POST', '/api/colecao/skins', (c) => colecao.skins(c))
  rota('POST', '/api/perfil/historico', (c) => perfil.historico(c))
  rota('GET', '/api/perfil/icones', () => acoes.icones())
  rota('POST', '/api/perfil/icone', (c) => acoes.trocarIcone(c))
  rota('POST', '/api/client/fechar-ux', () => acoes.fecharUx())
  rota('POST', '/api/client/abrir-ux', () => acoes.abrirUx())
  rota('GET', '/api/client/manter-fechado', () => (acoes.janelaLolEstado ? acoes.janelaLolEstado() : { ligado: false, pausado: false, pausadoAte: null }))
  rota('POST', '/api/client/fechar-riot', () => acoes.fecharRiot())
  rota('GET', '/api/client/abrir-lol', () => acoes.abrirLolEstado())
  rota('POST', '/api/client/abrir-lol', () => acoes.abrirLol())
  rota('POST', '/api/client/abrir-riot', () => acoes.abrirRiot())
  const passe = criarPasse(lcu, estado)
  rota('GET', '/api/passe', () => passe.consultar())
  const missoes = criarMissoes(lcu, estado) // só leitura
  rota('GET', '/api/missoes', () => missoes.ver())
  rota('POST', '/api/passe/resgatar', () => passe.resgatar())
  rota('GET', '/api/privacidade', () => privacidade.consultar())
  rota('POST', '/api/privacidade', (c) => privacidade.alterar(c))
  rota('GET', '/api/privacidade/voz', () => filtroVoz.consultar())
  rota('POST', '/api/privacidade/voz', (c) => filtroVoz.alterar(c))
  rota('POST', '/api/privacidade/voz/testar', (c) => filtroVoz.testar(c))
  // Chat de texto da sala (avisar os amigos: pronto, espera, etc.)
  const chatSala = criarChatSala(lcu, estado, (t, d) => emitir(t, d), { chatsDoRiot: chatsDeSalaAbertos })
  rota('GET', '/api/chat-sala', () => chatSala.estado())
  rota('POST', '/api/chat-sala/enviar', (c) => chatSala.enviar(c))
  // Chats privados: só com amigos já adicionados
  const conversas = criarConversas(lcu, (t, d) => emitir(t, d))
  rota('GET', '/api/conversas', () => conversas.estado())
  rota('POST', '/api/conversas/abrir', (c) => conversas.abrir(c))
  rota('POST', '/api/conversas/fechar', () => conversas.fechar())
  rota('POST', '/api/conversas/enviar', (c) => conversas.enviar(c))
  // Adicionar, excluir e bloquear amigos: só por clique, uma pessoa por vez
  const amigosGerenciar = criarAmigosGerenciar(lcu)
  rota('GET', '/api/amigos/gerenciar', () => amigosGerenciar.listar())
  rota('GET', '/api/amigos/recentes', () => amigosGerenciar.recentes())
  rota('GET', '/api/amigos/sugeridos', () => amigosGerenciar.sugeridos())
  for (const a of ['adicionar', 'responder', 'excluir', 'bloquear', 'desbloquear']) rota('POST', `/api/amigos/${a}`, (c) => amigosGerenciar[a](c))

  // loja antiga (promoções e mítica): só para ver
  const loja = criarLoja(lcu, estado)
  rota('GET', '/api/loja', () => loja.ver())
  const espolios = criarEspolios(lcu, estado) // só leitura
  rota('GET', '/api/espolios', () => espolios.ver())
  rota('POST', '/api/espolios/chances', (c) => espolios.chances(c))
  const vitrine = criarVitrine(lcu, estado) // a Loja completa, só leitura
  rota('POST', '/api/loja/aba', (c) => vitrine.ver(c))
  rota('POST', '/api/loja/comprar', (c) => vitrine.comprar(c)) // gasta RP/essência: só com confirmar: true

  // Ponto de encaixe da sessão de voice: src/voice/index.js exporta registrar(ctx).
  async function carregarVoice() {
    const arq = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'voice', 'index.js')
    if (!fs.existsSync(arq)) return
    try {
      const mod = await import(pathToFileURL(arq).href)
      const registrar = mod.registrar || mod.default
      if (typeof registrar !== 'function') return
      await registrar({
        lcu, emitir, ErroUsuario,
        rota: (metodo, caminho, fn) => {
          if (!['GET', 'POST'].includes(metodo) || !/^\/api\/voice(\/[a-z0-9-]+)*$/.test(caminho)) throw new Error(`rota de voice inválida: ${caminho}`)
          rota(metodo, caminho, fn)
        },
      })
      console.log('[nexo] módulo de voice carregado')
    } catch (e) {
      console.error('[nexo] voice não carregou:', e.message) // o resto do app segue funcionando
    }
  }

  // ---------- utilidades ----------
  function json(res, status, obj) {
    const corpo = JSON.stringify(obj ?? null)
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(corpo) })
    res.end(corpo)
  }
  function lerCorpo(req) {
    return new Promise((ok, falha) => {
      const tipo = String(req.headers['content-type'] || '')
      const partes = []; let total = 0
      req.on('data', (c) => {
        total += c.length
        if (total > MAX_CORPO) { falha(new ErroUsuario('Pedido grande demais.', 413)); req.destroy(); return }
        partes.push(c)
      })
      req.on('end', () => {
        const txt = Buffer.concat(partes).toString('utf8')
        if (!txt) return ok({})
        if (!tipo.startsWith('application/json')) return falha(new ErroUsuario('Envie JSON.', 415))
        try {
          const v = JSON.parse(txt)
          ok(v && typeof v === 'object' && !Array.isArray(v) ? v : {})
        } catch { falha(new ErroUsuario('JSON inválido.')) }
      })
      req.on('error', falha)
    })
  }

  function servirArquivo(req, res, caminhoUrl) {
    let rel
    try { rel = decodeURIComponent(caminhoUrl) } catch { return res.writeHead(400).end() }
    if (rel === '/' || rel === '') rel = '/cliente.html'
    const raiz = path.resolve(pastaUi)
    const arq = path.resolve(raiz, '.' + rel)
    if (!arq.startsWith(raiz + path.sep)) return res.writeHead(403).end()
    const tipo = TIPOS[path.extname(arq).toLowerCase()]
    if (!tipo) return res.writeHead(404).end()
    fs.readFile(arq, (err, dados) => { // relido a cada pedido: F5 mostra a versão nova da UI
      if (err) {
        if (rel === '/cliente.html') {
          res.writeHead(200, { 'Content-Type': TIPOS['.html'] })
          return res.end('<!doctype html><meta charset="utf-8"><title>Nexo</title><p>Interface ainda não instalada (pasta ui/ vazia).</p>')
        }
        return res.writeHead(404).end()
      }
      res.writeHead(200, { 'Content-Type': tipo })
      res.end(dados)
    })
  }

  // imagem de pacote/baú: só do site de imagens da loja da Riot, sem seguir desvio, sem mandar nada seu, até 8 MB (há pacote com foto de 6,5 MB)
  async function imagemLoja(res, endereco) {
    if (!endereco) return res.writeHead(400).end()
    try {
      const r = await fetch(endereco, { redirect: 'error', signal: AbortSignal.timeout(8000) })
      const tipo = r.headers.get('content-type') || ''
      if (!r.ok || !/^image\/(png|jpeg|webp)/.test(tipo) || Number(r.headers.get('content-length')) > 8e6) { r.body?.cancel(); return res.writeHead(404).end() }
      const partes = []; let total = 0
      for await (const p of r.body) { total += p.length; if (total > 8e6) return res.writeHead(404).end(); partes.push(p) }
      res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': GUARDAR_IMG })
      res.end(Buffer.concat(partes))
    } catch { res.writeHead(503).end() }
  }

  async function proxyImagem(res, url) {
    const p = url.searchParams.get('p') || ''
    if (p.startsWith('https:')) return imagemLoja(res, imagemDaLoja(p) || imagemDaNoticia(p))
    if (!CAMINHO_IMG.test(p) || p.includes('..') || p.includes('//')) return res.writeHead(400).end()
    try {
      const r = await lcu.obterBinario(p)
      if (r.status !== 200 || !/^image\//.test(r.tipo)) return res.writeHead(404).end()
      // SVG pode conter script: se for aberto direto como página, o sandbox impede que rode.
      if (/svg/i.test(r.tipo)) res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'")
      res.writeHead(200, { 'Content-Type': r.tipo, 'Cache-Control': GUARDAR_IMG })
      res.end(r.corpo)
    } catch { res.writeHead(503).end() }
  }

  // O LoL entrega o vídeo sempre inteiro; o navegador pede por pedaços (Range), então o corte é feito aqui.
  async function proxyVideo(req, res, url) {
    const p = url.searchParams.get('p') || ''
    if (!CAMINHO_VIDEO.test(p) || p.includes('..') || p.includes('//')) return res.writeHead(400).end()
    try {
      const r = await lcu.obterBinario(p, 16 * 1024 * 1024)
      if (r.status !== 200 || !/^video\/webm/.test(r.tipo)) return res.writeHead(404).end()
      const total = r.corpo.length
      const cab = { 'Content-Type': 'video/webm', 'Cache-Control': GUARDAR_IMG, 'Accept-Ranges': 'bytes' }
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
      if (!m) { res.writeHead(200, { ...cab, 'Content-Length': total }); return res.end(r.corpo) }
      const de = Number(m[1]), ate = Math.min(m[2] ? Number(m[2]) : total - 1, total - 1)
      if (de > ate) return res.writeHead(416, { 'Content-Range': `bytes */${total}` }).end()
      res.writeHead(206, { ...cab, 'Content-Length': ate - de + 1, 'Content-Range': `bytes ${de}-${ate}/${total}` })
      res.end(r.corpo.subarray(de, ate + 1))
    } catch { res.writeHead(503).end() }
  }

  // Vídeo gravado neste PC, aos pedaços (Range) para o player poder pular para os lances.
  function videoGravado(req, res, url) {
    let arq = null
    try { arq = gravacao?.arquivo(url.searchParams.get('id'), url.searchParams.get('a')) } catch {}
    if (!arq) return res.writeHead(400).end()
    let total
    try { total = fs.statSync(arq).size } catch { return res.writeHead(404).end() }
    const cab = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' }
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
    const de = m ? Number(m[1]) : 0, ate = m && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1
    if (de > ate) return res.writeHead(416, { 'Content-Range': `bytes */${total}` }).end()
    res.writeHead(m ? 206 : 200, { ...cab, 'Content-Length': ate - de + 1, ...(m ? { 'Content-Range': `bytes ${de}-${ate}/${total}` } : {}) })
    const fluxo = fs.createReadStream(arq, { start: de, end: ate })
    fluxo.on('error', () => res.destroy())
    res.on('close', () => fluxo.destroy())
    fluxo.pipe(res)
  }

  function abrirSse(req, res) {
    if (clientes.size >= MAX_CLIENTES_SSE) return res.writeHead(429).end()
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    res.write('retry: 2000\n\n')
    for (const ev of fotografia()) res.write(`data: ${JSON.stringify(ev)}\n\n`)
    clientes.add(res)
    clearTimeout(semJanela)
    aoAbrirJanela?.()
    req.on('close', () => {
      clientes.delete(res)
      // Janela fechada no X: sem nenhuma tela ligada por um tempo (recarregar e trocar de visual voltam antes).
      if (!clientes.size && aoFecharJanela) semJanela = setTimeout(aoFecharJanela, esperaJanelaMs)
    })
  }

  // ---------- servidor ----------
  const srv = http.createServer(async (req, res) => {
    try {
      if (!hosts.has(req.headers.host)) return res.writeHead(403).end()
      res.setHeader('Content-Security-Policy', CSP)
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('Cache-Control', 'no-store')
      // Outro site não consegue carregar nada daqui (nem para descobrir que o app está aberto).
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
      const url = new URL(req.url, 'http://127.0.0.1')

      if (!url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
        return servirArquivo(req, res, url.pathname)
      }

      // Chave no header x-chave; em GET também por ?k= (EventSource e <img> não mandam header).
      const chaveRecebida = req.headers['x-chave'] || (req.method === 'GET' ? url.searchParams.get('k') : '')
      if (!chaveOk(chaveRecebida)) return json(res, 401, { erro: 'chave inválida' })

      if (req.method === 'GET' && url.pathname === '/api/eventos') return abrirSse(req, res)
      if (req.method === 'GET' && url.pathname === '/api/img') return proxyImagem(res, url)
      if (req.method === 'GET' && url.pathname === '/api/video') return proxyVideo(req, res, url)
      if (req.method === 'GET' && url.pathname === '/api/gravacao/video') return videoGravado(req, res, url)

      const mHist = req.method === 'GET' && /^\/api\/historico\/(\d{1,20})$/.exec(url.pathname)
      if (mHist) {
        const r = await estado.posJogo.partida(mHist[1])
        return r ? json(res, 200, r) : json(res, 404, { erro: 'Partida não encontrada no histórico.' })
      }
      const fn = rotas.get(`${req.method} ${url.pathname}`)
      if (!fn) return json(res, 404, { erro: 'rota não existe' })
      const corpo = req.method === 'POST' ? await lerCorpo(req) : {}
      // Log de suporte: cada ação de botão (só o caminho e ids numéricos, nunca a config inteira).
      if (req.method === 'POST' && url.pathname !== '/api/config') {
        const ids = Object.entries(corpo || {}).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean').map(([k, v]) => `${k}=${v}`).join(' ')
        console.log(`[acao] ${url.pathname}${ids ? ' ' + ids : ''}`)
      }
      const resultado = await fn(corpo, req)
      json(res, 200, resultado ?? { ok: true })
    } catch (e) {
      if (res.headersSent) return res.end()
      if (e instanceof ErroUsuario) { console.warn(`[acao] ${String(req.url || '').split('?')[0]} recusada: ${e.message}`); return json(res, e.status, { erro: e.message }) }
      console.error('[nexo] erro interno:', e.message)
      json(res, 500, { erro: 'Erro interno. Tente de novo.' })
    }
  })

  function escutar() {
    return new Promise((ok, falha) => {
      srv.once('error', falha)
      srv.listen(porta, '127.0.0.1', () => {
        const p = srv.address().port
        hosts = new Set([`127.0.0.1:${p}`, `localhost:${p}`])
        ok({ porta: p, url: `http://127.0.0.1:${p}/#${CHAVE}` })
      })
    })
  }

  return { escutar, emitir, carregarVoice, rota, janelasAbertas: () => clientes.size, fechar: () => { chatSala.parar(); conversas.parar(); srv.close() }, chave: CHAVE }
}
