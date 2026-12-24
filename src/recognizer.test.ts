import { describe, expect, it } from 'vitest';
import {
  RECOGNIZER,
  Recognizer,
  type SpeechErrorEventLike,
  type SpeechRecognitionLike,
  type SpeechResultEventLike,
  type Transcript,
} from './recognizer';

/** 브라우저 SpeechRecognition의 가짜 구현. 테스트가 결과·오류·세션 끝을 직접 일으킨다. */
class FakeRec implements SpeechRecognitionLike {
  static instances: FakeRec[] = [];
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: ((e: SpeechResultEventLike) => void) | null = null;
  onerror: ((e: SpeechErrorEventLike) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  aborted = false;

  constructor() {
    FakeRec.instances.push(this);
  }
  start() {
    this.started = true;
  }
  abort() {
    this.aborted = true;
    this.onend?.();
  }
  emit(results: Array<[string, boolean]>) {
    const list = results.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal }));
    this.onresult?.({ results: list });
  }
  fail(error: string) {
    this.onerror?.({ error });
  }
  end() {
    this.onend?.();
  }
}

function setup() {
  FakeRec.instances = [];
  const statuses: string[] = [];
  const transcripts: Transcript[] = [];
  const recognizer = new Recognizer(FakeRec, (fn) => fn()); // 다시 시작을 바로 실행한다
  recognizer.onStatus = (s, detail) => statuses.push(detail ? `${s}:${detail}` : s);
  recognizer.onTranscript = (t) => transcripts.push(t);
  const last = () => FakeRec.instances[FakeRec.instances.length - 1];
  return { recognizer, statuses, transcripts, last };
}

describe('Recognizer', () => {
  it('곡의 언어로 연속 인식을 시작한다', () => {
    const { recognizer, statuses, last } = setup();
    recognizer.start('ko-KR');
    expect(last()).toMatchObject({ lang: 'ko-KR', continuous: true, interimResults: true, started: true });
    expect(statuses).toEqual(['listening']);
  });

  it('확정된 글자와 확정 전 글자를 나눠 알린다', () => {
    const { recognizer, transcripts, last } = setup();
    recognizer.start('ko-KR');
    last().emit([['오늘도', false]]);
    last().emit([['오늘도 너를', true], ['생각', false]]);
    expect(transcripts).toEqual([
      { committed: '', pending: '오늘도' },
      { committed: '오늘도 너를 ', pending: '생각' },
    ]);
  });

  it('세션이 끝나면 다시 시작하고 확정 글자를 이어 붙인다', () => {
    const { recognizer, statuses, transcripts, last } = setup();
    recognizer.start('ko-KR');
    last().emit([['오늘도', true]]);
    last().end();
    expect(FakeRec.instances).toHaveLength(2);
    expect(last().started).toBe(true);
    last().emit([['너를', true]]);
    expect(transcripts.at(-1)).toEqual({ committed: '오늘도 너를 ', pending: '' });
    expect(statuses).toEqual(['listening', 'restarting', 'listening']);
  });

  it('세션이 끝날 때 확정되지 않은 글자도 확정 글자로 옮긴다', () => {
    const { recognizer, transcripts, last } = setup();
    recognizer.start('ko-KR');
    last().emit([['생각해', false]]);
    last().end();
    expect(transcripts.at(-1)).toEqual({ committed: '생각해 ', pending: '' });
  });

  it('no-speech 오류는 무시하고 다시 시작한다', () => {
    const { recognizer, statuses, last } = setup();
    recognizer.start('ko-KR');
    last().fail('no-speech');
    last().end();
    expect(FakeRec.instances).toHaveLength(2);
    expect(statuses.some((s) => s.startsWith('error'))).toBe(false);
  });

  it('마이크 권한 오류에서는 다시 시작하지 않는다', () => {
    const { recognizer, statuses, last } = setup();
    recognizer.start('ko-KR');
    last().fail('not-allowed');
    last().end();
    expect(FakeRec.instances).toHaveLength(1);
    expect(statuses.at(-1)).toBe('error:not-allowed');
  });

  it('network 오류가 MAX_NETWORK_FAILURES번 이어지면 멈춘다', () => {
    const { recognizer, statuses, last } = setup();
    recognizer.start('ko-KR');
    for (let i = 0; i < RECOGNIZER.MAX_NETWORK_FAILURES; i++) {
      last().fail('network');
      last().end();
    }
    expect(FakeRec.instances).toHaveLength(RECOGNIZER.MAX_NETWORK_FAILURES);
    expect(statuses.at(-1)).toBe('error:network');
  });

  it('결과가 오면 network 실패 횟수를 다시 센다', () => {
    const { recognizer, statuses, last } = setup();
    recognizer.start('ko-KR');
    for (let i = 0; i < RECOGNIZER.MAX_NETWORK_FAILURES - 1; i++) {
      last().fail('network');
      last().end();
    }
    last().emit([['다시', false]]);
    for (let i = 0; i < RECOGNIZER.MAX_NETWORK_FAILURES - 1; i++) {
      last().fail('network');
      last().end();
    }
    expect(statuses).not.toContain('error:network');
  });

  it('stop() 뒤에는 다시 시작하지 않는다', () => {
    const { recognizer, statuses, last } = setup();
    recognizer.start('ko-KR');
    const rec = last();
    recognizer.stop();
    rec.end();
    expect(rec.aborted).toBe(true);
    expect(FakeRec.instances).toHaveLength(1);
    expect(statuses.at(-1)).toBe('idle');
  });

  it('다시 start()하면 확정 글자를 비우고 새로 시작한다', () => {
    const { recognizer, transcripts, last } = setup();
    recognizer.start('ko-KR');
    last().emit([['오늘도', true]]);
    recognizer.start('en-US');
    expect(last().lang).toBe('en-US');
    last().emit([['hello', true]]);
    expect(transcripts.at(-1)).toEqual({ committed: 'hello ', pending: '' });
  });
});
