import type {
  MemberUnavailability,
  MinistryMember,
  MinistryRole,
  ScheduleStatus,
  ServiceScheduleSlot,
} from "../types/cantus";
import { FirebaseScheduleRepository } from "./firebaseRepositories";

export const MEMBERS_STORAGE_KEY = "cantus_members_v2";
export const UNAVAILABILITY_STORAGE_KEY = "cantus_unavailability_v2";
export const SCHEDULES_STORAGE_KEY = "cantus_schedules_v2";
export const MINISTRY_ROLES: MinistryRole[] = [
  "Ministro(a)", "Vocal", "Violão", "Guitarra", "Baixo",
  "Bateria", "Teclado", "Áudio/Som", "Mídia/Projeção", "Outro",
];

export interface IScheduleRepository {
  getMembers(): Promise<MinistryMember[]>;
  saveMember(member: MinistryMember): Promise<MinistryMember>;
  deleteMember(id: string): Promise<void>;
  getUnavailabilities(): Promise<MemberUnavailability[]>;
  toggleUnavailability(memberId: string, data: string, periodo?: MemberUnavailability["periodo"], motivo?: string): Promise<MemberUnavailability | undefined>;
  isMemberUnavailable(memberId: string, data: string): Promise<boolean>;
  getSchedulesByPlan(servicePlanId: string): Promise<ServiceScheduleSlot[]>;
  getAllSchedules(): Promise<ServiceScheduleSlot[]>;
  assignMember(slot: ServiceScheduleSlot): Promise<ServiceScheduleSlot>;
  removeAssignment(slotId: string): Promise<void>;
  updateScheduleStatus(slotId: string, status: ScheduleStatus, motivoRecusa?: string): Promise<ServiceScheduleSlot>;
}

function isMember(value: unknown): value is MinistryMember {
  if (!value || typeof value !== "object") return false;
  const member = value as Partial<MinistryMember>;
  return typeof member.id === "string" && typeof member.nome === "string" &&
    Array.isArray(member.funcoes) && member.funcoes.every((role) => MINISTRY_ROLES.includes(role)) &&
    typeof member.ativo === "boolean" && (member.perfil === "lider" || member.perfil === "membro") &&
    (member.telefone === undefined || typeof member.telefone === "string");
}

function isUnavailability(value: unknown): value is MemberUnavailability {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<MemberUnavailability>;
  return typeof item.id === "string" && typeof item.memberId === "string" &&
    typeof item.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.data) &&
    (item.periodo === undefined || ["Dia todo", "Manhã", "Noite"].includes(item.periodo)) &&
    (item.motivo === undefined || typeof item.motivo === "string");
}

function isSchedule(value: unknown): value is ServiceScheduleSlot {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ServiceScheduleSlot>;
  return typeof item.id === "string" && typeof item.servicePlanId === "string" &&
    typeof item.memberId === "string" && MINISTRY_ROLES.includes(item.funcao as MinistryRole) &&
    ["pendente", "confirmado", "recusado"].includes(item.status ?? "") &&
    typeof item.atualizadoEm === "string" &&
    (item.motivoRecusa === undefined || typeof item.motivoRecusa === "string");
}

export function readStoredScheduleData(): {
  members: MinistryMember[];
  unavailabilities: MemberUnavailability[];
  schedules: ServiceScheduleSlot[];
} {
  return {
    members: readStoredValues(MEMBERS_STORAGE_KEY, isMember, "integrantes"),
    unavailabilities: readStoredValues(UNAVAILABILITY_STORAGE_KEY, isUnavailability, "indisponibilidades"),
    schedules: readStoredValues(SCHEDULES_STORAGE_KEY, isSchedule, "escalas"),
  };
}

function readStoredValues<T>(key: string, predicate: (value: unknown) => value is T, label: string): T[] {
  const stored = localStorage.getItem(key);
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || parsed.some((value) => !predicate(value))) {
    throw new TypeError(`Os dados locais de ${label} estão em um formato inválido.`);
  }
  return parsed;
}

function seedMembers(): MinistryMember[] {
  return [
    { id: crypto.randomUUID(), nome: "Ana Martins", telefone: "(11) 99999-1001", funcoes: ["Vocal", "Ministro(a)"], ativo: true, perfil: "lider" },
    { id: crypto.randomUUID(), nome: "João Silva", telefone: "(11) 99999-1002", funcoes: ["Violão", "Guitarra"], ativo: true, perfil: "membro" },
    { id: crypto.randomUUID(), nome: "Beatriz Costa", telefone: "(11) 99999-1003", funcoes: ["Vocal"], ativo: true, perfil: "membro" },
    { id: crypto.randomUUID(), nome: "Rafael Souza", telefone: "(11) 99999-1004", funcoes: ["Baixo", "Áudio/Som"], ativo: true, perfil: "membro" },
    { id: crypto.randomUUID(), nome: "Lucas Oliveira", telefone: "(11) 99999-1005", funcoes: ["Bateria"], ativo: true, perfil: "membro" },
    { id: crypto.randomUUID(), nome: "Mariana Lima", telefone: "(11) 99999-1006", funcoes: ["Teclado", "Mídia/Projeção"], ativo: true, perfil: "membro" },
  ];
}

export class LocalStorageScheduleRepository implements IScheduleRepository {
  private read<T>(key: string, predicate: (value: unknown) => value is T, label: string): T[] {
    return readStoredValues(key, predicate, label);
  }

  private write<T>(key: string, values: T[]): void {
    localStorage.setItem(key, JSON.stringify(values));
  }

