import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { detectBeats } from '../public/js/beats.js';
import { DEFAULTS } from '../public/js/motion.js';
import { moveItem } from '../public/js/order.js';
import { rowsToSave } from '../public/js/storage.js';
import { drawFrame } from '../public/js/templates.js';
import { STARTERS } from '../public/js/samples.js';
import { collageAt, lengthOf, photosNeeded, songStart, wordCutAt } from '../public/js/timelines.js';
import { photoTip } from '../public/js/tips.js';
import { defaultTrack } from '../public/js/tracks.js';

const TEMPLATES = ['zoom', 'polaroid', 'beat', 'magazine', 'remember', 'goodbye', 'theend', 'rewind', 'wordcut', 'collage'];

// A canvas that accepts every drawing call and counts the pictures drawn.
function canvas(drawn) {
  const self = { width: 270, height: 480 };
  const paint = { addColorStop() {} };
  const ctx = new Proxy({ canvas: self }, {
    get: (target, name) => (name in target ? target[name]
      : name === 'drawImage' ? () => drawn.push(1)
      : name === 'measureText' ? () => ({ width: 100 })
      : () => paint),
    set: (target, name, value) => { target[name] = value; return true; },
  });
  self.getContext = () => ctx;
  return self;
}

test('every template draws every moment, with one photo or many, whole or filled', () => {
  const drawn = [];
  globalThis.document = { createElement: () => canvas(drawn) };
  const photo = { w: 1200, h: 1600, spot: [.5, .5], shift: .5, mips: [{ width: 1200, height: 1600 }] };
  for (const template of TEMPLATES) for (const count of [1, 2, 40]) for (const fit of ['whole', 'fill']) {
    const settings = { ...DEFAULTS, template, fit }, photos = Array(count).fill(photo);
    const before = drawn.length, ctx = canvas(drawn).getContext('2d');
    for (let time = 0; time <= lengthOf(count, settings); time += .1) drawFrame(ctx, 270, 480, time, photos, settings);
    assert.ok(drawn.length > before, `${template} with ${count} drew no photo`);
  }
});

test('word cuts end on the sign-off, and word cuts and collage show every photo', () => {
  for (const [template, at] of [['wordcut', wordCutAt], ['collage', collageAt]]) {
    const settings = { ...DEFAULTS, template, bpm: 90 }, seen = new Set();
    for (let time = 0; time < lengthOf(40, settings); time += .05) {
      const shot = at(time, 40, settings);
      seen.add(shot.photo);
      shot.prints?.forEach(print => seen.add(print.photo));
    }
    assert.equal(seen.size, 40, template);
  }
  const settings = { ...DEFAULTS, template: 'wordcut' }, last = wordCutAt(lengthOf(5, settings) - .1, 5, settings);
  assert.deepEqual([last.big, last.word, last.photo], [true, settings.signoff, 4]);
});

test('word cuts ask for exactly one photo a word and one more', () => {
  const settings = { ...DEFAULTS, template: 'wordcut', script: ' one two   three ' };
  assert.equal(photosNeeded(settings), 4);
  assert.match(photoTip('wordcut', 1, 4), /exactly 4 photos.*Add 3 more/);
  assert.match(photoTip('wordcut', 4, 4), /exactly 4 photos.*just right/);
  assert.match(photoTip('wordcut', 6, 4), /Remove 2/);
  assert.equal(wordCutAt(lengthOf(4, settings) - .1, 4, settings).photo, 3);
  assert.equal(wordCutAt(2.5 * 60 / settings.bpm / 2, 4, settings).word, 'three');
});

test('a hyphen shares a beat, (n) holds a word, and the song\'s beat sets the pace', () => {
  const settings = { ...DEFAULTS, template: 'wordcut', script: 'one two-too three(2 beats) four', songBeat: .5 };
  const at = time => wordCutAt(time, 10, settings);
  assert.equal(photosNeeded(settings), 5);
  assert.deepEqual([.2, .7, 1.2, 1.9, 2.2].map(time => at(time).word), ['one', 'two too', 'three', 'three', 'four']);
  assert.deepEqual([at(2.6).big, at(2.6).photo, lengthOf(10, settings), songStart(.133, settings)], [true, 4, 2.5 + .6, 0]);
  // With no timed song, the held word still gets two beats of the slider's tempo.
  assert.equal(wordCutAt(1.1, 5, { ...settings, songBeat: null }).word, 'three');
});

test('the default song\'s beat brings the last word in just before the song ends', () => {
  const list = JSON.parse(readFileSync(new URL('../public/tracks/tracks.json', import.meta.url), 'utf8'));
  const settings = { ...DEFAULTS, template: 'wordcut', songBeat: list.wordcut.beat };
  const signOff = lengthOf(photosNeeded(settings), settings) - .6;
  assert.equal(photosNeeded(settings), 44);
  assert.ok(signOff > 11.5 && signOff < 12.35, `sign-off at ${signOff}`);
});

test('a spaced hold adds no blank word, and a faster speed never makes word cuts longer', () => {
  const settings = { ...DEFAULTS, template: 'wordcut', script: 'one two (2 beats) three' };
  assert.equal(photosNeeded(settings), 4);
  assert.ok(lengthOf(44, { ...settings, bpm: 106 }) < lengthOf(44, { ...settings, bpm: 105 }));
});

test('finds the tempo and first beat of a song, and lines photo changes up with it', () => {
  const rate = 44100, song = new Float32Array(rate * 20);
  for (let t = .3; t < 20; t += .5) {
    for (let i = 0; i < 1500; i++) song[Math.round(t * rate) + i] = Math.sin(i * .3) * (1 - i / 1500);
  }
  const found = detectBeats(song, rate);
  assert.ok(Math.abs(found.bpm - 120) < .5 && Math.abs(found.offset - .3) < .04, JSON.stringify(found));
  const start = songStart(.3, { ...DEFAULTS, template: 'beat', bpm: 120 });
  assert.ok(Math.abs(start - .3) < 1e-6, `${start}`);
});

test('each default track is a sound-only file, and the visitor choice wins over it', () => {
  const folder = new URL('../public/tracks/', import.meta.url);
  const list = JSON.parse(readFileSync(new URL('tracks.json', folder), 'utf8'));
  for (const [template, entry] of Object.entries(list)) {
    assert.ok(defaultTrack(list, template, null), `${template} entry is not usable`);
    const bytes = readFileSync(new URL(entry.file, folder));
    assert.ok(bytes.includes('soun') && !bytes.includes('vide'), `${entry.file} must be sound only`);
    assert.equal(defaultTrack(list, template, { removed: true }), null);
  }
  for (const template of ['wordcut', 'collage']) assert.ok(template in list, `${template} has no default track`);
});

test('sample scenes never overwrite the saved photos', () => {
  assert.equal(rowsToSave([{ sample: true }]), null);
  assert.deepEqual(rowsToSave([]), []);
  assert.deepEqual(rowsToSave([{ blob: 1, spot: 2, shift: 3, mips: [] }]), [{ blob: 1, spot: 2, shift: 3 }]);
});

test('the page has a control for every setting', () => {
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const key of Object.keys(DEFAULTS)) assert.ok(page.includes(`id="${key}"`), key);
});

test('dragging a photo moves it and keeps the rest in order', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b']);
});

test('every sample photo exists', () => {
  for (const name of STARTERS) assert.ok(existsSync(new URL(`../public/photos/${name}`, import.meta.url)), name);
});
