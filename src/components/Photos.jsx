// The photo strip, and the panels that change one photo.

import { memo, useLayoutEffect, useRef } from 'react';
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { clampSpot } from '../core/motion.js';
import { cropKey, cropOf, drawPhoto } from '../core/render.js';
import { followsSong, photosNeeded } from '../core/timelines.js';
import { formatNeeds } from '../core/formats.js';
import { openingLine, photoTip } from '../core/tips.js';
import { calm, smoothly } from '../effects.js';
import { autoSpot, cropDone, cropStart, dropPhoto, editClip, fewest, fillScreen, frameShapeOf, hold, holdMatters, isFormat, moveCrop, movePhoto, placeSpot, removePhoto, resetPhoto, select, setHold, showGroup, spotDone, totalOf, useStudio, zoomCrop } from '../studio.js';
import { photoCount } from './Templates.jsx';
import { Field, Heading, MainButton, Panel, useShown } from './ui.jsx';

const ids = new WeakMap();
let nextId = 1;
const idOf = photo => { if (!ids.has(photo)) ids.set(photo, nextId++); return ids.get(photo); };

/* ---------- the strip ---------- */

// `look` changes when the crop does, which is when the picture has to be drawn again.
const Thumb = memo(function Thumb({ photo, number, picked, shape, look, busy }) {
  const canvas = useRef(null);
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: idOf(photo), disabled: busy, transition: calm ? null : undefined });
  useLayoutEffect(() => {
    const crop = cropOf(photo, shape), mip = photo.mips.find(m => m.width < 700) ?? photo.mips[0], k = mip.width / photo.w;
    const h = Math.min(crop.h, crop.w * .75), w = h / .75;
    canvas.current.getContext('2d').drawImage(mip, (crop.x + (crop.w - w) / 2) * k, (crop.y + (crop.h - h) / 2) * k, w * k, h * k, 0, 0, 184, 138);
  }, [photo, shape, look]);
  return (
    <button ref={setNodeRef} {...listeners} className={isDragging ? 'dragging' : ''} style={transform ? { transform: CSS.Translate.toString(transform), transition } : undefined}
      aria-pressed={picked} aria-label={`${photo.clip ? 'Video' : 'Photo'} ${number}`} onClick={() => select(number - 1)} onContextMenu={e => e.preventDefault() /* a long press must not open a menu */}>
      <canvas ref={canvas} width="184" height="138" /><b>{photo.clip ? '▶ ' : ''}{number}</b>{photo.hold !== 1 && <b className="hold">{photo.hold}×</b>}
    </button>
  );
});

function Strip() {
  const { photos, selected, settings, busy } = useStudio();
  // A finger has to hold still first, so that a swipe still scrolls the strip.
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 8 } }), useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }));
  const items = photos.map(idOf);
  const end = ({ active, over }) => {
    hold(-1);
    if (over && over.id !== active.id) dropPhoto(items.indexOf(active.id), items.indexOf(over.id));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => hold(1)} onDragEnd={end} onDragCancel={() => hold(-1)}>
      <SortableContext items={items} strategy={horizontalListSortingStrategy}>
        <div id="strip">
          {photos.map((photo, i) => <Thumb key={idOf(photo)} photo={photo} number={i + 1} picked={i === selected} shape={settings.shape} look={`${cropKey(photo)} ${photo.hold}`} busy={busy} />)}
        </div>
      </SortableContext>
    </DndContext>
  );
}

export function PhotosPanel({ onAdd, over }) {
  const state = useStudio(), { photos, selected, settings, busy, fits } = state, n = photos.length, sample = photos[0]?.sample;
  const seeFits = () => {
    showGroup('fits');
    document.getElementById('looks').scrollIntoView({ behavior: smoothly });
  };
  return (
    <Panel id="drop" className={over ? 'over' : ''}>
      <Heading>Photos and videos</Heading>
      <p id="count">{sample ? 'Add photos or videos to replace these samples. Each clip fills one photo slot.'
        : n ? `${photoCount(n)}, ${totalOf(state).toFixed(1)} seconds. ${openingLine(settings.template)}`
          : `Add at least ${fewest(state) > 1 ? 'two photos or clips' : 'one photo or clip'}.`}</p>
      <p id="tip">{photoTip(settings.template, sample ? 0 : n, isFormat(settings.template) ? formatNeeds(settings) : photosNeeded(settings), followsSong(settings)).replaceAll('photo', 'item')}</p>
      {fits && <button id="suggest" disabled={busy} onClick={seeFits}>See {fits.templates.length} {fits.templates.length > 1 ? 'templates' : 'template'} {fits.exact ? 'that fit' : 'closest to'} {photoCount(fits.count)}</button>}
      <Strip />
      <div className="row">
        <MainButton id="add" disabled={busy} onClick={onAdd}>Add photos or videos</MainButton>
        <button id="earlier" disabled={busy || selected < 1} onClick={() => movePhoto(selected, selected - 1)}>Move earlier</button>
        <button id="later" disabled={busy || selected >= n - 1} onClick={() => movePhoto(selected, selected + 1)}>Move later</button>
        <button id="remove" disabled={busy || !n} onClick={removePhoto}>Remove</button>
      </div>
    </Panel>
  );
}

