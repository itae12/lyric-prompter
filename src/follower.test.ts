import { describe, expect, it } from 'vitest';
import { follow, initialFollower, jumpFollower, type FollowerState } from './follower';
import { lineIndexAt, normalize, parseLyrics, type ParsedLyrics } from './lyrics';

const SONG = parseLyrics(
  [
    '오늘도 너를 생각해',
    '창밖에 비가 내리면',
    '우리 함께 걷던 길이',
    '아직도 눈에 선해',
    'baby I miss you tonight',
    '다시 한번 웃어 줄래',
  ].join('\n'),
);

/** 인식 글자가 2글자씩 늘어나는 상황을 흉내 낸다. before는 이미 인식된 글자, added는 새로 부르는 글자다. */
function sing(parsed: ParsedLyrics, state: FollowerState, before: string, added: string): FollowerState {
  let s = state;
  for (let n = 2; n < added.length + 2; n += 2) {
    s = follow(parsed, s, normalize(before + added.slice(0, n)));
  }
  return s;
}

/** 줄을 차례로 부르면서, 줄마다 끝난 뒤의 매칭 위치를 모은다. */
function singLines(parsed: ParsedLyrics, texts: string[]): number[] {
  let heard = '';
  let s = initialFollower;
  const ends: number[] = [];
  for (const text of texts) {
    s = sing(parsed, s, heard, text + ' ');
    heard += text + ' ';
    ends.push(s.pos);
  }
  return ends;
}

describe('follow', () => {
  it('정확히 부르면 줄 끝까지 따라간다', () => {
    const texts = SONG.lines.slice(0, 4).map((l) => l.text);
    expect(singLines(SONG, texts)).toEqual(SONG.lines.slice(0, 4).map((l) => l.end));
  });

  it('글자가 빠지거나 틀려도 따라간다', () => {
    const s = sing(SONG, initialFollower, '', '오늘 너를 생각해 창 밖에 비가 내리며');
    expect(lineIndexAt(SONG, s.pos)).toBe(1);
    expect(s.pos).toBeGreaterThanOrEqual(SONG.lines[1].end - 1);
  });

  it('후렴이 반복되어도 앞으로 튀지 않는다', () => {
    const chorus = parseLyrics(['너를 사랑해', '너를 사랑해', '영원히 함께해', '너를 사랑해'].join('\n'));
    const texts = chorus.lines.map((l) => l.text);
    expect(singLines(chorus, texts)).toEqual(chorus.lines.map((l) => l.end));
  });

  it('앞 줄을 다시 불러도 위치는 뒤로 가지 않는다', () => {
    const heard = '오늘도 너를 생각해 창밖에 비가 내리면 ';
    let s = sing(SONG, initialFollower, '', heard);
    expect(s.pos).toBe(SONG.lines[1].end);
    s = sing(SONG, s, heard, '오늘도 너를 생각해');
    expect(s.pos).toBe(SONG.lines[1].end);
  });

  it('간주 동안 새 글자가 없으면 위치가 그대로다', () => {
    const heard = '오늘도 너를 생각해';
    const s1 = sing(SONG, initialFollower, '', heard);
    let s2 = s1;
    for (let i = 0; i < 5; i++) s2 = follow(SONG, s2, normalize(heard));
    expect(s2.pos).toBe(s1.pos);
  });

  it('영어 줄을 영어로 인식하면 그 줄도 따라간다', () => {
    const texts = SONG.lines.slice(0, 5).map((l) => l.text);
    expect(singLines(SONG, texts).at(-1)).toBe(SONG.lines[4].end);
  });

  it('영어 줄을 한글로 인식해도 다음 한국어 줄에서 따라잡는다', () => {
    const first4 = SONG.lines.slice(0, 4).map((l) => l.text).join(' ') + ' ';
    let s = sing(SONG, initialFollower, '', first4);
    expect(s.pos).toBe(SONG.lines[3].end);

    const english = '베이비 아이 미스 유 투나잇 ';
    s = sing(SONG, s, first4, english);
    expect(lineIndexAt(SONG, s.pos)).toBeLessThanOrEqual(4);

    // 다음 한국어 줄은 절반쯤 부르면 따라잡는다
    s = sing(SONG, s, first4 + english, '다시 한번 웃어');
    expect(lineIndexAt(SONG, s.pos)).toBe(5);

    s = sing(SONG, s, first4 + english, '다시 한번 웃어 줄래');
    expect(s.pos).toBe(SONG.lines[5].end);
  });

  it('손으로 옮긴 줄부터 이어 간다', () => {
    const heard = '오늘도 너를 생각해 창밖에 비가 내리면 ';
    let s = sing(SONG, initialFollower, '', heard);
    s = jumpFollower(SONG, 3, normalize(heard));
    expect(s.pos).toBe(SONG.lines[3].start);
    s = sing(SONG, s, heard, '아직도 눈에 선해');
    expect(s.pos).toBe(SONG.lines[3].end);
  });

  it('손으로 뒤로 옮긴 직후 예전 인식 글자 때문에 되돌아가지 않는다', () => {
    const heard = '오늘도 너를 생각해 창밖에 비가 내리면 우리 함께 걷던 길이 ';
    let s = sing(SONG, initialFollower, '', heard);
    s = jumpFollower(SONG, 0, normalize(heard));
    s = follow(SONG, s, normalize(heard));
    expect(s.pos).toBe(0);
    s = sing(SONG, s, heard, '오늘도 너를 생각해');
    expect(s.pos).toBe(SONG.lines[0].end);
  });

  it('인식 글자가 줄어들면 질의에서 빼는 범위도 줄인다', () => {
    const s = follow(SONG, { pos: 0, ignoreBefore: 50 }, normalize('오늘도'));
    expect(s.ignoreBefore).toBe(3);
  });

  it('관계없는 말에는 움직이지 않는다', () => {
    const s = sing(SONG, initialFollower, '', '안녕하세요 반갑습니다 여러분');
    expect(s.pos).toBe(0);
  });

  it('짧은 질의가 두어 글자 우연히 맞아도 움직이지 않는다', () => {
    const lyrics = parseLyrics(['오늘도 너를 생각해', '창밖에 비가 내리면', '우리 사랑 영원히'].join('\n'));
    const s = follow(lyrics, initialFollower, normalize('그래 사랑'));
    expect(s.pos).toBe(0);
  });
});
