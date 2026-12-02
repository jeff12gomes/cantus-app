import {
  collection,
  doc,
  getDoc,
  getDocs,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { readStoredSongOverrides } from "./songService";
import { readStoredServicePlans } from "./servicePlanService";
import { readStoredScheduleData } from "./scheduleService";

const LEGACY_MIGRATION_ID = "legacy-local-storage-v1";

interface LegacyCollection {
  name: "songs" | "servicePlans" | "members" | "unavailabilities" | "schedules";
  records: Array<object & { id?: string; numero?: number }>;
  documentId: (record: object & { id?: string; numero?: number }) => string;
}

export async function migrateLegacyData(uid: string): Promise<number> {
  if (!db) throw new Error("Firestore não está configurado.");
  const migrationRef = doc(db, "users", uid, "meta", LEGACY_MIGRATION_ID);
  if ((await getDoc(migrationRef)).exists()) return 0;

  const scheduleData = readStoredScheduleData();
  const legacyCollections: LegacyCollection[] = [
    {
      name: "songs",
      records: readStoredSongOverrides(),
      documentId: (record) => String(record.numero),
    },
    {
      name: "servicePlans",
      records: readStoredServicePlans(),
      documentId: (record) => String(record.id),
    },
    {
      name: "members",
      records: scheduleData.members,
      documentId: (record) => String(record.id),
    },
    {
      name: "unavailabilities",
      records: scheduleData.unavailabilities,
      documentId: (record) => String(record.id),
    },
    {
      name: "schedules",
      records: scheduleData.schedules,
      documentId: (record) => String(record.id),
    },
  ];

  let imported = 0;
  for (const legacy of legacyCollections) {
    if (legacy.records.length === 0) continue;
    const target = collection(db, "users", uid, legacy.name);
    const existing = await getDocs(target);
    const existingIds = new Set(existing.docs.map((item) => item.id));
    const pending = legacy.records.filter((record) => !existingIds.has(legacy.documentId(record)));
    for (let offset = 0; offset < pending.length; offset += 450) {
      const batch = writeBatch(db);
      for (const record of pending.slice(offset, offset + 450)) {
        batch.set(
          doc(target, legacy.documentId(record)),
          record as unknown as DocumentData,
        );
      }
      await batch.commit();
      imported += Math.min(450, pending.length - offset);
    }
  }

  await writeBatch(db).set(migrationRef, {
    completedAt: new Date().toISOString(),
    imported,
  }).commit();
  return imported;
}
