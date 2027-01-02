import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { detectBeats } from '../src/core/beats.js';
import { FIELDS, FORMATS, formatNeeds, shotAt, shotsOf } from '../src/core/formats.js';
import { DEFAULTS } from '../src/core/motion.js';
import { moveItem } from '../src/core/order.js';
import { loadAll } from '../src/core/photos.js';
import { copyFor } from '../src/core/render.js';
import { rowsToSave } from '../src/core/storage.js';
import { drawFrame } from '../src/core/templates.js';
import { STARTERS } from '../src/core/samples.js';
import { BIG_YEAR_SHOTS, CHAPTER_SHOTS, FINALE_SPOTS, FLIGHT_SHOTS, FRONT_SHOTS, frontPageAt, framingAt, frontPhotoShape, bigYearAt, chapterAt, finaleAt, flightAt, collageAt, lengthOf, photosNeeded, songStart, startOf, wordCutAt } from '../src/core/timelines.js';
import { photoTip } from '../src/core/tips.js';
import { defaultTrack } from '../src/core/tracks.js';

const TEMPLATES = ['zoom', 'polaroid', 'beat', 'magazine', 'remember', 'goodbye', 'theend', 'rewind', 'wordcut', 'collage', 'bigyear', 'chapter', 'finale', 'flight', 'frontpage', ...Object.keys(FORMATS)];

