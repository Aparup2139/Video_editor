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

// What to store, or null to leave storage alone. Samples show when nothing was read, which
// can also mean the read was too slow, so they must never replace what is saved.
export function rowsToSave(photos) {
  return photos.some(p => p.sample) ? null : photos.map(({ blob, spot, focus, zoom, hold, clip, trimIn, trimOut, speed }) =>
    ({ blob, spot, focus, zoom, hold, ...(clip && { trimIn, trimOut, speed }) }));
}

let timer;
export function savePhotos(photos) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const rows = rowsToSave(photos);
    if (!rows) return;
    database('readwrite', s => s.put(rows, 'photos')).catch(() => {});
  }, 400);
}

// Each template keeps its own song.
export async function loadSong(template) {
  try { return await database('readonly', s => s.get(`song-${template}`)) ?? null; } catch { return null; }
}

export function saveSong(template, song) {
  // `removed` remembers that the visitor turned a default song off.
  const row = song && (song.removed ? { removed: true }
    : { blob: song.blob, name: song.name, bpm: song.bpm, heard: song.heard, offset: song.offset, start: song.start, library: song.library });
  database('readwrite', s => (row ? s.put(row, `song-${template}`) : s.delete(`song-${template}`))).catch(() => {});
}
