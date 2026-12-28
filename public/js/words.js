// The text in a reel: filling in the visitor's name, and finding where each piece shows.

import { HOLD_START } from './motion.js';
import { FIELDS, FORMATS, formatMoment } from './formats.js';
import { introOf, lengthOf, startOf, paceOf } from './timelines.js';

// The credits with the visitor's name in place of "your name".
export function signed(text, name) {
  return name.trim() ? text.replaceAll('your name', name.trim()) : text;
}

// The time in the reel that shows what `field` changes, or null if no one moment does.
export function textMoment(field, count, settings) {
  const { template, bpm } = settings, beat = 60 / bpm;
  const length = lengthOf(count, settings);

  if (template in FORMATS) return FIELDS.includes(field) ? formatMoment(field, count, settings) : null;

  if (field === 'script') return .05;
  if (field === 'signoff') return length - .5;
  if (field === 'caption') return beat * 6; // every print of the first page is down
  if (template === 'bigyear' && field === 'year') return 7.4 * paceOf(128.5, bpm); // every letter is in
  if (template === 'frontpage') {
    const moment = { recapWord: 1, farewell: 5.2, year: 5.7, welcomeWord: 6.5, scrollCredits: 17 }[field];
    if (moment) return moment * paceOf(80, bpm);
  }
  if (template === 'flight') {
    if (field === 'hook') return 1 * paceOf(134.7, bpm);
    if (field === 'recapWord' || field === 'year') return 7.5 * paceOf(134.7, bpm); // the title is at rest
  }
  if (template === 'finale') {
    if (field === 'year') return 2.9 * paceOf(118, bpm);
    if (field === 'wrapWords') return 5.1 * paceOf(118, bpm); // "comes to an end" is all up
  }
  if (template === 'chapter') {
    if (field === 'curtain' || field === 'year') return 5.9 * paceOf(120, bpm);
    if (field === 'endCredits' || field === 'name') return 15 * paceOf(120, bpm);
  }
  if (field === 'left' || field === 'right') {
    if (template === 'polaroid') return startOf(Math.min(count - 1, 3), settings, count) + .95;
    if (template === 'beat') return beat * .7;
    return template === 'magazine' ? .3 : HOLD_START / 2;
  }
  if (template === 'remember') {
    const intro = introOf(settings);
    if (field === 'title' || field === 'year') return intro * .65;
    if (field === 'ending') return length - 1.5; // the last shot, in its 2 second tail
    if (field === 'credits') return intro + (length - 2 - intro) * .25;
  }
  if (template === 'goodbye' && (field === 'farewell' || field === 'year')) return 12.8 * beat;
  if (template === 'theend') {
    if (field === 'curtain') return 6 * beat;
    const from = 17 * beat, to = length - .8;
    if (field === 'year') return 12 * beat;
    if (field === 'endCredits') return from + (to - from) * .25;
    if (field === 'name') return from + (to - from) * .12;
  }
  if (template === 'rewind') {
    const lead = 9 * beat, roll = length - .6 - lead;
    if (field === 'year') return 7 * beat;
    if (field === 'rewindCredits') return lead + roll * .4;
    if (field === 'name') return lead + roll * .15;
  }
  return null;
}
