import { readFileSync } from 'node:fs';

const seed = JSON.parse(readFileSync(new URL('./music-catalog.json', import.meta.url), 'utf8'));
const cache = new Map();
const pending = new Map();
let retryAt = 0;

// Only public-domain dedications from the expected audio host. Never proxy user-supplied URLs.
export function normalizeTrack(item) {
  const id = /^https:\/\/cdn\.freesound\.org\/previews\/\d+\/(\d+)_\d+-hq\.mp3$/.exec(item.url)?.[1];
  if (!id || item.license !== 'cc0' || item.source !== 'freesound' || !item.title ||
      !(item.duration >= 15000 && item.duration <= 300000) || item.mature) return null;
  return { id, title: item.title.replace(/\.(mp3|wav|ogg|flac)$/i, '').slice(0, 120),
    artist: item.creator || 'Unknown artist', duration: Math.round(item.duration / 1000),
    url: item.url, source: 'https://freesound.org/s/' + id + '/', license: 'cc0' };
}

async function online(query, request) {
  const hit = cache.get(query);
  if (hit?.expires > Date.now()) return hit.tracks;
  if (Date.now() < retryAt) throw Error('quota');
  if (pending.has(query)) return pending.get(query);
  if (pending.size >= 4) throw Error('busy');
  const task = (async () => {
    const params = new URLSearchParams({ q: query, source: 'freesound', license: 'cc0', length: 'medium,long', page_size: '20' });
    const response = await request('https://api.openverse.org/v1/audio/?' + params, {
      signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' },
    });
    if (response.status === 429) {
      retryAt = Date.now() + 1000 * Math.min(86400, Number(response.headers.get('retry-after')) || 300);
      throw Error('quota');
    }
    if (!response.ok) throw Error('offline');
    const tracks = (await response.json()).results.map(normalizeTrack).filter(Boolean);
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(query, { tracks, expires: Date.now() + 3600000 });
    return tracks;
  })();
  pending.set(query, task);
  try { return await task; } finally { pending.delete(query); }
}

export async function searchMusic(raw, request = fetch) {
  const query = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const matches = seed.filter(t => query.split(' ').every(token =>
    [t.title, t.artist, t.genre].join(' ').toLowerCase().includes(token)));
  if (!query) return { tracks: matches };
  try {
    const more = await online(query, request);
    const ids = new Set(matches.map(t => t.id));
    return { tracks: [...matches, ...more.filter(t => !ids.has(t.id))] };
  } catch (err) {
    return { tracks: matches, limited: err.message === 'quota' ? 'quota' : 'offline' };
  }
}

export async function musicApi(req, res, next) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/api/music') return next();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const query = url.searchParams.get('q') || '';
  if (req.method !== 'GET' || query.length > 80) {
    res.statusCode = req.method !== 'GET' ? 405 : 400;
    return res.end('{}');
  }
  const data = await searchMusic(query);
  res.setHeader('Cache-Control', data.limited ? 'no-store' : 'public, max-age=900');
  res.end(JSON.stringify(data));
}
