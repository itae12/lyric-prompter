export type LyricLine = {
  /** 화면에 보여 줄 원문 줄 */
  text: string;
  /** 비교용 글자열 */
  norm: string;
  /** stream 안에서 이 줄이 시작하는 위치 */
  start: number;
  /** stream 안에서 이 줄이 끝나는 위치(이 위치는 포함하지 않는다) */
  end: number;
};

export type ParsedLyrics = {
  lines: LyricLine[];
  /** 모든 줄의 norm을 순서대로 이어 붙인 글자열 */
  stream: string;
};

/** 비교용 글자열을 만든다. NFC 정규화, 소문자, 글자와 숫자만 남긴다. */
export function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export function parseLyrics(raw: string): ParsedLyrics {
  const lines: LyricLine[] = [];
  let stream = '';
  for (const rawLine of raw.split(/\r?\n/)) {
    const text = rawLine.trim();
    const norm = normalize(text);
    if (norm.length === 0) continue; // 빈 줄과 문장부호만 있는 줄은 버린다
    lines.push({ text, norm, start: stream.length, end: stream.length + norm.length });
    stream += norm;
  }
  return { lines, stream };
}

/** pos가 들어 있는 줄 번호. 줄 i의 구간은 [start, end)이다. 끝을 넘으면 마지막 줄, 줄이 없으면 -1. */
export function lineIndexAt(parsed: ParsedLyrics, pos: number): number {
  const { lines } = parsed;
  if (lines.length === 0) return -1;
  for (let i = 0; i < lines.length; i++) {
    if (pos < lines[i].end) return i;
  }
  return lines.length - 1;
}
