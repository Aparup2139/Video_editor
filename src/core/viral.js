// How each viral format looks. The shots and their timing come from formats.js.

import { containBox } from './motion.js';
import { FONT, clampUnit, cover, grade, grain, picture, random, shadow, soft, write } from './brush.js';
import { shotAt } from './formats.js';
import { boxed, face, inked, lit, moved, put, readable } from './style.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const HAND = '"Segoe Print", "Bradley Hand", "Segoe Script", cursive';
const MONO = 'ui-monospace, Menlo, "Courier New", monospace';
const WIDE = '"Host Grotesk", Inter, sans-serif';
const RED = '#e5262b', GREEN = '#17a34a', YELLOW = '#ffd83d', INK = '#111318';

/* ---------- movement ---------- */

const out = p => 1 - (1 - clampUnit(p)) ** 3;
const smooth = p => { p = clampUnit(p); return p * p * (3 - 2 * p); };
// Grows past its size, then settles.
const spring = p => { p = clampUnit(p) - 1; return Math.max(0, 1 + 2.7 * p ** 3 + 1.7 * p ** 2); };
const kick = (since, size = .1) => { const k = Math.max(0, 1 - since / .16); return size * k * k; };

/* ---------- text ---------- */

function wrap(ctx, text, max) {
  const lines = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(longer).width > max) { lines.push(line); line = word; } else line = longer;
    }
    lines.push(line);
  }
  return lines;
}

