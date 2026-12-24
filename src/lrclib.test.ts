import { describe, expect, it } from 'vitest';
import { formatDuration, searchLyrics, toHits } from './lrclib';

const ROW = { id: 1, trackName: 'Caro mio ben', artistName: 'Pavarotti', duration: 183.2, plainLyrics: 'Caro mio ben\nCredimi almen' };

describe('lrclib', () => {
  it('가사가 없는 결과를 버린다', () => {
    expect(toHits([{ ...ROW, plainLyrics: null, instrumental: true }, null, ROW])).toEqual([
      { id: 1, title: 'Caro mio ben', artist: 'Pavarotti', duration: 183.2, lyrics: ROW.plainLyrics },
    ]);
  });

  it('가사가 똑같은 결과는 하나만 남긴다', () => {
    expect(toHits([ROW, { ...ROW, id: 2 }, { ...ROW, id: 3, plainLyrics: '다른 가사' }]).map((h) => h.id)).toEqual([1, 3]);
  });

  it('시각이 붙은 가사만 있으면 시각을 지운다', () => {
    const syncedLyrics = '[00:01.20] Caro mio ben\n[00:05.00]\n[00:07.10][00:20.00] Credimi almen';
    expect(toHits([{ ...ROW, plainLyrics: null, syncedLyrics }])[0].lyrics).toBe('Caro mio ben\n\nCredimi almen');
  });

  it('제목만으로 검색하고, 가수가 있으면 붙인다', async () => {
    const urls: string[] = [];
    const fake = (async (url: string) => {
      urls.push(new URL(url).searchParams.get('q') ?? '');
      return new Response('[]');
    }) as unknown as typeof fetch;
    const { signal } = new AbortController();
    await searchLyrics(' Erlkönig ', '', signal, fake);
    await searchLyrics('봄날', '방탄소년단', signal, fake);
    expect(urls).toEqual(['Erlkönig', '봄날 방탄소년단']);
  });

  it('서버 오류와 다른 형식의 응답은 예외로 알린다', async () => {
    const fake = (async () => new Response('', { status: 503 })) as unknown as typeof fetch;
    await expect(searchLyrics('a', '', new AbortController().signal, fake)).rejects.toThrow('503');
    expect(() => toHits({ error: 'x' })).toThrow();
  });

  it('길이를 분:초로 적는다', () => {
    expect(formatDuration(183.2)).toBe('3:03');
    expect(formatDuration(119.7)).toBe('2:00');
  });
});
