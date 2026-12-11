#!/usr/bin/env node
/**
 * cli.mjs — Korean UI localization CLI for Google Antigravity 2.0 & Antigravity IDE (Windows)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { RE_KOREAN_SCRIPT, SUPPORTED_LOCALES, normalizeLocaleCode } from './src/locale-ko.mjs';
import {
  DICT_DIR,
  FILES,
  PROJECT_ROOT,
  createPayloadBuilder,
  loadMergedDictionary,
  readDevToolsPort,
  readJsonFile,
  resolveActiveChannels,
  resolveLocaleFiles,
  sanitizeFlatDictionary,
  writeConfigFile
} from './src/paths.mjs';
import { ensureWindowsShortcutsFlag, removeWindowsShortcutsFlag } from './src/relaunch.mjs';
import {
  configureAutostart,
  readDaemonPid,
  startBackgroundDaemon,
  stopBackgroundDaemon,
  syncAgentLanguageRule,
  syncIdeDisplayLanguage
} from './src/service.mjs';
import { evaluateOnTarget, fetchDevToolsPages } from './src/daemon.mjs';

const PROTECTED_TERMS = new Set([
  'Minimal', 'Low', 'Medium', 'High', 'Extra', 'Extra High', 'XHigh', 'Max',
  'Orchestrator', 'Orchestrator (Carbon)', 'Orchestrator (Argon)', 'Orchestrator (Neon)',
  'Antigravity', 'Antigravity IDE', 'Antigravity Insiders', 'Google Antigravity',
  'Google', 'Google Data Cloud', 'Worktree',
  'Ctrl', 'Alt', 'Shift', 'Cmd', 'Enter', 'Ctrl+Enter', 'Cmd+Enter', 'Shift+Enter',
  'Tari', 'Nord', 'Google Sans', 'Google AI Ultra', 'Google AI Pro'
]);

const RE_ALPHA = /[A-Za-z]/;
const RE_UNSAFE_VALUE = /[<>\x00-\x08\x0b\x0c\x0e-\x1f\u200b-\u200f\ufeff]/;
const RE_NON_UI_KEY =
  /^(?:https?:\/\/|file:\/\/|vscode-file:\/\/|sidecar:\/\/|[A-Za-z]:\\|\/[\w.-]+\/|[@#][\w.-]+|\S+@\S+\.\S+|\d+(?:\.\d+)*%?$|\d+[smhdw](?:\s+\d+[smhdw])*$|[0-9a-f]{8}-[0-9a-f-]{27}|v?\d+\.\d+\.\d+|[\w.-]+\.(?:md|json|mjs|js|cjs|ts|tsx|jsx|py|sh|cmd|bat|ps1|png|jpg|jpeg|gif|webp|svg|mp4|m4a|mp3|wav|txt|yml|yaml|toml|lock|css|html|pdf|zip)$)/i;

function getArgOption(args, flag, fallback = '') {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && i + 1 < args.length) return args[i + 1];
    if (args[i].startsWith(`${flag}=`)) return args[i].slice(flag.length + 1);
  }
  return fallback;
}

export function validateAndFilterTranslations(rawPayload) {
  const result = { accepted: {}, rejected: [] };
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return result;
  }
  const sourceMap =
    rawPayload.translations && typeof rawPayload.translations === 'object' && !Array.isArray(rawPayload.translations)
      ? rawPayload.translations
      : rawPayload;

  for (const [rawKey, rawVal] of Object.entries(sourceMap)) {
    if (typeof rawKey !== 'string' || typeof rawVal !== 'string') {
      result.rejected.push({ key: String(rawKey), reason: 'non_string' });
      continue;
    }
    const key = rawKey.trim();
    const val = rawVal.trim();
    if (!val) continue;
    if (key.length < 2 || key.length > 520 || val.length > 680) {
      result.rejected.push({ key, reason: 'length_out_of_bounds' });
      continue;
    }
    if (PROTECTED_TERMS.has(key) || !RE_ALPHA.test(key) || RE_NON_UI_KEY.test(key)) {
      result.rejected.push({ key, reason: 'protected_or_non_ui_key' });
      continue;
    }
    if (RE_UNSAFE_VALUE.test(val)) {
      result.rejected.push({ key, reason: 'unsafe_characters' });
      continue;
    }
    if (!RE_KOREAN_SCRIPT.test(val)) {
      result.rejected.push({ key, reason: 'missing_korean_script' });
      continue;
    }
    result.accepted[key] = val;
  }
  return result;
}

export function saveLearnedTranslations(newEntries) {
  fs.mkdirSync(DICT_DIR, { recursive: true });
  const { localeFiles, merged } = loadMergedDictionary('ko');
  const currentLearned = sanitizeFlatDictionary(readJsonFile(localeFiles.learnedDict, {}));

  let addedCount = 0;
  let updatedCount = 0;
  for (const [k, v] of Object.entries(newEntries)) {
    if (merged[k] === v) continue;
    if (Object.prototype.hasOwnProperty.call(currentLearned, k)) updatedCount += 1;
    else addedCount += 1;
    currentLearned[k] = v;
  }

  fs.writeFileSync(localeFiles.learnedDict, `${JSON.stringify(currentLearned, null, 2)}\n`, 'utf8');
  return {
    locale: 'ko',
    learnedFile: path.relative(PROJECT_ROOT, localeFiles.learnedDict),
    addedCount,
    updatedCount,
    totalLearned: Object.keys(currentLearned).length
  };
}

const LIVE_DOM_SCAN_EXPR = `(() => {
  const out = new Set();
  const rt = window.__AGI18N_RUNTIME__;
  if (rt && typeof rt.collectUntranslated === 'function') {
    for (const item of rt.collectUntranslated()) out.add(item);
  }
  const origMap = rt && rt.textOrigMap instanceof WeakMap ? rt.textOrigMap : null;
  const docTitlePrefix = String(document.title || '').split(' - ')[0].trim();
  const skipSel = 'code, pre, kbd, samp, script, style, noscript, textarea, input, [contenteditable="true"], .monaco-editor, .monaco-diff-editor, .explorer-folders-view, .tabs-and-actions-container .tab-label, .breadcrumbs-below-tabs, #status\\\\.scm, .xterm, [class*="xterm"], .prose, .markdown, [data-markdown-root], [data-testid*="message"], [data-testid*="turn"], [data-testid*="terminal"], [data-testid*="history"], [data-testid="tab-file-tree-sidebar"], [aria-label="File path breadcrumbs"], [data-testid="conversation-row-sidebar"] a[href^="/c/"], [data-testid="conversation-row-sidebar"] span.truncate, [data-testid="conversation-row-history"] a[href^="/c/"], [data-testid="conversation-row-history"] span.truncate, [data-testid="breadcrumb-segment"], [data-agi18n-ignore="true"]';
  if (document.body) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode() && out.size < 400) {
      const node = walker.currentNode;
      if (origMap && origMap.has(node)) continue;
      const p = node.parentElement;
      if (!p || p.closest(skipSel)) continue;
      const t = String(node.nodeValue || '').trim();
      if (docTitlePrefix && t === docTitlePrefix) continue;
      if (t.length >= 2 && t.length <= 160 && /[A-Za-z]/.test(t) && !/[\\uac00-\\ud7af\\u3131-\\u318e]/.test(t)) {
        out.add(t);
      }
    }
  }
  return Array.from(out);
})()`;

export async function collectLiveUntranslated() {
  const { merged } = loadMergedDictionary('ko');
  const channels = resolveActiveChannels('auto');
  const rawFound = new Set();
  const scannedWindows = [];

  for (const ch of channels) {
    const port = readDevToolsPort(ch.portFile);
    if (!port) continue;
    const pages = await fetchDevToolsPages(port);
    for (const page of pages) {
      const isScannableIframe =
        page.type === 'iframe' && /^https?:\/\/(?:127\.0\.0\.1|localhost):\d+\//i.test(String(page.url || ''));
      if (page.type !== 'page' && !isScannableIframe) continue;
      const res = await evaluateOnTarget(page.webSocketDebuggerUrl, LIVE_DOM_SCAN_EXPR, 3000);
      if (res.ok && Array.isArray(res.value)) {
        scannedWindows.push({ channel: ch.channel, title: page.title || 'Workbench' });
        for (const phrase of res.value) rawFound.add(String(phrase).trim());
      }
    }
  }

  const candidates = [];
  for (const item of rawFound) {
    if (!item || item.length < 2 || item.length > 160) continue;
    if (merged[item]) continue;
    if (item.endsWith('.') && merged[item.slice(0, -1)]) continue;
    if (PROTECTED_TERMS.has(item) || RE_NON_UI_KEY.test(item)) continue;
    if (/[{}[\];<>`$\\]/.test(item) || /^[\W\d_]+$/.test(item)) continue;
    candidates.push(item);
  }

  return { locale: 'ko', scannedWindows, candidates: candidates.sort() };
}

function extractJsonObjectFromText(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {}
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch {}
  }
  return null;
}

export function runRepoSelfCheck() {
  const binaryExts = new Set(['.exe', '.dll', '.so', '.dylib', '.node', '.bin', '.asar']);
  const jsFiles = [];
  const jsonFiles = [];
  const binaries = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (binaryExts.has(ext)) binaries.push(path.relative(PROJECT_ROOT, full));
        if (ext === '.mjs' || ext === '.js') jsFiles.push(full);
        if (ext === '.json') jsonFiles.push(full);
      }
    }
  }

  walk(PROJECT_ROOT);
  if (binaries.length > 0) {
    throw new Error(`Binary files are forbidden: ${binaries.join(', ')}`);
  }
  for (const file of jsFiles) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }
  for (const jf of jsonFiles) {
    JSON.parse(fs.readFileSync(jf, 'utf8'));
  }
  return { checkedScripts: jsFiles.length, checkedJson: jsonFiles.length, binariesFound: 0 };
}

async function main() {
  const [cmd = 'status', ...args] = process.argv.slice(2);
  const asJson = args.includes('--json');
  const langOpt = getArgOption(args, '--lang', '');

  if (cmd === 'check') {
    const res = runRepoSelfCheck();
    console.log(JSON.stringify({ ok: true, ...res }, null, 2));
    return;
  }

  if (cmd === 'lang') {
    const targetArg = args.find((a) => !a.startsWith('--'));
    if (targetArg) {
      const updated = writeConfigFile({ locale: targetArg });
      syncAgentLanguageRule(updated.locale, updated.syncAiOutputLang === true);
      const ideLang = syncIdeDisplayLanguage(updated.locale);
      const { dictCount } = createPayloadBuilder().refreshIfNeeded();
      console.log(
        JSON.stringify(
          {
            ok: true,
            activeLocale: updated.locale,
            languageName: updated.locale === 'en' ? 'English (원본)' : SUPPORTED_LOCALES.ko.name,
            dictCount,
            ...(ideLang.installed ? { ideLang } : {})
          },
          null,
          2
        )
      );
      return;
    }
    const cfg = readJsonFile(FILES.config, {});
    const active = normalizeLocaleCode(cfg.locale || 'ko');
    console.log(
      JSON.stringify(
        {
          activeLocale: active,
          supportedLocales: [
            { code: 'ko', name: '한국어', active: active === 'ko', entries: Object.keys(loadMergedDictionary('ko').merged).length },
            { code: 'en', name: 'English (원본)', active: active === 'en', entries: 0 }
          ]
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'status') {
    const builder = createPayloadBuilder();
    const { buildId, config, dictCount } = builder.refreshIfNeeded();
    const channels = resolveActiveChannels(config.channel).map((c) => ({
      channel: c.channel,
      installed: c.installed,
      port: readDevToolsPort(c.portFile),
      exePath: c.exePath
    }));
    console.log(
      JSON.stringify(
        {
          platform: process.platform,
          daemonPid: readDaemonPid(),
          locale: config.locale,
          languageName: config.locale === 'en' ? 'English (원본)' : '한국어',
          buildId,
          dictCount,
          config,
          channels
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'install') {
    const installPatch = { locale: langOpt || 'ko' };
    if (args.includes('--sync-ai-lang')) installPatch.syncAiOutputLang = true;
    if (args.includes('--no-relaunch')) installPatch.autoRelaunchCdp = false;
    const currentCfg = writeConfigFile(installPatch);

    syncAgentLanguageRule(currentCfg.locale, currentCfg.syncAiOutputLang === true);
    const ideLang = syncIdeDisplayLanguage(currentCfg.locale);
    const channels = resolveActiveChannels('auto');
    let updatedShortcuts = 0;
    let autostart = '';
    try {
      updatedShortcuts = ensureWindowsShortcutsFlag(channels.filter((c) => c.installed).map((c) => c.exePath));
    } catch {}
    try {
      if (!args.includes('--no-autostart')) autostart = configureAutostart(true);
    } catch {}
    const pid = startBackgroundDaemon();
    const { dictCount } = createPayloadBuilder().refreshIfNeeded();

    console.log(
      JSON.stringify(
        {
          ok: Boolean(pid > 0),
          platform: process.platform,
          locale: currentCfg.locale,
          dictCount,
          daemonPid: pid,
          autostart,
          updatedShortcuts,
          ...(ideLang.installed ? { ideLang } : {})
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'stop') {
    const previousPid = stopBackgroundDaemon();
    try {
      configureAutostart(false);
    } catch {}
    for (const ch of resolveActiveChannels('auto')) {
      const port = readDevToolsPort(ch.portFile);
      if (!port) continue;
      const pages = await fetchDevToolsPages(port);
      for (const p of pages) {
        await evaluateOnTarget(p.webSocketDebuggerUrl, 'window.__AGI18N_RUNTIME__ && window.__AGI18N_RUNTIME__.teardown(true)');
      }
    }
    console.log(
      JSON.stringify(
        {
          ok: true,
          stopped: true,
          previousPid,
          autostartRemoved: true
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'start' || cmd === 'restart') {
    let autostart = '';
    if (!args.includes('--no-autostart')) {
      try {
        autostart = configureAutostart(true);
      } catch {}
    }
    const pid = startBackgroundDaemon();
    const cfg = readJsonFile(FILES.config, {});
    console.log(
      JSON.stringify(
        {
          ok: Boolean(pid > 0),
          platform: process.platform,
          locale: normalizeLocaleCode(cfg.locale || 'ko'),
          daemonPid: pid,
          autostart
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'relaunch') {
    const mode = (args.find((a) => !a.startsWith('--')) || '').toLowerCase();
    if (mode === 'on' || mode === 'enable' || mode === 'true') {
      const updated = writeConfigFile({ autoRelaunchCdp: true });
      console.log(JSON.stringify({ ok: true, autoRelaunchCdp: updated.autoRelaunchCdp !== false }, null, 2));
      return;
    }
    if (mode === 'off' || mode === 'disable' || mode === 'false') {
      const updated = writeConfigFile({ autoRelaunchCdp: false });
      console.log(JSON.stringify({ ok: true, autoRelaunchCdp: updated.autoRelaunchCdp !== false }, null, 2));
      return;
    }
    const cur = readJsonFile(FILES.config, {});
    console.log(JSON.stringify({ autoRelaunchCdp: cur.autoRelaunchCdp !== false, usage: 'node cli.mjs relaunch <on|off>' }, null, 2));
    return;
  }

  if (cmd === 'uninstall') {
    stopBackgroundDaemon();
    configureAutostart(false);
    syncAgentLanguageRule('en', false);
    syncIdeDisplayLanguage('en', { skipExtensionInstall: true });
    let restoredShortcuts = 0;
    try {
      restoredShortcuts = removeWindowsShortcutsFlag(
        resolveActiveChannels('auto')
          .filter((c) => c.installed)
          .map((c) => c.exePath)
      );
    } catch {}
    for (const ch of resolveActiveChannels('auto')) {
      const port = readDevToolsPort(ch.portFile);
      if (!port) continue;
      const pages = await fetchDevToolsPages(port);
      for (const p of pages) {
        await evaluateOnTarget(p.webSocketDebuggerUrl, 'window.__AGI18N_RUNTIME__ && window.__AGI18N_RUNTIME__.teardown(true)');
      }
    }
    console.log(JSON.stringify({ ok: true, uninstalled: true, restoredShortcuts }, null, 2));
    return;
  }

  if (cmd === 'ai-lang') {
    const mode = (args.find((a) => !a.startsWith('--')) || '').toLowerCase();
    if (mode === 'on' || mode === 'enable' || mode === 'true') {
      const updated = writeConfigFile({ syncAiOutputLang: true });
      const ruleFile = syncAgentLanguageRule(updated.locale, true);
      console.log(JSON.stringify({ ok: true, syncAiOutputLang: true, locale: updated.locale, ruleFile }, null, 2));
      return;
    }
    if (mode === 'off' || mode === 'disable' || mode === 'false') {
      const updated = writeConfigFile({ syncAiOutputLang: false });
      syncAgentLanguageRule(updated.locale, false);
      console.log(JSON.stringify({ ok: true, syncAiOutputLang: false, locale: updated.locale, ruleFile: '' }, null, 2));
      return;
    }
    const cur = readJsonFile(FILES.config, {});
    console.log(JSON.stringify({ syncAiOutputLang: cur.syncAiOutputLang === true, usage: 'node cli.mjs ai-lang <on|off>' }, null, 2));
    return;
  }

  if (cmd === 'collect') {
    const report = await collectLiveUntranslated();
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`[ko] 검사한 창: ${report.scannedWindows.length}`);
      console.log(`미번역 UI 후보 (${report.candidates.length}):`);
      for (const item of report.candidates) console.log(`  - ${item}`);
    }
    return;
  }

  if (cmd === 'apply-dict') {
    let rawInput = '';
    if (args.includes('--stdin')) {
      rawInput = fs.readFileSync(0, 'utf8');
    } else {
      const fileArg = args.find((a) => !a.startsWith('--'));
      if (!fileArg || !fs.existsSync(fileArg)) {
        throw new Error('Usage: node cli.mjs apply-dict <json-file> | --stdin');
      }
      rawInput = fs.readFileSync(fileArg, 'utf8');
    }
    const parsed = extractJsonObjectFromText(rawInput);
    if (!parsed) throw new Error('Input is not valid JSON.');
    const { accepted, rejected } = validateAndFilterTranslations(parsed);
    const saved = saveLearnedTranslations(accepted);
    console.log(JSON.stringify({ ok: true, acceptedCount: Object.keys(accepted).length, rejectedCount: rejected.length, ...saved }, null, 2));
    return;
  }

  console.error('알 수 없는 명령입니다. 사용 가능: install | uninstall | start | stop | status | lang | ai-lang | relaunch | collect | apply-dict | check');
  process.exitCode = 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  await main();
}
