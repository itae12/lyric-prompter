import { describe, expect, it } from 'vitest';
import { lineIndexAt, normalize, parseLyrics } from './lyrics';

describe('normalize', () => {
  it('공백과 문장부호를 지우고 소문자로 바꾼다', () => {
    expect(normalize('Baby, I miss you!')).toBe('babyimissyou');
    expect(normalize('창밖에  비가 내리면...')).toBe('창밖에비가내리면');
  });

  it('NFD로 나뉜 한글을 NFC로 합친다', () => {
    expect(normalize('한글'.normalize('NFD'))).toBe('한글');
  });

  it('일본어 가나와 숫자를 남긴다', () => {
    expect(normalize('さよなら 2번')).toBe('さよなら2번');
  });
});

describe('parseLyrics', () => {
  it('빈 줄과 문장부호만 있는 줄을 버리고 줄 위치를 기록한다', () => {
    const parsed = parseLyrics('  첫 줄입니다 \n\n...\nSecond Line\r\n');
    expect(parsed.lines.map((l) => l.text)).toEqual(['첫 줄입니다', 'Second Line']);
    expect(parsed.stream).toBe('첫줄입니다secondline');
    expect(parsed.lines[0]).toMatchObject({ norm: '첫줄입니다', start: 0, end: 5 });
    expect(parsed.lines[1]).toMatchObject({ norm: 'secondline', start: 5, end: 15 });
  });
});

describe('lineIndexAt', () => {
  const parsed = parseLyrics('가나다\n라마바');

  it('위치가 들어 있는 줄을 돌려준다', () => {
    expect(lineIndexAt(parsed, 0)).toBe(0);
    expect(lineIndexAt(parsed, 2)).toBe(0);
    expect(lineIndexAt(parsed, 3)).toBe(1);
  });

  it('끝을 넘으면 마지막 줄을 돌려준다', () => {
    expect(lineIndexAt(parsed, 99)).toBe(1);
  });

  it('줄이 없으면 -1을 돌려준다', () => {
    expect(lineIndexAt(parseLyrics(''), 0)).toBe(-1);
  });
});
