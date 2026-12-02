import { useEffect, useRef, useState } from "react";
import { ChordProDisplay } from "./ChordProDisplay";
import { transposeChordPro, transposeKey } from "../../utils/chordpro";

interface StageModeViewProps {
  title: string;
  chordPro: string;
  originalKey: string;
  onClose: () => void;
  initialSemitones?: number;
  previousLabel?: string;
  nextLabel?: string;
  onPrevious?: () => void;
  onNext?: () => void;
  showSequenceNavigation?: boolean;
}

export function StageModeView({
  title,
  chordPro,
  originalKey,
  onClose,
  initialSemitones = 0,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
  showSequenceNavigation = false,
}: StageModeViewProps) {
  const [semitones, setSemitones] = useState(initialSemitones);
  const [fontSize, setFontSize] = useState(30);
  const [speed, setSpeed] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (speed <= 0) return undefined;
    const interval = window.setInterval(() => {
      contentRef.current?.scrollBy({ top: speed * 0.7, behavior: "auto" });
    }, 20);
    return () => window.clearInterval(interval);
  }, [speed]);

  const transposed = transposeChordPro(chordPro, semitones);
  return (
    <section className="stage-mode" role="dialog" aria-modal="true" aria-label={`Modo palco: ${title}`}>
      <header className="stage-toolbar">
        <div className="stage-song-title">
          <span>Modo Palco</span>
          <strong>{title}</strong>
        </div>
        <div className="stage-controls">
          <div className="stage-transpose" aria-label="Transposição">
            <button type="button" onClick={() => setSemitones((value) => value - 1)} aria-label="Baixar um semitom">−1</button>
            <output>{transposeKey(originalKey, semitones)}</output>
            <button type="button" onClick={() => setSemitones((value) => value + 1)} aria-label="Subir um semitom">+1</button>
          </div>
          <button type="button" onClick={() => setFontSize((value) => Math.max(20, value - 2))} aria-label="Diminuir fonte">A−</button>
          <button type="button" onClick={() => setFontSize((value) => Math.min(56, value + 2))} aria-label="Aumentar fonte">A+</button>
          <label className="stage-speed">
            <span>Auto-scroll</span>
            <input type="range" min="0" max="4" step="0.5" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} />
          </label>
          <button className="stage-close" type="button" onClick={onClose}>Fechar ×</button>
        </div>
      </header>
      <div className="stage-content" ref={contentRef} style={{ fontSize: `${fontSize}px` }}>
        <ChordProDisplay text={transposed} className="stage-chords" />
      </div>
      {(showSequenceNavigation || onPrevious || onNext) && (
        <nav className="stage-sequence-nav" aria-label="Navegação do cronograma">
          <button type="button" onClick={onPrevious} disabled={!onPrevious}>
            ← Música Anterior{previousLabel ? ` · ${previousLabel}` : ""}
          </button>
          <span>{nextLabel ? `Próxima: ${nextLabel}` : "Fim do repertório"}</span>
          <button type="button" onClick={onNext} disabled={!onNext}>
            Próxima Música →
          </button>
        </nav>
      )}
    </section>
  );
}
