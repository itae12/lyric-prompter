import { describe, expect, it } from 'vitest';
import { parseLyrics } from './lyrics';
import { initialPredictor, PREDICTOR, recordMatch, tickPredictor, type PredictorState } from './predictor';

// 10글자짜리 줄 8개
const LINES = parseLyrics(Array.from({ length: 8 }, (_, k) => `${k}가나다라마바사아자`).join('\n'));
const MS_PER_CHAR = 250;
const L = 800;

/**
 * 일정한 속도(MS_PER_CHAR)로 부르고, 2글자마다 인식 결과가 L만큼 늦게 도착하는 상황을 흉내 낸다.
 * 화면은 100ms마다 갱신한다. switches[k]는 현재 줄이 k에서 k+1로 바뀐 시각이다.
 */
function simulateSwitchTimes(): number[] {
  const total = LINES.stream.length;
  const records: { t: number; pos: number }[] = [];
  for (let pos = 2; pos <= total; pos += 2) records.push({ t: pos * MS_PER_CHAR + L, pos });

  let state = initialPredictor(0);
  let next = 0;
  const switches: number[] = [];
  for (let now = 0; now <= total * MS_PER_CHAR + 3000; now += 100) {
    while (next < records.length && records[next].t <= now) {
      state = recordMatch(state, records[next].t, records[next].pos);
      next += 1;
    }
    const view = tickPredictor(LINES, state, now, L);
    for (let k = state.line; k < view.state.line; k++) switches[k] = now;
    state = view.state;
  }
  return switches;
}

describe('tickPredictor', () => {
  it('지연이 있어도 줄 끝보다 LEAD_MS 앞서 다음 줄로 넘어간다', () => {
    const switches = simulateSwitchTimes();
    // 첫 줄은 속도를 아직 모르므로 제외한다
    for (let k = 1; k < LINES.lines.length - 1; k++) {
      const lineEndMs = LINES.lines[k].end * MS_PER_CHAR;
      expect(switches[k]).toBeDefined();
      expect(Math.abs(switches[k] - (lineEndMs - PREDICTOR.LEAD_MS))).toBeLessThanOrEqual(300);
    }
  });

  it('인식 결과가 끊기면 HOLD_MS 뒤에 추정 위치가 멈춘다', () => {
    let state = initialPredictor(0);
    state = recordMatch(state, 1000, 2);
    state = recordMatch(state, 1500, 4);
    const atHold = tickPredictor(LINES, state, 1500 + PREDICTOR.HOLD_MS, L).estPos;
    const later = tickPredictor(LINES, state, 1500 + PREDICTOR.HOLD_MS + 5000, L).estPos;
    expect(atHold).toBeGreaterThan(4);
    expect(later).toBe(atHold);
  });

  it('속도를 모르면 줄의 ADVANCE_RATIO를 불렀을 때 넘어간다', () => {
    const before = tickPredictor(LINES, recordMatch(initialPredictor(0), 1000, 6), 1000, L);
    expect(before.state.line).toBe(0);
    const after = tickPredictor(LINES, recordMatch(initialPredictor(0), 1000, 7), 1000, L);
    expect(after.state.line).toBe(1);
  });

  it('현재 줄은 자동으로 뒤로 가지 않는다', () => {
    const state: PredictorState = { history: [{ t: 0, pos: 12 }], line: 3 };
    expect(tickPredictor(LINES, state, 0, L).state.line).toBe(3);
  });

  it('추정 위치와 현재 줄은 매칭 위치가 있는 줄의 다음 줄을 넘지 않는다', () => {
    let state = initialPredictor(0);
    state = recordMatch(state, 0, 1);
    state = recordMatch(state, 100, 6); // 아주 빠른 속도
    const view = tickPredictor(LINES, state, 100, L);
    expect(view.state.line).toBe(1);
    expect(view.estPos).toBeLessThanOrEqual(LINES.lines[1].end);
  });

  it('기록 사이가 GAP_RESET_MS보다 길면 이전 기록을 버린다', () => {
    let state = initialPredictor(0);
    state = recordMatch(state, 0, 2);
    state = recordMatch(state, 500, 4);
    const t = 500 + PREDICTOR.GAP_RESET_MS + 1;
    state = recordMatch(state, t, 6);
    expect(state.history).toEqual([{ t, pos: 6 }]);
  });

  it('기록이 없으면(손으로 옮긴 직후) 그 줄에 머문다', () => {
    const view = tickPredictor(LINES, initialPredictor(4), 99999, L);
    expect(view.state.line).toBe(4);
    expect(view.estPos).toBe(LINES.lines[4].start);
  });
});
