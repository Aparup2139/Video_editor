// Everything the page knows and can do: photos, settings, songs, undo, preview and export.
// Components read it with `useStudio(state => ...)` and call the functions below.
//
// Photo objects are large and are changed in place. Every change also makes a new `photos` array,
// which is how React notices.

import { create } from 'zustand';
import { DEFAULTS, HOLD_START, clamp, clampSpot } from './core/motion.js';
import { cropOf } from './core/render.js';
import { createRenderer } from './core/clips.js';
import { framingAt, frontPhotoShape, lengthOf, snapSeconds, songStart, startOf, timed } from './core/timelines.js';
import { decodeSong, follow, stop, unlock } from './core/audio.js';
import { detectBeats } from './core/beats.js';
import { moveItem } from './core/order.js';
import { createHistory, putBack, rowOf } from './core/history.js';
import { textMoment } from './core/words.js';
import { fitting, matches } from './core/find.js';
import { FORMATS, groupOf } from './core/formats.js';
import { CATALOG } from './core/catalog.js';
import { defaultTrack } from './core/tracks.js';
import { findEmptySpot, fitPhoto, loadAll, loadPhoto } from './core/photos.js';
import { starterPhotos } from './core/samples.js';
import { loadPhotos, loadSettings, loadSong, savePhotos, saveSettings, saveSong } from './core/storage.js';
import { makeVideo } from './core/encode.js';
import { player } from './player.js';

const saved = { ...DEFAULTS, ...loadSettings() };
if (!CATALOG.some(({ id }) => id === saved.template)) saved.template = DEFAULTS.template;

export const useStudio = create(() => ({
  settings: saved,
  photos: [],
  selected: 1,
  playing: true,
  busy: true,        // controls stay locked until everything is read: a change halfway would save only some photos
  status: 'Reading your media…',
  songs: {},         // template to { blob, name, bpm, heard, offset, buffer }
  chosen: {},        // template to what the visitor saved, if anything
  tracks: {},        // the songs that ship with the app
  canUndo: false,
  canRedo: false,
  posters: 0,        // goes up when the template cards have to be drawn again
  group: 'all',      // the section of templates on show
  query: '',         // the template search
  fits: null,        // the templates that suit the visitor's photos: { count, exact, templates }
  editing: false,    // a text box is in use, and the preview holds still on its text
  video: null,       // the finished video: { file, url, ext, shareable }
  showingVideo: false, // the phone is turned to it
  making: false,
  progress: 0,
}));

const get = useStudio.getState;

// Every change goes through here, so that what follows from it is always up to date.
function put(patch) {
  const was = get(), now = { ...was, ...patch };
  if (now.settings !== was.settings || now.songs !== was.songs) {
    // A song timed by hand brings its beat, for as long as its speed is left alone.
    const song = now.songs[now.settings.template], songBeat = song?.beat && now.settings.bpm === song.heard ? song.beat : null;
    if (now.settings.songBeat !== songBeat) now.settings = { ...now.settings, songBeat };
  }
  if (now.photos !== was.photos) {
    now.selected = Math.min(now.selected, Math.max(0, now.photos.length - 1));
    if (now.photos.length !== was.photos.length || now.photos.some((photo, i) => photo !== was.photos[i])) now.posters++;
    // Worked out only when the number of photos changes, so that a card does not vanish while its words are edited.
    const count = now.photos[0]?.sample ? 0 : now.photos.length;
    if (count !== (was.fits?.count ?? 0)) {
      now.fits = count ? { count, ...fitting(CATALOG.map(({ id }) => id), count, now.settings) } : null;
      if (!now.fits && now.group === 'fits') now.group = 'all';
    }
  }
  now.canUndo = history.canUndo;
  now.canRedo = history.canRedo;
  useStudio.setState(now);
}
export const say = status => put({ status });
const draw = () => put({ posters: get().posters + 1 });

/* ---------- worked out from the state ---------- */

