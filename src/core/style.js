// The visitor's own font, colours and text position for a template. Used by every drawing file.
//
// A style is { font, text, highlight, move }, and any part left out keeps the template's own design.

const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
const LIGHT = '#fff', DARK = '#111318';

export const FONTS = {
  clean: ['Clean', FONT],
  modern: ['Modern', '"Host Grotesk", Inter, sans-serif'],
  tall: ['Tall poster', 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif-condensed, sans-serif'],
  serif: ['Book', 'Georgia, "Times New Roman", serif'],
  hand: ['Handwritten', '"Segoe Print", "Bradley Hand", "Segoe Script", cursive'],
  type: ['Typewriter', 'ui-monospace, Menlo, "Courier New", monospace'],
};
export const COLOURS = ['#ffffff', '#111318', '#ffd83d', '#ff7a1a', '#e5262b', '#ff5fa2', '#8b5cf6', '#0a6dce', '#17a34a'];

// Templates whose words float over the picture, so they can move up and down. In the rest the
// words belong to something drawn: a receipt, a sheet of paper, a film bar.
export const MOVES = new Set(['velocity', 'diary', 'pulse', 'zoom', 'beat', 'magazine', 'wordcut', 'collage', 'pov', 'skit', 'headline', 'beforeafter', 'cliffhanger', 'price',
  'waitfor', 'list', 'splitscreen', 'loop', 'interview', 'levels', 'months', 'inside', 'slowmo', 'vision', 'copypose', 'languages', 'business']);
// Templates with nothing to highlight: no boxes, bars or big numbers.
export const NO_HIGHLIGHT = new Set(['velocity', 'diary', 'zoom', 'polaroid', 'beat', 'magazine', 'rewind', 'wordcut', 'collage', 'bigyear', 'flight', 'cliffhanger', 'silent', 'loop',
  'months', 'inside', 'babyfaces', 'slowmo']);

let style = {};
// Set at the start of each frame.
export const useStyle = next => { style = next ?? {}; };

/* ---------- colours ---------- */

function parts(color) {
  if (color[0] === '#') {
    const hex = color.length === 4 ? [...color.slice(1)].map(c => c + c).join('') : color.slice(1, 7);
    return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  }
  return color.match(/[\d.]+/g).slice(0, 3).map(Number);
}
// How bright a colour looks, from 0 to 1, as WCAG measures it.
const brightness = color => {
  const [r, g, b] = parts(color).map(v => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
  return .2126 * r + .7152 * g + .0722 * b;
};
export function contrast(a, b) {
  const [dim, bright] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (bright + .05) / (dim + .05);
}
const isLight = color => brightness(color) > .3;
// Black or white, whichever reads better on top of `color`.
export const readable = color => (contrast(DARK, color) >= contrast(LIGHT, color) ? DARK : LIGHT);

export const lit = design => style.highlight ?? design;
// For words written on white paper, where a light colour could not be read.
export const inked = design => (style.text && !isLight(style.text) ? style.text : design);

// The colours of a caption in a box. The words always stay readable on it.
export function boxed(color, back) {
  const box = style.highlight ?? back, words = style.text ?? (style.highlight ? readable(box) : color);
  if ((!style.text && !style.highlight) || contrast(words, box) >= 2.5) return [words, box];
  return style.highlight ? [readable(box), box] : [words, readable(words)];
}

/* ---------- words ---------- */

export const face = design => FONTS[style.font]?.[1] ?? design;
// The text colour the visitor picked, if they did.
export const picked = () => style.text;

// One piece of text in the font already set. `role` says which of the visitor's colours it takes:
// text, highlight or fixed. A colour that swaps light for dark gets an edge, so it still reads.
export function put(ctx, text, x, y, size, { color = '#fff', role = 'text', max, outline = false } = {}) {
  const own = role === 'text' ? style.text : role === 'highlight' ? style.highlight : null;
  const shown = own ?? color, args = max === undefined ? [text, x, y] : [text, x, y, max];
  if (outline || (own && isLight(own) !== isLight(color))) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * (outline ? .2 : .12);
    ctx.strokeStyle = own && !isLight(own) ? '#fff' : '#000';
    ctx.strokeText(...args);
  }
  ctx.fillStyle = shown;
  ctx.fillText(...args);
}

// Where text designed for height `y` goes, never closer to the edges than `top` and `bottom` allow.
export function moved(y, H, top = .08, bottom = .88) {
  return style.move ? Math.min(Math.max(y + style.move * H, Math.min(y, H * top)), Math.max(y, H * bottom)) : y;
}
