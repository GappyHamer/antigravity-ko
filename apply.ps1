<#
.SYNOPSIS
  Antigravity 2.0 / IDE 한국어 UI 패치(antigravity-ko) 로컬 적용 스크립트
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\apply.ps1
  powershell -ExecutionPolicy Bypass -File .\apply.ps1 -SyncAiLang
#>
param(
  [switch]$SyncAiLang,
  [switch]$NoAutostart,
  [switch]$NoRelaunch
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Cli = Join-Path $Root 'cli.mjs'

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Error 'Node.js(>= 22.13)가 PATH에 없습니다. Node.js를 설치하거나 install.ps1을 사용해 주세요.'
  exit 1
}

$ver = (& $nodeCmd.Source -v).Trim()
if ($ver -match '^v?(\d+)\.(\d+)') {
  $maj = [int]$Matches[1]
  $min = [int]$Matches[2]
  if ($maj -lt 22 -or ($maj -eq 22 -and $min -lt 13)) {
    Write-Error "Node.js 22.13 이상이 필요합니다. 현재 버전: $ver"
    exit 1
  }
}

$cliArgs = @('--disable-warning=ExperimentalWarning', $Cli, 'install', '--lang', 'ko')
if ($SyncAiLang) { $cliArgs += '--sync-ai-lang' }
if ($NoAutostart) { $cliArgs += '--no-autostart' }
if ($NoRelaunch) { $cliArgs += '--no-relaunch' }

Write-Host "[antigravity-ko] 한국어 UI 데몬 설치 및 적용을 시작합니다... (Node $ver)" -ForegroundColor Cyan
& $nodeCmd.Source @cliArgs
if ($LASTEXITCODE -ne 0) {
  Write-Error "[antigravity-ko] 설치 중 오류가 발생했습니다 (exit $LASTEXITCODE)."
  exit $LASTEXITCODE
}

Write-Host ''
Write-Host '[antigravity-ko] 설치가 완료되었습니다.' -ForegroundColor Green
Write-Host '  - 현재 열려 있는 Antigravity 창이 --remote-debugging-port 없이 실행된 상태라면,'
Write-Host '    Antigravity를 완전히 종료했다가 다시 실행하면 한국어 UI가 즉시 적용됩니다.'
Write-Host '  - 설정(Settings -> Appearance)에서 한국어 / English(원본)를 실시간 전환할 수 있습니다.'
Write-Host "  - 제거 및 원본 복원: powershell -ExecutionPolicy Bypass -File `"$Root\uninstall.ps1`""
