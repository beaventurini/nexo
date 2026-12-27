// Nexo: sobe a conexão com o client, o servidor local e abre a janelinha.
// Variáveis úteis para testes: SEM_NAVEGADOR=1, CHAVE_PAINEL=teste, PORTA_PAINEL=3431, LOL_DIR=<pasta do LoL>.
import { pastaDados } from './features/pastaDados.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { spawn, execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { ligarLogArquivo, logsLigados, definirLogs, pastaLogs } from './logArquivo.js'
import { Lcu } from './lcu/conexao.js'
import { criarEstado } from './features/estado.js'
import { criarAcoes, ErroUsuario } from './features/acoes.js'
import { obterConfig } from './features/config.js'
import { criarServidor } from './server/servidor.js'
import { criarAutomatico } from './features/automatico.js'
import { criarBuildAuto } from './features/buildAuto.js'
import { criarEstatisticas } from './features/estatisticas.js'
import { criarGravador } from './features/gravador.js'
import { criarManterFechado, gravarLog } from './features/manterFechado.js'
import { criarAbrirLol, abrirRiotClient } from './features/abrirLol.js'
import { criarIniciarComWindows } from './features/iniciarComWindows.js'
import { criarAvisos, TEXTOS_AVISO } from './features/avisos.js'
import { CS_FRENTE, CS_TITULO, CS_TOPO, CS_VEZ } from './janelaFrente.js'
import { criarDescanso } from './features/descanso.js'
import { criarCartasNoJogo } from './features/cartasNoJogo.js'
import { criarBliteNaPartida } from './features/bliteNaPartida.js'
import { criarTelaCheia } from './features/telaCheia.js'
import { criarAtalho } from './features/atalho.js'
import { criarHud } from './features/hud.js'
import { criarGravacao } from './features/gravacao.js'
import { criarMeuPerfil } from './features/meuPerfil.js'
import { criarTabelas } from './features/tabelas.js'
import { notificar, fecharNotificacao } from './notificacao.js'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PASTA_DADOS = pastaDados()
const ATALHO = path.join(PASTA_DADOS, 'Abrir Nexo.url')
const PORTA = Number(process.env.PORTA_PAINEL) || 3430
// "nexo.exe nexora" (o atalho da Nexora fixado na barra de tarefas) abre direto a janela dela.
const PEDIU_NEXORA = process.argv.includes('nexora') || process.env.NEXO_ABRIR_NEXORA === '1'

function acharEdge() {
  const bases = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
  for (const b of bases) {
    const p = path.join(b, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    if (fs.existsSync(p)) return p
  }
  return null
}

// A janelinha usa um perfil do Edge só dela: o cache de ícone (favicon) não se mistura com o Edge
// do usuário e pode ser limpo quando o ícone muda ("Usar ícone raiz").
const PERFIL_JANELA = path.join(PASTA_DADOS, 'janela')

function abrirJanela(url) {
  if (process.env.SEM_NAVEGADOR) return
  const edge = acharEdge()
  if (edge) {
    spawn(edge, [`--app=${url}`, '--window-size=1100,740', `--user-data-dir=${PERFIL_JANELA}`, '--no-first-run', '--no-default-browser-check',
      // perfil só desta janela: sem extensões, sincronização nem tarefas de fundo do Edge
      '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update',
      // sem a página de reserva e sem processo separado só para o som (menos memória); imagens guardadas em até 60 MB de disco
      '--disable-features=SpareRendererForSitePerProcess,AudioServiceOutOfProcess', '--disk-cache-size=62914560'],
      { detached: true, stdio: 'ignore', windowsHide: false }).unref()
  } else {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  }
}

// Fecha só as janelas do Edge que usam o perfil da janelinha (o Edge do usuário não é tocado).
function fecharJanelasApp() {
  return new Promise((ok) => {
    const alvo = PERFIL_JANELA.replace(/'/g, "''")
    const ps = `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${alvo}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`
    const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, stdio: 'ignore' })
    p.on('exit', () => ok()); p.on('error', () => ok())
  })
}

// Fecha a janelinha, apaga o cache de ícones do perfil dela e abre de novo (ícone sempre atualizado).
async function reabrirJanelaLimpa(url) {
  await fecharJanelasApp()
  await new Promise((r) => setTimeout(r, 1500))
  for (const f of ['Favicons', 'Favicons-journal']) {
    try { fs.rmSync(path.join(PERFIL_JANELA, 'Default', f), { force: true }) } catch {}
  }
  abrirJanela(url)
}

