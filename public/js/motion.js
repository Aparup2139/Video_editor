// The movement of the reel. Pure maths, no DOM, so it can be tested in Node.

export const FPS = 30;
export const HOLD_START = 0.67; // seconds the first photo stays before the first zoom
export const HOLD_END = 0.9;    // seconds the last photo stays

export const DEFAULTS = {
  left: 'my 2026',
  right: 'in pictures',
  seconds: 2.19, // seconds per photo
  tile: 0.085,   // tile width as a share of the frame width
  shape: 0.75,   // frame height / width: 0.75 is 4:3
  template: 'zoom',
  fit: 'whole',  // show whole photos, or 'fill' the screen and crop
  bpm: 100,      // tempo for beat cuts and Remember
  title: 'remember',
  year: '2026',
  ending: 'family',
  farewell: 'goodbye', // the handwritten word in Goodbye
  curtain: 'the end',  // the lettered title of The End
  name: '',            // goes where the credits say "your name"
  // Word cuts: one word to a photo, then the sign-off.
  script: 'तूने अभी देखा नहीं देखा है-तो जाना नहीं जाना है-तो माना नहीं मुझे पहचानना(2) नहीं दुनिया(2) दीवानी मेरी मेरे पीछे पीछे भागी किस में है दम यहां ठहरे जो मेरे आगे मेरे आगे आना नहीं देखो टकराना(2) नहीं किसी से भी हारे नहीं',
  signoff: 'हम 👊',
  hook: 'wait what\'s the song that goes like', // Recap flight, a word at a time
  recapWord: 'recap',
  welcomeWord: 'welcome', // Front page recap, before the next year
  scrollCredits: [ // Front page recap, {year} is the year typed
    'END OF AN ERA', '', 'a year of', 'small wins, wrong turns', 'and days worth keeping', '',
    'produced by', 'time', '', 'directed by', 'life', '', 'written by', 'everything we did', '',
    'featuring', 'every laugh, every late night,', 'every hello and goodbye', '',
    'music by', 'the songs we played too often', '',
    'special thanks to', 'the ones who stayed,', 'the ones passing through,', 'and you', '',
    'thank you, {year}', '', 'until the next chapter', '', 'THE END',
  ].join('\n'),
  transition: 'mixed', // Recap flight, photo to photo
  wrapWords: 'and with that\nseason\ncomes to an end\ngoodnight', // Season finale, a line a screen
  caption: 'the people who made this year better 🤍', // across the collage
  rewindCredits: [
    'starring', 'your name', '',
    'featuring', 'the people who made this year', '',
    'captured by', 'whoever had a phone out', '',
    'soundtrack', 'the songs we kept replaying', '', '- - -', '',
    'behind the moments', '',
    'best laughs', 'late night talks', 'plans made at midnight', 'photos nobody posed for', '', '- - -', '',
    'the story', '',
    'some ordinary days,', 'some wild ones,', 'and a few that changed things.', '', '- - -', '',
    'special thanks', '',
    'to everyone who showed up,', 'to those who stayed,', 'and to strangers who helped.', '', '- - -', '',
    'final scene', '',
    'it went by fast.', 'it was worth keeping.', '',
    'directed and lived by', 'your name',
  ].join('\n'),
  endCredits: [
    'last chapter', 'of this year', '', 'your name', '',
    'starring', 'you and your people', '',
    'featuring', 'long walks', 'bad jokes', 'early trains', 'borrowed jackets', 'one very good summer', '',
    'camera', 'whoever was nearest', '',
    'written by', 'happy accidents', '',
    'music', 'whatever was playing', '',
    'special thanks', 'to those who stayed', 'and those who turned up late', '',
    'to be continued',
  ].join('\n'),
  credits: [
    'a year made of', 'small moments,', 'late nights', 'and long drives', '',
    'starring', 'the ones who made me laugh', 'the ones who stayed', 'the ones I met on the way', '',
    'directed by', 'luck', '',
    'filmed on', 'whatever was in my pocket', '',
    'special thanks', 'to every ordinary day', 'that turned into this', '',
    'see you in the next chapter',
  ].join('\n'),
  frame: 1.7777777777777777, // height / width of the Remember picture
};

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Keyframes for how far one zoom has got (0 to 1, on a log scale) against time (0 to 1).
// A fast pull, then a long glide.
const X = [0, .046, .091, .137, .183, .228, .274, .32, .388, .457, .548, .639, .731, .822, .913, .97, 1];
const Y = [0, .045, .13, .235, .34, .435, .525, .585, .635, .675, .74, .795, .845, .9, .96, .992, 1];