export const isFormat = template => template in FORMATS;
export const songOf = state => state.songs[state.settings.template];
const musicStart = (song, state) => song.start ?? songStart(song.offset, planOf(state));
// A viral format can be made from a single photo.
export const fewest = state => (isFormat(state.settings.template) ? 1 : 2);

// The photos in the order a template plays them. A viral format picks from the sample photos so
// that its sample words match the pictures; a visitor's own photos always keep their order.
export function castOf({ photos, settings }, template = settings.template) {
  const order = photos[0]?.sample && FORMATS[template]?.sample;
  return order && photos.length > Math.max(...order) ? order.map(i => photos[i]) : photos;
}
// The settings of a template, with the time each photo stays.
export const planOf = (state, template = state.settings.template) =>
  timed(castOf(state, template), template === state.settings.template ? state.settings : { ...state.settings, template });
export const totalOf = state => lengthOf(castOf(state).length, planOf(state));

// The shape of the picture a photo has to fill.
export const frameShapeOf = ({ template, shape, frame }) => (['zoom', 'collage'].includes(template) ? shape
  : ['remember', 'goodbye', 'theend', 'rewind', 'wordcut', 'bigyear', 'chapter', 'flight'].includes(template) ? frame
  : template === 'frontpage' ? frontPhotoShape(frame) : 16 / 9);

// Whether a longer time for this photo would change the reel. Some templates share one beat
// between many photos, and some do not use every photo.
export function holdMatters(state, photo) {
  const shown = castOf(state), at = shown.indexOf(photo);
  const length = hold => lengthOf(shown.length, { ...state.settings, holds: shown.map((_, i) => (i === at ? hold : 1)) });
  return length(4) > length(1);
}

export const shownTemplates = ({ query, group, fits }) => {
  const words = query.trim();
  return CATALOG.filter(({ id, name, note }) => (words ? matches(words, id, name, note)
    : group === 'fits' ? fits?.templates.includes(id) : group === 'all' || groupOf(id) === group));
};

/* ---------- the preview ---------- */

export const setPlaying = playing => put({ playing });

// Moves the clock on by `step` seconds, and keeps the song beside it.
export function tick(step) {
  const state = get(), song = songOf(state), ready = !state.busy && state.photos.length > 0;
  if (ready && state.playing) {
    player.time += step;
    if (player.time >= totalOf(state)) player.time = 0;
    player.paint();
  }
  follow(song?.buffer, song ? musicStart(song, state) + player.time : 0, state.playing && ready);
}

export function seek(share) {
  setPlaying(false);
  player.time = share * totalOf(get());
  player.paint();
}

// Go to just before the selected photo takes over.
function jumpToSelected() {
  const state = get();
  if (state.busy) return;
  const shown = castOf(state);
  player.time = startOf(Math.max(0, shown.indexOf(state.photos[state.selected])), planOf(state), shown.length);
  if (!state.playing) player.paint();
}

export function select(index) {
  put({ selected: index });
  jumpToSelected();
}

// While a text box is in use the preview holds still on the moment that shows it.
let resume = false;
export function editText(field) {
  const state = get(), at = textMoment(field, castOf(state).length, planOf(state));
  if (at === null || !state.photos.length || state.busy) return;
  if (!state.editing) resume = state.playing;
  put({ editing: true, playing: false });
  player.time = at;
  player.paint();
}
export function doneEditing() {
  if (get().editing) put({ editing: false, playing: resume || get().playing });
}

/* ---------- changes and undo ---------- */

const history = createHistory();
let handling = 0; // how many things are being dragged: no undo in the middle of that
export const hold = by => { handling += by; };

function forgetVideo() {
  const { video } = get();
  if (video) URL.revokeObjectURL(video.url);
  return { video: null, showingVideo: false };
}

// Everything a visitor can change.
function snapshot() {
  const { settings: { songBeat, ...settings }, photos, selected, chosen, songs } = get(); // songBeat is worked out from the song
  return { settings, photos: photos.map(rowOf), selected, chosen, songs };
}

