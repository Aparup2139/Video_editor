// The page: photo strip, tile editor, settings, preview player and export.

import { DEFAULTS, HOLD_START, clampSpot, duration } from './motion.js';
import { cropOf, drawFrame, drawPhoto } from './render.js';
import { findEmptySpot, loadPhoto } from './photos.js';
import { samplePhotos } from './samples.js';
import { loadPhotos, loadSettings, savePhotos, saveSettings } from './storage.js';
import { makeVideo } from './encode.js';

const $ = id => document.getElementById(id);
const WHOLE = { cx: .5, cy: .5, size: 1 };

let settings = { ...DEFAULTS, ...loadSettings() };
let photos = [];
let selected = 1;
let playing = true;
let time = 0;
let busy = false;
let file = null; // the finished video, as a File

const total = () => duration(photos.length, settings.seconds);
const say = text => { $('status').textContent = text; };

/* ---------- preview player ---------- */

function paint() {
  const view = $('view');
  drawFrame(view.getContext('2d'), view.width, view.height, time, photos, settings);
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
    paint();
  }
  requestAnimationFrame(tick);
}

function setPlaying(value) {
  playing = value;
  $('play').textContent = value ? 'Pause' : 'Play';
}

// Go to just before the selected photo takes over.
function jumpToSelected() {
  if (busy) return;
  time = selected ? Math.max(0, HOLD_START + (selected - 1) * settings.seconds - .25) : 0;
  if (!playing) paint();
}

/* ---------- drawing the controls ---------- */

function refresh() {
  const n = photos.length;
  selected = Math.min(selected, Math.max(0, n - 1));

  $('count').textContent = photos[0]?.sample
    ? 'These are drawn sample scenes. Your photos replace them. About 8 works well.'
    : n ? `${n} ${n > 1 ? 'photos' : 'photo'}, ${total().toFixed(1)} seconds. The first one opens the reel.`
      : 'Add at least two photos.';
  $('strip').replaceChildren(...photos.map(thumbnail));

  $('add').disabled = busy;
  $('earlier').disabled = busy || selected < 1;
  $('later').disabled = busy || selected >= n - 1;
  $('remove').disabled = busy || !n;
  $('make').disabled = busy || n < 2;
  $('auto').disabled = $('shift').disabled = $('reset').disabled = busy;

  for (const key of Object.keys(DEFAULTS)) {
    const input = $(key);
    input.disabled = busy;
    if (document.activeElement !== input || input.type !== 'text') input.value = settings[key];
  }
  $('secondsOut').textContent = settings.seconds.toFixed(2);
  $('tileOut').textContent = (settings.tile * 100).toFixed(1) + '% of the width';
  drawEditor();
}

function thumbnail(photo, i) {
  const canvas = document.createElement('canvas'), crop = cropOf(photo, settings.shape);
  canvas.width = 184;
  canvas.height = 138;
  const mip = photo.mips.find(m => m.width < 700) ?? photo.mips[0], k = mip.width / photo.w;
  const h = Math.min(crop.h, crop.w * .75), w = h / .75;
  canvas.getContext('2d').drawImage(mip,
    (crop.x + (crop.w - w) / 2) * k, (crop.y + (crop.h - h) / 2) * k, w * k, h * k, 0, 0, 184, 138);

  const number = document.createElement('b');
  number.textContent = i + 1;
  const button = document.createElement('button');
  button.append(canvas, number);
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

  const crop = cropOf(photo, shape);
  $('shift').value = photo.shift;
  $('shiftBox').hidden = Math.abs(crop.w - photo.w) + Math.abs(crop.h - photo.h) < 4;
  $('auto').hidden = selected === 0;
  $('editorTitle').textContent = selected ? `Where photo ${selected} lands in photo ${selected + 1}` : 'Photo 1 opens the reel';
  $('editorHelp').textContent = selected
    ? 'Tap or drag on the photo. Plain areas like sky, fog or water look best, because that patch fills the screen when the zoom starts.'
    : 'Nothing lands in this one. Pick another photo above to place its tile.';
  if (selected) {
    const [x, y] = clampSpot(photo.spot, tile), w = tile * W, h = w * shape;
    ctx.lineWidth = 5;
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent');
    ctx.strokeRect(x * W - w / 2 - 4, y * H - h / 2 - 4, w + 8, h + 8);
  }
}

