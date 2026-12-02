import hymnalDataUrl from "../../data/hinario.json?url";
import type { Song, SongArrangement, HymnalData, HymnalSong } from "../types/cantus";
import { FirebaseSongRepository } from "./firebaseRepositories";

export const SONG_STORAGE_KEY = "cantus_custom_songs_v2";

export interface ISongRepository {
  getAllSongs(): Promise<Song[]>;
  getSongByNumber(number: number): Promise<Song | undefined>;
  saveSong(song: Song): Promise<Song>;
  saveArrangement(songNumber: number, arrangement: SongArrangement): Promise<Song>;
  deleteArrangement(songNumber: number, arrangementId: string): Promise<Song>;
}

export function readStoredSongOverrides(): Song[] {
  const stored = localStorage.getItem(SONG_STORAGE_KEY);
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || parsed.some((song) => !isSong(song))) {
    throw new TypeError("Os dados de músicas locais estão em um formato inválido.");
  }
  return parsed;
}

function isSong(value: unknown): value is Song {
  if (!value || typeof value !== "object") return false;
  const song = value as Partial<Song>;
  return Number.isInteger(song.numero) && typeof song.titulo === "string" &&
    (song.secao === "hino" || song.secao === "cantico") && Array.isArray(song.blocos);
}

export class LocalStorageSongRepository implements ISongRepository {
  private hymnalDataPromise?: Promise<HymnalData>;

  private loadHymnalData(): Promise<HymnalData> {
    this.hymnalDataPromise ??= fetch(hymnalDataUrl).then(async (response) => {
      if (!response.ok) throw new Error(`Falha ao carregar o hinário (${response.status}).`);
      return await response.json() as HymnalData;
    }).catch((error: unknown) => {
      this.hymnalDataPromise = undefined;
      throw error;
    });
    return this.hymnalDataPromise;
  }

  private readEdits(): Song[] {
    return readStoredSongOverrides();
  }

  private writeEdits(songs: Song[]): void {
    localStorage.setItem(SONG_STORAGE_KEY, JSON.stringify(songs));
  }

  async getAllSongs(): Promise<Song[]> {
    const data = await this.loadHymnalData();
    const edits = this.readEdits();
    const byNumber = new Map<number, Song>();
    for (const original of data.musicas as HymnalSong[]) byNumber.set(original.numero, original);
    for (const edited of edits) byNumber.set(edited.numero, edited);
    return [...byNumber.values()].sort((first, second) =>
      first.titulo.localeCompare(second.titulo, "pt-BR", { sensitivity: "base" })
    );
  }

  async getSongByNumber(number: number): Promise<Song | undefined> {
    return (await this.getAllSongs()).find((song) => song.numero === number);
  }

  async saveSong(song: Song): Promise<Song> {
    const data = await this.loadHymnalData();
    const edits = this.readEdits();
    const original = (data.musicas as HymnalSong[]).find((item) => item.numero === song.numero);
    const nextSong: Song = { ...original, ...song, customizada: !original || song.customizada };
    const existingIndex = edits.findIndex((item) => item.numero === song.numero);
    if (existingIndex < 0) edits.push(nextSong);
    else edits[existingIndex] = nextSong;
    this.writeEdits(edits);
    return nextSong;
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

export const localSongRepository = new LocalStorageSongRepository();
export const songRepository: ISongRepository = new FirebaseSongRepository(localSongRepository);
