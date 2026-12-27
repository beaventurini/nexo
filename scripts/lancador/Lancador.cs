// nexo.exe: abre o Nexo sem a janela preta (cmd).
// Liga o "motor" (runtime\node.exe app\src\index.js) escondido e fica com um ícone perto do relógio:
//   clique duplo / "Abrir janela" = reabre a janelinha; "Sair do Nexo" = fecha tudo.
// Abrir o .exe de novo com o app já aberto só reabre a janelinha (não cria outro ícone).
// Compilado pelo scripts\empacotar.ps1 com o csc.exe que já vem no Windows (.NET Framework 4).
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

static class Lancador {
  // %APPDATA%\Nexo (renomeia a pasta com o nome antigo; se o Windows não deixar, segue nela).
  public static string Dados() {
    string roaming = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
    string nova = Path.Combine(roaming, "Nexo"), antiga = Path.Combine(roaming, "LoL Lite");
    if (Directory.Exists(nova) || !Directory.Exists(antiga)) return nova;
    try { Directory.Move(antiga, nova); return nova; } catch { return antiga; }
  }
  static string pasta = AppDomain.CurrentDomain.BaseDirectory;
  static Process motor;
  static NotifyIcon icone;
  static bool saindo;

  static bool pediuNexora; // "nexo.exe nexora": o atalho da Nexora fixado na barra de tarefas
  static ProcessStartInfo Comando(bool principal) {
    var si = new ProcessStartInfo(Path.Combine(pasta, @"runtime\node.exe"), @"src\index.js");
    si.WorkingDirectory = Path.Combine(pasta, "app");
    si.UseShellExecute = false;
    si.CreateNoWindow = true;
    if (pediuNexora) si.EnvironmentVariables["NEXO_ABRIR_NEXORA"] = "1";
    if (principal) {
      // O motor fecha sozinho (com a janelinha) quando esta ligação é cortada: é assim que o "Sair" funciona.
      si.RedirectStandardInput = true;
      si.EnvironmentVariables["NEXO_LANCADOR"] = "1";
      si.EnvironmentVariables["NEXO_EXE"] = Application.ExecutablePath;
      si.EnvironmentVariables["NEXO_FRENTE"] = "1"; // este .exe solta o Nexora no alt+tab (VigiarFrente)
    }
    return si;
  }

  // Um segundo motor percebe que o app já está aberto, reabre a janelinha e fecha sozinho.
  static void AbrirJanela() {
    try { Process.Start(Comando(false)); } catch { }
  }

