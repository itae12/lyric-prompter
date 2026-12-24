export type LyricsHit = {
  id: number;
  title: string;
  artist: string;
  /** 녹음 길이(초). 모르면 0. */
  duration: number;
  lyrics: string;
};

const SEARCH_URL = 'https://lrclib.net/api/search';
const TIMEOUT_MS = 20_000;

/** LRC 형식에서 [00:12.34] 같은 시각 표시를 지운다. */
function stripTimestamps(lrc: string): string {
  return lrc.replace(/^(?:[ \t]*\[\d+:\d+(?:[.:]\d+)?\])+[ \t]*/gm, '');
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** 응답에서 가사가 있는 결과만 남긴다. 가사가 똑같은 결과는 첫 번째만 남긴다. */
export function toHits(data: unknown): LyricsHit[] {
  if (!Array.isArray(data)) throw new Error('가사 검색 응답의 형식이 다르다');
  const seen = new Set<string>();
  const hits: LyricsHit[] = [];
  for (const item of data) {
    if (typeof item !== 'object' || item === null) continue;
    const r = item as Record<string, unknown>;
    const lyrics = text(r.plainLyrics) || stripTimestamps(text(r.syncedLyrics)).trim();
    if (typeof r.id !== 'number' || !lyrics) continue;
    const key = lyrics.replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({
      id: r.id,
      title: text(r.trackName),
      artist: text(r.artistName),
      duration: typeof r.duration === 'number' ? r.duration : 0,
      lyrics,
    });
  }
  return hits;
}

/** LRCLIB에서 가사를 찾는다. 가수는 비워도 된다. */
export async function searchLyrics(
  title: string,
  artist: string,
  signal: AbortSignal,
  fetchFn: typeof fetch = fetch,
): Promise<LyricsHit[]> {
  const q = `${title.trim()} ${artist.trim()}`.trim();
  const res = await fetchFn(`${SEARCH_URL}?${new URLSearchParams({ q })}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  });
  if (!res.ok) throw new Error(`가사 검색 실패: HTTP ${res.status}`);
  return toHits(await res.json());
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
