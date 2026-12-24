import { describe, expect, it } from 'vitest';
import {
  loadLatencySamples,
  loadSongs,
  saveLatencySamples,
  saveSongs,
  type Song,
  type StorageLike,
} from './store';

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

const SONG: Song = { id: 'a', title: '첫 곡', lang: 'ko-KR', lyrics: '오늘도 너를 생각해', updatedAt: 1 };

describe('store', () => {
  it('저장한 곡을 다시 읽는다', () => {
    const storage = memoryStorage();
    saveSongs([SONG], storage);
    expect(loadSongs(storage)).toEqual([SONG]);
  });

  it('저장된 것이 없거나 JSON이 깨졌으면 빈 목록을 돌려준다', () => {
    expect(loadSongs(memoryStorage())).toEqual([]);
    expect(loadSongs(memoryStorage({ 'prompter.songs.v1': '{broken' }))).toEqual([]);
  });

  it('형식이 맞지 않는 곡은 버린다', () => {
    const raw = JSON.stringify([SONG, { id: 'b', title: 1 }, { ...SONG, id: 'c', lang: 'xx' }]);
    expect(loadSongs(memoryStorage({ 'prompter.songs.v1': raw }))).toEqual([SONG]);
  });

  it('저장소를 쓸 수 없어도 예외를 던지지 않는다', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(() => saveSongs([SONG], broken)).not.toThrow();
    expect(loadSongs(broken)).toEqual([]);
    expect(loadSongs(null)).toEqual([]);
  });

  it('지연 시간 표본을 저장하고 다시 읽는다', () => {
    const storage = memoryStorage();
    saveLatencySamples([700, 820], storage);
    expect(loadLatencySamples(storage)).toEqual([700, 820]);
    expect(loadLatencySamples(memoryStorage({ 'prompter.latency.v1': '[700,"x",null]' }))).toEqual([700]);
  });
});
