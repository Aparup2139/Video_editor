// The page: photo strip, tile editor, settings, preview player and export.

import { DEFAULTS, HOLD_START, clamp, clampSpot } from './motion.js';
import { cropKey, cropOf, drawPhoto } from './render.js';
import { drawFrame } from './templates.js';
import { followsSong, lengthOf, photosNeeded, snapSeconds, songStart, startOf, timed, framingAt, frontPhotoShape } from './timelines.js';
import { decodeSong, follow, stop, unlock } from './audio.js';
import { detectBeats } from './beats.js';
import { openingLine, photoTip } from './tips.js';
import { moveItem } from './order.js';
import { createHistory, putBack, rowOf } from './history.js';
import { textMoment } from './words.js';
import { COLOURS, FONTS, MOVES, NO_HIGHLIGHT } from './style.js';
import { fitting, matches } from './find.js';
import { FIELDS, FORMATS, GROUPS, formatNeeds, groupOf, wordsOf } from './formats.js';
import { defaultTrack } from './tracks.js';
import { findEmptySpot, fitPhoto, loadAll, loadPhoto } from './photos.js';
import { starterPhotos } from './samples.js';
import { loadPhotos, loadSettings, loadSong, savePhotos, saveSettings, saveSong } from './storage.js';
import { makeVideo } from './encode.js';
import { createScene } from './scene.js';
import { startCoverflow, startEffects, startPhone, calm } from './effects.js';

const $ = id => document.getElementById(id);
const WHOLE = { cx: .5, cy: .5, size: 1 };

let settings = { ...DEFAULTS, ...loadSettings() };
let photos = [];
let selected = 1;
let playing = true;
let time = 0;
let busy = false;
let file = null; // the finished video, as a File
const history = createHistory();
const songs = {}; // template name to { blob, name, bpm, heard, offset, buffer }
const song = () => songs[settings.template];
const chosen = {}; // template name to what the visitor saved, if anything
let tracks = {};   // the songs that ship with the app

const isFormat = () => settings.template in FORMATS;
// The photos in the order a template plays them. A viral format picks from the sample photos so
// that its sample words match the pictures; a visitor's own photos always keep their order.
const cast = (template = settings.template) => {
  const order = photos[0]?.sample && FORMATS[template]?.sample;
  return order && photos.length > Math.max(...order) ? order.map(i => photos[i]) : photos;
};
// The settings of a template, with the time each photo stays.
const plan = (template = settings.template) => timed(cast(template), template === settings.template ? settings : { ...settings, template });
const total = () => lengthOf(cast().length, plan());
const say = text => { $('status').textContent = text; };

/* ---------- preview player ---------- */

function paint() {
  const view = $('view');
  drawFrame(view.getContext('2d'), view.width, view.height, time, cast(), settings);
  if (document.body.classList.contains('editing')) $('peek').getContext('2d').drawImage(view, 0, 0, $('peek').width, $('peek').height);
  $('seek').value = time / total();
  $('clock').textContent = time.toFixed(1) + 's';
}

let last = 0;
function tick(now) {
  const step = Math.min(.1, (now - last) / 1000);
  last = now;
  if (playing && !busy && photos.length) {
    time += step;
    if (time >= total()) time = 0;
    if (onScreen.has($('view')) || document.body.classList.contains('editing')) paint();
  }
  if (!busy && photos.length) decorate(now);
  if (drag?.active && drag.scroll) { strip.scrollLeft += drag.scroll; aim(); }
  follow(song()?.buffer, song() ? songStart(song().offset, plan()) + time : 0, playing && !busy && photos.length > 0);
  requestAnimationFrame(tick);
}

function setPlaying(value) {
  playing = value;
  $('play').textContent = value ? 'Pause' : 'Play';
}

// Go to just before the selected photo takes over.
function jumpToSelected() {
  if (busy) return;
  const shown = cast();
  time = startOf(Math.max(0, shown.indexOf(photos[selected])), plan(), shown.length);
  if (!playing) paint();
}

/* ---------- the moving page around the tool ---------- */

const onScreen = new Set(); // which of the watched elements can be seen
const watcher = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) isIntersecting ? onScreen.add(target) : onScreen.delete(target);
  runScene();
});
let scene = null;      // the 3D drum, once it has loaded
let drumPaused = false;
let hovered = null;    // the template card under the pointer
let hoveredSince = 0;

// The drum rests while it is out of sight, and while a video is being made.
const runScene = () => scene?.run(onScreen.has($('scene')) && !busy && !drumPaused);

