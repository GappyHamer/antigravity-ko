<#
.SYNOPSIS
  Google Antigravity 2.0 / IDE 한국어 UI 패치(antigravity-ko) 원클릭 설치 및 관리 스크립트
.EXAMPLE
  # 원라인 설치 (PowerShell)
  irm https://raw.githubusercontent.com/GappyHamer/antigravity-ko/main/install.ps1 | iex

  # AI 사고/답변 한국어 규칙까지 함께 설치
  $env:AGY_SYNC_AI_LANG = '1'; irm https://raw.githubusercontent.com/GappyHamer/antigravity-ko/main/install.ps1 | iex

  # 설치 후 관리 및 제거
  & "$HOME\.antigravity-ko\install.ps1" -Status
  & "$HOME\.antigravity-ko\install.ps1" -Stop
  & "$HOME\.antigravity-ko\install.ps1" -Start
  & "$HOME\.antigravity-ko\install.ps1" -Uninstall -Purge
#>
$ErrorActionPreference = 'Stop'

$RepoUrl = 'https://github.com/GappyHamer/antigravity-ko.git'
$ZipUrl = 'https://codeload.github.com/GappyHamer/antigravity-ko/zip/refs/heads/main'
$InstallDir = if ($env:AGY_KO_HOME) { $env:AGY_KO_HOME } else { Join-Path $HOME '.antigravity-ko' }
$NodeVersion = 'v22.14.0'

function Test-NodeVersionOk([string]$NodeExe) {
  if (-not $NodeExe) { return $false }
  if (-not (Test-Path -LiteralPath $NodeExe -PathType Leaf)) { return $false }
  $prevEap = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $global:LASTEXITCODE = 0
    $verOut = & $NodeExe -v 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $verOut) { return $false }
    $verStr = ([string]($verOut | Out-String)).Trim()
    if ($verStr -match '^v?(\d+)\.(\d+)') {
      $maj = [int]$Matches[1]
      $min = [int]$Matches[2]
      return ($maj -gt 22 -or ($maj -eq 22 -and $min -ge 13))
    }
    return $false
  } catch {
    return $false
  } finally {
    $ErrorActionPreference = $prevEap
  }
}

function Resolve-ExistingLocalRepo {
  if ($env:AGY_KO_HOME) {
    if ((Test-Path -LiteralPath (Join-Path $InstallDir 'cli.mjs')) -and (Test-Path -LiteralPath (Join-Path $InstallDir 'dict'))) {
      return $InstallDir
    }
    return $null
  }
  if ($PSScriptRoot -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'cli.mjs')) -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'dict'))) {
    return $PSScriptRoot
  }
  $cwd = (Get-Location).Path
  if ((Test-Path -LiteralPath (Join-Path $cwd 'cli.mjs')) -and (Test-Path -LiteralPath (Join-Path $cwd 'dict'))) {
    return $cwd
  }
  if ((Test-Path -LiteralPath (Join-Path $InstallDir 'cli.mjs')) -and (Test-Path -LiteralPath (Join-Path $InstallDir 'dict'))) {
    return $InstallDir
  }
  return $null
}

