// Plaquinha com o tier embaixo de cada carta do ARAM: Desordem (pedido 24/12/2026).
// Roda só durante a partida, como "nexo.exe cartas", ligado e desligado pelo motor (src\features\cartasNoJogo.js).
// Como funciona: olha a faixa da TELA onde fica o nome das três cartas, lê o texto com o leitor que já vem no Windows
// e desenha a letra por cima, numa janelinha que não recebe clique. Não toca no jogo: não lê a memória dele, não injeta
// nada e não aperta tecla. A imagem é usada na hora e descartada: não é salva nem enviada.
// Entrada (texto, uma linha por vez): "campeao<TAB>Zeri", "icone<TAB>base64", "carta<TAB>S<TAB>Nome[<TAB>54% vit.]", "pronto". Fechou a entrada = sai.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Windows.Foundation;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

public class Carta { public string Letra, Nome, Chave, Vit; } // Vit: vitória do item da Arena ("54% vit."), ou nada

public static class Cartas {
  // Medidas em relação à ALTURA do jogo (conferidas num print de 1904x993): as cartas ficam centralizadas na largura.
  const double ENTRE = 0.3404, LARGURA = 0.270, NOME_TOPO = 0.358, NOME_FIM = 0.455, PLACA_TOPO = 0.618, PLACA_L = 0.11, PLACA_A = 0.0625;
  public static readonly List<Carta> Lista = new List<Carta>();
  static string campeao = "", rotulo = "Tier"; static Image icone;

