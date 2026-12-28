// Draws a frame of whichever template is picked. Preview and export both use this.

import { beatAt, bigYearAt, cardsAt, collageAt, goodbyeAt, pageAt, rememberAt, rewindAt, settleBeat, theEndAt, timed, wordCutAt } from './timelines.js';
import { drawFrame as drawZoom } from './render.js';
import { FONT, clampUnit, cover, grade, grain, headline, picture, random, shadow, soft, whole, write } from './brush.js';
import { drawFormat } from './viral.js';
import { FORMATS } from './formats.js';
import { containBox } from './motion.js';
import { face, moved, picked, put, useStyle } from './style.js';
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

  const NARROW = .75, TALL = 1.6, letters = [...settings.year], mask = yearMask.getContext('2d');
  mask.clearRect(0, 0, W, h);
  mask.font = `800 100px ${face(FONT)}`;
  const hundred = mask.measureText(settings.year).width || 1;
  const size = Math.min(100 * W * .9 / (hundred * NARROW), h * .72 / (TALL * .74));
  mask.font = `800 ${size}px ${face(FONT)}`;
  mask.textBaseline = 'middle';
  mask.textAlign = 'left';
  mask.fillStyle = '#fff';
  const wide = mask.measureText(settings.year).width * NARROW, tall = size * TALL * .82;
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

const TEMPLATES = { beat, polaroid, magazine, remember, goodbye, theend, rewind, wordcut, collage, bigyear };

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
