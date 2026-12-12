// gas/lib_input.html（クリック入力の計算と編集）のテスト。実行: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGasHtml, loadGasLibs } from './helpers/gas.mjs';

const { ScoreLib, InputLib } = loadGasLibs(['lib_score', 'lib_input'], ['ScoreLib', 'InputLib']);
const plain = (o) => JSON.parse(JSON.stringify(o));
const name = (p) => (p ? InputLib.pitchName(p) : null);

// 五線5本の y（上から 10, 20, 30, 40, 50。線の間隔 10 → 半分の 5 で1段）
const LINES = [10, 20, 30, 40, 50];
const P = (step, octave, alter = 0) => ({ step, alter, octave, accidental: null });
const noteSpec = (pitches, duration = 'q', extra = {}) => ({ type: 'note', duration, dots: 0, pitches, ...extra });
const restSpec = (duration = 'q') => ({ type: 'rest', duration, dots: 0 });
const cur = (staff = 'upper', measure = 0, index = 0) => ({ staff, measure, index });
const empty = (patch = {}) => ScoreLib.applySettings(ScoreLib.createEmptyScore(), patch);

/** 続けて音を入れる（入った場所のすぐ後ろへ進めながら。小節が埋まったら次の小節の先頭へ）。 */
function enter(score, specs, cursor = cur()) {
  let s = score;
  let c = cursor;
  for (const spec of specs) {
    const r = InputLib.insertEvent(s, c, spec);
    assert.ok(r.ok, r.message);
    s = r.score;
    c = { staff: r.at.staff, measure: r.at.measure, index: r.at.index + 1 };
    const cap = ScoreLib.measureUnits(s.settings);
    if (InputLib.measureFill(s.measures[c.measure][c.staff]) >= cap) c = { staff: c.staff, measure: c.measure + 1, index: 0 };
  }
  return { score: s, cursor: c };
}

test('ト音記号：線と間の位置から音の高さ', () => {
  const at = (y) => name(InputLib.pitchFromStaffY(y, LINES, 'treble', 0, null));
  assert.equal(at(10), 'F5');  // 第5線
  assert.equal(at(15), 'E5');  // 第4間
  assert.equal(at(50), 'E4');  // 第1線
  assert.equal(at(60), 'C4');  // 下の加線1本
  assert.equal(at(0), 'A5');   // 上の加線1本
  assert.equal(at(17.4), 'E5'); // 近い方に丸める
  assert.equal(at(17.6), 'D5');
});

test('加線3本分より外は null', () => {
  assert.equal(name(InputLib.pitchFromStaffY(-25, LINES, 'treble', 0, null)), 'F6'); // 上の加線3本（E6）の上の間
  assert.equal(InputLib.pitchFromStaffY(-31, LINES, 'treble', 0, null), null);
  assert.equal(name(InputLib.pitchFromStaffY(85, LINES, 'treble', 0, null)), 'E3'); // 下の加線3本（F3）の下の間
  assert.equal(InputLib.pitchFromStaffY(91, LINES, 'treble', 0, null), null);
});

test('ヘ音記号', () => {
  const at = (y) => name(InputLib.pitchFromStaffY(y, LINES, 'bass', 0, null));
  assert.equal(at(10), 'A3');
  assert.equal(at(50), 'G2');
  assert.equal(at(0), 'C4');
});

test('調号と臨時記号', () => {
  assert.equal(name(InputLib.pitchFromStaffY(10, LINES, 'treble', 1, null)), 'F♯5'); // ト長調のファ
  assert.equal(name(InputLib.pitchFromStaffY(10, LINES, 'treble', 1, 'natural')), 'F5');
  assert.equal(name(InputLib.pitchFromStaffY(30, LINES, 'treble', 0, 'flat')), 'B♭4');
  assert.equal(name(InputLib.pitchFromStaffY(30, LINES, 'treble', -1, null)), 'B♭4'); // ヘ長調のシ
  assert.equal(name(InputLib.pitchFromStaffY(20, LINES, 'treble', 0, 'sharp')), 'D♯5');
});

