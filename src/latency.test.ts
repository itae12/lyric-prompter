import { describe, expect, it } from 'vitest';
import { addLatencySample, idleProbe, LATENCY, latencyOf, probeHeard, probeOnset } from './latency';

describe('latencyOf', () => {
  it('표본이 없으면 DEFAULT_L을 쓴다', () => {
    expect(latencyOf([])).toBe(LATENCY.DEFAULT_L);
  });

  it('표본의 중앙값을 쓴다', () => {
    expect(latencyOf([900, 100, 500])).toBe(500);
    expect(latencyOf([400, 600, 800, 1000])).toBe(700);
  });
});

describe('addLatencySample', () => {
  it('범위 밖 표본은 버린다', () => {
    expect(addLatencySample([], LATENCY.MIN_L - 1)).toEqual([]);
    expect(addLatencySample([], LATENCY.MAX_L + 1)).toEqual([]);
    expect(addLatencySample([], 700)).toEqual([700]);
  });

  it('최근 MAX_SAMPLES개만 남긴다', () => {
    let samples: number[] = [];
    for (let i = 0; i < 12; i++) samples = addLatencySample(samples, 200 + i);
    expect(samples).toHaveLength(LATENCY.MAX_SAMPLES);
    expect(samples[0]).toBe(203);
  });
});

describe('probeHeard', () => {
  it('노래 시작 후 처음 인식 글자가 늘어난 시각과의 차이를 표본으로 쓴다', () => {
    let r = probeHeard(probeOnset(1000, 10), 1200, 10); // 아직 늘어나지 않았다
    expect(r.sampleMs).toBeNull();
    r = probeHeard(r.probe, 1750, 12);
    expect(r.sampleMs).toBe(750);
    expect(probeHeard(r.probe, 1900, 14).sampleMs).toBeNull(); // 노래 시작 한 번에 한 번만 잰다
  });

  it('노래 시작을 찾지 못했으면 표본을 만들지 않는다', () => {
    expect(probeHeard(idleProbe, 500, 3).sampleMs).toBeNull();
  });
});