function decorate(now) {
  if (calm) return;
  // The picked card plays along with the preview, and the one under the pointer plays by itself.
  if (onScreen.has($('picker'))) {
    const picked = $('picker').querySelector('[aria-pressed=true]');
    if (picked && playing) drawCard(picked, time);
    if (hovered && hovered !== picked) drawCard(hovered, (now - hoveredSince) / 1000);
  }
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

// The fonts the templates write with. A canvas does not wait for a font by itself.
const loadFonts = () => Promise.allSettled(['400 40px Inter', '800 40px "Host Grotesk"'].map(font => document.fonts.load(font)));

// Photos and finished-looking frames of each template take turns around the drum.
function fillDrum() {
  if (!scene || !photos.length) return;
  const step = Math.max(1, photos.length / 11);
  const cards = Array.from({ length: Math.min(11, photos.length) }, (_, i) => forDrum(photos[Math.floor(i * step)]));
  const bright = [...photos].sort((a, b) => vividness(b) - vividness(a)).slice(0, 6);
  scene.setFills(photos.filter(p => bright.includes(p)).map(p => forDrum(p, innerWidth < 700 ? 900 : 1400)));
  // A spread of the templates: every one of them would be more than the drum, or a phone, can hold.
  const all = [...$('picker').children].filter(card => card.value !== 'zoom'), stride = Math.max(1, all.length / 11);
  const frames = Array.from({ length: Math.min(11, all.length) }, (_, i) => all[Math.floor(i * stride)].querySelector('canvas'));
  scene.setPictures(Array.from({ length: Math.max(cards.length, frames.length) * 2 }, (_, i) => {
    const from = i % 2 ? frames : cards;
    return from[(i >> 1) % from.length];
  }));
}

/* ---------- drawing the controls ---------- */

// A viral format can be made from a single photo.
const fewest = () => (isFormat() ? 1 : 2);

function refresh() {
  // A song timed by hand brings its beat, for as long as its speed is left alone.
  settings.songBeat = song()?.beat && settings.bpm === song().heard ? song().beat : null;
  const n = photos.length;
  selected = Math.min(selected, Math.max(0, n - 1));

  $('count').textContent = photos[0]?.sample
    ? 'These are sample photos. Add your own to replace them.'
    : n ? `${n} ${n > 1 ? 'photos' : 'photo'}, ${total().toFixed(1)} seconds. ${openingLine(settings.template)}`
      : `Add at least ${fewest() > 1 ? 'two photos' : 'one photo'}.`;
  $('tip').textContent = photoTip(settings.template, photos[0]?.sample ? 0 : n, isFormat() ? formatNeeds(settings) : photosNeeded(settings), followsSong(settings));
  $('strip').replaceChildren(...photos.map(thumbnail));

  $('add').disabled = $('addSong').disabled = busy;
  $('removeSong').disabled = busy;
  $('removeSong').hidden = !song();
  $('defaultSong').disabled = busy;
  $('defaultSong').hidden = !tracks[settings.template] || Boolean(song()?.bundled);
  $('songInfo').textContent = song()
    ? `${song().bundled ? 'Default song' : `${song().name}, saved for this template`}: ${song().bpm} BPM. Photo changes follow the beat.`
    : 'Add a song, or a video clip to borrow its sound, for this template. It stays on this device.';
  $('earlier').disabled = busy || selected < 1;
  $('later').disabled = busy || selected >= n - 1;
  $('remove').disabled = busy || !n;
  $('make').disabled = busy || n < fewest();
  $('auto').disabled = $('reset').disabled = busy;
  $('cover').disabled = busy || !n;
  $('undo').disabled = busy || !history.canUndo;
  $('redo').disabled = busy || !history.canRedo;

  for (const key of Object.keys(DEFAULTS)) {
    const input = $(key);
    input.disabled = busy;
    if (document.activeElement !== input || !TEXT.includes(key) || key === 'template') input.value = settings[key];
  }
  if (isFormat()) for (const field of FIELDS) {
    const input = $(field), label = FORMATS[settings.template].labels[field];
    input.disabled = busy;
    input.parentElement.hidden = !label;
    $(`${field}Label`).textContent = label ?? '';
    if (document.activeElement !== input) input.value = wordsOf(settings)[field];
  }
  $('secondsOut').textContent = settings.seconds.toFixed(2);
  $('tileOut').textContent = (settings.tile * 100).toFixed(1) + '% of the width';
  $('bpmOut').textContent = settings.bpm;
  for (const [input, count] of counters) count.textContent = `${input.value.length}/${input.maxLength}`;
  for (const card of $('picker').children) {
    const picked = card.value === settings.template, was = card.getAttribute('aria-pressed') === 'true';
    card.setAttribute('aria-pressed', picked);
    card.disabled = busy;
    if (picked && !was) coverflow.centre(card);
    if (!picked && was && photos.length) drawCard(card);
  }
  $('prevLook').disabled = $('nextLook').disabled = busy || !shownCards().length;
  $('heroAdd').disabled = $('motion').disabled = busy;
  runScene();
  drawPosters();

  // Show only the controls the picked template uses.
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = !el.dataset.for.split(' ').some(name => name === settings.template || (name === 'viral' && isFormat()));
  const credits = { theend: settings.endCredits, chapter: settings.endCredits, rewind: settings.rewindCredits }[settings.template];
  $('nameWarning').hidden = !credits?.includes('your name') || Boolean(settings.name.trim());
  const magazine = settings.template === 'magazine';
  $('leftLabel').textContent = magazine ? 'Magazine name' : 'Text on the left';
  $('rightLabel').textContent = magazine ? 'Headline' : 'Text on the right';
  drawEditor();
  drawCrop();
  showPhoto();
  showStyle();
  suggest();
}

/* ---------- template cards ---------- */

// Which piece of text each card is pictured at.
const POSTERS = { remember: 'title', goodbye: 'year', theend: 'curtain', rewind: 'year', wordcut: 'signoff', collage: 'caption', bigyear: 'year', chapter: 'curtain', finale: 'year', flight: 'year', frontpage: 'year' };
let pictured = []; // the photos the cards were last drawn from

for (const [id, { name, note }] of Object.entries(FORMATS)) {
  const option = new Option(name, id);
  option.dataset.note = note;
  $('template').append(option);
}
if (![...$('template').options].some(option => option.value === settings.template)) settings.template = DEFAULTS.template;

for (const option of $('template').options) {
  const card = document.createElement('button');
  card.value = option.value;
  const canvas = document.createElement('canvas'), note = document.createElement('small');
  const face = document.createElement('span'), name = document.createElement('strong');
  canvas.width = 270;
  canvas.height = 480;
  face.className = 'face';
  name.textContent = option.textContent;
  note.textContent = option.dataset.note;
  face.append(canvas, name, note);
  card.append(face);
  card.onclick = () => {
    $('template').value = option.value;
    $('template').dispatchEvent(new Event('input'));
  };
  card.onpointerenter = e => { if (e.pointerType === 'mouse') { hovered = card; hoveredSince = performance.now(); } };
  card.onpointerleave = () => {
    if (hovered !== card) return;
    hovered = null;
    if (photos.length) drawCard(card);
  };
  $('picker').append(card);
}
const coverflow = startCoverflow($('picker'));

// Buttons that show one kind of template at a time, and a search over all of them.
let group = 'all';
let fits = null; // the templates that suit the visitor's photos: { count, exact, templates }
function showGroup(next) {
  group = next;
  $('find').value = '';
  filterCards();
}
function filterCards() {
  const query = $('find').value.trim();
  for (const button of $('groups').children) button.setAttribute('aria-pressed', !query && button.value === group);
  for (const card of $('picker').children) {
    card.hidden = query ? !matches(query, card.value, card.querySelector('strong').textContent, card.querySelector('small').textContent)
      : group === 'fits' ? !fits.templates.includes(card.value) : group !== 'all' && groupOf(card.value) !== group;
  }
  const found = shownCards().length;
  $('found').textContent = query ? (found ? `${found} ${found > 1 ? 'templates match' : 'template matches'} “${query}”.` : `No template matches “${query}”. Try another word.`)
    : group === 'fits' ? (fits.exact ? `These suit ${photoCount(fits.count)}.` : `Nothing suits exactly ${photoCount(fits.count)}. These come closest.`) : '';
  $('prevLook').disabled = $('nextLook').disabled = busy || !found;
  if (!found) return;
  const picked = [...$('picker').children].find(card => card.value === settings.template);
  coverflow.centre(picked.hidden ? shownCards()[0] : picked, false);
  coverflow.pose();
}
const photoCount = n => `${n} ${n > 1 ? 'photos' : 'photo'}`;
const shownCards = () => [...$('picker').children].filter(card => !card.hidden);
for (const [value, label] of [['all', 'All'], ...Object.entries(GROUPS)]) {
  const button = document.createElement('button'), count = document.createElement('small');
  button.value = value;
  button.textContent = label;
  count.textContent = [...$('picker').children].filter(card => value === 'all' || groupOf(card.value) === value).length;
  button.append(' ', count);
  button.setAttribute('aria-pressed', value === group);
  button.onclick = () => showGroup(value);
  $('groups').append(button);
}
$('find').oninput = filterCards;
$('find').onkeydown = e => {
  if (e.key === 'Escape') showGroup(group);
  if (e.key === 'Enter' && !busy) shownCards()[0]?.click();
};

// Offers the templates that suit the visitor's photos. Worked out again only when their number
// changes, so that a card does not vanish while its words are being edited.
function suggest() {
  const count = photos[0]?.sample ? 0 : photos.length;
  if (count !== (fits?.count ?? 0)) {
    fits = count ? { count, ...fitting([...$('template').options].map(option => option.value), count, settings) } : null;
    $('groups').querySelector('[value=fits]')?.remove();
    if (fits) {
      const button = document.createElement('button'), number = document.createElement('small');
      button.value = 'fits';
      button.textContent = `${fits.exact ? 'Fits' : 'Closest to'} your ${photoCount(count)}`;
      number.textContent = fits.templates.length;
      button.append(' ', number);
      button.onclick = () => showGroup('fits');
      $('groups').children[0].after(button);
    }
    if (group === 'fits') { if (!fits) group = 'all'; filterCards(); }
  }
  $('suggest').hidden = !fits;
  $('suggest').disabled = busy;
  if (fits) $('suggest').textContent = `See ${fits.templates.length} ${fits.templates.length > 1 ? 'templates' : 'template'} ${fits.exact ? 'that fit' : 'closest to'} ${photoCount(count)}`;
}
$('suggest').onclick = () => {
  showGroup('fits');
  $('looks').scrollIntoView({ behavior: calm ? 'instant' : 'smooth' });
};

// One template card at `at` seconds, or at the moment that shows it best.
function drawCard(card, at = null) {
  const look = plan(card.value), canvas = card.querySelector('canvas');
  const shown = cast(card.value), length = lengthOf(shown.length, look), format = FORMATS[card.value];
  const poster = format ? textMoment(format.poster ?? 'lines', shown.length, look) ?? textMoment('head', shown.length, look)
    : textMoment(POSTERS[card.value] ?? 'left', shown.length, look);
  drawFrame(canvas.getContext('2d'), canvas.width, canvas.height, at === null ? poster ?? length / 2 : at % length, shown, look);
}

// The arrows pick the template beside this one.
const stepLook = by => {
  const cards = shownCards(), now = cards.findIndex(card => card.value === settings.template);
  cards[now < 0 ? 0 : (now + by + cards.length) % cards.length]?.click();
};
$('prevLook').onclick = () => stepLook(-1);
$('nextLook').onclick = () => stepLook(1);

// Redrawn only when the photos change, not on every edit.
function drawPosters() {
  if (!photos.length || (photos.length === pictured.length && photos.every((p, i) => p === pictured[i]))) return;
  pictured = [...photos];
  for (const card of $('picker').children) drawCard(card);
  fillDrum();
}

/* ---------- edit tabs and text boxes ---------- */

for (const tab of document.querySelectorAll('[data-tab]')) tab.onclick = () => {
  for (const other of document.querySelectorAll('[data-tab]')) other.setAttribute('aria-pressed', other === tab);
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== tab.dataset.tab;
};

const words = document.querySelector('[data-panel=words]');
const counters = [...words.querySelectorAll('input')].map(input => {
  const count = document.createElement('small');
  count.className = 'count';
  input.previousElementSibling.append(count);
  return [input, count];
});

// While a text box is in use the preview holds still on the moment that shows it.
let resume = false;
words.addEventListener('focusin', e => {
  const at = textMoment(e.target.id, cast().length, plan());
  if (at === null || !photos.length || busy) return;
  if (!document.body.classList.contains('editing')) resume = playing;
  document.body.classList.add('editing');
  setPlaying(false);
  time = at;
  paint();
});
words.addEventListener('focusout', e => {
  if (words.contains(e.relatedTarget) && e.relatedTarget.matches('input, textarea')) return;
  if (!document.body.classList.contains('editing')) return;
  document.body.classList.remove('editing');
  if (resume) setPlaying(true);
});

// The strip is rebuilt on every change, even a typed letter, so its pictures are kept.
const pictures = new WeakMap();
function thumbPicture(photo) {
  const key = `${settings.shape} ${cropKey(photo)}`, kept = pictures.get(photo);
  if (kept?.key === key) return kept.canvas;
  const canvas = document.createElement('canvas'), crop = cropOf(photo, settings.shape);
  canvas.width = 184;
  canvas.height = 138;
  const mip = photo.mips.find(m => m.width < 700) ?? photo.mips[0], k = mip.width / photo.w;
  const h = Math.min(crop.h, crop.w * .75), w = h / .75;
  canvas.getContext('2d').drawImage(mip,
    (crop.x + (crop.w - w) / 2) * k, (crop.y + (crop.h - h) / 2) * k, w * k, h * k, 0, 0, 184, 138);
  pictures.set(photo, { key, canvas });
  return canvas;
}

function thumbnail(photo, i) {
  const number = document.createElement('b');
  number.textContent = i + 1;
  const button = document.createElement('button');
  button.append(thumbPicture(photo), number);
  if (photo.hold !== 1) {
    const hold = document.createElement('b');
    hold.className = 'hold';
    hold.textContent = `${photo.hold}×`;
    button.append(hold);
  }
  button.setAttribute('aria-pressed', i === selected);
  button.setAttribute('aria-label', `Photo ${i + 1}`);
  button.onclick = () => { selected = i; refresh(); jumpToSelected(); };
  return button;
}

function drawEditor() {
  const canvas = $('editor'), photo = photos[selected];
  canvas.hidden = !photo;
  if (!photo) return;
  const { shape, tile } = settings, W = 1000, H = Math.round(W * shape);
  canvas.width = W;
  canvas.height = H;
  canvas.classList.toggle('tall', shape > 1);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  drawPhoto(ctx, photos, selected, WHOLE, { x: 0, y: 0, w: W, h: H }, settings);

  $('auto').hidden = selected === 0;
  $('editorTitle').textContent = selected ? `Where photo ${selected} appears in photo ${selected + 1}` : 'Photo 1 opens the reel';
  $('editorHelp').textContent = selected
    ? 'Tap or drag on the photo. Plain areas like sky, fog or water look best, because that patch fills the screen when the zoom starts.'
    : 'Nothing appears inside this one. Pick another photo above to place a small photo in it.';
  if (selected) {
    const [x, y] = clampSpot(photo.spot, tile), w = tile * W, h = w * shape;
    ctx.lineWidth = 5;
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent');
    ctx.strokeRect(x * W - w / 2 - 4, y * H - h / 2 - 4, w + 8, h + 8);
  }
}

/* ---------- one photo: its crop and its time ---------- */

// The shape of the picture the photo has to fill.
const frameShape = () => (['zoom', 'collage'].includes(settings.template) ? settings.shape
  : ['remember', 'goodbye', 'theend', 'rewind', 'wordcut', 'bigyear', 'chapter', 'flight'].includes(settings.template) ? settings.frame
  : settings.template === 'frontpage' ? frontPhotoShape(settings.frame) : 16 / 9);

function drawCrop() {
  const canvas = $('crop'), photo = photos[selected];
  $('photoPanel').hidden = !photo;
  if (!photo) return;
  const k = Math.min(900 / photo.w, 900 / photo.h), W = Math.round(photo.w * k), H = Math.round(photo.h * k);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d'), crop = cropOf(photo, frameShape());
  const [x, y, w, h] = [crop.x, crop.y, crop.w, crop.h].map(v => v * k);
  ctx.drawImage(photo.mips.findLast(mip => mip.width >= W) ?? photo.mips[0], 0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,.62)';
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(x, y, w, h);
  ctx.fill('evenodd');
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#fff';
  ctx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
}

// Whether a longer time for this photo would change the reel. Some templates share one beat
// between many photos, and some do not use every photo.
function holdMatters(photo) {
  const shown = cast(), at = shown.indexOf(photo), length = hold => lengthOf(shown.length, { ...settings, holds: shown.map((_, i) => (i === at ? hold : 1)) });
  return length(4) > length(1);
}

function showPhoto() {
  const photo = photos[selected];
  if (!photo) return;
  const free = holdMatters(photo);
  $('photoTitle').textContent = `Photo ${selected + 1}`;
  $('photoZoom').value = photo.zoom;
  $('zoomOut').textContent = `${photo.zoom.toFixed(1)}×`;
  $('hold').value = photo.hold;
  $('photoZoom').disabled = $('resetPhoto').disabled = $('fillScreen').disabled = busy;
  $('hold').disabled = busy || !free;
  $('holdNote').textContent = free ? '' : settings.template === 'wordcut' ? 'Here the words set the time. To hold one longer, write (2) after it.'
    : settings.template === 'collage' ? 'Here every photo lands on the beat, so times are shared.' : 'This photo has no time of its own in this template.';
  $('wholeNote').hidden = settings.template === 'zoom' || settings.fit === 'fill';
}

// Keeps the preview on the photo being changed.
let resumeAfterCrop = false;
function holdOnPhoto() {
  const shown = cast();
  resumeAfterCrop = playing;
  setPlaying(false);
  time = Math.min(total() - .05, framingAt(Math.max(0, shown.indexOf(photos[selected])), plan(), shown.length));
}
function cropChanged(tag) {
  pictured = []; // every card shows this photo
  changed(tag);
  if (resumeAfterCrop) setPlaying(true);
  resumeAfterCrop = false;
}
function moveCrop(dx, dy) {
  const photo = photos[selected], crop = cropOf(photo, frameShape()), room = [photo.w - crop.w, photo.h - crop.h];
  photo.focus = photo.focus.map((at, i) => (room[i] > 1 ? clamp(at + [dx, dy][i] / room[i], 0, 1) : at));
  drawCrop();
  paint();
}

let grip = null; // where the crop was last dragged from
$('crop').onpointerdown = e => {
  if (busy || !e.isPrimary || e.button) return;
  grip = [e.clientX, e.clientY];
  $('crop').setPointerCapture(e.pointerId);
  holdOnPhoto();
  paint();
};
$('crop').onpointermove = e => {
  if (!grip || !e.isPrimary) return;
  const k = photos[selected].w / $('crop').getBoundingClientRect().width;
  moveCrop((e.clientX - grip[0]) * k, (e.clientY - grip[1]) * k);
  grip = [e.clientX, e.clientY];
};
$('crop').onpointerup = $('crop').onpointercancel = () => {
  if (!grip) return;
  grip = null;
  cropChanged();
};
$('crop').onkeydown = e => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!step || busy) return;
  e.preventDefault();
  holdOnPhoto();
  moveCrop(...step.map(v => v * photos[selected].w * .02));
  cropChanged('crop');
};
$('photoZoom').oninput = e => {
  if (!grip && !resumeAfterCrop) holdOnPhoto();
  photos[selected].zoom = +e.target.value;
  $('zoomOut').textContent = `${photos[selected].zoom.toFixed(1)}×`;
  drawCrop();
  paint();
};
$('photoZoom').onchange = () => cropChanged('photoZoom');
$('hold').oninput = e => { photos[selected].hold = +e.target.value; changed(); jumpToSelected(); };
$('fillScreen').onclick = () => { settings.fit = 'fill'; cropChanged(); };
$('resetPhoto').onclick = () => { Object.assign(photos[selected], { focus: [.5, .5], zoom: 1, hold: 1 }); cropChanged(); };