test('クリック位置から段と小節', () => {
  const layout = {
    lines: [
      { measureStart: 0, bars: [200, 300, 400, 500], staffs: { upper: [10, 20, 30, 40, 50], lower: [110, 120, 130, 140, 150] } },
      { measureStart: 4, bars: [250, 500], staffs: { upper: [210, 220, 230, 240, 250], lower: [310, 320, 330, 340, 350] } },
    ],
  };
  const loc = (x, y) => { const r = InputLib.locateClick({ x, y }, layout); return r && [r.staff, r.measure]; };
  assert.deepEqual(loc(100, 30), ['upper', 0]);
  assert.deepEqual(loc(250, 130), ['lower', 1]);
  assert.deepEqual(loc(450, 70), ['upper', 3]);   // 上段の下の加線のあたり（下段より上段に近い）
  assert.deepEqual(loc(450, 90), ['lower', 3]);   // 下段の上の加線のあたり
  assert.deepEqual(loc(300, 230), ['upper', 5]);  // 2行目の2小節目
  assert.equal(loc(600, 30), null);              // 最後の小節線より右
  assert.equal(loc(100, -40), null);             // 五線から遠い
});

test('音を入れると入力位置が進み、小節が埋まると次の小節へ', () => {
  const { score, cursor } = enter(empty(), [noteSpec([P('C', 4)]), noteSpec([P('C', 4)]), noteSpec([P('G', 4)]), noteSpec([P('G', 4)])]);
  assert.equal(score.measures[0].upper.length, 4);
  assert.deepEqual(plain(cursor), cur('upper', 1, 0));
  assert.equal(new Set(score.measures[0].upper.map((e) => e.id)).size, 4); // id は重ならない
});

test('入りきらない音は断る（次の小節へ送らない）', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4)], 'h'), noteSpec([P('D', 4)], 'q')]);
  const r = InputLib.insertEvent(score, cur('upper', 0, 2), noteSpec([P('E', 4)], 'h'));
  assert.equal(r.ok, false);
  assert.equal(r.message, 'この小節には入りません（あと 4分音符1つ分）');
  assert.equal(score.measures[1].upper.length, 0);
  const full = enter(score, [noteSpec([P('E', 4)], 'q')]).score;
  assert.equal(InputLib.insertEvent(full, cur('upper', 0, 3), noteSpec([P('F', 4)], '16')).message, 'この小節はいっぱいです');
});

test('残りの長さの言い方', () => {
  assert.equal(InputLib.roomLabel(4), '4分音符1つ分');
  assert.equal(InputLib.roomLabel(6), '付点4分音符1つ分');
  assert.equal(InputLib.roomLabel(3), '付点8分音符1つ分');
  assert.equal(InputLib.roomLabel(5), '16分音符5つ分');
});

test('1小節より長い音は断る', () => {
  const r = InputLib.insertEvent(empty({ beats: 2, beatType: 4 }), cur(), noteSpec([P('C', 4)], 'w'));
  assert.equal(r.ok, false);
});

test('最後の小節が埋まると小節が1つ増える', () => {
  const s = empty();
  const r = InputLib.insertEvent(s, cur('lower', 3, 0), noteSpec([P('C', 3)], 'w'));
  assert.equal(r.score.measures.length, 5);
  assert.deepEqual(plain(r.at), cur('lower', 3, 0));
  assert.equal(s.measures.length, 4); // 元の楽譜は変えない
});

test('休符を入れる', () => {
  const { score } = enter(empty(), [restSpec('h')]);
  assert.deepEqual(plain(score.measures[0].upper[0]), { id: 'e1', type: 'rest', duration: 'h', dots: 0 });
});

test('削除すると後ろが詰まる', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4)]), noteSpec([P('D', 4)]), noteSpec([P('E', 4)])]);
  const id = score.measures[0].upper[1].id;
  const r = InputLib.deleteEvent(score, id);
  assert.deepEqual(plain(r.score.measures[0].upper.map((e) => e.pitches[0].step)), ['C', 'E']);
});

