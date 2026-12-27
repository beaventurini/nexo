// Volta sozinho para a sala depois da partida (config `voltarSalaSegundos`, pedido 24/12). 0 = desligado.
// Faz o mesmo que o botão "Jogar de novo", depois de uma contagem que dá para cancelar. Nunca entra na fila.
// Não consulta o LoL: só olha os eventos 'fase' e 'fimDeJogo' que o estado já manda para a janela.
//  - A contagem começa quando o placar aparece (na Arena, quem sai antes espera a partida acabar).
//  - Vale uma vez por partida: cancelou, clicou num botão ou já voltou, não conta de novo.
// Evento emitido: 'voltaSala' = null ou {ate (hora em ms)} ou {falhou: true}
const POS_JOGO = new Set(['WaitingForStats', 'PreEndOfGame', 'EndOfGame'])
const TENTATIVAS = 3
const ENTRE_TENTATIVAS_MS = 3000

export function criarVoltaSala({ obterConfig, voltar, emitir, entreTentativasMs = ENTRE_TENTATIVAS_MS }) {
  let noFim = false, placar = false, encerrada = false
  let timer = null, inicio = 0, atual = null

  function avisar(d) {
    if (JSON.stringify(d) === JSON.stringify(atual)) return
    atual = d
    emitir('voltaSala', d)
  }
  function parar() { clearTimeout(timer); timer = null; avisar(null) }

  function conferir() {
    const segundos = obterConfig().voltarSalaSegundos
    if (!noFim || !placar || encerrada || !segundos) return parar()
    inicio ||= Date.now()
    // Trocou o tempo no meio: conta desde que o placar apareceu, com pelo menos 3 s para cancelar.
    const ate = Math.max(inicio + segundos * 1000, atual?.ate ? Date.now() + 3000 : 0)
    clearTimeout(timer)
    timer = setTimeout(() => executar(1), Math.max(0, ate - Date.now()))
    avisar({ ate })
  }

  async function executar(tentativa) {
    timer = null
    encerrada = true
    try {
      await voltar()
      console.log('[volta-sala] voltou para a sala sozinho')
      avisar(null)
    } catch (e) {
      console.log(`[volta-sala] tentativa ${tentativa} falhou: ${e.message}`)
      if (!noFim) return
      if (tentativa < TENTATIVAS && atual) timer = setTimeout(() => executar(tentativa + 1), entreTentativasMs)
      else if (atual) avisar({ falhou: true })
    }
  }

  return {
    observar(tipo, d) {
      if (tipo === 'fase') {
        const fase = d?.faseClient || 'None'
        noFim = POS_JOGO.has(fase)
        // "None" também aparece quando uma leitura da fase falha: não esquece um cancelamento por causa dela.
        if (!noFim) { inicio = 0; if (fase !== 'None') encerrada = false; parar() }
        else if (!timer && !encerrada) conferir()
      } else if (tipo === 'fimDeJogo') {
        placar = !!d && !d.aguardando
        if (!timer && !encerrada) conferir()
      }
    },
    // A opção mudou: liga, desliga ou refaz a contagem na hora.
    configMudou() {
      if (!encerrada) conferir()
      else if (!obterConfig().voltarSalaSegundos) parar()
    },
    // Botão "Cancelar", ou o jogador escolheu o que fazer pelos botões do pós-jogo.
    cancelar() {
      if (noFim) encerrada = true
      parar()
      return { ok: true }
    },
    estado: () => atual,
  }
}
