/**
 * 録音ページの画面制御。
 * 流れ: マイクの準備 → 録音（1小節のカウントイン＋目で見るメトロノーム） → 保存（IndexedDB）
 *       → 選んだエンジンで採譜 → ピアノロールで確認 → 楽譜アプリに送る（または JSON に保存）
 */
import { listMicrophones, openMicrophone } from './recorder.js';
import { decodeBlob } from './audio.js';
import * as storage from './storage.js';
import { drawPianoRoll } from './pianoroll.js';
import { buildRecordingResult, isAllowedReturnOrigin, resultFileName, readSettings, beatSec, applyCountIn, recordingFileName, countInFromFileName } from './lib/result.js';

const ENGINES = {
  'basic-pitch': { label: 'Basic Pitch', color: '#1f77b4', load: () => import('./engines/basic-pitch.js') },
  'onsets-and-frames': { label: 'Onsets and Frames', color: '#d62728', load: () => import('./engines/onsets-and-frames.js') },
};
const KEY_RECORDING = 'recording';
const KEY_COUNT_IN = 'countInSec';
const resultKey = (engineId) => 'result:' + engineId;
const MAX_SEC = 180; // 録音の最大長（カウントインの後）

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const engineId = ENGINES[params.get('engine')] ? params.get('engine') : 'onsets-and-frames';
const settings = readSettings(params);
const BEAT_SEC = beatSec(settings);
const COUNT_IN_SEC = BEAT_SEC * settings.beats;

let mic = null;
let recordingBlob = null;
let countInSec = 0; // 保存した録音のカウントインの長さ
let playerUrl = null;
let session = null;

function setStatus(el, text, isError = false) {
  el.textContent = text;
  el.classList.toggle('error', isError);
}

function setRecording(blob, countIn) {
  recordingBlob = blob;
  countInSec = countIn || 0;
  if (playerUrl) URL.revokeObjectURL(playerUrl);
  playerUrl = blob ? URL.createObjectURL(blob) : null;
  $('player').src = playerUrl || '';
  $('btn-transcribe').disabled = !blob;
  $('btn-save-audio').disabled = !blob;
}

const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
$('ios-note').hidden = !IS_IOS;

$('settings-text').textContent = `テンポ ♩=${settings.tempo}・${settings.beats}/${settings.beatType} 拍子で録音します（楽譜作成アプリの設定）。`;

// ---- 1. マイクの準備 ----
async function useMicrophone(deviceId) {
  if (mic) mic.close();
  mic = null;
  try {
    mic = await openMicrophone(deviceId, (level) => {
      $('meter-bar').style.width = Math.min(100, level * 100) + '%';
    });
  } catch (e) {
    console.error(e);
    setStatus($('mic-status'), IS_IOS
      ? 'マイクを使えませんでした。アドレス欄の「ぁあ」→「Web サイトの設定」→「マイク」を「許可」にするか、iPhone の「設定」→「Safari」→「マイク」を「許可」にして、ページを読み込み直してください。'
      : 'マイクを使えませんでした。ブラウザのアドレス欄の左のアイコンからマイクを「許可」にしてください。', true);
    $('btn-start').disabled = true;
    return;
  }
  const list = await listMicrophones();
  const select = $('mic-select');
  select.innerHTML = '';
  list.forEach((d, i) => {
    const o = document.createElement('option');
    o.value = d.deviceId;
    o.textContent = d.label || `マイク ${i + 1}`;
    select.appendChild(o);
  });
  if (mic.deviceId) select.value = mic.deviceId;
  $('mic-select-label').hidden = list.length < 2;
  $('btn-mic').textContent = '🎤 マイクを使っています';
  $('btn-mic').disabled = true;
  $('btn-start').disabled = false;
  setStatus($('mic-status'), 'マイクの準備ができました。');
}

$('btn-mic').addEventListener('click', () => useMicrophone(null));
$('mic-select').addEventListener('change', () => useMicrophone($('mic-select').value));

// ---- 2. 録音（カウントインと目で見るメトロノーム） ----
let clickCtx = null;

function clickSound(first) {
  if (!$('click-sound').checked) return;
  if (!clickCtx) clickCtx = new AudioContext();
  const osc = clickCtx.createOscillator();
  const gain = clickCtx.createGain();
  osc.frequency.value = first ? 1500 : 1000;
  gain.gain.setValueAtTime(0.3, clickCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, clickCtx.currentTime + 0.08);
  osc.connect(gain).connect(clickCtx.destination);
  osc.start();
  osc.stop(clickCtx.currentTime + 0.09);
}

