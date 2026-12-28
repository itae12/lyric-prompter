import type { Timing } from './timing';

export type SongLang = 'ko-KR' | 'en-US' | 'ja-JP' | 'it-IT' | 'de-DE' | 'fr-FR' | 'es-ES';

export const LANG_LABELS: Record<SongLang, string> = {
  'ko-KR': '한국어',
  'en-US': 'English',
  'ja-JP': '日本語',
  'it-IT': 'Italiano',
  'de-DE': 'Deutsch',
  'fr-FR': 'Français',
  'es-ES': 'Español',
};

export type Song = {
  id: string;
  title: string;
  lang: SongLang;
  /** 사용자가 입력한 가사 원문 */
  lyrics: string;
  updatedAt: number;
  /** 이 기기에 저장한 음원이 있으면 true. 음원은 audioStore에 있다. */
  hasAudio?: boolean;
  /** 음원에서 줄마다 시작하는 시각 */
  timing?: Timing;
};

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const SONGS_KEY = 'prompter.songs.v1';
const LATENCY_KEY = 'prompter.latency.v1';

function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // 사생활 보호 모드 등에서 접근이 막힐 수 있다
  }
}

function readJson(storage: StorageLike | null, key: string): unknown {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(storage: StorageLike | null, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 공간이 없거나 막혀 있으면 저장하지 않는다
  }
}

function isSong(value: unknown): value is Song {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    typeof s.title === 'string' &&
    typeof s.lyrics === 'string' &&
    typeof s.updatedAt === 'number' &&
    typeof s.lang === 'string' &&
    Object.hasOwn(LANG_LABELS, s.lang)
  );
}

export function loadSongs(storage: StorageLike | null = browserStorage()): Song[] {
  const data = readJson(storage, SONGS_KEY);
  return Array.isArray(data) ? data.filter(isSong) : [];
}

export function saveSongs(songs: Song[], storage: StorageLike | null = browserStorage()): void {
  writeJson(storage, SONGS_KEY, songs);
}

export function loadLatencySamples(storage: StorageLike | null = browserStorage()): number[] {
  const data = readJson(storage, LATENCY_KEY);
  return Array.isArray(data) ? data.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : [];
}

export function saveLatencySamples(samples: number[], storage: StorageLike | null = browserStorage()): void {
  writeJson(storage, LATENCY_KEY, samples);
}
