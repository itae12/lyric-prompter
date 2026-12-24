export const LATENCY = {
  DEFAULT_L: 800,
  MIN_L: 150,
  MAX_L: 3000,
  MAX_SAMPLES: 9,
} as const;

/** 범위 안의 표본만 더하고, 최근 MAX_SAMPLES개만 남긴다. 표본을 버리면 같은 배열을 그대로 돌려준다. */
export function addLatencySample(samples: number[], sampleMs: number): number[] {
  if (!(sampleMs >= LATENCY.MIN_L && sampleMs <= LATENCY.MAX_L)) return samples;
  return [...samples, sampleMs].slice(-LATENCY.MAX_SAMPLES);
}

/** 표본의 중앙값. 표본이 없으면 DEFAULT_L. */
export function latencyOf(samples: number[]): number {
  if (samples.length === 0) return LATENCY.DEFAULT_L;
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** 노래 시작 시각과 그때의 인식 글자 길이. 노래 시작을 기다리는 중이면 onsetAt이 null이다. */
export type LatencyProbe = { onsetAt: number | null; heardLenAtOnset: number };

export const idleProbe: LatencyProbe = { onsetAt: null, heardLenAtOnset: 0 };

export function probeOnset(t: number, heardLen: number): LatencyProbe {
  return { onsetAt: t, heardLenAtOnset: heardLen };
}

/** 노래 시작 후 처음으로 인식 글자가 늘어나면 표본(ms)을 하나 만든다. */
export function probeHeard(
  probe: LatencyProbe,
  t: number,
  heardLen: number,
): { probe: LatencyProbe; sampleMs: number | null } {
  if (probe.onsetAt === null || heardLen <= probe.heardLenAtOnset) return { probe, sampleMs: null };
  return { probe: idleProbe, sampleMs: t - probe.onsetAt };
}