// `tag` names the control, for one that makes many small changes in a row (see history.js).
function changed(patch = {}, tag = null, keep = step => history.add(step, tag)) {
  put({ ...forgetVideo(), status: '', ...patch });
  const song = songOf(get());
  if (song) {
    const { settings } = get();
    put({ settings: { ...settings, bpm: song.bpm, seconds: snapSeconds(settings.seconds, song.bpm) } });
  }
  keep(snapshot());
  put({}); // the undo buttons
  saveSettings(get().settings);
  savePhotos(get().photos);
  if (!get().playing) player.paint();
}
const change = (settings, tag) => changed({ settings: { ...get().settings, ...settings } }, tag);

function restore(step) {
  document.activeElement?.blur(); // a box in use would keep its text
  const before = snapshot(), looks = rows => JSON.stringify(rows.map(({ photo, ...fields }) => [photo.mips[0].width, fields]));
  const redraw = looks(before.photos) !== looks(step.photos); // the cards show every photo's crop
  const songs = { ...get().songs }, chosen = { ...get().chosen };
  for (const template of new Set([...Object.keys(chosen), ...Object.keys(before.songs), ...Object.keys(step.songs)])) {
    const was = before.songs[template], old = step.songs[template];
    chosen[template] = step.chosen[template];
    // A default song that had not loaded yet at that step stays, unless it was turned off.
    if (old) songs[template] = old;
    else if (!(was?.bundled && defaultTrack(get().tracks, template, chosen[template]))) delete songs[template];
    if (before.chosen[template] !== chosen[template] || was?.bpm !== songs[template]?.bpm)
      saveSong(template, songs[template]?.bundled ? null : songs[template] ?? chosen[template]);
  }
  changed({ settings: step.settings, photos: step.photos.map(putBack), selected: step.selected, songs, chosen }, null, () => {});
  if (!songOf(get())) stop();
  if (redraw) draw();
  if (player.time >= totalOf(get())) player.time = 0;
  player.paint();
  loadDefault();
}
export function undo() {
  if (get().busy || handling || !history.canUndo) return;
  restore(history.undo());
  say('Undone.');
}
export function redo() {
  if (get().busy || handling || !history.canRedo) return;
  restore(history.redo());
  say('Redone.');
}

/* ---------- settings ---------- */

export function setSetting(key, value) {
  const { songs, settings: { template } } = get(), song = songs[template];
  if (key === 'bpm' && song) { // a tempo moved by hand belongs to this template's song
    put({ songs: { ...songs, [template]: { ...song, bpm: value } } });
    keepSong(template);
  }
  change({ [key]: value }, key);
}

export function pickTemplate(template) {
  change({ template }, 'template');
  player.time = 0;
  setPlaying(true);
  loadDefault();
}
// The template `by` places along from this one, among those on show.
export function stepTemplate(by) {
  const shown = shownTemplates(get()), now = shown.findIndex(({ id }) => id === get().settings.template);
  if (shown.length) pickTemplate(shown[now < 0 ? 0 : (now + by + shown.length) % shown.length].id);
}
export const showGroup = group => put({ group, query: '' });
export const search = query => put({ query });

// A format's words are kept apart from the other settings, a set for each format.
export function setWords(field, value) {
  const { formats, template } = get().settings;
  change({ formats: { ...formats, [template]: { ...formats?.[template], [field]: value } } }, field);
}

export function restyle(style) {
  const { styles, template } = get().settings;
  change({ styles: { ...styles, [template]: { ...styles?.[template], ...style } } }, `style ${Object.keys(style)}`);
}
export function resetStyle() {
  const { styles, template } = get().settings;
  change({ styles: { ...styles, [template]: {} } });
}

export function resetSettings() {
  const { songs, settings: { template } } = get(), song = songs[template];
  if (song) {
    put({ songs: { ...songs, [template]: { ...song, bpm: song.heard ?? song.bpm } } });
    keepSong(template);
  }
  changed({ settings: { ...DEFAULTS, template } });
}

