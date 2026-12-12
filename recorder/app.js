/**
 * 録音ページ（試作A）の画面制御。
 * 流れ: 録音 → 保存（IndexedDB） → 選んだエンジンで採譜 → 結果を保存 → 2エンジンの結果を並べて表示
 */
import { startRecording } from './recorder.js';
import { decodeBlob } from './audio.js';
import * as storage from './storage.js';
import { toTableRows, compareResults } from './lib/notes.js';
import { drawPianoRoll } from './pianoroll.js';

const ENGINES = {
  'basic-pitch': { label: 'Basic Pitch', color: '#1f77b4', load: () => import('./engines/basic-pitch.js') },
  'onsets-and-frames': { label: 'Onsets and Frames', color: '#d62728', load: () => import('./engines/onsets-and-frames.js') },
};
const KEY_RECORDING = 'recording';
const resultKey = (engineId) => 'result:' + engineId;

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const engineId = ENGINES[params.get('engine')] ? params.get('engine') : 'onsets-and-frames';

let recordingBlob = null;
let playerUrl = null;
let session = null;

function setStatus(el, text, isError = false) {
  el.textContent = text;
  el.classList.toggle('error', isError);
}

function setRecording(blob) {
  recordingBlob = blob;
  if (playerUrl) URL.revokeObjectURL(playerUrl);
  playerUrl = blob ? URL.createObjectURL(blob) : null;
  $('player').src = playerUrl || '';
  $('btn-transcribe').disabled = !blob;
}

// ---- 1. 録音 ----
$('btn-start').addEventListener('click', async () => {
  setStatus($('rec-status'), '');
  try {
    session = await startRecording((level) => {
      $('meter-bar').style.width = Math.min(100, level * 100) + '%';
    });
  } catch (e) {
    console.error(e);
    setStatus($('rec-status'), 'マイクを使えませんでした。ブラウザのアドレス欄の左のアイコンからマイクを「許可」にしてください。', true);
    return;
  }
  const started = performance.now();
  const timer = setInterval(() => {
    $('rec-time').textContent = ((performance.now() - started) / 1000).toFixed(1) + ' 秒';
  }, 100);
  session.timer = timer;
  $('btn-start').disabled = true;
  $('btn-stop').disabled = false;
  $('btn-transcribe').disabled = true;
  setStatus($('rec-status'), '録音中です。弾き終わったら「停止」を押してください。');
});

$('btn-stop').addEventListener('click', async () => {
  $('btn-stop').disabled = true;
  clearInterval(session.timer);
  const blob = await session.stop();
  session = null;
  $('btn-start').disabled = false;
  setRecording(blob);
  // 新しい録音なので、前の採譜結果は消す
  await storage.save(KEY_RECORDING, blob);
  await Promise.all(Object.keys(ENGINES).map((id) => storage.remove(resultKey(id))));
  await showResults();
  setStatus($('rec-status'), '録音しました。下の「採譜する」を押してください。');
});

// ---- 2. 採譜 ----
$('engine').value = engineId;
$('engine').addEventListener('change', () => {
  // TensorFlow.js の版が違う2つのエンジンを同じページに読み込まないよう、ページを読み込み直す
  const url = new URL(location.href);
  url.searchParams.set('engine', $('engine').value);
  location.href = url.toString();
});

$('btn-transcribe').addEventListener('click', () => runTranscription());

async function runTranscription() {
  if (!recordingBlob) return;
  const engine = ENGINES[engineId];
  const progress = $('progress');
  $('btn-transcribe').disabled = true;
  $('btn-start').disabled = true;
  progress.hidden = false;
  progress.value = 0;
  const t0 = performance.now();
  try {
    setStatus($('tr-status'), engine.label + ' を読み込んでいます…（初回は時間がかかります）');
    const mod = await engine.load();
    await mod.load();
    setStatus($('tr-status'), engine.label + ' で採譜しています…');
    const buffer = await decodeBlob(recordingBlob);
    const notes = await mod.transcribe(buffer, (p) => { progress.value = p; });
    const sec = ((performance.now() - t0) / 1000).toFixed(1);
    await storage.save(resultKey(engineId), { notes, seconds: Number(sec) });
    setStatus($('tr-status'), `${engine.label} で採譜しました（${notes.length} 音、${sec} 秒）。もう一方のエンジンに切り替えると見比べられます。`);
    await showResults();
  } catch (e) {
    console.error(e);
    setStatus($('tr-status'), '採譜に失敗しました: ' + (e && e.message ? e.message : e), true);
  } finally {
    progress.hidden = true;
    $('btn-transcribe').disabled = !recordingBlob;
    $('btn-start').disabled = false;
  }
}

// ---- 3. 結果 ----
function fillTable(tbody, rows, cols) {
  tbody.innerHTML = '';
  for (const r of rows) {
    const tr = document.createElement('tr');
    for (const c of cols) {
      const td = document.createElement('td');
      td.textContent = r[c];
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}

async function showResults() {
  const results = {};
  for (const id of Object.keys(ENGINES)) {
    results[id] = (await storage.load(resultKey(id))) || null;
    const notes = results[id] ? results[id].notes : [];
    fillTable(document.querySelector(`#table-${id} tbody`), toTableRows(notes), ['startSec', 'endSec', 'name', 'velocity']);
    $('count-' + id).textContent = results[id] ? `（${notes.length} 音、${results[id].seconds} 秒かかった）` : '（未実行）';
  }
  const a = results['basic-pitch'] ? results['basic-pitch'].notes : [];
  const b = results['onsets-and-frames'] ? results['onsets-and-frames'].notes : [];
  const rows = compareResults(a, b).map((r) => ({ ...r, startSec: r.startSec.toFixed(2) }));
  fillTable(document.querySelector('#compare tbody'), rows, ['startSec', 'a', 'b']);
  drawPianoRoll($('roll'), Object.entries(ENGINES)
    .filter(([id]) => results[id])
    .map(([id, e]) => ({ label: e.label, color: e.color, notes: results[id].notes })));
}

// ---- 起動時：前の録音と結果を読み出す ----
(async () => {
  try {
    const blob = await storage.load(KEY_RECORDING);
    if (blob) {
      setRecording(blob);
      setStatus($('rec-status'), '前の録音を読み込みました。新しく録音するか、そのまま採譜できます。');
    }
    await showResults();
  } catch (e) {
    console.error(e);
    setStatus($('rec-status'), 'ブラウザに保存した録音を読み出せませんでした。もう一度録音してください。', true);
  }
})();

// 動作確認用（開発者向け）：マイクを使わずに AudioBuffer を採譜にかける
window.__pianoRecorderDebug = {
  async useAudioBuffer(buffer) {
    const wav = encodeWav(buffer);
    setRecording(wav);
    await storage.save(KEY_RECORDING, wav);
  },
  runTranscription,
};

/** AudioBuffer を WAV の Blob にする（動作確認用）。 */
function encodeWav(buffer) {
  const ch = buffer.getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + ch.length * 2));
  const w = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); view.setUint32(4, 36 + ch.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); w(36, 'data'); view.setUint32(40, ch.length * 2, true);
  ch.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Blob([view], { type: 'audio/wav' });
}
