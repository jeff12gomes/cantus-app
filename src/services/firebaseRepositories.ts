import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import type {
  MemberUnavailability,
  MinistryMember,
  ScheduleStatus,
  ServicePlan,
  ServiceScheduleSlot,
  Song,
  SongArrangement,
} from "../types/cantus";
import type { ISongRepository } from "./songService";
import type { IServicePlanRepository } from "./servicePlanService";
import type { IScheduleRepository } from "./scheduleService";

type Workspace = { database: NonNullable<typeof db>; uid: string };
type CollectionName = "songs" | "servicePlans" | "members" | "unavailabilities" | "schedules";

function currentWorkspace(): Workspace | null {
  const uid = auth?.currentUser?.uid;
  return db && uid ? { database: db, uid } : null;
}

function collectionPath(workspace: Workspace, name: CollectionName) {
  return collection(workspace.database, "users", workspace.uid, name);
}

async function getRecords<T extends DocumentData>(
  workspace: Workspace,
  name: CollectionName,
): Promise<T[]> {
  const snapshot = await getDocs(collectionPath(workspace, name));
  return snapshot.docs.map((item) => item.data() as T);
}

async function saveRecord<T extends DocumentData>(
  workspace: Workspace,
  name: CollectionName,
  id: string,
  value: T,
): Promise<void> {
  await setDoc(doc(collectionPath(workspace, name), id), value);
}

export class FirebaseSongRepository implements ISongRepository {
  constructor(private readonly local: ISongRepository) {}

  async getAllSongs(): Promise<Song[]> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.getAllSongs();
    const [localSongs, cloudSongs] = await Promise.all([
      this.local.getAllSongs(),
      getRecords<Song & DocumentData>(workspace, "songs"),
    ]);
    const byNumber = new Map(localSongs.map((song) => [song.numero, song]));
    for (const song of cloudSongs) byNumber.set(song.numero, song);
    return [...byNumber.values()].sort((first, second) =>
      first.titulo.localeCompare(second.titulo, "pt-BR", { sensitivity: "base" })
    );
  }

  async getSongByNumber(number: number): Promise<Song | undefined> {
    return (await this.getAllSongs()).find((song) => song.numero === number);
  }

  async saveSong(song: Song): Promise<Song> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.saveSong(song);
    await saveRecord(workspace, "songs", String(song.numero), song);
    return song;
  }

  async saveArrangement(songNumber: number, arrangement: SongArrangement): Promise<Song> {
    const song = await this.getSongByNumber(songNumber);
    if (!song) throw new Error(`Música ${songNumber} não encontrada.`);
    const arrangements = [...(song.arranjos ?? [])];
    const index = arrangements.findIndex((item) => item.id === arrangement.id);
    if (index < 0) arrangements.push(arrangement);
    else arrangements[index] = arrangement;
    return this.saveSong({ ...song, arranjos: arrangements });
  }

  async deleteArrangement(songNumber: number, arrangementId: string): Promise<Song> {
    const song = await this.getSongByNumber(songNumber);
    if (!song) throw new Error(`Música ${songNumber} não encontrada.`);
    return this.saveSong({
      ...song,
      arranjos: (song.arranjos ?? []).filter((item) => item.id !== arrangementId),
    });
  }
}

export class FirebaseServicePlanRepository implements IServicePlanRepository {
  constructor(private readonly local: IServicePlanRepository) {}

  async getAllPlans(): Promise<ServicePlan[]> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.getAllPlans();
    const plans = await getRecords<ServicePlan & DocumentData>(workspace, "servicePlans");
    if (plans.length > 0) return plans.sort((a, b) => a.data.localeCompare(b.data));
    const localPlans = await this.local.getAllPlans();
    for (const plan of localPlans) await saveRecord(workspace, "servicePlans", plan.id, plan);
    return localPlans;
  }

  async getPlanById(id: string): Promise<ServicePlan | undefined> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.getPlanById(id);
    const snapshot = await getDoc(doc(collectionPath(workspace, "servicePlans"), id));
    return snapshot.exists() ? snapshot.data() as ServicePlan : undefined;
  }

  async savePlan(plan: ServicePlan): Promise<ServicePlan> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.savePlan(plan);
    await saveRecord(workspace, "servicePlans", plan.id, plan);
    return plan;
  }

  async deletePlan(id: string): Promise<void> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.deletePlan(id);
    await deleteDoc(doc(collectionPath(workspace, "servicePlans"), id));
  }

  async duplicatePlan(id: string): Promise<ServicePlan> {
    const original = await this.getPlanById(id);
    if (!original) throw new Error(`Culto ${id} não encontrado para duplicação.`);
    const nextDate = new Date(`${original.data}T12:00:00`);
    if (Number.isNaN(nextDate.getTime())) throw new Error("A data do culto não é válida para duplicação.");
    nextDate.setDate(nextDate.getDate() + 7);
    const duplicate: ServicePlan = {
      ...original,
      id: crypto.randomUUID(),
      titulo: `${original.titulo} (cópia)`,
      data: [
        nextDate.getFullYear(),
        String(nextDate.getMonth() + 1).padStart(2, "0"),
        String(nextDate.getDate()).padStart(2, "0"),
      ].join("-"),
      criadoEm: new Date().toISOString(),
      itens: original.itens.map((item, ordem) => ({
        ...item,
        id: crypto.randomUUID(),
        ordem,
        notas: { ...item.notas },
      })),
    };
    return this.savePlan(duplicate);
  }
}

