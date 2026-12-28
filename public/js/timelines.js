// The timing of each template. Pure maths, no DOM, so it can be tested in Node.

import { HOLD_END, HOLD_START, clamp, duration, zoomStarts } from './motion.js';
import { FORMATS, formatLength, formatStart } from './formats.js';

const beatOf = ({ bpm }) => 60 / bpm;
const BEATS = ['beat', 'remember', 'goodbye', 'theend', 'rewind', 'wordcut', 'collage', 'bigyear']; // templates that change photo on each beat
// Word cuts change twice a beat, so each word stays short.
const wordStep = settings => .5 * beatOf(settings);
const stepOf = settings => (settings.template === 'wordcut' ? wordStep(settings)
  : BEATS.includes(settings.template) ? beatOf(settings) : settings.seconds);
const isFormat = ({ template }) => template in FORMATS;
const isZoom = ({ template }) => !(template in FORMATS) && ![...BEATS, 'polaroid', 'magazine'].includes(template);

// The Remember title card, rounded to whole beats so the first photo lands on one.
export const introOf = settings => Math.round(6 / beatOf(settings)) * beatOf(settings);
const shotsOf = count => Math.max(count, 24); // few photos go round again
const TAIL = 2; // seconds the last Remember photo stays

const OPENING = 15; // beats of Goodbye before the plain cuts start
const cutsOf = count => Math.max(count, 30);
const TITLE = 10; // beats of the lettered title in The End
const creditShots = count => Math.max(count - 1, 30); // the title already shows the first photo
const WIND = 9; // beats of rewinding and pressing play in Rewind
// These open on the first photo, so the cuts begin with the second.
const OPENS_ON_FIRST = ['theend', 'rewind'];
// Seconds before the first of the photo-on-every-beat shots.
const leadOf = settings => (settings.template === 'remember' ? introOf(settings)
  : settings.template === 'goodbye' ? OPENING * beatOf(settings)
  : settings.template === 'theend' ? TITLE * beatOf(settings)
  : settings.template === 'rewind' ? WIND * beatOf(settings) : 0);

// How much longer than usual each photo stays, as its owner set it. Every function here takes
// settings that have been through this.
export function timed(photos, settings) {
  return photos.some(photo => (photo.hold ?? 1) !== 1) ? { ...settings, holds: photos.map(photo => photo.hold ?? 1) } : settings;
}

// Which photo each shot of the long cut sequences shows: round and round, ending on the last.
const cutPhoto = (shot, shots, count, { template }) => (shot === shots - 1 ? count - 1 : (shot + (OPENS_ON_FIRST.includes(template) ? 1 : 0)) % count);

// When each of `shots` begins, counted from the first, and last the moment they are over.
function startsOf(shots, settings, photoOf = shot => shot) {
  const step = stepOf(settings), starts = [0];
  let steps = 0;
  for (let shot = 0; shot < shots; shot++) starts.push((steps += settings.holds?.[photoOf(shot)] ?? 1) * step);
  return starts;
}
const cutStarts = (count, shots, settings) => startsOf(shots, settings, shot => cutPhoto(shot, shots, count, settings));

export function lengthOf(count, settings) {
  if (isFormat(settings)) return formatLength(count, settings);
  if (settings.template === 'bigyear') return REEL_END * reelPace(settings);
  if (isZoom(settings)) return duration(count, settings.seconds, settings.holds);
  if (settings.template === 'remember') return leadOf(settings) + cutStarts(count, shotsOf(count), settings).at(-1) + TAIL;
  if (settings.template === 'goodbye') return leadOf(settings) + cutStarts(count, cutsOf(count), settings).at(-1) + 1.5;
  if (settings.template === 'theend') return leadOf(settings) + cutStarts(count, creditShots(count), settings).at(-1) + 1.8;
  if (settings.template === 'rewind') return leadOf(settings) + cutStarts(count, creditShots(count), settings).at(-1) + 1.2;
  if (settings.template === 'wordcut') return wordPlan(count, settings).end + WORD_HOLD;
  if (settings.template === 'collage') return pagesOf(count) * PAGE_BEATS * beatOf(settings) + .6;
  return startsOf(count, settings).at(-1) + HOLD_END;
}

