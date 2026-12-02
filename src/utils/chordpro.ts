const SHARP_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NOTES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const NOTE_INDEX: Record<string, number> = {
  C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4,
  "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9,
  "A#": 10, Bb: 10, B: 11, Cb: 11,
};
const CHORD_PATTERN = /^([A-G](?:#|b)?)(.*)$/;
const CHORD_SUFFIX_PATTERN = /^(?:(?:m|min|maj|M|dim|aug|sus|add|ø|º|°|\+|-)?\d*(?:(?:m|min|maj|M|dim|aug|sus|add|b|#|no)\d*|\((?:add|no|b|#)?\d+\))*)?(?:\/(?:[A-G](?:#|b)?|\d+))?$/i;

function shiftNote(note: string, semitones: number, preferFlats = false): string {
  const index = NOTE_INDEX[note];
  if (index === undefined) return note;
  return (preferFlats ? FLAT_NOTES : SHARP_NOTES)[(index + semitones % 12 + 12) % 12];
}

export function isChord(value: string): boolean {
  const match = value.match(CHORD_PATTERN);
  return Boolean(match && CHORD_SUFFIX_PATTERN.test(match[2]));
}

export function transposeChord(chord: string, semitones: number): string {
  if (!Number.isFinite(semitones) || semitones % 1 !== 0 || !isChord(chord)) return chord;
  const match = chord.match(CHORD_PATTERN);
  if (!match) return chord;
  const preferFlats = /b/.test(match[1]);
  const suffix = match[2].replace(/\/([A-G](?:#|b)?)$/, (_bass, note: string) =>
    `/${shiftNote(note, semitones, preferFlats)}`
  );
  return `${shiftNote(match[1], semitones, preferFlats)}${suffix}`;
}

export function transposeChordPro(text: string, semitones: number): string {
  if (!Number.isFinite(semitones) || semitones % 1 !== 0 || semitones === 0) return text;
  return text.replace(/\[([^\]]+)\]/g, (token, content: string) =>
    isChord(content.trim()) ? `[${transposeChord(content.trim(), semitones)}]` : token
  );
}

export interface ChordProLine {
  kind: "line" | "section";
  label?: string;
  lyric: string;
  chords: Array<{ chord: string; position: number }>;
}

export function parseChordPro(text: string): ChordProLine[] {
  const output: ChordProLine[] = [];
  let inChorus = false;
  for (const sourceLine of text.split(/\r?\n/)) {
    const trimmed = sourceLine.trim();
    const directive = trimmed.match(/^\{(soc|eoc|start_of_chorus|end_of_chorus)\}$/i);
    if (directive) {
      inChorus = /^(soc|start_of_chorus)$/i.test(directive[1]);
      output.push({ kind: "section", label: inChorus ? "Refrão" : "", lyric: "", chords: [] });
      continue;
    }
    const metadata = trimmed.match(/^\{(?:title|subtitle|artist|key|tempo|comment):\s*(.*?)\}$/i);
    if (metadata) {
      if (/^(?:comment|subtitle)$/i.test(trimmed.slice(1).split(":")[0])) {
        output.push({ kind: "section", label: metadata[1], lyric: "", chords: [] });
      }
      continue;
    }
    if (!trimmed) {
      output.push({ kind: "line", lyric: "", chords: [] });
      continue;
    }
    if (/^\[(?:refr[aã]o|intro|ponte|final|interl[uú]dio|estrofe)(?:\s*\d*)?\]$/i.test(trimmed)) {
      const label = trimmed.slice(1, -1);
      output.push({ kind: "section", label: label[0].toLocaleUpperCase("pt-BR") + label.slice(1), lyric: "", chords: [] });
      continue;
    }
    const chords: ChordProLine["chords"] = [];
    let lyric = "";
    for (let index = 0; index < sourceLine.length;) {
      if (sourceLine[index] === "[") {
        const close = sourceLine.indexOf("]", index + 1);
        const content = close >= 0 ? sourceLine.slice(index + 1, close) : "";
        if (close >= 0 && isChord(content.trim())) {
          chords.push({ chord: content.trim(), position: lyric.length });
          index = close + 1;
          continue;
        }
      }
      lyric += sourceLine[index];
      index += 1;
    }
    output.push({ kind: "line", lyric, chords, ...(inChorus ? { label: "Refrão" } : {}) });
  }
  return output;
}

export function transposeKey(key: string, semitones: number): string {
  if (!key || !Number.isFinite(semitones) || semitones % 1 !== 0) return key || "—";
  const match = key.match(/^([A-G](?:#|b)?)(.*)$/);
  return match && NOTE_INDEX[match[1]] !== undefined
    ? `${shiftNote(match[1], semitones, /b/.test(match[1]))}${match[2]}`
    : key;
}
