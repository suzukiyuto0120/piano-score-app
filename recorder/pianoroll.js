/**
 * 簡単なピアノロール（横＝秒、縦＝音の高さ）を Canvas に描く（ブラウザ専用）。
 */
import { midiToNoteName } from './lib/notes.js';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{label:string,color:string,notes:{midi:number,startSec:number,endSec:number,velocity:number}[]}[]} layers
 *   重ねて描く結果（エンジンごとに色を変える）
 */
export function drawPianoRoll(canvas, layers) {
  const all = layers.flatMap((l) => l.notes);
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  if (all.length === 0) {
    ctx.fillStyle = '#888';
    ctx.font = '14px sans-serif';
    ctx.fillText('まだ結果がありません', 12, 24);
    return;
  }

  const left = 44;
  const bottom = 20;
  const lo = Math.min(...all.map((n) => n.midi)) - 2;
  const hi = Math.max(...all.map((n) => n.midi)) + 2;
  const end = Math.max(...all.map((n) => n.endSec)) + 0.2;
  const rowH = (cssH - bottom) / (hi - lo + 1);
  const x = (sec) => left + (sec / end) * (cssW - left - 8);
  const y = (midi) => (hi - midi) * rowH;

  // 背景：黒鍵の行を薄く塗り、C の行に音名を書く
  ctx.font = '11px sans-serif';
  for (let m = lo; m <= hi; m++) {
    if ([1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12)) {
      ctx.fillStyle = '#f0f0f0';
      ctx.fillRect(left, y(m), cssW - left, rowH);
    }
    if (m % 12 === 0) {
      ctx.fillStyle = '#555';
      ctx.fillText(midiToNoteName(m), 4, y(m) + rowH - 1);
      ctx.strokeStyle = '#ddd';
      ctx.beginPath();
      ctx.moveTo(left, y(m) + rowH);
      ctx.lineTo(cssW, y(m) + rowH);
      ctx.stroke();
    }
  }
  // 時間の目盛り（1秒ごと）
  ctx.fillStyle = '#555';
  for (let s = 0; s <= end; s++) {
    ctx.fillText(s + '秒', x(s), cssH - 5);
    ctx.strokeStyle = '#e4e4e4';
    ctx.beginPath();
    ctx.moveTo(x(s), 0);
    ctx.lineTo(x(s), cssH - bottom);
    ctx.stroke();
  }
  // 音
  layers.forEach((layer, i) => {
    ctx.fillStyle = layer.color;
    ctx.globalAlpha = 0.65;
    const h = layers.length > 1 ? rowH / 2 : rowH;
    const off = layers.length > 1 ? i * h : 0;
    for (const n of layer.notes) {
      ctx.fillRect(x(n.startSec), y(n.midi) + off, Math.max(2, x(n.endSec) - x(n.startSec)), Math.max(1, h - 1));
    }
  });
  ctx.globalAlpha = 1;
}
