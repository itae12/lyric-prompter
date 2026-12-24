import { useState } from 'react';
import Prompter from './Prompter';
import SongEditor from './SongEditor';
import SongList from './SongList';
import { loadSongs, saveSongs, type Song } from './store';

type View = { kind: 'list' } | { kind: 'edit'; song: Song | null } | { kind: 'prompter'; song: Song };

export default function App() {
  const [songs, setSongs] = useState<Song[]>(() => loadSongs());
  const [view, setView] = useState<View>({ kind: 'list' });

  function update(next: Song[]) {
    setSongs(next);
    saveSongs(next);
  }

  if (view.kind === 'edit') {
    return (
      <SongEditor
        song={view.song}
        onCancel={() => setView({ kind: 'list' })}
        onSave={(song) => {
          // 저장한 곡을 목록 맨 위로 올린다
          update([song, ...songs.filter((s) => s.id !== song.id)]);
          setView({ kind: 'list' });
        }}
      />
    );
  }

  if (view.kind === 'prompter') {
    return <Prompter song={view.song} onExit={() => setView({ kind: 'list' })} />;
  }

  return (
    <SongList
      songs={songs}
      onNew={() => setView({ kind: 'edit', song: null })}
      onEdit={(song) => setView({ kind: 'edit', song })}
      onPlay={(song) => setView({ kind: 'prompter', song })}
      onDelete={(song) => update(songs.filter((s) => s.id !== song.id))}
    />
  );
}