/* ---------- style ---------- */

const styleOf = () => settings.styles?.[settings.template] ?? {};
function restyle(change) {
  settings.styles = { ...settings.styles, [settings.template]: { ...styleOf(), ...change } };
  changed(`style ${Object.keys(change)}`);
}
for (const [value, [name, family]] of Object.entries(FONTS)) {
  const option = new Option(name, value);
  option.style.fontFamily = family;
  $('styleFont').append(option);
}
$('styleFont').oninput = e => restyle({ font: e.target.value || undefined });
$('styleMove').oninput = e => restyle({ move: Math.abs(e.target.value) < .015 ? 0 : +e.target.value });
$('resetStyle').onclick = () => {
  settings.styles = { ...settings.styles, [settings.template]: {} };
  changed();
};

const NAMES = ['White', 'Black', 'Yellow', 'Orange', 'Red', 'Pink', 'Purple', 'Blue', 'Green'];
for (const [id, part] of [['styleText', 'text'], ['styleHighlight', 'highlight']]) {
  const none = document.createElement('button'), custom = document.createElement('input');
  none.textContent = 'As designed';
  none.value = '';
  custom.type = 'color';
  custom.setAttribute('aria-label', 'Another colour');
  custom.oninput = () => restyle({ [part]: custom.value });
  const swatches = COLOURS.map((colour, i) => {
    const swatch = document.createElement('button');
    swatch.className = 'swatch';
    swatch.value = colour;
    swatch.setAttribute('aria-label', NAMES[i]);
    swatch.style.setProperty('--swatch', colour);
    return swatch;
  });
  for (const button of [none, ...swatches]) button.onclick = () => restyle({ [part]: button.value || undefined });
  $(id).append(none, ...swatches, custom);
}

