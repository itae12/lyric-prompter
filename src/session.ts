import { follow, initialFollower, jumpFollower, type FollowerState } from './follower';
import { addLatencySample, idleProbe, latencyOf, probeHeard, probeOnset, type LatencyProbe } from './latency';
import { normalize, type ParsedLyrics } from './lyrics';
import { initialPredictor, recordMatch, tickPredictor, type PredictorState } from './predictor';
import type { Transcript } from './recognizer';

export type SessionView = {
  /** 화면의 현재 줄 */
  line: number;
  /** 인식 결과로 찾은 위치 */
  matchedPos: number;
  /** 지연을 보정해 추정한 지금 위치 */
  estPos: number;
  /** 노래 속도(글자/초). 모르면 null. */
  speedCps: number | null;
  /** 지금 쓰는 지연 시간 */
  latencyMs: number;
  /** 최근 인식 글자(화면 아래쪽 표시용) */
  heard: string;
};

const HEARD_TAIL = 30;

/**
 * 프롬프터 한 번의 재생을 맡는다. 브라우저 API를 쓰지 않는다.
 * 시각은 모두 인자로 받으므로 테스트에서 시간을 흉내 낼 수 있다.
 */
export class PromptSession {
  private readonly parsed: ParsedLyrics;
  private follower: FollowerState = initialFollower;
  private predictor: PredictorState = initialPredictor(0);
  private probe: LatencyProbe = idleProbe;
  private heardNorm = '';
  private heardRaw = '';
  private samples: number[];
  private samplesChanged = false;

  constructor(parsed: ParsedLyrics, latencySamples: number[]) {
    this.parsed = parsed;
    this.samples = latencySamples;
  }

  /** 음성 인식 결과가 바뀌었을 때 부른다. */
  hear(transcript: Transcript, now: number): void {
    const all = transcript.committed + transcript.pending;
    this.heardRaw = all.trim();
    this.heardNorm = normalize(all);

    const probed = probeHeard(this.probe, now, this.heardNorm.length);
    this.probe = probed.probe;
    if (probed.sampleMs !== null) {
      const next = addLatencySample(this.samples, probed.sampleMs);
      if (next !== this.samples) {
        this.samples = next;
        this.samplesChanged = true;
      }
    }

    const next = follow(this.parsed, this.follower, this.heardNorm);
    if (next.pos > this.follower.pos) this.predictor = recordMatch(this.predictor, now, next.pos);
    this.follower = next;
  }

  /** 마이크 음량으로 노래 시작을 찾았을 때 부른다. */
  voiceOnset(now: number): void {
    this.probe = probeOnset(now, this.heardNorm.length);
  }

  /** 손으로 줄을 옮긴다. 줄 번호는 범위 안으로 맞춘다. */
  jumpTo(line: number): void {
    const last = this.parsed.lines.length - 1;
    if (last < 0) return;
    const target = Math.max(0, Math.min(last, line));
    this.follower = jumpFollower(this.parsed, target, this.heardNorm);
    this.predictor = initialPredictor(target);
  }

  /** 화면을 갱신할 때마다(100ms) 부른다. */
  tick(now: number): SessionView {
    const latencyMs = latencyOf(this.samples);
    const view = tickPredictor(this.parsed, this.predictor, now, latencyMs);
    this.predictor = view.state;
    return {
      line: view.state.line,
      matchedPos: this.follower.pos,
      estPos: view.estPos,
      speedCps: view.speed === null ? null : view.speed * 1000,
      latencyMs,
      heard: this.heardRaw.slice(-HEARD_TAIL),
    };
  }

  /** 새 지연 시간 표본이 생겼으면 저장할 표본 목록을, 아니면 null을 돌려준다. */
  takeNewSamples(): number[] | null {
    if (!this.samplesChanged) return null;
    this.samplesChanged = false;
    return this.samples;
  }
}
