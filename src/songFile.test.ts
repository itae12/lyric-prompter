import { describe, expect, it } from 'vitest';
import { parseSongFile } from './songFile';

const S = { id: 'a', title: '곡', lang: 'ko-KR', lyrics: '한 줄\n\n두 줄', timing: { times: [1, 2], guessed: [false, true] }, audio: { type: 'audio/mp4', data: btoa('abc') } };
const file = (s: object) => JSON.stringify({ format: 'lyric-prompter', songs: [s] });

describe('parseSongFile', () => {
  it('가사, 시각, 음원을 읽는다', () => {
    const [r] = parseSongFile(file(S), 7);
    expect(r.song).toEqual({ id: 'a', title: '곡', lang: 'ko-KR', lyrics: S.lyrics, updatedAt: 7, hasAudio: true, timing: S.timing });
    expect(new TextDecoder().decode(r.audio.data)).toBe('abc');
  });
  it('시각의 줄 수가 다르면 시각만 버린다', () => {
    expect(parseSongFile(file({ ...S, timing: { times: [1] } }), 0)[0].song.timing).toBeUndefined();
  });
  it('다른 파일은 거절한다', () => {
    for (const t of ['x', '{}', 'null', file({ ...S, audio: undefined }), file({ ...S, lang: 'xx' })]) expect(() => parseSongFile(t, 0)).toThrow();
  });
});
