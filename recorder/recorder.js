/**
 * マイク録音と音量メーター（ブラウザ専用）。
 */

/**
 * 録音を始める。
 * ピアノの音をそのまま取るため、エコー除去・ノイズ抑制・自動音量調整はオフにする。
 * @param {(level:number)=>void} onLevel 音量（0〜1）を受け取る関数。画面のメーター用
 * @return {Promise<{stop:()=>Promise<Blob>}>}
 */
export async function startRecording(onLevel) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });

  // 音量メーター
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  let raf = 0;
  const tick = () => {
    analyser.getFloatTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    onLevel(peak);
    raf = requestAnimationFrame(tick);
  };
  tick();

  // 録音
  const recorder = new MediaRecorder(stream);
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
  recorder.start();

  return {
    stop() {
      return new Promise((resolve) => {
        recorder.onstop = () => {
          cancelAnimationFrame(raf);
          onLevel(0);
          stream.getTracks().forEach((t) => t.stop());
          ctx.close();
          resolve(new Blob(chunks, { type: recorder.mimeType }));
        };
        recorder.stop();
      });
    },
  };
}
