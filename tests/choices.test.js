// The visitor's own choices: finding a template, cropping and timing a photo, and the style of the words.

import test from 'node:test';
import assert from 'node:assert/strict';
import { fitting, matches } from '../public/js/find.js';
import { FORMATS, formatNeeds } from '../public/js/formats.js';
import { DEFAULTS, cameraAt } from '../public/js/motion.js';
import { cropOf } from '../public/js/render.js';
import { MOVES, NO_HIGHLIGHT, boxed, contrast, useStyle } from '../public/js/style.js';
import { drawFrame } from '../public/js/templates.js';
import { beatAt, lengthOf, pageAt, startOf, timed } from '../public/js/timelines.js';

const CLASSIC = ['zoom', 'polaroid', 'beat', 'magazine', 'remember', 'goodbye', 'theend', 'rewind', 'wordcut', 'collage', 'bigyear', 'chapter', 'finale', 'flight', 'frontpage'];
const TEMPLATES = [...CLASSIC, ...Object.keys(FORMATS)];
const photo = (extra = {}) => ({ w: 1200, h: 1600, spot: [.5, .5], focus: [.5, .5], zoom: 1, hold: 1, mips: [{ width: 1200, height: 1600 }], ...extra });
const countFor = template => (FORMATS[template] ? formatNeeds({ ...DEFAULTS, template }) ?? FORMATS[template].best[1] : 6);

// Draws a whole reel and returns every colour and font set, and every place something was drawn at.
let colours, fonts, places; // shared, because the templates keep some canvases between reels
function record(template, style) {
  [colours, fonts, places] = [new Set(), new Set(), []];
  const canvas = () => {
    const self = { width: 270, height: 480 }, target = { canvas: self };
    const ctx = new Proxy(target, {
      get: (_, name) => (name in target ? target[name] : name === 'measureText' ? text => ({ width: text.length * 9 })
        : (...args) => {
          if (name === 'translate') places.push(args[1]);
          if (name === 'fillText' || name === 'strokeText') { assert.ok(args.slice(1).every(Number.isFinite), `${template} ${args}`); places.push(args[2]); }
          return { addColorStop() {} };
        }),
      set: (_, name, value) => {
        if (name === 'fillStyle' || name === 'strokeStyle') colours.add(value);
        if (name === 'font') fonts.add(value);
        target[name] = value;
        return true;
      },
    });
    self.getContext = () => ctx;
    return self;
  };
  globalThis.document = { createElement: canvas };
  const count = countFor(template), photos = Array.from({ length: count }, () => photo());
  const settings = { ...DEFAULTS, template, styles: { [template]: style } }, ctx = canvas().getContext('2d');
  for (let time = 0; time <= lengthOf(count, settings); time += .4) drawFrame(ctx, 270, 480, time, photos, settings);
  return { colours, fonts, places: places.join() };
}

test('every template takes the chosen font and text colour, and the others exactly where the page offers them', () => {
  for (const template of TEMPLATES) {
    const plain = record(template, {});
    assert.ok([...record(template, { font: 'tall' }).fonts].some(font => font.includes('Impact')), `${template} ignores the font`);
    const own = [...record(template, { text: '#123456' }).colours].includes('#123456');
    assert.ok(own, `${template} ignores the text colour`);
    assert.equal(record(template, { highlight: '#fedcba' }).colours.has('#fedcba'), !NO_HIGHLIGHT.has(template), `${template} highlight`);
    for (const move of [-.2, .2]) assert.equal(record(template, { move }).places !== plain.places, MOVES.has(template), `${template} moved ${move}`);
  }
});

test('words in a box can always be read, whatever colours are picked', () => {
  const colours = ['#ffffff', '#111318', '#ffd83d', '#e5262b', '#808080', '#0a6dce'];
  for (const text of [undefined, ...colours]) for (const highlight of [undefined, ...colours]) {
    useStyle({ text, highlight });
    const [words, back] = boxed('#111318', '#fff');
    assert.ok(contrast(words, back) >= 2.5, `${text} on ${highlight} came out as ${words} on ${back}`);
  }
  useStyle();
  assert.deepEqual(boxed('#fff', '#e5262b'), ['#fff', '#e5262b']);
});