function showStyle() {
  const style = styleOf(), move = style.move ?? 0;
  $('styleFont').value = style.font ?? '';
  $('styleMove').value = move;
  $('moveOut').textContent = move ? `${Math.round(Math.abs(move) * 100)}% ${move < 0 ? 'higher' : 'lower'}` : 'as designed';
  $('moveBox').hidden = !MOVES.has(settings.template);
  $('styleHighlight').hidden = NO_HIGHLIGHT.has(settings.template);
  for (const [id, colour = ''] of [['styleText', style.text], ['styleHighlight', style.highlight]]) {
    for (const button of $(id).querySelectorAll('button')) button.setAttribute('aria-pressed', button.value === colour);
    const custom = $(id).querySelector('input');
    custom.classList.toggle('on', Boolean(colour) && !COLOURS.includes(colour));
    if (colour) custom.value = colour;
  }
  for (const control of [$('styleFont'), $('styleMove'), $('resetStyle'), ...document.querySelectorAll('.colours button, .colours input')]) control.disabled = busy;
}

/* ---------- changes ---------- */

function turnPhone(toVideo) {
  $('phone').classList.toggle('flipped', toVideo);
  $('phone').parentElement.parentElement.classList.toggle('showing', toVideo);
  $('phone').querySelector('.back').inert = !toVideo;
  $('flip').textContent = toVideo ? 'Turn the phone back' : 'Show the finished video';
  if (toVideo) setPlaying(false); else $('result').pause();
}

