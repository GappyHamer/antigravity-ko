/**
 * src/relaunch.mjs — Windows shortcut CDP flag helper & safe cold-start/post-update relaunch monitor
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const GUARD_PATH = path.join(os.tmpdir(), 'antigravity-ko-relaunch-guard.json');

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function sleepBlocking(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(1, ms));
}

function readGuardState() {
  try {
    if (!fs.existsSync(GUARD_PATH)) return {};
    return JSON.parse(fs.readFileSync(GUARD_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function writeGuardState(state) {
  try {
    fs.writeFileSync(GUARD_PATH, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  } catch {}
}

function hasRecentConversationWrite(conversationsDir, windowMs = 15000) {
  if (!conversationsDir || !fs.existsSync(conversationsDir)) return false;
  const now = Date.now();
  try {
    for (const name of fs.readdirSync(conversationsDir)) {
      if (!name.endsWith('.db-wal')) continue;
      const st = fs.statSync(path.join(conversationsDir, name), { throwIfNoEntry: false });
      if (st && st.size > 4096 && now - st.mtimeMs < windowMs) return true;
    }
  } catch {}
  return false;
}

export function splitCommandArgs(tailRaw) {
  const s = String(tailRaw || '').trim();
  if (!s) return [];
  const tokens = [];
  let cur = '';
  let quote = '';
  let inToken = false;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < s.length && (s[i + 1] === '"' || s[i + 1] === '\\')) {
        cur += s[i + 1];
        i++;
      } else if (ch === quote) {
        quote = '';
      } else {
        cur += ch;
      }
      inToken = true;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      inToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(cur);
        cur = '';
        inToken = false;
      }
      continue;
    }
    cur += ch;
    inToken = true;
  }
  if (inToken) tokens.push(cur);

  const cleaned = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok || tok === '--updated' || /^--remote-debugging-port(?:=|$)/i.test(tok)) {
      continue;
    }
    if (tok === '--open-url') {
      const next1 = tokens[i + 1] || '';
      const next2 = tokens[i + 2] || '';
      if (next1 === '--' && /^(?:antigravity(?:-insiders|-ide)?|vscode):\/\/\/\?windowId=_blank$/i.test(next2)) {
        i += 2;
        continue;
      }
      if (/^(?:antigravity(?:-insiders|-ide)?|vscode):\/\/\/\?windowId=_blank$/i.test(next1)) {
        i += 1;
        continue;
      }
    }
    cleaned.push(tok);
  }
  return cleaned;
}

export function extractWinCommandTail(fullCmd, exePath = '') {
  const raw = String(fullCmd || '').trim();
  if (!raw) return [];
  let rest = '';
  if (raw.startsWith('"')) {
    const endQuote = raw.indexOf('"', 1);
    if (endQuote !== -1) rest = raw.slice(endQuote + 1);
  } else if (exePath && raw.toLowerCase().startsWith(String(exePath).toLowerCase())) {
    rest = raw.slice(String(exePath).length);
  } else {
    const firstSpace = raw.search(/\s/);
    if (firstSpace !== -1) rest = raw.slice(firstSpace + 1);
  }
  return splitCommandArgs(rest);
}

export function ensureWindowsShortcutsFlag(targetExePaths = []) {
  if (process.platform !== 'win32') return 0;
  const validExes = targetExePaths.filter(Boolean);
  const escapedList = validExes.map((e) => `'${String(e).replace(/'/g, "''")}'`).join(', ');
  const psScript = [
    `$ErrorActionPreference = 'SilentlyContinue'`,
    `$targets = @(${escapedList})`,
    `$agLeaves = @('Antigravity.exe', 'Antigravity - Insiders.exe', 'Antigravity IDE.exe')`,
    `$updated = 0`,
    `$sh = New-Object -ComObject WScript.Shell`,
    `$dirs = @(`,
    `  [Environment]::GetFolderPath('Desktop'),`,
    `  [Environment]::GetFolderPath('CommonDesktopDirectory'),`,
    `  (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs'),`,
    `  [Environment]::GetFolderPath('CommonPrograms'),`,
    `  (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')`,
    `) | Select-Object -Unique`,
    `foreach ($d in $dirs) {`,
    `  if ($d -and (Test-Path -LiteralPath $d)) {`,
    `    Get-ChildItem -LiteralPath $d -Recurse -File -Filter '*.lnk' | ForEach-Object {`,
    `      $s = $sh.CreateShortcut($_.FullName)`,
    `      $tp = [string]$s.TargetPath`,
    `      if (-not $tp) { return }`,
    `      $leaf = [System.IO.Path]::GetFileName($tp)`,
    `      $matched = $false`,
    `      foreach ($al in $agLeaves) { if ($leaf -ieq $al) { $matched = $true; break } }`,
    `      if (-not $matched) {`,
    `        foreach ($exe in $targets) { if ($tp -ieq $exe) { $matched = $true; break } }`,
    `      }`,
    `      if ($matched -and ($s.Arguments -notmatch '--remote-debugging-port')) {`,
    `        $s.Arguments = ('--remote-debugging-port=0 ' + [string]$s.Arguments).Trim()`,
    `        $s.Save()`,
    `        $updated++`,
    `      }`,
    `    }`,
    `  }`,
    `}`,
    `Write-Output $updated`
  ].join('\n');

  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 6000
  });
  return Number.parseInt(String(res.stdout || '0').trim(), 10) || 0;
}

export function removeWindowsShortcutsFlag(targetExePaths = []) {
  if (process.platform !== 'win32') return 0;
  const validExes = targetExePaths.filter(Boolean);
  const escapedList = validExes.map((e) => `'${String(e).replace(/'/g, "''")}'`).join(', ');
  const psScript = [
    `$ErrorActionPreference = 'SilentlyContinue'`,
    `$targets = @(${escapedList})`,
    `$agLeaves = @('Antigravity.exe', 'Antigravity - Insiders.exe', 'Antigravity IDE.exe')`,
    `$restored = 0`,
    `$sh = New-Object -ComObject WScript.Shell`,
    `$dirs = @(`,
    `  [Environment]::GetFolderPath('Desktop'),`,
    `  [Environment]::GetFolderPath('CommonDesktopDirectory'),`,
    `  (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs'),`,
    `  [Environment]::GetFolderPath('CommonPrograms'),`,
    `  (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')`,
    `) | Select-Object -Unique`,
    `foreach ($d in $dirs) {`,
    `  if ($d -and (Test-Path -LiteralPath $d)) {`,
    `    Get-ChildItem -LiteralPath $d -Recurse -File -Filter '*.lnk' | ForEach-Object {`,
    `      $s = $sh.CreateShortcut($_.FullName)`,
    `      $tp = [string]$s.TargetPath`,
    `      if (-not $tp) { return }`,
    `      $leaf = [System.IO.Path]::GetFileName($tp)`,
    `      $matched = $false`,
    `      foreach ($al in $agLeaves) { if ($leaf -ieq $al) { $matched = $true; break } }`,
    `      if (-not $matched) {`,
    `        foreach ($exe in $targets) { if ($tp -ieq $exe) { $matched = $true; break } }`,
    `      }`,
    `      if ($matched -and ($s.Arguments -match '(?:^|\\s)--remote-debugging-port=0(?:\\s|$)')) {`,
    `        $s.Arguments = (([string]$s.Arguments -replace '(?:^|\\s+)--remote-debugging-port=0(?=\\s|$)', ' ') -replace '\\s+', ' ').Trim()`,
    `        $s.Save()`,
    `        $restored++`,
    `      }`,
    `    }`,
    `  }`,
    `}`,
    `Write-Output $restored`
  ].join('\n');

  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 6000
  });
  return Number.parseInt(String(res.stdout || '0').trim(), 10) || 0;
}

export function createRelaunchMonitor() {
  const exemptedPids = new Set();
  const nonHostPidCache = new Set();
  let busy = false;

  function pruneDeadPids() {
    for (const pid of Array.from(exemptedPids)) {
      if (!isProcessAlive(pid)) exemptedPids.delete(pid);
    }
    for (const pid of Array.from(nonHostPidCache)) {
      if (!isProcessAlive(pid)) nonHostPidCache.delete(pid);
    }
  }

  function listUnflaggedHostProcesses(unconnectedChannels) {
    if (process.platform !== 'win32' || unconnectedChannels.length === 0) return [];
    const pendingImages = [];
    for (const chInfo of unconnectedChannels) {
      if (!chInfo.installed) continue;
      pendingImages.push({
        channel: chInfo.channel,
        imageName:
          chInfo.channel === 'vscode'
            ? 'Code.exe'
            : chInfo.channel === 'ide'
              ? 'Antigravity IDE.exe'
              : chInfo.channel === 'insiders'
                ? 'Antigravity - Insiders.exe'
                : 'Antigravity.exe'
      });
    }
    if (pendingImages.length === 0) return [];

    let anyCandidateAlive = false;
    for (const item of pendingImages) {
      const tl = spawnSync('tasklist.exe', ['/FI', `IMAGENAME eq ${item.imageName}`, '/FO', 'CSV', '/NH'], {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 2500
      });
      if (tl.status === 0 && tl.stdout) {
        for (const line of String(tl.stdout).split(/\r?\n/)) {
          const m = line.trim().match(/^"([^"]+)","(\d+)"/);
          if (m && m[1].toLowerCase() === item.imageName.toLowerCase()) {
            const pid = Number.parseInt(m[2], 10);
            if (pid > 0 && !nonHostPidCache.has(pid) && !exemptedPids.has(pid)) anyCandidateAlive = true;
          }
        }
      }
    }
    if (!anyCandidateAlive) return [];

    const wmiNameFilter = Array.from(new Set(pendingImages.map((i) => i.imageName)))
      .map((n) => `Name='${n}'`)
      .join(' OR ');
    const psProbe = [
      `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`,
      `$ErrorActionPreference = 'SilentlyContinue'`,
      `$now = [DateTime]::UtcNow`,
      `$list = Get-CimInstance Win32_Process -Filter "${wmiNameFilter}"`,
      `$hosts = @(); $workers = @()`,
      `foreach ($p in $list) {`,
      `  $id = [int]$p.ProcessId`,
      `  $cmd = [string]$p.CommandLine`,
      `  if ($cmd -match '--type=|--crashpad|--utility-sub-type=|--import=|sidecar_sdk|--ms-enable-electron-run-as-node|\\.(?:mjs|cjs|js)(?:\\s|"|''|$)') { $workers += $id; continue }`,
      `  $age = if ($p.CreationDate) { [Math]::Max(0, [int][Math]::Round(($now - ([DateTime]$p.CreationDate).ToUniversalTime()).TotalSeconds)) } else { 99999 }`,
      `  $hosts += @{ pid = $id; name = [string]$p.Name; exe = [string]$p.ExecutablePath; cmd = $cmd; ageSec = $age }`,
      `}`,
      `@{ hosts = $hosts; workers = $workers } | ConvertTo-Json -Compress -Depth 4`
    ].join('\n');

    const cim = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psProbe], {
      windowsHide: true,
      encoding: 'utf8',
      timeout: 5000
    });
    if (cim.status !== 0 || !cim.stdout?.trim()) return [];

    try {
      const parsed = JSON.parse(cim.stdout.trim());
      const workers = Array.isArray(parsed.workers) ? parsed.workers : parsed.workers ? [parsed.workers] : [];
      for (const w of workers) {
        if (Number(w) > 0) nonHostPidCache.add(Number(w));
      }
      const hosts = Array.isArray(parsed.hosts) ? parsed.hosts : parsed.hosts ? [parsed.hosts] : [];
      return hosts.map((h) => {
        const targetName = `${h.name || ''} ${h.exe || ''}`;
        const ch = /\bcode\.exe\b/i.test(targetName)
          ? 'vscode'
          : /antigravity\s+ide/i.test(targetName)
            ? 'ide'
            : /insiders/i.test(targetName)
              ? 'insiders'
              : 'stable';
        const cmd = String(h.cmd || '');
        const exeStr = String(h.exe || '');
        const hasFlag = /--remote-debugging-port(?:=|\s|$)/i.test(cmd);
        if (hasFlag && Number(h.pid) > 0) nonHostPidCache.add(Number(h.pid));
        return {
          pid: Number(h.pid) || 0,
          channel: ch,
          exePath: exeStr,
          ageSec: Number(h.ageSec) || 99999,
          hasCdpFlag: hasFlag,
          hasUpdatedFlag: /--updated(?:\s|$)/i.test(cmd),
          extraArgs: extractWinCommandTail(cmd, exeStr)
        };
      });
    } catch {
      return [];
    }
  }

  function checkAndRelaunchIfNeeded(unconnectedChannels) {
    if (busy || unconnectedChannels.length === 0) return false;
    pruneDeadPids();

    const procs = listUnflaggedHostProcesses(unconnectedChannels);
    if (procs.length === 0) return false;

    const guard = readGuardState();
    const now = Date.now();

    for (const proc of procs) {
      if (!proc.pid || proc.hasCdpFlag || exemptedPids.has(proc.pid)) continue;
      const chInfo = unconnectedChannels.find((c) => c.channel === proc.channel);
      if (!chInfo) continue;

      const maxAgeSec = proc.hasUpdatedFlag ? 25 : 15;
      if (proc.ageSec > maxAgeSec || hasRecentConversationWrite(chInfo.conversationsDir, 15000)) {
        exemptedPids.add(proc.pid);
        continue;
      }

      const recentPids = Array.isArray(guard.handledPids) ? guard.handledPids : [];
      if (recentPids.includes(proc.pid) || now - (Number(guard.lastAtMs) || 0) < 60000) {
        exemptedPids.add(proc.pid);
        continue;
      }

      busy = true;
      try {
        const relaunchArgs = ['--remote-debugging-port=0', ...(Array.isArray(proc.extraArgs) ? proc.extraArgs : [])];
        writeGuardState({
          lastAtMs: now,
          channel: proc.channel,
          handledPids: [...recentPids.slice(-10), proc.pid]
        });

        const stopCmd = `$gp = Get-Process -Id ${proc.pid} -ErrorAction SilentlyContinue; if ($gp) { [void]$gp.CloseMainWindow(); [void]$gp.WaitForExit(2200) }`;
        spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', stopCmd], {
          windowsHide: true,
          stdio: 'ignore',
          timeout: 4000
        });
        ensureWindowsShortcutsFlag([proc.exePath || chInfo.exePath]);

        for (let i = 0; i < 30 && isProcessAlive(proc.pid); i++) {
          sleepBlocking(80);
        }
        if (isProcessAlive(proc.pid)) {
          exemptedPids.add(proc.pid);
          return false;
        }
        sleepBlocking(150);

        const targetExe = proc.exePath || chInfo.exePath;
        if (targetExe) {
          const child = spawn(targetExe, relaunchArgs, {
            detached: true,
            stdio: 'ignore',
            windowsHide: false
          });
          child.unref();
        }
        return true;
      } finally {
        busy = false;
      }
    }
    return false;
  }

  return { checkAndRelaunchIfNeeded };
}
