import { describe, expect, it } from 'vitest';
import { keyToStep } from './keys';

describe('keyToStep', () => {
  it('다음 줄 키', () => {
    for (const key of ['ArrowRight', 'ArrowDown', 'PageDown', ' ']) expect(keyToStep(key)).toBe(1);
  });

  it('이전 줄 키', () => {
    for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp']) expect(keyToStep(key)).toBe(-1);
  });

  it('그 밖의 키는 무시한다', () => {
    expect(keyToStep('a')).toBeNull();
    expect(keyToStep('Enter')).toBeNull();
  });
});
