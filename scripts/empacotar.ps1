# Gera dist\Nexo.zip: pacote portátil (Node embutido), sem dados pessoais.
# Rodar: powershell -ExecutionPolicy Bypass -File scripts\empacotar.ps1
$ErrorActionPreference = 'Stop'
$raiz  = Split-Path -Parent $PSScriptRoot
$dist  = Join-Path $raiz 'dist'
$saida = Join-Path $dist 'nexo'
$app   = Join-Path $saida 'app'

if (Test-Path $saida) { Remove-Item $saida -Recurse -Force }
New-Item -ItemType Directory -Force "$app\node_modules", "$saida\runtime" | Out-Null

# Código e interface (sem testes, docs nem gravações; o mock só liga com ?mock=1)
Copy-Item "$raiz\src" "$app\src" -Recurse
Copy-Item "$raiz\ui"  "$app\ui"  -Recurse
# package.json do pacote: só o script "start" (o "dev" tem a chave fixa de teste e não vai no zip)
$pkg = Get-Content "$raiz\package.json" -Raw | ConvertFrom-Json
$pkg.scripts = [pscustomobject]@{ start = 'node src/index.js' }
[IO.File]::WriteAllText("$app\package.json", ($pkg | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding $false))
Copy-Item "$raiz\node_modules\ws" "$app\node_modules\ws" -Recurse
# Tutoriais e exemplos de skin, à vista ao lado do .exe (sem a pasta minhas-skins, que é pessoal)
Copy-Item "$raiz\docs\skins" "$saida\Skins" -Recurse
if (Test-Path "$saida\Skins\minhas-skins") { Remove-Item "$saida\Skins\minhas-skins" -Recurse -Force }

# Node embutido
$node = (Get-Command node).Source
Copy-Item $node "$saida\runtime\node.exe"
$versaoNode = & $node -v

# nexo.exe: abre o app sem janela preta, com ícone perto do relógio (fonte: scripts\lancador\Lancador.cs).
# Usa o compilador C# que já vem no Windows (.NET Framework 4); não precisa instalar nada.
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
# O leitor de texto do Windows (plaquinhas das cartas, Cartas.cs) vem destes arquivos do próprio sistema.
$gac = Join-Path $env:WINDIR 'Microsoft.NET\assembly\GAC_MSIL'
$refs = @('Foundation','Graphics','Media','Globalization','Storage','Security' | ForEach-Object { "/r:$env:WINDIR\System32\WinMetadata\Windows.$_.winmd" })
$refs += 'System.Runtime','System.Runtime.InteropServices.WindowsRuntime','System.Threading.Tasks','System.Runtime.WindowsRuntime' | ForEach-Object { "/r:" + (Get-ChildItem (Join-Path $gac $_) -Recurse -Filter "$_.dll" | Select-Object -First 1).FullName }
& $csc $refs /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$raiz\ui\icone.ico" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/out:$saida\nexo.exe" "$PSScriptRoot\lancador\Lancador.cs" "$PSScriptRoot\lancador\Cartas.cs" "$PSScriptRoot\lancador\Hud.cs" "$PSScriptRoot\lancador\Atalho.cs" "$PSScriptRoot\lancador\Gravador.cs"
if ($LASTEXITCODE -ne 0 -or -not (Test-Path "$saida\nexo.exe")) { throw 'Falhou ao compilar o nexo.exe' }
# LEIA-ME
@"
Nexo - janela leve para o League of Legends
================================================

O que e: um programa que fecha a janela pesada do LoL e deixa so o essencial
(sala, fila, aceitar partida, selecao de campeoes, voz, pos-jogo).
Economiza perto de 1 GB de memoria. Usa a "porta" local oficial do proprio LoL.

COMO USAR
1. Descompacte esta pasta inteira em qualquer lugar (ex.: Documentos).
2. De dois cliques em "nexo.exe". Abre uma janelinha do Nexo.
   Na primeira vez ele pergunta se voce quer um atalho na Area de Trabalho.
3. O Nexo abre o LoL sozinho se ele estiver fechado (da para desligar nas configuracoes).
   Se o Riot Client pedir, faca login nele; o Nexo espera.
   Dica: marque "Manter conectado" no Riot Client para nao precisar logar toda vez.
4. Na janelinha, clique em "Fechar janela do LoL" para economizar memoria.
   Precisa da loja, missoes, etc.? Clique em "Abrir janela do LoL".
IMPORTANTE
- Fechar a janelinha NAO fecha o app: ele continua perto do relogio (icone do Nexo,
  as vezes escondido na setinha ^). Clique nele para reabrir a janelinha.
  Para fechar de vez: botao direito no icone > "Sair do Nexo".
- Abriu de novo o nexo.exe com o app ja aberto? Ele so reabre a janelinha.
- O Nexo nunca pede sua senha. O login e sempre pelo Riot Client oficial.
- O placar por cima do jogo (dragao, barao, farm, itens) so aparece com o jogo em janela ou "sem bordas".
  O cadeado trava no lugar, o X fecha e Alt+Shift+N traz de volta. As opcoes ficam na Nexora.
