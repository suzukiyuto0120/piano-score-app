// gas/lib_score.html（ScoreData と ABC 変換）のテスト。実行: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGasHtml, loadGasLib } from './helpers/gas.mjs';

const ScoreLib = loadGasLib('lib_score', 'ScoreLib');
const plain = (o) => JSON.parse(JSON.stringify(o)); // vm の中で作ったオブジェクトを比べやすくする

const note = (step, octave, duration = 'q', extra = {}) => ({
  id: 'x', type: 'note', duration, dots: 0,
  pitches: [{ step, alter: 0, octave, accidental: null }], tieToNext: false, ...extra,
});
const rest = (duration = 'q', dots = 0) => ({ id: 'r', type: 'rest', duration, dots });
const withMeasure = (upper, lower = [], patch = {}) => {
  const s = ScoreLib.applySettings(ScoreLib.createEmptyScore(), patch);
  s.measures = [{ upper, lower, chords: [] }];
  return s;
};
const body = (abc) => abc.split('\n').filter((l) => l.startsWith('[V:'));

test('新しい楽譜は SPEC の初期値（ト音・ヘ音、4/4、ハ長調、テンポ100、空の4小節）', () => {
  const s = plain(ScoreLib.createEmptyScore());
  assert.equal(s.version, 1);
  assert.equal(s.title, '無題');
  assert.deepEqual(s.settings, { tempo: 100, beats: 4, beatType: 4, keyFifths: 0, clefs: { upper: 'treble', lower: 'bass' } });
  assert.equal(s.measures.length, 4);
  assert.deepEqual(s.measures[0], { upper: [], lower: [], chords: [] });
});

test('空の楽譜の ABC（大譜表をブレースでつなぎ、空の小節は小節いっぱいの休符）', () => {
  assert.equal(ScoreLib.scoreToAbc(ScoreLib.createEmptyScore()), [
    'X:1', 'T:無題', 'M:4/4', 'L:1/16', 'Q:1/4=100', '%%score {RH | LH}', '%%stretchlast true',
    'V:RH clef=treble', 'V:LH clef=bass', 'K:C',
    '[V:RH] z16 | z16 | z16 | z16 |]',
    '[V:LH] z16 | z16 | z16 | z16 |]',
  ].join('\n') + '\n');
});

test('調号 −7〜+7 が ABC の K: になる', () => {
  const expected = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
  for (let f = -7; f <= 7; f++) {
    const abc = ScoreLib.scoreToAbc(ScoreLib.applySettings(ScoreLib.createEmptyScore(), { keyFifths: f }));
    assert.match(abc, new RegExp(`\\nK:${expected[f + 7]}\\n`), `keyFifths=${f}`);
  }
});

test('調号の表示名', () => {
  assert.equal(ScoreLib.keyLabel(0), 'なし（ハ長調／イ短調）');
  assert.equal(ScoreLib.keyLabel(1), '♯1つ（ト長調／ホ短調）');
  assert.equal(ScoreLib.keyLabel(-3), '♭3つ（変ホ長調／ハ短調）');
  assert.equal(ScoreLib.keyLabel(7), '♯7つ（嬰ハ長調／嬰イ短調）');
});

test('音部記号・拍子・テンポが ABC に出る', () => {
  const s = ScoreLib.applySettings(ScoreLib.createEmptyScore(), { clefUpper: 'bass', clefLower: 'treble', beats: 3, beatType: 4, tempo: 72 });
  const abc = ScoreLib.scoreToAbc(s);
  assert.match(abc, /\nV:RH clef=bass\nV:LH clef=treble\n/);
  assert.match(abc, /\nM:3\/4\n/);
  assert.match(abc, /\nQ:1\/4=72\n/);
  assert.equal(body(abc)[0], '[V:RH] z12 | z12 | z12 | z12 |]');
});

test('空の小節はどの拍子でも1小節ちょうどの休符1つ（全休符で描かれる）', () => {
  const r = (beats, beatType) => body(ScoreLib.scoreToAbc(ScoreLib.applySettings(ScoreLib.createEmptyScore(), { beats, beatType })))[0].split(' | ')[1];
  assert.equal(r(2, 4), 'z8');
  assert.equal(r(6, 8), 'z12');
  assert.equal(r(5, 4), 'z20');
  assert.equal(r(7, 8), 'z14');
  assert.equal(r(3, 16), 'z3');
});

test('音の高さ・オクターブ・臨時記号', () => {
  const s = withMeasure([
    note('C', 4, '16'), note('C', 5, '16'), note('C', 6, '16'), note('B', 3, '16'),
    note('A', 2, '16'),
    note('F', 4, '16', { pitches: [{ step: 'F', alter: 1, octave: 4, accidental: 'sharp' }] }),
    note('B', 4, '16', { pitches: [{ step: 'B', alter: -1, octave: 4, accidental: 'flat' }] }),
    note('F', 4, '16', { pitches: [{ step: 'F', alter: 0, octave: 4, accidental: 'natural' }] }),
  ]);
  assert.equal(body(ScoreLib.scoreToAbc(s))[0], "[V:RH] C c c' B, A,, ^F _B =F z8 |]");
});

