/**
 * 採譜結果を扱う純粋関数（ブラウザでも Node.js でも動く）。
 * 音の共通形: { midi, startSec, endSec, velocity }（CLAUDE.md の RecordingResult の notes と同じ形）
 */

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/**
 * MIDI 番号を音名にする（60 → "C4"）。
 * @param {number} midi
 * @return {string}
 */
export function midiToNoteName(midi) {
  const n = Math.round(midi);
  const octave = Math.floor(n / 12) - 1;
  return NOTE_NAMES[((n % 12) + 12) % 12] + octave;
}

/** 小数を指定の桁で丸める。 */
function round(value, digits) {
  const f = Math.pow(10, digits);
  return Math.round(value * f) / f;
}

/** 0〜1 の範囲に収める。 */
function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** 共通形の音を、開始時刻 → 音高の順に並べる（元の配列は変えない）。 */
export function sortNotes(notes) {
  return notes.slice().sort((a, b) => a.startSec - b.startSec || a.midi - b.midi);
}

/**
 * Basic Pitch の出力（noteFramesToTime の結果）を共通形にする。
 * @param {{pitchMidi:number,startTimeSeconds:number,durationSeconds:number,amplitude:number}[]} events
 */
export function fromBasicPitch(events) {
  return sortNotes(events.map((e) => ({
    midi: Math.round(e.pitchMidi),
    startSec: round(e.startTimeSeconds, 3),
    endSec: round(e.startTimeSeconds + e.durationSeconds, 3),
    velocity: round(clamp01(e.amplitude), 2),
  })));
}

/**
 * Onsets and Frames の出力（NoteSequence の notes）を共通形にする。velocity は 0〜127。
 * @param {{pitch:number,startTime?:number,endTime:number,velocity?:number}[]} seqNotes
 */
export function fromOnsetsAndFrames(seqNotes) {
  return sortNotes(seqNotes.map((n) => ({
    midi: Math.round(n.pitch),
    startSec: round(n.startTime || 0, 3),
    endSec: round(n.endTime, 3),
    velocity: round(clamp01((n.velocity == null ? 80 : n.velocity) / 127), 2),
  })));
}

/**
 * 表に出す行にする。
 * @return {{startSec:string,endSec:string,name:string,velocity:string}[]}
 */
export function toTableRows(notes) {
  return sortNotes(notes).map((n) => ({
    startSec: n.startSec.toFixed(2),
    endSec: n.endSec.toFixed(2),
    name: midiToNoteName(n.midi),
    velocity: n.velocity.toFixed(2),
  }));
}

/**
 * 始まりがほぼ同時（tolSec 以内）の音を1つのまとまりにし、音名の一覧にする。
 * 例: ドミソの和音 → [{ startSec: 0.5, names: ["C4","E4","G4"] }]
 */
export function groupByOnset(notes, tolSec = 0.06) {
  const groups = [];
  for (const n of sortNotes(notes)) {
    const last = groups[groups.length - 1];
    if (last && n.startSec - last.startSec <= tolSec) {
      last.midis.push(n.midi);
    } else {
      groups.push({ startSec: n.startSec, midis: [n.midi] });
    }
  }
  return groups.map((g) => ({
    startSec: g.startSec,
    names: Array.from(new Set(g.midis)).sort((a, b) => a - b).map(midiToNoteName),
  }));
}

/**
 * 2つのエンジンの結果を、まとまりごとに横に並べる（比較表用）。
 * 開始時刻が tolSec 以内のまとまり同士を同じ行にする。
 * @return {{startSec:number, a:string, b:string}[]}
 */
export function compareResults(notesA, notesB, tolSec = 0.15) {
  const ga = groupByOnset(notesA);
  const gb = groupByOnset(notesB);
  const rows = [];
  let i = 0;
  let j = 0;
  while (i < ga.length || j < gb.length) {
    const a = ga[i];
    const b = gb[j];
    if (a && b && Math.abs(a.startSec - b.startSec) <= tolSec) {
      rows.push({ startSec: Math.min(a.startSec, b.startSec), a: a.names.join(' '), b: b.names.join(' ') });
      i++;
      j++;
    } else if (a && (!b || a.startSec < b.startSec)) {
      rows.push({ startSec: a.startSec, a: a.names.join(' '), b: '' });
      i++;
    } else {
      rows.push({ startSec: b.startSec, a: '', b: b.names.join(' ') });
      j++;
    }
  }
  return rows;
}
