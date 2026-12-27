// Saguões de partida personalizada: a lista pública do LoL e entrar num deles. Só busca quando a aba pede.
import { ErroUsuario } from './acoes.js'

const MAPAS = { 11: "Summoner's Rift", 12: 'Howling Abyss', 453: 'Rift Clássico', 22: 'TFT' }

export function criarSaguoes(lcu, espera = 1500) {
  async function chamar(metodo, caminho, corpo) {
    try { return await lcu.pedir(metodo, caminho, corpo) } catch { return null }
  }
  const ok = (r) => r && r.status >= 200 && r.status < 300

  async function ler() {
    const r = await chamar('GET', '/lol-lobby/v1/custom-games')
    if (!ok(r) || !Array.isArray(r.dados)) throw new ErroUsuario('Não consegui carregar os saguões.', 503)
    return r.dados
  }

  return {
    async lista() {
      await chamar('POST', '/lol-lobby/v1/custom-games/refresh')
      await new Promise((fim) => setTimeout(fim, espera)) // o LoL leva um instante para trazer a lista nova
      return (await ler()).map((s) => ({
        id: String(s.partyId || ''), nome: s.lobbyName || '', dono: s.ownerDisplayName || '', mapa: MAPAS[s.mapId] || '',
        jogadores: s.filledPlayerSlots || 0, max: s.maxPlayerSlots || 0,
        espectadores: s.filledSpectatorSlots || 0, maxEspectadores: s.spectatorPolicy === 'NONE' || s.spectatorPolicy === 'NotAllowed' ? 0 : s.maxSpectatorSlots || 0,
        senha: !!s.hasPassword,
      })).filter((s) => s.id)
    },
    async entrar({ id, senha } = {}) {
      if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id)) throw new ErroUsuario('Saguão inválido.', 400)
      const s = typeof senha === 'string' ? senha.slice(0, 20) : ''
      const sala = (await ler()).find((x) => x.partyId === id)
      if (!sala) throw new ErroUsuario('Esse saguão não está mais na lista. Atualize.', 404)
      if (sala.hasPassword && !s) throw new ErroUsuario('Esse saguão tem senha.', 400)
      const r = await chamar('POST', `/lol-lobby/v2/party/${encodeURIComponent(id)}/join`, sala.hasPassword ? { lobbyPassword: s } : {})
      if (!ok(r)) throw new ErroUsuario(sala.hasPassword ? 'Não entrou. Confira a senha.' : 'O LoL não deixou entrar. O saguão pode estar cheio.', 409)
      return { ok: true }
    },
  }
}