// Ícone nítido na barra de tarefas (pedido 19/12): o Edge monta o ícone da janela a partir do favicon de 16 px
// e amplia, por isso fica borrado. Aqui o app põe na janela "Nexo" o ícone do .ico no tamanho certo para o
// DPI da tela (32 px a 100%, 48 px a 150%...). O Edge pode trocar de volta ao carregar a página, então repete
// algumas vezes nos primeiros 30 s. Só mexe em janelas do Edge com o título exato "Nexo".
// Além disso marca a janela com um "ícone de reabrir" (RelaunchIconResource) apontando para o .ico: a barra de
// tarefas do Windows 11 lê o tamanho que precisa (24 px a 100%) direto do arquivo, sem ampliar nada.
// Um ID próprio por ícone (normal/raiz) evita que a barra mostre o ícone antigo guardado em cache.
const CS_ICONE = `using System; using System.Runtime.InteropServices; using System.Text;
public static class IconeNexo {
  [StructLayout(LayoutKind.Sequential, Pack=4)] public struct PK { public Guid f; public uint p; }
  [StructLayout(LayoutKind.Explicit)] public struct PV { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr p; }
  [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IPS { int GetCount(out uint c); int GetAt(uint i, out PK k); int GetValue(ref PK k, out PV v); int SetValue(ref PK k, ref PV v); int Commit(); }
  [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr h, ref Guid riid, [MarshalAs(UnmanagedType.Interface)] out IPS ps);
  static void Por(IPS ps, uint id, string val) {
    var k = new PK { f = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), p = id };
    var v = new PV { vt = 31, p = Marshal.StringToCoTaskMemUni(val) };
    try { ps.SetValue(ref k, ref v); } finally { Marshal.FreeCoTaskMem(v.p); }
  }
  static void Marcar(IntPtr h, string ico, string appId, string nome, string abrir) {
    try {
      var g = new Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"); IPS ps;
      if (SHGetPropertyStoreForWindow(h, ref g, out ps) != 0 || ps == null) return;
      // sem o comando de reabrir (2) o Windows ignora o nome e o ícone, e o que fica fixado na barra é o Edge
      if (abrir.Length > 0) { Por(ps, 2, abrir); Por(ps, 4, nome); }
      Por(ps, 3, ico + ",0"); Por(ps, 5, appId); ps.Commit();
      Marshal.ReleaseComObject(ps);
    } catch {}
  }
${CS_TITULO}
  delegate bool EP(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EP f, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr LoadImage(IntPtr i, string n, uint t, int cx, int cy, uint f);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  public static int Aplicar(string ico, string appId, string nome, string abrir, bool nexora) {
    int n = 0;
    EnumWindows((h, l) => {
      var t = new StringBuilder(256); GetWindowText(h, t, 256);
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      if ((nexora ? t.ToString() == "Nexora" : EhNexo(t)) && c.ToString().StartsWith("Chrome_WidgetWin")) {
        uint dpi = 96; try { dpi = GetDpiForWindow(h); } catch {} if (dpi == 0) dpi = 96;
        int big = (int)Math.Round(32 * dpi / 96.0), small = (int)Math.Round(16 * dpi / 96.0);
        IntPtr hb = LoadImage(IntPtr.Zero, ico, 1, big, big, 0x10), hs = LoadImage(IntPtr.Zero, ico, 1, small, small, 0x10);
        if (hb != IntPtr.Zero) SendMessage(h, 0x80, (IntPtr)1, hb);
        if (hs != IntPtr.Zero) SendMessage(h, 0x80, IntPtr.Zero, hs);
        Marcar(h, ico, appId, nome, abrir);
        n++;
      }
      return true;
    }, IntPtr.Zero);
    return n;
  }
}`
// o que a barra de tarefas roda quando a janela está fixada
const reabrir = (extra = '') => (process.env.NEXO_EXE ? `\"${process.env.NEXO_EXE}\"${extra}` : '')
let iconeRodando = null
let iconeRaiz = false // a janela avisa qual ícone usa; o aviso no canto usa o mesmo
function aplicarIconeJanela(raiz) {
  if (process.env.SEM_NAVEGADOR || process.platform !== 'win32') return
  const ico = path.join(RAIZ, 'ui', raiz ? 'icone-raiz.ico' : 'icone.ico')
  const ps = `Add-Type -TypeDefinition $env:NEXO_CS_ICONE; foreach ($s in 1,3,6,20) { Start-Sleep -Seconds $s; [void][IconeNexo]::Aplicar($env:NEXO_ICO, $env:NEXO_APPID, $env:NEXO_NOME, [string]$env:NEXO_REABRIR, $false) }`
  try { iconeRodando?.kill() } catch {}
  iconeRodando = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps],
    { windowsHide: true, stdio: 'ignore', env: { ...process.env, NEXO_ICO: ico, NEXO_CS_ICONE: CS_ICONE,
      NEXO_APPID: raiz ? 'Nexo.Janela.Raiz' : 'Nexo.Janela', NEXO_NOME: 'Nexo', NEXO_REABRIR: reabrir() } })
  iconeRodando.on('error', () => {})
}

// O mesmo para a janela da Nexora, com o tubarão e identidade própria na barra.
function aplicarIconeNexora() {
  if (process.env.SEM_NAVEGADOR || process.platform !== 'win32') return
  const ps = `Add-Type -TypeDefinition $env:NEXO_CS_ICONE; foreach ($s in 2,2,4,8) { Start-Sleep -Seconds $s; [void][IconeNexo]::Aplicar($env:NEXO_ICO, 'Nexo.Nexora', 'Nexora', [string]$env:NEXO_REABRIR, $true) }`
  spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps],
    { windowsHide: true, stdio: 'ignore', env: { ...process.env, NEXO_CS_ICONE: CS_ICONE, NEXO_ICO: path.join(RAIZ, 'ui', 'nexora.ico'), NEXO_REABRIR: reabrir(' nexora') } }).on('error', () => {})
}

