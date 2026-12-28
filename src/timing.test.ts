import { describe, expect, it } from 'vitest';
import { clock, emptyTiming, lineAtTime, setLineTime, validTiming } from './timing';

describe('timing', () => {
  it('재생 위치의 줄을 찾는다', () => {
    const t = [9.8, 16.3, 23];
    expect([0, 9.8, 16, 16.3, 99].map((x) => lineAtTime(t, x))).toEqual([-1, 0, 0, 1, 2]);
  });
  it('정한 줄은 확실한 줄이 되고, 짐작한 줄만 밀린다', () => {
    const r = setLineTime({ times: [0, 5, 6, 20], guessed: [false, true, true, false] }, 1, 8);
    expect(r).toEqual({ times: [0, 8, 8, 20], guessed: [false, false, true, false] });
  });
  it('빈 시각에서 차례로 맞출 수 있다', () => {
    let t = emptyTiming(3);
    t = setLineTime(t, 0, 2);
    t = setLineTime(t, 1, 5);
    expect(t).toEqual({ times: [2, 5, 5], guessed: [false, false, true] });
  });
  it('줄 수가 다르거나 숫자가 아니면 쓰지 않는다', () => {
    expect(validTiming({ times: [1, 2], guessed: [] }, 3)).toBeNull();
    expect(validTiming({ times: [1, 'x'] }, 2)).toBeNull();
    expect(validTiming(undefined, 0)).toBeNull();
    expect(validTiming({ times: [1, 2] }, 2)).toEqual({ times: [1, 2], guessed: [false, false] });
  });
  it('시각을 분:초로 쓴다', () => expect(clock(125.9)).toBe('2:05'));
});
