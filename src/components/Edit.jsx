// The song, and the words, timing and look of the picked template.

import { MusicLibrary } from './MusicLibrary.jsx';
import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { FORMATS, wordsOf } from '../core/formats.js';
import { COLOURS, FONTS, MOVES, NO_HIGHLIGHT } from '../core/style.js';
import { GLIDE, calm } from '../effects.js';
import { addSong, doneEditing, editText, removeSong, resetSettings, resetStyle, restyle, setSetting, setWords, songOf, useDefaultSong, useStudio } from '../studio.js';
import { Field, Heading, MainButton, Panel, useShown } from './ui.jsx';

export function MusicPanel() {
  const [browse, setBrowse] = useState(false);
  const state = useStudio(), { busy, tracks, settings: { template } } = state, song = songOf(state), file = useRef(null);
  return (
    <Panel>
      <Heading>Music</Heading>
      <p id="songInfo">{song ? `${song.bundled ? 'Default song' : `${song.name}, saved for this template`}: ${song.bpm} BPM. Photo changes follow the beat.`
        : 'Search free music or upload a song or video from your device.'}</p>
      <div className="row">
        <MainButton id="browseMusic" disabled={busy} onClick={() => setBrowse(true)}>Browse music</MainButton>
        <button id="addSong" disabled={busy} onClick={() => file.current.click()}>Upload song</button>
        <button id="removeSong" hidden={!song} disabled={busy} onClick={removeSong}>Remove song</button>
        <button id="defaultSong" hidden={!tracks[template] || Boolean(song?.bundled)} disabled={busy} onClick={useDefaultSong}>Use default song</button>
      </div>
      {song?.library && <p className="musicCredit">Starts at {song.start.toFixed(1)}s · <a href={song.library.source} target="_blank" rel="noreferrer">Freesound source</a> · CC0</p>}
      {browse && <MusicLibrary onClose={() => setBrowse(false)} current={song} />}
      <input id="song" ref={file} type="file" accept="audio/*,video/*" hidden onChange={e => { addSong(e.target.files[0]); e.target.value = ''; }} />
    </Panel>
  );
}

/* ---------- controls for one setting, named by its `id` ---------- */

const Count = ({ value, most }) => <small className="count">{value.length}/{most}</small>;

function Text({ id, label, templates, maxLength, ...props }) {
  const value = useStudio(state => state.settings[id]), busy = useStudio(state => state.busy);
  return (
    <Field templates={templates} label={label} note={<Count value={value} most={maxLength} />}>
      <input type="text" id={id} maxLength={maxLength} disabled={busy} value={value} onChange={e => setSetting(id, e.target.value)} {...props} />
    </Field>
  );
}
function Lines({ id, label, templates, rows }) {
  const value = useStudio(state => state.settings[id]), busy = useStudio(state => state.busy);
  return (
    <Field templates={templates} label={label}>
      <textarea id={id} rows={rows} maxLength={id === 'wrapWords' ? 120 : 900} disabled={busy} value={value} onChange={e => setSetting(id, e.target.value)} />
    </Field>
  );
}
function Slider({ id, label, templates, show, ...props }) {
  const value = useStudio(state => state.settings[id]), busy = useStudio(state => state.busy);
  return (
    <Field templates={templates} label={<>{label}: <output id={`${id}Out`}>{show(value)}</output></>}>
      <input type="range" id={id} disabled={busy} value={value} onChange={e => setSetting(id, +e.target.value)} {...props} />
    </Field>
  );
}
// `options` are [value, name] pairs. A setting that is a number stays one.
function Choice({ id, label, templates, options }) {
  const value = useStudio(state => state.settings[id]), busy = useStudio(state => state.busy);
  return (
    <Field templates={templates} label={label}>
      <select id={id} disabled={busy} value={value} onChange={e => setSetting(id, options.find(([option]) => String(option) === e.target.value)[0])}>
        {options.map(([option, name]) => <option key={option} value={option}>{name}</option>)}
      </select>
    </Field>
  );
}

/* ---------- words ---------- */

