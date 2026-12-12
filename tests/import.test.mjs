// gas/lib_import.html（録音結果を楽譜に取り込む）のテスト。実行: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGasHtml, loadGasLibs } from './helpers/gas.mjs';

const { ScoreLib, InputLib, ImportLib: I } = loadGasLibs(['lib_score', 'lib_input', 'lib_import'], ['ScoreLib', 'InputLib', 'ImportLib']);
const plain = (o) => JSON.parse(JSON.stringify(o));
const N = (midi, startSec, endSec, velocity = 0.8) => ({ midi, startSec, endSec, velocity });
const name = (p) => InputLib.pitchName(p);
const settings = (patch = {}) => ScoreLib.applySettings(ScoreLib.createEmptyScore(), patch).settings;
const result = (notes, tempo = 120) => ({ type: 'piano-score-app/recording-result', version: 1, engine: 'onsets-and-frames', mode: 'chord',
  settings: { tempo, beats: 4, beatType: 4, countInBeats: 4 }, durationSec: 10, notes });
// 並べて見やすくする: 「C4:q」「r:8」「C4+E4:h~」（~ はタイ）
const show = (events) => plain(events.map((e) => (e.type === 'rest' ? 'r' : e.pitches.map(name).join('+')) + ':' + (e.dots ? '.' : '') + e.duration + (e.tieToNext ? '~' : '')));

test('誤検出を捨てる（短い音・弱い音）', () => {
  const r = I.filterNotes([N(60, 0, 0.5), N(62, 0, 0.05), N(64, 0, 0.5, 0.2), N(65, 0, 0.5, 0.31)], {});
  assert.deepEqual(plain(r.kept.map((n) => n.midi)), [60, 65]);
  assert.equal(r.short, 1);
  assert.equal(r.weak, 1);
  assert.equal(I.filterNotes([N(62, 0, 0.05)], { minDurMs: 40 }).kept.length, 1);
});

test('和音にまとめる（始まりの差 60ms 以内）', () => {
  const g = I.groupChords([N(64, 0.03, 0.5), N(60, 0, 0.6), N(67, 0.05, 0.5), N(72, 0.2, 0.5)], 60);
  assert.equal(g.length, 2);
  assert.deepEqual(plain(g[0].midis), [60, 64, 67]);
  assert.equal(g[0].endSec, 0.6);
  assert.equal(I.groupChords([N(60, 0, 1), N(64, 0.07, 1)], 60).length, 2);
});

test('上段・下段に分ける（分割点以上が上段）', () => {
  const s = I.splitStaves([N(60, 0, 1), N(59, 0, 1), N(48, 0, 1)], 60);
  assert.deepEqual(plain(s.upper.map((n) => n.midi)), [60]);
  assert.deepEqual(plain(s.lower.map((n) => n.midi)), [59, 48]);
  assert.deepEqual(plain(I.splitStaves([N(59, 0, 1)], 55).upper.map((n) => n.midi)), [59]);
});

test('拍の目にそろえる（8分・16分、重なりを切る、同じ目は和音）', () => {
  const spu = 60 / 120 / 4; // テンポ120の16分音符 = 0.125 秒
  const q8 = I.quantize([{ startSec: 0.02, endSec: 0.48, midis: [60] }, { startSec: 0.52, endSec: 1.3, midis: [62] }], spu, 2);
  assert.deepEqual(plain(q8), [{ start: 0, length: 4, midis: [60] }, { start: 4, length: 6, midis: [62] }]);
  const q16 = I.quantize([{ startSec: 0.13, endSec: 0.4, midis: [60] }], spu, 1);
  assert.deepEqual(plain(q16), [{ start: 1, length: 2, midis: [60] }]);
  const cut = I.quantize([{ startSec: 0, endSec: 1, midis: [60] }, { startSec: 0.5, endSec: 1, midis: [64] }], spu, 2);
  assert.deepEqual(plain(cut.map((e) => e.length)), [4, 4]);
  const same = I.quantize([{ startSec: 0, endSec: 0.5, midis: [60] }, { startSec: 0.1, endSec: 0.5, midis: [64] }], spu, 2);
  assert.deepEqual(plain(same), [{ start: 0, length: 4, midis: [60, 64] }]);
});

test('長さを音価に分ける', () => {
  const s = (u) => plain(I.splitLength(u).map((d) => (d.dots ? '.' : '') + d.duration));
  assert.deepEqual(s(16), ['w']);
  assert.deepEqual(s(12), ['.h']);
  assert.deepEqual(s(5), ['q', '16']);
  assert.deepEqual(s(10), ['h', '8']);
});

