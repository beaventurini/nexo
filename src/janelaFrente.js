// Código do Windows que traz uma janela do app para a frente. Cada comando mira só a janela dele:
// FrenteNexo = a principal; TopoNexo = a do Nexora. (Em 24/12/2026 o do Nexora achava a principal: ela ficava
// presa por cima de tudo e o Nexora não abria.)
export const CS_TITULO = `  static bool EhNexo(StringBuilder t) { var s = t.ToString(); return s == "Nexo" || s.EndsWith(" PARTIDA ENCONTRADA"); }`
const montar = (classe, alvo, trazer) => `using System; using System.Runtime.InteropServices; using System.Text;
public static class ${classe} {
${CS_TITULO}
  static bool Alvo(StringBuilder t) { return ${alvo}; }
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  static bool DoLol(IntPtr h) {
    var t = new StringBuilder(256); GetWindowText(h, t, 256);
    if (EhNexo(t) || t.ToString() == "Nexora") return true;
    uint p; GetWindowThreadProcessId(h, out p);
    try { return System.Diagnostics.Process.GetProcessById((int)p).ProcessName.StartsWith("League", StringComparison.OrdinalIgnoreCase); } catch { return false; }
  }
  delegate bool EP(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EP f, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  // pede para fechar, como o X: a janela guarda as preferências antes de sair (a do Nexora não é tocada)
  public static int Fechar() {
    int n = 0;
    EnumWindows((h, l) => {
      var t = new StringBuilder(256); GetWindowText(h, t, 256);
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      if (Alvo(t) && c.ToString().StartsWith("Chrome_WidgetWin") && IsWindowVisible(h)) { PostMessage(h, 0x10, IntPtr.Zero, IntPtr.Zero); n++; }
      return true;
    }, IntPtr.Zero);
    return n;
  }
  // tira de "sempre por cima", sem mexer no foco
  public static void Soltar() {
    EnumWindows((h, l) => {
      var t = new StringBuilder(256); GetWindowText(h, t, 256);
      if (Alvo(t)) SetWindowPos(h, (IntPtr)(-2), 0, 0, 0, 0, 0x13);
      return true;
    }, IntPtr.Zero);
  }
  public static int Trazer() {
    int n = 0;
    EnumWindows((h, l) => {
      var t = new StringBuilder(256); GetWindowText(h, t, 256);
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      if (Alvo(t) && c.ToString().StartsWith("Chrome_WidgetWin") && IsWindowVisible(h)) {
        if (IsIconic(h)) ShowWindow(h, 9);
${trazer}
        n++;
      }
      return true;
    }, IntPtr.Zero);
    return n;
  }
}`

// principal: passa pela frente de todas e solta em seguida, senão ela não sai no alt+tab
const SOLTA = `        SetWindowPos(h, (IntPtr)(-1), 0, 0, 0, 0, 0x43);
        SetWindowPos(h, (IntPtr)(-2), 0, 0, 0, 0, 0x43);
        uint eu = GetCurrentThreadId(), dono = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
        bool ligou = dono != 0 && dono != eu && AttachThreadInput(eu, dono, true);
        SetForegroundWindow(h);
        if (ligou) AttachThreadInput(eu, dono, false);`
// Nexora na seleção (picks e bans): fica por cima. O nexo.exe (NEXO_FRENTE) solta quando a pessoa vai para outro
// programa e não prende de novo; sem ele, nunca fica preso. Fora da seleção vale o CS_VEZ: só passa para a frente.
const PRENDE = `        SetWindowPos(h, (IntPtr)(-1), 0, 0, 0, 0, 0x53);
        if (Environment.GetEnvironmentVariable("NEXO_FRENTE") != "1" || !DoLol(GetForegroundWindow())) SetWindowPos(h, (IntPtr)(-2), 0, 0, 0, 0, 0x53);`

export const CS_FRENTE = montar('FrenteNexo', 'EhNexo(t)', SOLTA)
export const CS_TOPO = montar('TopoNexo', 't.ToString() == "Nexora"', PRENDE)
export const CS_VEZ = montar('TopoNexo', 't.ToString() == "Nexora"', SOLTA)
