// How many photos suit each template.

const RANGES = { zoom: [8, 15], polaroid: [6, 12], beat: [20, 40], magazine: [6, 12], remember: [30, 60], goodbye: [30, 60], theend: [30, 60], rewind: [30, 60] };
const HEAVY = 100; // beyond this, loading and exporting get slow on small devices

export function photoTip(template, count) {
  const [least, most] = RANGES[template] ?? RANGES.zoom;
  const best = `Best with ${least} to ${most} photos.`;
  if (count < least) return `${best} Add ${least - count} more.`;
  if (count > HEAVY) return `${best} You have ${count}: the video gets long, and phones may struggle.`;
  if (count > most) return `${best} You have ${count}, which works and makes a longer video.`;
  return `${best} You have ${count}: good.`;
}

// What the first photo does, for the line under the Photos heading.
export function openingLine(template) {
  return template === 'rewind' ? 'The reel winds back from your last photo to your first.' : 'The first one opens the reel.';
}
