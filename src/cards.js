// The pictures on the template cards, which the photo drum shows too.

import { cropOf } from './core/render.js';
import { drawFrame } from './core/templates.js';
import { lengthOf } from './core/timelines.js';
import { textMoment } from './core/words.js';
import { FORMATS } from './core/formats.js';
import { castOf, planOf, useStudio } from './studio.js';

export const canvases = new Map(); // template to the canvas on its card

// Which piece of text each card is pictured at.
const POSTERS = { remember: 'title', goodbye: 'year', theend: 'curtain', rewind: 'year', wordcut: 'signoff', collage: 'caption', bigyear: 'year', chapter: 'curtain', finale: 'year', flight: 'year', frontpage: 'year' };

// One template card at `at` seconds, or at the moment that shows it best.
export function drawCard(template, at = null) {
  const state = useStudio.getState(), canvas = canvases.get(template);
  if (!canvas || !state.photos.length) return;
  const look = planOf(state, template), shown = castOf(state, template), length = lengthOf(shown.length, look), format = FORMATS[template];
  const poster = format ? textMoment(format.poster ?? 'lines', shown.length, look) ?? textMoment('head', shown.length, look)
    : textMoment(POSTERS[template] ?? 'left', shown.length, look);
  drawFrame(canvas.getContext('2d'), canvas.width, canvas.height, at === null ? poster ?? length / 2 : at % length, shown, look);
}

// A photo for the 3D scene: no larger than `side`, and never extremely wide or tall.
function forDrum(photo, side = 640) {
  const crop = cropOf(photo, Math.min(1.6, Math.max(.65, photo.h / photo.w)));
  const canvas = document.createElement('canvas'), k = Math.min(1, side / Math.max(crop.w, crop.h));
  canvas.width = Math.round(crop.w * k);
  canvas.height = Math.round(crop.h * k);
  const mip = photo.mips.findLast(m => m.width >= photo.w * k) ?? photo.mips[0], s = mip.width / photo.w;
  canvas.getContext('2d').drawImage(mip, crop.x * s, crop.y * s, crop.w * s, crop.h * s, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// How colourful a photo is, so that the title can show the ones that stand out.
function vividness(photo) {
  if (photo.vivid !== undefined) return photo.vivid;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(photo.mips.at(-1), 0, 0, 16, 16);
  const { data } = ctx.getImageData(0, 0, 16, 16);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
  return photo.vivid = sum / 256;
}

// What the drum shows. Photos and finished-looking frames of the templates take turns around it.
export function drumPictures(photos) {
  const step = Math.max(1, photos.length / 11);
  const cards = Array.from({ length: Math.min(11, photos.length) }, (_, i) => forDrum(photos[Math.floor(i * step)]));
  const bright = [...photos].sort((a, b) => vividness(b) - vividness(a)).slice(0, 6);
  const fills = photos.filter(photo => bright.includes(photo)).map(photo => forDrum(photo, innerWidth < 700 ? 900 : 1400));
  // A spread of the templates: every one of them would be more than the drum, or a phone, can hold.
  const all = [...canvases].filter(([template]) => template !== 'zoom').map(([, canvas]) => canvas), stride = Math.max(1, all.length / 11);
  const frames = Array.from({ length: Math.min(11, all.length) }, (_, i) => all[Math.floor(i * stride)]);
  const pictures = Array.from({ length: Math.max(cards.length, frames.length) * 2 }, (_, i) => {
    const from = i % 2 ? frames : cards;
    return from[(i >> 1) % from.length];
  });
  return { pictures, fills };
}
