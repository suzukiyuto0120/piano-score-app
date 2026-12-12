/**
 * マイクの準備・音量メーター・録音（ブラウザ専用）。
 */

/** 使えるマイクの一覧（許可を取った後でないと名前が出ない）。 */
export async function listMicrophones() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'audioinput');
}

/**
 * マイクを開き、音量メーターを動かし続ける。録音はまだ始めない。
 * ピアノの音をそのまま取るため、エコー除去・ノイズ抑制・自動音量調整はオフにする。
 * @param {string|null} deviceId 使うマイク（null なら標準のマイク）
 * @param {(level:number)=>void} onLevel 音量（0〜1）を受け取る関数
 * @return {Promise<{deviceId:string|null, record:()=>{stop:()=>Promise<Blob>}, close:()=>void}>}
 */
export async function openMicrophone(deviceId, onLevel) {
  const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
  if (deviceId) audio.deviceId = { exact: deviceId };
  const stream = await navigator.mediaDevices.getUserMedia({ audio });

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

  const track = stream.getAudioTracks()[0];
  return {
    deviceId: (track && track.getSettings().deviceId) || deviceId || null,
    /** 録音を始める。stop() で録音データ（Blob）を返す。 */
    record() {
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.start();
      return {
        stop() {
          return new Promise((resolve) => {
            recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
            recorder.stop();
          });
        },
      };
    },
    close() {
      cancelAnimationFrame(raf);
      onLevel(0);
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
    },
  };
}
