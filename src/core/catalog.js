// The photo templates, in the order they show. The viral formats follow them, from formats.js.

import { FORMATS } from './formats.js';

export const PHOTO_TEMPLATES = [
  { id: 'goodbye', name: 'Goodbye', note: 'Prints, blur and film' },
  { id: 'theend', name: 'The End', note: 'Lettered title, film credits' },
  { id: 'polaroid', name: 'Polaroid drop', note: 'Prints drop onto a table' },
  { id: 'zoom', name: 'Zoom out', note: 'Each photo shrinks into the next' },
  { id: 'remember', name: 'Remember', note: 'Big title, rolling credits' },
  { id: 'magazine', name: 'Magazine', note: 'Pages with headlines' },
  { id: 'beat', name: 'Beat cuts', note: 'Hard cuts on the beat' },
  { id: 'rewind', name: 'Rewind', note: 'Months count back' },
  { id: 'wordcut', name: 'Word cuts', note: 'One word on each cut' },
  { id: 'collage', name: 'Collage', note: 'Photos pop into a collage' },
  { id: 'bigyear', name: 'Big year', note: 'Your year built from photos' },
  { id: 'chapter', name: 'Final chapter', note: 'A photo tunnel, then movie credits' },
  { id: 'finale', name: 'Season finale', note: 'A photo pile, then fast cuts' },
  { id: 'flight', name: 'Recap flight', note: 'A plane, a zoom, then quick cuts' },
  { id: 'frontpage', name: 'Front page recap', note: 'Headlines, then rolling credits' },
];

export const CATALOG = [...PHOTO_TEMPLATES, ...Object.entries(FORMATS).map(([id, { name, note }]) => ({ id, name, note }))];
