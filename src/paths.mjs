/**
 * src/paths.mjs — Windows Antigravity channel discovery, Korean dictionary loader & cached payload builder
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { LOCALE_MENU_OPTIONS, getLocaleSpec, normalizeLocaleCode } from './locale-ko.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const SRC_DIR = __dirname;
export const DICT_DIR = path.join(PROJECT_ROOT, 'dict');
export const PROMPTS_DIR = path.join(PROJECT_ROOT, 'prompts');

export const FILES = Object.freeze({
  config: path.join(DICT_DIR, 'config.json'),
  customCss: path.join(DICT_DIR, 'custom.css'),
  customDict: path.join(DICT_DIR, 'custom.json'),
  injector: path.join(SRC_DIR, 'injector.js')
});

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  locale: 'ko',
  channel: 'auto',
  autoRelaunchCdp: true,
  enableCustomCss: true,
  collectUntranslated: false,
  syncAiOutputLang: false
});

export function resolveLocaleFiles(localeCode = 'ko') {
  const norm = normalizeLocaleCode(localeCode);
  const spec = getLocaleSpec(norm);
  return {
    locale: norm,
    spec,
    baseDict: path.join(DICT_DIR, 'base.ko.json'),
    learnedDict: path.join(DICT_DIR, 'learned.ko.json'),
    customLocaleDict: path.join(DICT_DIR, 'custom.ko.json'),
    promptSpec: path.join(PROMPTS_DIR, spec.promptFile)
  };
}

export function stripBom(text) {
  const s = String(text ?? '');
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

export function readJsonFile(filePath, fallback = {}) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = stripBom(fs.readFileSync(filePath, 'utf8')).trim();
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function writeConfigFile(patch = {}, configPath = FILES.config) {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  const current = readJsonFile(configPath, DEFAULT_CONFIG);
  const merged = {
    ...DEFAULT_CONFIG,
    ...current,
    ...patch
  };
  merged.locale = normalizeLocaleCode(merged.locale);
  if (patch.locale !== undefined && patch.enabled === undefined) {
    merged.enabled = merged.locale !== 'en';
  }
  fs.writeFileSync(configPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  return merged;
}

export function readTextFile(filePath, fallback = '') {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return stripBom(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

export function statSignature(filePath) {
  try {
    if (!filePath) return '0:0';
    const st = fs.statSync(filePath, { throwIfNoEntry: false });
    return st ? `${st.mtimeMs}:${st.size}` : '0:0';
  } catch {
    return '0:0';
  }
}

export function hasAntigravityVscodeExtension(extensionsDir) {
  if (!extensionsDir || !fs.existsSync(extensionsDir)) return false;
  try {
    const entries = fs.readdirSync(extensionsDir);
    if (entries.some((name) => /^google\.google-?antigravity(?:-[0-9]|\b)/i.test(name))) {
      return true;
    }
    const manifestPath = path.join(extensionsDir, 'extensions.json');
    if (fs.existsSync(manifestPath)) {
      const raw = fs.readFileSync(manifestPath, 'utf8');
      return /"google\.google-?antigravity"/i.test(raw);
    }
  } catch {}
  return false;
}

export function resolveChannelInfo(channelId, { customHome = '' } = {}) {
  const home = customHome || os.homedir();
  const isInsiders = channelId === 'insiders';
  const isIde = channelId === 'ide';
  const isVscode = channelId === 'vscode';
  const appDataName = isVscode
    ? 'Code'
    : isIde
      ? 'Antigravity IDE'
      : isInsiders
        ? 'Antigravity - Insiders'
        : 'Antigravity';
  const geminiStateName = isInsiders ? 'antigravity-insiders' : 'antigravity';

  const appData = customHome ? path.join(home, 'AppData', 'Roaming') : process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = customHome ? path.join(home, 'AppData', 'Local') : process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const userDataDir = path.join(appData, appDataName);

  let exeCandidates = [];
  let cliCandidates = [];

  if (isVscode) {
    exeCandidates = [
      path.join(localAppData, 'Programs', 'Microsoft VS Code', 'Code.exe'),
      path.join(progFiles, 'Microsoft VS Code', 'Code.exe')
    ];
    cliCandidates = [
      path.join(localAppData, 'Programs', 'Microsoft VS Code', 'bin', 'code.cmd'),
      path.join(progFiles, 'Microsoft VS Code', 'bin', 'code.cmd')
    ];
  } else {
    const winInstallFolder = isIde ? 'Antigravity IDE' : isInsiders ? 'antigravity-insiders' : 'antigravity';
    const winExeName = isIde ? 'Antigravity IDE.exe' : isInsiders ? 'Antigravity - Insiders.exe' : 'Antigravity.exe';
    exeCandidates = [
      path.join(localAppData, 'Programs', winInstallFolder, winExeName),
      path.join(localAppData, 'Programs', appDataName, winExeName),
      path.join(progFiles, winInstallFolder, winExeName),
      path.join(progFiles, appDataName, winExeName)
    ];
    if (isIde) {
      cliCandidates = [
        path.join(localAppData, 'Programs', 'Antigravity IDE', 'bin', 'antigravity-ide.cmd'),
        path.join(progFiles, 'Antigravity IDE', 'bin', 'antigravity-ide.cmd')
      ];
    }
  }

  const exePath = exeCandidates.find((p) => fs.existsSync(p)) || '';
  const cliPath = cliCandidates.find((p) => fs.existsSync(p)) || '';
  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  const conversationsDir = path.join(home, '.gemini', geminiStateName, 'conversations');
  const ideDotDir = isVscode ? path.join(home, '.vscode') : isIde ? path.join(home, '.antigravity-ide') : '';
  const argvPath = ideDotDir ? path.join(ideDotDir, 'argv.json') : '';
  const extensionsDir = ideDotDir ? path.join(ideDotDir, 'extensions') : '';
  const hostPresent = Boolean(exePath || fs.existsSync(userDataDir));
  const installed = isVscode ? hostPresent && hasAntigravityVscodeExtension(extensionsDir) : hostPresent;

  return {
    channel: channelId,
    label: isVscode ? 'Visual Studio Code (Antigravity)' : appDataName,
    userDataDir,
    portFile,
    exePath,
    cliPath,
    conversationsDir,
    argvPath,
    extensionsDir,
    installed
  };
}

export function resolveActiveChannels(channelMode = 'auto') {
  if (['stable', 'insiders', 'ide', 'vscode'].includes(channelMode)) {
    return [resolveChannelInfo(channelMode)];
  }
  return [
    resolveChannelInfo('stable'),
    resolveChannelInfo('insiders'),
    resolveChannelInfo('ide'),
    resolveChannelInfo('vscode')
  ];
}

export function readDevToolsPort(portFile) {
  try {
    if (!fs.existsSync(portFile)) return 0;
    const firstLine = fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0]?.trim() || '';
    const port = Number.parseInt(firstLine, 10);
    return Number.isInteger(port) && port > 0 && port <= 65535 ? port : 0;
  } catch {
    return 0;
  }
}

export function sanitizeFlatDictionary(obj) {
  const clean = Object.create(null);
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return clean;
  for (const [k, v] of Object.entries(obj)) {
    if (!k || k.startsWith('_') || typeof v !== 'string') continue;
    if (!v.trim()) continue;
    if (/[<>]/.test(v)) continue;
    clean[k] = v;
  }
  return clean;
}

export function parseCustomDictionary(obj) {
  const overrides = Object.create(null);
  const exemptions = new Set();
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { overrides, exemptions };
  }
  for (const [k, v] of Object.entries(obj)) {
    if (!k || k.startsWith('_')) continue;
    const keyTrimmed = k.trim();
    if (!keyTrimmed) continue;
    if (v === null || v === false) {
      exemptions.add(k);
      exemptions.add(keyTrimmed);
      continue;
    }
    if (typeof v !== 'string') continue;
    const valTrimmed = v.trim();
    if (!valTrimmed || valTrimmed === k || valTrimmed === keyTrimmed) {
      exemptions.add(k);
      exemptions.add(keyTrimmed);
    } else if (!/[<>]/.test(v)) {
      overrides[k] = v;
      exemptions.delete(k);
      exemptions.delete(keyTrimmed);
    }
  }
  return { overrides, exemptions };
}

export function loadMergedDictionary(localeCode = 'ko', { customDictPath = FILES.customDict } = {}) {
  const norm = normalizeLocaleCode(localeCode);
  if (norm === 'en') {
    return { localeFiles: resolveLocaleFiles('en'), merged: Object.create(null), exemptions: [] };
  }
  const lf = resolveLocaleFiles(norm);
  const baseDict = sanitizeFlatDictionary(readJsonFile(lf.baseDict, {}));
  const learnedDict = sanitizeFlatDictionary(readJsonFile(lf.learnedDict, {}));
  const merged = Object.assign(Object.create(null), baseDict, learnedDict);

  const globalCustom = parseCustomDictionary(readJsonFile(customDictPath, {}));
  const localeCustom = parseCustomDictionary(readJsonFile(lf.customLocaleDict, {}));
  const exemptSet = new Set([...globalCustom.exemptions, ...localeCustom.exemptions]);

  for (const [k, v] of Object.entries(globalCustom.overrides)) {
    merged[k] = v;
  }
  for (const [k, v] of Object.entries(localeCustom.overrides)) {
    merged[k] = v;
    exemptSet.delete(k);
    exemptSet.delete(k.trim());
  }
  for (const ex of exemptSet) {
    delete merged[ex];
  }

  return {
    localeFiles: lf,
    merged,
    exemptions: Array.from(exemptSet)
  };
}

export function createPayloadBuilder({ configPath = FILES.config } = {}) {
  let lastSig = '';
  let cachedScript = '';
  let cachedBuildId = '';
  let cachedConfig = { ...DEFAULT_CONFIG };
  let cachedDictCount = 0;

  function refreshIfNeeded() {
    const rawCfg = readJsonFile(configPath, {});
    const locale = normalizeLocaleCode(rawCfg.locale || 'ko');
    const lf = resolveLocaleFiles(locale);

    const sig = [
      locale,
      statSignature(configPath),
      statSignature(lf.baseDict),
      statSignature(lf.learnedDict),
      statSignature(FILES.customDict),
      statSignature(lf.customLocaleDict),
      statSignature(FILES.customCss),
      statSignature(FILES.injector)
    ].join('|');

    if (sig === lastSig && cachedScript) {
      return {
        changed: false,
        buildId: cachedBuildId,
        script: cachedScript,
        config: cachedConfig,
        dictCount: cachedDictCount
      };
    }

    const enabled = locale !== 'en' && rawCfg.enabled !== false;
    const config = {
      enabled,
      locale,
      channel: ['auto', 'stable', 'insiders', 'ide', 'vscode'].includes(rawCfg.channel) ? rawCfg.channel : 'auto',
      autoRelaunchCdp: rawCfg.autoRelaunchCdp !== false,
      enableCustomCss: rawCfg.enableCustomCss !== false,
      collectUntranslated: rawCfg.collectUntranslated === true,
      syncAiOutputLang: rawCfg.syncAiOutputLang === true
    };

    const { merged, exemptions } = loadMergedDictionary(locale);
    const dictCount = Object.keys(merged).length;
    const customCss = config.enableCustomCss ? readTextFile(FILES.customCss, '') : '';
    const injectorTemplate = readTextFile(FILES.injector, '');

    const digest = crypto
      .createHash('sha256')
      .update(JSON.stringify(config))
      .update(JSON.stringify(merged))
      .update(JSON.stringify(exemptions))
      .update(customCss)
      .update(injectorTemplate)
      .digest('hex')
      .slice(0, 10);

    const buildId = `agko-${locale}-${digest}`;
    const payload = {
      buildId,
      locale: enabled ? locale : 'en',
      enabled,
      syncAiOutputLang: config.syncAiOutputLang,
      collectUntranslated: config.collectUntranslated,
      customCss,
      customExemptions: exemptions,
      localeOptions: LOCALE_MENU_OPTIONS,
      contextOverrides: lf.spec.contextOverrides,
      patterns: lf.spec.patterns,
      dict: merged
    };

    cachedScript = `${injectorTemplate}\nwindow.__AGI18N_BOOT__ && window.__AGI18N_BOOT__(${JSON.stringify(payload)});`;
    cachedBuildId = buildId;
    cachedConfig = config;
    cachedDictCount = dictCount;
    lastSig = sig;

    return { changed: true, buildId, script: cachedScript, config, dictCount };
  }

  return {
    refreshIfNeeded,
    getCurrent: () => ({
      buildId: cachedBuildId,
      script: cachedScript,
      config: cachedConfig,
      dictCount: cachedDictCount
    })
  };
}