// Wrapped text around `y`, made smaller until it fits. `look` is plain, label (a box behind each
// line) or outline. Returns the size and height it came out at.
function say(ctx, text, x, y, size, max, { rows = 3, weight = 700, color = '#fff', back = '#fff', font = FONT, align = 'center', from = 'middle', look = 'plain', italic = false, leading = 1.22, role = 'text' } = {}) {
  if (!text) return { size, height: 0, lines: [] };
  if (look === 'label') {
    if (role !== 'fixed') [color, back] = boxed(color, back);
    role = 'fixed';
  }
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  let lines;
  for (let i = 0; i < 24; i++) {
    ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${face(font)}`;
    lines = wrap(ctx, text, max);
    if (lines.length <= rows && lines.every(line => ctx.measureText(line).width <= max)) break;
    size *= .93;
  }
  const gap = size * (look === 'label' ? 1.42 : leading), height = gap * lines.length;
  const top = y - (from === 'middle' ? height / 2 : from === 'bottom' ? height : 0) + gap / 2;
  if (look === 'label') {
    ctx.fillStyle = back;
    lines.forEach((line, i) => {
      const w = ctx.measureText(line).width + size * .9;
      ctx.beginPath();
      ctx.roundRect(align === 'left' ? x - size * .45 : x - w / 2, top + i * gap - gap / 2 - size * .02, w, gap + size * .04, size * .26);
      ctx.fill();
    });
    ctx.shadowColor = 'transparent';
  }
  lines.forEach((line, i) => put(ctx, line, x, top + i * gap, size, { color, role, outline: look === 'outline' }));
  ctx.restore();
  return { size, height, lines };
}

// The look of a caption typed inside Instagram: black on white boxes.
const tag = (ctx, W, text, y, options = {}) => say(ctx, text, W / 2, y, W * .056, W * .8, { look: 'label', color: INK, weight: 600, ...options });

// Words that light up one after another as they are said.
function karaoke(ctx, W, text, y, u, { size = W * .078 } = {}) {
  const words = text.split(/\s+/).filter(Boolean), now = Math.min(words.length - 1, Math.floor(u * 1.25 * words.length));
  // A few words at a time.
  const group = Math.floor(now / 3) * 3, shown = words.slice(group, group + 3);
  ctx.save();
  ctx.font = `700 ${size}px ${face(FONT)}`;
  const space = size * .28;
  let wide = shown.reduce((sum, word) => sum + ctx.measureText(word).width, space * (shown.length - 1));
  if (wide > W * .88) { size *= W * .88 / wide; wide = W * .88; ctx.font = `700 ${size}px ${face(FONT)}`; }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let x = (W - wide) / 2;
  shown.forEach((word, i) => {
    const spoken = group + i === now;
    put(ctx, word, x, y, size, { color: spoken ? YELLOW : '#fff', role: spoken ? 'highlight' : 'text', outline: true });
    x += ctx.measureText(word).width + space;
  });
  ctx.restore();
}

/* ---------- pieces ---------- */

function fill(ctx, W, H, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
}

function box(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

// Draw around a point, scaled and turned.
function at(ctx, x, y, scale, angle, draw) {
  if (scale <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  draw();
  ctx.restore();
}

// A photo cropped into a rounded box.
function framed(ctx, photo, x, y, w, h, r, size = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  cover(ctx, photo, x, y, w, h, size);
  ctx.restore();
}

// A print with a white border, centred on 0, 0, in the photo's own shape.
function card(ctx, photo, wide, tall, { border = .035, paper = '#fff', foot = 0 } = {}) {
  const [w, h] = containBox(photo.w, photo.h, wide, tall), edge = wide * border;
  ctx.save();
  shadow(ctx, wide * .06, 'rgba(0,0,0,.45)');
  ctx.fillStyle = paper;
  ctx.fillRect(-w / 2 - edge, -h / 2 - edge, w + edge * 2, h + edge * 2 + foot);
  ctx.restore();
  cover(ctx, photo, -w / 2, -h / 2, w, h);
  return [w, h];
}

function shade(ctx, W, H, top, bottom) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgba(0,0,0,${top})`);
  g.addColorStop(.34, 'rgba(0,0,0,0)');
  g.addColorStop(.6, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${bottom})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// Takes the colour out of everything drawn so far in the box.
function drain(ctx, x, y, w, h, amount = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'saturation';
  ctx.globalAlpha = amount;
  ctx.fillStyle = '#808080';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function mark(ctx, x, y, r, good) {
  ctx.save();
  shadow(ctx, r * .5);
  ctx.fillStyle = good ? GREEN : RED;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = r * .24;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  if (good) { ctx.moveTo(x - r * .42, y + r * .04); ctx.lineTo(x - r * .1, y + r * .36); ctx.lineTo(x + r * .46, y - r * .32); }
  else { ctx.moveTo(x - r * .36, y - r * .36); ctx.lineTo(x + r * .36, y + r * .36); ctx.moveTo(x + r * .36, y - r * .36); ctx.lineTo(x - r * .36, y + r * .36); }
  ctx.stroke();
  ctx.restore();
}

function flash(ctx, W, H, since, strength = .7) {
  const a = strength * Math.max(0, 1 - since / .15);
  if (a) fill(ctx, W, H, `rgba(255,255,255,${a})`);
}

// Money in the same style as the prices typed: "$12", "12 €", "₹40".
function total(prices) {
  const sum = prices.reduce((all, price) => all + (Number(price.replace(/[^\d.]/g, '')) || 0), 0);
  const [before = '', after = ''] = (prices.find(price => /\d/.test(price)) ?? '').split(/[\d.,]+/);
  return `${before}${sum % 1 ? sum.toFixed(2) : sum.toLocaleString('en')}${after}`;
}
const pair = line => { const [a, ...b] = line.split('|'); return [a.trim(), b.join('|').trim()]; };

// The picture nudged by a shaky hand. The soft copy behind it keeps the edges from showing black.
function shaken(ctx, W, H, photo, dx, dy, size, settings) {
  soft(ctx, photo, 0, 0, W, H, 'rgba(0,0,0,.45)');
  ctx.save();
  ctx.translate(dx, dy);
  picture(ctx, photo, 0, 0, W, H, size, settings);
  ctx.restore();
}

/* ---------- the formats ---------- */

function pov(ctx, W, H, s, photos, settings) {
  // Creeps in, then snaps closer for the reaction.
  const snap = s.u > .62 ? .22 * out((s.u - .62) / .06) : 0;
  picture(ctx, photos[s.photo], 0, 0, W, H, 1.03 + s.u * .08 + snap, settings);
  tag(ctx, W, s.words.head, moved(H * .19, H));
  if (s.text) say(ctx, s.text, W / 2, moved(H * .77, H), W * .052, W * .8, { look: 'outline', weight: 600, rows: 2 });
}

function skit(ctx, W, H, s, photos, settings) {
  const people = [...new Set(s.shots.map(shot => shot.who).filter(Boolean))];
  const side = Math.max(0, people.indexOf(s.who)) % 2, color = side ? '#7c3aed' : '#0a6dce';
  picture(ctx, photos[s.photo], 0, 0, W, H, 1.04 + kick(s.since) + s.u * .03, settings);
  shade(ctx, W, H, .35, .55);
  tag(ctx, W, s.words.head, moved(H * .16, H), { rows: 2 });
  if (!s.text) return;
  // A speech bubble that swaps sides with the speaker.
  const size = W * .056, max = W * .62;
  const middle = side ? W * .56 : W * .44;
  at(ctx, middle, moved(H * .75, H, .2, .84), spring(s.since / .28), 0, () => {
    ctx.save();
    ctx.globalAlpha = 0;
    const { height } = say(ctx, s.text, 0, 0, size, max, { weight: 600, rows: 4 });
    ctx.restore();
    const tall = height + W * .08, wide = W * .74;
    box(ctx, -wide / 2, -tall / 2, wide, tall, W * .05, '#fff');
    ctx.beginPath();
    const x = side ? wide * .32 : -wide * .32;
    ctx.moveTo(x - W * .035, tall / 2 - 1);
    ctx.lineTo(x + (side ? W * .06 : -W * .06), tall / 2 + W * .065);
    ctx.lineTo(x + W * .035, tall / 2 - 1);
    ctx.fill();
    say(ctx, s.text, 0, 0, size, max, { weight: 600, rows: 4, color: INK });
    if (s.who) say(ctx, s.who, side ? wide / 2 - W * .12 : -wide / 2 + W * .12, -tall / 2, W * .042, W * .4, { look: 'label', back: color, rows: 1, role: 'fixed' });
  });
}

function headline(ctx, W, H, s, photos, settings) {
  const photo = photos[s.photo];
  if (s.paper) {
    // A front page spins in, as in old films.
    fill(ctx, W, H, '#1a1a1c');
    soft(ctx, photo, 0, 0, W, H, 'rgba(15,15,18,.72)');
    const p = out(s.since / .7);
    at(ctx, W / 2, H * .48, .05 + .95 * p + s.u * .03, (1 - p) * -9 - .035, () => {
      const w = W * .86, h = H * .68, x = -w / 2, y = -h / 2;
      shadow(ctx, W * .08, 'rgba(0,0,0,.7)');
      ctx.fillStyle = '#efe9dc';
      ctx.fillRect(x, y, w, h);
      ctx.shadowColor = 'transparent';
      write(ctx, 'The Daily Reel', 0, y + h * .065, W * .09, w * .9, { weight: 700, color: INK });
      ctx.fillStyle = INK;
      ctx.fillRect(x + w * .05, y + h * .112, w * .9, h * .004);
      say(ctx, 'SPECIAL EDITION   ·   PRICE: ONE SHARE', 0, y + h * .135, W * .024, w * .9, { role: 'fixed', weight: 600, color: INK, rows: 1, font: SERIF });
      ctx.fillRect(x + w * .05, y + h * .157, w * .9, h * .002);
      say(ctx, s.text.toUpperCase(), 0, y + h * .285, W * .078, w * .88, { color: INK, rows: 4, font: SERIF, leading: 1.08 });
      ctx.save();
      cover(ctx, photo, x + w * .06, y + h * .42, w * .88, h * .36);
      drain(ctx, x + w * .06, y + h * .42, w * .88, h * .36);
      ctx.restore();
      // Columns of print too small to read.
      ctx.fillStyle = 'rgba(17,19,24,.55)';
      for (let column = 0; column < 3; column++) for (let row = 0; row < 9; row++) {
        ctx.fillRect(x + w * (.06 + column * .3), y + h * (.81 + row * .017), w * (row === 8 ? .16 : .25 + random(row + column * 9) * .03), h * .006);
      }
    });
    return;
  }
  picture(ctx, photo, 0, 0, W, H, 1.02 + kick(s.since) + s.u * .05, settings);
  shade(ctx, W, H, .3, .5);
  // The lower third of a news programme.
  const slide = (1 - out(s.since / .35)) * -W, y = moved(H * .7, H, .24, .76), band = lit(RED);
  const blink = Math.floor(s.time * 2) % 2;
  box(ctx, W * .06, H * .13, W * .2, W * .085, W * .015, RED);
  ctx.fillStyle = blink ? '#fff' : 'rgba(255,255,255,.35)';
  ctx.beginPath();
  ctx.arc(W * .1, H * .13 + W * .0425, W * .013, 0, 7);
  ctx.fill();
  write(ctx, 'LIVE', W * .18, H * .13 + W * .045, W * .046, W * .12, { weight: 700, role: 'fixed' });
  ctx.fillStyle = band;
  ctx.fillRect(slide, y, W * .5, W * .085);
  write(ctx, (s.who || 'Breaking news').toUpperCase(), slide + W * .06, y + W * .044, W * .042, W * .4, { weight: 700, align: 'left', role: 'fixed', color: band === RED ? '#fff' : readable(band) });
  ctx.fillStyle = '#fff';
  ctx.fillRect(slide, y + W * .085, W, W * .2);
  say(ctx, s.text, slide + W * .06, y + W * .187, W * .06, W * .88, { color: INK, align: 'left', rows: 2 });
  ctx.fillStyle = INK;
  ctx.fillRect(slide, y + W * .285, W, W * .066);
  // The ticker never stops, not even at a cut.
  ctx.save();
  ctx.beginPath();
  ctx.rect(slide, y + W * .285, W, W * .066);
  ctx.clip();
  ctx.font = `600 ${W * .034}px ${face(FONT)}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = YELLOW;
  const ticker = `${s.words.head}   •   `, step = ctx.measureText(ticker).width || W;
  for (let x = -(s.time * W * .16) % step; x < W; x += step) ctx.fillText(ticker, x, y + W * .319);
  ctx.restore();
}

function series(ctx, W, H, s, photos) {
  const photo = photos[s.photo], day = s.closing ? s.shots.length : s.line + 1;
  soft(ctx, photo, 0, 0, W, H, 'rgba(8,10,20,.72)');
  // The frame never moves, so only the day and the photo seem to change.
  const x = W * .08, y = H * .3, w = W * .84, h = H * .44;
  shadow(ctx, W * .06, 'rgba(0,0,0,.6)');
  box(ctx, x, y, w, h, W * .05, '#000');
  ctx.shadowColor = 'transparent';
  framed(ctx, photo, x, y, w, h, W * .05, 1.02 + kick(s.since) + s.u * .04);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, H * .1, W, H * .115);
  ctx.clip();
  // The number rolls over like a counter.
  const roll = 1 - out(s.since / .3), mid = H * .16, size = W * .2;
  write(ctx, 'DAY', W * .08, mid, size, W * .5, { weight: 700, align: 'left', color: '#fff' });
  write(ctx, String(day), W * .92, mid + roll * H * .12, size, W * .36, { weight: 700, align: 'right', color: YELLOW, role: 'highlight' });
  if (roll && s.index) write(ctx, String(day - 1), W * .92, mid - (1 - roll) * H * .12, size, W * .36, { weight: 700, align: 'right', color: YELLOW, role: 'highlight' });
  ctx.restore();
  say(ctx, `of ${s.words.head}`, W * .08, H * .245, W * .046, W * .84, { weight: 400, align: 'left', rows: 2 });
  tag(ctx, W, s.text, y + h, { rows: 2 });
}

function beforeafter(ctx, W, H, s, photos, settings) {
  const photo = photos[s.photo];
  const chip = (text, color, y = moved(H * .19, H)) => say(ctx, text.toUpperCase(), W / 2, y, W * .07, W * .8, { look: 'label', back: color, rows: 1 });
  const dull = photo => {
    picture(ctx, photo, 0, 0, W, H, 1.04, settings);
    drain(ctx, 0, 0, W, H, .92);
    fill(ctx, W, H, 'rgba(40,52,66,.3)');
  };
  if (s.before) {
    dull(photo);
    chip('Before', '#4b5563');
    say(ctx, s.text, W / 2, moved(H * .75, H), W * .074, W * .84, { look: 'outline', rows: 3 });
    return;
  }
  if (!s.closing) {
    picture(ctx, photo, 0, 0, W, H, 1.04 + kick(s.since, .16), settings);
    // Colour comes back a step at a time.
    drain(ctx, 0, 0, W, H, .8 * (1 - s.index / s.shots.length));
    if (s.text) say(ctx, s.text, W / 2, moved(H * .77, H), W * .085, W * .84, { look: 'outline', rows: 1 });
    // How far along the change is.
    box(ctx, W * .2, H * .17, W * .6, W * .02, W * .01, 'rgba(255,255,255,.35)');
    box(ctx, W * .2, H * .17, W * .6 * (s.index - 1 + s.u) / Math.max(1, s.shots.length - 2), W * .02, W * .01, lit(YELLOW));
    return;
  }
  const wipe = smooth((s.since - .1) / .8), edge = W * wipe;
  if (wipe < 1) dull(photos[s.was]);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, edge, H);
  ctx.clip();
  picture(ctx, photo, 0, 0, W, H, 1.02 + s.u * .06, settings);
  ctx.restore();
  if (wipe > 0 && wipe < 1) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(edge - W * .006, 0, W * .012, H);
    ctx.beginPath();
    ctx.arc(edge, H / 2, W * .055, 0, 7);
    ctx.fill();
    write(ctx, '‹ ›', edge, H / 2, W * .06, W, { weight: 700, color: INK, role: 'fixed' });
  }
  if (wipe >= 1) at(ctx, W / 2, moved(H * .19, H), spring((s.since - .9) / .3), 0, () => {
    ctx.translate(-W / 2, 0);
    if (s.text) chip(s.text, GREEN, 0);
  });
}

function lesson(ctx, W, H, s, photos) {
  const photo = photos[s.photo];
  fill(ctx, W, H, '#fff6e0');
  framed(ctx, photo, W * .06, H * .07, W * .88, H * .33, W * .06, 1.02 + s.u * .05);
  say(ctx, s.words.head, W * .07, H * .425, W * .078, W * .86, { color: INK, align: 'left', from: 'top', rows: 2, font: WIDE, weight: 800, leading: 1.1 });
  const lines = s.words.lines, gap = Math.min(H * .1, H * .32 / Math.max(1, lines.length));
  lines.forEach((line, i) => {
    if (i >= s.shown) return;
    const p = i === s.shown - 1 && !s.closing ? out(s.since / .35) : 1, y = H * .57 + i * gap, x = W * .07 - (1 - p) * W * .3;
    ctx.save();
    ctx.globalAlpha = p;
    const now = i === s.shown - 1 && !s.closing;
    const dot = now ? lit('#f0532d') : INK;
    ctx.fillStyle = dot;
    ctx.beginPath();
    ctx.arc(x + W * .05, y, W * .046, 0, 7);
    ctx.fill();
    write(ctx, String(i + 1), x + W * .05, y + W * .002, W * .05, W * .08, { weight: 700, role: 'fixed', color: dot === '#f0532d' ? '#fff' : readable(dot) });
    say(ctx, line, x + W * .13, y, W * .052, W * .73, { color: INK, align: 'left', rows: 2, weight: 600, leading: 1.15 });
    ctx.restore();
  });
  if (s.closing && s.text) at(ctx, W / 2, H * .87, spring(s.since / .3), -.02, () => {
    say(ctx, s.text, 0, 0, W * .054, W * .8, { look: 'label', back: '#f0532d', rows: 1 });
  });
}

function versus(ctx, W, H, s, photos) {
  const decided = s.since > s.length * .55, turn = out((s.since - s.length * .55) / .3);
  [s.photo, s.other].forEach((index, side) => {
    const enter = (1 - out(s.since / .35)) * W * (side ? 1 : -1);
    const won = side === s.winner, grow = decided ? (won ? 1 : -1) * turn * .06 : 0;
    const middle = H * (.5 + (s.winner ? -grow : grow)), y = side ? middle : 0, h = side ? H - middle : middle;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, W, h);
    ctx.clip();
    ctx.translate(enter, 0);
    cover(ctx, photos[index], 0, y, W, h, 1.03 + s.u * .05);
    if (decided && !won) { drain(ctx, 0, y, W, h, turn); ctx.fillStyle = `rgba(0,0,0,${.45 * turn})`; ctx.fillRect(0, y, W, h); }
    if (s.sides[side]) say(ctx, s.sides[side], W / 2, side ? y + h - H * .16 : y + H * .17, W * .062, W * .82, { look: 'label', back: decided && won ? GREEN : '#fff', color: decided && won ? '#fff' : INK, rows: 2, role: decided && won ? 'fixed' : 'text' });
    ctx.restore();
    if (decided && won) mark(ctx, W * .87, y + h / 2, W * .075 * spring((s.since - s.length * .55) / .3), true);
  });
  const seam = H * (.5 + (decided ? turn * (s.winner ? -.06 : .06) : 0));
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, seam - W * .006, W, W * .012);
  at(ctx, W / 2, seam, spring((s.since - .2) / .3), -.06, () => {
    shadow(ctx, W * .04);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 0, W * .1, 0, 7);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    write(ctx, 'VS', 0, W * .004, W * .09, W * .16, { weight: 700, color: YELLOW, role: 'highlight' });
  });
  if (s.words.head) say(ctx, s.words.head, W / 2, H * .09, W * .05, W * .86, { look: 'label', back: INK, color: YELLOW, rows: 1 });
}

function stat(ctx, W, H, s, photos) {
  const photo = photos[s.photo];
  soft(ctx, photo, 0, 0, W, H, 'rgba(6,8,16,.82)');
  // The photo sits in a wide band below the number.
  const lift = (1 - out(s.since / .5)) * H * .1;
  framed(ctx, photo, W * .07, H * .54 + lift, W * .86, H * .3, W * .04, 1.02 + s.u * .06);
  if (s.closing) return void say(ctx, s.text, W / 2, H * .34, W * .11, W * .84, { rows: 4 });
  say(ctx, s.words.head, W * .07, H * .14, W * .046, W * .86, { align: 'left', weight: 600, rows: 1, color: 'rgba(255,255,255,.75)' });
  const p = out(s.since / 1.1), whole = Math.round(s.value * p);
  // Only the digits count: signs and units stay as typed.
  const figure = p >= 1 || !/\d/.test(s.figure) ? s.figure : s.figure.replace(/[\d.,]+/, whole.toLocaleString('en'));
  const shown = p >= 1 && /^\d{4,}$/.test(figure) ? Number(figure).toLocaleString('en') : figure;
  ctx.save();
  ctx.translate(W * .07, H * .29);
  ctx.scale(1 + kick(s.since - 1.1 > 0 ? s.since - 1.1 : 1, .08), 1);
  write(ctx, shown, 0, 0, W * .4, W * .86, { weight: 700, align: 'left', color: YELLOW, role: 'highlight' });
  ctx.restore();
  say(ctx, s.text, W * .07, H * .43, W * .085, W * .86, { align: 'left', rows: 2 });
}

function cliffhanger(ctx, W, H, s, photos, settings) {
  if (s.black) return fill(ctx, W, H, '#000');
  const photo = photos[s.photo];
  if (s.closing) {
    picture(ctx, photo, 0, 0, W, H, 1.02 + kick(s.since, .2) + s.u * .05, settings);
    flash(ctx, W, H, s.since);
    if (s.text) say(ctx, s.text, W / 2, moved(H * .77, H), W * .1, W * .84, { look: 'outline', rows: 2 });
    return;
  }
  // The smallest copy of the photo is already a blur; the sharp one fades up through it.
  const zoom = 1.5 - s.time * .03;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  soft(ctx, photo, -W / 2, -H / 2, W, H, 'rgba(0,0,0,0)');
  ctx.globalAlpha = .3 * (1 - s.hidden);
  cover(ctx, photo, -W / 2, -H / 2, W, H);
  ctx.restore();
  fill(ctx, W, H, 'rgba(0,0,0,.42)');
  at(ctx, W / 2, moved(H * .46, H, .2, .8), .94 + .06 * out(s.since / .3), 0, () => {
    ctx.globalAlpha = out(s.since / .25);
    say(ctx, s.text, 0, 0, W * .1, W * .8, { rows: 4, leading: 1.15 });
  });
}

function price(ctx, W, H, s, photos, settings) {
  picture(ctx, photos[s.photo], 0, 0, W, H, 1.02 + kick(s.since) + s.u * .05, settings);
  shade(ctx, W, H, .4, .5);
  if (s.closing) return void tag(ctx, W, s.text, moved(H * .75, H), { rows: 2 });
  tag(ctx, W, s.words.head, moved(H * .15, H), { rows: 1 });
  say(ctx, s.text, W / 2, moved(H * .15, H) + H * .08, W * .06, W * .84, { look: 'outline', rows: 2 });
  // The digits spin like a fruit machine and stop one by one.
  const letters = [...(s.price || '?')], stopAt = s.length * .6, wide = Math.min(W * .15, W * .72 / letters.length), tall = wide * 1.35;
  const done = s.since >= stopAt, swing = Math.sin(s.since * 3) * .025;
  at(ctx, W / 2, moved(H * .74, H, .4, .86), done ? 1 + kick(s.since - stopAt, .18) : out(s.since / .3), swing, () => {
    const w = wide * letters.length + W * .16;
    shadow(ctx, W * .05);
    box(ctx, -w / 2, -tall * .72, w, tall * 1.44, W * .04, done ? GREEN : '#fff');
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = done ? 'rgba(255,255,255,.45)' : '#d5d9e0';
    ctx.beginPath();
    ctx.arc(-w / 2 + W * .045, 0, W * .016, 0, 7);
    ctx.fill();
    letters.forEach((letter, i) => {
      const x = (i - (letters.length - 1) / 2) * wide + W * .02, stop = stopAt * (.6 + .4 * (i + 1) / letters.length);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - wide / 2, -tall / 2, wide, tall);
      ctx.clip();
      if (s.since >= stop || !/\d/.test(letter)) write(ctx, letter, x, 0, wide * 1.25, wide, { weight: 700, role: 'fixed', color: done ? '#fff' : INK });
      else {
        const spin = s.since * 16 + i * 3.7, turn = Math.floor(spin), slide = (spin % 1) * tall;
        for (const k of [0, 1]) write(ctx, String(Math.floor(random(turn - k + i * 31) * 10)), x, slide - k * tall, wide * 1.25, wide, { weight: 700, role: 'fixed', color: INK });
      }
      ctx.restore();
    });
  });
}

function waitfor(ctx, W, H, s, photos, settings) {
  const photo = photos[s.photo];
  if (!s.waiting) {
    picture(ctx, photo, 0, 0, W, H, 1.02 + kick(s.since, .2) + s.u * .05, settings);
    if (s.first) flash(ctx, W, H, s.since, .9);
    if (s.text) say(ctx, s.text, W / 2, moved(H * .77, H), W * .09, W * .84, { look: 'outline', rows: 2 });
    return;
  }
  // One slow push, with a shake that builds.
  const shake = smooth((s.u - .5) * 2) * W * .008, t = s.time * 31;
  shaken(ctx, W, H, photo, Math.sin(t) * shake, Math.cos(t * 1.3) * shake, 1.05 + s.u * s.u * .3, settings);
  tag(ctx, W, s.text, moved(H * .19, H), { rows: 2 });
  const x = W / 2, y = moved(H * .76, H, .35, .86), r = W * .1, left = Math.max(1, Math.ceil(3 * (1 - s.u))), tick = (3 * s.u) % 1;
  ctx.save();
  shadow(ctx, W * .02);
  ctx.lineWidth = W * .02;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.stroke();
  ctx.strokeStyle = lit(YELLOW);
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.u);
  ctx.stroke();
  at(ctx, x, y, 1.5 - .5 * out(tick / .25), 0, () => write(ctx, String(left), 0, W * .004, W * .12, W * .2, { weight: 700 }));
  ctx.restore();
}

function list(ctx, W, H, s, photos) {
  // Stock-footage style: full screen, always drifting.
  const photo = photos[s.photo], drift = s.index % 2 ? s.u : 1 - s.u;
  ctx.save();
  ctx.translate((drift - .5) * W * .08, 0);
  cover(ctx, photo, -W * .06, 0, W * 1.12, H, 1.05 + kick(s.since));
  ctx.restore();
  fill(ctx, W, H, 'rgba(0,0,0,.34)');
  if (!s.number) return void at(ctx, W / 2, moved(H * .44, H, .2, .8), .9 + .1 * out(s.since / .4), 0, () => {
    say(ctx, s.text || s.words.head, 0, 0, W * .125, W * .84, { rows: 4, leading: 1.08, font: WIDE, weight: 800 });
  });
  at(ctx, W / 2, moved(H * .31, H, .25, .56), spring(s.since / .3), 0, () => {
    ctx.font = `800 ${W * .5}px ${face(WIDE)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    put(ctx, String(s.number), 0, 0, W * .5, { color: YELLOW, role: 'highlight' });
  });
  karaoke(ctx, W, s.text, moved(H * .6, H, .54, .85), s.u);
  // One bar for each thing on the list, filling as it plays.
  const items = s.shots.filter(shot => shot.number).length, w = W * .84 / items;
  for (let i = 0; i < items; i++) {
    box(ctx, W * .08 + i * w, H * .1, w - W * .015, W * .012, W * .006, 'rgba(255,255,255,.35)');
    const full = i + 1 < s.number ? 1 : i + 1 === s.number ? s.u : 0;
    if (full) box(ctx, W * .08 + i * w, H * .1, (w - W * .015) * full, W * .012, W * .006, '#fff');
  }
}

function splitscreen(ctx, W, H, s, photos) {
  const half = W / 2;
  [s.photo, s.other].forEach((index, side) => {
    // The wrong way comes first. The right way waits its turn.
    const start = side ? s.length * .35 : 0, p = out((s.since - start) / .35);
    ctx.save();
    ctx.beginPath();
    ctx.rect(side * half, 0, half, H);
    ctx.clip();
    fill(ctx, W, H, side ? '#0f2417' : '#2a1012');
    ctx.translate(0, (1 - p) * H * (side ? 1 : -1));
    cover(ctx, photos[index], side * half, 0, half, H, 1.04 + s.u * .05);
    if (!side) drain(ctx, 0, 0, half, H, .7);
    ctx.fillStyle = side ? 'rgba(23,163,74,.22)' : 'rgba(229,38,43,.24)';
    ctx.fillRect(side * half, 0, half, H);
    if (s.sides[side]) say(ctx, s.sides[side], half * (side + .5), moved(H * .72, H, .4, .84), W * .058, half * .82, { look: 'outline', rows: 4 });
    ctx.restore();
    mark(ctx, half * (side + .5), H * .3, W * .1 * spring((s.since - start - .3) / .3), Boolean(side));
  });
  ctx.fillStyle = '#fff';
  ctx.fillRect(half - W * .005, 0, W * .01, H);
  tag(ctx, W, s.words.head, moved(H * .15, H, .08, .2), { rows: 1 });
}

function silent(ctx, W, H, s, photos) {
  // Wide film bars, a slow push, and long dissolves.
  const view = (shot, u) => {
    const y = H * .2, h = H * .6, pan = (shot.index % 2 ? u - .5 : .5 - u) * W * .06;
    cover(ctx, photos[shot.photo], -W * .05 + pan, y - h * .02, W * 1.1, h * 1.04, 1.03 + u * .05);
  };
  fill(ctx, W, H, '#0b0b0c');
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, H * .2, W, H * .6);
  ctx.clip();
  const mix = s.index ? smooth(s.since / .7) : 1;
  if (mix < 1) view({ ...s.shots[s.index - 1], index: s.index - 1 }, 1 + s.since / s.length);
  ctx.globalAlpha = mix;
  view(s, s.u);
  ctx.globalAlpha = 1;
  grade(ctx, W, H * .2, H * .6, 'rgba(255,170,90,.35)');
  grain(ctx, 0, H * .2, W, H * .6, s.time, 'rgba(255,255,255,.1)');
  ctx.restore();
  const ends = s.index === s.shots.length - 1;
  ctx.globalAlpha = Math.min(smooth((s.since - .3) / .5), ends ? 1 : smooth((s.length - s.since) / .3));
  if (s.clock) {
    ctx.font = `400 ${W * .044}px ${face(MONO)}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    put(ctx, s.clock, W * .07, H * .836, W * .044);
  }
  say(ctx, s.text, W * .07, H * .87, W * .046, W * .86, { font: SERIF, weight: 400, italic: true, align: 'left', rows: 1, color: '#cfcac0' });
}

function loop(ctx, W, H, s, photos, settings) {
  // Each photo rushes towards the camera and the next is already behind it. The last leads
  // into the first, which is drawn just as the reel begins, so no one sees the join.
  const p = smooth((s.u - .55) / .45);
  if (p > 0) picture(ctx, photos[s.next], 0, 0, W, H, 1.12 - .12 * p, settings);
  if (p < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - p ** 1.5;
    const zoom = 1 + p * 1.6;
    ctx.translate(W / 2, H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-W / 2, -H / 2);
    picture(ctx, photos[s.photo], 0, 0, W, H, 1, settings);
    ctx.restore();
  }
  shadow(ctx, W * .02, 'rgba(0,0,0,.7)');
  say(ctx, s.text, W / 2, moved(H * .19, H, .08, .7), W * .1, W * .84, { rows: 2, font: WIDE, weight: 800 });
  ctx.shadowColor = 'transparent';
  // A ring that turns once for the whole reel.
  const turn = s.time / s.total * Math.PI * 2 - Math.PI / 2;
  ctx.lineWidth = W * .012;
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath();
  ctx.arc(W / 2, H * .79, W * .05, 0, 7);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(W / 2 + Math.cos(turn) * W * .05, H * .79 + Math.sin(turn) * W * .05, W * .018, 0, 7);
  ctx.fill();
}

function greenscreen(ctx, W, H, s, photos) {
  const post = photos[s.photo], you = photos[s.you];
  soft(ctx, post, 0, 0, W, H, 'rgba(10,12,20,.55)');
  // The post, as it looks in a feed.
  const x = W * .07, w = W * .86, tall = Math.min(H * .42, w * post.h / post.w), y = H * .14, bar = W * .13;
  at(ctx, W / 2, y + (tall + bar * 1.9) / 2, .92 + .08 * spring(s.since / .3), 0, () => {
    ctx.translate(-W / 2, -y - (tall + bar * 1.9) / 2);
    shadow(ctx, W * .06);
    box(ctx, x, y, w, tall + bar * 1.9, W * .035, '#fff');
    ctx.shadowColor = 'transparent';
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + bar * .5, y + bar * .5, bar * .3, 0, 7);
    ctx.clip();
    soft(ctx, post, x + bar * .2, y + bar * .2, bar * .6, bar * .6, 'rgba(255,90,120,.25)');
    ctx.restore();
    write(ctx, s.words.head, x + bar, y + bar * .5, W * .042, w * .7, { weight: 700, align: 'left', color: INK });
    cover(ctx, post, x, y + bar, w, tall, 1 + s.u * .06);
    // A heart, a comment bubble, and a heart count that keeps climbing.
    const row = y + bar * 1.45 + tall, r = W * .022;
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.moveTo(x + bar * .5, row + r * 1.3);
    ctx.bezierCurveTo(x + bar * .5 - r * 3, row - r * .6, x + bar * .5 - r * 1.1, row - r * 2.3, x + bar * .5, row - r * .6);
    ctx.bezierCurveTo(x + bar * .5 + r * 1.1, row - r * 2.3, x + bar * .5 + r * 3, row - r * .6, x + bar * .5, row + r * 1.3);
    ctx.fill();
    write(ctx, `${(1204 + Math.floor(s.time * 37)).toLocaleString('en')} likes`, x + bar, row, W * .038, w * .6, { role: 'fixed', weight: 600, align: 'left', color: INK });
  });
  // You, leaning in from the corner and nodding along.
  const r = W * .24, cx = W * .28, cy = H * .8 + Math.sin(s.time * 5) * W * .006, big = 1 + kick(s.since, .12);
  at(ctx, cx, cy, big, Math.sin(s.time * 2.5) * .03, () => {
    shadow(ctx, W * .05);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, r + W * .014, 0, 7);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 7);
    ctx.clip();
    cover(ctx, you, -r, -r, r * 2, r * 2, 1.15);
  });
  at(ctx, W * .74, H * .77, spring(s.since / .28), 0, () => {
    say(ctx, s.text, 0, 0, W * .054, W * .4, { look: 'label', color: INK, weight: 600, rows: 5 });
  });
}

function interview(ctx, W, H, s, photos, settings) {
  // Hand-held: never quite still.
  shaken(ctx, W, H, photos[s.photo], Math.sin(s.time * 1.7) * W * .006, Math.cos(s.time * 2.3) * W * .006, 1.05 + kick(s.since) + (s.question ? .12 : 0) + s.u * .03, settings);
  shade(ctx, W, H, .35, .55);
  if (s.question) {
    fill(ctx, W, H, `rgba(0,0,0,${.35 * out(s.since / .2)})`);
    at(ctx, W / 2, moved(H * .42, H, .2, .8), spring(s.since / .3), -.025, () => {
      say(ctx, s.text, 0, 0, W * .088, W * .8, { look: 'label', back: YELLOW, color: INK, rows: 4 });
    });
  } else {
    if (s.line) say(ctx, s.words.head, W / 2, moved(H * .15, H), W * .046, W * .82, { look: 'label', back: YELLOW, color: INK, rows: 2 });
    karaoke(ctx, W, s.text, moved(H * .69, H, .3, .85), s.u);
  }
  // The microphone, pushed in from below.
  const up = s.question ? 1 - out(s.since / .3) * .9 : s.index ? out(s.since / .3) : 1;
  at(ctx, W * .78, H * (1.13 - .22 * up) + Math.sin(s.time * 3) * W * .008, 1, -.28, () => {
    shadow(ctx, W * .04);
    box(ctx, -W * .035, 0, W * .07, H * .3, W * .02, '#1b1d24');
    box(ctx, -W * .075, -W * .02, W * .15, W * .13, W * .015, RED);
    ctx.shadowColor = 'transparent';
    write(ctx, 'REEL', 0, W * .046, W * .042, W * .13, { weight: 700, role: 'fixed' });
    box(ctx, -W * .062, -W * .17, W * .124, W * .165, W * .062, '#2c2f39');
    ctx.fillStyle = 'rgba(255,255,255,.13)';
    for (let row = 0; row < 5; row++) for (let i = -2; i < 3; i++) ctx.fillRect(i * W * .021 - W * .004, -W * .145 + row * W * .026, W * .008, W * .008);
  });
}

function levels(ctx, W, H, s, photos, settings) {
  const share = s.of > 1 ? s.line / (s.of - 1) : 1;
  const color = share < .34 ? '#22c55e' : share < .75 ? '#f59e0b' : '#ef4444';
  const shake = share >= 1 && s.of > 1 ? W * .006 : 0, t = s.time * 40;
  shaken(ctx, W, H, photos[s.photo], Math.sin(t) * shake, Math.cos(t * 1.4) * shake, 1.05 + kick(s.since, .12) + s.u * .05, settings);
  shade(ctx, W, H, .55, .5);
  // The title, the level and its gauge move together.
  const top = moved(H * .105, H, .08, .5);
  say(ctx, s.words.head, W / 2, top, W * .046, W * .84, { weight: 600, rows: 1 });
  at(ctx, W / 2, top + H * .07, spring(s.since / .3), 0, () => {
    say(ctx, (s.who || `Level ${s.line + 1}`).toUpperCase(), 0, 0, W * .13, W * .84, { rows: 1, font: WIDE, weight: 800, color, role: 'fixed', look: 'outline' });
  });
  // The gauge fills one block a level.
  const w = W * .6 / s.of;
  for (let i = 0; i < s.of; i++) {
    const on = i < s.line ? 1 : i === s.line ? out((s.since - .15) / .4) : 0;
    box(ctx, W * .2 + i * w, top + H * .13, w - W * .015, W * .035, W * .008, 'rgba(255,255,255,.28)');
    if (on) box(ctx, W * .2 + i * w, top + H * .13, (w - W * .015) * on, W * .035, W * .008, color);
  }
  if (s.text) tag(ctx, W, s.text, moved(H * .76, H, .4), { rows: 2 });
}

function months(ctx, W, H, s, photos, settings) {
  const photo = photos[s.photo];
  if (s.opening) {
    picture(ctx, photo, 0, 0, W, H, 1.04, settings);
    drain(ctx, 0, 0, W, H, .9);
    fill(ctx, W, H, 'rgba(0,0,0,.45)');
    return void say(ctx, s.text, W / 2, moved(H * .46, H, .2, .8), W * .066, W * .76, { weight: 600, rows: 4 });
  }
  picture(ctx, photo, 0, 0, W, H, 1.02 + kick(s.since, .06) + s.u * .03, settings);
  if (s.closing) {
    fill(ctx, W, H, `rgba(0,0,0,${.4 * out(s.since / .3)})`);
    return void say(ctx, s.text, W / 2, moved(H * .46, H, .2, .8), W * .12, W * .8, { weight: 600, rows: 2 });
  }
  shade(ctx, W, H, .1, .5);
  shadow(ctx, W * .02, 'rgba(0,0,0,.8)');
  const low = moved(H * .75, H, .1, .84);
  say(ctx, s.text, W / 2, low, W * .05, W * .84, { weight: 600, rows: 2 });
  ctx.shadowColor = 'transparent';
  // The year, one dot a clip.
  const gap = Math.min(W * .05, W * .8 / s.words.lines.length);
  s.words.lines.forEach((_, i) => {
    ctx.fillStyle = i <= s.line ? '#fff' : 'rgba(255,255,255,.35)';
    ctx.beginPath();
    ctx.arc(W / 2 + (i - (s.words.lines.length - 1) / 2) * gap, low + H * .06, i === s.line ? W * .012 : W * .008, 0, 7);
    ctx.fill();
  });
}

function inside(ctx, W, H, s, photos) {
  // Every photo has the next one hanging in the middle of it, and the camera falls through.
  const SHARE = .3, zoom = Math.exp(-Math.log(SHARE) * smooth(s.u) * .5 - Math.log(SHARE) * s.u * .5), n = photos.length;
  for (let depth = 0; depth < 4; depth++) {
    const k = zoom * SHARE ** depth, w = W * k, h = H * k, x = (W - w) / 2, y = (H - h) / 2;
    if (depth) {
      const edge = w * .035;
      ctx.save();
      shadow(ctx, w * .12, 'rgba(0,0,0,.55)');
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - edge, y - edge, w + edge * 2, h + edge * 2);
      ctx.restore();
    }
    cover(ctx, photos[(s.index + depth) % n], x, y, w, h);
  }
  shadow(ctx, W * .02, 'rgba(0,0,0,.6)');
  say(ctx, s.text, W / 2, moved(H * .13, H), W * .11, W * .84, { rows: 2, font: WIDE, weight: 800 });
}

function babyfaces(ctx, W, H, s, photos) {
  const photo = photos[s.photo], old = 1 - s.age;
  // From a faded album page to a clean bright one.
  fill(ctx, W, H, '#f4efe4');
  fill(ctx, W, H, `rgba(150,112,66,${.55 * old})`);
  // Earlier photos stay in a pile underneath.
  for (let i = Math.max(0, s.index - 3); i <= s.index; i++) {
    const shot = s.shots[i], p = i === s.index && i ? out(s.since / .16) : 1, faded = 1 - shot.age;
    at(ctx, W / 2 + (random(i + 3) - .5) * W * .06, H * .47 + (random(i + 8) - .5) * W * .06, 1.18 - .18 * p, (random(i + 1) - .5) * .16, () => {
      const [w, h] = card(ctx, photos[shot.photo], W * .8, H * .5, { paper: faded > .5 ? '#f3e6c8' : '#fff', foot: W * .1 });
      if (faded > .15) {
        ctx.fillStyle = `rgba(214,140,50,${.34 * faded})`;
        ctx.fillRect(-w / 2, -h / 2, w, h);
      }
      if (shot.text) say(ctx, shot.text, 0, h / 2 + W * .062, W * .056, w * .9, { font: HAND, weight: 400, color: '#3a3128', rows: 1 });
    });
  }
  say(ctx, s.words.head, W / 2, H * .16, W * .066, W * .8, { font: SERIF, weight: 400, italic: true, color: '#2a221a', rows: 2 });
}

function slowmo(ctx, W, H, s, photos, settings) {
  const photo = photos[s.photo];
  picture(ctx, photo, 0, 0, W, H, 1.06 + s.u * .08, settings);
  // Faint echoes trailing off to both sides, as in a long exposure.
  ctx.save();
  for (const side of [-1, 1]) for (let i = 1; i <= 2; i++) {
    ctx.globalAlpha = .1 / i;
    ctx.save();
    ctx.translate(side * i * W * (.01 + .006 * Math.sin(s.time * .9)), 0);
    picture(ctx, photo, 0, 0, W, H, 1.06 + s.u * .08 + i * .02, settings);
    ctx.restore();
  }
  ctx.restore();
  // The shot before dissolves away slowly.
  const mix = s.index ? 1 - smooth(s.since / 1) : 0;
  if (mix) {
    ctx.save();
    ctx.globalAlpha = mix;
    picture(ctx, photos[s.shots[s.index - 1].photo], 0, 0, W, H, 1.14 + s.since * .025, settings);
    ctx.restore();
  }
  grade(ctx, W, 0, H, 'rgba(90,120,220,.25)');
  // Dust in the light.
  for (let i = 0; i < 26; i++) {
    const y = ((random(i + 2) + s.time * .018 * (1 + random(i))) % 1) * H, x = (random(i + 40) + Math.sin(s.time * .4 + i) * .02) * W;
    ctx.fillStyle = `rgba(255,255,255,${.12 + .3 * random(i + 7)})`;
    ctx.beginPath();
    ctx.arc(x, H - y, W * (.002 + .005 * random(i + 5)), 0, 7);
    ctx.fill();
  }
  const last = s.index === s.shots.length - 1;
  ctx.globalAlpha = Math.min(smooth((s.since - .4) / .7), last ? 1 : smooth((s.length - s.since) / .4));
  shadow(ctx, W * .025, 'rgba(0,0,0,.75)');
  say(ctx, s.text, W / 2, moved(H * .76, H), W * .062, W * .8, { font: SERIF, weight: 400, italic: true, rows: 2 });
}

function leaving(ctx, W, H, s, photos) {
  const photo = photos[s.photo];
  soft(ctx, photo, 0, 0, W, H, 'rgba(20,24,40,.35)');
  // The photo is clipped to the top of a sheet of lined paper.
  const x = W * .08, y = H * .15, w = W * .84, h = H * .68;
  ctx.save();
  shadow(ctx, W * .06, 'rgba(0,0,0,.5)');
  ctx.fillStyle = '#fdfbf3';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.fillStyle = 'rgba(70,120,200,.22)';
  for (let row = y + h * .36; row < y + h * .98; row += h * .054) ctx.fillRect(x, row, w, W * .003);
  ctx.fillStyle = 'rgba(229,38,43,.35)';
  ctx.fillRect(x + w * .1, y, W * .003, h);
  at(ctx, W * .7, y + h * .085, 1, .05, () => { card(ctx, photo, W * .38, H * .2, { border: .05 }); });
  ctx.save();
  ctx.translate(W * .7, y + h * .085);
  ctx.rotate(.05);
  ctx.fillStyle = 'rgba(255,216,61,.75)';
  ctx.fillRect(-W * .07, -H * .085, W * .14, W * .045);
  ctx.restore();
  say(ctx, s.words.head, x + w * .13, y + h * .27, W * .06, w * .8, { font: HAND, weight: 700, color: INK, align: 'left', rows: 2, leading: 1.15 });
  const gap = Math.min(h * .108, h * .54 / Math.max(1, s.words.lines.length));
  s.words.lines.forEach((line, i) => {
    if (i >= s.shown) return;
    const now = i === s.shown - 1 && !s.closing, top = y + h * .42 + i * gap;
    // Written out, then struck through.
    const p = now ? clampUnit(s.since / (s.length * .45)) : 1, cross = now ? out((s.since - s.length * .55) / .25) : 1;
    const text = line.slice(0, Math.ceil(p * line.length));
    ctx.font = `400 ${W * .05}px ${face(HAND)}`;
    const size = W * .05 * Math.min(1, w * .82 / (ctx.measureText(line).width || 1));
    ctx.font = `400 ${size}px ${face(HAND)}`;
    ctx.fillStyle = cross >= 1 ? 'rgba(17,19,24,.5)' : inked('#1d3a8a');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w * .13, top);
    if (cross > 0) {
      const wide = ctx.measureText(line).width + W * .03;
      ctx.strokeStyle = lit(RED);
      ctx.lineWidth = W * .009;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + w * .13 - W * .015, top + W * .008);
      ctx.lineTo(x + w * .13 - W * .015 + wide * cross, top - W * .01);
      ctx.stroke();
    }
  });
  if (s.closing && s.text) at(ctx, W / 2, y + h * .97, spring(s.since / .3), -.05, () => {
    say(ctx, s.text, 0, 0, W * .07, W * .76, { look: 'label', back: RED, rows: 1 });
  });
}

function vision(ctx, W, H, s, photos, settings) {
  const photo = photos[s.photo];
  if (s.real) {
    // Harsh, close and slightly crooked.
    soft(ctx, photo, 0, 0, W, H, 'rgba(0,0,0,.45)');
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-.02);
    ctx.scale(1.06, 1.06);
    ctx.translate(-W / 2, -H / 2);
    picture(ctx, photo, 0, 0, W, H, 1.06 + kick(s.since, .25), settings);
    ctx.restore();
    flash(ctx, W, H, s.since, .6);
    say(ctx, 'REALITY', W / 2, H * .17, W * .1, W * .8, { look: 'label', back: RED, rows: 1 });
    return void say(ctx, s.text, W / 2, moved(H * .77, H, .3), W * .085, W * .84, { look: 'outline', rows: 2 });
  }
  // Cork, with the dream pinned to it.
  fill(ctx, W, H, '#c79a63');
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = random(i + .3) < .5 ? 'rgba(95,58,22,.28)' : 'rgba(255,226,176,.3)';
    ctx.fillRect(random(i) * W, random(i + .7) * H, W * (.004 + .008 * random(i + 11)), W * .005);
  }
  say(ctx, 'vision board', W / 2, H * .17, W * .1, W * .8, { font: SERIF, italic: true, weight: 400, color: '#3d2309', rows: 1 });
  const sway = Math.sin(s.since * 2.4) * .02;
  // Scraps around it.
  for (const [x, y, color, turn] of [[.2, .29, '#f7b7c5', -.2], [.82, .3, '#a9d8f5', .15], [.17, .75, '#bfe8b5', .12], [.84, .74, '#ffe48a', -.14]]) at(ctx, W * x, H * y, 1, turn, () => {
    ctx.fillStyle = color;
    ctx.fillRect(-W * .1, -W * .1, W * .2, W * .2);
  });
  at(ctx, W / 2, H * .5, .92 + .08 * spring(s.since / .3), -.035 + sway, () => {
    const [w, h] = card(ctx, photo, W * .74, H * .42, { foot: W * .13 });
    say(ctx, s.text, 0, h / 2 + W * .08, W * .06, w * .94, { font: HAND, weight: 400, color: INK, rows: 1 });
    ctx.save();
    shadow(ctx, W * .02);
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(0, -h / 2 - W * .005, W * .026, 0, 7);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.beginPath();
    ctx.arc(-W * .008, -h / 2 - W * .013, W * .007, 0, 7);
    ctx.fill();
  });
}

function mission(ctx, W, H, s, photos, settings) {
  const photo = photos[s.photo];
  picture(ctx, photo, 0, 0, W, H, 1.06 + (s.closing ? s.u * .1 : kick(s.since) + s.u * .06), settings);
  if (s.closing) {
    // Everything slows and greys, and the words slam in.
    drain(ctx, 0, 0, W, H, out(s.since / .3));
    fill(ctx, W, H, `rgba(20,14,40,${.4 * out(s.since / .3)})`);
    const band = out(s.since / .25);
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.fillRect(0, H * .46 - H * .09 * band, W, H * .18 * band);
    at(ctx, W / 2, H * .445, 2 - out((s.since - .15) / .25), 0, () => {
      ctx.globalAlpha = clampUnit((s.since - .15) / .15);
      say(ctx, s.text, 0, 0, W * .13, W * .9, { rows: 1, font: WIDE, weight: 800, color: YELLOW, look: 'outline', role: 'highlight' });
    });
    ctx.globalAlpha = clampUnit((s.since - .7) / .2);
    return void write(ctx, 'friendship +100', W / 2, H * .512, W * .056, W * .8, { weight: 600 });
  }
  shade(ctx, W, H, .4, .45);
  // Clock, cash and stars in the corner.
  const cash = 250 + Math.floor((s.index + out(s.since / .6)) * 1350);
  const right = W * .93;
  ctx.save();
  shadow(ctx, W * .01, '#000');
  write(ctx, `${String(9 + s.index * 3).padStart(2, '0')}:${String(Math.floor(s.since * 12) + 10)}`, right, H * .105, W * .056, W * .3, { weight: 700, align: 'right' });
  write(ctx, `$${String(cash).padStart(8, '0')}`, right, H * .14, W * .062, W * .5, { weight: 700, align: 'right', color: '#7ddc7a', role: 'fixed' });
  for (let i = 0; i < 5; i++) write(ctx, '★', right - i * W * .062, H * .176, W * .06, W, { align: 'right', role: 'fixed', color: i <= s.index ? YELLOW : 'rgba(255,255,255,.3)' });
  ctx.restore();
  // A round map with a route that is slowly driven.
  const x = W * .21, y = H * .78, r = W * .15;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = '#26303b';
  ctx.fill();
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-.5 - s.time * .12);
  ctx.strokeStyle = '#4a5a6b';
  ctx.lineWidth = W * .018;
  for (let i = -3; i < 4; i++) {
    const slide = (s.time * W * .05) % (W * .09);
    ctx.beginPath();
    ctx.moveTo(i * W * .09 + W * .02, -W * .4);
    ctx.lineTo(i * W * .09 + W * .02, W * .4);
    ctx.moveTo(-W * .4, i * W * .09 + slide);
    ctx.lineTo(W * .4, i * W * .09 + slide);
    ctx.stroke();
  }
  ctx.strokeStyle = '#c77dff';
  ctx.beginPath();
  ctx.moveTo(W * .02, 0);
  ctx.lineTo(W * .02, -W * .09);
  ctx.lineTo(W * .11, -W * .09);
  ctx.lineTo(W * .11, -W * .3);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = W * .01;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(x, y - W * .026);
  ctx.lineTo(x + W * .018, y + W * .018);
  ctx.lineTo(x, y + W * .009);
  ctx.lineTo(x - W * .018, y + W * .018);
  ctx.fill();
  if (s.words.head) say(ctx, s.words.head, W * .07, H * .125, W * .058, W * .42, { align: 'left', rows: 3, look: 'outline', color: YELLOW, role: 'highlight' });
  say(ctx, s.text, W * .41, H * .78, W * .054, W * .52, { align: 'left', rows: 4, look: 'outline', weight: 600 });
}

function copypose(ctx, W, H, s, photos) {
  const pose = photos[s.photo], copy = photos[s.other];
  const cut = s.length * .4, stamp = s.length * .66;
  if (s.since < cut) {
    // The pose is thrown in, tumbling, and lands flat.
    fill(ctx, W, H, '#ffcf3f');
    ctx.save();
    ctx.translate(W / 2, H * .5);
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8);
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.3)' : 'rgba(255,150,20,.25)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(H, -H * .1);
      ctx.lineTo(H, H * .1);
      ctx.fill();
    }
    ctx.restore();
    const p = clampUnit(s.since / .55), bounce = p < 1 ? 0 : Math.max(0, .06 * Math.sin((s.since - .55) * 18) * (1 - (s.since - .55) * 4));
    at(ctx, W * (.5 + (1 - p) * .5), H * (.5 - Math.sin(p * Math.PI) * .22 + (1 - p) * .5), 1 + bounce, (1 - p) * 9 + .03, () => card(ctx, pose, W * .82, H * .5));
    say(ctx, s.words.head, W / 2, moved(H * .15, H), W * .1, W * .84, { look: 'outline', rows: 2, font: WIDE, weight: 800 });
    return;
  }
  const since = s.since - cut;
  soft(ctx, copy, 0, 0, W, H, 'rgba(0,0,0,.3)');
  const [w, h] = containBox(copy.w, copy.h, W, H * .62), k = 1.02 + kick(since, .14);
  cover(ctx, copy, (W - w * k) / 2, H * .52 - h * k / 2, w * k, h * k);
  // The pose stays in the corner to compare.
  at(ctx, W * .25, H * .19, 1, -.06, () => card(ctx, pose, W * .36, H * .18, { border: .04 }));
  const hit = s.since - stamp;
  if (hit > 0) {
    at(ctx, W * .68, H * .2, 2.4 - 1.4 * out(hit / .18), .1, () => {
      ctx.globalAlpha = clampUnit(hit / .08);
      ctx.strokeStyle = lit(RED);
      ctx.lineWidth = W * .014;
      box(ctx, -W * .19, -W * .1, W * .38, W * .2, W * .03, 'rgba(255,255,255,.92)');
      ctx.stroke();
      write(ctx, s.score, 0, W * .004, W * .13, W * .33, { weight: 700, color: RED, role: 'highlight' });
    });
    if (s.text) tag(ctx, W, s.text, moved(H * .77, H, .5), { rows: 2 });
  }
}

function languages(ctx, W, H, s, photos, settings) {
  // Walks in from one side, the next from the other, over the one before.
  const p = out(s.since / .4), side = s.index % 2 ? -1 : 1;
  if (p < 1 && s.index) picture(ctx, photos[s.shots[s.index - 1].photo], 0, 0, W, H, 1.06, settings);
  else if (p < 1) fill(ctx, W, H, '#101426');
  ctx.save();
  ctx.translate((1 - p) * W * side, -Math.abs(Math.sin(p * Math.PI * 2)) * W * .02);
  ctx.beginPath();
  ctx.rect(0, -H * .1, W, H * 1.2);
  ctx.clip();
  picture(ctx, photos[s.photo], 0, 0, W, H, 1.03 + s.u * .04, settings);
  ctx.restore();
  shade(ctx, W, H, .3, .6);
  tag(ctx, W, s.words.head, moved(H * .16, H), { rows: 2 });
  if (s.closing) return void tag(ctx, W, s.text, moved(H * .76, H), { rows: 2 });
  at(ctx, W / 2, moved(H * .745, H, .3, .85), spring((s.since - .3) / .3), 0, () => {
    shadow(ctx, W * .04);
    box(ctx, -W * .42, -W * .125, W * .84, W * .25, W * .04, 'rgba(16,20,38,.88)');
    ctx.shadowColor = 'transparent';
    say(ctx, s.text, -W * .37, -W * .045, W * .07, W * .74, { align: 'left', rows: 1 });
    // The level, like on a CV.
    for (let i = 0; i < 5; i++) {
      const on = i < s.level && s.since > .5 + i * .09;
      ctx.fillStyle = on ? lit(YELLOW) : 'rgba(255,255,255,.22)';
      ctx.beginPath();
      ctx.arc(-W * .345 + i * W * .07, W * .06, on ? W * .023 : W * .019, 0, 7);
      ctx.fill();
    }
    write(ctx, ['none', 'beginner', 'learning', 'good', 'fluent', 'native'][s.level], W * .37, W * .06, W * .045, W * .34, { weight: 600, align: 'right', color: 'rgba(255,255,255,.8)' });
  });
}

function business(ctx, W, H, s, photos, settings) {
  // One unbroken shot that bobs with each step, while the list piles up on it.
  const step = s.time * Math.PI * 1.9;
  shaken(ctx, W, H, photos[s.photo], Math.sin(step / 2) * W * .012, -Math.abs(Math.sin(step / 2)) * W * .014, 1.08 + s.time / s.total * .14, settings);
  fill(ctx, W, H, `rgba(0,0,0,${.1 + .22 * s.shown / Math.max(1, s.words.lines.length)})`);
  const top = moved(H * .12, H, .06, .4);
  const { height } = say(ctx, s.words.head, W / 2, top, W * .054, W * .8, { look: 'label', color: INK, weight: 600, from: 'top', rows: 2 });
  let y = top + height + W * .035;
  const size = Math.min(W * .054, (H * .8 - y) / (Math.max(1, s.words.lines.length) * 1.75));
  s.words.lines.slice(0, s.shown).forEach((line, i) => {
    const p = i === s.shown - 1 ? spring(s.since / .22) : 1;
    at(ctx, W / 2 + (random(i + 2) - .5) * W * .1, y + size * .8, p, (random(i + 6) - .5) * .05, () => {
      say(ctx, line, 0, 0, size, W * .78, { look: 'label', color: INK, weight: 600, rows: 1 });
    });
    y += size * 1.75;
  });
}

function study(ctx, W, H, s, photos) {
  const photo = photos[s.photo];
  fill(ctx, W, H, '#d9dde3');
  const x = W * .06, y = H * .09, w = W * .88, h = H * .8, left = x + w * .08, wide = w * .84;
  ctx.save();
  shadow(ctx, W * .05, 'rgba(0,0,0,.3)');
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  write(ctx, 'Journal of Things I Have Decided Are True', left, y + h * .035, W * .025, wide, { align: 'left', color: '#6b7280', role: 'fixed' });
  ctx.fillStyle = '#c9ced6';
  ctx.fillRect(left, y + h * .052, wide, W * .002);
  say(ctx, s.words.head, W / 2, y + h * .108, W * .066, wide, { font: SERIF, color: INK, rows: 2, leading: 1.1 });
  write(ctx, 'Me et al., 2026   ·   Sample size: my friends', W / 2, y + h * .178, W * .029, wide, { color: '#6b7280', role: 'fixed' });
  // The evidence.
  const tall = h * .27;
  cover(ctx, photo, left, y + h * .21, wide, tall, 1.02 + s.u * .04);
  drain(ctx, left, y + h * .21, wide, tall, .55);
  say(ctx, 'Fig. 1. The researchers at work.', left, y + h * .505, W * .029, wide, { font: SERIF, weight: 400, italic: true, align: 'left', rows: 1, color: '#374151', role: 'fixed' });
  if (s.bars) {
    const rows = s.words.lines.map(line => { const [who, much] = pair(line); return [who, Math.min(100, Number(much.replace(/[^\d.]/g, '')) || 0)]; });
    const gap = Math.min(h * .1, h * .3 / Math.max(1, rows.length));
    rows.forEach(([who, much], i) => {
      const top = y + h * .555 + i * gap, p = s.closing ? 1 : out((s.since - i * .3) / .7);
      say(ctx, who, left, top, W * .034, wide, { align: 'left', weight: 600, rows: 1, color: INK });
      box(ctx, left, top + W * .03, wide * .82, W * .042, W * .006, '#e8ebf0');
      if (p && much) box(ctx, left, top + W * .03, wide * .82 * much / 100 * p, W * .042, W * .006, i ? '#8aa4c8' : lit('#0a6dce'));
      write(ctx, `${Math.round(much * p)}%`, left + wide, top + W * .052, W * .046, wide * .16, { weight: 700, align: 'right', color: INK });
    });
  } else {
    ctx.fillStyle = '#d3d7de';
    for (let row = 0; row < 11; row++) ctx.fillRect(left, y + h * (.55 + row * .026), wide * (row % 5 === 4 ? .6 : .94 + random(row) * .06), W * .013);
  }
  if (s.closing && s.text) {
    // A highlighter runs across the conclusion.
    ctx.save();
    ctx.beginPath();
    ctx.rect(left - W * .02, y + h * .85, (wide + W * .04) * smooth(s.since / .5), h * .12);
    ctx.clip();
    say(ctx, `Conclusion: ${s.text}`, left, y + h * .91, W * .052, wide, { font: SERIF, look: 'label', back: '#ffe94d', color: INK, align: 'left', rows: 2 });
    ctx.restore();
  }
}

function money(ctx, W, H, s, photos) {
  const photo = photos[s.photo], items = s.words.lines.map(pair);
  soft(ctx, photo, 0, 0, W, H, 'rgba(12,16,28,.4)');
  framed(ctx, photo, W * .07, H * .15, W * .86, H * .31, W * .05, 1.02 + kick(s.since) + s.u * .05);
  tag(ctx, W, s.words.head, H * .15, { rows: 1 });
  // The receipt feeds out one line a tap.
  const row = Math.min(W * .078, W * .5 / Math.max(1, items.length)), w = W * .7, x = (W - w) / 2, top = H * .5;
  const feed = s.shown - (s.closing ? 0 : 1 - out((s.since - .3) / .25)), h = W * .13 + row * feed + (s.closing ? W * .24 * out(s.since / .4) : 0);
  ctx.save();
  shadow(ctx, W * .04, 'rgba(0,0,0,.5)');
  ctx.fillStyle = '#fffef8';
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x + w, top);
  // A torn lower edge.
  for (let i = 0; i <= 20; i++) ctx.lineTo(x + w - i * w / 20, top + h + (i % 2 ? W * .018 : 0));
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, top, w, h);
  ctx.clip();
  const mono = (text, tx, ty, size, align, weight = 400, max = w * .6) => {
    ctx.font = `${weight} ${size}px ${face(MONO)}`;
    ctx.fillStyle = inked(INK);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, tx, ty, max);
  };
  mono('*** MY YEAR ***', W / 2, top + W * .06, W * .04, 'center', 700);
  items.slice(0, s.shown).forEach(([what, cost], i) => {
    const y = top + W * .13 + (i + .4) * row;
    mono(what, x + w * .07, y, W * .036, 'left');
    mono(cost, x + w * .93, y, W * .036, 'right', 400, w * .25);
  });
  if (s.closing) {
    const y = top + W * .13 + items.length * row;
    ctx.fillStyle = INK;
    ctx.fillRect(x + w * .07, y + W * .01, w * .86, W * .003);
    mono('TOTAL', x + w * .07, y + W * .06, W * .052, 'left', 700);
    mono(total(items.map(item => item[1])), x + w * .93, y + W * .06, W * .052, 'right', 700);
    mono(s.text, W / 2, y + W * .145, W * .04, 'center');
  }
  ctx.restore();
  // The slot it comes out of, and the card that taps it.
  box(ctx, x - W * .04, top - W * .022, w + W * .08, W * .04, W * .02, '#1b1f2a');
  if (s.closing) return;
  const tap = Math.sin(clampUnit(s.since / .5) * Math.PI);
  at(ctx, W * .84, top + W * (.42 - .3 * tap), 1, -.35 + tap * .12, () => {
    shadow(ctx, W * .05);
    box(ctx, -W * .17, -W * .105, W * .34, W * .21, W * .022, lit('#0a6dce'));
    ctx.shadowColor = 'transparent';
    box(ctx, -W * .13, -W * .05, W * .05, W * .04, W * .007, '#e9c46a');
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < 4; i++) ctx.fillRect(-W * .13 + i * W * .066, W * .03, W * .05, W * .012);
  });
  if (s.since > .22 && s.since < .7) {
    ctx.strokeStyle = `rgba(125,220,122,${1 - (s.since - .22) / .48})`;
    ctx.lineWidth = W * .01;
    ctx.beginPath();
    ctx.arc(W * .76, top, W * (.05 + (s.since - .22) * .4), 0, 7);
    ctx.stroke();
  }
}

function velocity(ctx, W, H, s, photos, settings) {
  const edge = Math.pow(Math.abs(2 * s.u - 1), 5);
  picture(ctx, photos[s.photo], 0, 0, W, H, 1.04 + .34 * edge, settings);
  shade(ctx, W, H, .05, .65);
  shadow(ctx, W * .04);
  say(ctx, s.text, W / 2, moved(H * .71, H), W * (.16 + .04 * edge), W * .88,
    { weight: 900, font: WIDE, italic: true, rows: 2 });
}

function diary(ctx, W, H, s, photos, settings) {
  picture(ctx, photos[s.photo], 0, 0, W, H, 1 + s.u * .09, settings);
  shade(ctx, W, H, .35, .65);
  ctx.fillStyle = '#10100f';
  for (const y of [0, H * .91]) ctx.fillRect(0, y, W, H * .09);
  write(ctx, s.words.head, W / 2, H * .045, W * .046, W * .83, { weight: 600 });
  write(ctx, String(s.index + 1).padStart(2, '0') + ' / ' + String(s.shots.length).padStart(2, '0'), W / 2, H * .955, W * .035, W * .6);
  say(ctx, s.text, W / 2, moved(H * (.77 - .03 * out(s.since / .6)), H), W * .083, W * .86,
    { font: SERIF, weight: 400, italic: true, rows: 2 });
}

function pulse(ctx, W, H, s, photos, settings) {
  picture(ctx, photos[s.photo], 0, 0, W, H, 1 + kick(s.since, .25), settings);
  shade(ctx, W, H, .12, .62);
  const y = moved(H * .73, H), step = W * .82 / s.shots.length;
  say(ctx, s.text, W / 2, y, W * .099, W * .84, { font: WIDE, weight: 800, rows: 2 });
  s.shots.forEach((_, i) => {
    ctx.fillStyle = i <= s.index ? lit(YELLOW) : 'rgba(255,255,255,.4)';
    ctx.fillRect(W * .09 + step * i, y + H * .09, step * .87, W * .013);
  });
}

const LOOKS = {
  velocity, diary, pulse,
  pov, skit, headline, series, beforeafter, lesson, versus, stat, cliffhanger, price, waitfor, list, splitscreen, silent, loop,
  greenscreen, interview, levels, months, inside, babyfaces, slowmo, leaving, vision, mission, copypose, languages, business, study, money,
};

export function drawFormat(ctx, W, H, time, photos, settings) {
  LOOKS[settings.template](ctx, W, H, { ...shotAt(time, photos.length, settings), time }, photos, settings);
}