/* ---------- one photo: its crop and its time ---------- */

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function Crop({ photo, busy, shape }) {
  const canvas = useRef(null), grip = useRef(null); // where the crop was last dragged from
  const k = Math.min(900 / photo.w, 900 / photo.h), W = Math.round(photo.w * k), H = Math.round(photo.h * k);
  useLayoutEffect(() => {
    const ctx = canvas.current.getContext('2d'), crop = cropOf(photo, shape), [x, y, w, h] = [crop.x, crop.y, crop.w, crop.h].map(v => v * k);
    ctx.drawImage(photo.mips.findLast(mip => mip.width >= W) ?? photo.mips[0], 0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,.62)';
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.rect(x, y, w, h);
    ctx.fill('evenodd');
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
  }, [photo, shape, cropKey(photo), k, W, H]);
  const drop = () => {
    if (!grip.current) return;
    grip.current = null;
    hold(-1);
    cropDone();
  };
  return (
    <canvas id="crop" ref={canvas} width={W} height={H} tabIndex="0" aria-label="Crop of the selected photo. Drag, or use the arrow keys, to move it."
      onPointerDown={e => {
        if (busy || !e.isPrimary || e.button) return;
        grip.current = [e.clientX, e.clientY];
        e.currentTarget.setPointerCapture(e.pointerId);
        hold(1);
        cropStart();
      }}
      onPointerMove={e => {
        if (!grip.current || !e.isPrimary) return;
        const scale = photo.w / e.currentTarget.getBoundingClientRect().width;
        moveCrop((e.clientX - grip.current[0]) * scale, (e.clientY - grip.current[1]) * scale);
        grip.current = [e.clientX, e.clientY];
      }}
      onPointerUp={drop} onPointerCancel={drop}
      onKeyDown={e => {
        const step = ARROWS[e.key];
        if (!step || busy) return;
        e.preventDefault();
        cropStart();
        moveCrop(...step.map(v => v * photo.w * .02));
        cropDone('crop');
      }} />
  );
}

function ClipControls({ photo, busy }) {
  const { trimIn, trimOut, speed, clip } = photo;
  const duration = clip.video.duration, gap = Math.min(.05, duration);
  const preview = useRef(null);
  useLayoutEffect(() => {
    const video = preview.current;
    const url = URL.createObjectURL(photo.blob);
    video.src = url;
    return () => { video.pause(); URL.revokeObjectURL(url); };
  }, [photo]);
  useLayoutEffect(() => {
    const video = preview.current;
    video.playbackRate = speed;
    video.currentTime = trimIn;
  }, [photo, trimIn, speed]);
  const change = field => e => {
    const value = +e.target.value;
    preview.current.pause();
    editClip(field, value);
    if (field === 'trimOut') preview.current.currentTime = Math.max(trimIn, value - .04);
  };
  return (
    <div className="clipControls">
      <video ref={preview} controls muted playsInline aria-label="Source clip"
        onPlay={e => { if (e.target.currentTime < trimIn || e.target.currentTime >= trimOut - .05) e.target.currentTime = trimIn; }}
        onTimeUpdate={e => { if (!e.target.paused && e.target.currentTime >= trimOut) e.target.currentTime = trimIn; }} />
      <div className="grid">
        <Field label={`Start · ${trimIn.toFixed(2)}s`}>
          <input type="range" min="0" max={trimOut - gap} step=".01" value={trimIn} disabled={busy} onChange={change('trimIn')} />
        </Field>
        <Field label={`End · ${trimOut.toFixed(2)}s`}>
          <input type="range" min={trimIn + gap} max={duration} step=".01" value={trimOut} disabled={busy} onChange={change('trimOut')} />
        </Field>
        <Field label="Clip speed">
          <select value={speed} disabled={busy} onChange={change('speed')}>
            {[.25, .5, .75, 1, 1.25, 1.5, 2, 3].map(n => <option key={n} value={n}>{n}×</option>)}
          </select>
        </Field>
      </div>
      <p>{((trimOut - trimIn) / speed).toFixed(2)}s of muted footage. The template sets the shot length and repeats short clips. Use Music to add sound.</p>
    </div>
  );
}