test('長さ・付点の変更（あふれるときは断る）', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4)]), noteSpec([P('D', 4)], 'h')]);
  const [a, b] = score.measures[0].upper.map((e) => e.id);
  const r1 = InputLib.changeLength(score, a, { duration: '8' });
  assert.equal(InputLib.findEvent(r1.score, a).event.duration, '8');
  assert.equal(InputLib.changeLength(score, b, { duration: 'w' }).ok, false);
  const r2 = InputLib.changeLength(score, a, { dots: 1 });
  assert.equal(InputLib.findEvent(r2.score, a).event.dots, 1);
  assert.equal(InputLib.changeLength(r2.score, b, { dots: 1 }).ok, false);
});

test('タイの切り替え（休符には付けない）', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4)]), restSpec()]);
  const [a, b] = score.measures[0].upper.map((e) => e.id);
  assert.equal(InputLib.findEvent(InputLib.toggleTie(score, a).score, a).event.tieToNext, true);
  assert.equal(InputLib.toggleTie(score, b).ok, false);
});

test('音階上の上下（調号に従う）と半音の上下', () => {
  let { score } = enter(empty({ keyFifths: 1 }), [noteSpec([P('E', 4)])]);
  const id = score.measures[0].upper[0].id;
  const up = (s, semi) => InputLib.movePitch(s, id, 1, semi).score;
  const down = (s, semi) => InputLib.movePitch(s, id, -1, semi).score;
  const nm = (s) => InputLib.findEvent(s, id).event.pitches.map(name).join(',');
  assert.equal(nm(up(score, false)), 'F♯4'); // ト長調では E の上は F♯
  assert.equal(nm(up(score, true)), 'F4');   // 半音上
  assert.equal(nm(down(down(score, true), true)), 'D4');
  const f = enter(empty({ keyFifths: -1 }), [noteSpec([P('A', 4)])]);
  assert.equal(InputLib.findEvent(InputLib.movePitch(f.score, f.score.measures[0].upper[0].id, 1, true).score, f.score.measures[0].upper[0].id).event.pitches.map(name).join(), 'B♭4');
});

test('和音はまとめて動き、鍵盤の外には動かせない', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4), P('E', 4)])]);
  const id = score.measures[0].upper[0].id;
  const r = InputLib.movePitch(score, id, 1, false);
  assert.deepEqual(plain(InputLib.findEvent(r.score, id).event.pitches.map(name)), ['D4', 'F4']);
  const low = enter(empty(), [noteSpec([P('A', 0)])]);
  assert.equal(InputLib.movePitch(low.score, low.score.measures[0].upper[0].id, -1, true).ok, false);
});

test('和音に音を重ねる（低い順に並べ、同じ音は重ねない）', () => {
  const { score } = enter(empty(), [noteSpec([P('E', 4)])]);
  const id = score.measures[0].upper[0].id;
  const r = InputLib.addPitch(score, id, P('C', 4));
  assert.deepEqual(plain(InputLib.findEvent(r.score, id).event.pitches.map(name)), ['C4', 'E4']);
  assert.equal(InputLib.addPitch(r.score, id, P('E', 4)).ok, false);
});

test('小節の途中（音符の間）に入れる', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4)]), noteSpec([P('E', 4)])]);
  const r = InputLib.insertEvent(score, cur('upper', 0, 1), noteSpec([P('D', 4)]));
  assert.deepEqual(plain(r.score.measures[0].upper.map((e) => e.pitches[0].step)), ['C', 'D', 'E']);
  assert.deepEqual(plain(r.at), cur('upper', 0, 1));
});

test('入れる位置の番号（音符の間）', () => {
  assert.equal(InputLib.insertionIndex([], 100), 0);
  assert.equal(InputLib.insertionIndex([50, 100, 150], 20), 0);
  assert.equal(InputLib.insertionIndex([50, 100, 150], 120), 2);
  assert.equal(InputLib.insertionIndex([50, 100, 150], 300), 3);
});

