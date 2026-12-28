// Draws a frame of whichever template is picked. Preview and export both use this.

import { beatAt, bigYearAt, cardsAt, chapterAt, finaleAt, flightAt, frontPageAt, FRONT_PHOTO, yearSpelt, collageAt, goodbyeAt, pageAt, rememberAt, rewindAt, settleBeat, theEndAt, timed, wordCutAt } from './timelines.js';
import { drawFrame as drawZoom } from './render.js';
import { FONT, clampUnit, cover, grade, grain, headline, picture, random, shadow, soft, whole, write } from './brush.js';
import { drawFormat } from './viral.js';
import { FORMATS } from './formats.js';
import { containBox } from './motion.js';
import { FONTS, boxed, face, inked, moved, picked, put, useStyle } from './style.js';
import { signed } from './words.js';

const caption = ({ left, right }) => `${left} ${right}`.trim();

function beat(ctx, W, H, time, photos, settings) {
  const { index, size, flash } = beatAt(time, photos.length, settings);
  picture(ctx, photos[index], 0, 0, W, H, size, settings);
  if (flash) {
    ctx.fillStyle = `rgba(255,255,255,${flash})`;
    ctx.fillRect(0, 0, W, H);
  }
  shadow(ctx, W * .02);
  write(ctx, caption(settings).toUpperCase(), W / 2, moved(H * .8, H), W * .07, W * .86, { weight: 700 });
}

function polaroid(ctx, W, H, time, photos, settings) {
  const table = ctx.createLinearGradient(0, 0, W, H);
  table.addColorStop(0, '#c9a27a');
  table.addColorStop(1, '#8a603f');
  ctx.fillStyle = table;
  ctx.fillRect(0, 0, W, H);
  write(ctx, caption(settings), W / 2, H * .1, W * .066, W * .86, { weight: 600, color: '#fff8ee' });

  const full = W * .72, edge = full * .055, most = full - edge * 2;
  // Older cards are fully covered, so only the top few are drawn.
  for (const card of cardsAt(time, photos.length, settings).slice(-6)) {
    const lift = 1 - card.landed, photo = photos[card.index];
    const [side, tall] = settings.fit === 'fill' ? [most, most] : containBox(photo.w, photo.h, most, H * .55);
    const width = side + edge * 2, height = tall + edge * 5;
    ctx.save();
    ctx.translate(W * (.5 + card.dx), H * (.52 + card.dy - lift * .9));
    ctx.rotate(card.angle * (1 + lift * 2));
    ctx.scale(1 + lift * .25, 1 + lift * .25);
    shadow(ctx, W * (.025 + lift * .05));
    ctx.fillStyle = '#fbf8f2';
    ctx.fillRect(-width / 2, -height / 2, width, height);
    ctx.shadowColor = 'transparent';
    cover(ctx, photo, -side / 2, -height / 2 + edge, side, tall);
    ctx.restore();
  }
}

function magazinePage(ctx, W, H, photos, index, age, settings) {
  picture(ctx, photos[index], 0, 0, W, H, 1 + .06 * age, settings);
  const fade = ctx.createLinearGradient(0, 0, 0, H);
  fade.addColorStop(0, 'rgba(0,0,0,.45)');
  fade.addColorStop(.25, 'rgba(0,0,0,0)');
  fade.addColorStop(.65, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,.6)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, W, H);

  const x = W * .07, max = W * .86;
  write(ctx, settings.left.toUpperCase(), W / 2, H * .11, W * .16, max, { weight: 700 });
  const top = moved(H * .8, H, .2, .84);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, top, W * .12, W * .008);
  write(ctx, settings.right, x, top + H * .04, W * .07, max, { weight: 600, align: 'left' });
  write(ctx, `No. ${String(index + 1).padStart(2, '0')}`, x, top + H * .08, W * .032, max, { align: 'left' });
}

function magazine(ctx, W, H, time, photos, settings) {
  const { index, turn, age } = pageAt(time, photos.length, settings);
  if (turn) magazinePage(ctx, W, H, photos, index + 1, 0, settings);
  ctx.save();
  ctx.translate(-W * turn, 0);
  if (turn) {
    shadow(ctx, W * .08, 'rgba(0,0,0,.6)');
    ctx.fillRect(0, 0, W, H);
    ctx.shadowColor = 'transparent';
  }
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  magazinePage(ctx, W, H, photos, index, age, settings);
  ctx.restore();
}

// Shift strips of what is already drawn sideways, like a torn video signal.
function tear(ctx, W, y, h, time) {
  const frame = Math.floor(time * 24);
  for (let i = 0; i < 6; i++) {
    const top = Math.round(y + random(frame + i) * h * .9), tall = Math.round(h * (.01 + random(frame + i + 9) * .07));
    ctx.drawImage(ctx.canvas, 0, top, W, tall, (random(frame + i + 21) - .5) * W * .18, top, W, tall);
  }
}

// The first `share` of the letters, and how freshly the latest one arrived.
function typed(text, share) {
  const exact = share * text.length, n = Math.ceil(exact);
  return { text: text.slice(0, n), landed: share >= 1 ? 1 : 1 - (n - exact) };
}

function titleCard(ctx, W, y, h, time, at, settings) {
  const ink = at.dark ? '#ecebe6' : '#111';
  ctx.fillStyle = at.dark ? '#0b0b0f' : '#dedcd6';
  ctx.fillRect(0, y, W, h);
  const middle = y + h / 2, size = Math.min(W * .2, h * .26);
  const word = typed(settings.title.toUpperCase(), at.word), year = typed(settings.year, at.year);
  headline(ctx, word.text, W, middle - size * .72, size, ink, word.landed);
  headline(ctx, year.text, W, middle + size * .82, size * 1.2, ink, year.landed);
  grain(ctx, 0, y, W, h, time, at.dark ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.18)');
  if (at.glitch) tear(ctx, W, y, h, time);
}

function credits(ctx, W, y, h, scroll, settings) {
  const lines = settings.credits.split('\n'), size = W * .027, gap = size * 1.55;
  const block = gap * (lines.length + 3);
  // Starts low in the picture and rolls until the last line has nearly left the top.
  let at = y + h * .66 - scroll * (block + h * .5);
  shadow(ctx, W * .008, 'rgba(0,0,0,.7)');
  write(ctx, settings.year, W / 2, at, size * 1.9, W * .8, { weight: 700, color: '#e8c547', role: 'highlight' });
  for (const line of lines) {
    at += gap;
    write(ctx, line.toUpperCase(), W / 2, at + gap, size, W * .8, { weight: 600 });
  }
}

function remember(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = rememberAt(time, photos.length, settings);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  if (at.phase === 'intro') titleCard(ctx, W, y, h, time, at, settings);
  else {
    // Each shot punches in, then drifts, in alternating directions.
    const kick = Math.max(0, 1 - at.since / .18);
    const drift = at.shot % 2 ? at.since * .05 : Math.max(0, .05 - at.since * .05);
    picture(ctx, photos[at.photo], 0, y, W, h, 1.02 + drift + .12 * kick * kick, settings);

    grade(ctx, W, y, h);

    grain(ctx, 0, y, W, h, time, 'rgba(255,255,255,.14)');
    if (at.glitch) tear(ctx, W, y, h, time);
    ctx.save();
    if (!at.ending) credits(ctx, W, y, h, at.scroll, settings);
    else {
      shadow(ctx, W * .02, 'rgba(0,0,0,.6)');
      headline(ctx, settings.ending.toUpperCase(), W, y + h / 2, W * .15, '#f6e7b0', clampUnit(at.since / .25));
    }
    ctx.restore();
  }
  ctx.restore();
}