// A canvas that accepts every drawing call and counts the pictures drawn.
function canvas(drawn) {
  const self = { width: 270, height: 480 };
  const paint = { addColorStop() {} };
  const ctx = new Proxy({ canvas: self }, {
    get: (target, name) => (name in target ? target[name]
      : name === 'drawImage' ? () => drawn.push(1)
      : name === 'arc' ? (x, y, radius) => assert.ok(radius >= 0, `circle of ${radius}`)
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
  const photo = { w: 1200, h: 1600, spot: [.5, .5], focus: [.5, .5], zoom: 1, mips: [{ width: 1200, height: 1600 }] };
  for (const template of TEMPLATES) for (const count of [1, 2, 40]) for (const fit of ['whole', 'fill']) {
    const settings = { ...DEFAULTS, template, fit }, photos = Array(count).fill(photo);
    const before = drawn.length, ctx = canvas(drawn).getContext('2d');
    for (let time = 0; time <= lengthOf(count, settings); time += .05) drawFrame(ctx, 270, 480, time, photos, settings);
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

test('big year spells the year from photos, then cuts in time with its reel', () => {
  const settings = { ...DEFAULTS, template: 'bigyear', bpm: 128.5 };
  const at = time => bigYearAt(time, 30, settings);
  assert.equal(lengthOf(30, settings), 22);
  assert.ok(lengthOf(30, { ...settings, bpm: 100 }) > 28, 'a slower song stretches it');
  assert.deepEqual(at(1.3).reveal.map(Math.round), [1, 0, 0, 0]);
  assert.deepEqual(at(7.6).reveal, [1, 1, 1, 1]);
  assert.equal(at(10.65).cards.length, 1);
  assert.equal(at(11.3).cards.length, 4);
  const seen = new Set();
  for (let time = 7.7; time < 22; time += .02) {
    seen.add(at(time).photo);
    at(time).cards.forEach(card => seen.add(card.photo));
  }
  assert.equal(seen.size, 30, 'every photo gets a turn');
  assert.ok(at(startOf(20, settings, 30) + .2).cards.length || at(startOf(20, settings, 30) + .2).photo === 20);
  assert.match(photoTip('bigyear', 5), /at least 20 photos.*Add 15 more/);
  assert.match(photoTip('bigyear', 60), new RegExp(`only the first ${BIG_YEAR_SHOTS}`));
  assert.equal(songStart(0, settings), 0);
});

test('final chapter flies photos in, holds its title, then cuts every half second under the credits', () => {
  const settings = { ...DEFAULTS, template: 'chapter', bpm: 120 };
  const at = time => chapterAt(time, 80, settings);
  assert.equal(lengthOf(80, settings), 41.4);
  assert.equal(at(2).phase, 'tunnel');
  assert.ok(at(2).rings.length > 1);
  assert.ok(at(5.2).rings.every(ring => ring.size < .05), 'the photos have left the title alone');
  assert.equal(at(5.8).phase, 'title');
  assert.equal(at(6.4).phase, 'credits');
  assert.equal(at(6.9).photo, at(6.4).photo + 1);
  assert.equal(at(41.3).scroll, 1);
  assert.equal(CHAPTER_SHOTS, 70);
  // The opening bends, the title rushes forward into a blur, and two moments flash black and white.
  assert.equal(at(0).bend, 0);
  assert.ok(at(.8).bend > .05);
  assert.ok(at(6.3).push > .5 && at(6.4).blur > .02 && at(8).blur < .01);
  assert.deepEqual([3.7, 7.4, 8].map(time => at(time).mono), [true, true, false]);
  assert.match(photoTip('chapter', 5), /at least 30 photos.*Add 25 more/);
  assert.match(photoTip('chapter', 90), /only the first 70/);
});

test('season finale piles photos up, then runs them full screen', () => {
  const settings = { ...DEFAULTS, template: 'finale', bpm: 118 };
  const at = time => finaleAt(time, 70, settings);
  assert.equal(lengthOf(70, settings), 22.67);
  assert.deepEqual([.1, 1, 6.4].map(time => at(time).cards.length), [0, 2, 24]);
  assert.deepEqual([1.6, 2.9].map(time => at(time).words.year), ['2021', '2026']);
  assert.ok(at(6.8).wipe > 0 && at(6.8).wipe < 1, 'the first full photo wipes over the pile');
  assert.equal(at(7.6).wipe, 1);
  const seen = new Set();
  for (let time = 0; time < 22.6; time += .02) {
    at(time).cards.forEach(card => seen.add(card.photo));
    if (at(time).phase === 'full') seen.add(at(time).photo);
  }
  assert.equal(seen.size, FINALE_SPOTS);
  assert.match(photoTip('finale', 5), /at least 24 photos.*Add 19 more/);
});

test('recap flight spells its words, flies a plane in front of the title, zooms through, then cuts', () => {
  const settings = { ...DEFAULTS, template: 'flight', bpm: 134.7 };
  const at = time => flightAt(time, 40, settings);
  assert.equal(lengthOf(40, settings), 24.1);
  assert.deepEqual([.5, 1.7, 3.2].map(time => at(time).word), [0, 1, 6]);
  assert.ok(at(3.9).squash > 0 && at(3.9).squash < 1);
  assert.ok(Math.abs(at(5.2).plane - .74) < .01);
  assert.equal(at(7.5).shift, 0);
  assert.ok(at(9).zoom > 2);
  assert.equal(at(10.8).whole, 1);
  assert.deepEqual([at(11.4).phase, at(11.4).photo], ['cuts', 1]);
  const seen = new Set([0]);
  for (let time = 11.3; time < 24; time += .02) seen.add(at(time).photo);
  assert.equal(seen.size, FLIGHT_SHOTS);
  assert.match(photoTip('flight', 5), /at least 15 photos.*Add 10 more/);
});

test('recap flight moves from photo to photo in the style picked', () => {
  const at = (time, transition = 'mixed') => flightAt(time, 40, { ...DEFAULTS, template: 'flight', bpm: 134.7, transition });
  assert.deepEqual([11.61, 12.01, 12.51, 12.94].map(time => at(time).style), ['whip', 'zoom', 'spin', 'glitch']);
  assert.ok(at(12.01).turn > 0 && at(12.01).turn < 1);
  assert.equal(at(12.3).turn, 1);
  assert.deepEqual([at(12.01).from, at(12.01).photo], [2, 3]);
  assert.equal(at(12.51, 'zoom').style, 'zoom');
  assert.equal(at(12.01, 'cut').turn, 1);
});

test('front page recap flicks through headlines, says goodbye and welcome, then rolls credits over photos', () => {
  const settings = { ...DEFAULTS, template: 'frontpage', bpm: 80 };
  const at = time => frontPageAt(time, 40, settings);
  assert.equal(lengthOf(40, settings), 31);
  assert.deepEqual([.01, .2].map(time => [at(time).phase, at(time).page]), [['news', 0], ['news', 1]]);
  assert.deepEqual([5, 5.6, 5.9, 6.1, 6.5, 7.4].map(time => [at(time).word, at(time).white, at(time).year]),
    [['farewell', false, null], ['farewell', true, 0], ['farewell', true, null], ['welcomeWord', false, null], ['welcomeWord', true, 1], [null, false, null]]);
  assert.deepEqual([7.8, 8.55].map(time => [at(time).phase, at(time).photo]), [['photos', 0], ['photos', 1]]);
  assert.deepEqual([8.7, 30.7].map(time => at(time).roll), [0, 1]);
  const seen = new Set();
  for (let time = 7.77; time < 31; time += .05) seen.add(at(time).photo);
  assert.equal(seen.size, FRONT_SHOTS);
  assert.match(photoTip('frontpage', 5), /at least 12 photos.*Add 7 more/);
});

test('while a photo is framed, the preview rests on that photo', () => {
  const reels = { bigyear: [bigYearAt, 128.5], chapter: [chapterAt, 120], finale: [finaleAt, 118], flight: [flightAt, 134.7], frontpage: [frontPageAt, 80] };
  for (const [template, [moment, bpm]] of Object.entries(reels)) {
    const settings = { ...DEFAULTS, template, bpm };
    for (let index = 0; index < (template === 'flight' ? FLIGHT_SHOTS : 30); index++) {
      const time = framingAt(index, settings, 30), at = moment(time, 30, settings);
      const seen = at.phase === 'pile' ? [at.cards.at(-1).photo] : [at.photo, ...(template === 'bigyear' ? at.cards?.map(card => card.photo) ?? [] : [])];
      assert.ok(seen.includes(index), `${template} shows ${seen} for photo ${index}`);
      assert.ok(time < lengthOf(30, settings), `${template} ${index} is past the end`);
    }
  }
});

test('a song at half or double a reel\'s speed does not rush or drag it', () => {
  for (const [template, own] of [['bigyear', 128.5], ['chapter', 120], ['finale', 118], ['flight', 134.7], ['frontpage', 80]]) {
    const length = bpm => lengthOf(30, { ...DEFAULTS, template, bpm });
    for (let bpm = 60; bpm <= 160; bpm += 1) {
      const ratio = length(bpm) / length(own);
      assert.ok(ratio > .7 && ratio < 1.42, `${template} at ${bpm} BPM is ${ratio.toFixed(2)} of its length`);
    }
  }
  assert.equal(lengthOf(30, { ...DEFAULTS, template: 'frontpage', bpm: 160 }), 31);
});

test('new reels cope with emptied words and crop to the shape they show', () => {
  assert.equal(bigYearAt(3, 30, { ...DEFAULTS, template: 'bigyear', bpm: 128.5, year: ' ' }).reveal.length, 4);
  assert.equal(flightAt(9.2, 30, { ...DEFAULTS, template: 'flight', bpm: 134.7, recapWord: '' }).whole, 1);
  assert.deepEqual([16 / 9, 9 / 16].map(frame => frontPhotoShape(frame).toFixed(2)), ['1.32', '0.76']);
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
  for (const template of ['wordcut', 'collage', 'bigyear', 'chapter', 'finale', 'flight', 'frontpage']) assert.ok(template in list, `${template} has no default track`);
});

test('sample scenes never overwrite the saved photos', () => {
  assert.equal(rowsToSave([{ sample: true }]), null);
  assert.deepEqual(rowsToSave([]), []);
  const kept = { blob: 1, spot: 2, focus: [0, 1], zoom: 2, hold: 3 };
  assert.deepEqual(rowsToSave([{ ...kept, mips: [] }]), [kept]);
});

test('the page has a control for every setting', () => {
  const folder = new URL('../src/components/', import.meta.url);
  const page = readdirSync(folder).map(name => readFileSync(new URL(name, folder), 'utf8')).join('\n');
  for (const key of Object.keys(DEFAULTS)) if (key !== 'template') assert.ok(page.includes(`id="${key}"`), key);
  for (const key of FIELDS) assert.ok(page.includes(`id="${key}"`), key);
});

test('dragging a photo moves it and keeps the rest in order', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b']);
});

test('every sample photo exists', () => {
  for (const name of STARTERS) assert.ok(existsSync(new URL(`../public/photos/${name}`, import.meta.url)), name);
});

test('every viral format has a full sample: enough starter photos, a label for each text it uses, and a reel length that suits', () => {
  assert.equal(Object.keys(FORMATS).length, 33);
  for (const [template, format] of Object.entries(FORMATS)) {
    const settings = { ...DEFAULTS, template }, needed = formatNeeds(settings);
    assert.ok(Boolean(format.needs) !== Boolean(format.best), `${template} needs exactly one of needs and best`);
    assert.ok(format.sample.every(i => i in STARTERS), `${template} samples a photo that is not there`);
    if (needed) assert.equal(format.sample.length, needed, `${template} sample photos`);
    for (const field of FIELDS) if (format.words[field]) assert.ok(format.labels[field], `${template} has no label for ${field}`);
    const length = lengthOf(format.sample.length, settings);
    assert.ok(length > 4 && length < 25, `${template} lasts ${length}`);
  }
});

test('viral formats show every photo they ask for, cut on half beats, and survive empty words', () => {
  for (const [template, format] of Object.entries(FORMATS)) {
    const settings = { ...DEFAULTS, template, bpm: 128 }, count = formatNeeds(settings) ?? format.best[1];
    const { shots, total } = shotsOf(count, settings), seen = new Set(shots.flatMap(shot => [shot.photo, shot.other, shot.you]));
    for (let i = 0; i < count; i++) assert.ok(seen.has(i), `${template} never shows photo ${i + 1} of ${count}`);
    for (const { from } of shots) assert.ok(Math.abs(from / (30 / 128) - Math.round(from / (30 / 128))) < 1e-6, template);
    assert.equal(shotAt(total + 1, count, settings).index, shots.length - 1);
    const blank = { ...settings, formats: { [template]: { head: '', lines: '', end: '' } } }, ctx = canvas([]).getContext('2d');
    for (const n of [1, 3]) for (let time = 0; time <= lengthOf(n, blank); time += .2) {
      drawFrame(ctx, 270, 480, time, Array(n).fill({ w: 900, h: 600, spot: [.5, .5], focus: [.5, .5], zoom: 1, mips: [{ width: 900, height: 600 }] }), blank);
    }
  }
});

test('photos open a few at a time, stay in order, and one that fails leaves the rest', async () => {
  let open = 0, most = 0, told = 0;
  const load = async n => {
    most = Math.max(most, ++open);
    await new Promise(done => setTimeout(done, (7 - n) * 2));
    open--;
    if (n === 3) throw new Error('no longer opens');
    return n * 10;
  };
  assert.deepEqual(await loadAll([1, 2, 3, 4, 5, 6], load, () => told++), [10, 20, null, 40, 50, 60]);
  assert.ok(most > 1 && most <= 4 && told === 6, `${most} at once, told ${told}`);
});

test('draws from the smallest copy that is still sharp, also for a photo that was enlarged', () => {
  const photo = { w: 600, mips: [2160, 600, 300, 150].map(width => ({ width })) };
  const pick = (width, target) => { const { source, k } = copyFor(photo, width, target); return [source.width, k]; };
  assert.deepEqual([pick(600, 1080), pick(600, 500), pick(600, 140), pick(600, 5000)], [[2160, 3.6], [600, 1], [150, .25], [2160, 3.6]]);
});
