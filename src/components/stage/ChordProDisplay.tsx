import { parseChordPro } from "../../utils/chordpro";

export function ChordProDisplay({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`chordpro-display ${className}`}>
      {parseChordPro(text).map((line, index) => line.kind === "section" ? (
        line.label ? <h3 className="chordpro-section" key={`${index}-${line.label}`}>{line.label}</h3> : null
      ) : (
        <div className={`chordpro-line${line.lyric ? "" : " is-blank"}`} key={index}>
          <span className="chordpro-lyric">{line.lyric || "\u00a0"}</span>
          {line.chords.map(({ chord, position }, chordIndex) => (
            <span
              className="chordpro-chord"
              key={`${index}-${chordIndex}-${position}`}
              style={{ left: `${position}ch` }}
            >{chord}</span>
          ))}
        </div>
      ))}
    </div>
  );
}
