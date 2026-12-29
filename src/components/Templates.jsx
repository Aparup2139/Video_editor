// The template picker: a sideways scroller of cards, turned into a coverflow.
// Scrolling, snapping and focus stay the browser's own.

import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { motion, useAnimationFrame, useInView, useMotionTemplate, useMotionValue, useTransform } from 'motion/react';
import { CATALOG } from '../core/catalog.js';
import { GROUPS, groupOf } from '../core/formats.js';
import { canvases, drawCard } from '../cards.js';
import { calm, smoothly } from '../effects.js';
import { player } from '../player.js';
import { pickTemplate, search, showGroup, shownTemplates, stepTemplate, useStudio } from '../studio.js';
import { Heading } from './ui.jsx';

export const photoCount = n => `${n} ${n > 1 ? 'photos' : 'photo'}`;
const hovered = { template: null, since: 0 }; // the card under the pointer plays by itself

const Card = memo(function Card({ id, name, note, shown, picked, busy, middle }) {
  const card = useRef(null);
  // How many cards away from the middle this one is.
  const away = useTransform(middle, at => (card.current?.offsetWidth ? (card.current.offsetLeft + card.current.offsetWidth / 2 - at) / card.current.offsetWidth : 0));
  const far = useTransform(away, d => Math.min(4, Math.abs(d))), side = useTransform(away, [-1, 1], [-1, 1]);
  const x = useTransform(() => -side.get() * Math.max(0, far.get() - .6) * 20), z = useTransform(() => Math.max(0, 1 - far.get()) * 70 - far.get() * 55);
  const turn = useTransform(side, s => -s * 42), zIndex = useTransform(far, f => 20 - Math.round(f * 4));
  const transform = useMotionTemplate`perspective(1000px) translateX(${x}%) translateZ(${z}px) rotateY(${turn}deg)`;

  const was = useRef(picked);
  useEffect(() => {
    if (was.current && !picked) drawCard(id); // back to its best moment
    was.current = picked;
  }, [picked, id]);

  return (
    <motion.button ref={card} value={id} hidden={!shown} disabled={busy} aria-pressed={picked} style={calm ? undefined : { zIndex }} onClick={() => pickTemplate(id)}
      onPointerEnter={e => { if (e.pointerType === 'mouse') Object.assign(hovered, { template: id, since: performance.now() }); }}
      onPointerLeave={() => { if (hovered.template === id) { hovered.template = null; drawCard(id); } }}>
      <motion.span className="face" style={calm ? undefined : { transform }}>
        <canvas width="270" height="480" ref={canvas => { canvases.set(id, canvas); return () => { canvases.delete(id); }; }} />
        <strong>{name}</strong><small>{note}</small>
      </motion.span>
    </motion.button>
  );
});

const COUNTS = Object.fromEntries(Object.keys(GROUPS).map(group => [group, CATALOG.filter(({ id }) => groupOf(id) === group).length]));

function Groups() {
  const { group, query, fits } = useStudio();
  const entry = (value, label, count) => (
    <button key={value} value={value} aria-pressed={!query.trim() && value === group} onClick={() => showGroup(value)}>{label} <small>{count}</small></button>
  );
  return (
    <div id="groups" className="groups" role="group" aria-label="Kinds of template">
      {entry('all', 'All', CATALOG.length)}
      {fits && entry('fits', `${fits.exact ? 'Fits' : 'Closest to'} your ${photoCount(fits.count)}`, fits.templates.length)}
      {Object.entries(GROUPS).map(([value, label]) => entry(value, label, COUNTS[value]))}
    </div>
  );
}

export function Templates() {
  const state = useStudio(), { settings: { template }, busy, query, group, fits, posters, photos } = state;
  const shown = shownTemplates(state), ids = new Set(shown.map(({ id }) => id));
  const picker = useRef(null), seen = useInView(picker), middle = useMotionValue(0);

  // Brings a card to the middle without moving the page up or down.
  const measure = () => middle.set(picker.current.scrollLeft + picker.current.clientWidth / 2);
  const centre = (id, behavior) => {
    const card = [...picker.current.children].find(one => one.value === id);
    if (card) picker.current.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - picker.current.clientWidth / 2, behavior });
  };

  // Drawn again only when the photos change, not on every edit. This runs before the drum takes its pictures.
  useLayoutEffect(() => { if (photos.length) for (const { id } of CATALOG) drawCard(id); }, [posters]);

  useEffect(() => { centre(template, smoothly); }, [template]);
  useLayoutEffect(() => {
    if (shown.length) centre(ids.has(template) ? template : shown[0].id, 'instant');
    middle.jump(-1); // the cards have moved, so each works its place out again
    measure();
  }, [query, group, fits, photos.length > 0]);
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(picker.current);
    return () => observer.disconnect();
  }, []);

  // The picked card plays along with the preview.
  useAnimationFrame(() => {
    const { busy, playing } = useStudio.getState();
    if (calm || !seen || busy) return;
    if (playing) drawCard(template, player.time);
    if (hovered.template && hovered.template !== template) drawCard(hovered.template, (performance.now() - hovered.since) / 1000);
  });

  const words = query.trim();
  return (
    <section className="looks" id="looks">
      <div className="title-row">
        <Heading>Pick a template</Heading>
        <div className="arrows">
          <button id="prevLook" aria-label="Previous template" disabled={busy || !shown.length} onClick={() => stepTemplate(-1)}>←</button>
          <button id="nextLook" aria-label="Next template" disabled={busy || !shown.length} onClick={() => stepTemplate(1)}>→</button>
        </div>
      </div>
      <div className="find">
        <label htmlFor="find">Search templates</label>
        <input type="search" id="find" placeholder="Try “friends”, “recap” or “funny”" autoComplete="off" value={query} onChange={e => search(e.target.value)}
          onKeyDown={e => { if (e.key === 'Escape') search(''); if (e.key === 'Enter' && !busy && shown.length) pickTemplate(shown[0].id); }} />
      </div>
      <Groups />
      <p id="found" className="found" role="status">
        {words ? (shown.length ? `${shown.length} ${shown.length > 1 ? 'templates match' : 'template matches'} “${words}”.` : `No template matches “${words}”. Try another word.`)
          : group === 'fits' ? (fits.exact ? `These suit ${photoCount(fits.count)}.` : `Nothing suits exactly ${photoCount(fits.count)}. These come closest.`) : ''}
      </p>
      <div id="picker" className="picker" ref={picker} onScroll={measure}>
        {CATALOG.map(({ id, name, note }) => <Card key={id} id={id} name={name} note={note} shown={ids.has(id)} picked={id === template} busy={busy} middle={middle} />)}
      </div>
    </section>
  );
}
