import { LANG_LABELS, type Song } from './store';

type Props = {
  songs: Song[];
  onNew: () => void;
  onEdit: (song: Song) => void;
  onPlay: (song: Song) => void;
  onPractice: (song: Song) => void;
  onImport: (file: File) => void;
  message: string;
  onDelete: (song: Song) => void;
};

export default function SongList({ songs, onNew, onEdit, onPlay, onPractice, onImport, message, onDelete }: Props) {
  return (
    <main className="page">
      <h1>가사 프롬프터</h1>
      <div className="top-actions">
        <button className="primary" onClick={onNew}>
          새 곡
        </button>
        <label className="button">
          곡 파일 가져오기
          <input
            type="file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {message && <p role="status">{message}</p>}
      {songs.length === 0 ? (
        <p className="empty">아직 곡이 없습니다. [새 곡]을 눌러 가사를 입력하세요.</p>
      ) : (
        <ul className="song-list">
          {songs.map((song) => (
            <li key={song.id} className="song-item">
              <span className="title">{song.title}</span>
              <span className="lang">{LANG_LABELS[song.lang]}</span>
              {song.hasAudio && (
                <button className="primary" onClick={() => onPractice(song)}>
                  음원 연습
                </button>
              )}
              <button className={song.hasAudio ? '' : 'primary'} onClick={() => onPlay(song)}>
                듣고 따라가기
              </button>
              <button onClick={() => onEdit(song)}>수정</button>
              <button
                className="danger"
                onClick={() => {
                  if (window.confirm(`'${song.title}'을(를) 삭제할까요?`)) onDelete(song);
                }}
              >
                삭제
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