function forgetVideo() {
  turnPhone(false);
  if ($('save').href) URL.revokeObjectURL($('save').href);
  file = null;
  $('done').hidden = true;
  $('save').removeAttribute('href');
  $('result').removeAttribute('src');
}

// `tag` names the control, for one that makes many small changes in a row (see history.js).
function changed(tag = null, keep = step => history.add(step, tag)) {
  if (song()) {
    settings.bpm = song().bpm;
    settings.seconds = snapSeconds(settings.seconds, settings.bpm);
  }
  forgetVideo();
  say('');
  keep(snapshot());
  saveSettings(settings);
  savePhotos(photos);
  refresh();
  if (!playing) paint();
}

/* ---------- undo ---------- */

// Everything a visitor can change. Songs are copied, since their speed is changed in place.
function snapshot() {
  const { songBeat, ...kept } = settings; // worked out from the song
  return {
    settings: kept, photos: photos.map(rowOf), selected, chosen: { ...chosen },
    songs: Object.fromEntries(Object.entries(songs).map(([template, song]) => [template, { ...song }])),
  };
}

function restore(step) {
  if (!step) return;
  document.activeElement?.blur(); // a box in use would keep its text
  const before = snapshot(), looks = rows => rows.map(({ photo, ...fields }) => [photo.mips[0].width, fields]);
  settings = { ...step.settings };
  photos = step.photos.map(putBack);
  selected = step.selected;
  for (const template of new Set([...Object.keys(chosen), ...Object.keys(before.songs), ...Object.keys(step.songs)])) {
    const was = before.songs[template], old = step.songs[template];
    chosen[template] = step.chosen[template];
    // A default song that had not loaded yet at that step stays, unless it was turned off.
    if (old) songs[template] = { ...old };
    else if (!(was?.bundled && defaultTrack(tracks, template, chosen[template]))) delete songs[template];
    if (before.chosen[template] !== chosen[template] || was?.bpm !== songs[template]?.bpm)
      saveSong(template, songs[template]?.bundled ? null : songs[template] ?? chosen[template]);
  }
  if (!song()) stop();
  // The cards show every photo's crop, so they are drawn again if one changed.
  if (JSON.stringify(looks(before.photos)) !== JSON.stringify(looks(step.photos))) pictured = [];
  changed(null, () => {});
  if (time >= total()) time = 0;
  paint();
  loadDefault();
}
const still = () => busy || grip || dragging || drag; // in the middle of something
const undo = () => { if (!still() && history.canUndo) { restore(history.undo()); say('Undone.'); } };
const redo = () => { if (!still() && history.canRedo) { restore(history.redo()); say('Redone.'); } };
$('undo').onclick = undo;
$('redo').onclick = redo;
addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.target.matches?.('input:not([type=range], [type=color]), textarea')) return; // text boxes have their own
  const key = e.key.toLowerCase();
  if (key !== 'z' && !(key === 'y' && e.ctrlKey)) return;
  e.preventDefault();
  if (key === 'y' || e.shiftKey) redo(); else undo();
});

