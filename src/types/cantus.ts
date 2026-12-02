export interface SongSubject {
  grupo: string;
  subgrupo: string;
}

export interface SongBlock {
  tipo: string;
  linhas: string[];
}

export interface OtherHymnal {
  sigla: string;
  numero: string;
}

export interface HymnalSong {
  numero: number;
  secao: "hino" | "cantico";
  titulo: string;
  autor: string | null;
  ano: number | string | null;
  tom: string | null;
  titulo_original: string | null;
  referencia_biblica: string | null;
  outros_hinarios: OtherHymnal[];
  assuntos: SongSubject[];
  blocos: SongBlock[];
  cifra: string | null;
}

export interface ReferenceLink {
  tipo: "youtube" | "spotify" | "outro";
  titulo: string;
  url: string;
}

export interface SongArrangement {
  id: string;
  nome: string;
  tom: string;
  bpm?: number;
  compasso?: string;
  cifraChordPro: string;
  linksReferencia: ReferenceLink[];
  notasMusicais?: string;
}

export interface Song extends HymnalSong {
  bpm?: number;
  linksReferencia?: ReferenceLink[];
  arranjos?: SongArrangement[];
  customizada?: boolean;
}

export type ServiceItemType = "song" | "moment";

export interface TeamNotes {
  banda?: string;
  audio?: string;
  midia?: string;
}

export interface ServicePlanItem {
  id: string;
  ordem: number;
  tipo: ServiceItemType;
  titulo: string;
  duracaoSegundos: number;
  songNumero?: number;
  arrangementId?: string;
  tomEscolhido?: string;
  responsavel?: string;
  notas: TeamNotes;
}

export interface ServicePlan {
  id: string;
  titulo: string;
  data: string;
  horarioInicio: string;
  observacoesGerais?: string;
  itens: ServicePlanItem[];
  criadoEm: string;
}

export type MinistryRole =
  | "Ministro(a)"
  | "Vocal"
  | "Violão"
  | "Guitarra"
  | "Baixo"
  | "Bateria"
  | "Teclado"
  | "Áudio/Som"
  | "Mídia/Projeção"
  | "Outro";

export interface MinistryMember {
  id: string;
  nome: string;
  telefone?: string;
  funcoes: MinistryRole[];
  ativo: boolean;
  perfil: "lider" | "membro";
}

export interface MemberUnavailability {
  id: string;
  memberId: string;
  data: string;
  periodo?: "Dia todo" | "Manhã" | "Noite";
  motivo?: string;
}

export type ScheduleStatus = "pendente" | "confirmado" | "recusado";

export interface ServiceScheduleSlot {
  id: string;
  servicePlanId: string;
  memberId: string;
  funcao: MinistryRole;
  status: ScheduleStatus;
  motivoRecusa?: string;
  atualizadoEm: string;
}

export interface HymnalData {
  versao_fonte: string;
  total: number;
  assuntos: Array<SongSubject & { total: number }>;
  musicas: HymnalSong[];
}