test('a photo that stays longer lengthens the reel, in every template where photos have their own time', () => {
  for (const template of TEMPLATES.filter(name => !['wordcut', 'collage', 'bigyear', 'chapter', 'finale', 'flight', 'frontpage'].includes(name))) {
    const settings = { ...DEFAULTS, template, bpm: 128, seconds: 60 / 128 * 4 }, count = countFor(template), half = 30 / 128;
    const reel = (index, hold) => lengthOf(count, timed(Array.from({ length: count }, (_, i) => photo({ hold: i === index ? hold : 1 })), settings));
    const usual = lengthOf(count, settings);
    assert.equal(reel(-1, 1), usual);
    for (const hold of [.5, 1.5, 2, 4]) {
      const change = reel(count - 1, hold) - usual;
      assert.ok(hold < 1 ? change < 0 : change > 0, `${template} at ${hold} changes by ${change}`);
      assert.ok(Math.abs(change / half - Math.round(change / half)) < 1e-6, `${template} at ${hold} leaves the beat`);
    }
  }
});

test('the photos after a longer one arrive later, and it holds the screen meanwhile', () => {
  const holds = [1, 2, 1, 1], beat = { ...DEFAULTS, template: 'beat', bpm: 60, holds };
  assert.deepEqual([.5, 1.5, 2.5, 3.5, 4.5].map(time => beatAt(time, 4, beat).index), [0, 1, 1, 2, 3]);
  const pages = { ...DEFAULTS, template: 'magazine', seconds: 2, holds };
  assert.deepEqual([1, 3, 5, 7, 9].map(time => pageAt(time, 4, pages).index), [0, 1, 1, 2, 3]);
  const zoom = { ...DEFAULTS, seconds: 2, holds }, spots = Array(4).fill([.5, .5]);
  assert.deepEqual([3, 4, 5].map(time => cameraAt(time, spots, zoom).index), [1, 1, 2]);
  assert.equal(cameraAt(3.5, spots, zoom).size, 1); // it rests, whole
  for (const settings of [beat, pages, zoom]) assert.ok(startOf(2, settings, 4) > startOf(2, { ...settings, holds: undefined }, 4));
});

test('a crop follows the drag both ways, zooms in, and never leaves the photo', () => {
  assert.deepEqual(cropOf(photo({ focus: [0, 0] }), 1), { x: 0, y: 0, w: 1200, h: 1200 });
  assert.deepEqual(cropOf(photo({ focus: [1, 1] }), 1), { x: 0, y: 400, w: 1200, h: 1200 });
  assert.deepEqual(cropOf(photo({ focus: [1, 1], zoom: 2 }), 1), { x: 600, y: 1000, w: 600, h: 600 });
  assert.deepEqual(cropOf({ w: 1200, h: 1600 }, 1), { x: 0, y: 200, w: 1200, h: 1200 });
});

test('search looks in names, notes and related words, from the start of each word', () => {
  assert.ok(matches('POV', 'pov', 'POV', 'One line, then the reaction'));
  assert.ok(matches('recap', 'stat', 'Shock number', 'Big numbers count up'));
  assert.ok(matches('havent done', 'months', 'Twelve random days', '“I haven’t done much this year”'));
  assert.ok(matches('  ', 'pov', 'POV', ''));
  assert.ok(!matches('pov news', 'pov', 'POV', 'One line, then the reaction'));
});

test('suggests the templates that fit a number of photos, or the closest ones', () => {
  const find = count => fitting(TEMPLATES, count, DEFAULTS), six = find(6);
  assert.ok(six.exact && six.templates.includes('polaroid') && six.templates.includes('versus') && !six.templates.includes('beat'));
  assert.ok(find(44).templates.includes('wordcut'));
  for (const count of [1, 17, 300]) assert.ok(find(count).templates.length > 0, `${count}`);
  assert.equal(find(300).exact, false);
});

test('every template has a section, and those with a song share one', async () => {
  const { readFileSync } = await import('node:fs');
  const { GROUPS, FORMATS, groupOf } = await import('../public/js/formats.js');
  const songs = JSON.parse(readFileSync(new URL('../public/tracks/tracks.json', import.meta.url), 'utf8'));
  const all = [...readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
    .match(/<select id="template"[\s\S]*?<\/select>/)[0].matchAll(/value="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual([...all, ...Object.keys(FORMATS)].filter(t => groupOf(t) === 'reels').sort(), Object.keys(songs).sort());
  for (const t of [...all, ...Object.keys(FORMATS)]) assert.ok(groupOf(t) in GROUPS, `${t} is in no section`);
});
