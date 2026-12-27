// Filtro de voz: as "Skins de Voz" das Configurações do LoL (motor Voicemod, dentro do Riot Client).
// Usa os mesmos pedidos da tela oficial (plugin rcp-fe-lol-settings). Ver docs/voice.md, "Filtro de voz".
//
// Cuidados:
// - o LoL separa a voz escolhida de "quem ouve". Voz escolhida com "ninguém" não muda nada, e a pessoa acharia que
//   está com a voz trocada. Por isso, ao escolher uma voz com "ninguém", o app liga para o grupo e o time;
// - depois de mudar, relê: só diz que valeu se o LoL confirmar;
// - o teste ("ouvir como fica") devolve o microfone no fone; para sozinho, mesmo se a janela do app sumir.
import { ErroUsuario } from './acoes.js'

const GRUPO = '/lol-premade-voice/v1'
const TIME = '/lol-team-voice/v1'
const PREFERENCIAS = '/lol-settings/v2/account/LCUPreferences/lol-premade-voice'
const LIGADO_PELA_RIOT = '/lol-client-config/v3/client-config/lol.client_settings.voice_skins.enabled'
const QUEM = ['ninguem', 'time', 'grupoETime']

export function criarFiltroVoz(lcu, { limiteTesteMs = 30000, esperaMs = 200, tentativas = 10 } = {}) {
  let ocupado = false
  let timerTeste = null

  async function obter(caminho) {
    try {
      const r = await lcu.pedir('GET', caminho)
      return r.status >= 200 && r.status < 300 ? r.dados : null
    } catch { return null }
  }
  async function mandar(metodo, caminho, corpo) {
    try {
      const r = await lcu.pedir(metodo, caminho, corpo)
      return r.status >= 200 && r.status < 300
    } catch { return false }
  }
  function exigirLol() {
    if (!lcu.conectado) throw new ErroUsuario('O LoL não está conectado.', 409)
  }

  // null = o LoL não informou
  async function lerEscolha() {
    const [ajustes, pref] = await Promise.all([obter(`${GRUPO}/settings`), obter(PREFERENCIAS)])
    if (!ajustes) return null
    const p = pref?.data || {}
    return {
      voz: typeof ajustes.voiceFontId === 'string' ? ajustes.voiceFontId : '',
      quem: p.voiceFontEnabledForParty ? 'grupoETime' : p.voiceFontEnabledForTeam ? 'time' : 'ninguem',
    }
  }

  async function lerVozes() {
    const l = await obter(`${TIME}/voice-fonts`)
    return (Array.isArray(l) ? l : [])
      .filter((v) => v && typeof v.id === 'string' && v.id)
      .map((v) => ({ id: v.id, nome: String(v.name || v.id), pronta: v.fetchStatus === 'Loaded' }))
  }

  async function consultar() {
    exigirLol()
    const [escolha, vozes, ligado, pcServe, status] = await Promise.all([
      lerEscolha(), lerVozes(), obter(LIGADO_PELA_RIOT), obter(`${TIME}/voice-fonts/hardware-supported`), obter(`${TIME}/voice-fonts/status`),
    ])
    let motivo = null
    if (!escolha) motivo = 'O LoL ainda não carregou as opções de voz. Tente de novo em instantes.'
    else if (ligado === false) motivo = 'A Riot não liberou o filtro de voz para a sua conta ou região.'
    else if (pcServe === false) motivo = 'O LoL diz que este PC não aguenta o filtro de voz.'
    else if (!vozes.length) motivo = status === 'ready' ? 'O LoL não ofereceu nenhuma voz para a sua conta.' : 'O LoL ainda está carregando as vozes. Abra de novo em instantes.'
    return { disponivel: !motivo, motivo, voz: escolha?.voz ?? '', quem: escolha?.quem ?? 'ninguem', vozes, testando: timerTeste !== null }
  }

  // Mesma ordem da tela oficial: ao ligar para o grupo, o time vai antes; ao desligar, o grupo sai antes.
  async function mandarQuem(quem) {
    const grupo = [`${GRUPO}/session`, quem === 'grupoETime']
    const time = [`${TIME}/session`, quem !== 'ninguem']
    for (const [caminho, valor] of quem === 'grupoETime' ? [time, grupo] : [grupo, time]) {
      if (!(await mandar('PUT', caminho, valor))) return false
    }
    return true
  }
  const mandarVoz = (voz) => mandar('PUT', `${GRUPO}/self/voiceFont`, voz)

  // O LoL responde antes de aplicar: relê algumas vezes até bater.
  async function confirmar(alvo) {
    for (let i = 0; i < tentativas; i++) {
      const e = await lerEscolha()
      if (e && e.voz === alvo.voz && e.quem === alvo.quem) return true
      await new Promise((ok) => setTimeout(ok, esperaMs))
    }
    return false
  }

  // { voz?: id ('' = sem filtro), quem?: 'ninguem' | 'time' | 'grupoETime' }
  async function alterar(c) {
    const { voz, quem } = c || {}
    if (voz === undefined && quem === undefined) throw new ErroUsuario('Opção inválida.')
    if (voz !== undefined && typeof voz !== 'string') throw new ErroUsuario('Opção inválida.')
    if (quem !== undefined && !QUEM.includes(quem)) throw new ErroUsuario('Opção inválida.')
    exigirLol()
    if (ocupado) throw new ErroUsuario('Aguarde: ainda salvando a opção anterior.', 409)
    ocupado = true
    try {
      if (voz) {
        const v = (await lerVozes()).find((x) => x.id === voz)
        if (!v) throw new ErroUsuario('Essa voz não está disponível no LoL.')
        if (!v.pronta) throw new ErroUsuario('O LoL ainda está carregando essa voz. Tente de novo em instantes.', 409)
      }
      const antes = await lerEscolha()
      if (!antes) throw new ErroUsuario('O LoL ainda não carregou as opções de voz. Tente de novo em instantes.', 409)
      const alvo = { voz: voz ?? antes.voz, quem: quem ?? antes.quem }
      if (voz && quem === undefined && alvo.quem === 'ninguem') alvo.quem = 'grupoETime'

      let ok = true
      if (alvo.quem !== antes.quem) ok = await mandarQuem(alvo.quem)
      if (ok && alvo.voz !== antes.voz) ok = await mandarVoz(alvo.voz)
      if (!ok || !(await confirmar(alvo))) {
        if (alvo.voz !== antes.voz) await mandarVoz(antes.voz)
        if (alvo.quem !== antes.quem) await mandarQuem(antes.quem)
        throw new ErroUsuario('O LoL não confirmou a mudança. Tentei deixar como estava: confira antes de falar.', 409)
      }
    } finally { ocupado = false }
    return consultar()
  }

  // ---- Ouvir como fica (o teste de microfone do LoL, com o filtro) ----
  async function pararTeste() {
    if (timerTeste === null) return
    clearTimeout(timerTeste)
    timerTeste = null
    if (!(await mandar('DELETE', `${GRUPO}/mic-test`))) console.warn('[voz] o LoL não confirmou o fim do teste de voz')
  }

  async function testar(c) {
    if (typeof c?.ligado !== 'boolean') throw new ErroUsuario('Opção inválida.')
    if (!c.ligado) { await pararTeste(); return { testando: false } }
    exigirLol()
    if (timerTeste !== null) return { testando: true, limiteMs: limiteTesteMs }
    const [escolha, grupo, time] = await Promise.all([lerEscolha(), obter(`${GRUPO}/participants`), obter(`${TIME}/session`)])
    if (!escolha?.voz) throw new ErroUsuario('Escolha uma voz primeiro.', 409)
    // a tela oficial também não deixa testar dentro de uma sala de voz
    if ((Array.isArray(grupo) && grupo.length) || time?.participants?.length) throw new ErroUsuario('Saia da sala de voz para testar.', 409)
    timerTeste = setTimeout(pararTeste, limiteTesteMs)
    timerTeste.unref?.()
    if (!(await mandar('POST', `${GRUPO}/mic-test`))) {
      await pararTeste()
      throw new ErroUsuario('O LoL não deixou testar agora.', 409)
    }
    return { testando: true, limiteMs: limiteTesteMs }
  }

  return { consultar, alterar, testar }
}
