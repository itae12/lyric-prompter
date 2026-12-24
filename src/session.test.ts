import { describe, expect, it } from 'vitest';
import { parseLyrics } from './lyrics';
import { PromptSession } from './session';

const LYRICS = parseLyrics(['오늘도 너를 생각해', '창밖에 비가 내리면', '우리 함께 걷던 길이'].join('\n'));

describe('PromptSession', () => {
  it('들은 글자를 따라 현재 줄을 넘긴다', () => {
    const session = new PromptSession(LYRICS, []);
    session.hear({ committed: '오늘도 너를 생각해 ', pending: '창밖에' }, 1000);
    const view = session.tick(1000);
    expect(view.matchedPos).toBe(LYRICS.lines[1].start + 3);
    expect(view.line).toBe(1);
    expect(view.heard).toBe('오늘도 너를 생각해 창밖에');
  });

  it('손으로 옮기면 그 줄로 가고, 예전 글자로 되돌아가지 않는다', () => {
    const session = new PromptSession(LYRICS, []);
    const transcript = { committed: '오늘도 너를 생각해 창밖에 비가 내리면 ', pending: '' };
    session.hear(transcript, 1000);
    session.jumpTo(0);
    session.hear(transcript, 1100);
    const view = session.tick(1100);
    expect(view.line).toBe(0);
    expect(view.matchedPos).toBe(0);
  });

  it('손으로 옮길 줄 번호를 범위 안으로 맞춘다', () => {
    const session = new PromptSession(LYRICS, []);
    session.jumpTo(99);
    expect(session.tick(0).line).toBe(2);
    session.jumpTo(-5);
    expect(session.tick(0).line).toBe(0);
  });

  it('노래 시작과 첫 인식 사이의 시간을 지연 시간 표본으로 남긴다', () => {
    const session = new PromptSession(LYRICS, []);
    session.voiceOnset(1000);
    session.hear({ committed: '', pending: '오늘' }, 1700);
    expect(session.takeNewSamples()).toEqual([700]);
    expect(session.takeNewSamples()).toBeNull();
    expect(session.tick(1700).latencyMs).toBe(700);
  });

  it('저장된 표본이 있으면 그 지연 시간으로 시작한다', () => {
    expect(new PromptSession(LYRICS, [500, 600, 700]).tick(0).latencyMs).toBe(600);
  });
});
