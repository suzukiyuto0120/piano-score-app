/**
 * 音声の変換（ブラウザ専用）。
 */

/**
 * AudioBuffer をモノラルにし、指定のサンプリングレートに変換する。
 * Basic Pitch は 22050Hz、Onsets and Frames は 16000Hz を使う。
 * @param {AudioBuffer} buffer
 * @param {number} sampleRate
 * @return {Promise<AudioBuffer>}
 */
export async function toMonoResampled(buffer, sampleRate) {
  const length = Math.max(1, Math.ceil(buffer.duration * sampleRate));
  const ctx = new OfflineAudioContext(1, length, sampleRate);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination); // 出力が1チャンネルなので、ここで左右が混ぜられる
  src.start();
  return ctx.startRendering();
}

/**
 * 録音データ（Blob）を AudioBuffer にする。
 * @param {Blob} blob
 * @return {Promise<AudioBuffer>}
 */
export async function decodeBlob(blob) {
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    ctx.close();
  }
}