test('和音・付点・タイ・休符', () => {
  const chord = note('C', 4, 'h', {
    dots: 1, tieToNext: true,
    pitches: [{ step: 'C', alter: 0, octave: 4, accidental: null }, { step: 'E', alter: 0, octave: 4, accidental: null }, { step: 'G', alter: 0, octave: 4, accidental: null }],
  });
  const s = withMeasure([chord, rest('q')], [note('C', 3, '8', { dots: 1 }), rest('16')]);
  const [rh, lh] = body(ScoreLib.scoreToAbc(s));
  assert.equal(rh, '[V:RH] [CEG]12- z4 |]');
  assert.equal(lh, '[V:LH] C,3 z z8 z4 |]');
});

test('付点16分は 3/2 と書く', () => {
  const s = withMeasure([note('D', 4, '16', { dots: 1 })]);
  assert.match(body(ScoreLib.scoreToAbc(s))[0], /^\[V:RH\] D3\/2 /);
});

test('足りない拍は表示だけ休符で埋める（データは変えない）', () => {
  const s = withMeasure([note('C', 4, 'q')]);
  assert.equal(body(ScoreLib.scoreToAbc(s))[0], '[V:RH] C4 z8 z4 |]');
  assert.equal(s.measures[0].upper.length, 1);
});

test('4小節ごとに上段・下段の組で改行し、最後だけ |]', () => {
  const s = ScoreLib.createEmptyScore();
  s.measures = Array.from({ length: 6 }, () => ({ upper: [], lower: [], chords: [] }));
  assert.deepEqual(body(ScoreLib.scoreToAbc(s)), [
    '[V:RH] z16 | z16 | z16 | z16 |',
    '[V:LH] z16 | z16 | z16 | z16 |',
    '[V:RH] z16 | z16 |]',
    '[V:LH] z16 | z16 |]',
  ]);
});

test('設定は範囲に収め、元の楽譜は変えない', () => {
  const base = ScoreLib.createEmptyScore();
  const s = ScoreLib.applySettings(base, { tempo: 300, beats: 0, beatType: 3, keyFifths: -9, clefUpper: 'alto' });
  assert.deepEqual(plain(s.settings), { tempo: 208, beats: 1, beatType: 4, keyFifths: -7, clefs: { upper: 'treble', lower: 'bass' } });
  assert.equal(ScoreLib.applySettings(base, { tempo: 10 }).settings.tempo, 40);
  assert.equal(ScoreLib.applySettings(base, { tempo: 'abc' }).settings.tempo, 100);
  assert.equal(ScoreLib.applySettings(base, { tempo: '' }).settings.tempo, 100);
  assert.equal(ScoreLib.applySettings(base, { beats: 13 }).settings.beats, 12);
  assert.equal(ScoreLib.applySettings(base, { beatType: '8' }).settings.beatType, 8);
  assert.equal(base.settings.tempo, 100);
});

test('曲名は整えて、ABC が壊れる文字は置き換える', () => {
  const base = ScoreLib.createEmptyScore();
  assert.equal(ScoreLib.applySettings(base, { title: '  ' }).title, '無題');
  assert.equal(ScoreLib.applySettings(base, { title: 'a\nb' }).title, 'a b');
  assert.equal(ScoreLib.applySettings(base, { title: 'あ'.repeat(150) }).title.length, 100);
  const abc = ScoreLib.scoreToAbc(ScoreLib.applySettings(base, { title: '100%の歌\\' }));
  assert.match(abc, /\nT:100％の歌＼\n/);
});

test('GAS に埋め込むファイルは script 要素1つで全体を囲んでいる', () => {
  const html = readGasHtml('lib_score');
  assert.match(html, /^<script>\n/);
  assert.match(html, /\n<\/script>\n$/);
  assert.equal(html.match(/<script/gi).length, 1);
});

test('歌詞は上段の後の w: 行（歌詞のない音符は *、休符は飛ばし、小節は |）', () => {
  const s = withMeasure([note('C', 4, 'q', { lyrics: ['か'] }), rest(), note('D', 4), note('E', 4, 'q', { lyrics: ['る'] })]);
  s.measures.push({ upper: [note('F', 4, 'w', { lyrics: ['の'] })], lower: [], chords: [] });
  const lines = ScoreLib.scoreToAbc(s).split('\n');
  const rh = lines.findIndex((l) => l.startsWith('[V:RH]'));
  assert.equal(lines[rh + 1], 'w: か * る | の');
  assert.ok(lines[rh + 2].startsWith('[V:LH]'));
});

