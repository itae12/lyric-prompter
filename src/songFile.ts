import type { StoredAudio } from './audioStore';
import { parseLyrics } from './lyrics';
import { LANG_LABELS, type Song, type SongLang } from './store';
import { validTiming } from './timing';

/** 맥북 앱이 내보낸 곡 파일. 가사, 줄 시각, 음원을 한 파일에 담는다. */
export type ImportedSong = { song: Song; audio: StoredAudio };

export function parseSongFile(text: string, now: number): ImportedSong[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('곡 파일이 아닙니다.');
  }
  const { format, songs } = (data ?? {}) as Record<string, unknown>;
  if (format !== 'lyric-prompter' || !Array.isArray(songs)) throw new Error('곡 파일이 아닙니다.');
  return songs.map((raw) => {
    const s = (raw ?? {}) as Record<string, unknown>;
    const audio = (s.audio ?? {}) as Record<string, unknown>;
    if (typeof s.id !== 'string' || typeof s.title !== 'string' || typeof s.lyrics !== 'string') throw new Error('곡 파일이 깨졌습니다.');
    if (typeof s.lang !== 'string' || !Object.hasOwn(LANG_LABELS, s.lang)) throw new Error(`'${s.title}'의 언어를 지원하지 않습니다.`);
    if (typeof audio.data !== 'string' || typeof audio.type !== 'string') throw new Error(`'${s.title}'에 음원이 없습니다.`);
    const timing = validTiming(s.timing, parseLyrics(s.lyrics).lines.length);
    return {
      song: { id: s.id, title: s.title, lang: s.lang as SongLang, lyrics: s.lyrics, updatedAt: now, hasAudio: true, ...(timing && { timing }) },
      audio: { type: audio.type, data: fromBase64(audio.data) },
    };
  });
}

function fromBase64(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