// Where the preview goes to show photo `index` arriving.
export function startOf(index, settings, count = index + 1) {
  if (!index) return 0;
  if (isFormat(settings)) return formatStart(index, count, settings);
  if (settings.template === 'bigyear') return Math.max(0, ((bigYearArrivals[index] ?? 0) - .1) * reelPace(settings));
  if (settings.template === 'collage') {
    const beat = beatOf(settings);
    return Math.floor(index / PER_PAGE) * PAGE_BEATS * beat + (index % PER_PAGE) * beat / 2;
  }
  if (settings.template === 'wordcut') {
    const { starts, shots } = wordPlan(index + 1, settings);
    return starts[Math.min(index, shots)];
  }
  const skipped = OPENS_ON_FIRST.includes(settings.template) ? 1 : 0;
  const arrives = isZoom(settings) ? zoomStarts(index, settings).at(-1)
    : leadOf(settings) + startsOf(index - skipped, settings, shot => shot + skipped).at(-1);
  return Math.max(0, arrives - .25);
}

// Which step `time` is in, how long ago it began, and how long it lasts.
function stepIn(time, starts) {
  let index = starts.length - 2;
  while (index > 0 && starts[index] > time + 1e-9) index--;
  return { index, since: Math.max(0, time - starts[index]), length: starts[index + 1] - starts[index] };
}

// Beat cuts: a hard cut on each beat, with a short punch-in and white flash.
export function beatAt(time, count, settings) {
  const beat = beatOf(settings);
  const { index, since } = stepIn(time, startsOf(count, settings));
  const kick = Math.max(0, 1 - since / (beat * .6));
  const flash = index ? Math.max(0, 1 - since / .12) * .5 : 0;
  return { index, size: 1 + .09 * kick * kick, flash };
}

// A fixed pseudo-random number from -1 to 1, so every export looks like the preview.
const scatter = n => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

// Polaroid drop: the cards on the table. `landed` goes from 0 (above) to 1 (at rest),
// dx and dy are shares of the frame, angle is in radians.
export function cardsAt(time, count, settings) {
  const { seconds } = settings, starts = startsOf(count, settings);
  const fall = Math.min(.6, seconds * .5);
  const { index } = stepIn(time, starts);
  return Array.from({ length: index + 1 }, (_, i) => {
    const p = i ? clamp((time - starts[i]) / fall, 0, 1) : 1;
    return {
      index: i,
      landed: 1 - (1 - p) ** 3,
      dx: scatter(i + 1) * .06,
      dy: scatter(i + 41) * .045,
      angle: (i % 2 ? 1 : -1) * (.04 + Math.abs(scatter(i + 7)) * .09),
    };
  });
}

// Magazine: each page holds, then slides away over the next one.
export function pageAt(time, count, settings) {
  const { index, since, length: seconds } = stepIn(time, startsOf(count, settings));
  const length = Math.min(.6, seconds * .35);
  const p = index < count - 1 ? clamp((since - (seconds - length)) / length, 0, 1) : 0;
  return { index, turn: p * p * (3 - 2 * p), age: clamp(since / seconds, 0, 1) };
}

// Where in the song the video starts, so that photo changes fall on beats.
export function songStart(offset, settings) {
  if (followsSong(settings)) return 0; // its beat was counted from the start of the song
  const beat = beatOf(settings), { template, seconds } = settings;
  // How long into the video the first beat-matched moment comes.
  const lead = template === 'polaroid' ? Math.min(.6, seconds * .5) : isZoom(settings) ? HOLD_START * (settings.holds?.[0] ?? 1) : 0;
  return (((offset - lead) % beat) + beat) % beat;
}

// Seconds per photo, rounded to a whole number of beats that fits the 1 to 4 second slider.
export function snapSeconds(seconds, bpm) {
  const beat = 60 / bpm;
  return clamp(Math.round(seconds / beat), Math.ceil(1 / beat - 1e-9), Math.floor(4 / beat + 1e-9)) * beat;
}

// Remember: a title card that builds up, then a photo on every beat under rolling credits.
export function rememberAt(time, count, settings) {
  const intro = introOf(settings);
  if (time < intro) {
    const u = time / intro;
    return {
      phase: 'intro',
      word: clamp((u - .02) / .2, 0, 1),
      year: clamp((u - .24) / .14, 0, 1),
      dark: u >= .42 && !(u >= .72 && u < .77),
      // Torn lines in short bursts, the last one leading into the photos.
      glitch: [.42, .77, .96].some(at => u >= at && u < at + .04),
    };
  }
  const shots = shotsOf(count), starts = cutStarts(count, shots, settings);
  const { index, since } = stepIn(time - intro, starts);
  const ending = index === shots - 1;
  return {
    phase: 'photos',
    shot: index,
    photo: cutPhoto(index, shots, count, settings),
    since,
    ending,
    glitch: index % 8 === 0 && since < .1,
    scroll: clamp((time - intro) / starts.at(-1), 0, 1),
  };
}