export function PhotoPanel() {
  const state = useStudio(), { photos, selected, settings, busy } = state, photo = photos[selected];
  const zoom = useRef(null);
  // React's onChange fires while a slider moves. The browser's own `change` comes when it is let go.
  useLayoutEffect(() => {
    const slider = zoom.current;
    if (!slider) return;
    const done = () => cropDone('photoZoom');
    slider.addEventListener('change', done);
    return () => slider.removeEventListener('change', done);
  }, [!photo]);
  if (!photo) return null;
  const free = holdMatters(state, photo);
  return (
    <Panel id="photoPanel">
      <h2 id="photoTitle">{photo.clip ? 'Video' : 'Photo'} {selected + 1}</h2>
      {photo.clip && <ClipControls photo={photo} busy={busy} />}
      <p id="cropHelp">Drag the bright part to choose what fills the screen.</p>
      <Crop photo={photo} busy={busy} shape={frameShapeOf(settings)} />
      <p id="wholeNote" hidden={settings.template === 'zoom' || settings.fit === 'fill'}>Photos show whole in this template now, so you may not see the crop. <button id="fillScreen" disabled={busy} onClick={fillScreen}>Fill the screen</button></p>
      <div className="grid">
        <Field label={<>Zoom in: <output id="zoomOut">{photo.zoom.toFixed(1)}×</output></>}>
          <input type="range" id="photoZoom" ref={zoom} min="1" max="3" step="0.01" disabled={busy} value={photo.zoom} onChange={e => { cropStart(); zoomCrop(+e.target.value); }} />
        </Field>
        <Field label="Time on screen">
          <select id="hold" disabled={busy || !free} value={photo.hold} onChange={e => setHold(+e.target.value)}>
            <option value="0.5">Half as long</option>
            <option value="1">Normal</option>
            <option value="1.5">1.5 times as long</option>
            <option value="2">Twice as long</option>
            <option value="3">3 times as long</option>
            <option value="4">4 times as long</option>
          </select>
        </Field>
      </div>
      <p id="holdNote">{free ? '' : settings.template === 'wordcut' ? 'Here the words set the time. To hold one longer, write (2) after it.'
        : settings.template === 'collage' ? 'Here every photo lands on the beat, so times are shared.' : 'This photo has no time of its own in this template.'}</p>
      <div className="row"><button id="resetPhoto" disabled={busy} onClick={resetPhoto}>Reset this {photo.clip ? 'clip' : 'photo'}</button></div>
    </Panel>
  );
}

/* ---------- Zoom out: where the small photo sits ---------- */

const WHOLE = { cx: .5, cy: .5, size: 1 };

export function SpotPanel() {
  const { photos, selected, settings, busy } = useStudio(), shown = useShown('zoom'), photo = photos[selected];
  const canvas = useRef(null), dragging = useRef(false), { shape, tile } = settings, W = 1000, H = Math.round(W * shape);
  useLayoutEffect(() => {
    if (!photo || !shown) return;
    const ctx = canvas.current.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    drawPhoto(ctx, photos, selected, WHOLE, { x: 0, y: 0, w: W, h: H }, settings);
    if (!selected) return;
    const [x, y] = clampSpot(photo.spot, tile), w = tile * W, h = w * shape;
    ctx.lineWidth = 5;
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent');
    ctx.strokeRect(x * W - w / 2 - 4, y * H - h / 2 - 4, w + 8, h + 8);
  }, [photos, selected, settings, shown]);
  const place = e => {
    const box = e.currentTarget.getBoundingClientRect();
    placeSpot([(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]);
  };
  const drop = () => {
    if (!dragging.current) return;
    dragging.current = false;
    hold(-1);
    spotDone();
  };
  return (
    <Panel hidden={!shown}>
      <h2 id="editorTitle">{selected ? `Where photo ${selected} appears in photo ${selected + 1}` : 'Photo 1 opens the reel'}</h2>
      <p id="editorHelp">{selected ? 'Tap or drag on the photo. Plain areas like sky, fog or water look best, because that patch fills the screen when the zoom starts.'
        : 'Nothing appears inside this one. Pick another photo above to place a small photo in it.'}</p>
      <canvas id="editor" ref={canvas} hidden={!photo} width={W} height={H} className={shape > 1 ? 'tall' : ''} tabIndex="0" aria-label="Selected photo. Tap, or use the arrow keys, to move the small photo."
        onPointerDown={e => {
          if (!selected || busy) return;
          dragging.current = true;
          hold(1);
          e.currentTarget.setPointerCapture(e.pointerId);
          place(e);
        }}
        onPointerMove={e => { if (dragging.current) place(e); }} onPointerUp={drop} onPointerCancel={drop}
        onKeyDown={e => {
          const step = ARROWS[e.key];
          if (!step || !selected || busy) return;
          e.preventDefault();
          placeSpot(photo.spot.map((at, i) => at + step[i] * .01));
          spotDone('spot');
        }} />
      <div className="row"><button id="auto" hidden={!selected} disabled={busy} onClick={autoSpot}>Find an empty spot</button></div>
    </Panel>
  );
}