// A small tilted print on a dark table.
function print(ctx, W, y, h, photo, at, { fit }) {
  const wide = W * (.34 + at.shot * .065 + at.age * .06);
  const [width, tall] = fit === 'fill' ? [wide, Math.min(wide * 1.25, h * .9)] : containBox(photo.w, photo.h, wide, h * .75);
  ctx.fillStyle = '#12120a';
  ctx.fillRect(0, y, W, h);
  ctx.save();
  ctx.translate(W * (.5 + (random(at.shot + 3) - .5) * .12), y + h * (.5 + (random(at.shot + 11) - .5) * .08));
  ctx.rotate((at.shot % 2 ? 1 : -1) * (.07 + random(at.shot) * .14) * (1 - at.age * .35));
  shadow(ctx, W * .08, 'rgba(0,0,0,.8)');
  ctx.fillRect(-width / 2, -tall / 2, width, tall);
  ctx.shadowColor = 'transparent';
  cover(ctx, photo, -width / 2, -tall / 2, width, tall);
  ctx.restore();
}

// Pull the red away from the other two colours, like a cheap lens.
let scratch;
function split(ctx, W, y, h, shift) {
  scratch ??= [document.createElement('canvas'), document.createElement('canvas')];
  ['#f00', '#0ff'].forEach((color, i) => {
    const canvas = scratch[i];
    if (canvas.width !== W || canvas.height !== h) { canvas.width = W; canvas.height = h; }
    const g = canvas.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.drawImage(ctx.canvas, 0, y, W, h, 0, 0, W, h);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = color;
    g.fillRect(0, 0, W, h);
  });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, y, W, h);
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(scratch[0], -shift, y);
  ctx.drawImage(scratch[1], shift, y);
  ctx.globalCompositeOperation = 'source-over';
}

// Zoom blur: ever larger, fainter copies averaged on top of each other.
function burst(ctx, W, y, h, photo, at, { fit }) {
  const strength = 1.5 - at.age, draw = fit === 'fill' ? cover : whole;
  if (fit !== 'fill') soft(ctx, photo, 0, y, W, h, 'rgba(0,0,0,.45)');
  for (let i = 0; i < 6; i++) {
    ctx.globalAlpha = 1 / (i + 1);
    draw(ctx, photo, 0, y, W, h, 1 + i * .035 * strength);
  }
  ctx.globalAlpha = 1;
  split(ctx, W, y, h, Math.round(W * .014 * strength));
}

function farewellTitle(ctx, W, y, h, photo, at, settings) {
  soft(ctx, photo, 0, y, W, h, 'rgba(12,20,10,.58)');

  const size = Math.min(W * .25, h * .34), year = typed(settings.year, at.year);
  shadow(ctx, W * .02, 'rgba(0,0,0,.5)');
  headline(ctx, year.text, W, y + h / 2, size, '#efdc8e', year.landed, 'highlight');
  ctx.globalAlpha = at.word;
  ctx.translate(W / 2, y + h / 2);
  ctx.rotate(-.06);
  ctx.font = `italic ${size * .5}px ${face('"Segoe Script", "Snell Roundhand", "Dancing Script", cursive')}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  put(ctx, settings.farewell, 0, 0, size * .5, { max: W * .8 });
}

// A strip of film slides past, with sprocket holes and light leaking in.
function filmStrip(ctx, W, y, h, photo, at, time, { fit }) {
  const bar = h * .09, gap = W / 6, slide = (at.age * W * .5) % gap;
  if (fit === 'fill') cover(ctx, photo, 0, y, W, h, 1.1);
  else {
    soft(ctx, photo, 0, y, W, h, 'rgba(0,0,0,.45)');
    whole(ctx, photo, 0, y + bar * 1.5, W, h - bar * 3, 1.1);
  }
  ctx.fillStyle = '#0c0a08';
  ctx.fillRect(0, y, W, bar * 1.5);
  ctx.fillRect(0, y + h - bar * 1.5, W, bar * 1.5);
  ctx.fillStyle = '#cdbfa6';
  for (let x = -gap + slide; x < W; x += gap) for (const top of [y + bar * .2, y + h - bar * .85]) {
    ctx.fillRect(x, top, gap * .42, bar * .65);
  }
  write(ctx, 'FILM 400', W * .72, y + bar * 1.18, bar * .36, W * .4, { weight: 700, color: '#e58b3a', role: 'fixed' });
  write(ctx, 'FILM 400', W * .28, y + h - bar * 1.18, bar * .36, W * .4, { weight: 700, color: '#e58b3a', role: 'fixed' });

  ctx.globalCompositeOperation = 'screen';
  const leak = ctx.createLinearGradient(0, y, W, y + h);
  const glow = .85 * (1 - Math.abs(at.age - .5));
  leak.addColorStop(0, 'rgba(255,120,30,0)');
  leak.addColorStop(.65 - at.age * .3, `rgba(255,70,30,${glow})`);
  leak.addColorStop(1, `rgba(255,190,60,${glow * .7})`);
  ctx.fillStyle = leak;
  ctx.fillRect(0, y, W, h);
  ctx.globalCompositeOperation = 'source-over';
  grain(ctx, 0, y, W, h, time, 'rgba(255,255,255,.18)');
}

function goodbye(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = goodbyeAt(time, photos.length, settings), photo = photos[at.photo];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  if (at.phase === 'prints') print(ctx, W, y, h, photo, at, settings);
  else if (at.phase === 'burst') burst(ctx, W, y, h, photo, at, settings);
  else if (at.phase === 'title') farewellTitle(ctx, W, y, h, photo, at, settings);
  else if (at.phase === 'film') filmStrip(ctx, W, y, h, photo, at, time, settings);
  else {
    const kick = Math.max(0, 1 - at.since / .16);
    picture(ctx, photo, 0, y, W, h, 1.02 + at.since * .05 + .1 * kick * kick, settings);
    grade(ctx, W, y, h);
    grain(ctx, 0, y, W, h, time, 'rgba(255,255,255,.12)');
    if (at.fade) {
      ctx.fillStyle = `rgba(0,0,0,${at.fade})`;
      ctx.fillRect(0, y, W, h);
    }
  }
  ctx.restore();
}

// The title as a window onto the photo: letters spin into place, then the camera flies into one.
let stencil;
function lettered(ctx, W, y, h, photo, at, settings) {
  const word = settings.curtain.toUpperCase();
  stencil ??= document.createElement('canvas');
  if (stencil.width !== W || stencil.height !== h) { stencil.width = W; stencil.height = h; }
  const g = stencil.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, W, h);

  const NARROW = .62, TALL = 1.25;
  g.font = `700 100px ${face(FONT)}`;
  const full = g.measureText(word).width || 1;
  const size = Math.min(100 * W * .7 / (full * NARROW), h * .3, W * .3);
  g.font = `700 ${size}px ${face(FONT)}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';

  // Where each letter sits, measured from the middle of the word.
  const total = g.measureText(word).width;
  const spots = [...word].map((letter, i) => ({
    letter,
    x: (g.measureText(word.slice(0, i)).width + g.measureText(letter).width / 2 - total / 2) * NARROW,
  })).filter(spot => spot.letter !== ' ');

  // Fly into the last N, whose slanted stroke crosses its middle, or else the middle letter.
  const target = spots.findLast(spot => spot.letter === 'N') ?? spots[spots.length >> 1];
  const eased = at.fly * at.fly * (3 - 2 * at.fly), zoom = 1 + 29 * at.fly ** 3;
  g.translate(W / 2 + (target?.x ?? 0) * (1 - eased), h / 2);
  g.scale(zoom, zoom);
  g.translate(-(target?.x ?? 0), 0);

  spots.forEach((spot, i) => {
    const settle = settleBeat(i, spots.length);
    if (at.beats < settle - 2) return;
    g.save();
    g.translate(spot.x, 0);
    g.scale(NARROW, TALL);
    if (at.beats >= settle) g.fillText(spot.letter, 0, 0);
    else {
      // A spinning reel: two random letters sliding through the slot.
      g.beginPath();
      g.rect(-size * .5, -size * .55, size, size * 1.1);
      g.clip();
      const spin = at.beats * 5 + i * .37, turn = Math.floor(spin), slide = (spin % 1) * size;
      for (const k of [0, 1]) {
        const letter = String.fromCharCode(65 + Math.floor(random(turn + i * 17 - k) * 26));
        g.fillText(letter, 0, slide - k * size);
      }
    }
    g.restore();
  });

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  cover(g, photo, 0, 0, W, h, 1.15);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, y, W, h);
  ctx.drawImage(stencil, 0, y);

  // The flight ends on the photo itself, whatever the letters looked like.
  const reveal = clampUnit((at.fly - .6) / .4);
  if (reveal) {
    ctx.globalAlpha = reveal;
    picture(ctx, photo, 0, y, W, h, 1, settings);
    ctx.globalAlpha = 1;
  }
}

