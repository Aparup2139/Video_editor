import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory, putBack, rowOf } from '../public/js/history.js';
import { isHeic, isWide } from '../public/js/heic.js';

const photo = () => ({ mips: [], spot: [.5, .2], focus: [.5, .5], zoom: 1, hold: 1 });
const step = (settings, photos = []) => ({ settings, photos: photos.map(rowOf), songs: {}, chosen: {}, selected: 0 });
const begin = first => { const history = createHistory(); history.reset(first); return history; };

test('undo goes back one change at a time, and redo comes forward', () => {
  const history = begin(step({ left: 'a' }));
  history.add(step({ left: 'b' }));
  history.add(step({ left: 'c' }));
  assert.equal(history.undo().settings.left, 'b');
  assert.equal(history.undo().settings.left, 'a');
  assert.equal(history.undo(), null);
  assert.equal(history.redo().settings.left, 'b');
  history.add(step({ left: 'd' }));
  assert.equal(history.canRedo, false);
  assert.equal(history.undo().settings.left, 'b');
});

test('typing is one step until there is a pause, and browsing templates is always one', () => {
  const history = begin(step({ left: '' }));
  history.add(step({ left: 'h' }), 'left', 0);
  history.add(step({ left: 'hi' }), 'left', 500);
  history.add(step({ left: 'hi!' }), 'left', 9000);
  history.add(step({ template: 'pov' }), 'template', 10000);
  history.add(step({ template: 'beat' }), 'template', 90000);
  assert.equal(history.undo().settings.left, 'hi!');
  assert.equal(history.undo().settings.left, 'hi');
  assert.equal(history.undo().settings.left, '');
});

test('nothing is added when nothing changed', () => {
  const one = photo(), history = begin(step({ left: 'a' }, [one]));
  history.add({ ...step({ left: 'a' }, [one]), selected: 3 });
  assert.equal(history.canUndo, false);
});

test('a photo gets its crop back, and a removed one returns', () => {
  const [one, two] = [photo(), photo()], history = begin(step({}, [one, two]));
  one.zoom = 2;
  history.add(step({}, [one, two]));
  history.add(step({}, [two]));
  assert.deepEqual(history.undo().photos.map(putBack), [one, two]);
  assert.equal(one.zoom, 2);
  history.undo().photos.map(putBack);
  assert.equal(one.zoom, 1);
});

test('photos made smaller are swapped in every step', () => {
  const [big, small, other] = [photo(), photo(), photo()], history = begin(step({}, [big]));
  history.add(step({ left: 'x' }, [big]));
  history.swap(new Map([[big, small]]));
  history.add(step({ left: 'x' }, [small, other]));
  history.undo();
  assert.equal(history.undo().photos[0].photo, small);
});

test('old steps go when they hold too many removed photos', () => {
  let photos = Array.from({ length: 30 }, photo);
  const history = begin(step({}, photos));
  while (photos.length) { photos = photos.slice(1); history.add(step({}, photos)); }
  let back = 0;
  while (history.undo()) back++;
  assert.equal(back, 12);
});

const bytes = (...parts) => Uint8Array.from(parts.flatMap(part => (typeof part === 'string' ? [...part].map(c => c.charCodeAt(0)) : part)));
const size = n => [0, 0, n >> 8, n & 255];

test('HEIC is told apart by its contents', () => {
  assert.ok(isHeic(bytes(size(24), 'ftyp', 'heic', size(0), 'mif1', 'heic')));
  assert.ok(isHeic(bytes(size(24), 'ftyp', 'mif1', size(0), 'mif1', 'heic')));
  assert.ok(!isHeic(bytes(size(24), 'ftyp', 'avif', size(0), 'mif1', 'avif')));
  assert.ok(!isHeic(bytes(size(24), 'ftyp', 'isom', size(0), 'isom', 'mp42')));
  assert.ok(!isHeic(bytes([255, 216, 255, 224], 'JFIF, and then some')));
  assert.ok(!isHeic(bytes('junk')));
});

test('Display P3 is found in either kind of colour box', () => {
  const pad = Array(40).fill(0), wide = [...'Display P3'].flatMap(c => [0, c.charCodeAt(0)]);
  assert.ok(isWide(bytes(pad, size(12 + wide.length), 'colr', 'prof', wide, pad)));
  assert.ok(isWide(bytes(pad, size(19), 'colr', 'nclx', [0, 12, 0, 13, 0, 6, 128], pad)));
  assert.ok(!isWide(bytes(pad, size(19), 'colr', 'nclx', [0, 1, 0, 13, 0, 6, 128], pad)));
  assert.ok(!isWide(bytes(pad, size(16), 'colr', 'prof', 'sRGB', wide, pad)));
});