/* ---------- photos ---------- */

export async function addFiles(files) {
  if (get().busy || !files.length) return;
  put({ busy: true, status: 'Reading your media…' });
  const { settings } = get(), sample = get().photos[0]?.sample;
  let { photos } = get();
  const count = (sample ? 0 : photos.length) + files.length;
  if (count > files.length) {
    const fitted = photos.map(photo => fitPhoto(photo, settings, count));
    history.swap(new Map(photos.map((photo, i) => [photo, fitted[i]])));
    photos = fitted;
  }
  let read = 0;
  const added = (await loadAll(files, file => loadPhoto(file, settings, {}, count),
    () => say(`Reading your media… ${++read} of ${files.length}`))).filter(Boolean);
  const failed = files.length - added.length;
  put({ busy: false, photos });
  if (added.length) {
    player.time = 0;
    const items = sample ? added : [...photos, ...added];
    const firstClip = added.findIndex(p => p.clip);
    const selected = firstClip < 0 ? (sample ? 1 : photos.length || 1) : items.length - added.length + firstClip;
    const solo = items.length === 1 && items[0].clip && !isFormat(settings.template);
    changed({ photos: items, selected, ...(solo && { settings: { ...settings, template: 'diary' } }) }, null,
      sample ? step => history.reset(step) : undefined); // there is no going back to the samples
  }
  say(failed ? `${failed} ${failed > 1 ? 'files' : 'file'} could not be opened. Try a JPG, PNG or browser-compatible MP4.` : '');
  player.paint();
}

export function movePhoto(from, to) {
  if (get().busy) return;
  changed({ photos: moveItem(get().photos, from, to), selected: to });
}
export function dropPhoto(from, to) {
  movePhoto(from, to);
  player.paint();
  jumpToSelected();
}
export function removePhoto() {
  player.time = 0;
  changed({ photos: get().photos.filter((_, i) => i !== get().selected) });
  player.paint();
}

// Changes the selected photo in place, without a step to undo yet.
function touch(fields) {
  const { photos, selected } = get();
  Object.assign(photos[selected], fields);
  put({ photos: [...photos] });
}

// Keeps the preview on the photo being cropped, until `cropDone`.
let cropping = false, resumeAfterCrop = false;
export function cropStart() {
  if (cropping) return;
  cropping = true;
  resumeAfterCrop = get().playing;
  setPlaying(false);
  const state = get(), shown = castOf(state);
  player.time = Math.min(totalOf(state) - .05, framingAt(Math.max(0, shown.indexOf(state.photos[state.selected])), planOf(state), shown.length));
  player.paint();
}
export function moveCrop(dx, dy) { // in the photo's own pixels
  const { photos, selected, settings } = get(), photo = photos[selected];
  const crop = cropOf(photo, frameShapeOf(settings)), room = [photo.w - crop.w, photo.h - crop.h];
  touch({ focus: photo.focus.map((at, i) => (room[i] > 1 ? clamp(at + [dx, dy][i] / room[i], 0, 1) : at)) });
  player.paint();
}
export function zoomCrop(zoom) {
  touch({ zoom });
  player.paint();
}
export function cropDone(tag, patch) {
  changed(patch, tag);
  draw(); // every card shows this photo
  if (cropping && resumeAfterCrop) setPlaying(true);
  cropping = false;
}
export const fillScreen = () => cropDone(null, { settings: { ...get().settings, fit: 'fill' } });
export function resetPhoto() {
  const clip = get().photos[get().selected].clip;
  touch({ focus: [.5, .5], zoom: 1, hold: 1, ...(clip && { trimIn: 0, trimOut: clip.video.duration, speed: 1 }) });
  cropDone();
}
export function editClip(field, value) {
  const { selected, busy } = get();
  if (busy) return;
  touch({ [field]: value });
  changed({}, field + selected);
  jumpToSelected();
}
export function setHold(value) {
  touch({ hold: value });
  changed();
  jumpToSelected();
}

