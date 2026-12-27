// "nexo.exe atalho": segura o Ctrl+Z (e o Ctrl+X) só enquanto a partida carrega. Cada aperto vira uma linha na saída.
// Fecha quando o motor corta a entrada (a partida começou).
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

static class Atalho {
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint tecla);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);

  class Ouvinte : Form {
    public Stream saida = Console.OpenStandardOutput();
    protected override void SetVisibleCore(bool v) { base.SetVisibleCore(false); }
    protected override void WndProc(ref Message m) {
      if (m.Msg == 0x312) { try { saida.WriteByte((byte)'x'); saida.WriteByte((byte)'\n'); saida.Flush(); } catch { Application.ExitThread(); } }
      base.WndProc(ref m);
    }
  }

  // Aviso pequeno no alto do jogo enquanto carrega: não recebe clique, não pega o foco e some no alt+tab.
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string classe, string titulo);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [StructLayout(LayoutKind.Sequential)] struct R { public int l, t, r, b; }

  class Aviso : Form {
    public string Texto = "";
    public Aviso() { FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; DoubleBuffered = true; Opacity = 0.94; BackColor = System.Drawing.Color.FromArgb(24, 26, 34); Text = "Nexo - aviso do Ctrl+Z"; }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams { get { var c = base.CreateParams; c.ExStyle |= 0x8 | 0x20 | 0x80 | 0x80000 | 0x8000000; return c; } }
    protected override void OnPaint(PaintEventArgs e) {
      e.Graphics.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
      using (var f = new System.Drawing.Font("Segoe UI", ClientSize.Height * 0.42f, System.Drawing.FontStyle.Bold, System.Drawing.GraphicsUnit.Pixel))
      using (var meio = new System.Drawing.StringFormat { Alignment = System.Drawing.StringAlignment.Center, LineAlignment = System.Drawing.StringAlignment.Center })
        e.Graphics.DrawString(Texto, f, System.Drawing.Brushes.White, ClientRectangle, meio);
    }
  }

  public static int Rodar() {
    try { SetProcessDpiAwarenessContext((IntPtr)(-4)); } catch { }
    var o = new Ouvinte();
    var h = o.Handle;
    bool z = RegisterHotKey(h, 2, 0x2 | 0x4000, (uint)Keys.Z); // Ctrl+Z, sem repetir
    bool x = RegisterHotKey(h, 1, 0x2 | 0x4000, (uint)Keys.X); // Ctrl+X continua valendo
    if (!z && !x) return 2; // os dois já são de outro programa
    var t = new Thread(() => {
      var entrada = Console.OpenStandardInput();
      while (entrada.ReadByte() >= 0) { }
      o.BeginInvoke((MethodInvoker)Application.ExitThread);
    });
    t.IsBackground = true;
    t.Start();
    var aviso = new Aviso { Texto = "Aperte Ctrl+" + (z ? "Z" : "X") + " para ver os dados dos jogadores" };
    var tempo = new System.Windows.Forms.Timer { Interval = 500 };
    tempo.Tick += delegate {
      IntPtr jogo = FindWindow("RiotWindowClass", null); R r;
      if (jogo == IntPtr.Zero || GetForegroundWindow() != jogo || !GetWindowRect(jogo, out r) || r.b - r.t < 400) { if (aviso.Visible) aviso.Hide(); return; }
      int a = (r.b - r.t) / 24, l = a * 13;
      var onde = new System.Drawing.Rectangle(r.l + (r.r - r.l - l) / 2, r.t + a / 2, l, a);
      if (aviso.Bounds != onde) { aviso.Bounds = onde; aviso.Invalidate(); }
      if (!aviso.Visible) aviso.Show();
    };
    tempo.Start();
    Application.Run();
    UnregisterHotKey(h, 1);
    UnregisterHotKey(h, 2);
    return 0;
  }
}