// Tamanho salvo e modo sem moldura. O tamanho vale para o que aparece dentro da janela (medido na área da página)
// e é reduzido se não couber na tela. Dá para redimensionar arrastando.
const CS_FORMA = `using System; using System.Runtime.InteropServices; using System.Text;
public static class FormaLite {
${CS_TITULO}
  [StructLayout(LayoutKind.Sequential)] public struct R { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int cb; public R m, w; public int f; }
  delegate bool EP(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EP f, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string t);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] static extern int SetWindowRgn(IntPtr h, IntPtr rgn, bool redesenhar);
  [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int atributo, ref int valor, int tamanho);
  [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int l, int t, int r, int b);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MI i);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  static int Cada(Action<IntPtr> fazer) {
    try { SetProcessDpiAwarenessContext((IntPtr)(-4)); } catch {}
    int n = 0;
    EnumWindows((h, l) => {
      var t = new StringBuilder(256); GetWindowText(h, t, 256);
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      if (EhNexo(t) && c.ToString().StartsWith("Chrome_WidgetWin") && IsWindowVisible(h)) { fazer(h); n++; }
      return true;
    }, IntPtr.Zero);
    return n;
  }
  public static int Minimizar() { return Cada(h => ShowWindow(h, 6)); }
  public static int Aplicar(int largura, int altura, bool semMoldura) {
    return Cada(h => {
      if (IsIconic(h)) return;
      if (IsZoomed(h)) ShowWindow(h, 9);
      uint dpi = 96; try { dpi = GetDpiForWindow(h); } catch {} if (dpi == 0) dpi = 96;
      R j, p; GetWindowRect(h, out j);
      IntPtr pagina = FindWindowEx(h, IntPtr.Zero, "Chrome_RenderWidgetHostHWND", null);
      int esq = 0, topo = 0, dir = 0, baixo = 0;
      if (pagina != IntPtr.Zero && GetWindowRect(pagina, out p) && p.r > p.l) { esq = p.l - j.l; topo = p.t - j.t; dir = j.r - p.r; baixo = j.b - p.b; }
      var mi = new MI(); mi.cb = Marshal.SizeOf(typeof(MI)); GetMonitorInfo(MonitorFromWindow(h, 2), ref mi);
      int sobraL = semMoldura ? 0 : esq + dir, sobraA = semMoldura ? 0 : topo + baixo;
      double k = dpi / 96.0;
      double e = Math.Min(1.0, Math.Min((mi.w.r - mi.w.l - sobraL) / (largura * k), (mi.w.b - mi.w.t - sobraA) / (altura * k)));
      int w = (int)Math.Round(largura * k * e), a = (int)Math.Round(altura * k * e);
      int x = mi.w.l + (mi.w.r - mi.w.l - w - sobraL) / 2, y = mi.w.t + (mi.w.b - mi.w.t - a - sobraA) / 2;
      if (semMoldura) { x -= esq; y -= topo; }
      SetWindowPos(h, IntPtr.Zero, x, y, w + esq + dir, a + topo + baixo, 0x0034);
      // Sem moldura o Windows não pode desenhar a barra dele: senão ela continua aparecendo por cima do recorte.
      int desenho = semMoldura ? 1 : 0; DwmSetWindowAttribute(h, 2, ref desenho, 4);
      SetWindowRgn(h, semMoldura ? CreateRectRgn(esq, topo, esq + w, topo + a) : IntPtr.Zero, true);
    });
  }
}`
function rodarForma(script) {
  if (process.env.SEM_NAVEGADOR || process.platform !== 'win32') return
  const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -TypeDefinition $env:NEXO_CS_FORMA; ' + script],
    { windowsHide: true, stdio: 'ignore', env: { ...process.env, NEXO_CS_FORMA: CS_FORMA } })
  p.on('error', () => {})
}
function ajustarJanela() {
  const c = obterConfig()
  const [largura, altura] = c.tamanhoJanela.split('x').map(Number)
  // repete porque a janela pode ainda estar abrindo
  rodarForma(`foreach ($s in 1,2,4) { Start-Sleep -Seconds $s; [void][FormaLite]::Aplicar(${largura}, ${altura}, $${c.semMoldura}) }`)
}

