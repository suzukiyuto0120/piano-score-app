// gas/lib_recording.html と recorder/lib/result.js のテスト。実行: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGasHtml, loadGasLib } from './helpers/gas.mjs';
import { buildRecordingResult, isAllowedReturnOrigin, resultFileName, RESULT_TYPE, applyCountIn, beatSec, readSettings, audioExtension, recordingFileName, countInFromFileName } from '../recorder/lib/result.js';

// GAS 用のファイルを Node で実行して RecordingLib を取り出す
const html = readGasHtml('lib_recording');
const code = html.match(/<script>([\s\S]*)<\/script>/)[1];
const RecordingLib = loadGasLib('lib_recording', 'RecordingLib');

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

test('カウントインの分を引く（カウントイン中の音は捨て、直前 0.1 秒は 0 秒に）', () => {
  const notes = [
    { midi: 60, startSec: 1.0, endSec: 1.5, velocity: 0.8 },  // カウントイン中 → 捨てる
    { midi: 62, startSec: 2.35, endSec: 2.9, velocity: 0.8 }, // 直前 0.05 秒 → 0 秒
    { midi: 64, startSec: 3.0, endSec: 3.4, velocity: 0.8 },
  ];
  const out = applyCountIn(notes, 2.4);
  assert.deepEqual(out.map((n) => [n.midi, n.startSec, n.endSec]), [[62, 0, 0.5], [64, 0.6, 1]]);
  assert.equal(notes[1].startSec, 2.35); // 元は変えない
});

test('1拍の秒数とカウントイン付きの結果', () => {
  assert.equal(beatSec({ tempo: 120, beats: 4, beatType: 4 }), 0.5);
  assert.equal(beatSec({ tempo: 120, beats: 6, beatType: 8 }), 0.25);
  assert.deepEqual(readSettings(new URLSearchParams('tempo=90&beats=3&beatType=4')), { tempo: 90, beats: 3, beatType: 4 });
  const r = buildRecordingResult({ engine: 'onsets-and-frames', notes: [], durationSec: 3.5, params: new URLSearchParams('tempo=90&beats=3'), countInBeats: 3 });
  assert.deepEqual(r.settings, { tempo: 90, beats: 3, beatType: 4, countInBeats: 3 });
});

test('録音を保存するファイル名（カウントインの秒数入り）と読み取り', () => {
  const d = new Date(2026, 11, 13, 1, 5);
  assert.equal(recordingFileName(d, 2.4, 'audio/mp4'), '録音_20261213-0105_カウント2.4秒.m4a');
  assert.equal(recordingFileName(d, 2.0, 'audio/webm;codecs=opus'), '録音_20261213-0105_カウント2秒.webm');
  assert.equal(countInFromFileName('録音_20261213-0105_カウント2.4秒.m4a'), 2.4);
  assert.equal(countInFromFileName('録音_20261213-0105_カウント2秒.webm'), 2);
  assert.equal(countInFromFileName('ピアノ.m4a'), null);
  assert.equal(audioExtension('audio/x-m4a'), 'm4a');
  assert.equal(audioExtension(''), 'webm');
});
