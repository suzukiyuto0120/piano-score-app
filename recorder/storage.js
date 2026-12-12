/**
 * 録音と採譜結果をブラウザの中（IndexedDB）に保存する。
 * エンジンを切り替えるとページを読み込み直すので、同じ録音を使い続けるために保存しておく。
 * データはこのパソコンのブラウザの中だけにあり、外には送らない。
 */

const DB_NAME = 'piano-score-recorder';
const STORE = 'kv';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const save = (key, value) => run('readwrite', (s) => s.put(value, key));
export const load = (key) => run('readonly', (s) => s.get(key));
export const remove = (key) => run('readwrite', (s) => s.delete(key));
