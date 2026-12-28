import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { detectBeats } from '../public/js/beats.js';
import { DEFAULTS } from '../public/js/motion.js';
import { moveItem } from '../public/js/order.js';
import { drawFrame } from '../public/js/templates.js';
import { STARTERS } from '../public/js/samples.js';
import { lengthOf, songStart } from '../public/js/timelines.js';
import { defaultTrack } from '../public/js/tracks.js';

const TEMPLATES = ['zoom', 'polaroid', 'beat', 'magazine', 'remember', 'goodbye', 'theend', 'rewind'];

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
