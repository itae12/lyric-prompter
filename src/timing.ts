export type Timing = {
  /** 줄마다 시작 시각(초) */
  times: number[];
  /** 확실하지 않은 시각이면 true */
  guessed: boolean[];
};

/** 줄을 눌렀을 때 첫 글자가 잘리지 않게, 줄 시작보다 조금 앞에서 재생한다. */
export const LEAD_SEC = 0.3;

/** 재생 위치에서 부르고 있는 줄. 첫 줄 전이면 -1. */
export function lineAtTime(times: number[], sec: number): number {
  let line = -1;
  for (let i = 0; i < times.length; i++) if (times[i] <= sec + 0.05) line = i;
  return line;
}

/** 줄 하나의 시작 시각을 정한다. 순서가 뒤집히면 확실하지 않은 줄만 밀어 맞춘다. */
export function setLineTime(t: Timing, line: number, sec: number): Timing {
  const at = Math.max(0, sec);
  const guessed = t.guessed.map((g, i) => (i === line ? false : g));
  const times = t.times.map((v, i) => {
    if (i === line) return at;
    if (!guessed[i]) return v;
    return i < line ? Math.min(v, at) : Math.max(v, at);
  });
  return { times, guessed };
}

/** 줄 시각이 아직 없는 곡: 모든 줄을 0초, 확실하지 않음으로 둔다. */
export function emptyTiming(lines: number): Timing {
  return { times: Array<number>(lines).fill(0), guessed: Array<boolean>(lines).fill(true) };
}

/** 저장된 시각이 지금 가사의 줄 수와 맞을 때만 쓴다. */
export function validTiming(value: unknown, lines: number): Timing | null {
  if (typeof value !== 'object' || value === null) return null;
  const { times, guessed } = value as Record<string, unknown>;
  if (!Array.isArray(times) || times.length !== lines || !times.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0)) {
    return null;
  }
  const g = Array.isArray(guessed) && guessed.length === lines ? guessed.map(Boolean) : times.map(() => false);
  return { times: times as number[], guessed: g };
}

export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
