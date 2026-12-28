import { useCallback, useState } from 'react';
import { deleteAudio, putAudio } from './audioStore';
import Player from './Player';
import Prompter from './Prompter';
import SongEditor from './SongEditor';
import SongList from './SongList';
import { parseSongFile } from './songFile';
import { loadSongs, saveSongs, type Song } from './store';
import type { Timing } from './timing';

type View = { kind: 'list' } | { kind: 'edit'; song: Song | null } | { kind: 'prompter' | 'player'; song: Song };

export default function App() {
  const [songs, setSongs] = useState<Song[]>(() => loadSongs());
  const [view, setView] = useState<View>({ kind: 'list' });

  const [message, setMessage] = useState('');

  function update(next: Song[]) {
    setSongs(next);
    saveSongs(next);
  }

  const saveTiming = useCallback((id: string, timing: Timing) => {
    setSongs((old) => {
      const next = old.map((s) => (s.id === id ? { ...s, timing } : s));
      saveSongs(next);
      return next;
    });
  }, []);

  async function importFile(file: File) {
    setMessage('가져오는 중입니다…');
    try {
      const found = parseSongFile(await file.text(), Date.now());
      const same = found.filter((f) => songs.some((s) => s.id === f.song.id)).length;
      if (same > 0 && !window.confirm(`이미 있는 곡 ${same}개를 파일의 내용으로 바꿀까요?`)) return setMessage('');
      for (const f of found) await putAudio(f.song.id, f.audio);
      update([...found.map((f) => f.song), ...songs.filter((s) => !found.some((f) => f.song.id === s.id))]);
      setMessage(`곡 ${found.length}개를 가져왔습니다.`);
    } catch (e) {
      setMessage(`가져오지 못했습니다. ${e instanceof Error ? e.message : ''}`);
    }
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

  if (view.kind === 'player') {
    const { id } = view.song;
    return <Player song={view.song} onTiming={(t) => saveTiming(id, t)} onExit={() => setView({ kind: 'list' })} />;
  }

  if (view.kind === 'prompter') {
    return <Prompter song={view.song} onExit={() => setView({ kind: 'list' })} />;
  }

  return (
    <SongList
      songs={songs}
      onNew={() => setView({ kind: 'edit', song: null })}
      onEdit={(song) => setView({ kind: 'edit', song })}
      message={message}
      onImport={importFile}
      onPractice={(song) => setView({ kind: 'player', song })}
      onPlay={(song) => setView({ kind: 'prompter', song })}
      onDelete={(song) => {
        update(songs.filter((s) => s.id !== song.id));
        if (song.hasAudio) void deleteAudio(song.id).catch(() => {});
      }}
    />
  );
}