- Na tela de carregamento, Ctrl+Z (ou Ctrl+X) abre os detalhes dos jogadores na Nexora.
- Gravar partidas (desligado por padrao): Nexora > Gravacoes. Os videos ficam em Videos\\Nexora, so neste PC.
- O Windows/antivirus pode avisar na primeira vez (programa nao assinado).
  Em "O Windows protegeu o computador", clique em "Mais informacoes" > "Executar assim mesmo".
- O botao "Sair da selecao (dodge)" da a punicao normal do jogo.
- Programa nao oficial: a Riot nao da suporte. Se uma atualizacao do LoL quebrar algo,
  use "Abrir janela do LoL" e jogue normal.

LOGS (para mandar quando algo der errado)
Na janelinha, clique na engrenagem (no alto) > "Client" > "Logs (para suporte)":
- "Salvar logs": o Nexo passa a salvar o que acontece (vale na hora). Desmarque para parar.
- "Abrir pasta dos logs": abre a pasta com os arquivos (um por dia, guardados por 7 dias).
Senhas e chaves nunca entram nos logs.

SKINS (visual do Nexo)
Na engrenagem > "Personalização do Client" > "Meus temas": salve o visual atual com um nome, exporte para mandar a amigos
ou importe uma skin (.json). Para criar a sua, veja a pasta "Skins" ao lado do nexo.exe:
TUTORIAL-SIMPLES.md (comeco rapido) e TUTORIAL-COMPLETO.md (tudo + prompts para outra IA).

ATUALIZAR
Feche o Nexo (icone perto do relogio > "Sair"), apague a pasta antiga e descompacte a nova
no mesmo lugar. Suas configuracoes ficam em %APPDATA%\Nexo e nao se perdem.

Conteudo: Node.js $versaoNode (nodejs.org), biblioteca ws (licenca MIT).
"@ | Set-Content "$saida\LEIA-ME.txt" -Encoding UTF8

# ---- Barreira anti-vazamento ----
$proibidos = 'config.json','*.bak','.env','.claude','CLAUDE.md','*.pfx','*.log','*.log.*','*.url','lockfile','*.tmp','.git','*.zip','gravacoes','tests','docs','PROJETO.md'
foreach ($p in $proibidos) {
  if (Get-ChildItem $saida -Filter $p -Recurse -Force -EA SilentlyContinue) { throw "ERRO: '$p' foi parar no pacote!" }
}
# nomes e textos seus que nunca podem ir no pacote: separe por ; na variável NEXO_PROIBIDOS
$padroes = @('C:\Users','scratch','AKIA','BEGIN PRIVATE KEY') + @($env:NEXO_PROIBIDOS -split ';' | Where-Object { $_ })
$sus = Get-ChildItem "$app\src","$app\ui","$saida\LEIA-ME.txt" -File -Recurse |
  Select-String -Pattern $padroes -SimpleMatch
if ($sus) { $sus | ForEach-Object { "$($_.Path):$($_.LineNumber): $($_.Line.Trim())" }; throw 'Texto pessoal no pacote' }
# Pasta de usuário em qualquer forma: C:\Users\, C:/Users/, c:\\users\\ (JSON) ou \\Users\\ sem a letra do disco.
$arqTexto = Get-ChildItem "$app\src","$app\ui","$app\package.json","$saida\LEIA-ME.txt" -File -Recurse
$sus = $arqTexto | Select-String -Pattern '[a-z]:(\\{1,2}|/)users(\\{1,2}|/)|\\\\users\\\\'
if ($sus) { $sus | ForEach-Object { "$($_.Path):$($_.LineNumber): $($_.Line.Trim())" }; throw 'Caminho de usuario no pacote' }
# Chave de API no formato sk-... (so com 20+ caracteres seguidos, para nao pegar "mask-image" do CSS)
$sus = $arqTexto | Select-String -Pattern '\bsk-[A-Za-z0-9_-]{20,}' -CaseSensitive
if ($sus) { $sus | ForEach-Object { "$($_.Path):$($_.LineNumber): $($_.Line.Trim())" }; throw 'Possivel chave de API no pacote' }
# Chave fixa de teste no package.json do pacote
if (Select-String -Path "$app\package.json" -Pattern 'CHAVE_PAINEL' -SimpleMatch) { throw 'package.json do pacote tem CHAVE_PAINEL' }
$bytesExe = [IO.File]::ReadAllBytes("$saida\nexo.exe")
$txtExe = [Text.Encoding]::ASCII.GetString($bytesExe) + [Text.Encoding]::Unicode.GetString($bytesExe)
foreach ($p in'\Users\','scratch') { if ($txtExe.IndexOf($p, [StringComparison]::OrdinalIgnoreCase) -ge 0) { throw "nexo.exe contem '$p'" } }
"Barreira anti-vazamento: ok"

# ---- Compactar ----
$zip = Join-Path $dist 'Nexo.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
tar.exe -a -c -f $zip -C $dist 'nexo'
Remove-Item $saida -Recurse -Force   # pasta de montagem; fica só o zip
"Zip: {0:N1} MB  ->  {1}" -f ((Get-Item $zip).Length/1MB), $zip