test('ゴーストの高さと加線', () => {
  assert.equal(InputLib.staffStepY(0, LINES), 10);
  assert.equal(InputLib.staffStepY(10, LINES), 60);
  assert.equal(InputLib.stepsFromY(57, LINES), 9);
  assert.deepEqual(plain(InputLib.ledgerSteps(4)), []);
  assert.deepEqual(plain(InputLib.ledgerSteps(9)), []);
  assert.deepEqual(plain(InputLib.ledgerSteps(10)), [10]);  // C4（ト音記号）は加線1本
  assert.deepEqual(plain(InputLib.ledgerSteps(13)), [10, 12]);
  assert.deepEqual(plain(InputLib.ledgerSteps(-1)), []);
  assert.deepEqual(plain(InputLib.ledgerSteps(-5)), [-2, -4]);
});

test('音名の表示（ドレミ＋音名）', () => {
  assert.equal(InputLib.pitchLabel(P('C', 4)), 'ド（C4）');
  assert.equal(InputLib.pitchLabel(P('F', 4, 1)), 'ファ♯（F♯4）');
  assert.equal(InputLib.pitchLabel(P('B', 3, -1)), 'シ♭（B♭3）');
});

test('臨時記号を付ける', () => {
  const { score } = enter(empty(), [noteSpec([P('F', 4)])]);
  const id = score.measures[0].upper[0].id;
  const r = InputLib.setAccidental(score, id, 'sharp');
  assert.deepEqual(plain(InputLib.findEvent(r.score, id).event.pitches[0]), { step: 'F', alter: 1, octave: 4, accidental: 'sharp' });
});

test('次の音（小節をまたぐ）', () => {
  const s = empty();
  s.measures[0].upper = [{ id: 'a', type: 'note', duration: 'h', dots: 0, pitches: [P('C', 4)], tieToNext: false },
    { id: 'b', type: 'note', duration: 'h', dots: 0, pitches: [P('C', 4)], tieToNext: false }];
  s.measures[2].upper = [{ id: 'c', type: 'rest', duration: 'q', dots: 0 }];
  assert.equal(InputLib.nextEvent(s, 'a').id, 'b');
  assert.equal(InputLib.nextEvent(s, 'b').id, 'c');
  assert.equal(InputLib.nextEvent(s, 'c'), null);
});

test('タイは次の音が同じ高さのときだけ', () => {
  const s = empty();
  const n = (id, pitches) => ({ id, type: 'note', duration: 'q', dots: 0, pitches, tieToNext: false });
  s.measures[0].upper = [n('a', [P('C', 4)]), n('b', [P('C', 4)]), n('c', [P('D', 4)]), { id: 'r', type: 'rest', duration: 'q', dots: 0 }];
  s.measures[1].upper = [n('d', [P('C', 4), P('E', 4)]), n('e', [P('E', 4), P('G', 4)])];
  assert.equal(InputLib.canTie(s, 'a'), true);
  assert.equal(InputLib.canTie(s, 'b'), false);
  assert.equal(InputLib.canTie(s, 'c'), false);  // 次が休符
  assert.equal(InputLib.canTie(s, 'd'), true);   // 和音で E が同じ
  const on = InputLib.setTie(s, 'a', true);
  assert.equal(InputLib.findEvent(on.score, 'a').event.tieToNext, true);
  assert.equal(InputLib.findEvent(InputLib.setTie(on.score, 'a', false).score, 'a').event.tieToNext, false);
  assert.equal(InputLib.setTie(s, 'b', true).ok, false);
});

test('付点の付け外し（あふれるときは付けない）', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4)]), noteSpec([P('D', 4)], 'h'), noteSpec([P('E', 4)])]);
  const [a] = score.measures[0].upper.map((e) => e.id);
  assert.equal(InputLib.setDots(score, a, 1).ok, false);
  const r = InputLib.deleteEvent(score, score.measures[0].upper[2].id);
  const d = InputLib.setDots(r.score, a, 1);
  assert.equal(InputLib.findEvent(d.score, a).event.dots, 1);
  assert.equal(InputLib.findEvent(InputLib.setDots(d.score, a, 0).score, a).event.dots, 0);
});