// Slopes for a monotone cubic through the keyframes, so the zoom never backs up.
const SLOPES = (() => {
  const step = X.slice(1).map((x, i) => (Y[i + 1] - Y[i]) / (x - X[i]));
  return X.map((_, i) =>
    i === 0 || i === X.length - 1 ? 0 : (2 * step[i - 1] * step[i]) / (step[i - 1] + step[i]));
})();

export function ease(u) {
  u = clamp(u, 0, 1);
  let i = 0;
  while (i < X.length - 2 && u > X[i + 1]) i++;
  const h = X[i + 1] - X[i];
  const s = (u - X[i]) / h, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * Y[i] + (s3 - 2 * s2 + s) * h * SLOPES[i]
    + (3 * s2 - 2 * s3) * Y[i + 1] + (s3 - s2) * h * SLOPES[i + 1];
}

// When each photo of `Zoom out` begins to arrive, and last the moment the final one is done.
// `holds` says how much longer than usual a photo stays: 2 is twice as long.
export function zoomStarts(count, { seconds, holds }) {
  const starts = [0], first = HOLD_START * (holds?.[0] ?? 1);
  let steps = 0;
  for (let i = 1; i <= Math.max(1, count); i++) {
    starts.push(first + steps * seconds);
    steps += holds?.[i] ?? 1;
  }
  return starts;
}

export const duration = (count, seconds, holds) => zoomStarts(count, { seconds, holds }).at(-1) + HOLD_END;

// Keep a tile fully inside the photo it lands in.
export const clampSpot = ([x, y], tile) => [clamp(x, tile / 2, 1 - tile / 2), clamp(y, tile / 2, 1 - tile / 2)];

// Which photo is on screen at `time`, and which part of it the camera sees.
// cx, cy and size are shares of the photo's frame: size 1 is the whole photo.
export function cameraAt(time, spots, settings) {
  const { seconds, tile, holds } = settings, starts = zoomStarts(spots.length, settings);
  if (time < starts[1] || spots.length < 2) {
    const left = 1 - clamp(time / HOLD_START, 0, 1);
    return { index: 0, cx: .5, cy: .5, size: 1 - .06 * left * left };
  }
  let index = spots.length - 1;
  while (index > 1 && starts[index] > time) index--;
  // A photo that stays longer zooms out at the usual speed, then rests.
  const k = (time - starts[index]) / (seconds * Math.min(1, holds?.[index] ?? 1));
  const size = Math.exp(Math.log(tile) * (1 - ease(k)));
  // Start centred on the tile, drift to the middle, and never look past the photo's edge.
  // (Rounding can put size a hair under tile, and a negative base would give NaN.)
  const drift = Math.pow(Math.max(0, size - tile) / (1 - tile), 1.9);
  const [x, y] = clampSpot(spots[index], tile);
  const mid = a => clamp(a + (.5 - a) * drift, size / 2, 1 - size / 2);
  return { index, cx: mid(x), cy: mid(y), size };
}

// The longest side a photo is kept at, so that many photos still fit in memory.
export function sideFor(count, phone) {
  const [full, budget] = phone ? [2400, 350e6] : [3600, 800e6]; // phones run out of canvas memory first
  return clamp(Math.floor(Math.sqrt(budget / (4 * Math.max(1, count)))), 1280, full);
}

// The largest size with the photo's shape that fits inside the box.
export function containBox(width, height, boxWidth, boxHeight) {
  const k = Math.min(boxWidth / width, boxHeight / height);
  return [width * k, height * k];
}
