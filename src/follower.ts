import { lineIndexAt, type ParsedLyrics } from './lyrics';

export const FOLLOWER = {
  /** 질의로 쓰는 최근 인식 글자 수 */
  QUERY_LEN: 12,
  /** 질의가 이보다 짧으면 위치를 바꾸지 않는다 */
  MIN_QUERY_LEN: 4,
  /** 점수를 나눌 때 질의 길이를 최소 이 값으로 본다. 짧은 질의가 우연히 맞는 것을 막는다 */
  SCORE_MIN_LEN: 8,
  /** 검색 범위를 현재 위치에서 뒤로 여는 글자 수. QUERY_LEN보다 커야 한다 */
  BACK_CHARS: 20,
  /** 검색 범위를 현재 줄에서 앞으로 여는 줄 수 */
  AHEAD_LINES: 3,
  MATCH_THRESHOLD: 0.5,
  TIE_EPSILON: 0.05,
} as const;

const MATCH = 2;
const MISMATCH = -1;
const GAP = -1;

export type FollowerState = {
  /** 가사 stream에서 지금까지 부른 위치(매칭 위치) */
  pos: number;
  /** 정규화된 인식 글자 중 앞에서 이 길이만큼은 질의에 쓰지 않는다(손으로 옮긴 시점까지의 글자) */
  ignoreBefore: number;
};

export const initialFollower: FollowerState = { pos: 0, ignoreBefore: 0 };

/**
 * query의 끝을 text의 각 위치 j에 맞췄을 때의 최고 점수 scores[j]를 돌려준다(j = 0..text.length).
 * - text 쪽은 어디서 시작해도 감점하지 않는다.
 * - query의 앞부분은 버려도 감점하지 않는다(점수 하한 0). 최근 글자가 더 중요하기 때문이다.
 */
export function alignEndScores(query: string, text: string): number[] {
  const n = text.length;
  let prev = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= query.length; i++) {
    const cur = new Array<number>(n + 1);
    cur[0] = 0;
    for (let j = 1; j <= n; j++) {
      const diag = prev[j - 1] + (query[i - 1] === text[j - 1] ? MATCH : MISMATCH);
      const up = prev[j] + GAP; // query 글자가 text에 없다
      const left = cur[j - 1] + GAP; // text 글자를 건너뛴다
      cur[j] = Math.max(0, diag, up, left);
    }
    prev = cur;
  }
  return prev;
}

/**
 * 점수 목록에서 끝 위치를 고른다. 최고 점수가 기준보다 낮으면 null.
 * 최고 점수와 TIE_EPSILON 이내인 봉우리가 여럿이면 anchor에 가장 가까운 것을 고른다.
 */
export function pickEnd(scores: number[], queryLen: number, anchor: number): number | null {
  const denom = 2 * Math.max(queryLen, FOLLOWER.SCORE_MIN_LEN);
  const best = Math.max(...scores) / denom;
  if (best < FOLLOWER.MATCH_THRESHOLD) return null;
  let chosen = -1;
  for (let j = 0; j < scores.length; j++) {
    const s = scores[j];
    const isPeak = (j === 0 || s >= scores[j - 1]) && (j === scores.length - 1 || s >= scores[j + 1]);
    if (!isPeak || s / denom < best - FOLLOWER.TIE_EPSILON) continue;
    if (chosen === -1 || Math.abs(j - anchor) < Math.abs(chosen - anchor)) chosen = j;
  }
  return chosen;
}

/** 지금까지 인식된 글자(정규화된 것)로 매칭 위치를 갱신한다. 위치는 뒤로 가지 않는다. */
export function follow(parsed: ParsedLyrics, state: FollowerState, heardNorm: string): FollowerState {
  const ignoreBefore = Math.min(state.ignoreBefore, heardNorm.length);
  const unchanged: FollowerState = { pos: state.pos, ignoreBefore };
  const query = heardNorm.slice(ignoreBefore).slice(-FOLLOWER.QUERY_LEN);
  if (query.length < FOLLOWER.MIN_QUERY_LEN || parsed.lines.length === 0) return unchanged;

  const curLine = lineIndexAt(parsed, state.pos);
  const lastLine = Math.min(parsed.lines.length - 1, curLine + FOLLOWER.AHEAD_LINES);
  const winStart = Math.max(0, state.pos - FOLLOWER.BACK_CHARS);
  const text = parsed.stream.slice(winStart, parsed.lines[lastLine].end);

  const end = pickEnd(alignEndScores(query, text), query.length, state.pos - winStart);
  if (end === null) return unchanged;
  return { pos: Math.max(state.pos, winStart + end), ignoreBefore };
}

/** 손으로 줄을 옮긴다. 위치를 그 줄의 시작으로 바꾸고, 그때까지 인식된 글자는 질의에서 뺀다. */
export function jumpFollower(parsed: ParsedLyrics, line: number, heardNorm: string): FollowerState {
  return { pos: parsed.lines[line]?.start ?? 0, ignoreBefore: heardNorm.length };
}