async function addFiles(files) {
  if (busy || !files.length) return;
  busy = true;
  refresh();
  say('Reading your photos…');
  const count = (photos[0]?.sample ? 0 : photos.length) + files.length;
  if (count > files.length) {
    const fitted = photos.map(p => fitPhoto(p, settings, count));
    history.swap(new Map(photos.map((p, i) => [p, fitted[i]])));
    photos = fitted;
  }
  let read = 0;
  const added = (await loadAll(files, f => loadPhoto(f, settings, {}, count),
    () => say(`Reading your photos… ${++read} of ${files.length}`))).filter(Boolean);
  const failed = files.length - added.length;
  busy = false;
  if (added.length) {
    const first = photos[0]?.sample;
    if (first) photos = [];
    selected = photos.length || 1;
    photos.push(...added);
    time = 0;
    changed(null, first ? step => history.reset(step) : undefined); // there is no going back to the samples
  }
  say(failed ? `${failed} ${failed > 1 ? 'files' : 'file'} could not be opened. JPG, PNG, WebP and HEIC photos work.` : '');
  refresh();
  paint();
}

async function addSong(f) {
  if (busy || !f) return;
  busy = true;
  refresh();
  say('Listening for the beat…');
  let message = '';
  const template = settings.template;
  try {
    const buffer = await decodeSong(f);
    const found = detectBeats(buffer.getChannelData(0), buffer.sampleRate);
    if (found) {
      songs[template] = { blob: f, name: f.name, buffer, ...found, heard: found.bpm };
      chosen[template] = songs[template];
      time = 0;
      saveSong(template, songs[template]);
    } else message = 'No beat found in that song. Try another one.';
  } catch { message = 'No sound could be read from that file. MP3, M4A, WAV and MP4 work best.'; }
  busy = false;
  changed();
  say(message);
  paint();
}

// Loads the shipped song for this template, unless the visitor has made their own choice.
async function loadDefault() {
  const template = settings.template, entry = defaultTrack(tracks, template, chosen[template]);
  if (busy || songs[template] || !entry) return;
  busy = true;
  refresh();
  say('Loading the song…');
  let message = '';
  try {
    const response = await fetch(`tracks/${encodeURIComponent(entry.file)}`);
    if (!response.ok) throw new Error(response.status);
    const blob = await response.blob(), buffer = await decodeSong(blob);
    const found = entry.bpm ? { bpm: entry.bpm, offset: entry.offset ?? 0 } : detectBeats(buffer.getChannelData(0), buffer.sampleRate);
    if (found) songs[template] = { blob, name: entry.name ?? entry.file, buffer, ...found, heard: found.bpm, beat: entry.beat, bundled: true };
  } catch { message = 'The default song could not be loaded.'; }
  busy = false;
  changed(null, step => history.amend(step));
  say(message);
  paint();
}

// Keeps the visitor's own songs. A shipped one is not copied into their browser.
function keepSong(template) {
  if (!songs[template].bundled) saveSong(template, songs[template]);
}

function moveTo(from, to) {
  photos = moveItem(photos, from, to);
  selected = to;
  changed();
}
const movePhoto = step => moveTo(selected, selected + step);

/* ---------- dragging photos into a new order ---------- */

const strip = $('strip');
const EDGE = 40; // this close to an end of the strip, it scrolls while dragging
let drag = null;

const thumbs = () => [...strip.children];

function startDrag() {
  drag.active = true;
  thumbs()[drag.from]?.classList.add('dragging');
}

// Marks the photo under the pointer as the place to drop.
function aim() {
  const over = document.elementFromPoint(drag.x, drag.y)?.closest('#strip button');
  drag.to = over ? thumbs().indexOf(over) : drag.from;
  thumbs().forEach((button, i) => button.classList.toggle('target', i === drag.to && i !== drag.from));
}

function endDrag() {
  if (!drag) return;
  clearTimeout(drag.timer);
  for (const button of thumbs()) button.classList.remove('dragging', 'target');
  drag = null;
}

