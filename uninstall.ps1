<#
.SYNOPSIS
  Antigravity 2.0 / IDE 한국어 UI 패치(antigravity-ko) 완전 제거 및 영어 원본 복원 스크립트
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
#>
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Cli = Join-Path $Root 'cli.mjs'

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Error 'Node.js가 PATH에 없습니다.'
  exit 1
}

Write-Host '[antigravity-ko] 데몬 중지, 시작프로그램·바로가기 플래그 복원 및 영어 UI 복원을 진행합니다...' -ForegroundColor Yellow
& $nodeCmd.Source --disable-warning=ExperimentalWarning $Cli uninstall
if ($LASTEXITCODE -ne 0) {
  Write-Error "[antigravity-ko] 제거 중 오류가 발생했습니다 (exit $LASTEXITCODE)."
  exit $LASTEXITCODE
}

Write-Host '[antigravity-ko] 제거 및 원본 복원이 완료되었습니다.' -ForegroundColor Green
