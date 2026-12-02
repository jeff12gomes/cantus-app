import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { Song } from "../types/cantus";
import { transposeChordPro, transposeKey } from "../utils/chordpro";
import { ChordProDisplay } from "../components/stage/ChordProDisplay";
import { StageModeView } from "../components/stage/StageModeView";
import { useAppMode } from "../contexts/AppModeContext";

interface SongDetailPageProps {
  song: Song;
  isFavorite: boolean;
  onBack: () => void;
  onEdit: () => void;
  onToggleFavorite: () => void;
}

function lyricsAsChordPro(song: Song): string {
  return song.blocos.map((block) =>
    `${block.tipo === "refrao" ? "{soc}\n" : ""}${block.linhas.join("\n")}${block.tipo === "refrao" ? "\n{eoc}" : ""}`
  ).join("\n\n");
}

function safeReferenceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export function SongDetailPage({ song, isFavorite, onBack, onEdit, onToggleFavorite }: SongDetailPageProps) {
  const { mode, canManage } = useAppMode();
  const [showChords, setShowChords] = useState(Boolean(song.cifra || song.arranjos?.length));
  const [arrangementId, setArrangementId] = useState(song.arranjos?.[0]?.id ?? "legacy");
  const [semitones, setSemitones] = useState(0);
  const [fontSize, setFontSize] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("cantus-tamanho-letra"));
      return Number.isInteger(saved) && saved >= 16 && saved <= 30 ? saved : 20;
    } catch (error) {
      console.error("Não foi possível ler o tamanho da letra salvo.", error);
      return 20;
    }
  });
  const [showDetails, setShowDetails] = useState(false);
  const [stage, setStage] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem("cantus-tamanho-letra", String(fontSize));
    } catch (error) {
      console.error("Não foi possível salvar o tamanho da letra.", error);
    }
  }, [fontSize]);

  const arrangement = song.arranjos?.find((item) => item.id === arrangementId);
  const chordPro = arrangement?.cifraChordPro || song.cifra || "";
  const hasChords = chordPro.trim().length > 0;
  const originalKey = arrangement?.tom || song.tom || "—";
  const displayedText = useMemo(() => transposeChordPro(chordPro, semitones), [chordPro, semitones]);
  const stageText = hasChords ? chordPro : lyricsAsChordPro(song);
  const links = arrangement?.linksReferencia.length ? arrangement.linksReferencia : song.linksReferencia ?? [];

  return (
    <main className="song-detail page-content">
      <button className="back-button" type="button" onClick={onBack}>← <span>Voltar às músicas</span></button>
      <header className="song-detail-header">
        <div>
          <p className="eyebrow">{song.secao === "hino" ? "HINO" : "CÂNTICO"} · Nº {String(song.numero).padStart(3, "0")}</p>
          <h1>{song.titulo}</h1>
          {song.autor && <p className="song-byline">{song.autor}{song.ano ? ` · ${song.ano}` : ""}</p>}
        </div>
        <button className={`favorite-detail${isFavorite ? " is-favorite" : ""}`} type="button" onClick={onToggleFavorite} aria-label={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"} aria-pressed={isFavorite} title={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}>☆</button>
      </header>

      <section className="music-controls" aria-label="Controles musicais">
        <div className="music-control-row">
          <label className="toggle-control">
            <input type="checkbox" checked={showChords} onChange={(event) => setShowChords(event.target.checked)} />
            <span>{showChords ? "Mostrar Cifras" : "Apenas Letra"}</span>
          </label>
          <div className="transpose-control" aria-label="Transposição">
            <button type="button" onClick={() => setSemitones((value) => value - 1)} aria-label="Transpor um semitom abaixo">−1</button>
            <div><small>Tom atual</small><strong>{transposeKey(originalKey, semitones)}</strong></div>
            <button type="button" onClick={() => setSemitones((value) => value + 1)} aria-label="Transpor um semitom acima">+1</button>
            <button type="button" className="reset-transpose" onClick={() => setSemitones(0)}>Tom Original</button>
          </div>
          <div className="font-control" aria-label="Tamanho da letra">
            <button type="button" onClick={() => setFontSize((value) => Math.max(16, value - 2))} aria-label="Diminuir fonte">A−</button>
            <button type="button" onClick={() => setFontSize((value) => Math.min(34, value + 2))} aria-label="Aumentar fonte">A+</button>
          </div>
          <button className="stage-button" type="button" onClick={() => setStage(true)}>▣ <span>Modo Palco</span></button>
        </div>

        {(song.arranjos?.length ?? 0) > 0 && (
          <label className="arrangement-select">Arranjo
            <select value={arrangementId} onChange={(event) => {
              setArrangementId(event.target.value);
              setSemitones(0);
            }}>
              {song.arranjos?.map((item) => <option value={item.id} key={item.id}>{item.nome}</option>)}
            </select>
          </label>
        )}
        {!hasChords && (
          <div className="no-chords-notice">
            <span>Esta música ainda não possui cifra cadastrada.</span>
            {mode === "ministry" && canManage && <button type="button" className="text-button" onClick={onEdit}>Cadastrar Cifra/Arranjo</button>}
          </div>
        )}
        <button className="details-toggle" type="button" onClick={() => setShowDetails((value) => !value)} aria-expanded={showDetails}>
          Detalhes musicais <span aria-hidden="true">{showDetails ? "−" : "+"}</span>
        </button>
        {showDetails && (
          <div className="music-details">
            <span><small>Tom original</small><strong>{song.tom || "Não informado"}</strong></span>
            <span><small>BPM</small><strong>{arrangement?.bpm ?? song.bpm ?? "Não informado"}</strong></span>
            {arrangement?.compasso && <span><small>Compasso</small><strong>{arrangement.compasso}</strong></span>}
            {links.some((link) => safeReferenceUrl(link.url)) && <span className="detail-links"><small>Referências</small>{links.map((link, index) => {
              const href = safeReferenceUrl(link.url);
              return href ? <a key={`${link.url}-${index}`} href={href} target="_blank" rel="noreferrer">{link.titulo || link.tipo}</a> : null;
            })}</span>}
            {arrangement?.notasMusicais && <p>{arrangement.notasMusicais}</p>}
          </div>
        )}
      </section>

      <article className="song-lyrics" style={{ "--song-font-size": `${fontSize}px` } as CSSProperties}>
        {showChords && hasChords ? <ChordProDisplay text={displayedText} /> : song.blocos.map((block, index) => (
          <section className={`lyric-block${block.tipo === "refrao" ? " is-refrain" : ""}`} key={`${block.tipo}-${index}`}>
            {block.tipo === "refrao" && <h2>Refrão</h2>}
            {block.linhas.map((line, lineIndex) => <p key={lineIndex}>{line}</p>)}
          </section>
        ))}
        {mode === "ministry" && canManage && (
          <button className="edit-song-button" type="button" onClick={onEdit}>Editar cifra e arranjos</button>
        )}
      </article>
      {stage && <StageModeView title={song.titulo} chordPro={stageText} originalKey={originalKey} onClose={() => setStage(false)} />}
    </main>
  );
}
