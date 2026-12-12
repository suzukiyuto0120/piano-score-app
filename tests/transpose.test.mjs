// gas/lib_transpose.html（移調）のテスト。実行: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGasHtml, loadGasLibs } from './helpers/gas.mjs';

const { ScoreLib, InputLib, TransposeLib: T } = loadGasLibs(['lib_score', 'lib_input', 'lib_transpose'], ['ScoreLib', 'InputLib', 'TransposeLib']);
const plain = (o) => JSON.parse(JSON.stringify(o));
const P = (step, octave, alter = 0) => ({ step, alter, octave, accidental: null });
const name = (p) => InputLib.pitchName(p);
const move = (fifths, semi, p) => name(T.transposePitch(p, T.letterShift(fifths, semi), semi));

test('移調した後の調号（♯・♭の少ない方、同数なら♭）', () => {
  assert.equal(T.transposedFifths(0, 2), 2);
  assert.equal(T.transposedFifths(0, 3), -3);
  assert.equal(T.transposedFifths(0, -1), 5);
  assert.equal(T.transposedFifths(0, 6), -6);
  assert.equal(T.transposedFifths(-1, 1), -6);
  assert.equal(T.transposedFifths(2, -2), 0);
  assert.equal(T.transposedFifths(6, 0), 6); // 0 なら変えない
});

test('音の移調（文字を動かして♯・♭を合わせる）', () => {
  assert.equal(move(0, 2, P('C', 4)), 'D4');
  assert.equal(move(0, 2, P('F', 4, 1)), 'G♯4');
  assert.equal(move(0, 2, P('B', 4)), 'C♯5');
  assert.equal(move(0, -1, P('C', 4)), 'B3');
  assert.equal(move(0, 1, P('C', 4)), 'D♭4');
  assert.equal(move(0, 1, P('E', 4)), 'F4');
  assert.equal(move(0, 3, P('G', 4)), 'B♭4');
  assert.equal(move(-1, 2, P('B', 4, -1)), 'C5'); // ヘ長調の B♭ → ト長調の C
  assert.equal(T.transposePitch(P('A', 0), 0, -1), null); // A0 より下
});

test('コードネームの移調', () => {
  const c = (sym, fifths, semi) => T.transposeChordSymbol(sym, T.letterShift(fifths, semi), semi);
  assert.equal(c('C', 0, 2), 'D');
  assert.equal(c('Am', 0, 2), 'Bm');
  assert.equal(c('G7/B', 0, 2), 'A7/C#');
  assert.equal(c('F', 0, 1), 'Gb');
  assert.equal(c('Bbmaj7', -1, 2), 'Cmaj7');
});

test('楽譜全体の移調（調号・音符・コード。タイ・歌詞は残る。元の楽譜は変えない）', () => {
  const s = ScoreLib.createEmptyScore();
  s.measures[0].upper = [{ id: 'a', type: 'note', duration: 'h', dots: 1, pitches: [P('F', 4, 1)], tieToNext: true, lyrics: ['か'] },
    { id: 'b', type: 'note', duration: 'q', dots: 0, pitches: [P('F', 4, 1)], tieToNext: false }];
  s.measures[0].lower = [{ id: 'c', type: 'note', duration: 'w', dots: 0, pitches: [P('C', 3), P('E', 3), P('G', 3)], tieToNext: false }];
  s.measures[0].chords = [{ beat: 0, symbol: 'C' }, { beat: 2, symbol: 'G7' }];
  const r = T.transposeScore(s, 2);
  assert.ok(r.ok);
  const m = r.score.measures[0];
  assert.equal(r.score.settings.keyFifths, 2);
  assert.equal(name(m.upper[0].pitches[0]), 'G♯4');
  assert.equal(m.upper[0].pitches[0].accidental, 'sharp'); // ニ長調で G♯ は臨時記号が要る
  assert.equal(m.upper[1].pitches[0].accidental, null);    // 同じ小節の2つ目はいらない
  assert.deepEqual(plain(m.lower[0].pitches.map(name)), ['D3', 'F♯3', 'A3']);
  assert.equal(m.lower[0].pitches[1].accidental, null);    // 調号の♯
  assert.deepEqual(plain(m.chords), [{ beat: 0, symbol: 'D' }, { beat: 2, symbol: 'A7' }]);
  assert.equal(m.upper[0].tieToNext, true);
  assert.deepEqual(plain(m.upper[0].lyrics), ['か']);
  assert.equal(m.upper[0].dots, 1);
  assert.equal(s.settings.keyFifths, 0);
  assert.equal(name(s.measures[0].upper[0].pitches[0]), 'F♯4');
});

test('0 は何もしない。鍵盤の外に出るときは断る', () => {
  const s = ScoreLib.createEmptyScore();
  s.measures[0].lower = [{ id: 'z', type: 'note', duration: 'w', dots: 0, pitches: [P('B', 0)], tieToNext: false }];
  assert.deepEqual(plain(T.transposeScore(s, 0).score), plain(s));
  const r = T.transposeScore(s, -3);
  assert.equal(r.ok, false);
  assert.match(r.message, /鍵盤の外/);
});

test('移調の表示', () => {
  assert.equal(T.transposeLabel(0, 0), '0（そのまま）');
  assert.equal(T.transposeLabel(0, 2), '+2（ハ長調→ニ長調）');
  assert.equal(T.transposeLabel(0, -3), '−3（ハ長調→イ長調）');
});

test('GAS で壊れないよう script 要素1つで囲んである', () => {
  const html = readGasHtml('lib_transpose').trim();
  assert.ok(html.startsWith('<script>') && html.endsWith('</script>'));
});
