// recorder/lib/notes.js のテスト。実行: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  midiToNoteName, fromBasicPitch, fromOnsetsAndFrames, toTableRows, groupByOnset, compareResults,
} from '../recorder/lib/notes.js';

test('MIDI 番号を音名にする', () => {
  assert.equal(midiToNoteName(60), 'C4');
  assert.equal(midiToNoteName(61), 'C#4');
  assert.equal(midiToNoteName(69), 'A4');
  assert.equal(midiToNoteName(21), 'A0');
  assert.equal(midiToNoteName(108), 'C8');
  assert.equal(midiToNoteName(59), 'B3');
});

test('Basic Pitch の出力を共通形にする（開始順・丸め・強さ 0〜1）', () => {
  const notes = fromBasicPitch([
    { pitchMidi: 64, startTimeSeconds: 0.5004, durationSeconds: 0.4, amplitude: 0.734 },
    { pitchMidi: 60, startTimeSeconds: 0.5, durationSeconds: 0.5, amplitude: 1.2 },
  ]);
  assert.deepEqual(notes, [
    { midi: 60, startSec: 0.5, endSec: 1, velocity: 1 },
    { midi: 64, startSec: 0.5, endSec: 0.9, velocity: 0.73 },
  ]);
});

test('Onsets and Frames の出力を共通形にする（velocity 0〜127 → 0〜1、startTime なしは 0）', () => {
  const notes = fromOnsetsAndFrames([
    { pitch: 67, endTime: 0.8, velocity: 127 },
    { pitch: 60, startTime: 1.0, endTime: 1.5 },
  ]);
  assert.deepEqual(notes, [
    { midi: 67, startSec: 0, endSec: 0.8, velocity: 1 },
    { midi: 60, startSec: 1, endSec: 1.5, velocity: 0.63 },
  ]);
});

test('表の行にする', () => {
  const rows = toTableRows([{ midi: 60, startSec: 0.512, endSec: 1.02, velocity: 0.8 }]);
  assert.deepEqual(rows, [{ startSec: '0.51', endSec: '1.02', name: 'C4', velocity: '0.80' }]);
});

test('ほぼ同時に始まる音を和音としてまとめる', () => {
  const groups = groupByOnset([
    { midi: 67, startSec: 0.52, endSec: 1, velocity: 0.5 },
    { midi: 60, startSec: 0.5, endSec: 1, velocity: 0.5 },
    { midi: 64, startSec: 0.54, endSec: 1, velocity: 0.5 },
    { midi: 62, startSec: 1.5, endSec: 2, velocity: 0.5 },
  ]);
  assert.deepEqual(groups, [
    { startSec: 0.5, names: ['C4', 'E4', 'G4'] },
    { startSec: 1.5, names: ['D4'] },
  ]);
});

test('2つの結果を時刻で並べて比べる', () => {
  const a = [
    { midi: 60, startSec: 0.5, endSec: 1, velocity: 1 },
    { midi: 64, startSec: 0.5, endSec: 1, velocity: 1 },
    { midi: 65, startSec: 2.0, endSec: 2.5, velocity: 1 },
  ];
  const b = [
    { midi: 60, startSec: 0.55, endSec: 1, velocity: 1 },
    { midi: 62, startSec: 1.2, endSec: 1.5, velocity: 1 },
  ];
  assert.deepEqual(compareResults(a, b), [
    { startSec: 0.5, a: 'C4 E4', b: 'C4' },
    { startSec: 1.2, a: '', b: 'D4' },
    { startSec: 2.0, a: 'F4', b: '' },
  ]);
});

test('空の結果どうしの比較は空', () => {
  assert.deepEqual(compareResults([], []), []);
});