  async getMembers(): Promise<MinistryMember[]> {
    if (localStorage.getItem(MEMBERS_STORAGE_KEY) !== null) return this.read(MEMBERS_STORAGE_KEY, isMember, "integrantes");
    const members = seedMembers();
    this.write(MEMBERS_STORAGE_KEY, members);
    return members;
  }

  async saveMember(member: MinistryMember): Promise<MinistryMember> {
    if (!isMember(member)) throw new TypeError("Os dados do integrante são inválidos.");
    const members = await this.getMembers();
    const index = members.findIndex((item) => item.id === member.id);
    if (index < 0) members.push(member);
    else members[index] = member;
    this.write(MEMBERS_STORAGE_KEY, members);
    return member;
  }

  async deleteMember(id: string): Promise<void> {
    this.write(MEMBERS_STORAGE_KEY, (await this.getMembers()).filter((member) => member.id !== id));
    this.write(UNAVAILABILITY_STORAGE_KEY, (await this.getUnavailabilities()).filter((item) => item.memberId !== id));
    this.write(SCHEDULES_STORAGE_KEY, (await this.getAllSchedules()).filter((item) => item.memberId !== id));
  }

  async getUnavailabilities(): Promise<MemberUnavailability[]> {
    if (localStorage.getItem(UNAVAILABILITY_STORAGE_KEY) !== null) {
      return this.read(UNAVAILABILITY_STORAGE_KEY, isUnavailability, "indisponibilidades");
    }
    const members = await this.getMembers();
    const nextSunday = new Date();
    nextSunday.setDate(nextSunday.getDate() + ((7 - nextSunday.getDay()) % 7 || 7));
    const data = `${nextSunday.getFullYear()}-${String(nextSunday.getMonth() + 1).padStart(2, "0")}-${String(nextSunday.getDate()).padStart(2, "0")}`;
    const example = members.find((member) => member.nome === "João Silva");
    const seeded = example ? [{
      id: crypto.randomUUID(),
      memberId: example.id,
      data,
      periodo: "Noite" as const,
      motivo: "Viagem (exemplo de bloqueio)",
    }] : [];
    this.write(UNAVAILABILITY_STORAGE_KEY, seeded);
    return seeded;
  }

  async toggleUnavailability(
    memberId: string,
    data: string,
    periodo: MemberUnavailability["periodo"] = "Dia todo",
    motivo?: string,
  ): Promise<MemberUnavailability | undefined> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new TypeError("A data da indisponibilidade deve estar no formato YYYY-MM-DD.");
    const member = (await this.getMembers()).find((item) => item.id === memberId);
    if (!member) throw new Error(`Integrante ${memberId} não encontrado.`);
    const records = await this.getUnavailabilities();
    const existing = records.find((item) => item.memberId === memberId && item.data === data && (item.periodo ?? "Dia todo") === periodo);
    if (existing) {
      this.write(UNAVAILABILITY_STORAGE_KEY, records.filter((item) => item.id !== existing.id));
      return undefined;
    }
    const record: MemberUnavailability = {
      id: crypto.randomUUID(),
      memberId,
      data,
      periodo,
      ...(motivo?.trim() ? { motivo: motivo.trim() } : {}),
    };
    this.write(UNAVAILABILITY_STORAGE_KEY, [...records, record]);
    return record;
  }

  async isMemberUnavailable(memberId: string, data: string): Promise<boolean> {
    return (await this.getUnavailabilities()).some((item) => item.memberId === memberId && item.data === data);
  }

  async getSchedulesByPlan(servicePlanId: string): Promise<ServiceScheduleSlot[]> {
    return (await this.getAllSchedules()).filter((slot) => slot.servicePlanId === servicePlanId);
  }

  async getAllSchedules(): Promise<ServiceScheduleSlot[]> {
    return this.read(SCHEDULES_STORAGE_KEY, isSchedule, "escalas");
  }

  async assignMember(slot: ServiceScheduleSlot): Promise<ServiceScheduleSlot> {
    if (!isSchedule(slot)) throw new TypeError("Os dados da escala são inválidos.");
    const schedules = await this.getAllSchedules();
    const duplicate = schedules.find((item) => item.servicePlanId === slot.servicePlanId && item.memberId === slot.memberId && item.funcao === slot.funcao);
    if (duplicate) return duplicate;
    this.write(SCHEDULES_STORAGE_KEY, [...schedules, slot]);
    return slot;
  }

  async removeAssignment(slotId: string): Promise<void> {
    this.write(SCHEDULES_STORAGE_KEY, (await this.getAllSchedules()).filter((slot) => slot.id !== slotId));
  }

  async updateScheduleStatus(slotId: string, status: ScheduleStatus, motivoRecusa?: string): Promise<ServiceScheduleSlot> {
    if (!["pendente", "confirmado", "recusado"].includes(status)) throw new TypeError("Status de escala inválido.");
    const schedules = await this.getAllSchedules();
    const index = schedules.findIndex((slot) => slot.id === slotId);
    if (index < 0) throw new Error(`Escala ${slotId} não encontrada.`);
    const updated: ServiceScheduleSlot = {
      ...schedules[index],
      status,
      atualizadoEm: new Date().toISOString(),
      ...(status === "recusado" && motivoRecusa?.trim() ? { motivoRecusa: motivoRecusa.trim() } : { motivoRecusa: undefined }),
    };
    schedules[index] = updated;
    this.write(SCHEDULES_STORAGE_KEY, schedules);
    return updated;
  }
}

export const localScheduleRepository = new LocalStorageScheduleRepository();
export const scheduleRepository: IScheduleRepository =
  new FirebaseScheduleRepository(localScheduleRepository);
