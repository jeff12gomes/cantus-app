import { useEffect, useMemo, useState, type FormEvent } from "react";
import { StageModeView } from "../../components/stage/StageModeView";
import { useAppMode } from "../../contexts/AppModeContext";
import { scheduleRepository } from "../../services/scheduleService";
import { servicePlanRepository } from "../../services/servicePlanService";
import type { ServicePlan, ServicePlanItem, ServiceScheduleSlot, Song } from "../../types/cantus";
import { transposeKey } from "../../utils/chordpro";
import { calculateTimeline } from "../../utils/scheduleTime";

interface ServicePlansPageProps {
  songs: Song[];
  onManageSchedule: (planId: string) => void;
}

const MOMENT_OPTIONS = [
  "Abertura e oração",
  "Louvor congregacional",
  "Dízimos e ofertas",
  "Avisos",
  "Palavra",
  "Santa Ceia",
];
const TEAM_FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "banda", label: "Banda" },
  { id: "audio", label: "Áudio" },
  { id: "midia", label: "Mídia" },
] as const;
type TeamFilter = typeof TEAM_FILTERS[number]["id"];

function localDateValue(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function localTimeValue(): string {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function displayDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
}

function durationLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function momentItem(title: string, duration: number, ordem: number, responsavel = ""): ServicePlanItem {
  return {
    id: crypto.randomUUID(),
    ordem,
    tipo: "moment",
    titulo: title,
    duracaoSegundos: duration,
    ...(responsavel.trim() ? { responsavel: responsavel.trim() } : {}),
    notas: {},
  };
}

function lyricsAsChordPro(song: Song): string {
  return song.blocos.map((block) =>
    `${block.tipo === "refrao" ? "{soc}\n" : ""}${block.linhas.join("\n")}${block.tipo === "refrao" ? "\n{eoc}" : ""}`
  ).join("\n\n");
}

function semitonesBetween(from: string, to: string): number {
  const normalizedTarget = to.trim().toLocaleLowerCase("pt-BR");
  for (let semitones = -11; semitones <= 11; semitones += 1) {
    if (transposeKey(from, semitones).trim().toLocaleLowerCase("pt-BR") === normalizedTarget) return semitones;
  }
  return 0;
}

export function ServicePlansPage({ songs, onManageSchedule }: ServicePlansPageProps) {
  const { canManage } = useAppMode();
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    servicePlanRepository.getAllPlans().then((items) => {
      if (active) setPlans(items);
    }).catch((error: unknown) => {
      console.error("Não foi possível carregar os cronogramas de culto.", error);
      if (active) setLoadError("Não foi possível carregar os cultos salvos neste dispositivo.");
    });
    return () => { active = false; };
  }, []);

  const activePlan = plans.find((plan) => plan.id === activeId);

  async function savePlan(plan: ServicePlan): Promise<void> {
    try {
      const saved = await servicePlanRepository.savePlan(plan);
      setPlans((current) => current.some((item) => item.id === saved.id)
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [...current, saved]);
    } catch (error) {
      console.error("Não foi possível salvar o cronograma do culto.", error);
      setNotice("Não foi possível salvar as alterações. Verifique o armazenamento do navegador.");
      throw error;
    }
  }

  async function createPlan(plan: ServicePlan): Promise<void> {
    try {
      await savePlan(plan);
      setCreating(false);
      setActiveId(plan.id);
      setNotice("Culto criado.");
    } catch {
      // The save handler reports the storage error to the user.
    }
  }

  async function duplicatePlan(id: string): Promise<void> {
    try {
      const duplicate = await servicePlanRepository.duplicatePlan(id);
      setPlans((current) => [...current, duplicate]);
      setNotice(`Culto duplicado para ${displayDate(duplicate.data)}.`);
    } catch (error) {
      console.error("Não foi possível duplicar o culto.", error);
      setNotice("Não foi possível duplicar este culto.");
    }
  }

  async function deletePlan(plan: ServicePlan): Promise<void> {
    if (!window.confirm(`Excluir “${plan.titulo}”? Esta ação não pode ser desfeita.`)) return;
    try {
      await servicePlanRepository.deletePlan(plan.id);
      setPlans((current) => current.filter((item) => item.id !== plan.id));
      setNotice("Culto excluído.");
    } catch (error) {
      console.error("Não foi possível excluir o culto.", error);
      setNotice("Não foi possível excluir este culto.");
    }
  }

  if (activePlan) {
    return (
      <ServicePlanDetailPage
        key={activePlan.id}
        plan={activePlan}
        songs={songs}
        onBack={() => setActiveId(null)}
        onSave={savePlan}
        onNotice={setNotice}
        notice={notice}
        onManageSchedule={onManageSchedule}
      />
    );
  }

  const today = localDateValue();
  const currentDateTime = `${today}T${localTimeValue()}`;
  const upcoming = plans.filter((plan) => `${plan.data}T${plan.horarioInicio}` >= currentDateTime).sort((a, b) => a.data.localeCompare(b.data) || a.horarioInicio.localeCompare(b.horarioInicio));
  const previous = plans.filter((plan) => `${plan.data}T${plan.horarioInicio}` < currentDateTime).sort((a, b) => b.data.localeCompare(a.data) || b.horarioInicio.localeCompare(a.horarioInicio));

  return (
    <main className="page-content service-plans-page">
      <header className="service-plans-heading">
        <div>
          <p className="eyebrow">ÁREA DO MINISTÉRIO</p>
          <h1>Repertório &amp; Cultos</h1>
          <p>Planeje a ordem do culto, alinhe as equipes e compartilhe o roteiro.</p>
        </div>
        <button type="button" className="primary-button" onClick={() => setCreating(true)}>+ Novo Culto</button>
      </header>
      {notice && <p className="service-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Fechar mensagem">×</button></p>}
      {loadError && <p className="service-error" role="alert">{loadError}</p>}
      <PlanGroup
        title="Próximos Cultos"
        plans={upcoming}
        songs={songs}
        onOpen={setActiveId}
        onDuplicate={(id) => void duplicatePlan(id)}
        onDelete={(plan) => void deletePlan(plan)}
        canDelete={canManage}
      />
      <PlanGroup
        title="Anteriores"
        plans={previous}
        songs={songs}
        onOpen={setActiveId}
        onDuplicate={(id) => void duplicatePlan(id)}
        onDelete={(plan) => void deletePlan(plan)}
        canDelete={canManage}
      />
      {creating && <NewPlanModal onClose={() => setCreating(false)} onCreate={(plan) => void createPlan(plan)} />}
    </main>
  );
}

