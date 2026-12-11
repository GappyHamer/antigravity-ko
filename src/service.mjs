/**
 * src/service.mjs — Windows headless daemon lifecycle, Startup shortcut, IDE Korean pack & AI rule sync
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { PROJECT_ROOT, resolveChannelInfo } from './paths.mjs';
import { normalizeLocaleCode } from './locale-ko.mjs';

export const KO_VSCODE_LANGPACK = Object.freeze({
  extId: 'MS-CEINTL.vscode-language-pack-ko',
  vscodeLocale: 'ko'
});

export const PID_LOCK_FILE = path.join(os.tmpdir(), 'antigravity-ko-daemon.pid');
export const AI_LANG_RULE_FILENAME = '99_antigravity_ko_lang.md';
const DAEMON_ENTRY = path.join(PROJECT_ROOT, 'src', 'daemon.mjs');

const KO_AI_RULE_TEXT =
  '내부 사고 과정(Thinking), 작업 계획, 도구 단계 요약(`toolSummary`) 및 사용자 응답은 모두 자연스러운 한국어로 작성하세요. 코드 식별자, API 이름, CLI 인자, 파일 경로 및 원본 오류 메시지는 영어 원문을 유지하세요.';

export function patchVscodeArgvJsonc(rawText, vscodeLocale = 'ko') {
  const safeLoc = String(vscodeLocale || 'en').trim() || 'en';
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) {
    return `{\n\t"locale": "${safeLoc}"\n}\n`;
  }
  const reExisting = /^(\s*"locale"\s*:\s*)"[^"]*"(.*)$/m;
  if (reExisting.test(rawText)) {
    return rawText.replace(reExisting, `$1"${safeLoc}"$2`);
  }
  const lastBrace = rawText.lastIndexOf('}');
  if (lastBrace === -1) {
    return `{\n\t"locale": "${safeLoc}"\n}\n`;
  }
  const before = rawText.slice(0, lastBrace);
  const after = rawText.slice(lastBrace);
  const lines = before.split(/\r?\n/);
  let lastCodeIdx = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    const clean = lines[i].replace(/\/\/.*$/, '').trim();
    if (clean) {
      lastCodeIdx = i;
      break;
    }
  }
  if (lastCodeIdx >= 0) {
    const codeLine = lines[lastCodeIdx].replace(/\/\/.*$/, '').trimEnd();
    if (!codeLine.endsWith('{') && !codeLine.endsWith(',')) {
      const commentMatch = lines[lastCodeIdx].match(/^(\s*.*?[^\s,])(\s*(?:\/\/.*)?)$/);
      if (commentMatch) {
        lines[lastCodeIdx] = `${commentMatch[1]},${commentMatch[2]}`;
      } else {
        lines[lastCodeIdx] = `${lines[lastCodeIdx]},`;
      }
    }
  }
  return `${lines.join('\n')}\n\t"locale": "${safeLoc}"\n${after}`;
}

export function findInstalledExtensionDir(extensionsDir, extId) {
  if (!extensionsDir || !extId || !fs.existsSync(extensionsDir)) return '';
  const prefix = `${String(extId).toLowerCase()}-`;
  try {
    const matches = fs
      .readdirSync(extensionsDir)
      .filter((entry) => entry.toLowerCase().startsWith(prefix))
      .sort();
    if (matches.length > 0) {
      return path.join(extensionsDir, matches[matches.length - 1]);
    }
  } catch {}
  return '';
}

export function isVscodeExtensionInstalled(extensionsDir, extId) {
  return Boolean(findInstalledExtensionDir(extensionsDir, extId));
}

export function ensureIdeLanguagePacksRegistry(userDataDir, extensionsDir, extId) {
  const extDir = findInstalledExtensionDir(extensionsDir, extId);
  if (!userDataDir || !extDir) return false;
  const pkgPath = path.join(extDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return false;

  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const localizations = pkg?.contributes?.localizations;
    if (!Array.isArray(localizations) || localizations.length === 0) return false;

    const lpPath = path.join(userDataDir, 'languagepacks.json');
    let registry = {};
    if (fs.existsSync(lpPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(lpPath, 'utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) registry = parsed;
      } catch {}
    }

    const fullId = `${String(pkg.publisher || '').toLowerCase()}.${String(pkg.name || '').toLowerCase()}`;
    const version = String(pkg.version || '1.0.0');
    const hash = crypto.createHash('md5').update(`${fullId}@${version}`).digest('hex');
    let changed = false;

    for (const loc of localizations) {
      const langId = String(loc?.languageId || '').toLowerCase();
      if (!langId || !Array.isArray(loc.translations)) continue;
      const translations = {};
      for (const item of loc.translations) {
        if (!item?.id || !item?.path) continue;
        translations[item.id] = path.resolve(extDir, item.path);
      }
      if (!translations.vscode || !fs.existsSync(translations.vscode)) continue;

      const existing = registry[langId];
      if (!existing || existing.hash !== hash || existing.translations?.vscode !== translations.vscode) {
        registry[langId] = {
          hash,
          extensions: [{ extensionIdentifier: { id: fullId }, version }],
          translations,
          label: loc.localizedLanguageName || loc.languageName || langId
        };
        changed = true;
      }
    }

    if (changed) {
      fs.mkdirSync(userDataDir, { recursive: true });
      fs.writeFileSync(lpPath, JSON.stringify(registry, null, '\t'), 'utf8');
    }
    return true;
  } catch {
    return false;
  }
}

export function syncIdeDisplayLanguage(
  localeCode = 'ko',
  { customHome = '', skipExtensionInstall = false, background = false } = {}
) {
  const ideInfo = resolveChannelInfo('ide', { customHome });
  if (!ideInfo.installed || !ideInfo.argvPath) {
    return { installed: false, synced: false };
  }
  const norm = normalizeLocaleCode(localeCode);
  const spec = norm === 'ko' ? KO_VSCODE_LANGPACK : null;
  const targetVscodeLocale = spec ? spec.vscodeLocale : 'en';

  let argvUpdated = false;
  try {
    fs.mkdirSync(path.dirname(ideInfo.argvPath), { recursive: true });
    const prev = fs.existsSync(ideInfo.argvPath) ? fs.readFileSync(ideInfo.argvPath, 'utf8') : '';
    const next = patchVscodeArgvJsonc(prev, targetVscodeLocale);
    if (next !== prev) {
      fs.writeFileSync(ideInfo.argvPath, next, 'utf8');
      argvUpdated = true;
    }
  } catch {}

  let extensionInstalled = spec ? isVscodeExtensionInstalled(ideInfo.extensionsDir, spec.extId) : true;
  if (spec && !extensionInstalled && !skipExtensionInstall && ideInfo.cliPath) {
    if (background) {
      try {
        const child = spawn(
          process.env.ComSpec || 'cmd.exe',
          ['/d', '/s', '/c', `""${ideInfo.cliPath}" --install-extension ${spec.extId}"`],
          { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }
        );
        child.unref();
      } catch {}
    } else {
      try {
        const run = spawnSync(
          process.env.ComSpec || 'cmd.exe',
          ['/d', '/s', '/c', `""${ideInfo.cliPath}" --install-extension ${spec.extId}"`],
          { windowsHide: true, windowsVerbatimArguments: true, encoding: 'utf8', timeout: 60000 }
        );
        extensionInstalled = run.status === 0 || isVscodeExtensionInstalled(ideInfo.extensionsDir, spec.extId);
      } catch {}
    }
  }

  const registryReady =
    spec && extensionInstalled
      ? ensureIdeLanguagePacksRegistry(ideInfo.userDataDir, ideInfo.extensionsDir, spec.extId)
      : false;

  return {
    installed: true,
    synced: true,
    vscodeLocale: targetVscodeLocale,
    extensionId: spec ? spec.extId : '',
    extensionInstalled,
    registryReady,
    argvUpdated,
    argvPath: ideInfo.argvPath
  };
}

export function syncAgentLanguageRule(localeCode = 'ko', enabled = false, { customHome = '' } = {}) {
  const home = customHome || os.homedir();
  const rulesDir = path.join(home, '.gemini', 'config', 'rules');
  const rulePath = path.join(rulesDir, AI_LANG_RULE_FILENAME);
  const norm = normalizeLocaleCode(localeCode);

  if (!enabled || norm !== 'ko') {
    try {
      if (fs.existsSync(rulePath)) fs.unlinkSync(rulePath);
    } catch {}
    return '';
  }

  const content = [
    '---',
    'trigger: always_on',
    '---',
    '<!-- antigravity-ko:syncAiOutputLang -->',
    '# AI Thinking & Output Language (ko)',
    '',
    `- ${KO_AI_RULE_TEXT}`,
    ''
  ].join('\n');

  try {
    fs.mkdirSync(rulesDir, { recursive: true });
    fs.writeFileSync(rulePath, content, 'utf8');
    return rulePath;
  } catch {
    return '';
  }
}

export function isDaemonCommandLine(cmdLine) {
  const text = String(cmdLine || '').trim();
  if (!text) return false;
  return /\bnode(?:js)?(?:\.exe)?\b/i.test(text) && /(?:^|[\\/"'\s])src[\\/]daemon\.mjs(?=$|["'\s])/i.test(text);
}

export function parseWinTasklistImageName(csvOutput, expectedPid) {
  const text = String(csvOutput || '');
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*"([^"]+)"\s*,\s*"(\d+)"/);
    if (m && Number.parseInt(m[2], 10) === expectedPid) {
      return m[1];
    }
  }
  return '';
}

export function isLiveDaemonPid(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (err?.code !== 'EPERM') return false;
  }

  try {
    const tl = spawnSync('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 2500
    });
    if (tl.status === 0) {
      const imageName = parseWinTasklistImageName(tl.stdout, pid);
      if (!imageName || !/^node(?:js)?(?:\.exe)?$/i.test(imageName)) {
        return false;
      }
    }
    const cim = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `(Get-CimInstance -ClassName Win32_Process -Filter 'ProcessId = ${pid}' -ErrorAction SilentlyContinue).CommandLine`
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 4000 }
    );
    if (cim.status === 0) {
      return isDaemonCommandLine(cim.stdout);
    }
    return false;
  } catch {
    return false;
  }
}

export function readDaemonPid({ lockFile = PID_LOCK_FILE, cleanupStale = true, probeFn = isLiveDaemonPid } = {}) {
  try {
    if (!fs.existsSync(lockFile)) return 0;
    const firstLine = fs.readFileSync(lockFile, 'utf8').split(/\r?\n/)[0]?.trim() || '';
    const pid = Number.parseInt(firstLine, 10);
    if (!Number.isInteger(pid) || pid <= 0) {
      if (cleanupStale) {
        try {
          fs.unlinkSync(lockFile);
        } catch {}
      }
      return 0;
    }
    if (probeFn(pid)) return pid;
    if (cleanupStale) {
      try {
        const currentFirst = fs.existsSync(lockFile)
          ? fs.readFileSync(lockFile, 'utf8').split(/\r?\n/)[0]?.trim() || ''
          : '';
        if (Number.parseInt(currentFirst, 10) === pid) fs.unlinkSync(lockFile);
      } catch {}
    }
    return 0;
  } catch {
    return 0;
  }
}

export function stopBackgroundDaemon({ lockFile = PID_LOCK_FILE, probeFn = isLiveDaemonPid } = {}) {
  const pid = readDaemonPid({ lockFile, cleanupStale: true, probeFn });
  if (pid > 0) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {}
  }
  try {
    if (fs.existsSync(lockFile)) fs.unlinkSync(lockFile);
  } catch {}
  return pid;
}

export function startBackgroundDaemon() {
  stopBackgroundDaemon();
  if (process.platform === 'win32') {
    const sysRoot = process.env.SystemRoot || 'C:\\Windows';
    const conhost = path.join(sysRoot, 'System32', 'conhost.exe');
    const cmdLine = `"${conhost}" --headless "${process.execPath}" --disable-warning=ExperimentalWarning "${DAEMON_ENTRY}"`;
    const psDetach = [
      '$ErrorActionPreference = "Stop"',
      `$res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '${cmdLine.replace(/'/g, "''")}' }`,
      'if ($res.ReturnValue -eq 0) { Write-Output $res.ProcessId } else { exit 1 }'
    ].join('; ');
    const wmiRun = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psDetach],
      { encoding: 'utf8', windowsHide: true, timeout: 8000 }
    );
    if (wmiRun.status === 0) {
      for (let i = 0; i < 15; i++) {
        const lockPid = readDaemonPid();
        if (lockPid > 0) return lockPid;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
      }
      const parsed = Number.parseInt(String(wmiRun.stdout || '').trim(), 10);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', DAEMON_ENTRY], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true
  });
  child.unref();
  return child.pid || 0;
}

export function configureAutostart(enable = true, { skipSystemCommands = false, customHome = '' } = {}) {
  const home = customHome || os.homedir();
  const startupDir = path.join(
    customHome ? path.join(home, 'AppData', 'Roaming') : process.env.APPDATA || path.join(home, 'AppData', 'Roaming'),
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    'Startup'
  );
  const lnkPath = path.join(startupDir, 'Antigravity-ko.lnk');
  if (!enable) {
    try {
      if (fs.existsSync(lnkPath)) fs.unlinkSync(lnkPath);
    } catch {}
    return lnkPath;
  }
  if (!skipSystemCommands) {
    try {
      fs.mkdirSync(startupDir, { recursive: true });
      const sysRoot = process.env.SystemRoot || 'C:\\Windows';
      const conhost = path.join(sysRoot, 'System32', 'conhost.exe');
      const args = `--headless "${process.execPath}" --disable-warning=ExperimentalWarning "${DAEMON_ENTRY}"`;
      const psLnk = [
        '$ws = New-Object -ComObject WScript.Shell',
        `$sc = $ws.CreateShortcut('${lnkPath.replace(/'/g, "''")}')`,
        `$sc.TargetPath = '${conhost.replace(/'/g, "''")}'`,
        `$sc.Arguments = '${args.replace(/'/g, "''")}'`,
        `$sc.WorkingDirectory = '${PROJECT_ROOT.replace(/'/g, "''")}'`,
        '$sc.WindowStyle = 7',
        '$sc.Save()'
      ].join('; ');
      const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psLnk], {
        stdio: 'ignore',
        windowsHide: true,
        timeout: 8000
      });
      if (r.status !== 0) return '';
    } catch {
      return '';
    }
  }
  return lnkPath;
}
