// Aviso no canto da tela, no estilo do aviso da Steam (pedido 20/12, aba Client → "Notificação").
// É uma janelinha do próprio Windows (WinForms) que sobe no canto de baixo à direita, fica uns segundos e some.
// Não rouba o foco do que você está fazendo. Clicar nela abre o Nexo.
// Peso: um processo do PowerShell que vive só enquanto o aviso está na tela (~7 s). Nada fica rodando depois.
// Título e texto vão por variável de ambiente (nunca montados dentro do comando).
import { spawn } from 'node:child_process'

const CS_AVISO = `using System; using System.Drawing; using System.Windows.Forms; using System.Runtime.InteropServices;
public class AvisoNexo : Form {
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams { get { var cp = base.CreateParams; cp.ExStyle |= 0x08000000 | 0x80 | 0x8; return cp; } }
  public bool Clicou;
  Timer tempo; int etapa; int alvoTopo, passoTopo; int resta;
  public static int Mostrar(string titulo, string texto, string ico, int segundos) {
    try { SetProcessDPIAware(); } catch {}
    Application.EnableVisualStyles();
    var f = new AvisoNexo(titulo, texto, ico, segundos);
    Application.Run(f);
    return f.Clicou ? 3 : 0;
  }
  AvisoNexo(string titulo, string texto, string ico, int segundos) {
    FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; TopMost = true; StartPosition = FormStartPosition.Manual;
    BackColor = Color.FromArgb(27, 30, 38); Cursor = Cursors.Hand; Text = "Nexo aviso";
    float s; using (var g = CreateGraphics()) s = g.DpiX / 96f;
    int W = (int)(340 * s), H = (int)(84 * s);
    Size = new Size(W, H);
    var area = Screen.PrimaryScreen.WorkingArea;
    Left = area.Right - W - (int)(14 * s);
    alvoTopo = area.Bottom - H - (int)(14 * s);
    passoTopo = Math.Max(1, (int)(2 * s));
    Top = alvoTopo + (int)(24 * s); Opacity = 0;
    var barra = new Panel { BackColor = Color.FromArgb(60, 207, 155), Left = 0, Top = 0, Width = Math.Max(3, (int)(4 * s)), Height = H };
    int lado = (int)(44 * s);
    var foto = new PictureBox { Left = (int)(18 * s), Top = (H - lado) / 2, Width = lado, Height = lado, SizeMode = PictureBoxSizeMode.Zoom };
    try { foto.Image = Image.FromFile(ico); } catch {}
    var l1 = new Label { Text = titulo, ForeColor = Color.FromArgb(236, 238, 242), Font = new Font("Segoe UI", 10.5f, FontStyle.Bold),
      Left = (int)(74 * s), Top = (int)(15 * s), Width = W - (int)(86 * s), Height = (int)(24 * s), AutoEllipsis = true };
    var l2 = new Label { Text = texto, ForeColor = Color.FromArgb(154, 161, 173), Font = new Font("Segoe UI", 9f),
      Left = (int)(74 * s), Top = (int)(40 * s), Width = W - (int)(86 * s), Height = (int)(36 * s), AutoEllipsis = true };
    Controls.Add(barra); Controls.Add(foto); Controls.Add(l1); Controls.Add(l2);
    EventHandler clique = (a, b) => { Clicou = true; Close(); };
    Click += clique; foreach (Control c in Controls) { c.Click += clique; c.Cursor = Cursors.Hand; }
    resta = Math.Max(2, segundos) * 1000;
    tempo = new Timer { Interval = 15 };
    tempo.Tick += (a, b) => Passo();
    Shown += (a, b) => tempo.Start();
  }
  protected override void OnHandleCreated(EventArgs e) {
    base.OnHandleCreated(e);
    try { int canto = 2; DwmSetWindowAttribute(Handle, 33, ref canto, 4); } catch {}
  }
  protected override void OnPaint(PaintEventArgs e) {
    base.OnPaint(e);
    using (var p = new Pen(Color.FromArgb(48, 53, 63))) e.Graphics.DrawRectangle(p, 0, 0, Width - 1, Height - 1);
  }
  void Passo() {
    if (etapa == 0) {
      Opacity = Math.Min(1, Opacity + 0.08);
      if (Top > alvoTopo) Top = Math.Max(alvoTopo, Top - passoTopo);
      if (Opacity >= 1 && Top <= alvoTopo) etapa = 1;
    } else if (etapa == 1) {
      // Com o mouse em cima, o aviso espera.
      if (!Bounds.Contains(Cursor.Position)) resta -= tempo.Interval;
      if (resta <= 0) etapa = 2;
    } else {
      Opacity -= 0.06;
      if (Opacity <= 0) { tempo.Stop(); Close(); }
    }
  }
}`

let atual = null

// aoClicar: chamado se a pessoa clicar no aviso.
export function notificar({ titulo, texto, icone, segundos = 6, aoClicar }) {
  if (process.env.SEM_NAVEGADOR || process.platform !== 'win32') return
  // Um aviso novo substitui o anterior (nunca empilha vários).
  try { atual?.kill() } catch {}
  const ps = 'Add-Type -TypeDefinition $env:NEXO_CS_AVISO -ReferencedAssemblies System.Windows.Forms, System.Drawing; ' +
    'exit ([AvisoNexo]::Mostrar($env:NEXO_AVISO_TITULO, $env:NEXO_AVISO_TEXTO, $env:NEXO_AVISO_ICO, [int]$env:NEXO_AVISO_SEG))'
  const p = spawn('powershell', ['-NoProfile', '-NonInteractive', '-STA', '-Command', ps], {
    windowsHide: true, stdio: 'ignore',
    env: { ...process.env, NEXO_CS_AVISO: CS_AVISO, NEXO_AVISO_TITULO: String(titulo || '').slice(0, 80),
      NEXO_AVISO_TEXTO: String(texto || '').slice(0, 160), NEXO_AVISO_ICO: icone || '', NEXO_AVISO_SEG: String(segundos) },
  })
  atual = p
  p.on('error', () => {})
  p.on('exit', (codigo) => {
    if (atual === p) atual = null
    if (codigo === 3) { try { aoClicar?.() } catch {} }
  })
  return p
}

export function fecharNotificacao() { try { atual?.kill() } catch {} }