test('和音の1つの音にだけ臨時記号を付け外しする', () => {
  const s = empty({ keyFifths: 1 });
  s.measures[0].upper = [{ id: 'a', type: 'note', duration: 'q', dots: 0, pitches: [P('C', 4), P('F', 4, 1)], tieToNext: false }];
  const r = InputLib.setAccidentalAt(s, 'a', 0, 'sharp');
  assert.deepEqual(plain(InputLib.findEvent(r.score, 'a').event.pitches.map(name)), ['C♯4', 'F♯4']);
  const n = InputLib.setAccidentalAt(s, 'a', 1, 'natural');
  assert.deepEqual(plain(InputLib.findEvent(n.score, 'a').event.pitches.map(name)), ['C4', 'F4']);
  const back = InputLib.setAccidentalAt(n.score, 'a', 1, null);
  assert.deepEqual(plain(InputLib.findEvent(back.score, 'a').event.pitches.map(name)), ['C4', 'F♯4']);
});

test('音の高さから五線の段', () => {
  assert.equal(InputLib.stepsForPitch(P('F', 5), 'treble'), 0);
  assert.equal(InputLib.stepsForPitch(P('C', 4), 'treble'), 10);
  assert.equal(InputLib.stepsForPitch(P('A', 3), 'bass'), 0);
  assert.equal(InputLib.stepsForPitch(P('G', 2), 'bass'), 8);
});

test('臨時記号を消すと調号どおりに戻る', () => {
  const s = empty({ keyFifths: 1 });
  s.measures[0].upper = [
    { id: 'a', type: 'note', duration: 'q', dots: 0, pitches: [P('F', 4, 0), P('B', 4, -1)], tieToNext: false },
    { id: 'b', type: 'rest', duration: 'q', dots: 0 },
  ];
  const r = InputLib.clearAccidental(s, 'a');
  assert.deepEqual(plain(InputLib.findEvent(r.score, 'a').event.pitches.map(name)), ['F♯4', 'B4']);
  assert.equal(InputLib.findEvent(r.score, 'a').event.pitches.every((p) => p.accidental === null), true);
  assert.equal(InputLib.clearAccidental(s, 'b').ok, false);
});

test('臨時記号を消して同じ高さが重なったら1つにする', () => {
  const s = empty();
  s.measures[0].upper = [{ id: 'a', type: 'note', duration: 'q', dots: 0, pitches: [P('C', 4, 0), P('C', 4, 1)], tieToNext: false }];
  assert.deepEqual(plain(InputLib.findEvent(InputLib.clearAccidental(s, 'a').score, 'a').event.pitches.map(name)), ['C4']);
});

test('臨時記号の表示を付け直す（同じ小節の中だけ続く）', () => {
  const s = empty({ keyFifths: 1 });
  s.measures[0].upper = [
    { id: 'a', type: 'note', duration: 'q', dots: 0, pitches: [P('F', 4, 1)], tieToNext: false },  // 調号どおり → なし
    { id: 'b', type: 'note', duration: 'q', dots: 0, pitches: [P('F', 4, 0)], tieToNext: false },  // ♮
    { id: 'c', type: 'note', duration: 'q', dots: 0, pitches: [P('F', 4, 0)], tieToNext: false },  // 続いているのでなし
    { id: 'd', type: 'note', duration: 'q', dots: 0, pitches: [P('F', 4, 1)], tieToNext: false },  // ♯ に戻す
  ];
  s.measures[1].upper = [{ id: 'e', type: 'note', duration: 'q', dots: 0, pitches: [P('F', 4, 1)], tieToNext: false }]; // 次の小節はリセット
  InputLib.normalizeAccidentals(s);
  assert.deepEqual(plain(s.measures[0].upper.map((e) => e.pitches[0].accidental)), [null, 'natural', null, 'sharp']);
  assert.equal(s.measures[1].upper[0].pitches[0].accidental, null);
});

test('小節の追加・削除（最後の1小節は消さない）', () => {
  const s = empty();
  assert.equal(InputLib.addMeasureAfter(s, 1).score.measures.length, 5);
  let t = s;
  for (let i = 0; i < 3; i++) t = InputLib.deleteMeasure(t, 0).score;
  assert.equal(t.measures.length, 1);
  assert.equal(InputLib.deleteMeasure(t, 0).ok, false);
});

