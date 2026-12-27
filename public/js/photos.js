// Turns image files into the photo objects the renderer uses:
// { mips, w, h, shift, spot, blob?, sample? }

import { cropOf } from './render.js';
import { sideFor } from './motion.js';

const isPhone = /iPhone|iPad|Android/i.test(navigator.userAgent);

function scaled(source, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function makePhoto(source, width, height, settings, extra = {}, count = 1) {
  const k = Math.min(1, sideFor(count, isPhone) / Math.max(width, height));
  const mips = [scaled(source, width * k, height * k)];
  while (mips.at(-1).width > 160) mips.push(scaled(mips.at(-1), mips.at(-1).width / 2, mips.at(-1).height / 2));
  const photo = { mips, w: mips[0].width, h: mips[0].height, shift: .5, spot: null, ...extra };
  photo.spot ??= findEmptySpot(photo, settings);
  return photo;
}

// Throws if the browser cannot decode the file (HEIC in most browsers).
// `count` is how many photos the reel will hold.
export async function loadPhoto(blob, settings, extra = {}, count = 1) {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    return makePhoto(bitmap, bitmap.width, bitmap.height, settings, { ...extra, blob }, count);
  } finally {
    bitmap.close();
  }
}

// Makes a loaded photo smaller when more photos have arrived since.
export function fitPhoto(photo, settings, count) {
  if (Math.max(photo.w, photo.h) <= sideFor(count, isPhone)) return photo;
  const { mips, w, h, ...rest } = photo;
  return makePhoto(mips[0], w, h, settings, rest, count);
}

// The calmest patch of the photo (sky, fog, water), away from the text line and the edges.
export function findEmptySpot(photo, { shape, tile }) {
  const W = 60, H = Math.round(W * shape), crop = cropOf(photo, shape);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const mip = photo.mips[Math.min(2, photo.mips.length - 1)], k = mip.width / photo.w;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(mip, crop.x * k, crop.y * k, crop.w * k, crop.h * k, 0, 0, W, H);

  const { data } = ctx.getImageData(0, 0, W, H);
  const light = (x, y) => { const i = (y * W + x) * 4; return data[i] * .3 + data[i + 1] * .6 + data[i + 2] * .1; };
  const detail = new Float32Array(W * H);
  for (let y = 1; y < H; y++) for (let x = 1; x < W; x++)
    detail[y * W + x] = Math.abs(light(x, y) - light(x - 1, y)) + Math.abs(light(x, y) - light(x, y - 1));

  let best = [.6, .2], bestScore = Infinity;
  const radius = Math.round(W * .09);
  for (let v = .13; v < .9; v += .03) for (let u = .13; u < .88; u += .03) {
    const cx = Math.round(u * W), cy = Math.round(v * H);
    let sum = 0, n = 0;
    for (let y = Math.max(1, cy - radius); y <= Math.min(H - 1, cy + radius); y++)
      for (let x = Math.max(1, cx - radius); x <= Math.min(W - 1, cx + radius); x++) { sum += detail[y * W + x]; n++; }
    const low = Math.max(0, v - .3) * 14;                          // prefer the upper part
    const side = Math.abs(u - .55) * 2;                            // and the middle
    const onText = Math.abs(v - .5) < .05 + tile / 2 ? 30 : 0;
    const score = sum / n + low + side + onText;
    if (score < bestScore) { bestScore = score; best = [u, v]; }
  }
  return best;
}