function PlanGroup({
  title,
  plans,
  songs,
  onOpen,
  onDuplicate,
  onDelete,
  canDelete,
}: {
  title: string;
  plans: ServicePlan[];
  songs: Song[];
  onOpen: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (plan: ServicePlan) => void;
  canDelete: boolean;
}) {
  const songsByNumber = useMemo(() => new Map(songs.map((song) => [song.numero, song])), [songs]);
  return (
    <section className="service-plan-group">
      <div className="results-caption"><h2>{title}</h2><span>{plans.length} culto(s)</span></div>
      {plans.length === 0 ? (
        <div className="service-empty">Nenhum culto nesta seção.</div>
      ) : (
        <div className="service-plan-list">
          {plans.map((plan) => {
            const musicItems = plan.itens.filter((item) => item.tipo === "song");
            const totalSeconds = plan.itens.reduce((total, item) => total + item.duracaoSegundos, 0);
            try {
              calculateTimeline(plan.horarioInicio, plan.itens);
            } catch (error) {
              console.error(`Cronograma inválido para o culto ${plan.id}.`, error);
            }
            return (
              <article className="service-plan-card" key={plan.id}>
                <div className="service-plan-card-main">
                  <div className="service-plan-date">
                    <strong>{displayDate(plan.data)}</strong><span>{plan.horarioInicio}</span>
                  </div>
                  <div className="service-plan-summary">
                    <h3>{plan.titulo}</h3>
                    <p>{musicItems.length} música(s) <span>·</span> {durationLabel(totalSeconds)} <span>·</span> {plan.itens.length} blocos</p>
                    <div className="service-key-badges">
                      {musicItems.map((item) => {
                        const song = item.songNumero ? songsByNumber.get(item.songNumero) : undefined;
                        const arrangement = song?.arranjos?.find((value) => value.id === item.arrangementId);
                        return (
                          <span className="service-key-badge" key={item.id}>
                            {item.titulo} · {item.tomEscolhido || arrangement?.tom || song?.tom || "Tom —"}
                          </span>
                        );
                      })}
                      {musicItems.length === 0 && <span className="service-key-badge">Sem músicas</span>}
                    </div>
                  </div>
                </div>
                <div className="service-plan-actions">
                  <button type="button" className="primary-button" onClick={() => onOpen(plan.id)}>Abrir Cronograma</button>
                  <button type="button" className="secondary-button" onClick={() => onDuplicate(plan.id)}>Duplicar Culto</button>
                  {canDelete && <button type="button" className="service-delete-button" onClick={() => onDelete(plan)}>Excluir</button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function NewPlanModal({ onClose, onCreate }: { onClose: () => void; onCreate: (plan: ServicePlan) => void }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(localDateValue);
  const [startTime, setStartTime] = useState("19:00");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setError("Informe o título do culto.");
      return;
    }
    onCreate({
      id: crypto.randomUUID(),
      titulo: title.trim(),
      data: date,
      horarioInicio: startTime,
      itens: [],
      criadoEm: new Date().toISOString(),
    });
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <form className="service-modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="new-plan-title">
        <div className="editor-header"><div><p className="eyebrow">NOVO ROTEIRO</p><h2 id="new-plan-title">Criar culto</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">×</button></div>
        <label>Título<input autoFocus required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Culto de Celebração - Domingo Noite" /></label>
        <div className="service-form-row">
          <label>Data<input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label>Horário de início<input type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="editor-footer"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button">Criar Culto</button></div>
      </form>
    </div>
  );
}

export function ServicePlanDetailPage({
  plan: initialPlan,
  songs,
  onBack,
  onSave,
  onNotice,
  notice,
  onManageSchedule,
}: {
  plan: ServicePlan;
  songs: Song[];
  onBack: () => void;
  onSave: (plan: ServicePlan) => Promise<void>;
  onNotice: (message: string) => void;
  notice: string;
  onManageSchedule: (planId: string) => void;
}) {
  const [plan, setPlan] = useState(initialPlan);
  const [teamFilter, setTeamFilter] = useState<TeamFilter>("todos");
  const [showSongPicker, setShowSongPicker] = useState(false);
  const [showMomentPicker, setShowMomentPicker] = useState(false);
  const [stageIndex, setStageIndex] = useState<number | null>(null);
  const [generalNotes, setGeneralNotes] = useState(plan.observacoesGerais ?? "");
  const [scheduleSlots, setScheduleSlots] = useState<ServiceScheduleSlot[]>([]);

  useEffect(() => {
    let active = true;
    scheduleRepository.getSchedulesByPlan(plan.id).then((items) => {
      if (active) setScheduleSlots(items);
    }).catch((error: unknown) => {
      console.error("Não foi possível carregar o resumo da escala.", error);
    });
    return () => { active = false; };
  }, [plan.id]);

  function persist(next: ServicePlan) {
    setPlan(next);
    void onSave(next).catch(() => undefined);
  }

  function patchPlan(patch: Partial<ServicePlan>) {
    persist({ ...plan, ...patch });
  }

  function updateItem(id: string, patch: Partial<ServicePlanItem>) {
    persist({ ...plan, itens: plan.itens.map((item) => item.id === id ? { ...item, ...patch } : item) });
  }

  function addItem(item: ServicePlanItem) {
    persist({ ...plan, itens: [...plan.itens, { ...item, ordem: plan.itens.length }] });
    setShowSongPicker(false);
    setShowMomentPicker(false);
  }

  function moveItem(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= plan.itens.length) return;
    const items = [...plan.itens];
    [items[index], items[target]] = [items[target], items[index]];
    persist({ ...plan, itens: items.map((item, ordem) => ({ ...item, ordem })) });
  }

  const timeline = calculateTimeline(plan.horarioInicio, plan.itens);
  const songsByNumber = useMemo(() => new Map(songs.map((song) => [song.numero, song])), [songs]);
  const stageSongs = timeline.itens.filter((item) => item.tipo === "song" && item.songNumero && songsByNumber.has(item.songNumero));
  const currentStageItem = stageIndex === null ? undefined : stageSongs[stageIndex];
  const currentSong = currentStageItem?.songNumero ? songsByNumber.get(currentStageItem.songNumero) : undefined;
  const currentArrangement = currentSong?.arranjos?.find((arrangement) => arrangement.id === currentStageItem?.arrangementId);
  const baseKey = currentArrangement?.tom || currentSong?.tom || "—";
  const chosenKey = currentStageItem?.tomEscolhido || baseKey;

  async function sharePlan() {
    const lines = [
      `${plan.titulo}`,
      `${displayDate(plan.data)} · Início ${plan.horarioInicio} · Término previsto ${timeline.horarioTotalTermino}`,
      `Duração total: ${durationLabel(timeline.duracaoTotalMinutos * 60)}`,
      "",
      ...timeline.itens.flatMap((item) => {
        const song = item.songNumero ? songsByNumber.get(item.songNumero) : undefined;
        const arrangement = song?.arranjos?.find((value) => value.id === item.arrangementId);
        const key = item.tipo === "song" ? ` · Tom ${item.tomEscolhido || arrangement?.tom || song?.tom || "—"}` : "";
        const bpm = item.tipo === "song" && (arrangement?.bpm || song?.bpm) ? ` · ${arrangement?.bpm || song?.bpm} BPM` : "";
        const links = (arrangement?.linksReferencia?.length ? arrangement.linksReferencia : song?.linksReferencia ?? [])
          .filter((link) => /^https?:\/\//i.test(link.url))
          .map((link) => `  Referência (${link.titulo || link.tipo}): ${link.url}`);
        const notes = Object.entries(item.notas)
          .filter(([, value]) => value?.trim())
          .map(([team, value]) => `  ${team === "audio" ? "Áudio" : team === "midia" ? "Mídia" : "Banda"}: ${value}`);
        return [
          `${item.horarioPrevistoInicio}–${item.horarioPrevistoFim}  ${item.titulo} · ${durationLabel(item.duracaoSegundos)}${key}${bpm}${item.responsavel ? ` · ${item.responsavel}` : ""}`,
          ...links,
          ...notes,
        ];
      }),
      ...(plan.observacoesGerais?.trim() ? ["", `Observações gerais: ${plan.observacoesGerais.trim()}`] : []),
    ];
    const text = lines.join("\n");
    try {
      if (navigator.share) {
        await navigator.share({ title: plan.titulo, text });
        onNotice("Roteiro compartilhado.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        onNotice("Roteiro copiado para a área de transferência.");
      } else {
        throw new Error("O navegador não oferece compartilhamento nem acesso à área de transferência.");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Não foi possível compartilhar ou copiar o roteiro.", error);
      onNotice("Não foi possível compartilhar o roteiro neste navegador.");
    }
  }

  return (
    <main className="page-content service-detail-page">
      <button className="back-button" type="button" onClick={onBack}>← <span>Voltar aos cultos</span></button>
      {notice && <p className="service-notice" role="status">{notice}</p>}
      <header className="service-detail-header">
        <div>
          <p className="eyebrow">CRONOGRAMA DO CULTO</p>
          <input className="service-plan-title-input" aria-label="Título do culto" value={plan.titulo} onChange={(event) => patchPlan({ titulo: event.target.value })} />
        </div>
        <button type="button" className="secondary-button service-share-button" onClick={() => void sharePlan()}>Copiar / Compartilhar Roteiro</button>
      </header>
      <section className="service-overview-card" aria-label="Resumo do culto">
        <label>Data<input type="date" value={plan.data} onChange={(event) => patchPlan({ data: event.target.value })} /></label>
        <label>Horário de início<input type="time" value={plan.horarioInicio} onChange={(event) => {
          if (event.target.value) patchPlan({ horarioInicio: event.target.value });
        }} /></label>
        <div><small>Duração total</small><strong>{durationLabel(timeline.duracaoTotalMinutos * 60)}</strong></div>
        <div><small>Término previsto</small><strong>{timeline.horarioTotalTermino}</strong></div>
      </section>
      <section className="service-schedule-summary">
        <div><strong>Equipe escalada</strong><span>{scheduleSlots.filter((slot) => slot.status === "confirmado").length} confirmados · {scheduleSlots.filter((slot) => slot.status === "pendente").length} pendentes · {scheduleSlots.filter((slot) => slot.status === "recusado").length} recusados</span></div>
        <button type="button" className="secondary-button" onClick={() => onManageSchedule(plan.id)}>Gerenciar Escala →</button>
      </section>
      <div className="team-filter-row" role="group" aria-label="Filtrar notas por equipe">
        <span>Visão da equipe</span>
        {TEAM_FILTERS.map((filter) => (
          <button type="button" key={filter.id} className={teamFilter === filter.id ? "is-active" : ""} aria-pressed={teamFilter === filter.id} onClick={() => setTeamFilter(filter.id)}>{filter.label}</button>
        ))}
      </div>
      <section className="service-order-section">
        <div className="service-order-heading"><div><h2>Ordem do Culto</h2><p>Os horários se recalculam conforme a duração e a ordem dos blocos.</p></div><span>{plan.itens.length} blocos</span></div>
        <div className="service-order-list">
          {timeline.itens.length === 0 ? (
            <div className="service-empty">Adicione músicas e momentos para montar o roteiro.</div>
          ) : timeline.itens.map((item, index) => {
            const song = item.songNumero ? songsByNumber.get(item.songNumero) : undefined;
            const arrangement = song?.arranjos?.find((value) => value.id === item.arrangementId);
            return (
              <article className={`service-order-item${item.tipo === "moment" ? " is-moment" : ""}`} key={item.id}>
                <div className="service-item-time"><strong>{item.horarioPrevistoInicio}</strong><span>{item.horarioPrevistoFim}</span></div>
                <div className="service-item-content">
                  <div className="service-item-title-row">
                    <span className={`service-item-type ${item.tipo}`}>{item.tipo === "song" ? "Música" : "Momento"}</span>
                    {item.songNumero && <span className="service-item-number">Nº {item.songNumero}</span>}
                    {item.tipo === "song" && <span className="service-music-badge">Tom {item.tomEscolhido || arrangement?.tom || song?.tom || "—"}</span>}
                    {item.tipo === "song" && (arrangement?.bpm || song?.bpm) && <span className="service-music-badge">{arrangement?.bpm || song?.bpm} BPM</span>}
                  </div>
                  <h3>{item.titulo}</h3>
                  <div className="service-item-fields">
                    <label>Duração (seg.)<input type="number" min="0" step="1" value={item.duracaoSegundos} onChange={(event) => {
                      const duration = Number(event.target.value);
                      if (event.target.value !== "" && Number.isFinite(duration) && duration >= 0) {
                        updateItem(item.id, { duracaoSegundos: Math.round(duration) });
                      }
                    }} /></label>
                    <label>Responsável<input value={item.responsavel ?? ""} onChange={(event) => updateItem(item.id, { responsavel: event.target.value })} placeholder="Nome" /></label>
                  </div>
                  <div className={`service-team-notes ${teamFilter === "todos" ? "all-teams" : ""}`}>
                    {(teamFilter === "todos" ? ["banda", "audio", "midia"] as const : [teamFilter] as const).map((team) => {
                      const label = team === "audio" ? "Áudio/Som" : team === "midia" ? "Mídia/Projeção" : "Banda";
                      return (
                        <label key={team}>{label}
                          <textarea rows={2} value={item.notas[team] ?? ""} onChange={(event) => updateItem(item.id, { notas: { ...item.notas, [team]: event.target.value } })} placeholder={`Notas para ${label.toLocaleLowerCase("pt-BR")}`} />
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="service-item-actions">
                  <button type="button" className="icon-button" aria-label={`Subir ${item.titulo}`} title="Subir" disabled={index === 0} onClick={() => moveItem(index, -1)}>↑</button>
                  <button type="button" className="icon-button" aria-label={`Descer ${item.titulo}`} title="Descer" disabled={index === timeline.itens.length - 1} onClick={() => moveItem(index, 1)}>↓</button>
                  <button type="button" className="service-delete-button" onClick={() => persist({ ...plan, itens: plan.itens.filter((entry) => entry.id !== item.id).map((entry, ordem) => ({ ...entry, ordem })) })}>Remover</button>
                </div>
              </article>
            );
          })}
        </div>
        <div className="service-add-actions">
          <button type="button" className="primary-button" onClick={() => setShowSongPicker(true)}>+ Adicionar Música</button>
          <button type="button" className="secondary-button" onClick={() => setShowMomentPicker(true)}>+ Adicionar Momento</button>
        </div>
      </section>
      <label className="service-general-notes">Observações gerais
        <textarea rows={3} value={generalNotes} onChange={(event) => {
          setGeneralNotes(event.target.value);
          patchPlan({ observacoesGerais: event.target.value });
        }} placeholder="Informações úteis para todo o culto" />
      </label>
      <section className="service-stage-launch">
        <div><strong>Modo Palco em sequência</strong><p>Abra as músicas deste cronograma na ordem definida.</p></div>
        <button type="button" className="primary-button" disabled={stageSongs.length === 0} onClick={() => setStageIndex(0)}>Iniciar Culto (Modo Palco em Sequência)</button>
      </section>
      {showSongPicker && <SongPickerModal songs={songs} onClose={() => setShowSongPicker(false)} onAdd={addItem} />}
      {showMomentPicker && <MomentPickerModal onClose={() => setShowMomentPicker(false)} onAdd={addItem} order={plan.itens.length} />}
      {stageIndex !== null && currentSong && currentStageItem && (
        <StageModeView
          key={currentStageItem.id}
          title={currentSong.titulo}
          chordPro={currentArrangement?.cifraChordPro || currentSong.cifra || lyricsAsChordPro(currentSong)}
          originalKey={baseKey}
          initialSemitones={semitonesBetween(baseKey, chosenKey)}
          onClose={() => setStageIndex(null)}
          previousLabel={stageIndex > 0 ? stageSongs[stageIndex - 1].titulo : undefined}
          nextLabel={stageIndex + 1 < stageSongs.length
            ? `${stageSongs[stageIndex + 1].titulo} · Tom ${stageSongs[stageIndex + 1].tomEscolhido || (() => {
              const nextSong = songsByNumber.get(stageSongs[stageIndex + 1].songNumero ?? -1);
              return nextSong?.arranjos?.find((value) => value.id === stageSongs[stageIndex + 1].arrangementId)?.tom || nextSong?.tom || "—";
            })()}`
            : undefined}
          onPrevious={stageIndex > 0 ? () => setStageIndex((value) => value === null ? null : value - 1) : undefined}
          onNext={stageIndex + 1 < stageSongs.length ? () => setStageIndex((value) => value === null ? null : value + 1) : undefined}
          showSequenceNavigation
        />
      )}
    </main>
  );
}

function SongPickerModal({
  songs,
  onClose,
  onAdd,
}: {
  songs: Song[];
  onClose: () => void;
  onAdd: (item: ServicePlanItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [arrangementId, setArrangementId] = useState("");
  const [chosenKey, setChosenKey] = useState("");
  const [duration, setDuration] = useState("240");
  const normalizedQuery = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const matches = songs.filter((song) => !normalizedQuery || `${song.numero} ${song.titulo}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").includes(normalizedQuery)).slice(0, 60);
  const selectedSong = songs.find((song) => song.numero === selectedNumber);
  const arrangement = selectedSong?.arranjos?.find((value) => value.id === arrangementId);

  function selectSong(song: Song) {
    const firstArrangement = song.arranjos?.[0];
    setSelectedNumber(song.numero);
    setArrangementId(firstArrangement?.id ?? "");
    setChosenKey(firstArrangement?.tom || song.tom || "");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSong) return;
    const parsedDuration = Number(duration);
    if (!Number.isFinite(parsedDuration) || parsedDuration < 0) return;
    onAdd({
      id: crypto.randomUUID(),
      ordem: 0,
      tipo: "song",
      titulo: selectedSong.titulo,
      songNumero: selectedSong.numero,
      ...(arrangement ? { arrangementId: arrangement.id } : {}),
      ...(chosenKey.trim() ? { tomEscolhido: chosenKey.trim() } : {}),
      duracaoSegundos: Math.round(parsedDuration),
      notas: {},
    });
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <form className="service-modal service-song-picker" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="song-picker-title">
        <div className="editor-header"><div><p className="eyebrow">ACERVO SELAHSET</p><h2 id="song-picker-title">Adicionar música</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">×</button></div>
        <label className="search-field"><span aria-hidden="true">⌕</span><input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por número ou título" aria-label="Buscar músicas do acervo" /></label>
        <div className="service-song-results" role="listbox" aria-label="Resultados de músicas">
          {matches.map((song) => (
            <button type="button" role="option" aria-selected={selectedNumber === song.numero} key={song.numero} onClick={() => selectSong(song)}>
              <strong>{song.titulo}</strong><span>Nº {song.numero} · Tom {song.tom || "—"}{song.customizada ? " · Personalizada" : ""}</span>
            </button>
          ))}
          {matches.length === 0 && <p className="service-empty">Nenhuma música encontrada.</p>}
        </div>
        {selectedSong && (
          <>
            <div className="service-form-row">
              <label>Arranjo
                <select value={arrangementId} onChange={(event) => {
                  const nextArrangement = selectedSong.arranjos?.find((item) => item.id === event.target.value);
                  setArrangementId(event.target.value);
                  setChosenKey(nextArrangement?.tom || selectedSong.tom || "");
                }}>
                  <option value="">Padrão da música</option>
                  {selectedSong.arranjos?.map((item) => <option value={item.id} key={item.id}>{item.nome} · {item.tom}</option>)}
                </select>
              </label>
              <label>Tom deste culto<input value={chosenKey} onChange={(event) => setChosenKey(event.target.value)} placeholder={arrangement?.tom || selectedSong.tom || "Tom"} /></label>
            </div>
            <label>Duração (segundos)<input type="number" min="0" step="1" value={duration} onChange={(event) => setDuration(event.target.value)} /></label>
          </>
        )}
        <div className="editor-footer"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button" disabled={!selectedSong}>Adicionar Música</button></div>
      </form>
    </div>
  );
}

function MomentPickerModal({
  onClose,
  onAdd,
  order,
}: {
  onClose: () => void;
  onAdd: (item: ServicePlanItem) => void;
  order: number;
}) {
  const [title, setTitle] = useState(MOMENT_OPTIONS[0]);
  const [duration, setDuration] = useState("300");
  const [responsible, setResponsible] = useState("");
  const isCustom = !MOMENT_OPTIONS.includes(title);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <form className="service-modal" onSubmit={(event) => {
        event.preventDefault();
        const seconds = Number(duration);
        if (!title.trim() || !Number.isFinite(seconds) || seconds < 0) return;
        onAdd(momentItem(title, Math.round(seconds), order, responsible));
      }} role="dialog" aria-modal="true" aria-labelledby="moment-picker-title">
        <div className="editor-header"><div><p className="eyebrow">ORDEM DO CULTO</p><h2 id="moment-picker-title">Adicionar momento</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">×</button></div>
        <div className="moment-shortcuts">{MOMENT_OPTIONS.map((option) => <button type="button" className={title === option ? "is-active" : ""} key={option} onClick={() => setTitle(option)}>{option}</button>)}</div>
        <label>Momento personalizado<input value={isCustom ? title : ""} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Apresentação de visitantes" /></label>
        <div className="service-form-row">
          <label>Duração (segundos)<input type="number" min="0" step="1" value={duration} onChange={(event) => setDuration(event.target.value)} /></label>
          <label>Responsável<input value={responsible} onChange={(event) => setResponsible(event.target.value)} placeholder="Opcional" /></label>
        </div>
        <div className="editor-footer"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button">Adicionar Momento</button></div>
      </form>
    </div>
  );
}