test('ABC の文字範囲の表が音符を正しく指す', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4), P('E', 4), P('G', 4)]), noteSpec([P('D', 5)], '8')]);
  const { abc, map } = ScoreLib.scoreToAbcWithMap(score);
  const real = map.filter((m) => !m.filler);
  assert.deepEqual(plain(real.map((m) => abc.slice(m.start, m.end))), ['[CEG]4', 'd2']);
  assert.deepEqual(plain(real.map((m) => [m.staff, m.measure, m.index])), [['upper', 0, 0], ['upper', 0, 1]]);
  const fillers = map.filter((m) => m.filler && m.staff === 'upper' && m.measure === 0);
  assert.deepEqual(plain(fillers.map((m) => [abc.slice(m.start, m.end), m.index])), [['z8', 2], ['z2', 2]]);
  const lower3 = map.find((m) => m.staff === 'lower' && m.measure === 3);
  assert.equal(abc.slice(lower3.start, lower3.end), 'z16');
});

test('GAS に埋め込むファイルは script 要素1つで全体を囲んでいる', () => {
  const html = readGasHtml('lib_input');
  assert.match(html, /^<script>\n/);
  assert.match(html, /\n<\/script>\n$/);
  assert.equal(html.match(/<script/gi).length, 1);
});

test('コードネームの形式チェック', () => {
  for (const ok of ['C', 'G7', 'Am', 'F#m7', 'Bb', 'Cmaj7', 'Bdim', 'Esus4', 'Am7b5', 'C/E', 'F#m/C#', 'D7sus4', 'Cadd9']) {
    assert.equal(InputLib.normalizeChordSymbol(ok), ok, ok);
  }
  for (const ng of ['H', 'Cx', 'Am/', 'c', '', 'Am7 C', 'C/']) {
    assert.equal(InputLib.normalizeChordSymbol(ng), null, ng);
  }
  assert.equal(InputLib.normalizeChordSymbol('Ａｍ'), 'Am');
  assert.equal(InputLib.normalizeChordSymbol('F♯m'), 'F#m');
  assert.equal(InputLib.normalizeChordSymbol(' B♭ '), 'Bb');
});

test('コードを付ける：同じ位置は置き換え、空で消える、拍の順', () => {
  let s = empty();
  s = InputLib.setChord(s, 0, 2, 'G').score;
  s = InputLib.setChord(s, 0, 0, 'Ｃ').score;
  assert.deepEqual(plain(s.measures[0].chords), [{ beat: 0, symbol: 'C' }, { beat: 2, symbol: 'G' }]);
  s = InputLib.setChord(s, 0, 2, 'G7').score;
  assert.deepEqual(plain(s.measures[0].chords), [{ beat: 0, symbol: 'C' }, { beat: 2, symbol: 'G7' }]);
  s = InputLib.setChord(s, 0, 0, '').score;
  assert.deepEqual(plain(s.measures[0].chords), [{ beat: 2, symbol: 'G7' }]);
  assert.equal(InputLib.setChord(s, 0, 1, 'X7').ok, false);
});

test('コードを置ける位置：音符の始まり＋空いたところの拍の頭', () => {
  const { score } = enter(empty(), [noteSpec([P('C', 4)], 'h'), noteSpec([P('E', 4)], '8')]);
  assert.deepEqual(plain(InputLib.chordPositions(score, 0)), [0, 2, 2.5, 3]);
  assert.deepEqual(plain(InputLib.chordPositions(empty(), 1)), [0, 1, 2, 3]);
  assert.deepEqual(plain(InputLib.chordPositions(empty({ beats: 6, beatType: 8 }), 0)), [0, 0.5, 1, 1.5, 2, 2.5]);
});

