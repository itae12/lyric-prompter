export const ONSET = {
  /** 이 시간 이상 조용하다가 소리가 커지면 노래 시작으로 본다 */
  SILENCE_MS: 600,
  /** 배경 음량의 몇 배를 넘으면 소리로 볼지 */
  LOUD_RATIO: 3,
  /** 배경이 아주 조용해도 이 음량(RMS) 이하는 소리로 보지 않는다 */
  MIN_LOUD_RMS: 0.02,
  /** 배경 음량의 시작값 */
  INITIAL_FLOOR: 0.005,
  /** 음량이 배경보다 작을 때 배경을 따라 내려가는 비율(프레임당) */
  FLOOR_DOWN: 0.1,
  /** 음량이 배경보다 클 때 배경을 따라 올라가는 비율(프레임당). 배경 소음이 커져도 기준이 따라간다 */
  FLOOR_UP: 0.002,
  /** 음량을 읽는 간격 */
  FRAME_MS: 20,
} as const;

export type OnsetState = { floor: number; quietSince: number | null };

export const initialOnset: OnsetState = { floor: ONSET.INITIAL_FLOOR, quietSince: null };

/** 음량(RMS) 하나를 넣고, 이 프레임이 노래 시작인지 판정한다. */
export function feedLevel(state: OnsetState, rms: number, t: number): { state: OnsetState; onset: boolean } {
  const loud = rms > Math.max(state.floor * ONSET.LOUD_RATIO, ONSET.MIN_LOUD_RMS);
  const rate = rms < state.floor ? ONSET.FLOOR_DOWN : ONSET.FLOOR_UP;
  const floor = state.floor + (rms - state.floor) * rate;
  if (!loud) return { state: { floor, quietSince: state.quietSince ?? t }, onset: false };
  const onset = state.quietSince !== null && t - state.quietSince >= ONSET.SILENCE_MS;
  return { state: { floor, quietSince: null }, onset };
}

/**
 * 마이크를 따로 열어 음량을 읽고, 노래 시작 시각(performance.now 기준)을 알린다.
 * onLoud는 마이크에 소리가 들어올 때마다 부른다.
 * 돌려준 함수를 부르면 마이크를 닫는다. 마이크를 열지 못하면 예외를 던진다.
 */
export async function startOnsetDetector(
  onOnset: (t: number) => void,
  onLoud: () => void = () => {},
): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const ctx = new AudioContext();
  await ctx.resume();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);

  let state = initialOnset;
  const timer = window.setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const now = performance.now();
    const rms = Math.sqrt(sum / buf.length);
    if (rms > ONSET.MIN_LOUD_RMS) onLoud();
    const result = feedLevel(state, rms, now);
    state = result.state;
    if (result.onset) onOnset(now);
  }, ONSET.FRAME_MS);

  return () => {
    window.clearInterval(timer);
    source.disconnect();
    stream.getTracks().forEach((track) => track.stop());
    void ctx.close();
  };
}
