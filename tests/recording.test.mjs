// gas/lib_recording.html と recorder/lib/result.js のテスト。実行: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { buildRecordingResult, isAllowedReturnOrigin, resultFileName, RESULT_TYPE } from '../recorder/lib/result.js';

// GAS 用のファイルを Node で実行して RecordingLib を取り出す
const html = fs.readFileSync(new URL('../gas/lib_recording.html', import.meta.url), 'utf8');
const code = html.match(/<script>([\s\S]*)<\/script>/)[1];
const ctx = {};
vm.runInNewContext(code + '\nthis.RecordingLib = RecordingLib;', ctx);
const { RecordingLib } = ctx;

const sample = () => buildRecordingResult({
  engine: 'onsets-and-frames',
  notes: [
    { midi: 64, startSec: 0.5, endSec: 1.0, velocity: 0.6 },
    { midi: 60, startSec: 0.5, endSec: 1.2, velocity: 0.8 },
  ],
  durationSec: 2.34567,
  params: new URLSearchParams('tempo=90&beats=3&beatType=4&returnOrigin=x'),
});

test('録音ページで作る結果は CLAUDE.md の形になる', () => {
  const r = sample();
  assert.equal(r.type, RESULT_TYPE);
  assert.equal(RecordingLib.TYPE, RESULT_TYPE);
  assert.equal(r.version, 1);
  assert.equal(r.mode, 'chord');
  assert.deepEqual({ ...r.settings }, { tempo: 90, beats: 3, beatType: 4, countInBeats: 0 });
  assert.equal(r.durationSec, 2.346);
  assert.equal(r.notes.length, 2);
});

test('URL にテンポなどが無い・おかしいときは初期値（100, 4/4）', () => {
  const r = buildRecordingResult({ engine: 'basic-pitch', notes: [], durationSec: 1, params: new URLSearchParams('tempo=999&beats=abc') });
  assert.deepEqual(r.settings, { tempo: 100, beats: 4, beatType: 4, countInBeats: 0 });
});

test('正しい結果は GAS 側の確認を通る', () => {
  const v = RecordingLib.validateRecordingResult(JSON.parse(JSON.stringify(sample())));
  assert.equal(v.ok, true, v.reason);
});

test('おかしな結果は理由つきで落ちる', () => {
  const bad = (patch) => RecordingLib.validateRecordingResult({ ...JSON.parse(JSON.stringify(sample())), ...patch });
  assert.equal(RecordingLib.validateRecordingResult(null).ok, false);
  assert.match(bad({ type: 'other' }).reason, /type/);
  assert.match(bad({ version: 2 }).reason, /version/);
  assert.match(bad({ engine: 'x' }).reason, /エンジン/);
  assert.match(bad({ notes: undefined }).reason, /notes/);
  assert.match(bad({ settings: { tempo: 100 } }).reason, /settings/);
  assert.match(bad({ notes: [{ midi: 128, startSec: 0, endSec: 1, velocity: 0.5 }] }).reason, /1番目の音の高さ/);
  assert.match(bad({ notes: [{ midi: 60, startSec: 2, endSec: 1, velocity: 0.5 }] }).reason, /時刻/);
  assert.match(bad({ notes: [{ midi: 60, startSec: 0, endSec: 1, velocity: 3 }] }).reason, /強さ/);
});

test('GAS 側の表の行と音名', () => {
  assert.equal(RecordingLib.midiToNoteName(60), 'C4');
  assert.equal(RecordingLib.midiToNoteName(70), 'A#4');
  const rows = RecordingLib.toRows(sample());
  assert.deepEqual(rows.map((r) => r.name), ['C4', 'E4']);
  assert.deepEqual({ ...rows[0] }, { startSec: '0.50', endSec: '1.20', name: 'C4', velocity: '0.80' });
});

test('送り先として許すのは GAS の画面と localhost だけ', () => {
  assert.equal(isAllowedReturnOrigin('https://n-abc123def-0lu-script.googleusercontent.com'), true);
  assert.equal(isAllowedReturnOrigin('http://localhost:8766'), true);
  assert.equal(isAllowedReturnOrigin('https://evil.example.com'), false);
  assert.equal(isAllowedReturnOrigin('https://x-script.googleusercontent.com.evil.com'), false);
  assert.equal(isAllowedReturnOrigin('http://n-abc-script.googleusercontent.com'), false);
  assert.equal(isAllowedReturnOrigin(null), false);
});

test('JSON ファイル名', () => {
  assert.equal(resultFileName(new Date(2026, 11, 13, 1, 5)), '録音結果_20261213-0105.json');
});

test('GAS に埋め込むファイルは script 要素1つで全体を囲んでいる（外にあると GAS が記号を書き換えるため）', () => {
  assert.match(html, /^<script>\n/);
  assert.match(html, /\n<\/script>\n$/);
  assert.equal(html.match(/<script/gi).length, 1);
  assert.doesNotMatch(code, /<\/script/i);
});
