// Avisos por fase (pedido 20/12): em cada momento da partida, conforme a aba Client, o app traz a janelinha
// para frente, mostra um aviso no canto da tela ou não faz nada. Não consulta o LoL: só olha os eventos que
// o estado já manda para a janela ('fase', 'partidaEncontrada', 'selecao'). Cada fase avisa uma vez só.
import { FASES_AVISO } from './config.js'

export const TEXTOS_AVISO = Object.freeze({
  fila: { titulo: 'Procurando partida', texto: 'Você entrou na fila.' },
  aceitar: { titulo: 'Partida encontrada!', texto: 'Aceite a partida.' },
  aceitarAuto: { titulo: 'Partida aceita!', texto: 'O aceite automático aceitou para você.' },
  intencao: { titulo: 'Declare sua intenção', texto: 'Marque o campeão que pretende jogar.' },
  banimento: { titulo: 'Sua vez de banir', texto: 'Escolha um campeão para banir.' },
  escolha: { titulo: 'Sua vez de escolher', texto: 'Escolha e confirme seu campeão.' },
  preparacao: { titulo: 'Preparação', texto: 'Confira runas e feitiços antes de começar.' },
})

// avisar(fase, modo, {titulo, texto}) é quem mexe na tela (index.js). Aqui só se decide quando.
export function criarAvisos({ obterConfig, avisar }) {
  let faseAnterior = 'None'
  const jaAvisou = new Set()

  function disparar(fase, textos) {
    if (jaAvisou.has(fase)) return
    jaAvisou.add(fase)
    const modo = obterConfig().avisos?.[fase] || 'nada'
    if (modo === 'nada' || !FASES_AVISO.includes(fase)) return
    console.log(`[aviso] ${fase}: ${modo}`)
    try { avisar(fase, modo, textos || TEXTOS_AVISO[fase]) } catch (e) { console.log(`[aviso] erro: ${e.message}`) }
  }

  // Ao sair da seleção (ou da fila), libera os avisos para a próxima vez.
  const limparSelecao = () => { for (const f of ['intencao', 'banimento', 'escolha', 'preparacao']) jaAvisou.delete(f) }

  function observar(tipo, d) {
    if (tipo === 'fase') {
      const f = d?.faseClient || 'None'
      if (f !== faseAnterior) {
        if (f !== 'Matchmaking') jaAvisou.delete('fila')
        if (f !== 'ReadyCheck') jaAvisou.delete('aceitar')
        if (f !== 'ChampSelect') limparSelecao()
        if (f === 'Matchmaking') disparar('fila')
        faseAnterior = f
      }
    } else if (tipo === 'partidaEncontrada') {
      if (!d) { jaAvisou.delete('aceitar'); return }
      if (d.recusou) return
      // Com o aceite automático ligado o aviso diz "aceita"; sem ele, "encontrada" (você ainda precisa aceitar).
      disparar('aceitar', obterConfig().aceiteAutomatico ? TEXTOS_AVISO.aceitarAuto : TEXTOS_AVISO.aceitar)
    } else if (tipo === 'selecao') {
      if (!d) { limparSelecao(); return }
      if (d.etapaClient === 'PLANNING') disparar('intencao')
      else if (d.etapaClient === 'FINALIZATION') disparar('preparacao')
      else if (d.minhaVez && d.fase === 'ban') disparar('banimento')
      else if (d.minhaVez && d.fase === 'pick') disparar('escolha')
    }
  }

  return { observar }
}