/* ---------- changes ---------- */

function forgetVideo() {
  if ($('save').href) URL.revokeObjectURL($('save').href);
  file = null;
  $('done').hidden = true;
  $('save').removeAttribute('href');
  $('result').removeAttribute('src');
}

function changed() {
  forgetVideo();
  say('');
  saveSettings(settings);
  savePhotos(photos);
  refresh();
  if (!playing) paint();
}

async function addFiles(files) {
  if (busy || !files.length) return;
  busy = true;
  refresh();
  say('Reading your photos…');
  const added = [];
  let failed = 0;
  for (const f of files) {
    try { added.push(await loadPhoto(f, settings)); } catch { failed++; }
  }
  busy = false;
  if (added.length) {
    if (photos[0]?.sample) photos = [];
    selected = photos.length || 1;
    photos.push(...added);
    time = 0;
    changed();
  }
  say(failed ? `${failed} ${failed > 1 ? 'files' : 'file'} could not be opened. HEIC photos need to be saved as JPG first.` : '');
  refresh();
  paint();
}

function movePhoto(step) {
  const [photo] = photos.splice(selected, 1);
  selected += step;
  photos.splice(selected, 0, photo);
  changed();
}

$('play').onclick = () => setPlaying(!playing);
$('seek').oninput = e => { setPlaying(false); time = e.target.value * total(); paint(); };

$('add').onclick = () => $('file').click();
$('file').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
$('earlier').onclick = () => movePhoto(-1);
$('later').onclick = () => movePhoto(1);
$('remove').onclick = () => { photos.splice(selected, 1); time = 0; changed(); paint(); };

const page = document.documentElement;
page.addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('over'); });
page.addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
page.addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); addFiles([...e.dataTransfer.files]); });

const TEXT = ['left', 'right'];
for (const key of Object.keys(DEFAULTS)) {
  $(key).oninput = e => { settings[key] = TEXT.includes(key) ? e.target.value : +e.target.value; changed(); };
}
$('reset').onclick = () => { settings = { ...DEFAULTS }; changed(); };
$('shift').oninput = e => { photos[selected].shift = +e.target.value; changed(); };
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
  changed();
};

/* ---------- making the video ---------- */

$('make').onclick = async () => {
  busy = true;
  forgetVideo();
  refresh();
  $('progress').value = 0;
  $('progress').hidden = false;
  say('Making the video. Keep this tab open.');
  try {
    await document.fonts.load('400 40px Inter').catch(() => {});
    const { blob, ext } = await makeVideo(photos, settings, value => { $('progress').value = value; });
    file = new File([blob], `zoom-out-reel.${ext}`, { type: blob.type });
    const url = URL.createObjectURL(file);
    $('save').href = $('result').src = url;
    $('save').download = file.name;
    $('save').textContent = `Save ${ext.toUpperCase()}`;
    $('share').hidden = !navigator.canShare?.({ files: [file] });
    $('done').hidden = false;
    say(`Done: 1080 × 1920, ${(blob.size / 1e6).toFixed(1)} MB.`
      + (ext === 'webm' ? ' This browser can only make WebM, which Instagram may refuse. Chrome or Edge makes an MP4.' : ''));
  } catch (error) {
    console.error(error);
    say('This browser could not make the video. Open this page in Chrome or Edge on a computer and try again.');
  }
  busy = false;
  $('progress').hidden = true;
  refresh();
};

$('share').onclick = () => navigator.share({ files: [file] }).catch(error => {
  if (error.name !== 'AbortError') say('Sharing failed. Use the Save button instead.');
});

/* ---------- start ---------- */

for (const { blob, spot, shift } of await loadPhotos()) {
  try { photos.push(await loadPhoto(blob, settings, { spot, shift })); } catch { /* skip what no longer opens */ }
}
if (!photos.length) photos = samplePhotos(settings);
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  setPlaying(false);
  time = HOLD_START + settings.seconds * .3;
}
refresh();
paint();
requestAnimationFrame(now => { last = now; tick(now); });
document.fonts.load('400 40px Inter').then(paint, () => {});