/** 拍ごとの表示を更新する（カウントイン中は「1・2・3・4」、その後は録音中の拍）。 */
function showBeat(beatIndex) {
  const counting = beatIndex < settings.beats;
  const inBar = beatIndex % settings.beats;
  const light = $('beat-light');
  light.className = 'beat-light flash' + (counting ? ' count' : '') + (inBar === 0 ? ' first' : '');
  setTimeout(() => { light.className = 'beat-light'; }, Math.min(150, BEAT_SEC * 500));
  $('metronome').className = 'metronome ' + (counting ? 'counting' : 'recording');
  $('beat-text').innerHTML = counting
    ? `<b>${inBar + 1}</b>カウント中…まだ弾かないでください（${settings.beats} まで数えたら弾き始めます）`
    : `<b>${inBar + 1}</b>録音中（${Math.floor(beatIndex / settings.beats)} 小節目）`;
  clickSound(inBar === 0);
}

$('btn-start').addEventListener('click', () => {
  if (!mic) return;
  setStatus($('rec-status'), '');
  const rec = mic.record();
  const started = performance.now();
  let lastBeat = -1;
  session = { rec, started, raf: 0 };
  const loop = () => {
    const sec = (performance.now() - started) / 1000;
    const beat = Math.floor(sec / BEAT_SEC);
    if (beat !== lastBeat) { lastBeat = beat; showBeat(beat); }
    const after = sec - COUNT_IN_SEC;
    $('rec-time').textContent = (after < 0 ? 'カウント中' : after.toFixed(1) + ' 秒');
    if (after >= MAX_SEC) { stopRecording(true); return; }
    session.raf = requestAnimationFrame(loop);
  };
  loop();
  $('btn-start').disabled = true;
  $('btn-stop').disabled = false;
  $('btn-transcribe').disabled = true;
  $('mic-select').disabled = true;
});

async function stopRecording(tooLong) {
  if (!session) return;
  const s = session;
  session = null;
  cancelAnimationFrame(s.raf);
  $('btn-stop').disabled = true;
  const blob = await s.rec.stop();
  $('btn-start').disabled = false;
  $('mic-select').disabled = false;
  $('metronome').className = 'metronome';
  $('beat-text').textContent = '録音開始を押すと、1小節分カウントしてから録音が始まります';
  if ((performance.now() - s.started) / 1000 < COUNT_IN_SEC + 0.5) {
    setStatus($('rec-status'), 'カウントインの途中で止めたので、録音しませんでした。もう一度「録音開始」を押してください。', true);
    return;
  }
  setRecording(blob, COUNT_IN_SEC);
  // 新しい録音なので、前の採譜結果は消す
  await storage.save(KEY_RECORDING, blob);
  await storage.save(KEY_COUNT_IN, COUNT_IN_SEC);
  await Promise.all(Object.keys(ENGINES).map((id) => storage.remove(resultKey(id))));
  await showResult();
  await updateSendSection();
  setStatus($('rec-status'), (tooLong ? '3分たったので自動で止めました。' : '録音しました。') + '下の「採譜する」を押してください。');
}

$('btn-stop').addEventListener('click', () => stopRecording(false));

// 録音だけをファイルに保存する（あとでパソコンで採譜するため）。カウントインの秒数はファイル名に入れる
$('btn-save-audio').addEventListener('click', () => {
  if (!recordingBlob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(recordingBlob);
  a.download = recordingFileName(new Date(), countInSec, recordingBlob.type);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  setStatus($('rec-status'), `録音を保存しました（${a.download}）。パソコンの録音ページで「録音ファイルを読み込む」から採譜できます。`);
});

// 保存した録音を読み込む
$('audio-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const fromName = countInFromFileName(file.name);
  const countIn = fromName != null ? fromName : ($('audio-has-count').checked ? COUNT_IN_SEC : 0);
  try {
    await decodeBlob(file); // 読める形式か先に確かめる
  } catch (err) {
    console.error(err);
    setStatus($('rec-status'), 'この録音ファイルは読めませんでした。このページの「録音をファイルに保存」で作ったファイルを選んでください。', true);
    return;
  }
  setRecording(file, countIn);
  await storage.save(KEY_RECORDING, file);
  await storage.save(KEY_COUNT_IN, countIn);
  await Promise.all(Object.keys(ENGINES).map((id) => storage.remove(resultKey(id))));
  await showResult();
  await updateSendSection();
  setStatus($('rec-status'), `「${file.name}」を読み込みました（カウントイン ${countIn.toFixed(1)} 秒を除きます）。下の「採譜する」を押してください。`);
});

