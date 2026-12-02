import { useMemo, useState, type FormEvent } from "react";
import type { ReferenceLink, Song, SongArrangement } from "../../types/cantus";
import { ChordProDisplay } from "../stage/ChordProDisplay";

interface SongEditorModalProps {
  song: Song;
  onClose: () => void;
  onSave: (song: Song) => Promise<void>;
}

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `arr-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function asChordPro(song: Song): string {
  if (song.cifra) return song.cifra;
  return song.blocos.map((block) =>
    `${block.tipo === "refrao" ? "{soc}\n" : ""}${block.linhas.join("\n")}${block.tipo === "refrao" ? "\n{eoc}" : ""}`
  ).join("\n\n");
}

export function SongEditorModal({ song, onClose, onSave }: SongEditorModalProps) {
  const initialArrangement = song.arranjos?.[0];
  const [title, setTitle] = useState(song.titulo);
  const [section, setSection] = useState<Song["secao"]>(song.secao);
  const [originalKey, setOriginalKey] = useState(song.tom ?? "");
  const [bpm, setBpm] = useState(song.bpm?.toString() ?? "");
  const [arrangements, setArrangements] = useState<SongArrangement[]>(song.arranjos ?? []);
  const [arrangementId, setArrangementId] = useState(initialArrangement?.id ?? createId());
  const [arrangementName, setArrangementName] = useState(initialArrangement?.nome ?? "Padrão Hinário");
  const [arrangementKey, setArrangementKey] = useState(initialArrangement?.tom ?? song.tom ?? "");
  const [arrangementBpm, setArrangementBpm] = useState(initialArrangement?.bpm?.toString() ?? song.bpm?.toString() ?? "");
  const [chordPro, setChordPro] = useState(initialArrangement?.cifraChordPro ?? asChordPro(song));
  const [notes, setNotes] = useState(initialArrangement?.notasMusicais ?? "");
  const [links, setLinks] = useState<ReferenceLink[]>(initialArrangement?.linksReferencia ?? song.linksReferencia ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedArrangement = useMemo(
    () => arrangements.find((item) => item.id === arrangementId),
    [arrangements, arrangementId]
  );

  function chooseArrangement(id: string) {
    setArrangementId(id);
    const selected = arrangements.find((item) => item.id === id);
    if (!selected) return;
    setArrangementName(selected.nome);
    setArrangementKey(selected.tom);
    setArrangementBpm(selected.bpm?.toString() ?? "");
    setChordPro(selected.cifraChordPro);
    setNotes(selected.notasMusicais ?? "");
    setLinks(selected.linksReferencia);
  }

  function addArrangement() {
    const id = createId();
    setArrangements((current) => [...current, {
      id,
      nome: `Arranjo ${current.length + 1}`,
      tom: originalKey,
      cifraChordPro: "",
      linksReferencia: [],
    }]);
    setArrangementId(id);
    setArrangementName(`Arranjo ${arrangements.length + 1}`);
    setArrangementKey(originalKey);
    setArrangementBpm(bpm);
    setChordPro("");
    setNotes("");
    setLinks([]);
  }

  function updateLink(index: number, patch: Partial<ReferenceLink>) {
    setLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const arrangement: SongArrangement = {
      id: arrangementId,
      nome: arrangementName.trim() || "Arranjo sem nome",
      tom: arrangementKey.trim() || originalKey.trim(),
      ...(Number(arrangementBpm) > 0 ? { bpm: Number(arrangementBpm) } : {}),
      cifraChordPro: chordPro,
      linksReferencia: links.filter((item) => item.url.trim()),
      ...(notes.trim() ? { notasMusicais: notes.trim() } : {}),
    };
    const nextArrangements = selectedArrangement
      ? arrangements.map((item) => item.id === arrangementId ? arrangement : item)
      : [...arrangements, arrangement];
    try {
      await onSave({
        ...song,
        titulo: title.trim(),
        secao: section,
        tom: originalKey.trim() || null,
        ...(Number(bpm) > 0 ? { bpm: Number(bpm) } : { bpm: undefined }),
        cifra: chordPro.trim() ? chordPro : song.cifra,
        arranjos: nextArrangements,
        linksReferencia: links.filter((item) => item.url.trim()),
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar a música.");
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section className="song-editor" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <header className="editor-header">
          <div>
            <p className="eyebrow">ACERVO & CIFRAS</p>
            <h2 id="editor-title">{song.customizada && song.numero > 516 ? "Cadastrar música" : "Editar música e arranjos"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} disabled={saving} aria-label="Fechar editor">×</button>
        </header>
        <form onSubmit={submit}>
          <div className="editor-song-fields">
            <label>Título<input required value={title} onChange={(event) => setTitle(event.target.value)} /></label>
            <label>Seção
              <select value={section} onChange={(event) => setSection(event.target.value as Song["secao"])}>
                <option value="hino">Hino</option>
                <option value="cantico">Cântico</option>
              </select>
            </label>
            <label>Tom original<input value={originalKey} onChange={(event) => setOriginalKey(event.target.value)} placeholder="Ex.: G, Bb" /></label>
            <label>BPM<input type="number" min="1" max="400" value={bpm} onChange={(event) => setBpm(event.target.value)} placeholder="Ex.: 96" /></label>
          </div>

          <div className="arrangement-heading">
            <h3>Arranjo</h3>
            <div className="arrangement-actions">
              {arrangements.length > 0 && (
                <label className="editor-arrangement-select">Arranjo
                  <select value={arrangementId} onChange={(event) => chooseArrangement(event.target.value)}>
                    {arrangements.map((item) => <option value={item.id} key={item.id}>{item.nome}</option>)}
                  </select>
                </label>
              )}
              <button type="button" className="secondary-button" onClick={addArrangement}>+ Novo arranjo</button>
            </div>
          </div>
          <div className="editor-arrangement-fields">
            <label>Nome do arranjo<input value={arrangementName} onChange={(event) => setArrangementName(event.target.value)} placeholder="Padrão Hinário, Culto de domingo..." /></label>
            <label>Tom do arranjo<input value={arrangementKey} onChange={(event) => setArrangementKey(event.target.value)} placeholder="Tom" /></label>
            <label>BPM do arranjo<input type="number" min="1" max="400" value={arrangementBpm} onChange={(event) => setArrangementBpm(event.target.value)} placeholder="Opcional" /></label>
          </div>

          <div className="chord-editor-grid">
            <label className="chord-editor-input">Cifra em ChordPro
              <textarea value={chordPro} onChange={(event) => setChordPro(event.target.value)} placeholder="[G]Jubila-te, [D/F#]Igreja&#10;&#10;{soc}&#10;[C]Nosso [G]Rei..." spellCheck={false} />
            </label>
            <div className="chord-editor-preview" aria-label="Pré-visualização da cifra">
              <span className="preview-label">Pré-visualização</span>
              <ChordProDisplay text={chordPro} />
            </div>
          </div>

          <label className="editor-notes">Notas para a banda<textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Observações sobre dinâmica, introdução, final..." /></label>
          <fieldset className="reference-links">
            <legend>Links de referência</legend>
            {links.map((link, index) => (
              <div className="reference-link-row" key={`${index}-${link.url}`}>
                <select value={link.tipo} onChange={(event) => updateLink(index, { tipo: event.target.value as ReferenceLink["tipo"] })} aria-label="Tipo do link">
                  <option value="youtube">YouTube</option>
                  <option value="spotify">Spotify</option>
                  <option value="outro">Outro</option>
                </select>
                <input value={link.titulo} onChange={(event) => updateLink(index, { titulo: event.target.value })} placeholder="Rótulo" aria-label="Rótulo do link" />
                <input type="url" value={link.url} onChange={(event) => updateLink(index, { url: event.target.value })} placeholder="https://" aria-label="URL de referência" />
                <button type="button" className="icon-button remove-link" onClick={() => setLinks((items) => items.filter((_, itemIndex) => itemIndex !== index))} aria-label="Remover link">×</button>
              </div>
            ))}
            <button type="button" className="text-button" onClick={() => setLinks((current) => [...current, { tipo: "youtube", titulo: "", url: "" }])}>+ Adicionar link</button>
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <footer className="editor-footer">
            <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>Cancelar</button>
            <button type="submit" className="primary-button" disabled={saving}>{saving ? "Salvando..." : "Salvar música e arranjo"}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