// Where the next, small photo sits in Zoom out.
export const placeSpot = spot => touch({ spot: clampSpot(spot, get().settings.tile) });
export function spotDone(tag) {
  changed({}, tag);
  if (!tag) jumpToSelected();
}
export function autoSpot() {
  const { photos, selected, settings } = get();
  touch({ spot: findEmptySpot(photos[selected], settings) });
  spotDone();
}

/* ---------- songs ---------- */

// Keeps the visitor's own songs. A shipped one is not copied into their browser.
function keepSong(template) {
  const song = get().songs[template];
  if (!song.bundled) saveSong(template, song);
}

export async function addSong(file, selection = null) {
  if (get().busy || !file) return;
  put({ busy: true, status: 'Listening for the beat…' });
  const { template } = get().settings;
  let message = '', patch = {};
  try {
    const buffer = await decodeSong(file);
    const start = Math.max(0, Math.min(selection?.start ?? 0, buffer.duration - .1));
    const found = detectBeats(buffer.getChannelData(0).subarray(Math.floor(start * buffer.sampleRate)), buffer.sampleRate);
    if (found || selection) {
      const bpm = found?.bpm ?? get().settings.bpm;
      const song = { blob: file, name: file.name, buffer, bpm, offset: found?.offset ?? 0, heard: bpm,
        ...(selection && { start, library: selection.track }) };
      patch = { songs: { ...get().songs, [template]: song }, chosen: { ...get().chosen, [template]: song } };
      player.time = 0;
      saveSong(template, song);
    } else message = 'No beat found in that song. Try another one.';
  } catch { message = 'No sound could be read from that file. MP3, M4A, WAV and MP4 work best.'; }
  changed({ ...patch, busy: false });
  say(message);
  player.paint();
  return !message;
}

function dropSong(kept) {
  const { template } = get().settings, { [template]: gone, ...songs } = get().songs;
  saveSong(template, kept);
  stop();
  return { songs, chosen: { ...get().chosen, [template]: kept } };
}
export const removeSong = () => changed(dropSong(get().tracks[get().settings.template] ? { removed: true } : null));
export function useDefaultSong() {
  put(dropSong(null));
  loadDefault();
}

// Loads the shipped song for this template, unless the visitor has made their own choice.
async function loadDefault() {
  const { busy, songs, tracks, chosen, settings: { template } } = get(), entry = defaultTrack(tracks, template, chosen[template]);
  if (busy || songs[template] || !entry) return;
  put({ busy: true, status: 'Loading the song…' });
  let message = '', patch = {};
  try {
    const response = await fetch(`tracks/${encodeURIComponent(entry.file)}`);
    if (!response.ok) throw new Error(response.status);
    const blob = await response.blob(), buffer = await decodeSong(blob);
    const found = entry.bpm ? { bpm: entry.bpm, offset: entry.offset ?? 0 } : detectBeats(buffer.getChannelData(0), buffer.sampleRate);
    if (found) patch = { songs: { ...get().songs, [template]: { blob, name: entry.name ?? entry.file, buffer, ...found, heard: found.bpm, beat: entry.beat, bundled: true } } };
  } catch { message = 'The default song could not be loaded.'; }
  changed({ ...patch, busy: false }, null, step => history.amend(step));
  say(message);
  player.paint();
}

/* ---------- the video and the cover ---------- */

// The fonts the templates write with. A canvas does not wait for a font by itself.
const loadFonts = () => Promise.allSettled(['400 40px Inter', '800 40px "Host Grotesk"'].map(font => document.fonts.load(font)));