test('歌詞がなければ w: 行は出さない。2番があれば2行', () => {
  assert.ok(!ScoreLib.scoreToAbc(withMeasure([note('C', 4)])).includes('w:'));
  const abc = ScoreLib.scoreToAbc(withMeasure([note('C', 4, 'q', { lyrics: ['あ', 'い'] }), note('D', 4)]));
  assert.ok(abc.includes('w: あ *\nw: い *\n'));
});

test('歌詞の中の ABC の記号は全角に、空白は ~ に', () => {
  assert.equal(ScoreLib.lyricAbcText('a-b_c*d|e%f'), 'a－b＿c＊d｜e％f');
  assert.equal(ScoreLib.lyricAbcText(' ひ と '), 'ひ~と');
  assert.equal(ScoreLib.lyricAbcText(''), '*');
});

test('コードネームはその位置で始まる音符の前に付く。音符の途中ならその音符に', () => {
  const s = withMeasure([note('C', 4, 'h'), note('E', 4), note('G', 4)]);
  s.measures[0].chords = [{ beat: 0, symbol: 'C' }, { beat: 1, symbol: 'Am' }, { beat: 3, symbol: 'G7' }];
  assert.equal(body(ScoreLib.scoreToAbc(s))[0], '[V:RH] "C""Am"C8 E4 "G7"G4 |]');
});

test('空いたところの休符はコードの位置で区切る（コードのない空の小節は全休符1つのまま）', () => {
  const s = withMeasure([note('C', 4)]);
  s.measures[0].chords = [{ beat: 2, symbol: 'F' }];
  assert.equal(body(ScoreLib.scoreToAbc(s))[0], '[V:RH] C4 z4 "F"z8 |]');
  const e = withMeasure([]);
  e.measures[0].chords = [{ beat: 0, symbol: 'C' }];
  assert.equal(body(ScoreLib.scoreToAbc(e))[0], '[V:RH] "C"z16 |]');
  e.measures[0].chords.push({ beat: 3, symbol: 'G' });
  assert.equal(body(ScoreLib.scoreToAbc(e))[0], '[V:RH] "C"z8 z4 "G"z4 |]');
});

test('コード付きでも音符の対応表は音符の文字を指す', () => {
  const s = withMeasure([note('C', 4)]);
  s.measures[0].chords = [{ beat: 0, symbol: 'C' }];
  const { abc, map } = ScoreLib.scoreToAbcWithMap(s);
  const m = map.find((x) => x.id === 'x');
  assert.equal(abc.slice(m.start, m.end), 'C4');
});

test('対応表の at は小節の頭からの位置（表示用の休符も）', () => {
  const s = withMeasure([note('C', 4, '8')]);
  s.measures[0].chords = [{ beat: 3, symbol: 'G' }];
  const { map } = ScoreLib.scoreToAbcWithMap(s);
  assert.deepEqual(plain(map.filter((m) => m.staff === 'upper').map((m) => m.at)), [0, 2, 10, 12]);
});

test('印刷用の ABC は曲名・テンポの表示を外し、小節・歌詞・コードは残す', () => {
  const s = ScoreLib.createEmptyScore();
  s.title = 'かえるのうた';
  s.measures[0].upper = [note('C', 4, 'q', { lyrics: ['か'] }), note('D', 4, 'h', { dots: 1 })];
  s.measures[0].chords = [{ beat: 0, symbol: 'C' }];
  const abc = ScoreLib.scoreToPrintAbc(s);
  assert.doesNotMatch(abc, /^T:/m);
  assert.doesNotMatch(abc, /^Q:/m);
  assert.match(abc, /^M:4\/4$/m);
  assert.match(abc, /"C"C4/);
  assert.match(abc, /^w: か/m);
  assert.equal(abc, ScoreLib.scoreToAbc(s).split('\n').filter((l) => !/^[TQ]:/.test(l)).join('\n'));
});

test('1段の小節数を変えられる（スマホ表示は2小節）。初期値は今までと同じ', () => {
  const s = ScoreLib.createEmptyScore();
  s.measures.push({ upper: [], lower: [], chords: [] });
  const def = ScoreLib.scoreToAbcWithMap(s);
  assert.equal(def.abc, ScoreLib.scoreToAbcWithMap(s, { measuresPerLine: 4 }).abc);
  assert.equal((def.abc.match(/^\[V:RH\]/gm) || []).length, 2); // 5小節 → 4+1
  const two = ScoreLib.scoreToAbcWithMap(s, { measuresPerLine: 2 });
  assert.equal((two.abc.match(/^\[V:RH\]/gm) || []).length, 3); // 2+2+1
  assert.deepEqual(plain([...new Set(two.map.map((m) => m.measure))]), [0, 1, 2, 3, 4]);
});
