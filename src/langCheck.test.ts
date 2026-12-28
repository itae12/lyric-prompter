import { describe, expect, it } from 'vitest';
import { langFitsLyrics } from './langCheck';

describe('langFitsLyrics', () => {
  it('이탈리아어 가사에 한국어·일본어를 고르면 맞지 않는다', () => {
    expect(langFitsLyrics('ko-KR', 'Caro mio ben')).toBe(false);
    expect(langFitsLyrics('ja-JP', 'Caro mio ben')).toBe(false);
    expect(langFitsLyrics('it-IT', 'Caro mio ben')).toBe(true);
  });

  it('영어가 섞인 한국어 가사는 한국어로 맞다', () => {
    expect(langFitsLyrics('ko-KR', 'Stay in the middle\n너를 생각해')).toBe(true);
  });

  it('한국어 가사에 독일어를 고르면 맞지 않는다', () => {
    expect(langFitsLyrics('de-DE', '오늘 아침')).toBe(false);
  });

  it('가사가 비어 있으면 막지 않는다', () => {
    expect(langFitsLyrics('ko-KR', ' \n')).toBe(true);
  });
});
