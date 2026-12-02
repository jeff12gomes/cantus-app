import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAppMode } from "../../contexts/AppModeContext";
import { scheduleRepository, MINISTRY_ROLES } from "../../services/scheduleService";
import { servicePlanRepository } from "../../services/servicePlanService";
import type {
  MemberUnavailability,
  MinistryMember,
  MinistryRole,
  ScheduleStatus,
  ServicePlan,
  ServiceScheduleSlot,
} from "../../types/cantus";

type ScheduleTab = "services" | "availability" | "team";
const TAB_ITEMS: Array<{ id: ScheduleTab; label: string }> = [
  { id: "services", label: "Escalas dos Cultos" },
  { id: "availability", label: "Minha Indisponibilidade" },
  { id: "team", label: "Equipe & Funções" },
];

function localDateValue(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function statusLabel(status: ScheduleStatus): string {
  return status === "confirmado" ? "Confirmado" : status === "recusado" ? "Recusado" : "Pendente";
}

function createSlot(planId: string, memberId: string, funcao: MinistryRole): ServiceScheduleSlot {
  return {
    id: crypto.randomUUID(),
    servicePlanId: planId,
    memberId,
    funcao,
    status: "pendente",
    atualizadoEm: new Date().toISOString(),
  };
}

export function SchedulesPage({
  initialServicePlanId,
}: {
  initialServicePlanId?: string | null;
}) {
  const { canManage, activeMember, members, refreshMembers } = useAppMode();
  const [tab, setTab] = useState<ScheduleTab>("services");
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [slots, setSlots] = useState<ServiceScheduleSlot[]>([]);
  const [unavailabilities, setUnavailabilities] = useState<MemberUnavailability[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(initialServicePlanId ?? null);
  const [loadingError, setLoadingError] = useState("");
  const [notice, setNotice] = useState("");
  const [showAssignment, setShowAssignment] = useState(false);
  const [editingMember, setEditingMember] = useState<MinistryMember | null>(null);
  const [showMemberForm, setShowMemberForm] = useState(false);

  async function reload(): Promise<void> {
    const [servicePlans, allSchedules, allUnavailabilities] = await Promise.all([
      servicePlanRepository.getAllPlans(),
      scheduleRepository.getAllSchedules(),
      scheduleRepository.getUnavailabilities(),
    ]);
    setPlans(servicePlans.sort((a, b) => a.data.localeCompare(b.data) || a.horarioInicio.localeCompare(b.horarioInicio)));
    setSlots(allSchedules);
    setUnavailabilities(allUnavailabilities);
  }

  useEffect(() => {
    let active = true;
    refreshMembers().then(reload).catch((error: unknown) => {
      console.error("Não foi possível carregar as escalas do ministério.", error);
      if (active) setLoadingError("Não foi possível carregar cultos, integrantes ou escalas locais.");
    });
    return () => { active = false; };
  }, []);

  const activePlans = plans;
  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId);
  const activeMembers = members.filter((member) => member.ativo);
  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
  const slotsByPlan = useMemo(() => {
    const grouped = new Map<string, ServiceScheduleSlot[]>();
    for (const slot of slots) grouped.set(slot.servicePlanId, [...(grouped.get(slot.servicePlanId) ?? []), slot]);
    return grouped;
  }, [slots]);
  const myUnavailabilities = unavailabilities
    .filter((item) => item.memberId === activeMember?.id)
    .sort((a, b) => a.data.localeCompare(b.data));

  async function runAction(action: () => Promise<unknown>, success: string): Promise<void> {
    try {
      await action();
      await reload();
      setNotice(success);
    } catch (error) {
      console.error("Não foi possível atualizar a escala.", error);
      setNotice("Não foi possível salvar. Verifique o armazenamento local e tente novamente.");
    }
  }

  async function assign(slot: ServiceScheduleSlot): Promise<void> {
    await runAction(() => scheduleRepository.assignMember(slot), "Integrante adicionado à escala.");
    setShowAssignment(false);
  }

  async function remove(slot: ServiceScheduleSlot): Promise<void> {
    if (!window.confirm(`Remover ${memberById.get(slot.memberId)?.nome ?? "integrante"} da escala?`)) return;
    await runAction(() => scheduleRepository.removeAssignment(slot.id), "Integrante removido da escala.");
  }

  async function updateStatus(slot: ServiceScheduleSlot, status: ScheduleStatus): Promise<void> {
    let reason: string | undefined;
    if (status === "recusado") {
      const answer = window.prompt("Motivo da recusa (opcional):");
      if (answer === null) return;
      reason = answer;
    }
    await runAction(
      () => scheduleRepository.updateScheduleStatus(slot.id, status, reason),
      status === "confirmado" ? "Presença confirmada." : "Convite recusado.",
    );
  }

  async function copySchedule(plan: ServicePlan): Promise<void> {
    const planSlots = (slotsByPlan.get(plan.id) ?? []).slice().sort((a, b) => a.funcao.localeCompare(b.funcao, "pt-BR"));
    const lines = [
      `Escala · ${plan.titulo}`,
      `${formatDate(plan.data)} · ${plan.horarioInicio}`,
      "",
      ...MINISTRY_ROLES.flatMap((role) => {
        const roleSlots = planSlots.filter((slot) => slot.funcao === role);
        return roleSlots.length ? [`${role}: ${roleSlots.map((slot) => `${memberById.get(slot.memberId)?.nome ?? "Integrante"} (${statusLabel(slot.status)})`).join(", ")}`] : [];
      }),
      "",
      "Repertório:",
      ...(plan.itens.filter((item) => item.tipo === "song").map((item) => {
        const songKey = item.tomEscolhido ? ` · Tom ${item.tomEscolhido}` : "";
        return `• ${item.titulo}${songKey}`;
      })),
    ];
    try {
      if (navigator.share) await navigator.share({ title: `Escala · ${plan.titulo}`, text: lines.join("\n") });
      else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(lines.join("\n"));
      else throw new Error("Este navegador não oferece compartilhamento nem acesso à área de transferência.");
      setNotice("Escala compartilhada ou copiada.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Não foi possível compartilhar a escala.", error);
      setNotice("Não foi possível compartilhar a escala neste navegador.");
    }
  }

  async function toggleAvailability(data: string): Promise<void> {
    if (!activeMember) {
      setNotice("Selecione seu integrante no menu superior para marcar indisponibilidade.");
      return;
    }
    const existing = myUnavailabilities.find((item) => item.data === data);
    const period = existing?.periodo ?? availabilityPeriod;
    await runAction(
      () => scheduleRepository.toggleUnavailability(activeMember.id, data, period, existing ? undefined : availabilityReason),
      existing ? `Bloqueio de ${formatDate(data)} removido.` : `${formatDate(data)} marcada como indisponível.`,
    );
    if (!existing) setAvailabilityReason("");
  }

  async function saveMember(member: MinistryMember): Promise<void> {
    await runAction(() => scheduleRepository.saveMember(member), "Integrante salvo.");
    await refreshMembers();
    setShowMemberForm(false);
    setEditingMember(null);
  }

  async function deleteMember(member: MinistryMember): Promise<void> {
    if (!window.confirm(`Excluir ${member.nome}? As indisponibilidades e escalas dele também serão removidas.`)) return;
    await runAction(() => scheduleRepository.deleteMember(member.id), "Integrante excluído.");
    await refreshMembers();
  }

  const [availabilityPeriod, setAvailabilityPeriod] = useState<MemberUnavailability["periodo"]>("Dia todo");
  const [availabilityReason, setAvailabilityReason] = useState("");

  return (
    <main className="page-content schedules-page">
      <header className="schedules-heading">
        <div><p className="eyebrow">ÁREA DO MINISTÉRIO</p><h1>Escalas</h1><p>Organize a equipe e acompanhe as confirmações dos cultos.</p></div>
      </header>
      {notice && <p className="service-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Fechar mensagem">×</button></p>}
      {loadingError && <p className="service-error" role="alert">{loadingError}</p>}
      <div className="schedule-tabs" role="tablist" aria-label="Gestão de escalas">
        {TAB_ITEMS.map((item) => (
          <button type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "is-active" : ""} key={item.id} onClick={() => setTab(item.id)}>{item.label}</button>
        ))}
      </div>
      {tab === "services" && (
        <section className="schedule-services">
          {activePlans.length === 0 && <div className="service-empty">Ainda não há cultos futuros. Crie um culto em Repertório &amp; Cultos para começar.</div>}
          {activePlans.map((plan) => {
            const planSlots = slotsByPlan.get(plan.id) ?? [];
            const selected = selectedPlanId === plan.id;
            const confirmed = planSlots.filter((slot) => slot.status === "confirmado").length;
            const pending = planSlots.filter((slot) => slot.status === "pendente").length;
            return (
              <article className={`schedule-plan-card${selected ? " is-open" : ""}`} key={plan.id}>
                <button type="button" className="schedule-plan-header" aria-expanded={selected} onClick={() => setSelectedPlanId(selected ? null : plan.id)}>
                  <span><strong>{plan.titulo}</strong><small>{formatDate(plan.data)} · {plan.horarioInicio}</small></span>
                  <span className="schedule-plan-counts">{confirmed} confirmados · {pending} pendentes <b>{selected ? "−" : "+"}</b></span>
                </button>
                {selected && (
                  <div className="schedule-plan-content">
                    <div className="schedule-plan-toolbar">
                      <p>{planSlots.length ? `${planSlots.length} integrante(s) escalado(s)` : "Nenhum integrante escalado ainda."}</p>
                      <div>
                        <button type="button" className="secondary-button" onClick={() => void copySchedule(plan)}>Copiar Escala para WhatsApp</button>
                        {canManage && <button type="button" className="primary-button" onClick={() => setShowAssignment(true)}>+ Escalar Integrante</button>}
                      </div>
                    </div>
                    {planSlots.length === 0 ? <div className="service-empty">A escala deste culto está vazia.</div> : (
                      <div className="schedule-role-groups">
                        {MINISTRY_ROLES.map((role) => {
                          const roleSlots = planSlots.filter((slot) => slot.funcao === role);
                          if (roleSlots.length === 0) return null;
                          return (
                            <section className="schedule-role-group" key={role}>
                              <h3>{role}</h3>
                              {roleSlots.map((slot) => {
                                const member = memberById.get(slot.memberId);
                                const canRespond = activeMember?.id === slot.memberId;
                                return (
                                  <div className="schedule-slot-row" key={slot.id}>
                                    <div className="schedule-slot-person"><strong>{member?.nome ?? "Integrante removido"}</strong>{member?.telefone && <span>{member.telefone}</span>}</div>
                                    <span className={`schedule-status ${slot.status}`}>{statusLabel(slot.status)}</span>
                                    {slot.status === "recusado" && slot.motivoRecusa && <small className="schedule-refusal-reason">{slot.motivoRecusa}</small>}
                                    {canRespond && (
                                      <div className="schedule-response-actions">
                                        <button type="button" className="schedule-confirm-button" onClick={() => void updateStatus(slot, "confirmado")}>Confirmar Presença</button>
                                        <button type="button" className="schedule-decline-button" onClick={() => void updateStatus(slot, "recusado")}>Recusar</button>
                                      </div>
                                    )}
                                    {canManage && <button type="button" className="service-delete-button" onClick={() => void remove(slot)}>Remover</button>}
                                  </div>
                                );
                              })}
                            </section>
                          );
                        })}
                      </div>
                    )}
                    <div className="schedule-song-summary"><strong>Repertório</strong><span>{plan.itens.filter((item) => item.tipo === "song").map((item) => `${item.titulo}${item.tomEscolhido ? ` (${item.tomEscolhido})` : ""}`).join(" · ") || "Nenhuma música cadastrada"}</span></div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
      {tab === "availability" && (
        <AvailabilityPanel
          member={activeMember}
          unavailabilities={myUnavailabilities}
          period={availabilityPeriod}
          reason={availabilityReason}
          onPeriodChange={setAvailabilityPeriod}
          onReasonChange={setAvailabilityReason}
          onToggle={(date) => void toggleAvailability(date)}
        />
      )}
      {tab === "team" && (
        <TeamPanel
          members={members}
          canManage={canManage}
          onNew={() => { setEditingMember(null); setShowMemberForm(true); }}
          onEdit={(member) => { setEditingMember(member); setShowMemberForm(true); }}
          onDelete={(member) => void deleteMember(member)}
        />
      )}
      {showAssignment && selectedPlan && (
        <AssignmentModal
          plan={selectedPlan}
          members={activeMembers}
          slots={slotsByPlan.get(selectedPlan.id) ?? []}
          unavailabilities={unavailabilities}
          onClose={() => setShowAssignment(false)}
          onAssign={(memberId, role) => void assign(createSlot(selectedPlan.id, memberId, role))}
        />
      )}
      {showMemberForm && canManage && (
        <MemberModal
          member={editingMember}
          onClose={() => { setShowMemberForm(false); setEditingMember(null); }}
          onSave={(member) => void saveMember(member)}
        />
      )}
    </main>
  );
}

function AssignmentModal({
  plan,
  members,
  slots,
  unavailabilities,
  onClose,
  onAssign,
}: {
  plan: ServicePlan;
  members: MinistryMember[];
  slots: ServiceScheduleSlot[];
  unavailabilities: MemberUnavailability[];
  onClose: () => void;
  onAssign: (memberId: string, role: MinistryRole) => void;
}) {
  const [role, setRole] = useState<MinistryRole>("Vocal");
  const [query, setQuery] = useState("");
  const normalizedQuery = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const filteredMembers = members.filter((member) => `${member.nome} ${member.funcoes.join(" ")}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").includes(normalizedQuery));

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="service-modal assignment-modal" role="dialog" aria-modal="true" aria-labelledby="assignment-title">
        <div className="editor-header"><div><p className="eyebrow">ESCALAR EQUIPE</p><h2 id="assignment-title">{plan.titulo}</h2><p>{formatDate(plan.data)}</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">×</button></div>
        <label>Função
          <select value={role} onChange={(event) => setRole(event.target.value as MinistryRole)}>
            {MINISTRY_ROLES.map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
        </label>
        <label className="search-field"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filtrar integrantes" /></label>
        <div className="assignment-member-list">
          {filteredMembers.map((member) => {
            const unavailability = unavailabilities.find((item) => item.memberId === member.id && item.data === plan.data);
            const alreadyAssigned = slots.some((slot) => slot.memberId === member.id && slot.funcao === role);
            const hasRole = member.funcoes.includes(role) || role === "Outro";
            return (
              <article className={`assignment-member${unavailability ? " is-unavailable" : ""}`} key={member.id}>
                <div><strong>{member.nome}</strong><span>{member.funcoes.join(" · ")}</span></div>
                {unavailability ? (
                  <p className="unavailable-warning"><strong>Indisponível nesta data</strong><span>{unavailability.periodo || "Dia todo"}{unavailability.motivo ? ` · ${unavailability.motivo}` : ""}</span></p>
                ) : alreadyAssigned ? (
                  <span className="assignment-already">Já escalado(a)</span>
                ) : !hasRole ? (
                  <span className="assignment-role-warning">Função não cadastrada</span>
                ) : (
                  <button type="button" className="primary-button" onClick={() => onAssign(member.id, role)}>Escalar</button>
                )}
              </article>
            );
          })}
          {filteredMembers.length === 0 && <p className="service-empty">Nenhum integrante encontrado.</p>}
        </div>
        <div className="editor-footer"><button type="button" className="secondary-button" onClick={onClose}>Concluir</button></div>
      </section>
    </div>
  );
}

function AvailabilityPanel({
  member,
  unavailabilities,
  period,
  reason,
  onPeriodChange,
  onReasonChange,
  onToggle,
}: {
  member: MinistryMember | undefined;
  unavailabilities: MemberUnavailability[];
  period: MemberUnavailability["periodo"];
  reason: string;
  onPeriodChange: (value: MemberUnavailability["periodo"]) => void;
  onReasonChange: (value: string) => void;
  onToggle: (date: string) => void;
}) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = localDateValue();
  const dates = Array.from({ length: firstDay }, () => null as number | null)
    .concat(Array.from({ length: daysInMonth }, (_, index) => index + 1));
  const shortcuts = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index);
    return date;
  });
  const blockedByDate = new Map(unavailabilities.map((item) => [item.data, item]));

  return (
    <section className="availability-panel">
      <div className="availability-intro"><div><h2>Bloqueie os dias em que não poderá servir</h2><p>{member ? `Você está simulando ${member.nome}.` : "Escolha quem você é no seletor do menu superior."}</p></div></div>
      <div className="availability-controls">
        <label>Período<select value={period ?? "Dia todo"} onChange={(event) => onPeriodChange(event.target.value as MemberUnavailability["periodo"])}><option>Dia todo</option><option>Manhã</option><option>Noite</option></select></label>
        <label>Motivo (opcional)<input value={reason} onChange={(event) => onReasonChange(event.target.value)} placeholder="Ex.: viagem, trabalho" /></label>
      </div>
      <div className="availability-shortcuts">
        <strong>Próximos dias</strong>
        <div>{shortcuts.map((date) => {
          const value = localDateValue(date);
          const blocked = blockedByDate.has(value);
          const special = date.getDay() === 0 || date.getDay() === 3;
          return <button type="button" key={value} className={`${blocked ? "is-blocked" : ""}${special ? " is-service-day" : ""}`} disabled={!member} onClick={() => onToggle(value)}><span>{date.toLocaleDateString("pt-BR", { weekday: "short" })}</span><strong>{date.getDate()}</strong>{special && <small>{date.getDay() === 0 ? "Culto" : "Quarta"}</small>}</button>;
        })}</div>
      </div>
      <div className="availability-calendar">
        <header><button type="button" className="icon-button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Mês anterior">‹</button><h3>{month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</h3><button type="button" className="icon-button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Próximo mês">›</button></header>
        <div className="availability-grid">
          {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((day) => <span className="availability-weekday" key={day}>{day}</span>)}
          {dates.map((day, index) => {
            if (day === null) return <span className="availability-calendar-empty" key={`empty-${index}`} />;
            const date = new Date(month.getFullYear(), month.getMonth(), day);
            const value = localDateValue(date);
            const record = blockedByDate.get(value);
            const isPast = value < today;
            return (
              <button type="button" key={value} className={`${record ? "is-blocked" : ""}${date.getDay() === 0 || date.getDay() === 3 ? " is-service-day" : ""}`} disabled={!member || isPast} onClick={() => onToggle(value)} title={record?.motivo || ""}>
                <strong>{day}</strong>{(date.getDay() === 0 || date.getDay() === 3) && <small>{date.getDay() === 0 ? "Culto" : "Quarta"}</small>}
              </button>
            );
          })}
        </div>
      </div>
      <section className="availability-list"><h3>Minhas datas bloqueadas</h3>
        {unavailabilities.length === 0 ? <p>Nenhuma indisponibilidade cadastrada.</p> : unavailabilities.map((item) => (
          <article key={item.id}><div><strong>{formatDate(item.data)}</strong><span>{item.periodo || "Dia todo"}{item.motivo ? ` · ${item.motivo}` : ""}</span></div><button type="button" className="secondary-button" onClick={() => onToggle(item.data)}>Desbloquear</button></article>
        ))}
      </section>
    </section>
  );
}

function TeamPanel({
  members,
  canManage,
  onNew,
  onEdit,
  onDelete,
}: {
  members: MinistryMember[];
  canManage: boolean;
  onNew: () => void;
  onEdit: (member: MinistryMember) => void;
  onDelete: (member: MinistryMember) => void;
}) {
  return (
    <section className="team-panel">
      <div className="team-panel-heading"><div><h2>Equipe do Ministério</h2><p>{members.filter((member) => member.ativo).length} integrante(s) ativo(s)</p></div>{canManage && <button type="button" className="primary-button" onClick={onNew}>+ Novo Integrante</button>}</div>
      <div className="team-member-list">
        {members.map((member) => (
          <article className={`team-member-card${member.ativo ? "" : " is-inactive"}`} key={member.id}>
            <div className="team-member-avatar">{member.nome.trim().charAt(0).toLocaleUpperCase("pt-BR")}</div>
            <div className="team-member-info"><h3>{member.nome} {!member.ativo && <span>Inativo</span>}</h3><p>{member.perfil === "lider" ? "Líder" : "Membro"}{member.telefone ? ` · ${member.telefone}` : ""}</p><div className="team-role-tags">{member.funcoes.map((role) => <span key={role}>{role}</span>)}</div></div>
            {canManage && <div className="team-member-actions"><button type="button" className="secondary-button" onClick={() => onEdit(member)}>Editar</button><button type="button" className="service-delete-button" onClick={() => onDelete(member)}>Excluir</button></div>}
          </article>
        ))}
        {members.length === 0 && <div className="service-empty">Nenhum integrante cadastrado.</div>}
      </div>
    </section>
  );
}

function MemberModal({
  member,
  onClose,
  onSave,
}: {
  member: MinistryMember | null;
  onClose: () => void;
  onSave: (member: MinistryMember) => void;
}) {
  const [name, setName] = useState(member?.nome ?? "");
  const [phone, setPhone] = useState(member?.telefone ?? "");
  const [profile, setProfile] = useState<MinistryMember["perfil"]>(member?.perfil ?? "membro");
  const [active, setActive] = useState(member?.ativo ?? true);
  const [roles, setRoles] = useState<MinistryRole[]>(member?.funcoes ?? []);
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Informe o nome do integrante.");
      return;
    }
    if (roles.length === 0) {
      setError("Selecione ao menos uma função.");
      return;
    }
    onSave({
      id: member?.id ?? crypto.randomUUID(),
      nome: name.trim(),
      ...(phone.trim() ? { telefone: phone.trim() } : {}),
      funcoes: roles,
      ativo: active,
      perfil: profile,
    });
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <form className="service-modal member-modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="member-modal-title">
        <div className="editor-header"><div><p className="eyebrow">EQUIPE DO MINISTÉRIO</p><h2 id="member-modal-title">{member ? "Editar integrante" : "Novo integrante"}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">×</button></div>
        <label>Nome<input autoFocus value={name} onChange={(event) => setName(event.target.value)} /></label>
        <div className="service-form-row"><label>Telefone<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label>Perfil<select value={profile} onChange={(event) => setProfile(event.target.value as MinistryMember["perfil"])}><option value="membro">Membro</option><option value="lider">Líder</option></select></label></div>
        <fieldset className="member-role-options"><legend>Funções (selecione todas que se aplicam)</legend>{MINISTRY_ROLES.map((role) => <label key={role}><input type="checkbox" checked={roles.includes(role)} onChange={(event) => setRoles((current) => event.target.checked ? [...current, role] : current.filter((item) => item !== role))} />{role}</label>)}</fieldset>
        <label className="member-active-toggle"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Integrante ativo</label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="editor-footer"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button">Salvar Integrante</button></div>
      </form>
    </div>
  );
}
