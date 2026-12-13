param([switch]$ConfiguredVoice)
$ErrorActionPreference = 'Stop'
$buddyRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $buddyRoot
$buddyNode = Join-Path $env:TEMP 'buddy-v1-runtime'
$buddyNode = @('C:\Temp\buddy-v1-runtime', $buddyNode) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
$buddyRuntime = if ($buddyNode) { Get-ChildItem -LiteralPath $buddyNode -Directory -Filter 'node-v22*-win-x64' | Sort-Object Name -Descending | Select-Object -First 1 }
if (-not $buddyRuntime) { throw 'Buddy needs its local Node 22 runtime. See docs/buddy-v1/PLAYTEST.md setup.' }
$env:PATH = $buddyRuntime.FullName + ';' + $env:PATH
$env:SEI_DEV_USERDATA = 'Buddy V1'
$env:SEI_BUDDY_V1 = '1'
# Local-only speech by default, including when CUDA or the model is unavailable.
$env:SEI_BUDDY_QWEN = if ($ConfiguredVoice) { '0' } else { '1' }
$env:SEI_BACKSEAT_ACT = '0'
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$buddyElectron = Join-Path $buddyRoot 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path -LiteralPath $buddyElectron)) { throw 'Electron runtime missing. See docs/buddy-v1/PLAYTEST.md setup.' }
if (-not (Test-Path -LiteralPath (Join-Path $buddyRoot 'dist\main\index.js'))) { throw 'Build missing: run npm run build using the local Node 22 runtime.' }
Write-Host 'Launching Buddy V1. Isolated data: %APPDATA%\Buddy V1. Close this app to roll back.'
$buddyProcess = Start-Process -FilePath $buddyElectron -ArgumentList @('.') -WorkingDirectory $buddyRoot -WindowStyle Normal -PassThru
$buddyProcess.WaitForExit()
exit $buddyProcess.ExitCode
