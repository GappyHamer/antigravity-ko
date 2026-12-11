import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

import { LOCALE_MENU_OPTIONS, getLocaleSpec, normalizeLocaleCode } from '../src/locale-ko.mjs';
import {
  createPayloadBuilder,
  loadMergedDictionary,
  parseCustomDictionary,
  sanitizeFlatDictionary
} from '../src/paths.mjs';
import { extractWinCommandTail, splitCommandArgs } from '../src/relaunch.mjs';
import {
  isDaemonCommandLine,
  parseWinTasklistImageName,
  patchVscodeArgvJsonc,
  syncAgentLanguageRule
} from '../src/service.mjs';
import { runRepoSelfCheck, validateAndFilterTranslations } from '../cli.mjs';

test('repo self-check passes with zero binaries and valid syntax/JSON', () => {
  const res = runRepoSelfCheck();
  assert.equal(res.binariesFound, 0);
  assert.ok(res.checkedScripts >= 6);
  assert.ok(res.checkedJson >= 3);
});

test('Korean locale normalization and spec defaults', () => {
  assert.equal(normalizeLocaleCode(''), 'ko');
  assert.equal(normalizeLocaleCode('ko-KR'), 'ko');
  assert.equal(normalizeLocaleCode('kr'), 'ko');
  assert.equal(normalizeLocaleCode('en'), 'en');
  assert.equal(normalizeLocaleCode('English'), 'en');
  assert.equal(LOCALE_MENU_OPTIONS.length, 2);
  const spec = getLocaleSpec('ko');
  assert.equal(spec.code, 'ko');
  assert.equal(spec.patterns.pctLeft, '{0}% 남음');
  assert.equal(spec.patterns.justNow, '방금');
});

test('Korean base dictionary loads cleanly and supports overrides/exemptions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agko-test-'));
  try {
    const customPath = path.join(tmpDir, 'custom.json');
    fs.writeFileSync(
      customPath,
      JSON.stringify({
        Refresh: '커스텀 새로고침',
        Split: null,
        UnsafeHtml: '<script>alert(1)</script>'
      }),
      'utf8'
    );
    const { merged, exemptions } = loadMergedDictionary('ko', { customDictPath: customPath });
    const count = Object.keys(merged).length;
    assert.ok(count >= 2900, `Expected >= 2900 entries, got ${count}`);
    assert.equal(merged.Refresh, '커스텀 새로고침');
    assert.equal(merged.Split, undefined);
    assert.equal(merged.UnsafeHtml, undefined);
    assert.ok(exemptions.includes('Split'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sanitizeFlatDictionary and parseCustomDictionary reject HTML injection', () => {
  const clean = sanitizeFlatDictionary({ Good: '좋음', Bad: '<b>bad</b>', _meta: 'skip' });
  assert.equal(clean.Good, '좋음');
  assert.equal(clean.Bad, undefined);
  assert.equal(clean._meta, undefined);

  const custom = parseCustomDictionary({ A: '에이', B: false, C: '<b>x</b>' });
  assert.equal(custom.overrides.A, '에이');
  assert.ok(custom.exemptions.has('B'));
  assert.equal(custom.overrides.C, undefined);
});

test('payload builder generates cached executable bundle for injector.js', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agko-payload-'));
  try {
    const cfgPath = path.join(tmpDir, 'config.json');
    fs.writeFileSync(cfgPath, JSON.stringify({ locale: 'ko', enabled: true }), 'utf8');
    const builder = createPayloadBuilder({ configPath: cfgPath });
    const first = builder.refreshIfNeeded();
    assert.equal(first.changed, true);
    assert.ok(first.buildId.startsWith('agko-ko-'));
    assert.ok(first.dictCount >= 2900);
    assert.ok(first.script.includes('window.__AGI18N_BOOT__'));

    const second = builder.refreshIfNeeded();
    assert.equal(second.changed, false);
    assert.equal(second.buildId, first.buildId);

    // Verify injector script parses cleanly in an isolated VM context
    assert.doesNotThrow(() => new vm.Script(first.script, { filename: 'bundle.js' }));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Windows command argument parsing and daemon command line detection', () => {
  assert.deepEqual(
    splitCommandArgs('--remote-debugging-port=9222 --updated "C:\\My Folder\\app" --flag'),
    ['C:\\My Folder\\app', '--flag']
  );
  assert.deepEqual(
    extractWinCommandTail('"C:\\Programs\\Antigravity.exe" --remote-debugging-port=0 --folder-uri file:///x'),
    ['--folder-uri', 'file:///x']
  );
  assert.equal(isDaemonCommandLine('"C:\\Program Files\\nodejs\\node.exe" "C:\\Users\\demo\\.antigravity-ko\\src\\daemon.mjs"'), true);
  assert.equal(isDaemonCommandLine('node.exe other.mjs'), false);
  assert.equal(parseWinTasklistImageName('"node.exe","12345","Console","1","25,000 K"\r\n', 12345), 'node.exe');
});

test('patchVscodeArgvJsonc preserves comments and updates locale cleanly', () => {
  const input = '{\n\t// comment\n\t"enable-crash-reporter": true\n}\n';
  const out = patchVscodeArgvJsonc(input, 'ko');
  assert.match(out, /"enable-crash-reporter": true,/);
  assert.match(out, /"locale": "ko"/);
  const updated = patchVscodeArgvJsonc(out, 'en');
  assert.match(updated, /"locale": "en"/);
});

test('syncAgentLanguageRule creates and removes Korean rule in isolated home', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agko-home-'));
  try {
    const created = syncAgentLanguageRule('ko', true, { customHome: tmpHome });
    assert.ok(created && fs.existsSync(created));
    const text = fs.readFileSync(created, 'utf8');
    assert.match(text, /trigger: always_on/);
    assert.match(text, /한국어/);

    syncAgentLanguageRule('ko', false, { customHome: tmpHome });
    assert.equal(fs.existsSync(created), false);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('validateAndFilterTranslations accepts Korean UI phrases and rejects invalid entries', () => {
  const { accepted, rejected } = validateAndFilterTranslations({
    translations: {
      'New Conversation': '새 대화',
      Antigravity: '안티그래비티',
      'Bad Value': '<img src=x>',
      'English Only': 'Still English'
    }
  });
  assert.equal(accepted['New Conversation'], '새 대화');
  assert.equal(accepted.Antigravity, undefined);
  assert.equal(accepted['Bad Value'], undefined);
  assert.equal(accepted['English Only'], undefined);
  assert.equal(rejected.length, 3);
});