function Resolve-TargetRepo([string]$ActionMode = 'install') {
  if ($ActionMode -ne 'install') {
    $existing = Resolve-ExistingLocalRepo
    if ($existing) { return $existing }
    if ($ActionMode -eq 'stop' -or $ActionMode -eq 'uninstall') {
      Write-Host "[antigravity-ko] 설치 경로($InstallDir)를 찾을 수 없습니다. 이미 제거되었거나 중지된 상태입니다."
      return $null
    }
  }

  if ($PSScriptRoot -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'cli.mjs')) -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'dict'))) {
    return $PSScriptRoot
  }
  $cwd = (Get-Location).Path
  if ((Test-Path -LiteralPath (Join-Path $cwd 'cli.mjs')) -and (Test-Path -LiteralPath (Join-Path $cwd 'dict'))) {
    return $cwd
  }

  Write-Host "[antigravity-ko] 설치 파일을 준비하는 중입니다: $InstallDir" -ForegroundColor Cyan
  if (Test-Path -LiteralPath (Join-Path $InstallDir '.git')) {
    $prevEap = $ErrorActionPreference
    try {
      $ErrorActionPreference = 'Continue'
      & git -C $InstallDir pull --ff-only *>$null
    } catch {} finally {
      $ErrorActionPreference = $prevEap
    }
    return $InstallDir
  }

  if (Get-Command git -ErrorAction SilentlyContinue) {
    if (Test-Path -LiteralPath $InstallDir) { Remove-Item -LiteralPath $InstallDir -Recurse -Force }
    & git clone --depth 1 $RepoUrl $InstallDir
    if ($LASTEXITCODE -ne 0) { throw "git clone 실패 (exit $LASTEXITCODE)" }
    return $InstallDir
  }

  if (Test-Path -LiteralPath $InstallDir) { Remove-Item -LiteralPath $InstallDir -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  $tmpZip = Join-Path ([System.IO.Path]::GetTempPath()) ("agy-ko-" + [Guid]::NewGuid().ToString('N') + ".zip")
  $tmpExtract = Join-Path ([System.IO.Path]::GetTempPath()) ("agy-ko-ext-" + [Guid]::NewGuid().ToString('N'))
  $prevProg = $ProgressPreference
  try {
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -Uri $ZipUrl -OutFile $tmpZip -UseBasicParsing
    Expand-Archive -LiteralPath $tmpZip -DestinationPath $tmpExtract -Force
    $inner = Get-ChildItem -LiteralPath $tmpExtract -Directory | Select-Object -First 1
    Copy-Item -Path (Join-Path $inner.FullName '*') -Destination $InstallDir -Recurse -Force
  } finally {
    $ProgressPreference = $prevProg
    Remove-Item -LiteralPath $tmpZip -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $tmpExtract -Recurse -Force -ErrorAction SilentlyContinue
  }
  return $InstallDir
}

