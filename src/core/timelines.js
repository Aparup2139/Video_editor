// The timing of each template. Pure maths, no DOM, so it can be tested in Node.

import { DEFAULTS, HOLD_END, HOLD_START, clamp, duration, zoomStarts } from './motion.js';
import { FORMATS, formatLength, formatStart } from './formats.js';

const beatOf = ({ bpm }) => 60 / bpm;
const BEATS = ['beat', 'remember', 'goodbye', 'theend', 'rewind', 'wordcut', 'collage', 'bigyear', 'chapter', 'finale', 'flight', 'frontpage']; // templates that change photo on each beat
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
  if (settings.template === 'chapter') return CHAPTER_END * chapterPace(settings);
  if (settings.template === 'finale') return FINALE_END * finalePace(settings);
  if (settings.template === 'flight') return FLIGHT_END * flightPace(settings);
  if (settings.template === 'frontpage') return FRONT_END * frontPace(settings);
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
export function startOf(index, settings, count = index + 1, preview = true) {
  if (!index) return 0;
  if (isFormat(settings)) return formatStart(index, count, settings);
  if (settings.template === 'bigyear') return Math.max(0, ((bigYearArrivals[index] ?? 0) - (preview ? .1 : 0)) * reelPace(settings));
  if (settings.template === 'chapter') return index < CHAPTER_SHOTS ? (CHAPTER_CUTS + index * CHAPTER_SHOT - (preview ? .1 : 0)) * chapterPace(settings) : 0;
  if (settings.template === 'finale') return Math.max(0, ((finaleArrivals[index] ?? 0) - (preview ? .1 : 0)) * finalePace(settings));
  if (settings.template === 'flight') return index > 0 && index < FLIGHT_SHOTS ? (CITY[index - 1] - (preview ? .1 : 0)) * flightPace(settings) : 0;
  if (settings.template === 'frontpage') return index < FRONT_SHOTS ? (SNAPS[index] - (preview ? .1 : 0)) * frontPace(settings) : 0;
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
  return Math.max(0, arrives - (preview ? .25 : 0));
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
// How much longer or shorter than its own reel a template runs. A song at double or half the
// reel's tempo falls on the same beats, so the nearest of those is taken and nothing is rushed.
export const paceOf = (reel, bpm) => {
  const ratio = reel / bpm;
  return ratio / 2 ** Math.round(Math.log2(ratio));
};
const reelPace = ({ bpm }) => paceOf(REEL_BPM, bpm);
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

// The year Big year spells, which needs letters even when the box is emptied.
export const yearSpelt = ({ year }) => year.trim() || DEFAULTS.year;

export function bigYearAt(time, count, settings) {
  const at = time / reelPace(settings);
  if (at < YEAR_END) {
    const letters = [...yearSpelt(settings)].length, step = 7.48 / Math.max(4, letters);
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

// Final chapter: a tunnel of photos, the title, then a photo every half second under the credits.
// Times are its reel's own, in seconds.
const CHAPTER_BPM = 120, CHAPTER_END = 41.4, CHAPTER_TITLE = 5.3, CHAPTER_CUTS = 6.37, CHAPTER_SHOT = .5;
const chapterPace = ({ bpm }) => paceOf(CHAPTER_BPM, bpm);
export const CHAPTER_SHOTS = Math.floor((CHAPTER_END - CHAPTER_CUTS) / CHAPTER_SHOT);

export function chapterAt(time, count, settings) {
  const at = time / chapterPace(settings);
  // Besides the pictures, each moment says how the lens bends, blurs and splits its colours.
  if (at < CHAPTER_TITLE) {
    const away = 1 - clamp((at - 4.3) / .9, 0, 1); // everything is pulled into the middle
    const rings = [];
    // Newest first: it is the biggest, and the older ones sit on top of it.
    for (let born = 3.4, ring = 6; ring >= 0; born -= .55, ring--) {
      if (born > at || 2.1 * Math.exp(born - at) < .3) continue; // gone into the distance
      rings.push({ size: 2.1 * Math.exp(born - at) * away, photos: [0, 1, 2, 3].map(side => (1 + ring * 4 + side) % count) });
    }
    return {
      phase: 'tunnel', rings, centre: (at < 1.6 ? Math.exp(-Math.max(0, at - .15)) : 0) * away, title: clamp((at - .9) / .5, 0, 1),
      bend: .14 * clamp(at / .6, 0, 1) * (1 - .5 * clamp((at - 1.5) / 2, 0, 1)),
      blur: .009 * clamp((at - .3) / .7, 0, 1) + .02 * clamp((at - 4.3) / .9, 0, 1),
      split: .02 * clamp(at / .6, 0, 1),
      mono: at >= 3.66 && at < 3.8,
    };
  }
  if (at < CHAPTER_CUTS) {
    const flicker = [5.63, 5.77, 6].filter(t => at >= t).length;
    const push = clamp((at - 5.9) / (CHAPTER_CUTS - 5.9), 0, 1); // the title rushes at the camera
    return { phase: 'title', photo: (flicker + 1) % count, push, bend: 0, blur: .004 + .06 * push, split: .003 + .012 * push, mono: false };
  }
  const since = at - CHAPTER_CUTS;
  const shot = Math.min(CHAPTER_SHOTS - 1, Math.floor(since / CHAPTER_SHOT + 1e-9));
  const flash = clamp(1 - since / .45, 0, 1);
  return {
    phase: 'credits',
    shot,
    photo: shot % count,
    since: since - shot * CHAPTER_SHOT,
    flash,
    bend: 0, blur: .004 + .07 * flash, split: .002 + .012 * flash,
    mono: shot === 2 && since - 2 * CHAPTER_SHOT < .14,
    scroll: clamp(since / (41 - CHAPTER_CUTS), 0, 1),
    fade: clamp((at - CHAPTER_END + .5) / .5, 0, 1),
  };
}

// Season finale: photos pile up round a few words, then run full screen. Times are its reel's own.
const FINALE_BPM = 118, FINALE_END = 22.67;
const finalePace = ({ bpm }) => paceOf(FINALE_BPM, bpm);
// When each print of the pile pops on, and when each full-screen shot starts.
const PILE = [.2, .8, 1.27, 1.8, 2.2, 2.8, 3.2, 3.67, 3.93, 4.1, 4.27, 4.4,
  4.57, 4.73, 4.9, 5.07, 5.2, 5.33, 5.47, 5.6, 5.77, 5.93, 6.1, 6.27];
const RUN = [6.45, 7.5, 7.9, 8.47, 8.97, 9.5, 9.97, 10.5, 11, 11.53, 11.73, 11.9, 12.07, 12.57, 13.07, 13.6,
  14.1, 14.27, 14.43, 14.57, 15.1, 15.6, 16.1, 16.63, 17.13, 17.63, 18.13, 18.63, 19.17, 19.67, 19.83, 20,
  20.13, 20.67, 21.17, 21.67, 22.17, 22.33, 22.5];
// The colours the lights throw over the first full shot.
const STROBE = [[6.83, 'white'], [7.03, 'red'], [7.13, 'dark'], [7.2, 'red'], [7.25, 'blue'], [7.33, 'pink'], [7.4, 'dark']];
const finaleArrivals = [...PILE, ...RUN];
export const FINALE_SPOTS = finaleArrivals.length;

// The words in the middle of the pile: which screen of them, how much of it, and the year so far.
function finaleWords(at, settings) {
  const since = times => times.filter(t => at >= t).length;
  if (at < 1.47) return { screen: 0, shown: since([.4, .8, 1]), age: at - .4 };
  if (at < 4.07) {
    const step = since([1.8, 2, 2.2, 2.4, 2.8]), year = /^\d+$/.test(settings.year) ? String(settings.year - 5 + step) : settings.year;
    return { screen: 1, shown: at >= 3 ? 2 : 1, year, age: at - 1.47 };
  }
  if (at < 5.6) return { screen: 2, shown: since([4.17, 4.33, 4.5, 4.67]), big: at >= 4.83, age: at - 4.07 };
  return { screen: 3, shown: 1, age: at - 5.73 };
}

export function finaleAt(time, count, settings) {
  const at = time / finalePace(settings);
  const cards = PILE.filter(t => t <= at + 1e-9).map((t, slot) => ({ slot, photo: slot % count, age: at - t }));
  if (at < RUN[0]) return { phase: 'pile', cards, words: finaleWords(at, settings), wipe: 0, fade: 0 };
  let shot = RUN.length - 1;
  while (shot > 0 && RUN[shot] > at + 1e-9) shot--;
  return {
    phase: 'full',
    cards,
    shot,
    photo: (PILE.length + shot) % count,
    since: Math.max(0, at - RUN[shot]),
    wipe: shot ? 1 : clamp((at - RUN[0]) / .7, 0, 1),
    tint: shot ? null : STROBE.findLast(([t]) => at >= t)?.[1] ?? null,
    dip: shot === 1 ? clamp(1 - (at - RUN[1]) / .15, 0, 1) : 0, // it comes up out of the dark
    fade: clamp((at - FINALE_END + .2) / .2, 0, 1),
  };
}

// Recap flight: words, a plane and the title are windows onto the first photo, the camera goes
// through the title, then the rest cut by. Times are its reel's own.
const FLIGHT_BPM = 134.7, FLIGHT_END = 24.1;
const flightPace = ({ bpm }) => paceOf(FLIGHT_BPM, bpm);
const SAID = [0, 1.6, 1.87, 2, 2.33, 2.53, 2.93]; // when each of the seven words comes up
const CITY = [11.27, 11.6, 12, 12.5, 12.93, 13.37, 13.8, 14.3, 14.7, 15.17, 15.6, 16.03, 16.47, 16.93, 17.4,
  17.83, 18.27, 18.7, 19.17, 19.6, 20.03, 20.47, 20.93, 21.37, 21.8, 22.27, 22.7, 23.13];
export const FLIGHT_SHOTS = CITY.length + 1;

// How one photo gives way to the next. 'mixed' takes these in turn.
const PASSES = ['whip', 'zoom', 'spin', 'glitch'], PASS = .18;

export function flightAt(time, count, settings) {
  const at = time / flightPace(settings);
  if (at < CITY[0]) {
    const words = settings.hook.split(/\s+/).filter(Boolean);
    // The reel's own timing for seven words, an even share for any other number.
    const said = words.length === SAID.length ? SAID : words.map((_, i) => i * 3.73 / words.length);
    return {
      phase: 'window',
      photo: 0,
      word: at < 4.13 ? Math.max(0, said.filter(t => at >= t).length - 1) : null,
      squash: clamp((at - 3.73) / .4, 0, 1),
      plane: at > 4.1 && at < 7.25 ? .74 - (at - 5.2) * .425 : null, // its middle, across the frame
      title: at >= 5.3,
      shift: Math.max(0, 7.23 - at) * .425, // the title trails in behind the plane
      zoom: Math.exp(clamp(at - 7.8, 0, 3) * 1.05),
      whole: clamp((at - (settings.recapWord.trim() ? 10.2 : 8.4)) / .5, 0, 1),
      flash: clamp((at - 11.07) / .15, 0, 1),
    };
  }
  let shot = CITY.length - 1;
  while (shot > 0 && CITY[shot] > at + 1e-9) shot--;
  const since = Math.max(0, at - CITY[shot]);
  const picked = settings.transition === 'mixed' ? PASSES[Math.max(0, shot - 1) % PASSES.length] : settings.transition;
  // The first shot arrives out of the flash.
  const style = shot ? picked : 'cut';
  return {
    phase: 'cuts',
    shot,
    photo: (shot + 1) % count,
    from: shot % count,
    since,
    style,
    turn: style === 'cut' ? 1 : clamp(since / PASS, 0, 1),
    flash: shot ? 0 : clamp(1 - (at - CITY[0]) / .15, 0, 1),
    // Cut as the reel is, only its second shot punches in through a blur.
    blur: settings.transition === 'cut' && shot === 1 ? clamp(1 - (at - CITY[1]) / .2, 0, 1) * .07 : 0,
    fade: clamp((at - 23.7) / .35, 0, 1),
  };
}

// Front page recap: headlines flick by, goodbye and welcome flash, then credits roll past the
// photos. Times are its reel's own, mostly as frames of that 30 fps recording.
const FRONT_BPM = 80, FRONT_END = 31;
const frontPace = ({ bpm }) => paceOf(FRONT_BPM, bpm);
const PAGES = [0, 3, 7, 11, 17, 21, 27, 33, 37, 43, 49, 53, 59, 65, 69, 76, 80, 86, 90, 96, 102, 106,
  112, 118, 122, 128, 134, 138].map(frame => frame / 30);
// Each word screen: when it starts, which word, on white or black, and how many years on it names.
const SCREENS = [[143, 'farewell', false, null], [165, 'farewell', true, 0], [176, 'farewell', true, null],
  [178, 'welcomeWord', false, null], [188, 'welcomeWord', true, 1], [210, null, false, null]];
const SNAPS = [233, 256, 278, 301, 323, 346, 368, 390, 413, 436, 458, 481, 503, 526, 548, 571, 593, 615,
  638, 661, 683, 706, 728, 751, 772, 796, 818, 841, 863, 886].map(frame => frame / 30);
export const FRONT_SHOTS = SNAPS.length;

export function frontPageAt(time, count, settings) {
  const at = time / frontPace(settings), frame = at * 30 + 1e-6;
  if (frame < SCREENS[0][0]) {
    let page = PAGES.length - 1;
    while (page > 0 && PAGES[page] > at + 1e-9) page--;
    return { phase: 'news', page, photo: 0 };
  }
  if (at < SNAPS[0] - 1e-9) {
    const [, word, white, year] = SCREENS.findLast(([from]) => from <= frame);
    return { phase: 'words', word, white, year, photo: 0 };
  }
  let shot = SNAPS.length - 1;
  while (shot > 0 && SNAPS[shot] > at + 1e-9) shot--;
  return {
    phase: 'photos',
    shot,
    photo: shot % count,
    since: Math.max(0, at - SNAPS[shot]),
    roll: clamp((at - 8.7) / 22, 0, 1), // how far the credits have got
    fade: clamp((at - 30.2) / .8, 0, 1) * .9,
  };
}

// Front page recap gives its photos this share of the frame, the credits have the rest.
export const FRONT_PHOTO = .74;
export const frontPhotoShape = frame => (frame > 1 ? frame * FRONT_PHOTO : frame / FRONT_PHOTO);

// A moment when photo `index` is on screen and settled, for the preview to rest on while it is
// framed. The reels that follow one recording have shots too short for a fixed wait.
export function framingAt(index, settings, count) {
  const fixed = {
    bigyear: () => [bigYearArrivals, REEL_END - .35, reelPace],
    chapter: () => [Array.from({ length: CHAPTER_SHOTS }, (_, i) => CHAPTER_CUTS + i * CHAPTER_SHOT), CHAPTER_END - .5, chapterPace],
    finale: () => [finaleArrivals, FINALE_END - .2, finalePace],
    flight: () => [[10.8, ...CITY], 23.7, flightPace], // the first photo is whole just before the cuts
    frontpage: () => [SNAPS, 30.2, frontPace],
  }[settings.template];
  const [arrivals, fading, pace] = fixed?.() ?? [[]];
  const from = arrivals[index];
  if (from === undefined) return startOf(index, settings, count) + .6;
  const wait = index + 1 < arrivals.length ? (arrivals[index + 1] - from) * .75 : fading - from;
  return (from + clamp(wait, .02, .35)) * pace(settings);
}