  // Na seleção o Nexora fica por cima. Ao trocar para outro programa (alt+tab), ele vai para trás dele. O Windows avisa a cada troca de janela: nada fica rodando à toa, e o jogo não é tocado.
  delegate void AoTrocar(IntPtr gancho, uint evento, IntPtr h, int objeto, int filho, uint thread, uint hora);
  static AoTrocar aoTrocar = TrocouJanela; // guardado: o Windows chama de volta
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint de, uint ate, IntPtr modulo, AoTrocar f, uint processo, uint thread, uint opcoes);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string classe, string titulo);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint processo);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr depoisDe, int x, int y, int l, int a, uint opcoes);
  static bool PorCima(IntPtr h) { return (GetWindowLong(h, -20) & 8) != 0; }
  static bool DoLol(IntPtr h) {
    var t = new StringBuilder(256); GetWindowText(h, t, 256);
    string s = t.ToString();
    if (s == "Nexora" || s == "Nexo" || s.EndsWith(" PARTIDA ENCONTRADA")) return true;
    uint p; GetWindowThreadProcessId(h, out p);
    try { using (var dono = Process.GetProcessById((int)p)) return dono.ProcessName.StartsWith("League", StringComparison.OrdinalIgnoreCase); } catch { return false; }
  }
  static void TrocouJanela(IntPtr gancho, uint evento, IntPtr h, int objeto, int filho, uint thread, uint hora) {
    try {
      IntPtr Nexora = FindWindow("Chrome_WidgetWin_1", "Nexora");
      if (Nexora == IntPtr.Zero || h == IntPtr.Zero || h == Nexora) return;
      // 0x4013: sem mover, sem mudar o tamanho, sem roubar o foco e sem esperar a janela responder
      // só solta, nunca prende de novo: quem põe o Nexora na frente é a seleção de campeões ou o próprio usuário
      if (!DoLol(h) && PorCima(Nexora)) SetWindowPos(Nexora, PorCima(h) ? (IntPtr)(-2) : h, 0, 0, 0, 0, 0x4013);
    } catch { }
  }

  static void Sair() {
    if (saindo) return;
    saindo = true;
    icone.Visible = false;
    try {
      if (motor != null && !motor.HasExited) {
        motor.StandardInput.Close();
        if (!motor.WaitForExit(8000)) motor.Kill();
      }
    } catch { }
    Application.Exit();
  }

  // Na primeira vez, oferece o atalho na Área de Trabalho (substitui o antigo "Criar atalho....bat").
  static void OferecerAtalho() {
    try {
      string dados = Dados();
      string marca = Path.Combine(dados, "atalho-nexo");
      if (File.Exists(marca)) return;
      Directory.CreateDirectory(dados);
      File.WriteAllText(marca, "1");
      string lnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "nexo.lnk");
      if (File.Exists(lnk)) return;
      if (MessageBox.Show("Quer um atalho do Nexo na Área de Trabalho?", "Nexo",
            MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
      Type t = Type.GetTypeFromProgID("WScript.Shell");
      object sh = Activator.CreateInstance(t);
      object at = t.InvokeMember("CreateShortcut", System.Reflection.BindingFlags.InvokeMethod, null, sh, new object[] { lnk });
      Type ta = at.GetType();
      ta.InvokeMember("TargetPath", System.Reflection.BindingFlags.SetProperty, null, at, new object[] { Application.ExecutablePath });
      ta.InvokeMember("WorkingDirectory", System.Reflection.BindingFlags.SetProperty, null, at, new object[] { pasta });
      ta.InvokeMember("Save", System.Reflection.BindingFlags.InvokeMethod, null, at, null);
    } catch { }
  }

  [STAThread]
  static int Main(string[] args) {
    if (args.Length == 1 && args[0] == "cartas") return Cartas.Rodar(); // plaquinhas do ARAM, ligadas pelo motor
    if (args.Length == 1 && args[0] == "atalho") return Atalho.Rodar(); // Ctrl+X no carregamento
    if (args.Length == 1 && args[0] == "hud") return Hud.Rodar(); // placar da partida
    if (args.Length == 2 && args[0] == "gravar") return Gravador.Gravar(args[1]); // gravação da partida
    if (args.Length == 5 && args[0] == "cortar") return Gravador.Cortar(args[1], args[2], args[3], args[4]); // highlights
    pediuNexora = args.Length == 1 && args[0] == "nexora";
    Dados(); // antes de ligar o motor
    Abrir();
    return 0;
  }

  static void Abrir() {
    if (!File.Exists(Path.Combine(pasta, @"runtime\node.exe")) || !File.Exists(Path.Combine(pasta, @"app\src\index.js"))) {
      MessageBox.Show("Não achei os arquivos do Nexo (pastas \"runtime\" e \"app\").\nDescompacte a pasta inteira de novo e abra o nexo.exe de dentro dela.",
        "Nexo", MessageBoxButtons.OK, MessageBoxIcon.Error);
      return;
    }
    bool primeiro;
    using (var trava = new Mutex(true, @"Local\Nexo.Lancador", out primeiro)) {
      if (!primeiro) { AbrirJanela(); return; }

      Application.EnableVisualStyles();
      try { motor = Process.Start(Comando(true)); }
      catch (Exception e) {
        MessageBox.Show("Não consegui abrir o Nexo:\n" + e.Message, "Nexo", MessageBoxButtons.OK, MessageBoxIcon.Error);
        return;
      }

      var menu = new ContextMenuStrip();
      var itAbrir = menu.Items.Add("Abrir janela", null, (s, a) => AbrirJanela());
      itAbrir.Font = new Font(itAbrir.Font, FontStyle.Bold);
      menu.Items.Add(new ToolStripSeparator());
      menu.Items.Add("Sair do Nexo", null, (s, a) => Sair());

      icone = new NotifyIcon();
      // Perto do relógio (área de notificação) vai o cristal; o .exe e a janela continuam com o "Nexo".
      try {
        using (var cristal = new Bitmap(Path.Combine(pasta, @"app\ui\icone.png")))
        using (var pequeno = new Bitmap(cristal, SystemInformation.SmallIconSize))
          icone.Icon = Icon.FromHandle(pequeno.GetHicon());
      } catch { icone.Icon = SystemIcons.Application; }
      icone.Text = "Nexo (aberto)";
      icone.ContextMenuStrip = menu;
      icone.MouseClick += (s, a) => { if (a.Button == MouseButtons.Left) AbrirJanela(); };
      icone.Visible = true;

      // Se o motor fechar sozinho (erro), avisa e encerra o ícone.
      motor.EnableRaisingEvents = true;
      var ui = new Control(); ui.CreateControl();
      motor.Exited += (s, a) => ui.BeginInvoke((MethodInvoker)delegate {
        if (saindo) return;
        int codigo = 0; try { codigo = motor.ExitCode; } catch { }
        saindo = true;
        icone.Visible = false;
        if (codigo != 0)
          MessageBox.Show("O Nexo fechou por causa de um erro.\nAbra de novo. Se continuar, ligue \"Salvar logs\" na engrenagem (⚙) e mande os arquivos.",
            "Nexo", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        Application.Exit();
      });

      ui.BeginInvoke((MethodInvoker)OferecerAtalho);
      SetWinEventHook(3, 3, IntPtr.Zero, aoTrocar, 0, 0, 0); // 3 = outra janela veio para a frente
      Application.Run();
      icone.Dispose();
      GC.KeepAlive(trava);
    }
  }
}