strip.onpointerdown = e => {
  const button = e.target.closest('button');
  if (!button || busy || !e.isPrimary || e.button) return;
  const from = thumbs().indexOf(button);
  drag = { from, to: from, id: e.pointerId, x: e.clientX, y: e.clientY, active: false, scroll: 0 };
  // A finger has to hold still first, so that a swipe still scrolls the strip.
  if (e.pointerType === 'touch') drag.timer = setTimeout(startDrag, 300);
};
addEventListener('pointermove', e => {
  if (drag?.id !== e.pointerId) return;
  if (!drag.active) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    if (e.pointerType === 'touch') return endDrag();
    startDrag();
  }
  const box = strip.getBoundingClientRect();
  drag.x = e.clientX;
  drag.y = e.clientY;
  drag.scroll = e.clientX < box.left + EDGE ? -8 : e.clientX > box.right - EDGE ? 8 : 0;
  aim();
});
addEventListener('pointerup', e => {
  if (drag?.id !== e.pointerId) return;
  const { from, to, active } = drag;
  endDrag();
  if (!active || to === from || busy) return;
  moveTo(from, to);
  paint();
  jumpToSelected();
});
addEventListener('pointercancel', endDrag);
strip.addEventListener('touchmove', e => { if (drag?.active) e.preventDefault(); }, { passive: false });
strip.oncontextmenu = e => e.preventDefault(); // a long press must not open a menu

$('play').onclick = () => setPlaying(!playing);
$('seek').oninput = e => { setPlaying(false); time = e.target.value * total(); paint(); };

// Some computers leave HEIC out of “images”. Phones do not, and an iPhone asked for HEIC would stop making JPGs itself.
if (!matchMedia('(pointer: coarse)').matches) $('file').accept += ',.heic,.heif';
$('add').onclick = () => $('file').click();
$('heroAdd').onclick = () => { $('file').click(); $('file').addEventListener('change', () => $('studio').scrollIntoView({ behavior: calm ? 'instant' : 'smooth' }), { once: true }); };
$('spin').onclick = () => {
  drumPaused = !drumPaused;
  $('spin').textContent = drumPaused ? 'Turn the drum' : 'Pause';
  runScene();
};
$('motion').textContent = calm ? 'Turn on all animation' : 'Less animation';
$('motion').onclick = () => {
  try { localStorage.setItem('recap-motion', calm ? 'full' : 'calm'); } catch { return say('This browser cannot remember that choice.'); }
  location.reload();
};
$('flip').onclick = () => turnPhone(!$('phone').classList.contains('flipped'));
$('file').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
$('earlier').onclick = () => movePhoto(-1);
$('later').onclick = () => movePhoto(1);
$('remove').onclick = () => { photos.splice(selected, 1); time = 0; changed(); paint(); };

const page = document.documentElement;
page.addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('over'); });
page.addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
page.addEventListener('drop', async e => {
  e.preventDefault();
  $('drop').classList.remove('over');
  const files = [...e.dataTransfer.files], isAudio = f => /^(audio|video)\//.test(f.type); // a video clip lends its sound
  await addSong(files.find(isAudio));
  addFiles(files.filter(f => !isAudio(f)));
});

$('addSong').onclick = () => $('song').click();
$('song').onchange = e => { addSong(e.target.files[0]); e.target.value = ''; };
$('removeSong').onclick = () => {
  const template = settings.template;
  delete songs[template];
  chosen[template] = tracks[template] ? { removed: true } : null;
  saveSong(template, chosen[template]);
  stop();
  changed();
};
$('defaultSong').onclick = () => {
  const template = settings.template;
  delete songs[template];
  chosen[template] = null;
  saveSong(template, null);
  stop();
  loadDefault();
};
for (const event of ['pointerdown', 'keydown']) addEventListener(event, unlock);
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

