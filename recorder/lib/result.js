/**
 * 録音結果（RecordingResult）を作る純粋関数（ブラウザでも Node.js でも動く）。
 * 形は CLAUDE.md の「録音結果の形式（RecordingResult）」に合わせる。
 */

export const RESULT_TYPE = 'piano-score-app/recording-result';

/** URL パラメータの数値を読む。無いか範囲外なら初期値。 */
function numParam(params, name, fallback, min, max) {
  const v = Number(params.get(name));
  return params.has(name) && Number.isFinite(v) && v >= min && v <= max ? v : fallback;
}

/** 楽譜のテンポ・拍子（URL パラメータ。無いか範囲外なら初期値）。 */
export function readSettings(params) {
  return {
    tempo: numParam(params, 'tempo', 100, 40, 208),
    beats: numParam(params, 'beats', 4, 1, 12),
    beatType: numParam(params, 'beatType', 4, 2, 16),
  };
}

/** 1拍の秒数（拍子の下の数の音符1つ。テンポは4分音符の数）。 */
export function beatSec(settings) {
  return (60 / settings.tempo) * (4 / settings.beatType);
}

/**
 * カウントインの分だけ時間を前にずらす（カウントインの終わりが 0 秒）。
 * カウントイン中に始まった音は捨てる。ただし 0 秒の直前 tolerance 秒以内は、0 秒ちょうどに弾いたものとして 0 にそろえる。
 */
export function applyCountIn(notes, countInSec, tolerance = 0.1) {
  const out = [];
  for (const n of notes) {
    let start = n.startSec - countInSec;
    const end = n.endSec - countInSec;
    if (start < -tolerance || end <= 0) continue;
    if (start < 0) start = 0;
    out.push({ ...n, startSec: Math.round(start * 1000) / 1000, endSec: Math.round(end * 1000) / 1000 });
  }
  return out;
}

/**
 * RecordingResult を作る。
 * @param {{engine:string, notes:object[], durationSec:number, params:URLSearchParams, countInBeats?:number}} p
 *   notes と durationSec は、カウントインの分を引いた後のもの
 */
export function buildRecordingResult({ engine, notes, durationSec, params, countInBeats = 0 }) {
  return {
    type: RESULT_TYPE,
    version: 1,
    engine,
    mode: 'chord',
    settings: { ...readSettings(params), countInBeats },
    durationSec: Math.round(Math.max(0, durationSec) * 1000) / 1000,
    notes: notes.map((n) => ({ midi: n.midi, startSec: n.startSec, endSec: n.endSec, velocity: n.velocity })),
  };
}

/**
 * 結果を送ってよい相手（GAS の画面）のオリジンかを確かめる。
 * GAS の Web アプリの画面は https://<英数字とハイフン>-script.googleusercontent.com で動く。
 * http://localhost:<番号> は開発中の確認用。
 */
export function isAllowedReturnOrigin(origin) {
  if (typeof origin !== 'string') return false;
  return /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(origin)
    || /^http:\/\/localhost:\d{2,5}$/.test(origin);
}

/** JSON ファイルの名前（例: 録音結果_20261213-0115.json）。 */
export function resultFileName(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `録音結果_${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}.json`;
}

/** 録音の形式（MIME タイプ）に合う拡張子。iPhone の Safari は mp4（m4a）、Chrome は webm。 */
export function audioExtension(mimeType) {
  const t = String(mimeType || '').toLowerCase();
  if (t.includes('mp4') || t.includes('aac') || t.includes('m4a')) return 'm4a';
  if (t.includes('ogg')) return 'ogg';
  if (t.includes('wav')) return 'wav';
  return 'webm';
}

/**
 * 録音を保存するファイル名。カウントインの秒数を名前に入れて、あとで PC で読み込んだときに使う。
 * 例: 録音_20261213-0105_カウント2.4秒.m4a
 */
export function recordingFileName(date, countInSec, mimeType) {
  const p = (n) => String(n).padStart(2, '0');
  const sec = Math.round((countInSec || 0) * 100) / 100;
  return `録音_${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}` +
    `_カウント${sec}秒.${audioExtension(mimeType)}`;
}

/** ファイル名からカウントインの秒数を読む。書いていなければ null。 */
export function countInFromFileName(name) {
  const m = /_カウント(\d+(?:\.\d+)?)秒\./.exec(String(name || ''));
  return m ? Number(m[1]) : null;
}