// Aviso "Trazer para frente" (pedido 20/12, aba Client): a janelinha aparece na frente das outras. Se estiver minimizada, volta;
// se estiver fechada (só o ícone perto do relógio), abre de novo e traz para frente quando terminar de abrir.
// Só mexe em janelas do Edge com o título do app. O "AttachThreadInput" é o jeito aceito pelo
// Windows de passar o foco para outra janela sem apertar teclas falsas.
function fecharJanelaPrincipal() {
  if (process.env.SEM_NAVEGADOR || process.platform !== 'win32' || !acharEdge()) return
  const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -TypeDefinition $env:NEXO_CS_FRENTE; [void][FrenteNexo]::Fechar()'],
    { windowsHide: true, stdio: 'ignore', env: { ...process.env, NEXO_CS_FRENTE: CS_FRENTE } })
  p.on('error', () => {})
}
// O jogo em si está rodando? (só consultado se o client do LoL cair no meio da partida)
const jogoAberto = () => new Promise((ok) => {
  execFile('tasklist', ['/FI', 'IMAGENAME eq League of Legends.exe', '/NH', '/FO', 'CSV'], { windowsHide: true, timeout: 5000 },
    (erro, saida) => ok(erro ? true : /League of Legends\.exe/i.test(saida || '')))
})
function trazerJanelaParaFrente(url, jaAbriu = false) {
  if (process.env.SEM_NAVEGADOR || process.platform !== 'win32') return
  // Depois de abrir a janela, tenta algumas vezes até ela existir (o Edge leva uns segundos).
  const ps = jaAbriu
    ? 'Add-Type -TypeDefinition $env:NEXO_CS_FRENTE; foreach ($s in 2,2,2,3,3) { Start-Sleep -Seconds $s; if ([FrenteNexo]::Trazer() -gt 0) { exit 0 } }; exit 0'
    : 'Add-Type -TypeDefinition $env:NEXO_CS_FRENTE; if ([FrenteNexo]::Trazer() -gt 0) { exit 0 } else { exit 2 }'
  const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps],
    { windowsHide: true, stdio: 'ignore', env: { ...process.env, NEXO_CS_FRENTE: CS_FRENTE } })
  p.on('error', () => {})
  p.on('exit', (codigo) => {
    if (codigo === 2 && !jaAbriu && url) {
      console.log('[aviso] janela estava fechada: abrindo de novo.')
      abrirJanela(url)
      trazerJanelaParaFrente(url, true)
    }
  })
}

// Janela de build (pedido 24/12): outra janelinha do Edge. Só na seleção de campeões ela fica por cima do LoL
// (pedido 27/12); fora dela, ao abrir ou no Ctrl+Z, passa para a frente uma vez e não insiste.
// Se já está aberta, só volta para a frente (não abre outra).
let naSelecao = false
function abrirJanelaBuild(url) {
  if (process.env.SEM_NAVEGADOR) return
  const endereco = url.replace('/#', '/janelaBuild.html#')
  aplicarIconeNexora()
  if (process.platform !== 'win32' || !acharEdge()) return abrirJanela(endereco)
  const cs = naSelecao ? CS_TOPO : CS_VEZ
  const rodar = (script, fim) => {
    const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -TypeDefinition $env:NEXO_CS_TOPO; ' + script],
      { windowsHide: true, stdio: 'ignore', env: { ...process.env, NEXO_CS_TOPO: cs } })
    p.on('error', () => {})
    if (fim) p.on('exit', fim)
  }
  rodar('if ([TopoNexo]::Trazer() -gt 0) { exit 0 } else { exit 2 }', (codigo) => {
    if (codigo !== 2) return
    abrirJanela(endereco)
    rodar('foreach ($s in 1,1,2,2,3,3) { Start-Sleep -Seconds $s; if ([TopoNexo]::Trazer() -gt 0) { exit 0 } }')
  })
}

// Fecha só a janela do Nexora, como o X.
function fecharJanelaBuild() {
  if (process.env.SEM_NAVEGADOR || process.platform !== 'win32') return
  const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -TypeDefinition $env:NEXO_CS_TOPO; [void][TopoNexo]::Fechar()'],
    { windowsHide: true, stdio: 'ignore', env: { ...process.env, NEXO_CS_TOPO: CS_TOPO } })
  p.on('error', () => {})
}

// A seleção acabou: a Nexora deixa de ficar por cima.
function soltarJanelaBuild() {
  if (process.env.SEM_NAVEGADOR || process.platform !== 'win32') return
  const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -TypeDefinition $env:NEXO_CS_TOPO; [TopoNexo]::Soltar()'],
    { windowsHide: true, stdio: 'ignore', env: { ...process.env, NEXO_CS_TOPO: CS_TOPO } })
  p.on('error', () => {})
}

// Abre a janela de build sozinha, se o jogador ligou: na seleção de campeões e/ou no carregamento do jogo.
function ligarJanelaBuild(lcu, abrir) {
  let fase = ''
  lcu.on('evento', ({ uri, data }) => {
    if (uri !== '/lol-gameflow/v1/gameflow-phase' || typeof data !== 'string' || data === fase) return
    const antes = fase
    fase = data
    naSelecao = data === 'ChampSelect'
    if (antes === 'ChampSelect') soltarJanelaBuild()
    const c = obterConfig()
    if ((data === 'ChampSelect' && c.buildAbrirSelecao) || (data === 'GameStart' && c.buildAbrirCarregamento)) abrir()
  })
}

