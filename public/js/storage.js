// Remembers settings and photos in this browser. Nothing leaves the device.
// Storage can be full, blocked or private, so every failure is quiet.

const KEY = 'zoom-out-reel';

export function loadSettings() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

export function saveSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* not remembered */ }
}

function database(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(KEY, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('reel');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('reel', mode), request = action(tx.objectStore('reel'));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

export async function loadPhotos() {
  try {
    const timeout = new Promise(done => setTimeout(done, 1500));
    return await Promise.race([database('readonly', s => s.get('photos')), timeout]) ?? [];
  } catch { return []; }
}

let timer;
export function savePhotos(photos) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const rows = photos.filter(p => !p.sample).map(({ blob, spot, shift }) => ({ blob, spot, shift }));
    database('readwrite', s => s.put(rows, 'photos')).catch(() => {});
  }, 400);
}
