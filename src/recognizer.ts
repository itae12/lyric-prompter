export type RecognizerStatus = 'idle' | 'listening' | 'restarting' | 'error';

/** committed: start() 이후 확정된 인식 글자 전부. pending: 아직 확정되지 않은 인식 글자. */
export type Transcript = { committed: string; pending: string };

// Web Speech API 중 이 앱이 쓰는 부분만 정의한다. 테스트에서는 가짜 구현을 넣는다.
type SpeechAlternativeLike = { transcript: string };
type SpeechResultLike = { readonly isFinal: boolean; readonly length: number; [index: number]: SpeechAlternativeLike };
type SpeechResultListLike = { readonly length: number; [index: number]: SpeechResultLike };
export type SpeechResultEventLike = { results: SpeechResultListLike };
export type SpeechErrorEventLike = { error: string };

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechResultEventLike) => void) | null;
  onerror: ((e: SpeechErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

/** 브라우저의 음성 인식 생성자. 지원하지 않는 브라우저면 null. */
export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const RECOGNIZER = {
  MAX_NETWORK_FAILURES: 5,
  RESTART_DELAY_MS: 100,
  NETWORK_RETRY_DELAY_MS: 1000,
} as const;

const FATAL_ERRORS = new Set(['not-allowed', 'service-not-allowed', 'audio-capture']);

type Schedule = (fn: () => void, ms: number) => void;

/** Web Speech API를 감싼다. 세션이 끝나면 다시 시작하고, 확정 글자를 세션을 넘어 이어 붙인다. */
export class Recognizer {
  onTranscript: (t: Transcript) => void = () => {};
  onStatus: (s: RecognizerStatus, detail?: string) => void = () => {};

  private readonly Ctor: SpeechRecognitionCtor;
  private readonly schedule: Schedule;
  private rec: SpeechRecognitionLike | null = null;
  private running = false;
  private lang = '';
  private committed = '';
  private pending = '';
  private finalIndexes = new Set<number>();
  private networkFailures = 0;

  constructor(Ctor: SpeechRecognitionCtor, schedule: Schedule = (fn, ms) => void setTimeout(fn, ms)) {
    this.Ctor = Ctor;
    this.schedule = schedule;
  }

  start(lang: string): void {
    this.teardown();
    this.lang = lang;
    this.running = true;
    this.committed = '';
    this.pending = '';
    this.networkFailures = 0;
    this.spawn();
  }

  stop(): void {
    this.teardown();
    this.onStatus('idle');
  }

  private teardown(): void {
    const rec = this.rec;
    this.running = false;
    this.rec = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.abort();
    }
  }

  private fail(detail: string): void {
    this.teardown();
    this.onStatus('error', detail);
  }

  private spawn(): void {
    const rec = new this.Ctor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    this.finalIndexes = new Set();
    this.pending = '';

    rec.onresult = (e) => {
      if (this.rec !== rec) return;
      let pending = '';
      for (let i = 0; i < e.results.length; i++) {
        const result = e.results[i];
        const text = result[0]?.transcript ?? '';
        if (!result.isFinal) {
          pending += text;
        } else if (!this.finalIndexes.has(i)) {
          this.finalIndexes.add(i);
          this.committed += text + ' ';
        }
      }
      this.pending = pending;
      this.networkFailures = 0;
      this.onTranscript({ committed: this.committed, pending });
    };

    rec.onerror = (e) => {
      if (this.rec !== rec) return;
      if (FATAL_ERRORS.has(e.error)) {
        this.fail(e.error);
      } else if (e.error === 'network') {
        this.networkFailures += 1;
        if (this.networkFailures >= RECOGNIZER.MAX_NETWORK_FAILURES) this.fail('network');
      }
      // no-speech, aborted 등은 무시한다. onend에서 다시 시작한다.
    };

    rec.onend = () => {
      if (this.rec !== rec) return;
      this.rec = null;
      if (this.pending) {
        // 세션이 끝나면 확정되지 않은 글자는 다시 오지 않는다. 확정 글자로 옮긴다.
        this.committed += this.pending + ' ';
        this.pending = '';
        this.onTranscript({ committed: this.committed, pending: '' });
      }
      if (!this.running) return;
      this.onStatus('restarting');
      const delay = this.networkFailures > 0 ? RECOGNIZER.NETWORK_RETRY_DELAY_MS : RECOGNIZER.RESTART_DELAY_MS;
      this.schedule(() => {
        if (this.running && this.rec === null) this.spawn();
      }, delay);
    };

    this.rec = rec;
    try {
      rec.start();
      this.onStatus('listening');
    } catch (err) {
      this.fail(String(err));
    }
  }
}