  [StructLayout(LayoutKind.Sequential)] struct R { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] struct P { public int x, y; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string classe, string titulo);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref P p);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);

  // ---- nomes: sem acento, sem espaço, sem maiúscula
  public static string Chave(string s) {
    var b = new StringBuilder();
    foreach (char c in (s ?? "").Normalize(NormalizationForm.FormD))
      if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark && char.IsLetterOrDigit(c)) b.Append(char.ToLowerInvariant(c));
    return b.ToString();
  }
  static int Distancia(string a, string b, int max) {
    if (Math.Abs(a.Length - b.Length) > max) return max + 1;
    var antes = new int[b.Length + 1]; var agora = new int[b.Length + 1];
    for (int j = 0; j <= b.Length; j++) antes[j] = j;
    for (int i = 1; i <= a.Length; i++) {
      agora[0] = i;
      for (int j = 1; j <= b.Length; j++) agora[j] = Math.Min(Math.Min(agora[j - 1], antes[j]) + 1, antes[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
      var t = antes; antes = agora; agora = t;
    }
    return antes[b.Length];
  }
  // O leitor pode errar uma letra ou outra. Na dúvida (duas cartas igualmente parecidas), não mostra nada.
  public static Carta Achar(IList<string> linhas) {
    Carta melhor = null; int menor = 99; bool empate = false;
    var textos = new List<string>();
    for (int i = 0; i < linhas.Count; i++) { textos.Add(Chave(linhas[i])); if (i + 1 < linhas.Count) textos.Add(Chave(linhas[i] + linhas[i + 1])); }
    foreach (var c in Lista) {
      int max = c.Chave.Length < 5 ? 0 : c.Chave.Length < 10 ? 1 : c.Chave.Length / 6;
      foreach (var t in textos) {
        if (t.Length == 0) continue;
        int d = Distancia(t, c.Chave, max);
        if (d > max) continue;
        if (d < menor) { menor = d; melhor = c; empate = false; } else if (d == menor && melhor != c && melhor.Letra != c.Letra) empate = true;
      }
    }
    return empate ? null : melhor;
  }

  // ---- imagem
  public static Rectangle Faixa(int l, int a, int k) {
    int w = (int)(a * LARGURA), topo = (int)(a * NOME_TOPO);
    return new Rectangle((int)(l / 2.0 + (k - 1) * ENTRE * a - w / 2.0), topo, w, (int)(a * NOME_FIM) - topo);
  }
  static byte[] Pontos(Bitmap b) {
    var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppPArgb);
    try { var p = new byte[d.Stride * b.Height]; Marshal.Copy(d.Scan0, p, 0, p.Length); return p; } finally { b.UnlockBits(d); }
  }
  // Barato, para não ler texto à toa: fundo escuro e liso com um pouco de letra clara no meio.
  public static bool PareceCarta(Bitmap b) {
    var p = Pontos(b); int claros = 0, escuros = 0, n = 0;
    for (int i = 0; i + 3 < p.Length; i += 12) { int v = (p[i] + p[i + 1] * 2 + p[i + 2]) / 4; n++; if (v > 165) claros++; else if (v < 70) escuros++; }
    return n > 0 && escuros > n * 0.70 && claros > n * 0.004 && claros < n * 0.20;
  }
  // sem as extensões AsTask/AsBuffer: elas pedem um arquivo do kit de desenvolvimento que o Windows comum não tem
  static Task<OcrResult> Reconhecer(OcrEngine leitor, SoftwareBitmap s) {
    var fim = new TaskCompletionSource<OcrResult>();
    leitor.RecognizeAsync(s).Completed = delegate(IAsyncOperation<OcrResult> op, AsyncStatus st) {
      try { if (st == AsyncStatus.Completed) fim.TrySetResult(op.GetResults()); else fim.TrySetException(new Exception("leitor: " + st)); } catch (Exception e) { fim.TrySetException(e); }
    };
    return fim.Task;
  }
  static IBuffer Pacote(byte[] p) { using (var w = new DataWriter()) { w.WriteBytes(p); return w.DetachBuffer(); } }
  public static async Task<List<string>> Ler(OcrEngine leitor, Bitmap b) {
    int k = b.Height < 140 ? 3 : 2;
    using (var g = new Bitmap(b.Width * k, b.Height * k, PixelFormat.Format32bppPArgb)) {
      using (var d = Graphics.FromImage(g)) { d.InterpolationMode = InterpolationMode.HighQualityBicubic; d.DrawImage(b, new Rectangle(0, 0, g.Width, g.Height)); }
      using (var s = SoftwareBitmap.CreateCopyFromBuffer(Pacote(Pontos(g)), BitmapPixelFormat.Bgra8, g.Width, g.Height, BitmapAlphaMode.Premultiplied)) {
        var r = await Reconhecer(leitor, s).ConfigureAwait(false);
        var l = new List<string>(); foreach (var x in r.Lines) l.Add(x.Text);
        return l;
      }
    }
  }
  // As três cartas (null = não reconheci). recorte devolve um pedaço da tela do jogo.
  // Conta ao motor o que viu, só quando muda: vai para o registro do app (nunca a imagem nem texto que não seja nome de carta).
  static TextWriter saida; static string dito = "";
  static void Dizer(string s) {
    if (s == dito) return; dito = s;
    try { if (saida == null) saida = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true }; saida.WriteLine(s); } catch { }
  }
  static readonly bool depurar = Environment.GetEnvironmentVariable("NEXO_CARTAS_DEPURAR") == "1";
  public static async Task<Carta[]> Olhar(OcrEngine leitor, int l, int a, Func<Rectangle, Bitmap> recorte) {
    var r = new Carta[3]; var partes = new Bitmap[3];
    try {
      int parecem = 0;
      for (int k = 0; k < 3; k++) { partes[k] = recorte(Faixa(l, a, k)); if (PareceCarta(partes[k])) parecem++; else { partes[k].Dispose(); partes[k] = null; } }
      if (parecem < 2) return r;
      int achei = 0; string cru = "";
      for (int k = 0; k < 3; k++) if (partes[k] != null) { var t = await Ler(leitor, partes[k]).ConfigureAwait(false); if (depurar) cru += " [" + string.Join("/", t) + "]"; r[k] = Achar(t); if (r[k] != null) achei++; }
      if (achei > 0 || depurar) Dizer(string.Join(" | ", Array.ConvertAll(r, x => x == null ? "?" : x.Nome + " = " + x.Letra)) + cru);
      return achei >= 2 ? r : new Carta[3]; // uma só pode ser coincidência com outro texto da tela
    } finally { foreach (var x in partes) if (x != null) x.Dispose(); }
  }

  // ---- plaquinha
  static readonly Dictionary<string, Color> Cores = new Dictionary<string, Color> { { "S", Color.FromArgb(235, 156, 0) }, { "A", Color.FromArgb(47, 201, 192) },
    { "B", Color.FromArgb(127, 179, 213) }, { "C", Color.FromArgb(144, 118, 89) }, { "D", Color.FromArgb(103, 102, 120) }, { "E", Color.FromArgb(78, 78, 98) } };
  public static void Desenhar(Graphics g, int w, int h, string letra, string vit = null) {
    g.SmoothingMode = SmoothingMode.AntiAlias; g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
    g.Clear(Color.FromArgb(24, 26, 34));
    float u = h / (vit == null ? 60f : 82f); // com a vitória a plaquinha ganha uma linha
    var meio = new StringFormat { LineAlignment = StringAlignment.Center, FormatFlags = StringFormatFlags.NoWrap, Trimming = StringTrimming.EllipsisCharacter };
    using (var f = new Font("Segoe UI", 9.5f * u, FontStyle.Bold, GraphicsUnit.Pixel)) using (var claro = new SolidBrush(Color.FromArgb(214, 216, 224))) {
      float direita = w - 28 * u;
      g.DrawString(campeao.ToUpperInvariant(), f, claro, new RectangleF(9 * u, 6 * u, direita - 9 * u, 22 * u), meio);
      g.DrawString(rotulo, f, claro, new RectangleF(9 * u, 32 * u, direita - 9 * u, 22 * u), meio);
      if (vit != null) g.DrawString(vit, f, claro, new RectangleF(9 * u, 57 * u, w - 12 * u, 22 * u), meio);
      if (icone != null) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.DrawImage(icone, direita, 8 * u, 18 * u, 18 * u); }
      float x = direita, y = 33 * u, l = 18 * u, a = 21 * u;
      Color cor; if (!Cores.TryGetValue(letra, out cor)) cor = Color.Gray;
      using (var fundo = new SolidBrush(cor)) g.FillPolygon(fundo, new[] { new PointF(x, y), new PointF(x + l, y), new PointF(x + l, y + a * .75f), new PointF(x + l / 2, y + a), new PointF(x, y + a * .75f) });
      var centro = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center };
      using (var fl = new Font("Segoe UI", 12.5f * u, FontStyle.Bold, GraphicsUnit.Pixel)) g.DrawString(letra, fl, Brushes.White, new RectangleF(x - 4 * u, y - 2 * u, l + 8 * u, a), centro);
    }
  }
  class Placa : Form {
    public string Letra = "", Vit;
    public Placa() { FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; DoubleBuffered = true; Opacity = 0.94; Text = "Nexo - tier da carta"; }
    protected override bool ShowWithoutActivation { get { return true; } }
    // por cima, fora do alt+tab, sem foco, e o clique passa direto para o jogo
    protected override CreateParams CreateParams { get { var c = base.CreateParams; c.ExStyle |= 0x8 | 0x20 | 0x80 | 0x80000 | 0x8000000; return c; } }
    protected override void OnPaint(PaintEventArgs e) { Desenhar(e.Graphics, ClientSize.Width, ClientSize.Height, Letra, Vit); }
    public void Por(Rectangle r, string letra, string vit) {
      if (vit != null) r.Height = r.Height * 82 / 60;
      if (Bounds != r) { Bounds = r; float a = r.Height / 7f; using (var c = new GraphicsPath()) { c.AddArc(0, 0, a * 2, a * 2, 180, 90); c.AddArc(r.Width - a * 2, 0, a * 2, a * 2, 270, 90); c.AddArc(r.Width - a * 2, r.Height - a * 2, a * 2, a * 2, 0, 90); c.AddArc(0, r.Height - a * 2, a * 2, a * 2, 90, 90); Region = new Region(c); } }
      if (Letra != letra || Vit != vit) { Letra = letra; Vit = vit; Invalidate(); }
      if (!Visible) Show();
    }
  }

  static void Entrada(Control ui) {
    try {
      using (var e = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false))) {
        string s; var novas = new List<Carta>();
        while ((s = e.ReadLine()) != null) {
          var p = s.Split('\t');
          if (p[0] == "campeao" && p.Length == 2) { string n = p[1]; ui.BeginInvoke((MethodInvoker)delegate { campeao = n; }); }
          else if (p[0] == "rotulo" && p.Length == 2) { string n = p[1]; ui.BeginInvoke((MethodInvoker)delegate { rotulo = n; }); }
          else if (p[0] == "icone" && p.Length == 2) { try { var img = Image.FromStream(new MemoryStream(Convert.FromBase64String(p[1]))); ui.BeginInvoke((MethodInvoker)delegate { icone = img; }); } catch { } }
          else if (p[0] == "carta" && (p.Length == 3 || p.Length == 4)) { var c = new Carta { Letra = p[1], Nome = p[2], Chave = Chave(p[2]), Vit = p.Length == 4 ? p[3] : null }; if (c.Chave.Length > 1) novas.Add(c); }
          else if (p[0] == "pronto") { var l = novas; novas = new List<Carta>(); ui.BeginInvoke((MethodInvoker)delegate { Lista.Clear(); Lista.AddRange(l); }); }
        }
      }
    } catch { }
    try { ui.BeginInvoke((MethodInvoker)Application.Exit); } catch { Environment.Exit(0); }
  }

  public static int Rodar() {
    try { SetProcessDpiAwarenessContext((IntPtr)(-4)); } catch { }
    var leitor = OcrEngine.TryCreateFromUserProfileLanguages();
    if (leitor == null) return 3; // Windows sem o leitor de texto
    Application.EnableVisualStyles();
    var ui = new Control(); ui.CreateControl();
    var placas = new[] { new Placa(), new Placa(), new Placa() };
    new Thread(delegate() { Entrada(ui); }) { IsBackground = true }.Start();
    bool ocupado = false; int ultimoL = 0, ultimoA = 0;
    Action esconder = delegate { foreach (var p in placas) if (p.Visible) p.Hide(); };
    var tempo = new System.Windows.Forms.Timer { Interval = 600 };
    tempo.Tick += async delegate {
      if (ocupado) return;
      ocupado = true;
      try {
        IntPtr jogo = FindWindow("RiotWindowClass", null); R r; var o = new P();
        // só com o jogo na frente: no alt+tab as plaquinhas somem junto
        if (Lista.Count == 0 || jogo == IntPtr.Zero || GetForegroundWindow() != jogo || !GetClientRect(jogo, out r) || r.b < 400 || !ClientToScreen(jogo, ref o)) { esconder(); return; }
        int l = r.r, a = r.b;
        if (l != ultimoL || a != ultimoA) { ultimoL = l; ultimoA = a; Dizer("jogo na tela, " + l + "x" + a); }
        var achadas = await Olhar(leitor, l, a, delegate(Rectangle f) {
          var b = new Bitmap(f.Width, f.Height, PixelFormat.Format32bppPArgb);
          using (var g = Graphics.FromImage(b)) g.CopyFromScreen(o.x + f.X, o.y + f.Y, 0, 0, f.Size);
          return b;
        });
        if (GetForegroundWindow() != jogo) { esconder(); return; }
        int w = (int)(a * PLACA_L), h = (int)(a * PLACA_A);
        for (int k = 0; k < 3; k++) {
          if (achadas[k] == null) { if (placas[k].Visible) placas[k].Hide(); continue; }
          placas[k].Por(new Rectangle(o.x + (int)(l / 2.0 + (k - 1) * ENTRE * a - w / 2.0), o.y + (int)(a * PLACA_TOPO), w, h), achadas[k].Letra, achadas[k].Vit);
        }
      } catch { esconder(); } finally { ocupado = false; }
    };
    tempo.Start();
    Application.Run();
    return 0;
  }
}