// The text boxes of a viral format: up to three, each with its own label.
function FormatWords() {
  const { settings, busy } = useStudio(), format = FORMATS[settings.template];
  if (!format) return null;
  const words = wordsOf(settings), { labels } = format;
  const box = field => ({ disabled: busy, value: words[field], onChange: e => setWords(field, e.target.value) });
  return (
    <div className="fields">
      <Field hidden={!labels.head} label={<span id="headLabel">{labels.head}</span>} note={<Count value={words.head} most={80} />}><input type="text" id="head" maxLength={80} {...box('head')} /></Field>
      <Field hidden={!labels.lines} label={<span id="linesLabel">{labels.lines}</span>}><textarea id="lines" rows="6" maxLength={900} {...box('lines')} /></Field>
      <Field hidden={!labels.end} label={<span id="endLabel">{labels.end}</span>} note={<Count value={words.end} most={40} />}><input type="text" id="end" maxLength={40} {...box('end')} /></Field>
    </div>
  );
}

function Words() {
  const { settings } = useStudio(), { template, name } = settings, magazine = template === 'magazine', pair = useShown('zoom polaroid beat magazine');
  const credits = { theend: settings.endCredits, chapter: settings.endCredits, rewind: settings.rewindCredits }[template];
  const blur = e => { if (!(e.currentTarget.contains(e.relatedTarget) && e.relatedTarget.matches('input, textarea'))) doneEditing(); };
  return (
    <div className="fields" onFocus={e => editText(e.target.id)} onBlur={blur}>
      <p>Tap a box and the preview jumps to that text.</p>
      {template === 'theend' && <p>The first photo fills the letters.</p>}
      {template === 'rewind' && <p>The last photo plays first as the year winds back.</p>}
      <div className="grid" hidden={!pair}>
        <Text id="left" maxLength={24} label={<span id="leftLabel">{magazine ? 'Magazine name' : 'Text on the left'}</span>} />
        <Text id="right" maxLength={24} label={<span id="rightLabel">{magazine ? 'Headline' : 'Text on the right'}</span>} />
      </div>
      <FormatWords />
      <Lines id="script" templates="wordcut" rows="5" label="Words: one a beat. Join two with -, hold one with (2)" />
      <Text id="signoff" templates="wordcut" maxLength={14} label="Big last word" />
      <Text id="hook" templates="flight" maxLength={80} label="Opening words, one at a time" />
      <Text id="recapWord" templates="flight frontpage" maxLength={12} label="Word after the year" />
      <Lines id="wrapWords" templates="finale" rows="4" label="Words, one line a screen" />
      <Text id="caption" templates="collage" maxLength={60} label="Caption" />
      <Text id="title" templates="remember" maxLength={14} label="Opening word" />
      <Text id="curtain" templates="theend chapter" maxLength={12} label="Big letters" />
      <Text id="farewell" templates="goodbye frontpage" maxLength={14} label="Goodbye word" />
      <Text id="welcomeWord" templates="frontpage" maxLength={14} label="Welcome word" />
      <Text id="year" templates="remember goodbye theend rewind bigyear chapter finale flight frontpage" maxLength={8} label="Year" />
      <Text id="ending" templates="remember" maxLength={14} label="Last word" />
      <Text id="name" templates="theend rewind chapter" maxLength={30} label="Your name" placeholder="Shown in the credits" autoComplete="off" />
      <p id="nameWarning" hidden={!credits?.includes('your name') || Boolean(name.trim())}>The video still says “your name”. Type yours above.</p>
      <Lines id="credits" templates="remember" rows="10" label="Credits, one line each" />
      <Lines id="scrollCredits" templates="frontpage" rows="10" label="Credits, one line each" />
      <Lines id="endCredits" templates="theend chapter" rows="10" label="Credits, one line each" />
      <Lines id="rewindCredits" templates="rewind" rows="10" label="Credits, one line each" />
    </div>
  );
}

/* ---------- timing ---------- */

const Timing = () => (
  <div className="fields">
    <Slider id="seconds" templates="zoom polaroid magazine" label="Seconds per photo" min="1" max="4" step="0.01" show={value => value.toFixed(2)} />
    <Slider id="bpm" templates="beat remember goodbye theend rewind wordcut collage bigyear chapter finale flight frontpage viral" label="Song speed (BPM)" min="60" max="160" step="0.1" show={value => value} />
  </div>
);

/* ---------- look ---------- */

const NAMES = ['White', 'Black', 'Yellow', 'Orange', 'Red', 'Pink', 'Purple', 'Blue', 'Green'];
const FULL = 1.7777777777777777;

