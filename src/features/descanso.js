// "Descansar durante a partida" (config `descansarNaPartida`, pedido 24/12): fecha a janelinha do Nexo
// (Edge, ~300 MB) quando o jogo começa e abre de novo no fim. O motor (node) continua ligado.
// Não consulta o LoL: só olha os eventos 'conexao' e 'fase' que o estado já manda para a janela.
//  - Só fecha na passagem para a partida. App aberto com o jogo já rodando: a pessoa quer ver a janela.
//  - Se ela reabrir a janela no meio da partida, fica aberta até o fim.
//  - Jogo caiu (Reconnect): abre, porque o botão de reconectar está na janela.
//  - LoL desconectou no meio: espera conectar de novo, ou o jogo fechar, para não abrir por cima dele.
//  - Enquanto a janela está fechada por aqui, o app não encerra (fechar no X encerra).
//  - Só reabre se foi este módulo que fechou.
const FECHAR_APOS_MS = 10 * 1000
const ABRIR_APOS_MS = 5 * 1000
const ABRIR_SEM_FASE_MS = 15 * 1000 // "None" também aparece quando uma leitura da fase falha; a conferência de 10 s corrige

// janelasAbertas(): quantas janelas estão ligadas ao app; fechar()/abrir() mexem na janela (index.js).
export function criarDescanso({ obterConfig, janelasAbertas, fechar, abrir, fecharAposMs = FECHAR_APOS_MS, abrirAposMs = ABRIR_APOS_MS, abrirSemFaseMs = ABRIR_SEM_FASE_MS,
  jogoAberto = null, vigiaMs = 30 * 1000, conferirMs = 10 * 1000, folgaAbrirMs = 30 * 1000 }) {
  let conectado = false, fase = null, fechouAqui = false, timer = null
  let vigia = null, conferencia = null, abrindoAte = 0
  const pararVigias = () => { clearInterval(vigia); clearTimeout(conferencia); vigia = conferencia = null }

  function agendar(fn, ms) {
    clearTimeout(timer)
    timer = setTimeout(async () => {
      timer = null
      try { await fn() } catch (e) { console.log(`[descanso] erro: ${e.message}`) }
    }, ms)
    timer.unref?.()
  }

  async function descansar() {
    if (!obterConfig().descansarNaPartida || janelasAbertas() === 0) return
    fechouAqui = true
    console.log('[descanso] partida começou: janela fechada')
    await fechar()
    // não fechou (outro navegador, por exemplo): desiste, para o X continuar encerrando o app
    conferencia = setTimeout(() => { if (janelasAbertas() > 0) fechouAqui = false }, conferirMs)
    conferencia.unref?.()
  }
  async function voltar() {
    pararVigias()
    if (!fechouAqui) return
    fechouAqui = false
    if (janelasAbertas() > 0) return // a pessoa já reabriu
    console.log('[descanso] fora da partida: janela aberta de novo')
    abrindoAte = Date.now() + folgaAbrirMs
    await abrir()
  }

  function observar(tipo, d) {
    if (tipo === 'conexao') {
      const agora = d?.status === 'conectado'
      if (agora === conectado) return
      conectado = agora
      fase = null
      clearTimeout(timer); timer = null
      clearInterval(vigia); vigia = null
      if (!agora && fechouAqui && jogoAberto) {
        vigia = setInterval(async () => { if (!await jogoAberto() && vigia) await voltar() }, vigiaMs)
        vigia.unref?.()
      }
    } else if (tipo === 'fase' && conectado) {
      const nova = d?.faseClient || 'None', anterior = fase
      if (nova === anterior) return
      fase = nova
      clearTimeout(timer); timer = null
      if (nova === 'InProgress') { if (anterior) agendar(descansar, fecharAposMs) }
      else if (nova !== 'GameStart' && fechouAqui) agendar(voltar, nova === 'None' ? abrirSemFaseMs : abrirAposMs)
    }
  }

  return {
    observar,
    // Uma janela ligou ao app: se foi a pessoa que abriu no meio do jogo, ela fica até o fim.
    janelaLigou() { abrindoAte = 0; if (fechouAqui) { pararVigias(); fechouAqui = false; console.log('[descanso] janela aberta no meio da partida: fica aberta') } },
    // A janela sumiu de propósito (ou está voltando): o app não pode encerrar por causa disso.
    deveFicarLigado: () => fechouAqui || Date.now() < abrindoAte,
  }
}