test('小節に詰める（間は休符、またぐ音はタイ）', () => {
  const ms = I.fillMeasures({ upper: [{ start: 2, length: 2, midis: [60] }, { start: 12, length: 8, midis: [64] }], lower: [] }, 16, 0);
  assert.equal(ms.length, 2);
  assert.deepEqual(show(ms[0].upper), ['r:8', 'C4:8', 'r:h', 'E4:q~']);
  assert.deepEqual(show(ms[1].upper), ['E4:q']);
  assert.deepEqual(plain(ms[0].lower), []);
  const odd = I.fillMeasures({ upper: [{ start: 0, length: 5, midis: [60, 64] }], lower: [] }, 16, 0);
  assert.deepEqual(show(odd[0].upper), ['C4+E4:q~', 'C4+E4:16']);
  const three = I.fillMeasures({ upper: [{ start: 0, length: 16, midis: [67] }], lower: [] }, 12, 0); // 3/4
  assert.deepEqual(show(three[0].upper), ['G4:.h~']);
  assert.deepEqual(show(three[1].upper), ['G4:q']);
});

test('音名は調号に合わせる', () => {
  assert.equal(name(I.spellMidi(66, 1)), 'F♯4');   // ト長調
  assert.equal(name(I.spellMidi(70, -1)), 'B♭4');  // ヘ長調
  assert.equal(name(I.spellMidi(61, 0)), 'C♯4');   // ハ長調の黒鍵は♯
  assert.equal(name(I.spellMidi(61, -2)), 'D♭4');  // ♭系は♭
  assert.equal(name(I.spellMidi(59, -6)), 'C♭4');  // 変ト長調の調号の音
  assert.equal(name(I.spellMidi(36, 0)), 'C2');
});

test('録音結果をまるごと変換する（テンポ120・4/4）', () => {
  const r = result([
    N(60, 0.0, 0.48), N(64, 0.02, 0.48), N(48, 0.01, 0.95), // 1拍目: 上段 C4+E4（4分）、下段 C3（2分）
    N(62, 0.5, 0.98),                                     // 2拍目: D4
    N(67, 1.0, 1.04),                                     // 短すぎて捨てる
    N(65, 1.5, 2.95, 0.1),                                // 弱すぎて捨てる
    N(67, 1.5, 2.95),                                     // 4拍目〜次の小節: G4（付点4分 → タイ）
  ]);
  const c = I.convertRecording(r, {}, settings());
  assert.deepEqual(plain(c.stats), { received: 7, kept: 5, short: 1, weak: 1 });
  assert.equal(c.measures.length, 2);
  assert.deepEqual(show(c.measures[0].upper), ['C4+E4:q', 'D4:q', 'r:q', 'G4:q~']);
  assert.deepEqual(show(c.measures[1].upper), ['G4:h']);
  assert.deepEqual(show(c.measures[0].lower), ['C3:h']);
});

test('16分にすると細かくそろう', () => {
  const r = result([N(60, 0, 0.25), N(62, 0.25, 0.375), N(64, 0.375, 0.5)]);
  assert.deepEqual(show(I.convertRecording(r, { grid: 1 }, settings()).measures[0].upper), ['C4:8', 'D4:16', 'E4:16']);
  assert.deepEqual(show(I.convertRecording(r, { grid: 2 }, settings()).measures[0].upper), ['C4:8', 'D4:8', 'E4:8']); // 8分の目へ押し出される
});

test('小節を入れる（空の小節は上書き、音のある小節は後ろへ、id は重ならない）', () => {
  const s = ScoreLib.createEmptyScore(); // 空の4小節
  s.measures[2].upper = [{ id: 'e1', type: 'note', duration: 'w', dots: 0, pitches: [{ step: 'A', alter: 0, octave: 4, accidental: null }], tieToNext: false }];
  const add = I.convertRecording(result([N(60, 0, 1.9), N(62, 2, 3.9), N(64, 4, 5.9)]), {}, settings()).measures; // 3小節
  const r = I.insertMeasures(s, 0, add);
  const ms = r.score.measures;
  assert.deepEqual(plain(ms.slice(0, 4).map((m) => show(m.upper))), [['C4:w'], ['D4:w'], ['E4:w'], ['A4:w']]); // 空の2小節を上書き、1小節は差し込み
  assert.equal(ms.length, 5); // 4小節＋差し込み1（最後は空の小節のまま）
  const ids = ms.flatMap((m) => [...m.upper, ...m.lower].map((e) => e.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('e1'));
  assert.equal(s.measures.length, 4); // 元の楽譜は変えない
  assert.equal(I.insertMeasures(s, 3, add).score.measures[3].upper[0].pitches[0].step, 'C');
});

test('GAS で壊れないよう script 要素1つで囲んである', () => {
  const html = readGasHtml('lib_import').trim();
  assert.ok(html.startsWith('<script>') && html.endsWith('</script>'));
});
