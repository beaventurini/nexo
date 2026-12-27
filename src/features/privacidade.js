// Privacidade: as mesmas opções de chat e nomes das Configurações do LoL (dentro da partida).
// Lê e grava pela porta oficial do LoL (/lol-game-settings), igual à tela de configurações do LoL.
// Nunca escreve arquivo na pasta do LoL.
//
// Cuidados (pedido 20/12: "algumas opções podem não voltar atrás"):
// - só estas opções, com o tipo certo; nada além delas é enviado;
// - manda só a opção mudada (o LoL junta com o resto, sem tocar nas outras);
// - não muda durante a partida (o jogo tem a própria cópia e podia sobrescrever);
// - uma mudança por vez; depois relê e, se o LoL não aceitou, devolve o valor antigo.
import { ErroUsuario } from './acoes.js'

const CAMINHO = '/lol-game-settings/v1/game-settings'

// Tudo fica na seção HUD das configurações do jogo (game.cfg).
export const OPCOES = Object.freeze({
  // "Alterar visibilidade do chat": 0 só grupo, 1 mesma equipe, 2 todos (com /all).
  // A antiga ShowAllChannelChat ainda aparece no game.cfg, mas a tela do LoL não usa mais.
  ChatChannelVisibility: { tipo: 'num', valores: [0, 1, 2] },
  HidePlayerNames: { tipo: 'bool' }, // esconder os nicks dos outros jogadores
  ShowSummonerNames: { tipo: 'num', valores: [0, 1, 2] }, // em cima da barra de vida: 0 nada, 1 nick, 2 campeão
  ShowSummonerNamesInScoreboard: { tipo: 'bool' }, // nicks no placar (Tab)
  HideEnemySummonerEmotes: { tipo: 'bool' }, // esconder emotes dos inimigos
})

const EM_PARTIDA = new Set(['GameStart', 'InProgress', 'Reconnect', 'WaitingForStats'])

function valido(nome, valor) {
  const o = OPCOES[nome]
  if (!o) return false
  if (o.tipo === 'bool') return typeof valor === 'boolean'
  return Number.isInteger(valor) && o.valores.includes(valor)
}

function extrair(dados) {
  const hud = dados && typeof dados === 'object' ? dados.HUD : null
  const r = {}
  for (const nome of Object.keys(OPCOES)) {
    const v = hud ? hud[nome] : undefined
    r[nome] = valido(nome, v) ? v : null // null = o LoL não informou
  }
  return r
}

export function criarPrivacidade(lcu, estado) {
  let ocupado = false

  async function ler() {
    if (!lcu.conectado) throw new ErroUsuario('O LoL não está conectado.', 409)
    const r = await lcu.pedir('GET', CAMINHO)
    if (r.status !== 200) throw new ErroUsuario('O LoL ainda não carregou as configurações. Tente de novo em instantes.', 409)
    return extrair(r.dados)
  }

  async function consultar() {
    const fase = estado?.faseAtual ? estado.faseAtual() : null
    return { opcoes: await ler(), emPartida: EM_PARTIDA.has(fase) }
  }

  async function alterar(c) {
    const nome = c && c.nome
    const valor = c && c.valor
    if (!Object.hasOwn(OPCOES, nome) || !valido(nome, valor)) throw new ErroUsuario('Opção inválida.')
    if (estado?.faseAtual && EM_PARTIDA.has(estado.faseAtual())) {
      throw new ErroUsuario('Durante a partida não dá para mudar. Mude antes ou depois do jogo.', 409)
    }
    if (ocupado) throw new ErroUsuario('Aguarde: ainda salvando a opção anterior.', 409)
    ocupado = true
    try {
      const antes = await ler()
      if (antes[nome] === valor) return { opcoes: antes, emPartida: false }
      const r = await lcu.pedir('PATCH', CAMINHO, { HUD: { [nome]: valor } })
      if (r.status < 200 || r.status >= 300) throw new ErroUsuario('O LoL recusou a mudança. Nada foi alterado.', 409)
      // Mesmo passo da tela do LoL: pede para gravar (game.cfg e nuvem). Se não existir, a mudança já valeu.
      try { await lcu.pedir('POST', '/lol-game-settings/v1/save') } catch {}
      const depois = await ler()
      if (depois[nome] !== valor) {
        if (antes[nome] !== null) { try { await lcu.pedir('PATCH', CAMINHO, { HUD: { [nome]: antes[nome] } }) } catch {} }
        throw new ErroUsuario('O LoL não confirmou a mudança. Deixei como estava.', 409)
      }
      return { opcoes: depois, emPartida: false }
    } finally { ocupado = false }
  }

  return { consultar, alterar }
}