test('歌詞：上段の音符だけ。空で消える。前後の音符は休符を飛ばし小節をまたぐ', () => {
  const s = empty();
  const n = (id, staff = 'upper') => ({ id, type: 'note', duration: 'h', dots: 0, pitches: [P('C', staff === 'upper' ? 4 : 3)], tieToNext: false });
  s.measures[0].upper = [n('a'), { id: 'r', type: 'rest', duration: 'q', dots: 0 }, { ...n('b'), duration: 'q' }];
  s.measures[1].upper = [{ ...n('c'), duration: 'w' }];
  s.measures[0].lower = [{ ...n('l', 'lower'), duration: 'w' }];
  const r = InputLib.setLyric(s, 'a', 0, ' かえ ');
  assert.deepEqual(plain(InputLib.findEvent(r.score, 'a').event.lyrics), ['かえ']);
  assert.equal(InputLib.findEvent(InputLib.setLyric(r.score, 'a', 0, '').score, 'a').event.lyrics, undefined);
  assert.equal(InputLib.setLyric(s, 'r', 0, 'x').ok, false);
  assert.equal(InputLib.setLyric(s, 'l', 0, 'x').ok, false);
  assert.equal(InputLib.lyricNeighbor(s, 'a', 1).id, 'b');
  assert.equal(InputLib.lyricNeighbor(s, 'b', 1).id, 'c');
  assert.equal(InputLib.lyricNeighbor(s, 'c', -1).id, 'b');
  assert.equal(InputLib.lyricNeighbor(s, 'c', 1), null);
  assert.equal(InputLib.lyricNeighbor(s, 'a', -1), null);
});

test('まとめて打った歌詞を1音ずつに分ける', () => {
  const sp = (t) => plain(InputLib.splitLyrics(t));
  assert.deepEqual(sp('かえるのうた'), ['か', 'え', 'る', 'の', 'う', 'た']);
  assert.deepEqual(sp('きゃべつ'), ['きゃ', 'べ', 'つ']);
  assert.deepEqual(sp('ぽっぽっぽ'), ['ぽっ', 'ぽっ', 'ぽ']);
  assert.deepEqual(sp('ゴーゴー'), ['ゴ', 'ー', 'ゴ', 'ー']);
  assert.deepEqual(sp('［とう］きょう'), ['とう', 'きょ', 'う']);
  assert.deepEqual(sp('[空]が'), ['空', 'が']);
  assert.deepEqual(sp('あ＿い'), ['あ', '', 'い']);
  assert.deepEqual(sp('あ_い'), ['あ', '', 'い']);
  assert.deepEqual(sp('かえるの　うた\nが'), ['か', 'え', 'る', 'の', 'う', 'た', 'が']);
  assert.deepEqual(sp('Hap-py day'), ['Hap', 'py', 'day']);
  assert.deepEqual(sp('Ｈａｐ－ｐｙ'), ['Hap', 'py']);
  assert.deepEqual(sp(''), []);
});

test('歌詞を音符に流し込む（休符を飛ばし小節をまたぐ、後ろは残る、足りない分を数える）', () => {
  const s = empty();
  const n = (id, extra = {}) => ({ id, type: 'note', duration: 'h', dots: 0, pitches: [P('C', 4)], tieToNext: false, ...extra });
  s.measures[0].upper = [n('a'), { id: 'r', type: 'rest', duration: 'h', dots: 0 }];
  s.measures[1].upper = [n('b'), n('c', { lyrics: ['の'] })];
  s.measures[2].upper = [n('d', { lyrics: ['こ'] })];
  s.measures[0].lower = [{ ...n('l'), duration: 'w' }];
  const lyr = (sc, id) => { const l = InputLib.findEvent(sc, id).event.lyrics; return l && plain(l); };
  const r = InputLib.fillLyrics(s, null, ['か', 'え']);
  assert.equal(r.filled, 2);
  assert.equal(r.overflow, 0);
  assert.deepEqual([lyr(r.score, 'a'), lyr(r.score, 'b'), lyr(r.score, 'c'), lyr(r.score, 'd')], [['か'], ['え'], ['の'], ['こ']]);
  assert.equal(lyr(r.score, 'l'), undefined);
  const mid = InputLib.fillLyrics(s, 'c', ['', 'う', 'た', 'が']);
  assert.equal(lyr(mid.score, 'c'), undefined);
  assert.deepEqual(lyr(mid.score, 'd'), ['う']);
  assert.equal(mid.filled, 2);
  assert.equal(mid.overflow, 2);
  assert.equal(InputLib.fillLyrics(s, 'zz', ['あ']).ok, false);
  assert.equal(InputLib.fillLyrics(empty(), null, ['あ']).ok, false);
});
