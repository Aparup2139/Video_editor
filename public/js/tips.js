// How many photos suit each template.

import { FORMATS } from './formats.js';
import { BIG_YEAR_SHOTS, CHAPTER_SHOTS, FINALE_SPOTS, FLIGHT_SHOTS, FRONT_SHOTS } from './timelines.js';

const RANGES = { zoom: [8, 15], polaroid: [6, 12], beat: [20, 40], magazine: [6, 12], remember: [30, 60], goodbye: [30, 60], theend: [30, 60], rewind: [30, 60], collage: [30, 50], bigyear: [20, BIG_YEAR_SHOTS], chapter: [30, CHAPTER_SHOTS], finale: [24, FINALE_SPOTS], flight: [15, FLIGHT_SHOTS], frontpage: [12, FRONT_SHOTS] };
// Templates with a fixed number of shots, each able to take its own photo.
const FIXED = { bigyear: 'shot', chapter: 'cut', finale: 'spot', flight: 'shot', frontpage: 'shot' };
const HEAVY = 100; // beyond this, loading and exporting get slow on small devices

// How far `count` photos are from what a template wants: 0 is a fit. `needed` is its exact number, if it has one.
export function photoGap(template, count, needed) {
  const [least, most] = needed ? [needed, needed] : FORMATS[template]?.best ?? RANGES[template] ?? RANGES.zoom;
  return Math.max(0, least - count, count - most);
}

export function photoTip(template, count, needed, timed) {
  if (template === 'wordcut') {
    const exact = `Needs exactly ${needed} photos: one for each caption and one for the last.`;
    if (count < needed) return `${exact} Add ${needed - count} more.`;
    if (count > needed && timed) return `${exact} You have ${count}, so only the first ${needed} are used.`;
    if (count > needed) return `${exact} You have ${count}, so words start again. Remove ${count - needed} for an exact fit.`;
    return `${exact} You have ${count}: just right.`;
  }
  if (template in FIXED) {
    const [least, shots] = RANGES[template];
    const best = `Use at least ${least} photos; ${shots} give every ${FIXED[template]} a new one.`;
    if (count < least) return `${best} Add ${least - count} more.`;
    if (count > shots) return `${best} You have ${count}, so only the first ${shots} are used.`;
    return `${best} You have ${count}: good.`;
  }
  if (FORMATS[template] && needed) {
    const exact = `Needs ${needed} ${needed > 1 ? 'photos' : 'photo'} for these words.`;
    if (count < needed) return `${exact} Add ${needed - count} more, or some show twice.`;
    if (count > needed) return `${exact} You have ${count}, so only the first ${needed} are used. Add lines to use more.`;
    return `${exact} You have ${count}: just right.`;
  }
  const [least, most] = FORMATS[template]?.best ?? RANGES[template] ?? RANGES.zoom;
  const best = least === most ? `Best with ${least} photos.` : `Best with ${least} to ${most} photos.`;
  if (count < least) return `${best} Add ${least - count} more.`;
  if (count > HEAVY) return `${best} You have ${count}: the video gets long, and phones may struggle.`;
  if (count > most) return `${best} You have ${count}, which works and makes a longer video.`;
  return `${best} You have ${count}: good.`;
}

// What the first photo does, for the line under the Photos heading.
export function openingLine(template) {
  return template === 'rewind' ? 'The reel winds back from your last photo to your first.' : 'The first one opens the reel.';
}
