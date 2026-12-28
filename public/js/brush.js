// Drawing helpers shared by the templates and the viral formats.

import { copyFor, cropKey, cropOf } from './render.js';
import { containBox } from './motion.js';
import { face, put } from './style.js';

export const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
export const clampUnit = v => Math.min(1, Math.max(0, v));

// A fixed pseudo-random number from 0 to 1, so every export looks like the preview.
export const random = n => {
  const x = Math.sin(n * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// Fill a box with the photo, cropped to fit. `size` above 1 punches in from the middle.
export function cover(ctx, photo, x, y, w, h, size = 1) {
  const crop = cropOf(photo, h / w);
  const sw = crop.w / size, sh = crop.h / size;
  const sx = crop.x + (crop.w - sw) / 2, sy = crop.y + (crop.h - sh) / 2;
  const { source, k } = copyFor(photo, sw, w);
  ctx.drawImage(source, sx * k, sy * k, sw * k, sh * k, x, y, w, h);
}

// The smallest copy of a photo, cropped and smoothed. Smoothing is slow over a whole frame, so it is
// done once, small, for each shape a photo is shown in. Stretching the result is cheap.
const backdrops = new WeakMap();
function backdropOf(photo, shape) {
  let kept = backdrops.get(photo);
  if (!kept) backdrops.set(photo, kept = new Map());
  const key = `${shape.toFixed(3)} ${cropKey(photo)}`;
  let canvas = kept.get(key);
  if (!canvas) {
    if (kept.size > 5) kept.clear(); // dragging the crop makes a new one at every step
    const small = photo.mips.at(-1), crop = cropOf(photo, shape), k = small.width / photo.w;
    canvas = document.createElement('canvas');
    canvas.width = Math.round(shape > 1 ? 480 / shape : 480);
    canvas.height = Math.round(shape > 1 ? 480 : 480 * shape);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, crop.x * k, crop.y * k, crop.w * k, crop.h * k, 0, 0, canvas.width, canvas.height);
    kept.set(key, canvas);
  }
  return canvas;
}

// A soft background that works in every browser.
export function soft(ctx, photo, x, y, w, h, shade) {
  ctx.drawImage(backdropOf(photo, h / w), x, y, w, h);
  ctx.fillStyle = shade;
  ctx.fillRect(x, y, w, h);
}

// All of the photo, centred. The margin leaves room for the punch-in, so nothing is ever cut off.
export function whole(ctx, photo, x, y, w, h, size = 1) {
  const k = Math.min(1, .9 * size);
  const [pw, ph] = containBox(photo.w, photo.h, w * k, h * k);
  const source = photo.mips.findLast(mip => mip.width >= pw) ?? photo.mips[0];
  ctx.drawImage(source, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph);
}

// One photo in a box, whole or filling it, as the settings ask.
export function picture(ctx, photo, x, y, w, h, size, { fit }) {
  if (fit === 'fill') return cover(ctx, photo, x, y, w, h, size);
  soft(ctx, photo, x, y, w, h, 'rgba(0,0,0,.45)');
  whole(ctx, photo, x, y, w, h, size);
}

// One line of text, shrunk to fit `max`.
export function write(ctx, text, x, y, size, max, { weight = 400, align = 'center', color = '#fff', role = 'text' } = {}) {
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${size}px ${face(FONT)}`;
  const width = ctx.measureText(text).width;
  if (width > max) ctx.font = `${weight} ${size *= max / width}px ${face(FONT)}`;
  put(ctx, text, x, y, size, { color, role });
}

export function shadow(ctx, blur, color = 'rgba(0,0,0,.4)') {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

// Warm colour and darkened edges tie different photos together.
export function grade(ctx, W, y, h, tint = 'rgba(255,135,40,.55)') {
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = tint;
  ctx.fillRect(0, y, W, h);
  ctx.globalCompositeOperation = 'source-over';
  const edge = ctx.createRadialGradient(W / 2, y + h / 2, W * .25, W / 2, y + h / 2, Math.hypot(W, h) * .6);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, y, W, h);
}

// Film grain and the odd scratch, different on every frame.
export function grain(ctx, x, y, w, h, time, color) {
  const frame = Math.floor(time * 15);
  ctx.fillStyle = color;
  for (let i = 0; i < 700; i++) {
    const size = 1 + random(frame + i * 3) * w * .003;
    ctx.fillRect(x + random(frame * 7 + i) * w, y + random(frame * 13 + i + .5) * h, size, size);
  }
  ctx.fillRect(x + random(frame + 5) * w, y, w * .0012, h);
}

// A tall, narrow headline that drops into place.
export function headline(ctx, text, W, y, size, color, landed, role = 'text') {
  if (!text) return;
  ctx.save();
  ctx.translate(W / 2, y);
  const pop = 1 + (1 - landed) * .25;
  ctx.scale(.74 * pop, 1.35 * pop);
  write(ctx, text, 0, 0, size, W * .9 / .74, { weight: 700, color, role });
  ctx.restore();
}
