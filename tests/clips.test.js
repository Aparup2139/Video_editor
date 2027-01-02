import test from 'node:test';
import assert from 'node:assert/strict';
import { isVideo, clipTime } from '../src/core/clips.js';
import { rowOf, putBack } from '../src/core/history.js';
import { DEFAULTS } from '../src/core/motion.js';
import { rowsToSave } from '../src/core/storage.js';
import { startOf, timed } from '../src/core/timelines.js';

test('recognizes videos even when a phone omits their MIME type', () => {
  assert.ok(isVideo({ name: 'holiday.MOV', type: '' }));
  assert.ok(isVideo({ type: 'video/webm' }));
  assert.ok(!isVideo({ name: 'movie.mp4.jpg', type: 'image/jpeg' }));
});

test('clip playback starts at the trim, respects speed and loops inside the selection', () => {
  const clip = { trimIn: 2, trimOut: 5, speed: 1.5 };
  assert.equal(clipTime(clip, 0), 2);
  assert.equal(clipTime(clip, 1), 3.5);
  assert.equal(clipTime(clip, 2), 2);
  assert.equal(clipTime(clip, 4.5), 2.75);
});

test('undo restores video edits and storage excludes live decoders', () => {
  const saved = { blob: 1, spot: 2, focus: [.4, .5], zoom: 1, hold: 1, trimIn: .5, trimOut: 4, speed: 2 };
  const photo = { ...saved, clip: { video: {} }, mips: [] };
  const row = rowOf(photo);
  Object.assign(photo, { trimIn: 1, trimOut: 3, speed: .5 });
  assert.equal(putBack(row), photo);
  assert.deepEqual(rowsToSave([photo]), [saved]);
});

test('a beat-synced clip starts on the cut even when the preview jumps in early', () => {
  const plan = timed([{ hold: 2 }, { hold: 1 }], { ...DEFAULTS, template: 'beat', bpm: 120 });
  assert.equal(startOf(1, plan, 2, false), 1);
  assert.equal(startOf(1, plan, 2), .75);
});
