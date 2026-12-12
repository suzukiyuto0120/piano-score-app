/**
 * 採譜エンジン1: Spotify の Basic Pitch（Apache-2.0）。22050Hz モノラルを入力する。
 * TensorFlow.js 3 系を使うので、Onsets and Frames と同じページでは読み込まない。
 */
import { toMonoResampled } from '../audio.js';
import { fromBasicPitch } from '../lib/notes.js';

const VERSION = '1.0.1';
const LIB_URL = `https://cdn.jsdelivr.net/npm/@spotify/basic-pitch@${VERSION}/+esm`;
const MODEL_URL = `https://cdn.jsdelivr.net/npm/@spotify/basic-pitch@${VERSION}/model/model.json`;

export const id = 'basic-pitch';
export const label = 'Basic Pitch（Spotify）';

let lib = null;
let model = null;

/** ライブラリとモデルを読み込む。 */
export async function load() {
  if (model) return;
  lib = await import(LIB_URL);
  model = new lib.BasicPitch(MODEL_URL);
  await model.model; // モデルの読み込みを待つ
}

/**
 * 採譜する。
 * @param {AudioBuffer} buffer 録音（何Hzでもよい）
 * @param {(percent:number)=>void} onProgress 0〜100
 * @return {Promise<{midi:number,startSec:number,endSec:number,velocity:number}[]>}
 */
export async function transcribe(buffer, onProgress) {
  await load();
  const audio = await toMonoResampled(buffer, 22050);
  const frames = [];
  const onsets = [];
  const contours = [];
  await model.evaluateModel(
    audio,
    (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); },
    (p) => onProgress(Math.round(p * 100)),
  );
  // しきい値は Basic Pitch の標準に近い値（onset 0.5、frame 0.3、最短 11 フレーム ≒ 0.13 秒）
  const events = lib.noteFramesToTime(
    lib.addPitchBendsToNoteEvents(contours, lib.outputToNotesPoly(frames, onsets, 0.5, 0.3, 11)),
  );
  return fromBasicPitch(events);
}
