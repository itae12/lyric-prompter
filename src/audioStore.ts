/** 음원을 이 기기의 브라우저(IndexedDB)에 저장한다. 서버로 보내지 않는다. */
export type StoredAudio = { type: string; data: ArrayBuffer };

const DB = 'prompter';
const STORE = 'audio';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function putAudio(id: string, audio: StoredAudio): Promise<void> {
  await run('readwrite', (s) => s.put(audio, id));
  // 저장 공간이 모자랄 때 브라우저가 음원을 먼저 지우지 않게 부탁한다. 거절해도 저장은 된다.
  void navigator.storage?.persist?.().catch(() => false);
}

export const getAudio = (id: string): Promise<StoredAudio | undefined> =>
  run<StoredAudio | undefined>('readonly', (s) => s.get(id));

export async function deleteAudio(id: string): Promise<void> {
  await run('readwrite', (s) => s.delete(id));
}