export class FirebaseScheduleRepository implements IScheduleRepository {
  constructor(private readonly local: IScheduleRepository) {}

  async getMembers(): Promise<MinistryMember[]> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.getMembers();
    const members = await getRecords<MinistryMember & DocumentData>(workspace, "members");
    if (members.length > 0) return members;
    const localMembers = await this.local.getMembers();
    for (const member of localMembers) await saveRecord(workspace, "members", member.id, member);
    return localMembers;
  }

  async saveMember(member: MinistryMember): Promise<MinistryMember> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.saveMember(member);
    await saveRecord(workspace, "members", member.id, member);
    return member;
  }

  async deleteMember(id: string): Promise<void> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.deleteMember(id);
    const [unavailabilities, schedules] = await Promise.all([
      getRecords<MemberUnavailability & DocumentData>(workspace, "unavailabilities"),
      getRecords<ServiceScheduleSlot & DocumentData>(workspace, "schedules"),
    ]);
    const refs = [
      doc(collectionPath(workspace, "members"), id),
      ...unavailabilities.filter((item) => item.memberId === id)
        .map((item) => doc(collectionPath(workspace, "unavailabilities"), item.id)),
      ...schedules.filter((item) => item.memberId === id)
        .map((item) => doc(collectionPath(workspace, "schedules"), item.id)),
    ];
    for (let offset = 0; offset < refs.length; offset += 450) {
      const batch = writeBatch(workspace.database);
      for (const ref of refs.slice(offset, offset + 450)) batch.delete(ref);
      await batch.commit();
    }
  }

  async getUnavailabilities(): Promise<MemberUnavailability[]> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.getUnavailabilities();
    const items = await getRecords<MemberUnavailability & DocumentData>(workspace, "unavailabilities");
    if (items.length > 0) return items;
    const localItems = await this.local.getUnavailabilities();
    for (const item of localItems) await saveRecord(workspace, "unavailabilities", item.id, item);
    return localItems;
  }

  async toggleUnavailability(
    memberId: string,
    data: string,
    periodo: MemberUnavailability["periodo"] = "Dia todo",
    motivo?: string,
  ): Promise<MemberUnavailability | undefined> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.toggleUnavailability(memberId, data, periodo, motivo);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      throw new TypeError("A data da indisponibilidade deve estar no formato YYYY-MM-DD.");
    }
    if (!(await this.getMembers()).some((member) => member.id === memberId)) {
      throw new Error(`Integrante ${memberId} não encontrado.`);
    }
    const records = await this.getUnavailabilities();
    const existing = records.find((item) =>
      item.memberId === memberId && item.data === data && (item.periodo ?? "Dia todo") === periodo
    );
    if (existing) {
      await deleteDoc(doc(collectionPath(workspace, "unavailabilities"), existing.id));
      return undefined;
    }
    const record: MemberUnavailability = {
      id: crypto.randomUUID(),
      memberId,
      data,
      periodo,
      ...(motivo?.trim() ? { motivo: motivo.trim() } : {}),
    };
    await saveRecord(workspace, "unavailabilities", record.id, record);
    return record;
  }

  async isMemberUnavailable(memberId: string, data: string): Promise<boolean> {
    return (await this.getUnavailabilities()).some((item) => item.memberId === memberId && item.data === data);
  }

  async getSchedulesByPlan(servicePlanId: string): Promise<ServiceScheduleSlot[]> {
    return (await this.getAllSchedules()).filter((slot) => slot.servicePlanId === servicePlanId);
  }

  async getAllSchedules(): Promise<ServiceScheduleSlot[]> {
    const workspace = currentWorkspace();
    return workspace
      ? getRecords<ServiceScheduleSlot & DocumentData>(workspace, "schedules")
      : this.local.getAllSchedules();
  }

  async assignMember(slot: ServiceScheduleSlot): Promise<ServiceScheduleSlot> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.assignMember(slot);
    const schedules = await this.getAllSchedules();
    const duplicate = schedules.find((item) =>
      item.servicePlanId === slot.servicePlanId &&
      item.memberId === slot.memberId &&
      item.funcao === slot.funcao
    );
    if (duplicate) return duplicate;
    await saveRecord(workspace, "schedules", slot.id, slot);
    return slot;
  }

  async removeAssignment(slotId: string): Promise<void> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.removeAssignment(slotId);
    await deleteDoc(doc(collectionPath(workspace, "schedules"), slotId));
  }

  async updateScheduleStatus(
    slotId: string,
    status: ScheduleStatus,
    motivoRecusa?: string,
  ): Promise<ServiceScheduleSlot> {
    const workspace = currentWorkspace();
    if (!workspace) return this.local.updateScheduleStatus(slotId, status, motivoRecusa);
    if (!["pendente", "confirmado", "recusado"].includes(status)) {
      throw new TypeError("Status de escala inválido.");
    }
    const snapshot = await getDoc(doc(collectionPath(workspace, "schedules"), slotId));
    if (!snapshot.exists()) throw new Error(`Escala ${slotId} não encontrada.`);
    const updated: ServiceScheduleSlot = {
      ...snapshot.data() as ServiceScheduleSlot,
      status,
      atualizadoEm: new Date().toISOString(),
      ...(status === "recusado" && motivoRecusa?.trim()
        ? { motivoRecusa: motivoRecusa.trim() }
        : { motivoRecusa: undefined }),
    };
    await saveRecord(workspace, "schedules", slotId, updated);
    return updated;
  }
}
