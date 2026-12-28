import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { keyToStep } from './keys';
import { langFitsLyrics } from './langCheck';
import { parseLyrics } from './lyrics';
import { startOnsetDetector } from './onset';
import { getSpeechRecognitionCtor, Recognizer, type RecognizerStatus } from './recognizer';
import { PromptSession, type SessionView } from './session';
import { LANG_LABELS, loadLatencySamples, saveLatencySamples, type Song } from './store';

const TICK_MS = 100;
/** 재생 후 이 시간 동안 인식된 글자가 없으면 이유를 알린다 */
const SILENT_HINT_MS = 12_000;

const STATUS_LABELS: Record<RecognizerStatus, string> = {
  idle: '정지',
  listening: '듣는 중',
  restarting: '다시 시작 중',
  error: '오류',
};

function errorMessage(detail: string | undefined): string {
  if (detail === 'not-allowed' || detail === 'service-not-allowed') {
    return '마이크 권한이 없습니다. 브라우저 설정에서 마이크를 허용하거나 손으로 넘겨 주세요.';
  }
  if (detail === 'audio-capture') return '마이크를 찾지 못했습니다. 손으로 넘겨 주세요.';
  if (detail === 'network') return '음성 인식 서버에 연결하지 못했습니다. 인터넷 연결을 확인하거나 손으로 넘겨 주세요.';
  return `음성 인식 오류(${detail ?? '알 수 없음'}). 손으로 넘겨 주세요.`;
}

/** 마우스로 누른 버튼이 포커스를 받지 않게 한다. 포커스가 있으면 Space 키가 버튼을 눌러 버린다. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

type Props = { song: Song; onExit: () => void };

export default function Prompter({ song, onExit }: Props) {
  const parsed = useMemo(() => parseLyrics(song.lyrics), [song.lyrics]);
  const [session] = useState(() => new PromptSession(parsed, loadLatencySamples()));
  const [ctor] = useState(() => getSpeechRecognitionCtor());
  const [playing, setPlaying] = useState(ctor !== null); // 목록에서 [재생]을 눌러 들어왔으므로 바로 듣는다
  const [status, setStatus] = useState<RecognizerStatus>('idle');
  const [notice, setNotice] = useState(
    ctor ? '' : '이 브라우저는 음성 인식을 지원하지 않습니다. Chrome을 쓰거나 손으로 넘겨 주세요.',
  );
  const [view, setView] = useState<SessionView>(() => session.tick(performance.now()));
  const [waitedLong, setWaitedLong] = useState(false);
  const [heardSound, setHeardSound] = useState(false);
  const linesRef = useRef<HTMLDivElement>(null);

  // 재생 중에는 음성 인식과 음량 측정을 켠다
  useEffect(() => {
    if (!playing || !ctor) return;
    const recognizer = new Recognizer(ctor);
    recognizer.onTranscript = (t) => session.hear(t, performance.now());
    recognizer.onStatus = (s, detail) => {
      setStatus(s);
      if (s === 'error') {
        setNotice(errorMessage(detail));
        setPlaying(false);
      }
    };
    setNotice('');
    setWaitedLong(false);
    setHeardSound(false);
    const hintTimer = window.setTimeout(() => setWaitedLong(true), SILENT_HINT_MS);
    recognizer.start(song.lang);

    let stopOnset: (() => void) | null = null;
    let cancelled = false;
    startOnsetDetector(
      (t) => session.voiceOnset(t),
      () => setHeardSound(true),
    )
      .then((stop) => {
        if (cancelled) stop();
        else stopOnset = stop;
      })
      .catch(() => {
        // 마이크를 따로 열지 못하면 음량 측정 없이, 저장된 지연 시간으로 보정한다
      });

    return () => {
      cancelled = true;
      window.clearTimeout(hintTimer);
      recognizer.onStatus = () => {};
      recognizer.stop();
      stopOnset?.();
      setStatus((s) => (s === 'error' ? s : 'idle'));
    };
  }, [playing, ctor, session, song.lang]);

  // 100ms마다 현재 줄을 다시 계산한다
  useEffect(() => {
    const timer = window.setInterval(() => {
      setView(session.tick(performance.now()));
      const samples = session.takeNewSamples();
      if (samples) saveLatencySamples(samples);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [session]);

  const jump = useCallback(
    (line: number) => {
      session.jumpTo(line);
      setView(session.tick(performance.now()));
    },
    [session],
  );

  // 키보드·페달로 줄을 옮긴다
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const step = keyToStep(e.key);
      if (step === null) return;
      e.preventDefault();
      jump(session.tick(performance.now()).line + step);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [jump, session]);

  // 현재 줄이 화면 위쪽 3분의 1에 오게 스크롤한다
  useEffect(() => {
    const box = linesRef.current;
    const el = box?.children[view.line] as HTMLElement | undefined;
    if (!box || !el) return;
    box.scrollTo({ top: el.offsetTop - box.clientHeight / 3, behavior: 'smooth' });
  }, [view.line]);

  function silentHint(): string {
    if (!playing || view.heard) return '';
    const label = LANG_LABELS[song.lang];
    if (!langFitsLyrics(song.lang, song.lyrics)) {
      return `곡의 언어가 ${label}로 되어 있어 가사와 맞지 않습니다. 나가서 [수정]으로 언어를 바꿔 주세요.`;
    }
    if (!waitedLong) return '';
    return heardSound
      ? `소리는 들어오지만 가사를 알아듣지 못하고 있습니다. 곡의 언어(${label})가 맞는지 확인하고, 반주를 줄이고 마이크 가까이에서 불러 주세요.`
      : '마이크에 소리가 거의 들어오지 않습니다. Mac의 시스템 설정 > 사운드 > 입력에서 마이크를 확인해 주세요.';
  }
  const hint = notice || silentHint();

  function lineClass(i: number): string {
    if (i === view.line) return 'line current';
    if (i === view.line - 1) return 'line prev';
    if (i > view.line && i <= view.line + 2) return 'line next';
    return 'line';
  }

  return (
    <div className="prompter">
      <div className="bar">
        <span className="status">
          {song.title} · {ctor ? STATUS_LABELS[status] : '손으로 넘기기'}
        </span>
        {ctor && (
          <button onMouseDown={keepFocus} onClick={() => setPlaying((p) => !p)}>
            {playing ? '정지' : '재생'}
          </button>
        )}
        <button onMouseDown={keepFocus} onClick={onExit}>
          나가기
        </button>
      </div>
      {hint && <div className="notice">{hint}</div>}
      <div className="lines" ref={linesRef}>
        {parsed.lines.map((line, i) => (
          <p key={i} className={lineClass(i)} onClick={() => jump(i)}>
            {line.text}
          </p>
        ))}
      </div>
      <div className="debug">
        인식: {view.heard || '—'} · 지연 {Math.round(view.latencyMs)}ms · 속도{' '}
        {view.speedCps === null ? '—' : view.speedCps.toFixed(1)}글자/초
      </div>
    </div>
  );
}