// Goodbye: flying prints, a blurred burst, the title, a strip of film, then cuts on the beat.
export function goodbyeAt(time, count, settings) {
  const beat = beatOf(settings), beats = time / beat;
  if (beats < 8) {
    // Two shots to a beat. The burst carries on to later photos.
    const burst = beats >= 4, half = (beats - (burst ? 4 : 0)) * 2, shot = Math.floor(half);
    return { phase: burst ? 'burst' : 'prints', shot, photo: (shot + (burst ? 8 : 0)) % count, age: half - shot };
  }
  if (beats < 14) {
    const u = (beats - 8) / 6;
    return { phase: 'title', photo: 16 % count, age: u, word: clamp(u / .2, 0, 1), year: clamp((u - .2) / .45, 0, 1) };
  }
  if (beats < OPENING) return { phase: 'film', photo: 0, age: beats - 14 };
  const shots = cutsOf(count);
  const { index, since } = stepIn(time - leadOf(settings), cutStarts(count, shots, settings));
  return {
    phase: 'cuts',
    shot: index,
    photo: cutPhoto(index, shots, count, settings),
    since,
    fade: clamp(time - (lengthOf(count, settings) - 1), 0, 1),
  };
}

// The beat on which letter `i` of `n` stops spinning.
export const settleBeat = (i, n) => 2 + (n > 1 ? i * 2.5 / (n - 1) : 0);

// The End: a title cut out of the first photo, a flight into it, then credits over cuts.
export function theEndAt(time, count, settings) {
  const beat = beatOf(settings), beats = time / beat;
  if (beats < TITLE) {
    return { phase: 'title', photo: 0, beats, fly: clamp((beats - 6.5) / 3.5, 0, 1), year: clamp((beats - 7) / 1.5, 0, 1), scroll: 0, fade: 0 };
  }
  const shots = creditShots(count);
  const starts = cutStarts(count, shots, settings), { index, since } = stepIn(time - leadOf(settings), starts);
  const from = 17 * beat, to = leadOf(settings) + starts.at(-1) + 1;
  return {
    phase: 'cuts',
    shot: index,
    photo: cutPhoto(index, shots, count, settings),
    since,
    year: 1,
    scroll: clamp((time - from) / (to - from), 0, 1),
    fade: clamp((time - (lengthOf(count, settings) - 1.2)) / 1.2, 0, 1),
  };
}

// Rewind: back through the year a month at a time, press play, then cuts beside the credits.
export function rewindAt(time, count, settings) {
  const beat = beatOf(settings), beats = time / beat;
  if (beats < 6) {
    const shot = Math.floor(beats * 2), month = 11 - shot;
    return { phase: 'rewind', month, photo: Math.round(month / 11 * (count - 1)), age: beats * 2 - shot, scroll: 0, fade: 0 };
  }
  if (beats < WIND) return { phase: 'play', month: 0, photo: 0, age: (beats - 6) / (WIND - 6), scroll: 0, fade: 0 };
  const shots = creditShots(count), lead = leadOf(settings), length = lengthOf(count, settings);
  const { index, since } = stepIn(time - lead, cutStarts(count, shots, settings));
  return {
    phase: 'cuts',
    shot: index,
    photo: cutPhoto(index, shots, count, settings),
    since,
    scroll: clamp((time - lead) / (length - .6 - lead), 0, 1),
    fade: clamp((time - (length - .8)) / .8, 0, 1),
  };
}

// Word cuts: a photo and a word on every cut, then the last photo under a big sign-off.
const WORD_HOLD = .6; // seconds the sign-off stays
// One caption a word. "a-b" shares a cut, and "word(2)" or "word(2 beats)" holds it for two.
function captionsOf({ script }) {
  const tidy = script.replace(/\s*\(\s*(\d+)\s*(?:beats?)?\s*\)/gi, '($1)');
  return tidy.split(/\s+/).filter(Boolean).map(word => ({
    text: word.replace(/\(\d+\)/g, '').replace(/-/g, ' ').trim(),
    beats: Number(word.match(/\((\d+)\)/)?.[1]) || 1,
  }));
}
export const photosNeeded = settings => captionsOf(settings).length + 1; // one a caption, one for the sign-off
export const followsSong = settings => settings.template === 'wordcut' && Boolean(settings.songBeat);

