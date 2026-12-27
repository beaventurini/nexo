// "Abrir o Nexo junto com o Windows" (aba Client; voltou em 23/12 a pedido do usuário). Desligado por padrão.
// É só um atalho do "nexo.exe" na pasta Inicializar do usuário: sem registro, sem administrador.
// O caminho é fixo (nunca vem da janela). Quem manda é o atalho: se o usuário apagar, a opção aparece desligada.
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { ErroUsuario } from './acoes.js'

export function criarIniciarComWindows({ raiz }) {
  // No pacote, o .exe fica ao lado da pasta "app". Nos testes, NEXO_TESTE_EXE aponta um .exe de mentira.
  const exe = process.env.NEXO_TESTE_EXE || path.resolve(raiz, '..', 'nexo.exe')
  const pasta = process.env.APPDATA ? path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup') : null
  const atalho = pasta && path.join(pasta, 'Nexo.lnk')
  // Quem já tinha ligado tem o atalho com o nome antigo: só troca o nome.
  const antigo = pasta && path.join(pasta, 'LoL Lite.lnk')
  if (antigo && fs.existsSync(antigo)) { try { fs.renameSync(antigo, atalho) } catch {} }
  const estado = () => ({ ligado: !!atalho && fs.existsSync(atalho) })

  function criarAtalho() {
    fs.mkdirSync(pasta, { recursive: true })
    const ps = "$ErrorActionPreference='Stop'; $a=(New-Object -ComObject WScript.Shell).CreateShortcut($env:NEXO_LNK); $a.TargetPath=$env:NEXO_EXE; $a.WorkingDirectory=Split-Path -Parent $env:NEXO_EXE; $a.Save()"
    return new Promise((ok, falha) => {
      const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps],
        { windowsHide: true, stdio: 'ignore', timeout: 20000, env: { ...process.env, NEXO_LNK: atalho, NEXO_EXE: exe } })
      p.on('error', falha)
      p.on('exit', (codigo) => (codigo === 0 && fs.existsSync(atalho) ? ok() : falha(new Error(`powershell saiu com ${codigo}`))))
    })
  }

  async function definir(corpo) {
    if (typeof corpo?.ligado !== 'boolean') throw new ErroUsuario('Escolha ligar ou desligar.')
    if (corpo.ligado) {
      if (!atalho || !fs.existsSync(exe)) throw new ErroUsuario('Só funciona abrindo pelo "nexo.exe".')
      try { await criarAtalho() } catch (e) {
        console.warn('[windows] não criou o atalho:', e.message)
        throw new ErroUsuario('O Windows não deixou criar o atalho de inicialização.')
      }
    } else if (atalho) {
      try { fs.rmSync(atalho, { force: true }) } catch (e) {
        console.warn('[windows] não apagou o atalho:', e.message)
        throw new ErroUsuario('O Windows não deixou apagar o atalho de inicialização.')
      }
    }
    return { ligado: corpo.ligado }
  }

  return { estado, definir }
}
