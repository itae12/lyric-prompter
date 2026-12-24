import { LANG_LABELS, type Song } from './store';

type Props = {
  songs: Song[];
  onNew: () => void;
  onEdit: (song: Song) => void;
  onPlay: (song: Song) => void;
  onDelete: (song: Song) => void;
};

export default function SongList({ songs, onNew, onEdit, onPlay, onDelete }: Props) {
  return (
    <main className="page">
      <h1>가사 프롬프터</h1>
      <button className="primary" onClick={onNew}>
        새 곡
      </button>
      {songs.length === 0 ? (
        <p className="empty">아직 곡이 없습니다. [새 곡]을 눌러 가사를 입력하세요.</p>
      ) : (
        <ul className="song-list">
          {songs.map((song) => (
            <li key={song.id} className="song-item">
              <span className="title">{song.title}</span>
              <span className="lang">{LANG_LABELS[song.lang]}</span>
              <button className="primary" onClick={() => onPlay(song)}>
                재생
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