function Resolve-NodeBinary([string]$RepoDir) {
  $candidates = @()
  $sysNode = Get-Command node -ErrorAction SilentlyContinue
  if ($sysNode -and $sysNode.Source) { $candidates += $sysNode.Source }
  if ($env:ProgramFiles) { $candidates += (Join-Path $env:ProgramFiles 'nodejs\node.exe') }
  if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe') }
  $candidates += (Join-Path $RepoDir '.runtime\node\node.exe')

  foreach ($cand in ($candidates | Select-Object -Unique)) {
    if (Test-NodeVersionOk $cand) {
      return $cand
    }
  }

  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  $zipName = "node-$NodeVersion-win-$arch.zip"
  $baseUrl = "https://nodejs.org/dist/$NodeVersion"
  $rtDir = Join-Path $RepoDir '.runtime'
  New-Item -ItemType Directory -Force -Path $rtDir | Out-Null
  $zipFile = Join-Path $rtDir $zipName
  $sumsFile = Join-Path $rtDir 'SHASUMS256.txt'
  $extTmp = Join-Path $rtDir 'extract_tmp'

  Remove-Item -LiteralPath $zipFile, $sumsFile -Force -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $extTmp) { Remove-Item -LiteralPath $extTmp -Recurse -Force -ErrorAction SilentlyContinue }

  $prevProg = $ProgressPreference
  try {
    $ProgressPreference = 'SilentlyContinue'
    Write-Host "[antigravity-ko] Node.js >= 22.13이 없어 공식 포터블 런타임($zipName)을 내려받습니다 (SHA-256 검증)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri "$baseUrl/SHASUMS256.txt" -OutFile $sumsFile -UseBasicParsing
    Invoke-WebRequest -Uri "$baseUrl/$zipName" -OutFile $zipFile -UseBasicParsing

    $expected = $null
    foreach ($line in (Get-Content -LiteralPath $sumsFile)) {
      if ($line -match "^([0-9a-fA-F]{64})\s+\*?$([Regex]::Escape($zipName))$") {
        $expected = $Matches[1].ToLowerInvariant()
        break
      }
    }
    if (-not $expected) {
      throw "공식 SHASUMS256.txt에서 $zipName 해시를 찾을 수 없습니다."
    }

    $actual = (Get-FileHash -LiteralPath $zipFile -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $expected) {
      throw "$zipName SHA-256 해시 불일치 (기대값 $expected, 실제값 $actual)"
    }

    $nodeDir = Join-Path $rtDir 'node'
    if (Test-Path -LiteralPath $nodeDir) { Remove-Item -LiteralPath $nodeDir -Recurse -Force }
    Expand-Archive -LiteralPath $zipFile -DestinationPath $extTmp -Force
    $innerNode = Get-ChildItem -LiteralPath $extTmp -Directory | Select-Object -First 1
    Move-Item -LiteralPath $innerNode.FullName -Destination $nodeDir
    return (Join-Path $nodeDir 'node.exe')
  } finally {
    $ProgressPreference = $prevProg
    Remove-Item -LiteralPath $zipFile, $sumsFile -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $extTmp) { Remove-Item -LiteralPath $extTmp -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

$action = if ($env:AGY_ACTION) { $env:AGY_ACTION.ToLowerInvariant() } else { 'install' }
$purgeDir = $false
$forwardArgs = @()

if ($env:AGY_SYNC_AI_LANG -eq '1' -or $env:AGY_SYNC_AI_LANG -eq 'true') {
  $forwardArgs += '--sync-ai-lang'
}
if ($env:AGY_NO_AUTOSTART -eq '1' -or $env:AGY_NO_AUTOSTART -eq 'true') {
  $forwardArgs += '--no-autostart'
}
if ($env:AGY_NO_RELAUNCH -eq '1' -or $env:AGY_NO_RELAUNCH -eq 'true') {
  $forwardArgs += '--no-relaunch'
}

foreach ($a in $args) {
  $low = ([string]$a).ToLowerInvariant()
  switch ($low) {
    { $_ -in @('-stop', '--stop', 'stop') } { $action = 'stop'; continue }
    { $_ -in @('-start', '--start', 'start', '-restart', '--restart', 'restart') } { $action = 'start'; continue }
    { $_ -in @('-uninstall', '--uninstall', 'uninstall') } { $action = 'uninstall'; continue }
    { $_ -in @('-status', '--status', 'status') } { $action = 'status'; continue }
    { $_ -in @('-syncailang', '--sync-ai-lang') } { $forwardArgs += '--sync-ai-lang'; continue }
    { $_ -in @('-noautostart', '--no-autostart') } { $forwardArgs += '--no-autostart'; continue }
    { $_ -in @('-norelaunch', '--no-relaunch') } { $forwardArgs += '--no-relaunch'; continue }
    { $_ -in @('-purge', '--purge') } { $purgeDir = $true; continue }
    default { $forwardArgs += $a }
  }
}

$targetRepo = Resolve-TargetRepo $action
if (-not $targetRepo) { exit 0 }
$nodeBin = Resolve-NodeBinary $targetRepo
$cliScript = Join-Path $targetRepo 'cli.mjs'

switch ($action) {
  'stop' {
    & $nodeBin --disable-warning=ExperimentalWarning $cliScript stop
    exit $LASTEXITCODE
  }
  'start' {
    & $nodeBin --disable-warning=ExperimentalWarning $cliScript start
    exit $LASTEXITCODE
  }
  'status' {
    & $nodeBin --disable-warning=ExperimentalWarning $cliScript status
    exit $LASTEXITCODE
  }
  'uninstall' {
    & $nodeBin --disable-warning=ExperimentalWarning $cliScript uninstall
    $exitCode = $LASTEXITCODE
    if ($purgeDir -and ($targetRepo -ieq $InstallDir) -and (Test-Path -LiteralPath $InstallDir)) {
      Set-Location $HOME
      Remove-Item -LiteralPath $InstallDir -Recurse -Force -ErrorAction SilentlyContinue
      Write-Host "[antigravity-ko] 설치 폴더를 삭제했습니다: $InstallDir" -ForegroundColor Yellow
    }
    exit $exitCode
  }
  default {
    $cliArgs = @('--disable-warning=ExperimentalWarning', $cliScript, 'install', '--lang', 'ko')
    if ($forwardArgs.Count -gt 0) {
      $cliArgs += ($forwardArgs | Select-Object -Unique)
    }
    & $nodeBin @cliArgs
    if ($LASTEXITCODE -ne 0) {
      exit $LASTEXITCODE
    }
    Write-Host ''
    Write-Host '[antigravity-ko] 한국어 UI 패치 설치가 완료되었습니다!' -ForegroundColor Green
    Write-Host '  - Antigravity가 이미 실행 중이었다면 한 번 완전히 종료한 뒤 다시 실행해 주세요.'
    Write-Host '  - Settings -> Appearance 메뉴에서 한국어 / English(원본)를 즉시 전환할 수 있습니다.'
    Write-Host "  - 완전 제거: & `"$targetRepo\install.ps1`" -Uninstall -Purge"
  }
}