// A big red year with the credits following it up the right side.
function filmCredits(ctx, W, y, h, scroll, alpha, settings) {
  if (!alpha) return;
  const lines = signed(settings.endCredits, settings.name).split('\n'), size = W * .023, gap = size * 1.4, x = W * .8;
  const top = y + h * .5 - scroll * (h * .9 + lines.length * gap);
  ctx.save();
  ctx.globalAlpha = alpha;
  shadow(ctx, W * .008, 'rgba(0,0,0,.75)');
  ctx.save();
  ctx.translate(x, top);
  ctx.scale(.65, 1.3);
  write(ctx, settings.year, 0, 0, W * .1, W * .34 / .65, { weight: 700, color: '#e0141d', role: 'highlight' });
  ctx.restore();
  lines.forEach((line, i) => {
    write(ctx, line.toUpperCase(), x, top + h * .45 + i * gap, size, W * .34, { weight: 700 });
  });
  ctx.restore();
}

function theend(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = theEndAt(time, photos.length, settings), photo = photos[at.photo];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  if (at.phase === 'title') lettered(ctx, W, y, h, photo, at, settings);
  else {
    const kick = Math.max(0, 1 - at.since / .14);
    picture(ctx, photo, 0, y, W, h, 1.02 + at.since * .05 + .08 * kick * kick, settings);
    grade(ctx, W, y, h);
    // Darken the side the credits run down, so they stay readable.
    const side = ctx.createLinearGradient(W * .55, 0, W, 0);
    side.addColorStop(0, 'rgba(0,0,0,0)');
    side.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = side;
    ctx.fillRect(0, y, W, h);
  }
  filmCredits(ctx, W, y, h, at.scroll, at.year, settings);
  if (at.fade) {
    ctx.fillStyle = `rgba(0,0,0,${at.fade})`;
    ctx.fillRect(0, y, W, h);
  }
  ctx.restore();
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// The tape counter at the top of the picture.
function counter(ctx, W, y, h, symbol, at, settings) {
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${W * .028}px ui-monospace, "Courier New", monospace`;
  shadow(ctx, W * .008, 'rgba(0,0,0,.7)');
  ctx.fillText(`${symbol}  ${MONTHS[at.month]} ${settings.year}`, W / 2, y + Math.max(h * .07, W * .03));
  ctx.shadowColor = 'transparent';
}

// A tape running backwards: smeared sideways, colours apart, bright lines rolling down.
function rewinding(ctx, W, y, h, photo, at, time, settings) {
  const fill = settings.fit === 'fill', draw = fill ? cover : whole;
  if (!fill) soft(ctx, photo, 0, y, W, h, 'rgba(0,0,0,.45)');
  const strength = 1 - at.age * .5;
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = 1 / (i + 1);
    draw(ctx, photo, i * W * .022 * strength, y, W, h, 1.08);
  }
  ctx.globalAlpha = 1;
  split(ctx, W, y, h, Math.round(W * .008));
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  for (const offset of [0, .47]) ctx.fillRect(0, y + ((time * .9 + offset) % 1) * h, W, h * .012);
  grain(ctx, 0, y, W, h, time, 'rgba(255,255,255,.2)');
}

// Credits in a book face down the black right side.
function sideCredits(ctx, W, y, h, scroll, settings) {
  const shade = ctx.createLinearGradient(W * .5, 0, W, 0);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(.55, 'rgba(0,0,0,.82)');
  shade.addColorStop(1, 'rgba(0,0,0,.95)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, y, W, h);

  const lines = [`moments of ${settings.year}`, '', ...signed(settings.rewindCredits, settings.name).split('\n')];
  const size = W * .022, gap = size * 1.45, x = W * .79;
  const top = y + h - scroll * (h * .85 + lines.length * gap);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${size}px ${face('Georgia, "Times New Roman", serif')}`;
  lines.forEach((line, i) => put(ctx, line, x, top + i * gap, size, { color: '#eee', max: W * .38 }));
}

function rewind(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = rewindAt(time, photos.length, settings), photo = photos[at.photo];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  if (at.phase === 'rewind') {
    rewinding(ctx, W, y, h, photo, at, time, settings);
    counter(ctx, W, y, h, '\u25C0\uFE0E\u25C0\uFE0E', at, settings);
  } else {
    const kick = at.phase === 'cuts' ? Math.max(0, 1 - at.since / .14) : 0;
    const drift = at.phase === 'cuts' ? at.since * .05 : at.age * .03;
    picture(ctx, photo, 0, y, W, h, 1.02 + drift + .08 * kick * kick, settings);
    grade(ctx, W, y, h, 'rgba(20,110,125,.6)');
    grain(ctx, 0, y, W, h, time, 'rgba(255,255,255,.1)');
    if (at.phase === 'play') counter(ctx, W, y, h, '\u25B6\uFE0E', at, settings);
    else sideCredits(ctx, W, y, h, at.scroll, settings);
  }
  if (at.fade) {
    ctx.fillStyle = `rgba(0,0,0,${at.fade})`;
    ctx.fillRect(0, y, W, h);
  }
  ctx.restore();
}

function wordcut(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = wordCutAt(time, photos.length, settings);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  picture(ctx, photos[at.photo], 0, y, W, h, at.big ? 1 + at.since * .04 : 1, settings);
  shadow(ctx, W * .014, 'rgba(0,0,0,.75)');
  write(ctx, at.word, W / 2, moved(y + h / 2, H), W * (at.big ? .12 : .062), W * .86, { weight: at.big ? 700 : 400 });
  ctx.restore();
}

// Where each print of a collage page sits: x, y and width, as shares of the picture.
const SLOTS = [
  [.19, .2, .32], [.5, .18, .32], [.81, .21, .32], [.19, .8, .32], [.5, .82, .32], [.81, .79, .32],
  [.3, .38, .42], [.71, .36, .42], [.33, .66, .44], [.67, .63, .5],
];

function collage(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.shape)), y = Math.round((H - h) / 2);
  const at = collageAt(time, photos.length, settings);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  picture(ctx, photos[at.photo], 0, y, W, h, 1 + at.since * .012, settings);
  for (const print of at.prints) {
    const photo = photos[print.photo], [x, top, share] = SLOTS[print.slot], width = W * share, tallest = h * .48;
    const [w, tall] = settings.fit === 'fill' ? [width, Math.min(tallest, width * .8)] : containBox(photo.w, photo.h, width, tallest);
    const pop = 1 + .18 * Math.max(0, 1 - print.age / .12);
    ctx.save();
    ctx.translate(W * (x + (random(print.photo + 3) - .5) * .05), y + h * (top + (random(print.photo + 9) - .5) * .05));
    ctx.scale(pop, pop);
    shadow(ctx, W * .025, 'rgba(0,0,0,.6)');
    ctx.fillStyle = '#000';
    ctx.fillRect(-w / 2, -tall / 2, w, tall);
    ctx.shadowColor = 'transparent';
    cover(ctx, photo, -w / 2, -tall / 2, w, tall);
    ctx.restore();
  }
  grade(ctx, W, y, h, 'rgba(255,135,40,.3)');
  shadow(ctx, W * .012, 'rgba(0,0,0,.9)');
  ctx.font = `italic ${W * .046}px ${face('"Segoe Print", "Bradley Hand", "Segoe Script", cursive')}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  put(ctx, settings.caption, W / 2, moved(y + h / 2, H), W * .046, { max: W * .9 });
  ctx.restore();
}

// Where the small prints of Big year land, as shares of the frame.
const CARD_PATHS = {
  down: [[.78, .2], [.59, .39], [.39, .59], [.22, .78]],
  up: [[.22, .78], [.41, .59], [.61, .41], [.78, .22]],
  big: [[.5, .5], [.53, .5]],
};

let yearMask, yearWall; // kept between frames

// The year, spelt in letters that are windows onto a wall of photos.
function yearLetters(ctx, W, y, h, photos, reveal, settings) {
  yearMask ??= document.createElement('canvas');
  yearWall ??= document.createElement('canvas');
  for (const canvas of [yearMask, yearWall]) if (canvas.width !== W || canvas.height !== h) { canvas.width = W; canvas.height = h; }

  const NARROW = .75, TALL = 1.6, year = yearSpelt(settings), letters = [...year], mask = yearMask.getContext('2d');
  mask.clearRect(0, 0, W, h);
  mask.font = `800 100px ${face(FONT)}`;
  const hundred = mask.measureText(year).width || 1;
  const size = Math.min(100 * W * .9 / (hundred * NARROW), h * .72 / (TALL * .74));
  mask.font = `800 ${size}px ${face(FONT)}`;
  mask.textBaseline = 'middle';
  mask.textAlign = 'left';
  mask.fillStyle = '#fff';
  const wide = mask.measureText(year).width * NARROW, tall = size * TALL * .82;
  const left = (W - wide) / 2, top = (h - tall) / 2;
  // Each letter in its place, wiped on from the top.
  const spots = [];
  let x = left;
  for (const letter of letters) {
    const width = mask.measureText(letter).width * NARROW;
    spots.push({ letter, x, width });
    x += width;
  }
  const spell = (g, draw) => spots.forEach((spot, i) => {
    if (!reveal[i]) return;
    g.save();
    g.beginPath();
    g.rect(spot.x, 0, spot.width + 1, top + tall * reveal[i]);
    g.clip();
    g.translate(spot.x, h / 2);
    g.scale(NARROW, TALL);
    draw(spot.letter);
    g.restore();
  });
  spell(mask, letter => mask.fillText(letter, 0, 0));

  const wall = yearWall.getContext('2d'), columns = Math.max(2, letters.length * 2), rows = 4;
  wall.globalCompositeOperation = 'source-over';
  wall.clearRect(0, 0, W, h);
  const cell = wide / columns, row = tall / rows;
  for (let i = 0; i < columns * rows; i++) {
    cover(wall, photos[i % photos.length], left + (i % columns) * cell, top + Math.floor(i / columns) * row, cell + 1, row + 1);
  }
  wall.globalCompositeOperation = 'destination-in';
  wall.drawImage(yearMask, 0, 0);
  if (picked()) {
    // A rim in the visitor's text colour.
    wall.globalCompositeOperation = 'source-over';
    wall.font = mask.font;
    wall.textBaseline = 'middle';
    wall.textAlign = 'left';
    wall.strokeStyle = picked();
    wall.lineWidth = W * .012;
    wall.lineJoin = 'round';
    spell(wall, letter => wall.strokeText(letter, 0, 0));
  }
  ctx.drawImage(yearWall, 0, y);
}

function bigyear(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = bigYearAt(time, photos.length, settings);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  if (at.phase === 'title') yearLetters(ctx, W, y, h, photos, at.reveal, settings);
  else {
    const soft = at.look === 'soft', kick = soft ? 0 : Math.max(0, 1 - at.since / .14);
    ctx.globalAlpha = soft ? Math.min(1, .25 + at.since / .5) : 1;
    picture(ctx, photos[at.photo], 0, y, W, h, 1.02 + at.since * .05 + .08 * kick * kick, settings);
    ctx.globalAlpha = 1;
    for (const card of at.cards) {
      const photo = photos[card.photo], [cx, cy] = CARD_PATHS[at.look][card.slot];
      const widest = W * (at.look === 'big' ? .76 : .44), tallest = Math.min(h * (at.look === 'big' ? .7 : .4), widest * 1.1);
      const [w, tall] = settings.fit === 'fill' ? [widest, Math.min(tallest, widest * .66)] : containBox(photo.w, photo.h, widest, tallest);
      const pop = 1 + .16 * Math.max(0, 1 - card.age / .12);
      ctx.save();
      ctx.translate(W * cx, y + h * cy);
      ctx.scale(pop, pop);
      shadow(ctx, W * .02, 'rgba(0,0,0,.45)');
      ctx.fillStyle = '#000';
      ctx.fillRect(-w / 2, -tall / 2, w, tall);
      ctx.shadowColor = 'transparent';
      cover(ctx, photo, -w / 2, -tall / 2, w, tall);
      ctx.restore();
    }
    if (at.fade) {
      ctx.fillStyle = `rgba(0,0,0,${at.fade})`;
      ctx.fillRect(0, y, W, h);
    }
  }
  ctx.restore();
}

let titleSheet; // kept between frames

// The year over the title in worn cream letters.
function wornTitle(ctx, W, y, h, alpha, settings) {
  if (!alpha) return;
  titleSheet ??= document.createElement('canvas');
  const height = Math.round(Math.min(h, W * .8));
  if (titleSheet.width !== W || titleSheet.height !== height) { titleSheet.width = W; titleSheet.height = height; }
  const g = titleSheet.getContext('2d');
  g.clearRect(0, 0, W, height);
  [settings.year, settings.curtain.toUpperCase()].forEach((line, i) => {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = W * .2;
    g.font = `800 ${size}px ${face(FONTS.tall[1])}`;
    const wide = g.measureText(line).width;
    if (wide > W * .86) g.font = `800 ${size *= W * .86 / wide}px ${face(FONTS.tall[1])}`;
    put(g, line, W / 2, height / 2 + (i - .5) * W * .2, size, { color: '#f1e7c6' });
  });
  // Scuffs, only where there are letters.
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(60,45,20,.5)';
  for (let i = 0; i < 520; i++) {
    const dot = W * .002 + random(i + 7) * W * .006;
    g.fillRect(random(i) * W, random(i * 3 + 1) * height, dot, dot);
  }
  g.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha;
  ctx.drawImage(titleSheet, 0, y + (h - height) / 2);
  ctx.globalAlpha = 1;
}

// The year and the credits, ranged right, rolling up the right side.
function endRoll(ctx, W, y, h, scroll, settings) {
  const lines = signed(settings.endCredits, settings.name).split('\n');
  const tall = h > W, size = W * (tall ? .03 : .022), gap = size * 1.4, right = W * .96, max = W * (tall ? .52 : .4);
  const top = y + h * .7 - scroll * (h * .7 + (lines.length + 3) * gap);
  ctx.save();
  shadow(ctx, W * .008, 'rgba(0,0,0,.8)');
  write(ctx, settings.year, right, top, size * 1.7, max, { weight: 800, align: 'right', color: '#ffc61a', role: 'highlight' });
  lines.forEach((line, i) => {
    const heading = i === 0 || !lines[i - 1];
    const text = heading ? line.toUpperCase() : line.replace(/^./, first => first.toUpperCase());
    write(ctx, text, right, top + (i + 2) * gap, size, max, { weight: heading ? 800 : 600, align: 'right' });
  });
  ctx.restore();
}

// Working copies for the lens effects, at a little over half size: cheaper, and softer like film.
const lensSheets = {};

function sheetOf(name, w, h) {
  const canvas = lensSheets[name] ??= document.createElement('canvas');
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  return [canvas, g];
}

// Paints a picture, then shows it through a lens: smeared out from the middle, bowed like a
// curved screen, and with its red sitting a little wider than the rest.
function lens(ctx, W, y, h, { bend, blur, split }, paint) {
  const w = Math.round(W * .6), tall = Math.round(h * .6);
  const [scene, g] = sheetOf('scene', w, tall);
  paint(g, w, tall);

  let [seen, blurred] = sheetOf('soft', w, tall);
  blurred.drawImage(scene, 0, 0);
  for (let i = 1; i <= 4; i++) {
    const grow = 1 + i * blur;
    blurred.globalAlpha = 1 / (i + 1);
    blurred.drawImage(scene, w * (1 - grow) / 2, tall * (1 - grow) / 2, w * grow, tall * grow);
  }
  blurred.globalAlpha = 1;

  if (bend > .002) {
    const [bent, b] = sheetOf('bent', w, tall), strips = 90, wide = w / strips;
    for (let i = 0; i < strips; i++) {
      const u = (i + .5) / strips * 2 - 1, high = tall * (1 - bend * (1 - u * u));
      b.drawImage(seen, i * wide, 0, wide, tall, i * wide, (tall - high) / 2, wide + 1, high);
    }
    seen = bent;
  }

  const channel = (name, colour) => {
    const [canvas, c] = sheetOf(name, w, tall);
    c.drawImage(seen, 0, 0);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = colour;
    c.fillRect(0, 0, w, tall);
    return canvas;
  };
  ctx.drawImage(channel('cyan', '#0ff'), 0, y, W, h);
  ctx.globalCompositeOperation = 'lighter';
  const grow = 1 + split;
  ctx.drawImage(channel('red', '#f00'), W * (1 - grow) / 2, y + h * (1 - grow) / 2, W * grow, h * grow);
  ctx.globalCompositeOperation = 'source-over';
}

// The photos of the opening: rings of four, one on each wall of a tunnel.
function tunnel(g, W, h, at, photos, settings) {
  const mid = h / 2;
  const tile = (photo, cx, cy, w, tall) => {
    if (w < 3) return;
    g.fillStyle = '#000';
    g.fillRect(cx - w / 2 - 2, cy - tall / 2 - 2, w + 4, tall + 4);
    cover(g, photo, cx - w / 2, cy - tall / 2, w, tall);
  };
  wornTitle(g, W, 0, h, at.title, settings);
  for (const { size, photos: ring } of at.rings) {
    const w = W * .56 * size, tall = h * .25 * size, dx = W * .43 * size, dy = h * .41 * size;
    tile(photos[ring[0]], W / 2, mid - dy, w, tall);
    tile(photos[ring[1]], W / 2, mid + dy, w, tall);
    tile(photos[ring[2]], W / 2 - dx, mid, w * .55, tall * 1.6);
    tile(photos[ring[3]], W / 2 + dx, mid, w * .55, tall * 1.6);
  }
  tile(photos[0], W / 2, mid, W * at.centre, h * at.centre);
}

function chapter(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = chapterAt(time, photos.length, settings);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  lens(ctx, W, y, h, at, (g, w, tall) => {
    if (at.phase === 'tunnel') tunnel(g, w, tall, at, photos, settings);
    else if (at.phase === 'title') {
      g.globalAlpha = .25;
      cover(g, photos[at.photo], 0, 0, w, tall);
      // The title grows and thins as it comes forward.
      g.save();
      g.translate(w / 2, tall / 2);
      g.scale(1 + .25 * at.push * at.push, 1 + .25 * at.push * at.push);
      g.translate(-w / 2, -tall / 2);
      wornTitle(g, w, 0, tall, 1 - .6 * at.push, settings);
      g.restore();
    } else {
      const kick = Math.max(0, 1 - at.since / .14);
      picture(g, photos[at.photo], 0, 0, w, tall, 1.02 + at.since * .08 + .06 * kick * kick, settings);
    }
  });
  if (at.mono) {
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#888';
    ctx.fillRect(0, y, W, h);
    ctx.globalCompositeOperation = 'source-over';
  }

  grade(ctx, W, y, h, at.phase === 'credits' ? undefined : 'rgba(255,150,40,.25)');
  // Lift the shadows towards green, as old film does.
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'rgba(0,38,34,.55)';
  ctx.fillRect(0, y, W, h);
  ctx.globalCompositeOperation = 'source-over';
  // A red light leaking in from one bottom corner, then the other.
  const lx = at.shot % 4 < 2 ? 0 : W;
  const leak = ctx.createRadialGradient(lx, y + h, 0, lx, y + h, W * .8);
  const strength = .5 + .35 * (at.push ?? 0);
  leak.addColorStop(0, `rgba(190,30,10,${strength})`);
  leak.addColorStop(1, 'rgba(190,30,10,0)');
  ctx.fillStyle = leak;
  ctx.fillRect(0, y, W, h);
  // Sparks drifting past the title, dust everywhere else.
  const still = at.phase !== 'title', step = Math.floor(time * 12), count = still ? 14 : 70;
  ctx.fillStyle = 'rgba(255,240,210,.6)';
  for (let i = 0; i < count; i++) {
    const long = W * .002 + random(i + 3) * W * (still ? .003 : .012);
    const px = still ? random(i * 13 + step) : (random(i * 13) + time * (random(i + 5) - .5) * .12 + 1) % 1;
    const py = still ? random(i * 29 + step) : (random(i * 29) - time * (.02 + random(i + 9) * .08) + 10) % 1;
    ctx.fillRect(px * W, y + py * h, W * .002 + random(i) * W * .002, long);
  }
  // The odd scratch running down the film.
  if (random(step + 41) > .7) {
    ctx.fillStyle = 'rgba(255,245,225,.22)';
    ctx.fillRect(random(step + 17) * W, y, Math.max(1, W * .0015), h);
  }

  if (at.phase === 'credits') {
    // Darken the side the credits run up, so they stay readable.
    const side = ctx.createLinearGradient(W * .55, 0, W * .8, 0);
    side.addColorStop(0, 'rgba(0,0,0,0)');
    side.addColorStop(1, 'rgba(0,0,0,.66)');
    ctx.fillStyle = side;
    ctx.fillRect(0, y, W, h);
    endRoll(ctx, W, y, h, at.scroll, settings);
  }
  if (at.flash) {
    ctx.fillStyle = `rgba(255,232,190,${at.flash * at.flash * .9})`;
    ctx.fillRect(0, y, W, h);
  }
  if (at.fade) {
    ctx.fillStyle = `rgba(0,0,0,${at.fade})`;
    ctx.fillRect(0, y, W, h);
  }
  ctx.restore();
}

// Where the prints of the pile land: centre as shares of the frame, and tilt in degrees.
const PILE_SPOTS = [
  [.34, .35, -12], [.8, .66, 17], [.31, .75, -10], [.74, .09, 18], [.69, .83, 5], [.12, .41, -8], [.87, .45, 10], [.14, .2, 7],
  [.17, .88, -12], [.5, .14, 14], [.84, .87, 8], [.62, .41, 9], [.32, .53, -14], [.13, .7, 12], [.66, .24, -7], [.85, .27, 12],
  [.57, .68, 8], [.08, .06, -10], [.48, .56, -4], [.19, .57, -6], [.47, .91, 3], [.93, .08, -15], [.35, .08, 5], [.52, .31, -6],
];
const SCRIPT = '"Segoe Script", "Snell Roundhand", "Dancing Script", cursive';
const TINTS = {
  white: ['screen', 'rgba(255,255,225,.45)'], red: ['multiply', '#ff3030'], blue: ['multiply', '#5590ff'],
  pink: ['multiply', '#ff50c8'], dark: ['source-over', 'rgba(0,0,0,.72)'],
};
let wipeSheet; // kept between frames

// The words in the middle of the pile: a big olive shadow with a script or a serif over it.
function pileWords(ctx, W, H, words, settings) {
  const lines = settings.wrapWords.split('\n').map(line => line.trim());
  const line = (lines[words.screen] ?? '').split(/\s+/).filter(Boolean), middle = H * .5;
  const worded = (text, x, y, size, font, color, role, max = W * .9) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${size}px ${face(font)}`;
    const wide = ctx.measureText(text).width;
    if (wide > max) ctx.font = `700 ${size *= max / wide}px ${face(font)}`;
    put(ctx, text, x, y, size, { color, role });
  };
  const ghost = (text, y, size) => {
    ctx.save();
    ctx.globalAlpha *= .62;
    ctx.shadowColor = 'transparent'; // a shadow would run the letters together
    worded(text, W / 2, y, size, FONTS.tall[1], '#7d8238', 'highlight');
    ctx.restore();
  };
  const serif = FONTS.serif[1], yellow = '#f2f27a';
  ctx.save();
  ctx.globalAlpha = clampUnit(words.age / .2);
  shadow(ctx, W * .012, 'rgba(0,0,0,.6)');
  if (words.screen === 0) {
    const [first = '', ...rest] = line;
    ghost(first.toUpperCase(), middle - H * .005, W * .17);
    worded(first.toLowerCase(), W / 2, middle, W * .11, SCRIPT, '#fff', 'fixed');
    rest.slice(0, words.shown - 1).forEach((word, i) => {
      worded(word, W * (rest.length > 1 ? .5 + (i - (rest.length - 1) / 2) * .17 : .5), middle + H * .04, W * .055, serif, yellow, 'text', W * .3);
    });
  } else if (words.screen === 1) {
    ghost(words.year, middle, W * .24);
    worded(words.year, W / 2, middle, W * .15, serif, yellow, 'text');
    if (words.shown > 1) worded(line.join(' '), W / 2, middle + H * .04, W * .08, SCRIPT, '#fff', 'fixed');
  } else if (words.screen === 2) {
    const small = line.slice(0, -1).slice(0, words.shown).join(' '), last = line.at(-1) ?? '';
    worded(small, W / 2, middle - H * .06, W * .065, serif, yellow, 'text');
    if (words.big) {
      ghost(last.toUpperCase(), middle, W * .2);
      worded(last.toLowerCase(), W / 2, middle + H * .008, W * .12, SCRIPT, '#fff', 'fixed');
    }
  } else if (words.age > 0) {
    const all = line.join(' ');
    ghost(all.toUpperCase(), middle, W * .2);
    worded(all.toLowerCase(), W / 2, middle, W * .13, SCRIPT, '#fff', 'fixed');
  }
  ctx.restore();
}