function Colours({ id, part, title, hidden }) {
  const { settings: { styles, template }, busy } = useStudio(), colour = styles?.[template]?.[part] ?? '';
  const pick = value => restyle({ [part]: value || undefined });
  return (
    <div className="colours" id={id} role="group" aria-label={title.split(',')[0]} hidden={hidden}>
      <b>{title}</b>
      <button value="" disabled={busy} aria-pressed={!colour} onClick={() => pick('')}>As designed</button>
      {COLOURS.map((value, i) => <button key={value} className="swatch" value={value} aria-label={NAMES[i]} style={{ '--swatch': value }} disabled={busy} aria-pressed={value === colour} onClick={() => pick(value)} />)}
      <input type="color" aria-label="Another colour" disabled={busy} className={colour && !COLOURS.includes(colour) ? 'on' : ''} value={colour || '#000000'} onChange={e => pick(e.target.value)} />
    </div>
  );
}

function Look() {
  const { settings: { styles, template }, busy } = useStudio(), { font = '', move = 0 } = styles?.[template] ?? {};
  return (
    <div className="fields">
      <Field label="Font">
        <select id="styleFont" disabled={busy} value={font} onChange={e => restyle({ font: e.target.value || undefined })}>
          <option value="">As designed</option>
          {Object.entries(FONTS).map(([value, [name, fontFamily]]) => <option key={value} value={value} style={{ fontFamily }}>{name}</option>)}
        </select>
      </Field>
      <Colours id="styleText" part="text" title="Text colour" />
      <Colours id="styleHighlight" part="highlight" title="Highlight colour, for boxes and big numbers" hidden={NO_HIGHLIGHT.has(template)} />
      <Field hidden={!MOVES.has(template)} label={<>Text position: <output id="moveOut">{move ? `${Math.round(Math.abs(move) * 100)}% ${move < 0 ? 'higher' : 'lower'}` : 'as designed'}</output></>}>
        <input type="range" id="styleMove" min="-0.3" max="0.3" step="0.01" disabled={busy} value={move} onChange={e => restyle({ move: Math.abs(e.target.value) < .015 ? 0 : +e.target.value })} />
      </Field>
      <p>These change this template only.</p>
      <div><button id="resetStyle" disabled={busy} onClick={resetStyle}>Back to the original style</button></div>
      {template === 'zoom' && <p>Default look: 4:3 photo on black.</p>}
      <Slider id="tile" templates="zoom" label="Small photo size" min="0.06" max="0.2" step="0.005" show={value => `${(value * 100).toFixed(1)}% of the width`} />
      <Choice id="shape" templates="zoom collage" label="Video shape" options={[[.75, '4:3 on black'], [1.25, '4:5 on black'], [FULL, 'Full screen 9:16']]} />
      <Choice id="fit" templates="polaroid beat magazine remember goodbye theend rewind wordcut collage bigyear chapter finale flight frontpage viral" label="Photos"
        options={[['whole', 'Show the whole photo'], ['fill', 'Fill the screen (crops the edges)']]} />
      <Choice id="transition" templates="flight" label="Transition"
        options={[['mixed', 'Mixed'], ['whip', 'Whip slide'], ['zoom', 'Zoom punch'], ['spin', 'Spin'], ['glitch', 'Colour glitch'], ['cut', 'Hard cuts (as the reel)']]} />
      <Choice id="frame" templates="remember goodbye theend rewind wordcut bigyear chapter flight frontpage" label="Video shape" options={[[FULL, 'Full screen 9:16'], [.5625, 'Wide 16:9 on black']]} />
    </div>
  );
}

/* ---------- the panel ---------- */

const TABS = [['words', 'Words', Words], ['timing', 'Timing', Timing], ['look', 'Look', Look]];

export function EditPanel() {
  const [open, setOpen] = useState('words'), busy = useStudio(state => state.busy);
  return (
    <Panel>
      <Heading>Edit</Heading>
      <div className="tabs">
        {TABS.map(([id, name]) => (
          <button key={id} data-tab={id} aria-pressed={id === open} onClick={() => setOpen(id)}>
            {id === open && <motion.span className="pill" layoutId="tab" transition={calm ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }} />}
            <span>{name}</span>
          </button>
        ))}
      </div>
      {TABS.map(([id, , Controls]) => (
        <motion.div key={id} data-panel={id} hidden={id !== open} initial={false} animate={id === open ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }} transition={{ duration: calm || id !== open ? 0 : .45, ease: GLIDE }}><Controls /></motion.div>
      ))}
      <div className="row"><button id="reset" disabled={busy} onClick={resetSettings}>Reset all text, timing and style</button></div>
    </Panel>
  );
}
