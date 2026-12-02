import type { ServicePlan, ServicePlanItem } from "../types/cantus";
import { FirebaseServicePlanRepository } from "./firebaseRepositories";

export const SERVICE_PLAN_STORAGE_KEY = "cantus_service_plans_v2";

export interface IServicePlanRepository {
  getAllPlans(): Promise<ServicePlan[]>;
  getPlanById(id: string): Promise<ServicePlan | undefined>;
  savePlan(plan: ServicePlan): Promise<ServicePlan>;
  deletePlan(id: string): Promise<void>;
  duplicatePlan(id: string): Promise<ServicePlan>;
}

function isServicePlan(value: unknown): value is ServicePlan {
  if (!value || typeof value !== "object") return false;
  const plan = value as Partial<ServicePlan>;
  return typeof plan.id === "string" && typeof plan.titulo === "string" &&
    typeof plan.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(plan.data) &&
    typeof plan.horarioInicio === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(plan.horarioInicio) &&
    Array.isArray(plan.itens) && typeof plan.criadoEm === "string" &&
    plan.itens.every((item) => {
      if (!item || typeof item !== "object") return false;
      const serviceItem = item as Partial<ServicePlanItem>;
      return typeof serviceItem.id === "string" && Number.isInteger(serviceItem.ordem) &&
        (serviceItem.tipo === "song" || serviceItem.tipo === "moment") &&
        typeof serviceItem.titulo === "string" &&
        typeof serviceItem.duracaoSegundos === "number" &&
        Number.isFinite(serviceItem.duracaoSegundos) && serviceItem.duracaoSegundos >= 0 &&
        Boolean(serviceItem.notas && typeof serviceItem.notas === "object");
    });
}

export function readStoredServicePlans(): ServicePlan[] {
  const stored = localStorage.getItem(SERVICE_PLAN_STORAGE_KEY);
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || parsed.some((plan) => !isServicePlan(plan))) {
    throw new TypeError("Os dados dos cultos locais estão em um formato inválido.");
  }
  return parsed;
}

function createExamplePlan(): ServicePlan {
  const nextSunday = new Date();
  nextSunday.setDate(nextSunday.getDate() + ((7 - nextSunday.getDay()) % 7 || 7));
  const date = [
    nextSunday.getFullYear(),
    String(nextSunday.getMonth() + 1).padStart(2, "0"),
    String(nextSunday.getDate()).padStart(2, "0"),
  ].join("-");
  const items: ServicePlanItem[] = [
    { id: crypto.randomUUID(), ordem: 0, tipo: "moment", titulo: "Abertura e oração", duracaoSegundos: 300, responsavel: "Ministro", notas: { banda: "Preparar ambiente instrumental.", audio: "Microfone do dirigente aberto." } },
    { id: crypto.randomUUID(), ordem: 1, tipo: "song", titulo: "Santo, Santo, Santo", songNumero: 1, duracaoSegundos: 240, tomEscolhido: "D", notas: { banda: "Introdução instrumental de 4 compassos.", midia: "Exibir letra." } },
    { id: crypto.randomUUID(), ordem: 2, tipo: "moment", titulo: "Dízimos e ofertas", duracaoSegundos: 600, responsavel: "Pastor", notas: { audio: "Microfone do púlpito.", midia: "Exibir chave PIX da igreja." } },
    { id: crypto.randomUUID(), ordem: 3, tipo: "moment", titulo: "Palavra", duracaoSegundos: 1800, responsavel: "Pastor", notas: { audio: "Microfone do púlpito e retorno." } },
  ];
  return {
    id: crypto.randomUUID(),
    titulo: "Culto de Celebração - Domingo",
    data: date,
    horarioInicio: "19:00",
    observacoesGerais: "Plano de exemplo: ajuste a ordem e as equipes para o seu culto.",
    itens: items,
    criadoEm: new Date().toISOString(),
  };
}

export class LocalStorageServicePlanRepository implements IServicePlanRepository {
  private readPlans(): ServicePlan[] {
    return readStoredServicePlans();
  }

  private writePlans(plans: ServicePlan[]): void {
    localStorage.setItem(SERVICE_PLAN_STORAGE_KEY, JSON.stringify(plans));
  }

  async getAllPlans(): Promise<ServicePlan[]> {
    if (localStorage.getItem(SERVICE_PLAN_STORAGE_KEY) !== null) return this.readPlans();
    const plans = this.readPlans();
    if (plans.length > 0) return plans;
    const example = createExamplePlan();
    this.writePlans([example]);
    return [example];
  }

  async getPlanById(id: string): Promise<ServicePlan | undefined> {
    return (await this.getAllPlans()).find((plan) => plan.id === id);
  }

  async savePlan(plan: ServicePlan): Promise<ServicePlan> {
    const plans = this.readPlans();
    const index = plans.findIndex((item) => item.id === plan.id);
    if (index < 0) plans.push(plan);
    else plans[index] = plan;
    this.writePlans(plans);
    return plan;
  }

  async deletePlan(id: string): Promise<void> {
    this.writePlans(this.readPlans().filter((plan) => plan.id !== id));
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
      itens: original.itens.map((item, ordem) => ({ ...item, id: crypto.randomUUID(), ordem, notas: { ...item.notas } })),
    };
    const plans = this.readPlans();
    plans.push(duplicate);
    this.writePlans(plans);
    return duplicate;
  }
}

export const localServicePlanRepository = new LocalStorageServicePlanRepository();
export const servicePlanRepository: IServicePlanRepository =
  new FirebaseServicePlanRepository(localServicePlanRepository);
