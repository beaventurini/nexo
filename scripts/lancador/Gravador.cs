// "nexo.exe gravar <saida.mp4>": grava o monitor principal com o som do PC, até a entrada fechar.
// "nexo.exe cortar <entrada> <saida> <inicio> <fim>": tira um trecho (segundos) para os highlights.
// Só usa o que já vem no Windows: captura de tela do sistema e o codificador de vídeo da placa.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Threading;
using Windows.Foundation;
using Windows.Graphics.Capture;
using Windows.Graphics.DirectX;
using Windows.Graphics.DirectX.Direct3D11;
using Windows.Media.Core;
using Windows.Media.Editing;
using Windows.Media.MediaProperties;
using Windows.Media.Transcoding;
using Windows.Security.Cryptography;
using Windows.Storage;
using Windows.Storage.Streams;

static class Gravador {
  [ComImport, Guid("3628E81B-3CAC-4C60-B7F4-23CE0E0C3356"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IItemInterop {
    [PreserveSig] int CreateForWindow(IntPtr janela, ref Guid iid, out IntPtr item);
    [PreserveSig] int CreateForMonitor(IntPtr monitor, ref Guid iid, out IntPtr item);
  }
  [DllImport("d3d11.dll")] static extern int D3D11CreateDevice(IntPtr adaptador, int tipo, IntPtr sw, uint flags, IntPtr niveis, uint n, uint sdk, out IntPtr device, out int nivel, out IntPtr contexto);
  [DllImport("d3d11.dll")] static extern int CreateDirect3D11DeviceFromDXGIDevice(IntPtr dxgi, out IntPtr inspectable);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(long ponto, uint flags);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

  // ---------- som do PC (WASAPI, em "loopback": o que sai nas caixas) ----------
  [StructLayout(LayoutKind.Sequential, Pack = 1)]
  struct Formato { public ushort tag, canais; public uint taxa, bytesPorSegundo; public ushort bloco, bits, extra; }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerador { }
  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IEnumerador { int Listar(int fluxo, int estado, out IntPtr lista); int Padrao(int fluxo, int papel, out IAparelho aparelho); }
  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAparelho { int Activate(ref Guid iid, int contexto, IntPtr parametros, [MarshalAs(UnmanagedType.IUnknown)] out object saida); }
  [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ICliente {
    [PreserveSig] int Initialize(int modo, uint flags, long duracao, long periodo, ref Formato formato, IntPtr sessao);
    int GetBufferSize(out uint quadros); int GetStreamLatency(out long latencia); int GetCurrentPadding(out uint quadros);
    int IsFormatSupported(int modo, IntPtr formato, out IntPtr proximo); int GetMixFormat(out IntPtr formato); int GetDevicePeriod(out long padrao, out long minimo);
    [PreserveSig] int Start(); [PreserveSig] int Stop(); int Reset(); int SetEventHandle(IntPtr evento);
    int GetService(ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object servico);
  }
  [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ICaptura {
    [PreserveSig] int GetBuffer(out IntPtr dados, out uint quadros, out uint flags, out long posicao, out long relogio);
    [PreserveSig] int ReleaseBuffer(uint quadros);
    [PreserveSig] int GetNextPacketSize(out uint quadros);
  }

  const int Taxa = 48000, Bloco = 4, Pedaco = Taxa / 50; // 20 ms de som estéreo de 16 bits
  static readonly Queue<byte> som = new Queue<byte>();
  static volatile bool parando;

  static void CapturarSom() {
    try {
      IAparelho aparelho; object o;
      ((IEnumerador)new Enumerador()).Padrao(0, 0, out aparelho);
      var iid = typeof(ICliente).GUID; aparelho.Activate(ref iid, 23, IntPtr.Zero, out o);
      var cliente = (ICliente)o;
      var f = new Formato { tag = 1, canais = 2, taxa = Taxa, bits = 16, bloco = Bloco, bytesPorSegundo = Taxa * Bloco };
      // loopback + o Windows converte para o formato pedido
      if (cliente.Initialize(0, 0x00020000 | 0x80000000 | 0x08000000, 10000000, 0, ref f, IntPtr.Zero) != 0) return;
      var iidC = typeof(ICaptura).GUID; cliente.GetService(ref iidC, out o);
      var captura = (ICaptura)o;
      cliente.Start();
      while (!parando) {
        uint n;
        while (captura.GetNextPacketSize(out n) == 0 && n > 0) {
          IntPtr p; uint quadros, flags; long a, b;
          if (captura.GetBuffer(out p, out quadros, out flags, out a, out b) != 0) break;
          var bytes = new byte[quadros * Bloco];
          if ((flags & 2) == 0) Marshal.Copy(p, bytes, 0, bytes.Length); // 2 = silêncio
          captura.ReleaseBuffer(quadros);
          lock (som) { foreach (var x in bytes) som.Enqueue(x); while (som.Count > Taxa * Bloco) som.Dequeue(); }
        }
        Thread.Sleep(10);
      }
      cliente.Stop();
    } catch { /* sem som: grava só o vídeo (silêncio) */ }
  }

  // ---------- esperar as tarefas do Windows sem depender de bibliotecas extras ----------
  static void Esperar(IAsyncInfo op) {
    while (op.Status == AsyncStatus.Started) Thread.Sleep(20);
    if (op.Status != AsyncStatus.Completed) throw op.ErrorCode ?? new Exception("cancelado");
  }
  static T Resultado<T>(IAsyncOperation<T> op) { Esperar(op); return op.GetResults(); }
  static StorageFile NovoArquivo(string caminho) {
    var pasta = Resultado(StorageFolder.GetFolderFromPathAsync(Path.GetDirectoryName(Path.GetFullPath(caminho))));
    return Resultado(pasta.CreateFileAsync(Path.GetFileName(caminho), CreationCollisionOption.ReplaceExisting));
  }

  static void Ok(int hr) { if (hr < 0) Marshal.ThrowExceptionForHR(hr); }

  static IDirect3DDevice CriarDevice() {
    IntPtr device, contexto; int nivel;
    // placa de vídeo; 0x20 = aceita imagens BGRA
    if (D3D11CreateDevice(IntPtr.Zero, 1, IntPtr.Zero, 0x20, IntPtr.Zero, 0, 7, out device, out nivel, out contexto) < 0)
      Ok(D3D11CreateDevice(IntPtr.Zero, 5, IntPtr.Zero, 0x20, IntPtr.Zero, 0, 7, out device, out nivel, out contexto));
    var iidDxgi = new Guid("54ec77fa-1377-44e6-8c32-88fd5f44c84c"); IntPtr dxgi, insp;
    Ok(Marshal.QueryInterface(device, ref iidDxgi, out dxgi));
    Ok(CreateDirect3D11DeviceFromDXGIDevice(dxgi, out insp));
    var d = (IDirect3DDevice)Marshal.GetObjectForIUnknown(insp);
    Marshal.Release(insp); Marshal.Release(dxgi); Marshal.Release(contexto); Marshal.Release(device);
    return d;
  }

  public static int Gravar(string saida) {
    try {
      SetProcessDPIAware();
      var fabrica = (IItemInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(GraphicsCaptureItem));
      var iidItem = new Guid("79C3F95B-31F7-4EC2-A464-632EF5D30760"); IntPtr ptr;
      Ok(fabrica.CreateForMonitor(MonitorFromPoint(0, 1), ref iidItem, out ptr));
      var item = (GraphicsCaptureItem)Marshal.GetObjectForIUnknown(ptr);
      Marshal.Release(ptr);

      var device = CriarDevice();
      var pool = Direct3D11CaptureFramePool.CreateFreeThreaded(device, DirectXPixelFormat.B8G8R8A8UIntNormalized, 4, item.Size);
      var sessao = pool.CreateCaptureSession(item);
      try { sessao.GetType().GetProperty("IsBorderRequired").SetValue(sessao, false, null); } catch { }

      var relogio = Stopwatch.StartNew();
      var trava = new object();
      var chegou = new AutoResetEvent(false);
      Direct3D11CaptureFrame pendente = null;
      long ultimo = -1000000;
      pool.FrameArrived += (p, _) => {
        var q = p.TryGetNextFrame();
        if (q == null) return;
        lock (trava) {
          long agora = relogio.Elapsed.Ticks;
          if (agora - ultimo < 320000) { q.Dispose(); return; } // no máximo ~30 quadros por segundo
          ultimo = agora;
          if (pendente != null) pendente.Dispose();
          pendente = q;
        }
        chegou.Set();
      };

      // 720p, mantendo o formato da tela: leve para o PC e para o disco
      uint altura = 720, largura = (uint)(Math.Round(720.0 * item.Size.Width / item.Size.Height / 2) * 2);
      var video = new VideoStreamDescriptor(VideoEncodingProperties.CreateUncompressed(MediaEncodingSubtypes.Bgra8, (uint)item.Size.Width, (uint)item.Size.Height));
      var audio = new AudioStreamDescriptor(AudioEncodingProperties.CreatePcm(Taxa, 2, 16));
      var fonte = new MediaStreamSource(video, audio);
      fonte.BufferTime = TimeSpan.Zero;

      long amostras = 0;
      fonte.Starting += (s, e) => e.Request.SetActualStartPosition(TimeSpan.Zero);
      fonte.SampleRequested += (s, e) => {
        var pedido = e.Request;
        var espera = pedido.GetDeferral();
        ThreadPool.QueueUserWorkItem(_ => {
          try {
            if (pedido.StreamDescriptor is VideoStreamDescriptor) {
              Direct3D11CaptureFrame q = null;
              while (q == null && !parando) {
                chegou.WaitOne(100);
                lock (trava) { q = pendente; pendente = null; }
              }
              if (q == null) return; // sem amostra = fim do vídeo
              var a = MediaStreamSample.CreateFromDirect3D11Surface(q.Surface, relogio.Elapsed);
              a.Processed += (x, y) => q.Dispose();
              pedido.Sample = a;
            } else {
              if (parando) return;
              var inicio = TimeSpan.FromTicks(amostras * TimeSpan.TicksPerSecond / Taxa);
              var fim = TimeSpan.FromTicks((amostras + Pedaco) * TimeSpan.TicksPerSecond / Taxa);
              while (relogio.Elapsed < fim + TimeSpan.FromMilliseconds(60) && !parando) Thread.Sleep(5);
              var bytes = new byte[Pedaco * Bloco];
              lock (som) for (int i = 0; i < bytes.Length && som.Count > 0; i++) bytes[i] = som.Dequeue(); // o que faltar é silêncio
              var a = MediaStreamSample.CreateFromBuffer(CryptographicBuffer.CreateFromByteArray(bytes), inicio);
              a.Duration = fim - inicio;
              amostras += Pedaco;
              pedido.Sample = a;
            }
          } catch { parando = true; }
          finally { espera.Complete(); }
        });
      };

      var perfil = MediaEncodingProfile.CreateMp4(VideoEncodingQuality.HD720p);
      perfil.Video.Width = largura; perfil.Video.Height = altura;
      perfil.Video.Bitrate = 5000000;
      perfil.Video.FrameRate.Numerator = 30; perfil.Video.FrameRate.Denominator = 1;

      var arquivo = NovoArquivo(saida);
      var fluxo = Resultado(arquivo.OpenAsync(FileAccessMode.ReadWrite));
      var parar = new Thread(() => {
        var entrada = Console.OpenStandardInput();
        while (entrada.ReadByte() >= 0) { }
        parando = true;
      });
      parar.IsBackground = true; parar.Start();
      var audioThread = new Thread(CapturarSom); audioThread.IsBackground = true; audioThread.Start();
      sessao.StartCapture();

      var transcoder = new MediaTranscoder { HardwareAccelerationEnabled = true };
      var preparo = Resultado(transcoder.PrepareMediaStreamSourceTranscodeAsync(fonte, fluxo, perfil));
      if (!preparo.CanTranscode) { Console.Error.WriteLine(preparo.FailureReason); return 3; }
      var op = preparo.TranscodeAsync();
      while (op.Status == AsyncStatus.Started) Thread.Sleep(100);
      parando = true;
      sessao.Dispose(); pool.Dispose(); fluxo.Dispose();
      if (op.Status != AsyncStatus.Completed) throw op.ErrorCode ?? new Exception("a gravação parou");
      return 0;
    } catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
  }

  public static int Cortar(string entrada, string saida, string de, string ate) {
    try {
      var clipe = Resultado(MediaClip.CreateFromFileAsync(Resultado(StorageFile.GetFileFromPathAsync(Path.GetFullPath(entrada)))));
      var total = clipe.OriginalDuration;
      var inicio = TimeSpan.FromSeconds(Math.Max(0, double.Parse(de, CultureInfo.InvariantCulture)));
      var fim = TimeSpan.FromSeconds(double.Parse(ate, CultureInfo.InvariantCulture));
      if (fim > total) fim = total;
      if (fim <= inicio) return 2;
      clipe.TrimTimeFromStart = inicio;
      clipe.TrimTimeFromEnd = total - fim;
      var montagem = new MediaComposition();
      montagem.Clips.Add(clipe);
      var op = montagem.RenderToFileAsync(NovoArquivo(saida), MediaTrimmingPreference.Fast);
      while (op.Status == AsyncStatus.Started) Thread.Sleep(50);
      return op.Status == AsyncStatus.Completed && op.GetResults() == TranscodeFailureReason.None ? 0 : 1;
    } catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
  }
}
