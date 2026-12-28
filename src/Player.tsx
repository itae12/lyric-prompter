import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAudio } from './audioStore';
import { keyToStep } from './keys';
import { parseLyrics } from './lyrics';
import type { Song } from './store';
import { clock, emptyTiming, LEAD_SEC, lineAtTime, setLineTime, validTiming, type Timing } from './timing';

type Props = { song: Song; onTiming: (t: Timing) => void; onExit: () => void };

/** 저장한 음원을 틀고, 재생 위치에 맞춰 줄을 표시한다. 줄을 누르면 그 줄부터 재생한다. */
export default function Player({ song, onTiming, onExit }: Props) {
  const lines = useMemo(() => parseLyrics(song.lyrics).lines, [song.lyrics]);
  const [timing, setTiming] = useState<Timing | null>(() => validTiming(song.timing, lines.length));
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [sec, setSec] = useState(0);
  const [length, setLength] = useState(0);
  const [line, setLine] = useState(-1);
  const [loop, setLoop] = useState(false);
  /** 줄 시각을 맞추는 중이면 다음에 시작할 줄 번호 */
  const [marking, setMarking] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  /** 방금 누른 줄. 조금 앞에서 재생하는 동안에도 이 줄을 표시하고, 반복할 때 기준이 된다. */
  const picked = useRef<number | null>(null);

  useEffect(() => {
    let made = '';
    let gone = false;
    getAudio(song.id)
      .then((a) => {
        if (gone) return;
        if (!a) return setError('이 기기에 음원이 없습니다. 곡 파일을 다시 가져오거나, [수정]에서 음원을 고르세요.');
        made = URL.createObjectURL(new Blob([a.data], { type: a.type }));
        setUrl(made);
      })
      .catch(() => setError('이 브라우저에서 저장된 음원을 읽지 못했습니다.'));
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [song.id]);

  const play = useCallback(() => {
    audioRef.current?.play().catch((e: Error) => {
      if (e.name !== 'AbortError') setError('이 음원을 재생하지 못했습니다. 다른 형식(m4a, mp3)으로 바꿔 보세요.');
    });
  }, []);

  const jump = useCallback(
    (i: number) => {
      const a = audioRef.current;
      if (!a || !timing || marking !== null || i < 0 || i >= lines.length) return;
      picked.current = i;
      setLine(i);
      a.currentTime = Math.max(0, timing.times[i] - LEAD_SEC);
      play();
    },
    [timing, marking, lines.length, play],
  );

  // 재생하는 동안 화면을 새로 그릴 때마다 줄을 맞춘다
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const tick = () => {
      const a = audioRef.current;
      if (a && !a.seeking) {
        const t = a.currentTime;
        setSec(t);
        if (timing && marking === null) {
          const p = picked.current;
          const end = p === null ? 0 : (timing.times[p + 1] ?? a.duration) - 0.1;
          if (loop && p !== null && t >= end) {
            a.currentTime = Math.max(0, timing.times[p] - LEAD_SEC);
          } else {
            const lead = p !== null && t < timing.times[p] && t > timing.times[p] - LEAD_SEC - 0.3;
            setLine(lead ? p : lineAtTime(timing.times, t));
          }
        }
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, timing, loop, marking]);

  // 재생하는 동안 화면이 꺼지지 않게 한다
  useEffect(() => {
    if (!playing || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    navigator.wakeLock
      .request('screen')
      .then((l) => (gone ? void l.release() : (lock = l)))
      .catch(() => {});
    return () => {
      gone = true;
      void lock?.release();
    };
  }, [playing]);

  const mark = useCallback(() => {
    const a = audioRef.current;
    if (!a || marking === null) return;
    const next = setLineTime(timing ?? emptyTiming(lines.length), marking, a.currentTime);
    setTiming(next);
    onTiming(next);
    setLine(marking);
    setMarking(marking + 1 < lines.length ? marking + 1 : null);
  }, [marking, timing, lines.length, onTiming]);

  function startMarking() {
    const a = audioRef.current;
    if (!a) return;
    if (timing && !window.confirm('처음부터 재생하면서 줄 시각을 새로 맞출까요? 지금 시각은 지워집니다.')) return;
    setTiming(null);
    picked.current = null;
    setLoop(false);
    setLine(-1);
    setMarking(0);
    a.currentTime = 0;
    play();
  }

  function stopMarking() {
    audioRef.current?.pause();
    setMarking(null);
    if (!timing) setTiming(validTiming(song.timing, lines.length)); // 한 줄도 맞추지 않았으면 원래대로
  }

  function nudge(by: number) {
    if (!timing || line < 0) return;
    const next = setLineTime(timing, line, timing.times[line] + by);
    setTiming(next);
    onTiming(next);
    picked.current = line;
    const a = audioRef.current;
    if (a) a.currentTime = Math.max(0, next.times[line] - LEAD_SEC);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const step = keyToStep(e.key);
      if (step === null && e.key !== 'Enter') return;
      if (e.target instanceof HTMLButtonElement && e.key === 'Enter') return;
      e.preventDefault();
      if (marking !== null) mark();
      else if (step !== null) jump(line + step);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [marking, mark, jump, line]);

  // 현재 줄이 화면 위쪽 3분의 1에 오게 스크롤한다
  useEffect(() => {
    const box = linesRef.current;
    const el = box?.children[Math.max(0, line)] as HTMLElement | undefined;
    if (box && el) box.scrollTo({ top: el.offsetTop - box.clientHeight / 3, behavior: 'smooth' });
  }, [line]);

  const guessed = timing?.guessed.filter(Boolean).length ?? 0;
  let hint = '줄을 누르면 그 줄부터 재생합니다.';
  if (error) hint = error;
  else if (marking !== null) hint = `'${lines[marking].text}'을(를) 부르기 시작할 때 [줄 시작]을 누르세요.`;
  else if (!timing) hint = '줄 시각이 없습니다. [시각 맞추기]를 누르고 한 번 들으면서 맞춰 주세요.';
  else if (guessed > 0) hint += ` '짐작' ${guessed}줄은 시각이 틀릴 수 있습니다.`;

  return (
    <div className="prompter player">
      <div className="bar">
        <span className="status">{song.title}</span>
        <button onClick={onExit}>나가기</button>
      </div>
      <div className="lines" ref={linesRef}>
        {lines.map((l, i) => (
          <p key={i} className={`line${i === line ? ' current' : i < line ? ' prev' : ' next'}`} onClick={() => jump(i)}>
            {l.text}
            {timing?.guessed[i] && marking === null && <small> 짐작</small>}
          </p>
        ))}
      </div>
      <div className="controls">
        <div className={error ? 'hint error' : 'hint'}>{hint}</div>
        <div className="seek">
          <span>{clock(sec)}</span>
          <input
            type="range"
            aria-label="재생 위치"
            min={0}
            max={length || 1}
            step={0.1}
            value={sec}
            disabled={marking !== null}
            onChange={(e) => {
              const t = Number(e.target.value);
              picked.current = null;
              setSec(t);
              if (audioRef.current) audioRef.current.currentTime = t;
              if (timing) setLine(lineAtTime(timing.times, t));
            }}
          />
          <span>{clock(length)}</span>
        </div>
        <div className="buttons">
          {marking !== null ? (
            <>
              <button className="primary big" onClick={mark}>
                줄 시작
              </button>
              <button onClick={stopMarking}>그만</button>
            </>
          ) : (
            <>
              <button className="primary" disabled={!url} onClick={() => (playing ? audioRef.current?.pause() : play())}>
                {playing ? '멈춤' : '재생'}
              </button>
              <button
                className={loop ? 'on' : ''}
                aria-pressed={loop}
                disabled={!timing || line < 0}
                onClick={() => {
                  picked.current = line;
                  setLoop(!loop);
                }}
              >
                이 줄 반복
              </button>
              <button disabled={!timing || line < 0} onClick={() => nudge(-0.5)}>
                0.5초 앞으로
              </button>
              <button disabled={!timing || line < 0} onClick={() => nudge(0.5)}>
                0.5초 뒤로
              </button>
              <button disabled={!url} onClick={startMarking}>
                시각 맞추기
              </button>
            </>
          )}
        </div>
      </div>
      {url && (
        <audio
          ref={audioRef}
          src={url}
          preload="auto"
          onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setMarking(null)}
          onError={() => setError('이 음원을 열지 못했습니다. 다른 형식(m4a, mp3)으로 바꿔 보세요.')}
        />
      )}
    </div>
  );
}
