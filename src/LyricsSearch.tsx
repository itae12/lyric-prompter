import { useEffect, useRef, useState } from 'react';
import { formatDuration, searchLyrics, type LyricsHit } from './lrclib';

type Props = {
  title: string;
  /** 고른 가사를 넘긴다. 가사를 채웠으면 true를 돌려받는다. */
  onPick: (lyrics: string) => boolean;
};

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; hits: LyricsHit[] }
  | { kind: 'picked' }
  | { kind: 'error' };

export default function LyricsSearch({ title, onPick }: Props) {
  const [artist, setArtist] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function search() {
    if (!title.trim()) return;
    request.current?.abort(); // 앞 검색의 늦은 응답이 새 결과를 덮지 않게 한다
    const controller = new AbortController();
    request.current = controller;
    setState({ kind: 'loading' });
    try {
      const hits = await searchLyrics(title, artist, controller.signal);
      if (!controller.signal.aborted) setState({ kind: 'done', hits });
    } catch {
      if (!controller.signal.aborted) setState({ kind: 'error' });
    }
  }

  return (
    <section className="lyrics-search">
      <div className="search-row">
        <input
          aria-label="가수 또는 작곡가"
          placeholder="가수·작곡가 (안 적어도 됨)"
          value={artist}
          onChange={(e) => setArtist(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) void search();
          }}
        />
        <button onClick={() => void search()} disabled={!title.trim() || state.kind === 'loading'}>
          제목으로 가사 찾기
        </button>
      </div>
      <div role="status">
        {state.kind === 'loading' && <p className="empty">가사를 찾는 중입니다…</p>}
        {state.kind === 'error' && <p className="error">가사를 찾지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.</p>}
        {state.kind === 'picked' && <p className="empty">가사를 채웠습니다. 언어가 맞는지 확인해 주세요.</p>}
        {state.kind === 'done' && state.hits.length === 0 && (
          <p className="empty">검색 결과가 없습니다. 원어 제목으로 바꾸거나, 가사를 직접 붙여 넣어 주세요.</p>
        )}
      </div>
      {state.kind === 'done' && state.hits.length > 0 && (
        <ul className="hits">
          {state.hits.map((hit) => (
            <li key={hit.id}>
              <button
                onClick={() => {
                  if (onPick(hit.lyrics)) setState({ kind: 'picked' });
                }}
              >
                <strong>{hit.title}</strong>
                <span>
                  {hit.artist}
                  {hit.duration > 0 && ` · ${formatDuration(hit.duration)}`}
                </span>
                <span>{hit.lyrics.split('\n').filter((l) => l.trim()).slice(0, 2).join(' / ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
