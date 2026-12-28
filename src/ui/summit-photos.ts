import { isStoryCaseId } from '../sim/story-state';

let generation = 0;
let pending = Promise.resolve();
const STORE = 'first-clears';

async function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('keep-gary-alive:summit-photos', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = work(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return undefined;
  }
}

export function saveSummitPhoto(id: string, source: HTMLCanvasElement) {
  if (!isStoryCaseId(id) || !source.width || !source.height || typeof indexedDB === 'undefined') return;
  const epoch = generation;
  const image = document.createElement('canvas');
  const scale = Math.min(1, 480 / source.width, 270 / source.height);
  image.width = Math.round(source.width * scale);
  image.height = Math.round(source.height * scale);
  try {
    const ctx = image.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(source, 0, 0, image.width, image.height);
    pending = pending.then(async () => {
      if (epoch !== generation) return;
      const blob = await new Promise<Blob | null>(resolve => image.toBlob(resolve, 'image/webp', 0.78));
      if (blob && epoch === generation) await transact('readwrite', store => store.add(blob, id));
    }).catch(() => {});
  } catch {
    // The dossier uses its illustrated cover when the canvas cannot be copied.
  }
}

export async function getSummitPhoto(id: string): Promise<Blob | undefined> {
  await pending;
  return transact('readonly', store => store.get(id));
}

export function clearSummitPhotos() {
  generation++;
  if (typeof indexedDB === 'undefined') return;
  pending = pending.then(async () => {
    await transact('readwrite', store => store.clear());
  });
}
