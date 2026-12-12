// 保存・一覧（gas/lib_store.html と gas/Code.js の純粋な部分）のテスト。実行: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { readGasHtml, loadGasLibs } from './helpers/gas.mjs';

const { ScoreLib, StoreLib: S } = loadGasLibs(['lib_score', 'lib_store'], ['ScoreLib', 'StoreLib']);
const plain = (o) => JSON.parse(JSON.stringify(o));

// Code.js は GAS のサービスを使う関数もあるが、読み込むだけなら動く（呼ばない）
const server = {};
vm.runInNewContext(fs.readFileSync(new URL('../gas/Code.js', import.meta.url), 'utf8') +
  '\nthis.f = { scoreFileName, titleFromFileName, canOverwrite };', server);
const C = server.f;

test('ファイル名（記号は全角、空なら無題）と曲名に戻す', () => {
  assert.equal(C.scoreFileName('かえるのうた'), 'かえるのうた.score.json');
  assert.equal(C.scoreFileName('かえる/の歌'), 'かえる／の歌.score.json');
  assert.equal(C.scoreFileName('a:b?'), 'a：b？.score.json');
  assert.equal(C.scoreFileName('  '), '無題.score.json');
  assert.equal(C.titleFromFileName('かえる／の歌.score.json'), 'かえる／の歌');
  assert.equal(C.titleFromFileName('memo.txt'), 'memo.txt');
});

test('上書きしてよいか（読み込み後に他の人が保存していたらだめ）', () => {
  assert.equal(C.canOverwrite('2026-12-13T21:00:00.000+09:00', '2026-12-13T21:00:00.000+09:00', false), true);
  assert.equal(C.canOverwrite('2026-12-13T21:05:00.000+09:00', '2026-12-13T21:00:00.000+09:00', false), false);
  assert.equal(C.canOverwrite('2026-12-13T21:05:00.000+09:00', '2026-12-13T21:00:00.000+09:00', true), true);
  assert.equal(C.canOverwrite(undefined, null, false), true);
});

test('検索（全角半角・大文字小文字・カタカナひらがなの違いは無視）', () => {
  assert.equal(S.matchTitle('カエルのうた', 'かえる'), true);
  assert.equal(S.matchTitle('ｶｴﾙの歌', 'かえる'), true);
  assert.equal(S.matchTitle('ABC Song', 'abc'), true);
  assert.equal(S.matchTitle('ＡＢＣ', 'abc'), true);
  assert.equal(S.matchTitle('きらきら星', 'かえる'), false);
  assert.equal(S.matchTitle('なんでも', '  '), true);
});

test('一覧は新しい順に並び、検索で絞れる', () => {
  const items = [
    { id: 'a', title: 'かえるのうた', updatedAt: '2026-12-10T10:00:00.000Z' },
    { id: 'b', title: 'きらきら星', updatedAt: '2026-12-12T10:00:00.000Z' },
    { id: 'c', title: 'カエルの合唱', updatedAt: '2026-12-11T10:00:00.000Z' },
  ];
  assert.deepEqual(plain(S.filterList(items, '').map((i) => i.id)), ['b', 'c', 'a']);
  assert.deepEqual(plain(S.filterList(items, 'かえる').map((i) => i.id)), ['c', 'a']);
  assert.equal(items[0].id, 'a'); // 元は変えない
});

test('日時は日本時間で表示する', () => {
  assert.equal(S.formatDateTime('2026-12-13T12:30:00.000Z'), '2026/12/13 21:30');
  assert.equal(S.formatDateTime('2026-12-13T21:30:00.000+09:00'), '2026/12/13 21:30');
  assert.equal(S.formatDateTime('2026-12-13T16:05:00Z'), '2026/12/14 01:05');
  assert.equal(S.formatTime('2026-12-13T12:30:00.000Z'), '21:30');
  assert.equal(S.formatDateTime(''), '');
  assert.equal(S.formatDateTime('abc'), '');
});

test('別名の初期値', () => {
  assert.equal(S.nextTitle('かえるのうた'), 'かえるのうた（2）');
  assert.equal(S.nextTitle('かえるのうた（2）'), 'かえるのうた（3）');
  assert.equal(S.nextTitle(''), '無題（2）');
});

test('保存したかどうかは中身だけで比べる', () => {
  const a = ScoreLib.createEmptyScore();
  const b = { ...plain(a), id: 'x', updatedAt: '2026-12-13T21:00:00.000+09:00', updatedBy: 'someone' };
  assert.equal(S.contentKey(a), S.contentKey(b));
  b.measures[0].upper.push({ id: 'e1', type: 'rest', duration: 'q', dots: 0 });
  assert.notEqual(S.contentKey(a), S.contentKey(b));
});

test('読み込んだ楽譜の形を確かめる', () => {
  const ok = plain(ScoreLib.createEmptyScore());
  ok.measures[0].upper.push({ id: 'e1', type: 'note', duration: 'q', dots: 0, pitches: [{ step: 'C', alter: 0, octave: 4, accidental: null }], tieToNext: false });
  delete ok.measures[1].chords;
  const r = S.checkLoadedScore(ok);
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(plain(r.score.measures[1].chords), []);
  assert.match(S.checkLoadedScore(null).reason, /楽譜のデータ/);
  assert.match(S.checkLoadedScore({ ...ok, version: 2 }).reason, /新しい版/);
  assert.match(S.checkLoadedScore({ ...ok, measures: [] }).reason, /小節がありません/);
  assert.match(S.checkLoadedScore({ ...ok, settings: { tempo: 100 } }).reason, /設定/);
  const bad = plain(ok);
  bad.measures[0].upper[0].duration = 'x';
  assert.match(S.checkLoadedScore(bad).reason, /1小節目の音符/);
});

test('GAS で壊れないよう script 要素1つで囲んである', () => {
  const html = readGasHtml('lib_store').trim();
  assert.ok(html.startsWith('<script>') && html.endsWith('</script>'));
});
