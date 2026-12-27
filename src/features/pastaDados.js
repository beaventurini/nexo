// Pasta de dados do app: %APPDATA%\Nexo. Quem já usava tem a pasta com o nome antigo: ela é renomeada
// na primeira vez, para não perder configurações. Se o Windows não deixar (algo aberto nela), segue na antiga.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function pastaDados() {
  const base = process.env.APPDATA || path.join(os.homedir(), '.config')
  const nova = path.join(base, 'Nexo'), antiga = path.join(base, 'LoL Lite')
  if (fs.existsSync(nova) || !fs.existsSync(antiga)) return nova
  try { fs.renameSync(antiga, nova); return nova } catch { return antiga }
}
