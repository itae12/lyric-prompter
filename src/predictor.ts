import { lineIndexAt, type ParsedLyrics } from './lyrics';

export const PREDICTOR = {
  /** 노래 속도를 계산할 때 쓰는 최근 기록의 시간 폭 */
  SPEED_WINDOW_MS: 4000,
  /** 두 기록 사이가 이보다 길면 그전 기록을 버린다(간주 등) */
  GAP_RESET_MS: 2000,
  /** 마지막 매칭 후 이 시간이 지나면 추정 위치를 더 늘리지 않는다 */
  HOLD_MS: 1500,
  /** 줄 끝까지 남은 시간이 이 값 이하이면 다음 줄을 현재 줄로 한다 */
  LEAD_MS: 1000,
  /** 속도를 모를 때, 줄을 이 비율 이상 불렀으면 다음 줄을 현재 줄로 한다 */
  ADVANCE_RATIO: 0.7,
} as const;

export type MatchRecord = { t: number; pos: number };

export type PredictorState = {
  /** 매칭 위치가 바뀐 기록. 시각 순서. */
  history: MatchRecord[];
  /** 화면의 현재 줄. 자동으로는 뒤로 가지 않는다. */
  line: number;
};

export type PredictorView = {
  state: PredictorState;
  /** 지금 부르고 있다고 추정한 위치 */
  estPos: number;
  /** 노래 속도(글자/ms). 모르면 null. */
  speed: number | null;
};

export function initialPredictor(line = 0): PredictorState {
  return { history: [], line };
}

/** 매칭 위치가 바뀌었을 때 (도착 시각, 위치)를 기록한다. */
export function recordMatch(state: PredictorState, t: number, pos: number): PredictorState {
  const last = state.history[state.history.length - 1];
  const kept = last && t - last.t > PREDICTOR.GAP_RESET_MS ? [] : state.history;
  const history = [...kept, { t, pos }].filter((r) => t - r.t <= PREDICTOR.SPEED_WINDOW_MS);
  return { ...state, history };
}

/** 노래 속도(글자/ms). 기록이 2개보다 적거나 계산할 수 없으면 null. */
export function speedOf(history: MatchRecord[]): number | null {
  if (history.length < 2) return null;
  const first = history[0];
  const last = history[history.length - 1];
  const dt = last.t - first.t;
  if (dt <= 0) return null;
  const v = (last.pos - first.pos) / dt;
  return v > 0 ? v : null;
}

/**
 * 지금(now) 부르는 위치를 추정하고 현재 줄을 정한다.
 * 추정 위치 = 매칭 위치 + 속도 × (지연 시간 + 마지막 매칭 후 지난 시간(최대 HOLD_MS))
 */
export function tickPredictor(
  parsed: ParsedLyrics,
  state: PredictorState,
  now: number,
  latencyMs: number,
): PredictorView {
  const { lines } = parsed;
  if (lines.length === 0) return { state, estPos: 0, speed: null };

  const last = state.history[state.history.length - 1];
  const speed = speedOf(state.history);
  if (!last) {
    // 기록이 없으면(시작 직후, 손으로 옮긴 직후) 현재 줄에 머문다
    const line = Math.min(state.line, lines.length - 1);
    return { state: { ...state, line }, estPos: lines[line].start, speed };
  }

  // 추정 위치와 현재 줄은 매칭 위치가 있는 줄의 다음 줄을 넘지 않는다
  const capLine = Math.min(lines.length - 1, lineIndexAt(parsed, last.pos) + 1);
  const elapsed = Math.min(Math.max(0, now - last.t), PREDICTOR.HOLD_MS);
  const rawEst = speed === null ? last.pos : last.pos + speed * (latencyMs + elapsed);
  const estPos = Math.min(rawEst, lines[capLine].end);

  let idx = Math.min(lineIndexAt(parsed, estPos), capLine);
  const line = lines[idx];
  if (speed !== null) {
    if ((line.end - estPos) / speed <= PREDICTOR.LEAD_MS) idx += 1;
  } else if (estPos - line.start >= PREDICTOR.ADVANCE_RATIO * (line.end - line.start)) {
    idx += 1;
  }
  idx = Math.min(idx, capLine);

  return { state: { ...state, line: Math.max(state.line, idx) }, estPos, speed };
}
