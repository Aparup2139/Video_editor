import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTrack, searchMusic } from '../music-api.js';

const item = { source: 'freesound', title: 'Free example.wav', duration: 45000, creator: 'A',
  license: 'cc0', url: 'https://cdn.freesound.org/previews/123/123456_123-hq.mp3' };

test('only accepts bounded CC0 Freesound audio from the approved CDN', () => {
  assert.equal(normalizeTrack(item).title, 'Free example');
  for (const patch of [{ license: 'by' }, { source: 'other' }, { duration: 1 }, { duration: 5000000 },
    { mature: true }, { url: 'https://example.com/t.mp3' }, { url: item.url + '?other' }])
    assert.equal(normalizeTrack({ ...item, ...patch }), null);
});

test('the catalog loads without a remote request and survives a quota error', async () => {
  const { tracks } = await searchMusic('', () => assert.fail());
  assert.equal(new Set(tracks.map(t => t.id)).size, tracks.length);
  assert.ok(tracks.length >= 40);
  for (const track of tracks) assert.equal(normalizeTrack({ ...track, source: 'freesound', duration: track.duration * 1000 }).id, track.id);
  const result = await searchMusic('lofi', async () => { throw Error('quota'); });
  assert.equal(result.limited, 'quota');
  assert.ok(result.tracks.length);
});

test('explicit searches encode terms, filter results and cache repeated requests', async () => {
  let calls = 0;
  const request = async url => {
    calls++;
    const params = new URL(url).searchParams;
    assert.equal(params.get('q'), 'example & test');
    assert.equal(params.get('license'), 'cc0');
    return Response.json({ results: [item, { ...item, license: 'by-nc' }] });
  };
  const a = await searchMusic(' Example & Test ', request);
  const b = await searchMusic('example & test', request);
  assert.deepEqual(a, b);
  assert.equal(a.tracks.length, 1);
  assert.equal(calls, 1);
});