export async function make() {
  stop();
  unlock();
  put({ ...forgetVideo(), busy: true, making: true, progress: 0, status: 'Making the video. Keep this tab open.' });
  try {
    await loadFonts();
    const state = get(), song = songOf(state), track = song && { buffer: song.buffer, start: musicStart(song, state) };
    const { blob, ext, sound } = await makeVideo(castOf(state), state.settings, progress => useStudio.setState({ progress }), track);
    const file = new File([blob], `yaadreel.${ext}`, { type: blob.type });
    put({
      video: { file, ext, url: URL.createObjectURL(file), shareable: Boolean(navigator.canShare?.({ files: [file] })) },
      showingVideo: true, playing: false,
      status: `Done: 1080 × 1920, ${(blob.size / 1e6).toFixed(1)} MB.`
        + (sound === 'opus' ? ' This browser can only make Opus sound, which Instagram may refuse. Chrome or Edge on Windows or Mac makes AAC.' : '')
        + (track && !sound ? ' This browser could not add the song.' : '')
        + (ext === 'webm' ? ' This browser can only make WebM, which Instagram may refuse. Chrome or Edge makes an MP4.' : ''),
    });
  } catch (error) {
    console.error(error);
    say('This browser could not make the video. Open this page in Chrome or Edge on a computer and try again.');
  }
  put({ busy: false, making: false });
}

export function turnPhone() {
  const showingVideo = !get().showingVideo;
  put(showingVideo ? { showingVideo, playing: false } : { showingVideo });
}

export const share = () => navigator.share({ files: [get().video.file] }).catch(error => {
  if (error.name !== 'AbortError') say('Sharing failed. Use the Save button instead.');
});

// Saves the frame on show at full size. `at` is given when that is a frame of the finished video.
export async function saveCover(at = null) {
  if (at === null) { setPlaying(false); at = player.time; }
  const state = get();
  at = Math.min(at, totalOf(state) - .001);
  try {
    await loadFonts();
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    await createRenderer(canvas.getContext('2d', { alpha: false }), castOf(state), state.settings)(at);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', .95));
    const cover = new File([blob], 'yaadreel-cover.jpg', { type: 'image/jpeg' });
    // On a phone the share sheet can save to the photo library, where Instagram looks. A download cannot.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [cover] })) {
      await navigator.share({ files: [cover] });
      return say('');
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(cover);
    link.download = cover.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    say(`Saved the frame at ${at.toFixed(1)}s as a cover, 1080 × 1920.`);
  } catch (error) {
    if (error.name !== 'AbortError') { console.error(error); say('The cover could not be saved.'); }
  }
}

/* ---------- start ---------- */

let started = false;
export async function start() {
  if (started) return; // React runs effects twice while developing
  started = true;
  const settings = get().settings, stored = await loadPhotos();
  // What no longer opens is skipped. `shift` is how older versions kept the crop.
  let photos = (await loadAll(stored, ({ blob, spot, shift = .5, focus = [shift, shift], zoom = 1, hold = 1, ...clipFields }) =>
    loadPhoto(blob, settings, { spot, focus, zoom, hold, ...clipFields }, stored.length))).filter(Boolean);
  if (!photos.length) photos = await starterPhotos(settings);
  put({ photos, selected: Math.min(1, photos.length - 1) }); // the first photo has no small photo to place

  const songs = {}, chosen = {};
  for (const { id } of CATALOG) {
    const kept = chosen[id] = await loadSong(id);
    if (!kept?.blob) continue;
    try { songs[id] = { ...kept, buffer: await decodeSong(kept.blob) }; } catch { /* no longer opens */ }
  }
  const own = songs[settings.template];
  put({ songs, chosen, settings: own ? { ...settings, bpm: own.bpm } : settings });
  history.reset(snapshot());

  // The list is checked with the server each time, so a browser cannot keep an old copy.
  let tracks = {};
  try { tracks = await (await fetch('tracks/tracks.json', { cache: 'no-cache' })).json(); } catch { /* no default songs */ }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    put({ playing: false });
    player.time = HOLD_START + settings.seconds * .3;
  }
  put({ busy: false, status: '', tracks });
  player.paint();
  loadFonts().then(() => { draw(); player.paint(); });
  loadDefault();
}
