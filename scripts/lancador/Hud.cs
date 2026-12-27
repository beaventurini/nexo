// "nexo.exe hud": o placar discreto da partida. Recebe uma linha por segundo (itens separados por "|").
// Duas janelinhas sem roubar o foco: o corpo, que o clique atravessa, e a barra de cima, com travar e fechar.
// Destravado, dá para arrastar pela barra. Alt+Shift+N esconde e mostra. Posição e trava ficam guardadas.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

static class Hud {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint tecla);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);

  const int LARGURA = 174, BARRA = 16, LINHA = 14;
  static readonly Size Longe = new Size(1000, 100);
  static readonly Color Fundo = Color.FromArgb(14, 4, 22), Lima = Color.FromArgb(181, 237, 66), Roxo = Color.FromArgb(177, 0, 237),
    Claro = Color.FromArgb(236, 230, 240), Suave = Color.FromArgb(150, 134, 165), Ruim = Color.FromArgb(232, 100, 116);

  // o placar só existe junto do jogo: alt+tab para outro programa esconde
  static bool JogoNaFrente() {
    uint pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    try { using (var p = Process.GetProcessById((int)pid)) return p.ProcessName == "League of Legends"; }
    catch { return false; }
  }

  // cantos arredondados no mesmo jeito do Nexo (dois cantos grandes, dois pequenos)
  static Region Cantos(int w, int h, int a, int b, int c, int d) {
    var g = new GraphicsPath();
    g.AddArc(0, 0, a, a, 180, 90); g.AddArc(w - b, 0, b, b, 270, 90); g.AddArc(w - c, h - c, c, c, 0, 90); g.AddArc(0, h - d, d, d, 90, 90);
    g.CloseFigure();
    return new Region(g);
  }

  class Janela : Form {
    readonly int extra;
    public Janela(int extra) {
      this.extra = extra;
      FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; DoubleBuffered = true;
      AutoScaleMode = AutoScaleMode.None; BackColor = Fundo; Opacity = 0.45;
    }
    protected override bool ShowWithoutActivation { get { return true; } }
    // por cima de tudo, fora do alt+tab e sem pegar o foco
    protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= 0x8 | 0x80 | 0x80000 | 0x08000000 | extra; return p; } }
  }

  class Corpo : Janela {
    public string[] linhas = new string[0];
    public Corpo() : base(0x20) { Text = "Nexora - placar"; } // 0x20: o clique atravessa
    public void Ajustar() {
      ClientSize = new Size(LARGURA, linhas.Length * LINHA + 6);
      Region = Cantos(Width, Height, 1, 1, 18, 4);
      Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e) {
      const TextFormatFlags junto = TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix | TextFormatFlags.EndEllipsis | TextFormatFlags.SingleLine;
      using (var rotulo = new Font("Segoe UI", 7.25f))
      using (var valor = new Font("Segoe UI Semibold", 7.25f))
        for (int i = 0; i < linhas.Length; i++) {
          int y = 2 + i * LINHA, corte = linhas[i].IndexOf("  ", StringComparison.Ordinal);
          if (corte < 0) { TextRenderer.DrawText(e.Graphics, linhas[i], valor, new Rectangle(10, y, LARGURA - 16, LINHA), Claro, junto); continue; }
          string nome = linhas[i].Substring(0, corte), resto = linhas[i].Substring(corte).Trim(), dif = "";
          int p = resto.IndexOf("  (", StringComparison.Ordinal);
          if (p >= 0) { dif = resto.Substring(p).Trim().Trim('(', ')'); resto = resto.Substring(0, p); }
          int direita = LARGURA - 9;
          if (dif.Length > 0) {
            var cor = dif[0] == '+' ? Lima : Ruim;
            if (nome == "Diferença") cor = Claro;
            var t = TextRenderer.MeasureText(e.Graphics, dif, rotulo, Longe, junto);
            TextRenderer.DrawText(e.Graphics, dif, rotulo, new Point(direita - t.Width, y), cor, junto);
            direita -= t.Width + 7;
          }
          var v = TextRenderer.MeasureText(e.Graphics, resto, valor, Longe, junto);
          var corValor = nome == "Diferença" ? (resto.StartsWith("+") ? Lima : Ruim) : Claro;
          TextRenderer.DrawText(e.Graphics, resto, valor, new Point(direita - v.Width, y), corValor, junto);
          TextRenderer.DrawText(e.Graphics, nome, rotulo, new Rectangle(10, y, Math.Max(20, direita - v.Width - 16), LINHA), Suave, junto);
        }
      using (var b = new SolidBrush(Roxo)) e.Graphics.FillRectangle(b, 0, 0, 1, Height);
    }
  }

  class Topo : Janela {
    public bool travado, fechado;
    public Action Moveu = delegate { }, Mudou = delegate { };
    bool arrastando; Point pego;
    public Topo() : base(0) { Text = "Nexora - barra do placar"; ClientSize = new Size(LARGURA, BARRA); Region = Cantos(LARGURA, BARRA, 18, 4, 1, 1); }
    Rectangle Fechar { get { return new Rectangle(LARGURA - 22, 0, 20, BARRA); } }
    Rectangle Travar { get { return new Rectangle(LARGURA - 44, 0, 20, BARRA); } }
    protected override void OnPaint(PaintEventArgs e) {
      const TextFormatFlags meio = TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding;
      using (var f = new Font("Segoe UI Semibold", 6.5f))
        TextRenderer.DrawText(e.Graphics, travado ? "NEXORA" : "NEXORA · arraste", f, new Point(8, 2), Lima, TextFormatFlags.NoPadding);
      using (var icones = new Font("Segoe MDL2 Assets", 6.5f)) {
        TextRenderer.DrawText(e.Graphics, travado ? "\uE72E" : "\uE785", icones, Travar, travado ? Lima : Suave, meio);
        TextRenderer.DrawText(e.Graphics, "\uE8BB", icones, Fechar, Suave, meio);
      }
      using (var b = new SolidBrush(Roxo)) e.Graphics.FillRectangle(b, 0, 0, 1, Height);
    }
    protected override void OnMouseDown(MouseEventArgs e) {
      if (e.Button != MouseButtons.Left) return;
      if (Fechar.Contains(e.Location)) { fechado = true; Mudou(); }
      else if (Travar.Contains(e.Location)) { travado = !travado; Invalidate(); Mudou(); }
      else if (!travado) { arrastando = true; pego = e.Location; Capture = true; }
    }
    protected override void OnMouseMove(MouseEventArgs e) {
      Cursor = travado || Travar.Contains(e.Location) || Fechar.Contains(e.Location) ? Cursors.Default : Cursors.SizeAll;
      if (!arrastando) return;
      Location = new Point(Cursor_().X - pego.X, Cursor_().Y - pego.Y);
      Moveu();
    }
    static Point Cursor_() { return System.Windows.Forms.Cursor.Position; }
    protected override void OnMouseUp(MouseEventArgs e) { if (arrastando) { arrastando = false; Capture = false; Mudou(); } }
    protected override void WndProc(ref Message m) {
      if (m.Msg == 0x312) { fechado = !fechado; Mudou(); }
      base.WndProc(ref m);
    }
  }

  static string Arquivo() { return Path.Combine(Lancador.Dados(), "placar.txt"); }

  public static int Rodar() {
    Application.EnableVisualStyles();
    var corpo = new Corpo();
    var topo = new Topo();
    var tela = Screen.PrimaryScreen.Bounds;
    var onde = new Point(tela.X + 12, tela.Y + tela.Height / 4);
    try {
      var p = File.ReadAllText(Arquivo()).Split(';');
      onde = new Point(int.Parse(p[0]), int.Parse(p[1]));
      topo.travado = p[2] == "1";
    } catch { }
    // fora da tela (trocou de monitor ou de resolução): volta para dentro
    topo.Location = new Point(Math.Max(tela.Left, Math.Min(onde.X, tela.Right - LARGURA)), Math.Max(tela.Top, Math.Min(onde.Y, tela.Bottom - BARRA)));
    Action colar = delegate { corpo.Location = new Point(topo.Left, topo.Top + BARRA); };
    Action olhar = delegate {
      bool mostrar = !topo.fechado && corpo.linhas.Length > 0 && JogoNaFrente();
      if (mostrar && !corpo.Visible) { colar(); topo.Show(); corpo.Show(); }
      else if (!mostrar && corpo.Visible) { corpo.Hide(); topo.Hide(); }
    };
    topo.Moveu = colar;
    topo.Mudou = delegate {
      try {
        Directory.CreateDirectory(Path.GetDirectoryName(Arquivo()));
        File.WriteAllText(Arquivo(), topo.Left + ";" + topo.Top + ";" + (topo.travado ? "1" : "0"));
      } catch { }
      olhar();
    };
    var forcar = corpo.Handle;
    var barra = topo.Handle;
    RegisterHotKey(barra, 2, 0x1 | 0x4 | 0x4000, (uint)Keys.N); // Alt+Shift+N
    var olho = new System.Windows.Forms.Timer { Interval = 200 };
    olho.Tick += delegate { olhar(); };
    olho.Start();
    var t = new Thread(() => {
      var entrada = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
      string l;
      while ((l = entrada.ReadLine()) != null) {
        var partes = l.Split('|');
        corpo.BeginInvoke((MethodInvoker)delegate { corpo.linhas = partes; corpo.Ajustar(); });
      }
      corpo.BeginInvoke((MethodInvoker)Application.ExitThread);
    });
    t.IsBackground = true;
    t.Start();
    Application.Run();
    UnregisterHotKey(barra, 2);
    return 0;
  }
}