function finale(ctx, W, H, time, photos, settings) {
  const at = finaleAt(time, photos.length, settings);
  if (at.wipe < 1) {
    const w = W * .37, h = w * 1.34;
    for (const card of at.cards) {
      const [x, y, angle] = PILE_SPOTS[card.slot], here = clampUnit(card.age / .17), pop = 1 + .09 * (1 - here);
      ctx.save();
      ctx.globalAlpha = here;
      ctx.translate(W * x, H * y);
      ctx.rotate(angle * Math.PI / 180);
      ctx.scale(pop, pop);
      shadow(ctx, W * .018, 'rgba(0,0,0,.5)');
      ctx.fillStyle = '#000';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.shadowColor = 'transparent';
      cover(ctx, photos[card.photo], -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    if (at.words) pileWords(ctx, W, H, at.words, settings);
  }
  if (at.phase === 'pile') return;

  const shot = g => {
    picture(g, photos[at.photo], 0, 0, W, H, 1.02 + at.since * .06, settings);
    if (at.tint) {
      const [blend, colour] = TINTS[at.tint];
      g.globalCompositeOperation = blend;
      g.fillStyle = colour;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    }
  };
  if (at.wipe < 1) {
    // The first full shot comes down over the pile behind a soft edge.
    wipeSheet ??= document.createElement('canvas');
    if (wipeSheet.width !== W || wipeSheet.height !== H) { wipeSheet.width = W; wipeSheet.height = H; }
    const g = wipeSheet.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    shot(g);
    const edge = at.wipe * H * 1.3, feather = H * .15;
    const mask = g.createLinearGradient(0, edge - feather * 2, 0, edge);
    mask.addColorStop(0, '#000');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = mask;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    ctx.drawImage(wipeSheet, 0, 0);
  } else shot(ctx);
  const black = Math.max(at.dip, at.fade);
  if (black) {
    ctx.fillStyle = `rgba(0,0,0,${black})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// A plane seen from above, nose to the left, one unit long.
function planeShape(g, x, y, long) {
  const half = [[-.5, 0], [-.44, -.045], [-.14, -.06], [.08, -.53], [.17, -.53], [.09, -.06], [.31, -.05], [.43, -.22], [.5, -.21], [.46, -.045], [.5, 0]];
  const outline = [...half, ...half.slice(1, -1).reverse().map(([a, b]) => [a, -b])];
  g.beginPath();
  outline.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * long, y + b * long));
  g.closePath();
  g.fill();
  // Engines under the wings.
  for (const side of [-1, 1]) for (const [a, b] of [[-.07, .2], [-.01, .36]]) g.fillRect(x + a * long, y + side * b * long - long * .022, long * .11, long * .044);
}

let flightMask, flightWindow; // kept between frames

// Everything solid in the opening is a window onto one photo; the rest is nearly black.
function flightOpening(ctx, W, y, h, at, photo, settings) {
  flightMask ??= document.createElement('canvas');
  flightWindow ??= document.createElement('canvas');
  for (const canvas of [flightMask, flightWindow]) if (canvas.width !== W || canvas.height !== h) { canvas.width = W; canvas.height = h; }
  const mask = flightMask.getContext('2d'), tall = h > W;
  mask.clearRect(0, 0, W, h);
  mask.fillStyle = '#fff';
  mask.textBaseline = 'middle';
  const set = size => { mask.font = `800 ${size}px ${face(FONTS.tall[1])}`; };
  // Words and their sizes are worked out here so the rim can trace the same shapes.
  const drawn = [];
  const writeAt = (text, x, size, squeeze = 1) => {
    set(size);
    mask.save();
    mask.translate(x, h / 2);
    mask.scale(squeeze, 1.15);
    mask.textAlign = 'center';
    mask.fillText(text, 0, 0);
    mask.restore();
    drawn.push({ text, x, size, squeeze });
  };
  const fitted = (text, size, max) => {
    set(size);
    const wide = mask.measureText(text).width || 1;
    return wide > max ? size * max / wide : size;
  };

  if (at.word !== null) {
    const word = (settings.hook.split(/\s+/).filter(Boolean)[at.word] ?? '').toUpperCase();
    if (at.squash < 1) writeAt(word, W / 2, fitted(word, W * (tall ? .24 : .17), W * .8), 1 - at.squash);
  }
  if (at.plane !== null && at.plane !== undefined) planeShape(mask, W * at.plane, h / 2, W * (tall ? .56 : .37));

  if (at.title) {
    const title = `${settings.year} ${settings.recapWord}`.trim().toUpperCase();
    const size = fitted(title, W * .2, W * (tall ? .84 : .69));
    set(size);
    const wide = mask.measureText(title).width, left = (W - wide) / 2 + at.shift * W;
    // The camera heads for the upright of the first letter after the year.
    const into = left + mask.measureText(`${settings.year} `).width + size * .09;
    mask.save();
    mask.translate(into, h / 2);
    mask.scale(at.zoom, at.zoom);
    mask.translate(-into, -h / 2);
    writeAt(title, left + wide / 2, size);
    mask.restore();
    if (at.zoom > 1) drawn.pop(); // no rim once the camera is moving
  }

  const g = flightWindow.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, W, h);
  cover(g, photo, 0, 0, W, h);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(flightMask, 0, 0);
  g.globalCompositeOperation = 'source-over';
  if (picked()) for (const { text, x, size, squeeze } of drawn) {
    // A rim in the visitor's text colour.
    g.save();
    g.font = `800 ${size}px ${face(FONTS.tall[1])}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.translate(x, h / 2);
    g.scale(squeeze, 1.15);
    g.strokeStyle = picked();
    g.lineWidth = size * .04;
    g.strokeText(text, 0, 0);
    g.restore();
  }
  ctx.fillStyle = '#050106';
  ctx.fillRect(0, y, W, h);
  ctx.drawImage(flightWindow, 0, y);
  if (at.whole) {
    ctx.globalAlpha = at.whole;
    cover(ctx, photo, 0, y, W, h);
    ctx.globalAlpha = 1;
  }
}

// The new photo taking over from the old one. `turn` runs from 0 to 1.
function changeover(ctx, W, y, h, at, photos, settings) {
  const size = 1.02 + at.since * .07, left = 1 - at.turn, rest = left ** 3, side = at.shot % 2 ? 1 : -1;
  const show = (g, photo, x, top, w, high, grow = 1) => picture(g, photo, x, top, w, high, size * grow, settings);
  const next = photos[at.photo];
  if (at.turn >= 1 || at.style === 'cut') {
    if (at.blur > .002) lens(ctx, W, y, h, { bend: 0, blur: at.blur, split: at.blur * .2 }, (g, w, high) => show(g, next, 0, 0, w, high));
    else show(ctx, next, 0, y, W, h);
  } else if (at.style === 'whip') {
    // Both slide sideways, trailing fainter copies of themselves.
    const gone = (1 - rest) * W * side;
    for (let k = 0; k < 4; k++) {
      const trail = side * k * W * .05 * rest;
      ctx.globalAlpha = k ? .28 : 1;
      show(ctx, photos[at.from], trail - gone, y, W, h);
      show(ctx, next, trail + side * W - gone, y, W, h);
    }
    ctx.globalAlpha = 1;
  } else if (at.style === 'zoom') {
    lens(ctx, W, y, h, { bend: 0, blur: .08 * rest, split: .012 * rest }, (g, w, high) => show(g, next, 0, 0, w, high, 1 + .45 * rest));
  } else if (at.style === 'spin') {
    lens(ctx, W, y, h, { bend: 0, blur: .035 * rest, split: .008 * rest }, (g, w, high) => {
      g.save();
      g.translate(w / 2, high / 2);
      g.rotate(side * rest * .3);
      g.scale(1 + .6 * rest, 1 + .6 * rest);
      g.translate(-w / 2, -high / 2);
      show(g, next, 0, 0, w, high);
      g.restore();
    });
  } else {
    // Colours split apart and bands of the picture jump sideways.
    lens(ctx, W, y, h, { bend: 0, blur: .004, split: .06 * rest }, (g, w, high) => {
      show(g, next, 0, 0, w, high);
      const frame = Math.floor(at.since * 30);
      for (let i = 0; i < 6; i++) {
        const top = random(i * 7 + frame) * high * .9, band = high * (.02 + random(i + 3) * .08);
        g.drawImage(g.canvas, 0, top, w, band, (random(i * 3 + frame) - .5) * w * .3 * rest, top, w, band);
      }
    });
  }
}

function flight(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = flightAt(time, photos.length, settings), photo = photos[at.photo];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  if (at.phase === 'window') flightOpening(ctx, W, y, h, at, photo, settings);
  else {
    changeover(ctx, W, y, h, at, photos, settings);
    // Teal shadows and warm light, as the reel is coloured.
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(255,150,60,.35)';
    ctx.fillRect(0, y, W, h);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(0,30,40,.4)';
    ctx.fillRect(0, y, W, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (at.flash) {
    ctx.fillStyle = `rgba(240,238,225,${at.flash})`;
    ctx.fillRect(0, y, W, h);
  }
  if (at.fade) {
    ctx.fillStyle = `rgba(0,0,0,${at.fade})`;
    ctx.fillRect(0, y, W, h);
  }
  ctx.restore();
}

// Headlines for the clippings; the marked words are the year and its recap.
const CLIPPINGS = [
  { font: FONTS.tall[1], before: 'a long look at the ', after: ' of big days', second: 'and small ones',
    body: ['friends say this * was long overdue, with', 'late nights, early trains and one very good', 'summer all expected to make the front page.'] },
  { font: FONTS.serif[1], before: '', after: ' overview', second: 'what we did instead of sleeping',
    body: ['the * includes a full report on every', 'trip that started as a joke, every plan that', 'changed, and the photos nobody posed for.'] },
  { font: FONT, before: 'inside the ', after: ' of our people', second: 'exclusive pictures',
    body: ['sources close to the group chat confirm the', '* has everything: birthdays, road', 'snacks and at least one unexplained hat.'] },
  { font: FONTS.modern[1], before: 'why your ', after: ' matters', second: 'experts agree, mostly',
    body: ['in this *, analysts believe the', 'quiet days will be remembered just as long', 'as the loud ones. readers are advised to call.'] },
  { font: FONTS.serif[1], before: 'breaking: ', after: ' is out', second: 'read all about it',
    body: ['the long awaited * landed today.', 'witnesses describe it as "a lot", "very us"', 'and "better than the last one".'] },
];

function clipping(g, w, h, page, settings) {
  const paper = CLIPPINGS[page * 3 % CLIPPINGS.length], tall = h > w;
  g.fillStyle = '#e9e8e2';
  g.fillRect(0, 0, w, h);
  g.lineCap = 'round';
  // Creases in the paper: a shadow with a light edge beside it.
  for (let i = 0; i < 16; i++) {
    const x = random(i) * w, y = random(i + 40) * h, run = (random(i + 80) - .5) * w * .7, rise = (random(i + 120) - .7) * h * .5;
    for (const [shift, colour] of [[0, 'rgba(90,86,70,.18)'], [w * .006, 'rgba(255,255,255,.6)']]) {
      g.strokeStyle = colour;
      g.lineWidth = w * .005;
      g.beginPath();
      g.moveTo(x + shift, y);
      g.lineTo(x + run * .45 + shift * 2, y + rise * .55);
      g.lineTo(x + run + shift, y + rise);
      g.stroke();
    }
  }
  const phrase = `${settings.year} ${settings.recapWord}`.trim().toUpperCase();
  const [ink, mark] = boxed('#17171a', '#e3e35a'), grey = inked('#4a4a4e'), mid = w / 2, line = h * .45;
  let size = w * (tall ? .078 : .052);
  const set = (part, weight = 800) => { g.font = `${weight} ${part}px ${face(paper.font)}`; };
  set(size);
  const wide = g.measureText(phrase).width || 1;
  if (wide > w * .6) size *= w * .6 / wide;
  set(size);
  const half = Math.min(wide, w * .6) / 2, pad = size * .22;
  g.textBaseline = 'middle';
  g.fillStyle = mark;
  g.fillRect(mid - half - pad, line - size * .72, (half + pad) * 2, size * 1.44);
  g.textAlign = 'center';
  g.fillStyle = ink;
  g.fillText(phrase, mid, line);
  g.fillStyle = inked('#17171a');
  g.textAlign = 'right';
  g.fillText(paper.before, mid - half - pad * 2, line);
  g.textAlign = 'left';
  g.fillText(paper.after, mid + half + pad * 2, line);
  const left = w * (tall ? .05 : .16);
  g.fillText(paper.second, left, line + size * 1.3);
  g.fillStyle = grey;
  set(size * .55, 700);
  g.fillText('news / this year / home', left, line - size * 1.9);
  set(size * .72, 500);
  paper.body.forEach((text, i) => g.fillText(text.replace('*', phrase), left, line + size * (2.9 + i * 1.05)));
}

// The year `on` years after the one typed, when it is a number.
const yearAfter = (year, on) => (/^\d+$/.test(year) ? String(Number(year) + on) : year);

function wordScreen(ctx, W, y, h, at, settings) {
  ctx.fillStyle = at.white ? '#fff' : '#000';
  ctx.fillRect(0, y, W, h);
  if (!at.word) return;
  const lines = [settings[at.word], at.year === null ? '' : yearAfter(settings.year, at.year)].filter(Boolean);
  const tall = h > W, size = W * (tall ? .085 : .056), stretch = 1.35;
  ctx.save();
  ctx.translate(W / 2, y + h / 2);
  ctx.scale(stretch, 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((text, i) => {
    ctx.font = `900 ${size}px ${face('"Arial Black", "Segoe UI Black", sans-serif')}`;
    put(ctx, text.toUpperCase(), 0, (i - (lines.length - 1) / 2) * size * 1.2, size, { color: at.white ? '#000' : '#fff', max: W * .8 / stretch });
  });
  ctx.restore();
}

// Credits climbing until their last line is near the top (on a tall frame, near the foot).
function creditRoll(ctx, W, y, h, roll, settings) {
  const lines = settings.scrollCredits.replaceAll('{year}', settings.year).split('\n');
  const tall = h > W, size = W * (tall ? .032 : .0175), gap = size * 1.3;
  const from = y + h, to = y + h * (tall ? .84 : .07), top = from - roll * (from - to + (lines.length - 1) * gap);
  ctx.save();
  shadow(ctx, W * .006, 'rgba(0,0,0,.8)');
  lines.forEach((text, i) => {
    const at = top + i * gap;
    if (at < y - gap || at > y + h + gap) return;
    ctx.globalAlpha = tall ? clampUnit((at - y - h * .54) / (h * .12)) : 1;
    write(ctx, text, W * (tall ? .5 : .815), at, size, W * (tall ? .86 : .35), { weight: 700 });
  });
  ctx.restore();
}

function frontpage(ctx, W, H, time, photos, settings) {
  const h = Math.min(H, Math.round(W * settings.frame)), y = Math.round((H - h) / 2);
  const at = frontPageAt(time, photos.length, settings), tall = h > W;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, h);
  ctx.clip();
  if (at.phase === 'news') {
    // Sharp in the middle, smeared towards the edges.
    lens(ctx, W, y, h, { bend: 0, blur: .008, split: 0 }, (g, w, high) => clipping(g, w, high, at.page, settings));
  } else if (at.phase === 'words') wordScreen(ctx, W, y, h, at, settings);
  else {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, y, W, h);
    const wide = tall ? W : W * FRONT_PHOTO, high = tall ? h * FRONT_PHOTO : h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, wide, high);
    ctx.clip();
    picture(ctx, photos[at.photo], 0, y, wide, high, 1.02 + at.since * .05, settings);
    ctx.restore();
    // The picture sinks into black where the credits run.
    const shade = tall ? ctx.createLinearGradient(0, y + h * .5, 0, y + h * FRONT_PHOTO) : ctx.createLinearGradient(W * .5, 0, W * FRONT_PHOTO, 0);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, '#000');
    ctx.fillStyle = shade;
    if (tall) ctx.fillRect(0, y + h * .5, W, h * .5);
    else ctx.fillRect(W * .5, y, W * .5, h);
    if (at.roll) creditRoll(ctx, W, y, h, at.roll, settings);
    if (at.fade) {
      ctx.fillStyle = `rgba(0,0,0,${at.fade})`;
      ctx.fillRect(0, y, W, h);
    }
  }
  ctx.restore();
}

const TEMPLATES = { beat, polaroid, magazine, remember, goodbye, theend, rewind, wordcut, collage, bigyear, chapter, finale, flight, frontpage };

export function drawFrame(ctx, W, H, time, photos, settings) {
  useStyle(settings.styles?.[settings.template]);
  settings = timed(photos, settings);
  const draw = FORMATS[settings.template] ? drawFormat : TEMPLATES[settings.template];
  if (!draw || !photos.length) return drawZoom(ctx, W, H, time, photos, settings);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low'; // the copies are already smooth and close to the right size
  // Black behind everything: a wide picture leaves bars that must not keep the last frame.
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  draw(ctx, W, H, time, photos, settings);
  ctx.restore();
}