// When each shot starts, ending with the sign-off. A timed song brings its own beat and says
// the words once; otherwise the words go round until every photo has had a turn.
function wordPlan(count, settings) {
  const captions = captionsOf(settings), step = settings.songBeat || wordStep(settings);
  const shots = settings.songBeat ? captions.length : Math.max(captions.length, count - 1, 1);
  const starts = [0];
  for (let shot = 0; shot < shots; shot++) starts.push(starts[shot] + (captions[shot % captions.length]?.beats ?? 1) * step);
  return { captions, shots, starts, end: starts[shots] };
}

export function wordCutAt(time, count, settings) {
  const { captions, shots, starts, end } = wordPlan(count, settings);
  if (time >= end) return { photo: Math.min(count, shots + 1) - 1, word: settings.signoff, big: true, since: time - end };
  let shot = 0;
  while (starts[shot + 1] <= time) shot++;
  return { photo: shot % count, word: captions[shot % captions.length]?.text ?? '', big: false, since: time - starts[shot] };
}

// Collage: pages of eight beats. Each starts on one photo, then prints pop onto it.
const PAGE_BEATS = 8;
const PER_PAGE = 11; // the background and ten prints
const pagesOf = count => Math.max(4, Math.ceil(count / PER_PAGE));

export function collageAt(time, count, settings) {
  const beat = beatOf(settings);
  const length = PAGE_BEATS * beat, index = clamp(Math.floor(time / length), 0, pagesOf(count) - 1), since = time - index * length;
  const landed = Math.min(PER_PAGE - 1, Math.floor(since / (beat / 2)));
  return {
    photo: (index * PER_PAGE) % count,
    since,
    prints: Array.from({ length: landed }, (_, slot) => ({
      slot,
      photo: (index * PER_PAGE + slot + 1) % count,
      age: since - (slot + 1) * beat / 2,
    })),
  };
}

// Big year follows one reel shot for shot, so its times are that reel's own, in seconds.
const REEL_BPM = 128.5, REEL_END = 22, YEAR_END = 7.67;
const reelPace = ({ bpm }) => REEL_BPM / bpm; // a faster song plays the whole thing faster
// Each shot: when it starts, how it looks, and when each small print pops onto it.
const BIG_YEAR = [
  [7.67], [7.83], [8.03], [8.27], [8.43], [8.6], [8.83], [9.07], [9.3], [9.67], [9.9],
  [10.13, 'down', [10.6, 10.73, 10.9, 11.1]],
  [11.4], [11.63], [11.8], [11.97],
  [12.13, 'up', [12.4, 12.6, 12.8, 13]],
  [13.37], [13.6], [13.8], [13.93], [14.13, 'big', [14.37, 14.6]],
  [15.1, 'soft'],
  [15.93], [16.4], [16.87], [17.27], [17.77], [18.27], [18.7], [19.17], [19.63], [20.1], [20.53], [21.03], [21.5],
];
// Photos are dealt out in the order they are seen, shot then prints.
const bigYearArrivals = [];
const bigYearShots = BIG_YEAR.map(([at, look = 'cut', prints = []]) => ({
  at, look,
  photo: bigYearArrivals.push(at) - 1,
  prints: prints.map(time => ({ at: time, photo: bigYearArrivals.push(time) - 1 })),
}));
export const BIG_YEAR_SHOTS = bigYearArrivals.length;

export function bigYearAt(time, count, settings) {
  const at = time / reelPace(settings);
  if (at < YEAR_END) {
    const letters = [...settings.year].length, step = 7.48 / Math.max(4, letters);
    return { phase: 'title', reveal: Array.from({ length: letters }, (_, i) => clamp((at - .3 - i * step) / .85, 0, 1)) };
  }
  let index = bigYearShots.length - 1;
  while (index > 0 && bigYearShots[index].at > at + 1e-9) index--;
  const shot = bigYearShots[index];
  return {
    phase: 'cuts',
    look: shot.look,
    photo: shot.photo % count,
    since: Math.max(0, at - shot.at),
    cards: shot.prints.filter(print => print.at <= at + 1e-9).map((print, slot) => ({ slot, photo: print.photo % count, age: at - print.at })),
    fade: clamp((at - (REEL_END - .35)) / .35, 0, 1),
  };
}
