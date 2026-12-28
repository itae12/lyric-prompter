import { useState } from 'react';
import { putAudio } from './audioStore';
import { langFitsLyrics } from './langCheck';
import LyricsSearch from './LyricsSearch';
import { parseLyrics } from './lyrics';
import { LANG_LABELS, type Song, type SongLang } from './store';

type Props = {
  /** 수정할 곡. 새 곡이면 null. */
  song: Song | null;
  onSave: (song: Song) => void;
  onCancel: () => void;
};

const LANGS = Object.keys(LANG_LABELS) as SongLang[];

export default function SongEditor({ song, onSave, onCancel }: Props) {
  const [title, setTitle] = useState(song?.title ?? '');
  const [lang, setLang] = useState<SongLang | ''>(song?.lang ?? 'ko-KR');
  const [lyrics, setLyrics] = useState(song?.lyrics ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');

  function fillLyrics(found: string): boolean {
    if (lyrics.trim() && lyrics !== found && !window.confirm('지금 적힌 가사를 찾은 가사로 바꿀까요?')) return false;
    setLyrics(found);
    // 언어가 틀리면 음성 인식이 아무 글자도 내지 않는다. 맞지 않으면 다시 고르게 한다
    if (lang && !langFitsLyrics(lang, found)) setLang('');
    return true;
  }

  async function save() {
    if (!title.trim() || !lyrics.trim()) {
      setError('제목과 가사를 입력해 주세요.');
      return;
    }
    if (!lang || !langFitsLyrics(lang, lyrics)) {
      setError('가사에 맞는 언어를 골라 주세요. 언어가 다르면 줄이 자동으로 넘어가지 않습니다.');
      return;
    }
    const id = song?.id ?? crypto.randomUUID();
    if (file) {
      try {
        await putAudio(id, { type: file.type || 'audio/mpeg', data: await file.arrayBuffer() });
      } catch {
        setError('음원을 저장하지 못했습니다. 기기의 저장 공간을 확인해 주세요.');
        return;
      }
    }
    // 음원이나 줄이 바뀌면 예전 줄 시각은 맞지 않는다
    const text = (s: string) => parseLyrics(s).lines.map((l) => l.text).join('\n');
    const keep = song?.timing && !file && text(song.lyrics) === text(lyrics);
    onSave({
      id,
      title: title.trim(),
      lang,
      lyrics,
      updatedAt: Date.now(),
      ...((file || song?.hasAudio) && { hasAudio: true }),
      ...(keep && { timing: song.timing }),
    });
  }

  return (
    <main className="page">
      <h1>{song ? '곡 수정' : '새 곡'}</h1>
      <div className="form">
        <label>
          제목
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <LyricsSearch title={title} onPick={fillLyrics} />
        <label>
          언어
          <select value={lang} onChange={(e) => setLang(e.target.value as SongLang)}>
            {!lang && (
              <option value="" disabled>
                언어를 골라 주세요
              </option>
            )}
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {LANG_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
        <label>
          가사 (한 줄에 한 소절)
          <textarea value={lyrics} onChange={(e) => setLyrics(e.target.value)} />
        </label>
        <label>
          음원 (없어도 됩니다. 이 기기에만 저장합니다)
          <input type="file" accept="audio/*,.m4a,.mp3,.wav" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {song?.hasAudio && !file && <span>저장된 음원이 있습니다. 새로 고르면 바뀝니다.</span>}
        </label>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button className="primary" onClick={save}>
            저장
          </button>
          <button onClick={onCancel}>취소</button>
        </div>
      </div>
    </main>
  );
}