// Se já existe um Nexo aberto, só reabre a janela dele.
function tentarReaproveitar() {
  return new Promise((ok) => {
    let lido
    try { lido = (fs.readFileSync(ATALHO, 'utf8').match(/^URL=(.+)$/m) || [])[1] } catch {}
    // Só aceita o formato que o próprio app grava: http://127.0.0.1:<porta>/#<chave>. Qualquer outra coisa
    // (arquivo corrompido ou mexido) é ignorada: nunca abre outro endereço nem passa texto estranho ao cmd.
    const m = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/#([A-Za-z0-9_-]{1,128})$/.exec(String(lido || '').trim())
    const porta = m ? Number(m[1]) : 0
    if (!m || porta < 1 || porta > 65535) return ok(false)
    const chave = m[2]
    const url = `http://127.0.0.1:${porta}/#${chave}`
    const req = http.get({ host: '127.0.0.1', port: porta, path: '/api/config', headers: { 'x-chave': chave, Host: `127.0.0.1:${porta}` }, timeout: 2000 }, (res) => {
      res.resume()
      if (res.statusCode !== 200) return ok(false)
      if (!PEDIU_NEXORA) { abrirJanela(url); return ok(true) }
      const p = http.request({ host: '127.0.0.1', port: porta, path: '/api/janela/build', method: 'POST', headers: { 'x-chave': chave, Host: `127.0.0.1:${porta}`, 'Content-Type': 'application/json' }, timeout: 2000 }, (r) => { r.resume(); ok(true) })
      p.on('error', () => ok(true)); p.on('timeout', () => p.destroy()); p.end('{}')
    })
    req.on('error', () => ok(false))
    req.on('timeout', () => { req.destroy(); ok(false) })
  })
}

