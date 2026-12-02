import type { ServicePlanItem } from "../types/cantus";

export interface TimelineItem extends ServicePlanItem {
  horarioPrevistoInicio: string;
  horarioPrevistoFim: string;
}

export interface CalculatedTimeline {
  itens: TimelineItem[];
  horarioTotalTermino: string;
  duracaoTotalMinutos: number;
}

function formatClock(totalMinutes: number): string {
  const minutesInDay = 24 * 60;
  const normalized = ((totalMinutes % minutesInDay) + minutesInDay) % minutesInDay;
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

function parseClock(value: string): number {
  const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) throw new RangeError(`Horário de início inválido: ${value}.`);
  return Number(match[1]) * 60 + Number(match[2]);
}

export function calculateTimeline(horarioInicio: string, itens: ServicePlanItem[]): CalculatedTimeline {
  let elapsedSeconds = 0;
  const startMinutes = parseClock(horarioInicio);
  const timeline = [...itens]
    .sort((first, second) => first.ordem - second.ordem)
    .map((item) => {
      if (!Number.isFinite(item.duracaoSegundos) || item.duracaoSegundos < 0) {
        throw new RangeError(`Duração inválida para "${item.titulo}".`);
      }
      const start = startMinutes + Math.ceil(elapsedSeconds / 60);
      elapsedSeconds += item.duracaoSegundos;
      const end = startMinutes + Math.ceil(elapsedSeconds / 60);
      return {
        ...item,
        horarioPrevistoInicio: formatClock(start),
        horarioPrevistoFim: formatClock(end),
      };
    });
  return {
    itens: timeline,
    horarioTotalTermino: formatClock(startMinutes + Math.ceil(elapsedSeconds / 60)),
    duracaoTotalMinutos: elapsedSeconds / 60,
  };
}