// ---- 3. 採譜 ----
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
    setStatus($('tr-status'), engine.label + ' を読み込んでいます…（初回は1分ほどかかることがあります）');
    const mod = await engine.load();
    await mod.load();
    setStatus($('tr-status'), engine.label + ' で採譜しています…');
    const buffer = await decodeBlob(recordingBlob);
    const notes = await mod.transcribe(buffer, (p) => { progress.value = p; });
    const sec = ((performance.now() - t0) / 1000).toFixed(1);
    await storage.save(resultKey(engineId), { notes, seconds: Number(sec), durationSec: buffer.duration });
    setStatus($('tr-status'), `採譜しました（${sec} 秒かかりました）。下で結果を確かめて、楽譜作成アプリに送ってください。`);
    await showResult();
    await updateSendSection();
  } catch (e) {
    console.error(e);
    // 英語のエラー文は画面に出さず、コンソールにだけ残す
    setStatus($('tr-status'), '採譜できませんでした。インターネットにつながっているか確かめて、ページを読み込み直してから、もう一度「採譜する」を押してください。', true);
  } finally {
    progress.hidden = true;
    $('btn-transcribe').disabled = !recordingBlob;
    $('btn-start').disabled = !mic;
  }
}

// ---- 4. 結果（カウントインの分を引いたもの） ----

/** いま選んでいるエンジンの結果から RecordingResult を作る。結果が無ければ null。 */
async function currentResult() {
  const saved = await storage.load(resultKey(engineId));
  if (!saved) return null;
  const countIn = countInSec > 0 ? Math.round(countInSec / BEAT_SEC) : 0;
  return buildRecordingResult({
    engine: engineId,
    notes: applyCountIn(saved.notes, countInSec),
    durationSec: (saved.durationSec || 0) - countInSec,
    params,
    countInBeats: countIn,
  });
}

async function showResult() {
  const result = await currentResult();
  const engine = ENGINES[engineId];
  if (!result) {
    $('result-text').textContent = '採譜すると、ここに音の並び（ピアノロール）が出ます。';
    drawPianoRoll($('roll'), []);
    return;
  }
  $('result-text').textContent = `${engine.label} の結果：${result.notes.length} 音（録音の長さ ${result.durationSec.toFixed(1)} 秒。カウントインの分は除いています）`;
  drawPianoRoll($('roll'), [{ label: engine.label, color: engine.color, notes: result.notes }]);
}

// ---- 起動時：前の録音と結果を読み出す ----
(async () => {
  try {
    const blob = await storage.load(KEY_RECORDING);
    if (blob) {
      setRecording(blob, (await storage.load(KEY_COUNT_IN)) || 0);
      setStatus($('rec-status'), '前の録音を読み込みました。新しく録音するか、そのまま採譜できます。');
    }
    await showResult();
    await updateSendSection();
  } catch (e) {
    console.error(e);
    setStatus($('rec-status'), 'ブラウザに保存した録音を読み出せませんでした。もう一度録音してください。', true);
  }
})();

// ---- 5. 楽譜アプリに送る ----
const returnOrigin = params.get('returnOrigin');
const canSend = () => Boolean(window.opener) && isAllowedReturnOrigin(returnOrigin);

async function updateSendSection() {
  const has = Boolean(await storage.load(resultKey(engineId)));
  $('btn-send').disabled = !has || !canSend();
  $('btn-save-json').disabled = !has;
  if (!canSend()) {
    setStatus($('send-status'), '楽譜作成アプリの「録音して入力」から開いたときだけ送れます。いまは「結果をファイルに保存」を使ってください。');
  } else if (!has) {
    setStatus($('send-status'), '採譜すると送れます。');
  } else {
    setStatus($('send-status'), '');
  }
}

$('btn-send').addEventListener('click', async () => {
  const result = await currentResult();
  if (!result || !canSend()) return;
  try {
    window.opener.postMessage(result, returnOrigin);
    setStatus($('send-status'), `楽譜アプリに送りました（${result.notes.length} 音）。このタブを閉じると、左隣の「楽譜作成アプリ」のタブに戻ります。`);
  } catch (e) {
    console.error(e);
    setStatus($('send-status'), '送れませんでした。「結果をファイルに保存」して、楽譜作成アプリの「録音結果のファイルを読み込む」で読み込んでください。', true);
  }
});

$('btn-save-json').addEventListener('click', async () => {
  const result = await currentResult();
  if (!result) return;
  const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = resultFileName(new Date());
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  setStatus($('send-status'), `保存しました（${a.download}）。楽譜作成アプリの「録音結果のファイルを読み込む」で選んでください。`);
});

// 動作確認用（開発者向け）：マイクを使わずに AudioBuffer を採譜にかける（カウントインなし）
window.__pianoRecorderDebug = {
  async useAudioBuffer(buffer, countIn = 0) {
    const wav = encodeWav(buffer);
    setRecording(wav, countIn);
    await storage.save(KEY_RECORDING, wav);
    await storage.save(KEY_COUNT_IN, countIn);
  },
  runTranscription,
  showBeat,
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