const TEXT = ['left', 'right', 'template', 'title', 'year', 'ending', 'credits', 'farewell', 'fit', 'curtain', 'endCredits', 'rewindCredits', 'name', 'script', 'signoff', 'caption', 'wrapWords', 'hook', 'recapWord', 'transition', 'welcomeWord', 'scrollCredits'];
for (const key of Object.keys(DEFAULTS)) {
  $(key).oninput = e => {
    settings[key] = TEXT.includes(key) ? e.target.value : +e.target.value;
    // A tempo moved by hand belongs to this template's song.
    if (key === 'bpm' && song()) {
      song().bpm = settings.bpm;
      keepSong(settings.template);
    }
    changed(key);
  };
}
// A format's words are kept apart from the other settings, a set for each format.
for (const field of FIELDS) $(field).oninput = e => {
  const { template } = settings;
  settings.formats = { ...settings.formats, [template]: { ...settings.formats?.[template], [field]: e.target.value } };
  changed(field);
};
$('reset').onclick = () => {
  settings = { ...DEFAULTS, template: settings.template };
  if (song()) {
    song().bpm = song().heard ?? song().bpm;
    keepSong(settings.template);
  }
  changed();
};
$('template').addEventListener('input', () => {
  time = 0;
  setPlaying(true);
  loadDefault();
  // The new template fades in on the phone.
  if (!calm) $('view').animate([{ opacity: 0, transform: 'scale(1.05)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.16, 1, .3, 1)' });
});
$('auto').onclick = () => { photos[selected].spot = findEmptySpot(photos[selected], settings); changed(); jumpToSelected(); };

/* ---------- placing the tile ---------- */

const editor = $('editor');
let dragging = false;

function placeAt(e) {
  const box = editor.getBoundingClientRect();
  photos[selected].spot = clampSpot([(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height], settings.tile);
  drawEditor();
}
editor.onpointerdown = e => {
  if (!selected || busy) return;
  dragging = true;
  editor.setPointerCapture(e.pointerId);
  placeAt(e);
};
editor.onpointermove = e => { if (dragging) placeAt(e); };
editor.onpointerup = editor.onpointercancel = () => {
  if (!dragging) return;
  dragging = false;
  changed();
  jumpToSelected();
};
editor.onkeydown = e => {
  const step = { ArrowLeft: [-.01, 0], ArrowRight: [.01, 0], ArrowUp: [0, -.01], ArrowDown: [0, .01] }[e.key];
  if (!step || !selected || busy) return;
  e.preventDefault();
  const [x, y] = photos[selected].spot;
  photos[selected].spot = clampSpot([x + step[0], y + step[1]], settings.tile);
  changed('spot');
};

/* ---------- making the video ---------- */

$('make').onclick = async () => {
  busy = true;
  stop();
  unlock();
  forgetVideo();
  refresh();
  $('progress').value = 0;
  $('progress').hidden = false;
  $('phone').classList.add('making');
  say('Making the video. Keep this tab open.');
  try {
    await loadFonts();
    const track = song() && { buffer: song().buffer, start: songStart(song().offset, plan()) };
    const { blob, ext, sound } = await makeVideo(cast(), settings, value => {
      $('progress').value = value;
      $('phone').style.setProperty('--made', value);
    }, track);
    file = new File([blob], `yaadreel.${ext}`, { type: blob.type });
    const url = URL.createObjectURL(file);
    $('save').href = $('result').src = url;
    $('save').download = file.name;
    $('save').textContent = `Save ${ext.toUpperCase()}`;
    $('share').hidden = !navigator.canShare?.({ files: [file] });
    $('done').hidden = false;
    turnPhone(true);
    say(`Done: 1080 × 1920, ${(blob.size / 1e6).toFixed(1)} MB.`
      + (sound === 'opus' ? ' This browser can only make Opus sound, which Instagram may refuse. Chrome or Edge on Windows or Mac makes AAC.' : '')
      + (track && !sound ? ' This browser could not add the song.' : '')
      + (ext === 'webm' ? ' This browser can only make WebM, which Instagram may refuse. Chrome or Edge makes an MP4.' : ''));
  } catch (error) {
    console.error(error);
    say('This browser could not make the video. Open this page in Chrome or Edge on a computer and try again.');
  }
  busy = false;
  $('phone').classList.remove('making');
  $('progress').hidden = true;
  refresh();
};

$('share').onclick = () => navigator.share({ files: [file] }).catch(error => {
  if (error.name !== 'AbortError') say('Sharing failed. Use the Save button instead.');
});

/* ---------- a cover ---------- */

// The frame on show, at full size: from the preview, or from the finished video when that is up.
$('cover').onclick = async () => {
  const showing = $('phone').classList.contains('flipped');
  if (showing) $('result').pause(); else setPlaying(false);
  const at = Math.min(showing ? $('result').currentTime : time, total() - .001);
  $('cover').disabled = true;
  try {
    await loadFonts();
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    drawFrame(canvas.getContext('2d', { alpha: false }), 1080, 1920, at, cast(), settings);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', .95));
    const cover = new File([blob], 'yaadreel-cover.jpg', { type: 'image/jpeg' });
    // On a phone the share sheet can save to the photo library, where Instagram looks. A download cannot.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [cover] })) {
      await navigator.share({ files: [cover] });
      say('');
    } else {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(cover);
      link.download = cover.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      say(`Saved the frame at ${at.toFixed(1)}s as a cover, 1080 × 1920.`);
    }
  } catch (error) {
    if (error.name !== 'AbortError') { console.error(error); say('The cover could not be saved.'); }
  }
  $('cover').disabled = busy;
};

/* ---------- start ---------- */

// Controls stay locked until everything is read: a change made halfway would save only the photos read so far.
busy = true;
startEffects();
startPhone($('phone'));
for (const id of ['scene', 'picker', 'view']) watcher.observe($(id));
refresh();
say('Reading your photos…');
const stored = await loadPhotos();
// What no longer opens is skipped. `shift` is how older versions kept the crop.
photos = (await loadAll(stored, ({ blob, spot, shift = .5, focus = [shift, shift], zoom = 1, hold = 1 }) => loadPhoto(blob, settings, { spot, focus, zoom, hold }, stored.length))).filter(Boolean);
if (!photos.length) photos = await starterPhotos(settings);
selected = Math.min(1, photos.length - 1); // the first photo has no tile to place
coverflow.centre([...$('picker').children].find(card => card.value === settings.template), false);
for (const { value } of $('template').options) {
  const saved = chosen[value] = await loadSong(value);
  if (!saved?.blob) continue;
  try { songs[value] = { ...saved, buffer: await decodeSong(saved.blob) }; } catch { /* no longer opens */ }
}
if (song()) settings.bpm = song().bpm;
history.reset(snapshot());
busy = false;
say('');
// The list is checked with the server each time, so a browser cannot keep an old copy.
try { tracks = await (await fetch('tracks/tracks.json', { cache: 'no-cache' })).json(); } catch { /* no default songs */ }
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  setPlaying(false);
  time = HOLD_START + settings.seconds * .3;
}
refresh();
paint();
requestAnimationFrame(now => { last = now; tick(now); });

createScene($('scene'), { calm }).then(made => {
  if (!made) return;
  scene = made;
  document.body.classList.add('has-scene');
  $('spin').hidden = false;
  const dive = () => {
    const depth = Math.min(1, Math.max(0, scrollY / Math.max(1, $('top').offsetHeight - innerHeight)));
    scene.setDive(depth);
    if (calm) return;
    const intro = document.querySelector('.intro'), shown = Math.max(0, 1 - depth * 3.2);
    intro.style.opacity = shown;
    intro.style.visibility = shown ? '' : 'hidden';
  };
  addEventListener('scroll', dive, { passive: true });
  dive();
  fillDrum();
  runScene();
}).catch(error => console.warn('The 3D title could not start', error));
loadFonts().then(() => { pictured = []; drawPosters(); paint(); });
loadDefault();
