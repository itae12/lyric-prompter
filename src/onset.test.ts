import { describe, expect, it } from 'vitest';
import { feedLevel, initialOnset, ONSET } from './onset';

/** 구간마다 같은 음량을 FRAME_MS 간격으로 넣고, 노래 시작으로 판정된 시각을 모은다. */
function run(segments: Array<{ rms: number; ms: number }>): number[] {
  let state = initialOnset;
  let t = 0;
  const onsets: number[] = [];
  for (const seg of segments) {
    for (let elapsed = 0; elapsed < seg.ms; elapsed += ONSET.FRAME_MS) {
      const r = feedLevel(state, seg.rms, t);
      state = r.state;
      if (r.onset) onsets.push(t);
      t += ONSET.FRAME_MS;
    }
  }
  return onsets;
}

describe('feedLevel', () => {
  it('조용한 구간 뒤 소리가 커지면 그 시각을 노래 시작으로 본다', () => {
    expect(run([{ rms: 0.005, ms: 1000 }, { rms: 0.3, ms: 500 }])).toEqual([1000]);
  });

  it('조용한 구간이 SILENCE_MS보다 짧으면 노래 시작으로 보지 않는다', () => {
    expect(run([{ rms: 0.3, ms: 400 }, { rms: 0.005, ms: 300 }, { rms: 0.3, ms: 400 }])).toEqual([]);
  });

  it('소리가 이어지는 동안에는 다시 판정하지 않는다', () => {
    expect(run([{ rms: 0.005, ms: 1000 }, { rms: 0.3, ms: 2000 }])).toHaveLength(1);
  });

  it('배경 음량이 커져도 기준이 따라가서 다음 노래 시작을 찾는다', () => {
    const onsets = run([{ rms: 0.005, ms: 1000 }, { rms: 0.05, ms: 10000 }, { rms: 0.5, ms: 500 }]);
    expect(onsets).toContain(11000);
  });
});