async function principal() {
  ligarLogArquivo()
  const lcu = new Lcu()
  let emitirReal = () => {}
  const estado = criarEstado(lcu, (t, d) => emitirReal(t, d))
  const acoes = criarAcoes(lcu, estado)
  const estatisticas = criarEstatisticas(lcu, acoes)
  // melhores da rota pela tier list: picks na ordem da lista, bans pelos mais banidos
  const melhores = async (rota) => {
    const l = (await estatisticas.tier()).rotas[rota] || []
    return { picks: l.map((x) => x.id), bans: [...l].sort((a, b) => (b.ban || 0) - (a.ban || 0)).slice(0, 10).map((x) => x.id) }
  }
  const automatico = criarAutomatico(lcu, (t, d) => { emitirReal(t, d); estado.definirAuto(d) }, { melhores })
  // Runas e build sozinho: usa as ações originais; importar na mão avisa o automático para não passar por cima.
  const { verBuild, importarRunas, importarItens, importarFeiticos, arsenalDaPartida, feiticosSelecao } = acoes
  const buildAuto = criarBuildAuto(lcu, { verBuild, importarRunas, importarItens, importarFeiticos, arsenalDaPartida },(t, d) => emitirReal(t, d), { obterConfig, registrar: gravarLog })
  acoes.feiticosSelecao = (c) => { buildAuto.feiticosManuais(); return feiticosSelecao(c) }
  acoes.importarRunas = (c) => { buildAuto.manual(c?.campeaoId); return importarRunas(c) }
  acoes.importarItens = (c) => { buildAuto.manual(c?.campeaoId); return importarItens(c) }
  acoes.importarFeiticos = (c) => { buildAuto.feiticosManuais(); return importarFeiticos(c) }
  const manterFechado = criarManterFechado(lcu, (t, d) => emitirReal(t, d))
  // "Abrir client completo" pausa o "manter fechado"; "Fechar client pesado" retoma.
  const { abrirUx, fecharUx } = acoes
  acoes.abrirUx = async () => { manterFechado.pausar(); const r = await abrirUx(); manterFechado.janelaAberta(); return r }
  // Nos primeiros minutos do LoL, fechar a janela derruba o LoL (bug 2): minimiza e fecha quando for seguro.
  acoes.fecharUx = async () => {
    if (manterFechado.carregando()) { manterFechado.retomar(); return { ok: true, ...manterFechado.fecharQuandoSeguro('botão fechar client pesado') } }
    const r = await fecharUx(); manterFechado.janelaFechada(); manterFechado.retomar(); return r
  }
  acoes.janelaLolEstado = async () => manterFechado.estado()
  // Abrir o LoL pelo Nexo (v10).
  const abrirLol = criarAbrirLol(lcu, (t, d) => emitirReal(t, d), { obterConfig })
  acoes.abrirLol = () => abrirLol.abrir({ origem: 'botao' })
  acoes.abrirLolEstado = async () => abrirLol.estado()
  const gravador = criarGravador(lcu, { pasta: path.join(RAIZ, 'tests', 'gravacoes'), emitir: (t, d) => emitirReal(t, d) })
  let info
  // Janela descansa durante a partida (opção), para liberar memória para o jogo. Só a principal: a do Nexora continua.
  const descanso = criarDescanso({ obterConfig, janelasAbertas: () => servidor.janelasAbertas(), fechar: fecharJanelaPrincipal, abrir: () => abrirJanela(info.url), jogoAberto })
  // Tier embaixo das cartas do ARAM: Desordem, dentro do jogo. Só fica ligado durante essa partida.
  const cartasNoJogo = criarCartasNoJogo({ obterConfig, contexto: () => estatisticas.contexto(), registrar: gravarLog, aprimoramentos: (c) => estatisticas.cartasDesordem(c), cartasArena: (c) => estatisticas.cartasArena(c), campeoes: () => acoes.campeoes(),
    icone: async (id) => { const r = await lcu.obterBinario(`/lol-game-data/assets/v1/champion-icons/${Number(id)}.png`); return r.status === 200 && /^image\//.test(r.tipo) ? r.corpo : null } })
  const bliteNaPartida = criarBliteNaPartida({ obterConfig, fechar: fecharJanelaBuild })
  const telaCheia = criarTelaCheia(lcu, { obterConfig, contexto: () => estatisticas.contexto(), marca: path.join(PASTA_DADOS, 'tela-cheia-devolver') })
  // cada Ctrl+Z (ou Ctrl+X) no carregamento soma um: a janela da Nexora vê o número mudar e vai para a aba Partida
  let pedidosPartida = 0
  const atalho = criarAtalho({ abrir: () => { pedidosPartida++; if (info) abrirJanelaBuild(info.url) } })
  const meuPerfil = criarMeuPerfil(lcu, { pasta: PASTA_DADOS })
  // Placar pequeno por cima do jogo (opções na janela da Nexora).
  const hud = criarHud({ obterConfig,
    itens: async () => new Map((await lcu.obter('/lol-game-data/assets/v1/items.json') || []).map((x) => [x.id, { nome: x.name || '', total: x.priceTotal || 0, de: x.from || [], bota: !!x.categories?.includes('Boots') }])),
    build: async (nome) => {
      const c = (await acoes.campeoes()).find((x) => x.nome === nome || x.apelido === nome)
      if (!c) return null
      // cada modo tem os seus itens (os da Arena têm até outro código): usar a build do modo da partida
      const modo = (await estatisticas.contexto()).modo
      const b = await estatisticas.campeao({ id: c.id, modo: ['aram', 'arena'].includes(modo) ? modo : 'ranked' })
      return { ordem: b.ordem, itens: [...b.botas.itens, ...b.principais.itens].map((x) => x.id) }
    },
    // as suas médias nas partidas recentes de Summoner's Rift, para comparar
    media: async () => {
      const l = (await meuPerfil.ver({})).partidas.filter((j) => j.rota && j.rota !== 'UTILITY' && j.minutos > 5).slice(0, 20)
      const de = (k) => (l.length ? l.reduce((n, j) => n + j[k], 0) / l.length : 0)
      return { farm: de('cspm'), ouro: de('opm'), visao: l.length ? l.reduce((n, j) => n + j.visao / j.minutos, 0) / l.length : 0 }
    } })
  // Gravação da partida (aba Gravações da Nexora), em Vídeos\\Nexora.
  const gravacao = criarGravacao({ obterConfig, pasta: process.env.NEXO_VIDEOS || path.join(os.homedir(), 'Videos', 'Nexora'), registrar: gravarLog,
    campeao: async () => { const id = (await estatisticas.contexto()).campeaoId; return (await acoes.campeoes()).find((c) => c.id === id)?.nome || '' } })
  const tabelas = criarTabelas()
  const servidor = criarServidor({
    pedidosPartida: () => pedidosPartida,
    gravacao,
    lcu, estado, acoes, automatico, gravador, pastaUi: path.join(RAIZ, 'ui'), porta: PORTA, chave: process.env.CHAVE_PAINEL,
    // Fechar a janela no X encerra o app (e tira o ícone perto do relógio). Sem janela (testes), não vale.
    esperaJanelaMs: Number(process.env.NEXO_FECHAR_MS) || undefined,
    aoAbrirJanela: () => descanso.janelaLigou(),
    aoFecharJanela: process.env.SEM_NAVEGADOR && !process.env.NEXO_FECHAR_MS ? null
      : () => { if (descanso.deveFicarLigado()) return; console.log('Janela fechada: encerrando o Nexo.'); process.exit(0) },
  })
  emitirReal = servidor.emitir
  await servidor.carregarVoice()

  try {
    info = await servidor.escutar()
  } catch (e) {
    if (e.code === 'EADDRINUSE') {
      if (await tentarReaproveitar()) { console.log('Nexo já estava aberto: janela reaberta.'); process.exit(0) }
      console.error(`A porta ${PORTA} está ocupada por outro programa. Feche-o ou use PORTA_PAINEL=<outra>.`)
      process.exit(1)
    }
    throw e
  }

  // Fechar a janela grande do LoL quando a partida começa (opção em Opções). Usa o mesmo caminho seguro do botão.
  lcu.on('evento', ({ uri, data }) => {
    if (uri === '/lol-gameflow/v1/gameflow-phase' && data === 'InProgress' && obterConfig().fecharUxNaPartida) acoes.fecharUx().catch(() => {})
  })

  servidor.rota('POST', '/api/janela/build', () => { abrirJanelaBuild(info.url); return { ok: true } })
  // telas da Nexora: perfil, campeões (tabelas) e desafios
  servidor.rota('POST', '/api/perfil', (c) => meuPerfil.ver(c))
  servidor.rota('GET', '/api/perfil/desafios', () => meuPerfil.desafios())
  servidor.rota('GET', '/api/perfil/inimigos', () => meuPerfil.inimigos())
  servidor.rota('POST', '/api/tabela', (c) => tabelas(c).catch((e) => { console.warn('[tabelas]', e.message); throw new ErroUsuario('O OP.GG não respondeu. Tente de novo daqui a pouco.', 503) }))
  // Gravações: ver, apagar e abrir a pasta (o caminho é sempre o do app, nunca vem da janela).
  servidor.rota('GET', '/api/gravacoes', () => gravacao.lista())
  servidor.rota('POST', '/api/gravacoes/apagar', (c) => gravacao.apagar(c))
  servidor.rota('POST', '/api/gravacoes/pasta', (c) => {
    const alvo = gravacao.pasta(c?.id)
    fs.mkdirSync(alvo, { recursive: true })
    if (!process.env.SEM_NAVEGADOR) spawn('explorer.exe', [alvo], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
    return { ok: true }
  })
  ligarJanelaBuild(lcu, () => { if (info) abrirJanelaBuild(info.url) })

  // Troca de ícone: fecha a janelinha, limpa o cache de ícones dela e abre de novo.
  servidor.rota('POST', '/api/janela/reabrir', () => {
    if (!process.env.SEM_NAVEGADOR) setTimeout(() => { reabrirJanelaLimpa(info.url).catch(() => {}) }, 300)
    return { ok: true }
  })
  // A janela avisa ao abrir qual ícone usa ("ícone raiz" ou o normal); o app põe a versão nítida na barra de tarefas.
  servidor.rota('POST', '/api/janela/icone', (c) => {
    iconeRaiz = c?.raiz === true
    aplicarIconeJanela(iconeRaiz)
    ajustarJanela()
    return { ok: true }
  })

  servidor.rota('POST', '/api/janela/ajustar', () => { ajustarJanela(); return { ok: true } })
  servidor.rota('POST', '/api/client/encerrar-sessao', async () => {
    const r = await acoes.encerrarSessao()
    // o LoL leva uns segundos para sair; aí a janela do Riot Client aparece na tela de login
    setTimeout(() => abrirRiotClient(), 4000)
    return r
  })
  servidor.rota('POST', '/api/janela/minimizar', () => { rodarForma('[void][FormaLite]::Minimizar()'); return { ok: true } })

  // Logs para suporte (engrenagem): ligar/desligar e abrir a pasta. A pasta é fixa (nunca vem da janela).
  servidor.rota('GET', '/api/logs', () => ({ ligado: logsLigados() }))
  servidor.rota('POST', '/api/logs', (c) => ({ ligado: definirLogs(c?.ligado === true) }))
  servidor.rota('POST', '/api/logs/abrir-pasta', () => {
    fs.mkdirSync(pastaLogs, { recursive: true })
    if (!process.env.SEM_NAVEGADOR) spawn('explorer.exe', [pastaLogs], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
    return { ok: true }
  })

  // Abrir junto com o Windows (aba Client): atalho na pasta Inicializar, desligado por padrão.
  const iniciarComWindows = criarIniciarComWindows({ raiz: RAIZ })
  servidor.rota('GET', '/api/client/iniciar-com-windows', () => iniciarComWindows.estado())
  servidor.rota('POST', '/api/client/iniciar-com-windows', (c) => iniciarComWindows.definir(c))

  // Ícone personalizado da notificação (pedido 20/12): a janela já manda a imagem reduzida para PNG pequeno.
  // Fica num caminho fixo da pasta de dados; sem ele, vale o ícone do app.
  const ICONE_AVISO = path.join(PASTA_DADOS, 'icone-aviso.png')
  const iconeDoAviso = () => (fs.existsSync(ICONE_AVISO) ? ICONE_AVISO : path.join(RAIZ, 'ui', iconeRaiz ? 'icone-raiz.png' : 'icone.png'))
  servidor.rota('GET', '/api/avisos/icone', () => {
    try { return { personalizado: true, imagem: 'data:image/png;base64,' + fs.readFileSync(ICONE_AVISO).toString('base64') } }
    catch { return { personalizado: false, imagem: null } }
  })
  servidor.rota('POST', '/api/avisos/icone', (c) => {
    if (c?.padrao === true) { try { fs.rmSync(ICONE_AVISO, { force: true }) } catch {}; return { personalizado: false, imagem: null } }
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(c?.imagem || ''))
    const png = m ? Buffer.from(m[1], 'base64') : null
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    if (!png || png.length < 60 || png.length > 48 * 1024 || !png.subarray(0, 8).equals(PNG)) {
      throw new ErroUsuario('Imagem inválida. Escolha outra imagem.')
    }
    fs.mkdirSync(PASTA_DADOS, { recursive: true })
    fs.writeFileSync(ICONE_AVISO + '.tmp', png)
    fs.renameSync(ICONE_AVISO + '.tmp', ICONE_AVISO)
    return { personalizado: true, imagem: 'data:image/png;base64,' + png.toString('base64') }
  })

  // Avisos por fase (aba Client): trazer a janelinha para frente ou mostrar um aviso no canto da tela.
  const avisos = criarAvisos({
    obterConfig,
    avisar: (fase, modo, { titulo, texto }) => {
      if (modo === 'frente') trazerJanelaParaFrente(info.url)
      else if (modo === 'notificacao') {
        notificar({ titulo, texto, icone: iconeDoAviso(),
          aoClicar: () => trazerJanelaParaFrente(info.url) })
      }
    },
  })
  // Teste pela aba Client: mostra o aviso escolhido sem esperar uma partida.
  servidor.rota('POST', '/api/avisos/testar', (c) => {
    const modo = ['frente', 'notificacao'].includes(c?.modo) ? c.modo : 'notificacao'
    const textos = TEXTOS_AVISO[c?.fase] || TEXTOS_AVISO.aceitar
    if (modo === 'frente') setTimeout(() => trazerJanelaParaFrente(info.url), 3000) // dá tempo de trocar de janela
    else notificar({ ...textos, icone: iconeDoAviso(), aoClicar: () => trazerJanelaParaFrente(info.url) })
    return { ok: true }
  })
  emitirReal = (t, d) => {
    servidor.emitir(t, d)
    descanso.observar(t, d)
    cartasNoJogo.observar(t, d)
    bliteNaPartida.observar(t, d)
    telaCheia.observar(t, d)
    hud.observar(t, d)
    atalho.observar(t, d)
    gravacao.observar(t, d)
    if (t === 'fase' && ['Lobby', 'FimDeJogo'].includes(d?.faseClient)) meuPerfil.anotarPdl().catch(() => {})
    if (t === 'fase' || t === 'partidaEncontrada' || t === 'selecao') avisos.observar(t, d)
  }

  fs.mkdirSync(PASTA_DADOS, { recursive: true })
  fs.writeFileSync(ATALHO, `[InternetShortcut]\r\nURL=${info.url}\r\n`)
  const limpar = () => { try { fs.unlinkSync(ATALHO) } catch {}; try { iconeRodando?.kill() } catch {}; fecharNotificacao() }
  process.on('exit', limpar)
  for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(s, () => process.exit(0))
  // Aberto pelo "nexo.exe" (sem janela preta): quando o .exe corta a ligação (stdin) — "Sair" no ícone perto
  // do relógio, ou o .exe foi fechado — o app fecha a janelinha e sai.
  if (process.env.NEXO_LANCADOR === '1') {
    let saindo = false
    const sair = async () => {
      if (saindo) return
      saindo = true
      console.log('Nexo fechado pelo ícone perto do relógio.')
      try { await fecharJanelasApp() } catch {}
      process.exit(0)
    }
    process.stdin.on('end', sair)
    process.stdin.on('close', sair)
    process.stdin.on('error', sair)
    process.stdin.resume()
  }
  // Um erro inesperado não derruba o app inteiro.
  process.on('uncaughtException', (e) => console.error('[nexo] erro inesperado:', e.message))
  process.on('unhandledRejection', (e) => console.error('[nexo] erro inesperado:', e?.message || e))

  // Opcional: fechar a janela pesada assim que conectar.
  lcu.on('conectado', () => {
    // Bug 2: a janela pesada NÃO pode ser fechada na carga inicial (o LoL cai ~3 min depois).
    // Ela é minimizada na hora (o usuário não precisa ver nem esperar) e fechada quando for seguro.
    const c = obterConfig()
    const peloApp = abrirLol.abriuPeloApp() && c.manterUxFechada
    const fecharRiot = c.fecharRiotAoConectar || peloApp
    if (c.fecharUxAoConectar || c.manterUxFechada) {
      manterFechado.fecharQuandoSeguro(peloApp ? 'LoL aberto pelo app' : 'fechar ao conectar', () => {
        if (fecharRiot) acoes.fecharRiot().catch(() => {})
        console.log('[abrirLol] carga inicial feita: janela pesada fechada')
      })
    } else if (fecharRiot) acoes.fecharRiot().catch(() => {})
  })
  lcu.on('conectado', () => console.log('Conectado ao client do LoL.'))
  lcu.on('desconectado', () => console.log('Client do LoL fechado. Esperando ele abrir de novo...'))
  lcu.iniciar()
  abrirLol.aoIniciar()

  console.log(`Nexo rodando na porta ${info.porta}. Para fechar, feche esta janela.`)
  // Para testes automáticos descobrirem a porta e a chave (só sem janela, nunca em arquivo).
  if (process.env.SEM_NAVEGADOR) console.log(`PAINEL_URL=${info.url}`)
  abrirJanela(info.url)
  if (PEDIU_NEXORA) abrirJanelaBuild(info.url)
}

principal().catch((e) => { console.error('Não consegui iniciar o Nexo:', e.message); process.exit(1) })
