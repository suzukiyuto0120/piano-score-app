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

/**
 * RecordingResult を作る。
 * @param {{engine:string, notes:object[], durationSec:number, params:URLSearchParams}} p
 */
export function buildRecordingResult({ engine, notes, durationSec, params }) {
  return {
    type: RESULT_TYPE,
    version: 1,
    engine,
    mode: 'chord',
    settings: {
      tempo: numParam(params, 'tempo', 100, 40, 208),
      beats: numParam(params, 'beats', 4, 1, 12),
      beatType: numParam(params, 'beatType', 4, 2, 16),
      countInBeats: 0, // カウントインはまだ作っていない（ステップ8で作る）
    },
    durationSec: Math.round(durationSec * 1000) / 1000,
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
