/**
 * 採譜エンジン2: Google Magenta の Onsets and Frames（Apache-2.0）。16kHz モノラルを入力する。
 * Magenta.js は TensorFlow.js 2 系（グローバルの tf）を使うので、Basic Pitch と同じページでは読み込まない。
 */
import { toMonoResampled } from '../audio.js';
import { fromOnsetsAndFrames } from '../lib/notes.js';

const TF_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@2.7.0/dist/tf.min.js';
const MAGENTA_URL = 'https://cdn.jsdelivr.net/npm/@magenta/music@1.23.1/es6/transcription.js';
const CHECKPOINT_URL = 'https://storage.googleapis.com/magentadata/js/checkpoints/transcription/onsets_frames_uni';

export const id = 'onsets-and-frames';
export const label = 'Onsets and Frames（Google Magenta）';

let model = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('読み込みに失敗しました: ' + src));
    document.head.appendChild(s);
  });
}

/** ライブラリとモデルを読み込む。 */
export async function load() {
  if (model) return;
  if (!window.tf) await loadScript(TF_URL);
  if (!window.transcription) await loadScript(MAGENTA_URL);
  model = new window.transcription.OnsetsAndFrames(CHECKPOINT_URL);
  await model.initialize();
}

/**
 * 採譜する。
 * @param {AudioBuffer} buffer 録音（何Hzでもよい）
 * @param {(percent:number)=>void} onProgress 0〜100（このエンジンは途中経過を出さないので、始まりと終わりだけ）
 */
export async function transcribe(buffer, onProgress) {
  await load();
  onProgress(10);
  const audio = await toMonoResampled(buffer, 16000);
  const seq = await model.transcribeFromAudioBuffer(audio);
  onProgress(100);
  return fromOnsetsAndFrames(seq.notes || []);
}
