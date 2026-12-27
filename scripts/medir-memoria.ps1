<#
  Nexo - medir quanto o client do LoL pesa no PC.
  Uso:  powershell -ExecutionPolicy Bypass -File scripts\medir-memoria.ps1 [-Segundos 30] [-Rotulo "client padrao"]
  Mede, durante N segundos, a memoria (media e pico) e a CPU media de cada grupo de processos.
  So le informacoes dos processos; nao muda nada no PC.
#>
param(
  [int]$Segundos = 30,
  [int]$IntervaloMs = 1000,
  [string]$Rotulo = ''
)

$ErrorActionPreference = 'SilentlyContinue'
$nucleos = [Environment]::ProcessorCount

function Get-Grupo($p, $cmd) {
  switch -Regex ($p.Name) {
    '^LeagueClientUxRender$' { return 'Janela do LoL (render)' }
    '^LeagueClientUx$'       { return 'Janela do LoL (UX)' }
    '^LeagueClient$'         { return 'LoL nucleo (LeagueClient)' }
    '^League of Legends$'    { return 'Partida (jogo)' }
    '^Riot Client$'          { return 'Riot Client (janela)' }
    '^RiotClientServices$'   { return 'Riot Client (servicos)' }
    'CrashHandler'           { return 'Crash handlers' }
    '^node$'                 { if ($cmd -match 'nexo|src[\\/]index\.js') { return 'App lite (node)' } }
    '^msedge$'               { if ($cmd -match '--app=https?://127\.0\.0\.1') { return 'App lite (janela Edge)' } }
  }
  return $null
}

# Linhas de comando (para separar o Edge/node do app lite do resto do PC)
$cmds = @{}
Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='node.exe'" | ForEach-Object { $cmds[[int]$_.ProcessId] = $_.CommandLine }
# Edge filhos da janela --app herdam o grupo do pai
$appEdge = @{}
foreach ($k in $cmds.Keys) { if ($cmds[$k] -match '--app=https?://127\.0\.0\.1') { $appEdge[$k] = $true } }
if ($appEdge.Count) {
  Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | ForEach-Object {
    if ($appEdge.ContainsKey([int]$_.ParentProcessId)) { $cmds[[int]$_.ProcessId] = '--app=http://127.0.0.1 (filho)' }
  }
}

$amostras = @{}   # grupo -> lista de somas por amostra
$cpuIni = @{}     # pid -> (grupo, tempo de CPU inicial)
$inicio = Get-Date

for ($i = 0; $i -lt [math]::Max(1, [int]($Segundos * 1000 / $IntervaloMs)); $i++) {
  $soma = @{}
  foreach ($p in Get-Process) {
    $g = Get-Grupo $p $cmds[[int]$p.Id]
    if (-not $g) { continue }
    if (-not $soma.ContainsKey($g)) { $soma[$g] = @{ ws = 0.0; priv = 0.0; n = 0 } }
    $soma[$g].ws += $p.WorkingSet64; $soma[$g].priv += $p.PrivateMemorySize64; $soma[$g].n++
    if (-not $cpuIni.ContainsKey($p.Id)) { $cpuIni[$p.Id] = @{ g = $g; t = $p.TotalProcessorTime.TotalSeconds } }
  }
  foreach ($g in $soma.Keys) {
    if (-not $amostras.ContainsKey($g)) { $amostras[$g] = New-Object System.Collections.ArrayList }
    [void]$amostras[$g].Add($soma[$g])
  }
  Start-Sleep -Milliseconds $IntervaloMs
}

$decorrido = ((Get-Date) - $inicio).TotalSeconds
$cpu = @{}
foreach ($procId in $cpuIni.Keys) {
  $p = Get-Process -Id $procId
  if (-not $p) { continue }
  $g = $cpuIni[$procId].g
  $cpu[$g] = [double]$cpu[$g] + ($p.TotalProcessorTime.TotalSeconds - $cpuIni[$procId].t)
}

$linhas = foreach ($g in $amostras.Keys) {
  $a = $amostras[$g]
  [pscustomobject]@{
    Grupo          = $g
    Processos      = ($a | ForEach-Object { $_.n } | Measure-Object -Maximum).Maximum
    'RAM media MB' = [math]::Round((($a | ForEach-Object { $_.ws } | Measure-Object -Average).Average) / 1MB)
    'RAM pico MB'  = [math]::Round((($a | ForEach-Object { $_.ws } | Measure-Object -Maximum).Maximum) / 1MB)
    'Privada MB'   = [math]::Round((($a | ForEach-Object { $_.priv } | Measure-Object -Average).Average) / 1MB)
    'CPU media %'  = [math]::Round(100 * [double]$cpu[$g] / $decorrido / $nucleos, 1)
  }
}
$linhas = $linhas | Sort-Object 'RAM media MB' -Descending

$cab = "Medicao Nexo - $(Get-Date -Format 'yyyy-MM-dd HH:mm') - $([int]$decorrido)s - $nucleos nucleos"
if ($Rotulo) { $cab += " - $Rotulo" }
Write-Output $cab
$linhas | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
$tot = [pscustomobject]@{
  'TOTAL RAM media MB' = ($linhas | Measure-Object 'RAM media MB' -Sum).Sum
  'TOTAL Privada MB'   = ($linhas | Measure-Object 'Privada MB' -Sum).Sum
  'TOTAL CPU media %'  = [math]::Round(($linhas | Measure-Object 'CPU media %' -Sum).Sum, 1)
}
$tot | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
Write-Output "Obs.: 'RAM' = working set (memoria em uso agora). 'Privada' = memoria que so aquele processo reservou. CPU % = do PC inteiro."
