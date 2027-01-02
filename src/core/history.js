// Undo and redo. No DOM, so it can be tested in Node.
//
// A step is { settings, photos: [{ photo, spot, focus, zoom, hold }], songs, chosen, selected }.
// It points at the loaded photos instead of copying them, so taking a photo out can be undone.

const STEPS = 100;  // how far back it goes
const ABSENT = 12;  // removed photos it may keep in memory
const PAUSE = 1200; // ms; the same control used again within this time is one step, as when typing

const FIELDS = ['spot', 'focus', 'zoom', 'hold', 'trimIn', 'trimOut', 'speed'];

export const rowOf = photo => ({ photo, ...Object.fromEntries(FIELDS.map(field => [field, photo[field]])) });
// Puts a photo back as it was in a step.
export const putBack = ({ photo, ...fields }) => Object.assign(photo, fields);

// `selected` alone is not a change: looking at another photo is nothing to undo.
export function same(a, b) {
  const plain = step => JSON.stringify([step.settings, step.photos.map(({ photo, ...fields }) => fields),
    Object.entries(step.songs).map(([template, song]) => [template, song.name, song.bpm, song.offset, song.start, song.library?.id])]);
  return a.photos.length === b.photos.length && a.photos.every((row, i) => row.photo === b.photos[i].photo) && plain(a) === plain(b);
}

export function createHistory() {
  let past = [], now = null, future = [], tag = null, when = 0;

  // Removed photos are large, so the oldest steps go when too many are held.
  function trim() {
    const shown = new Set(now.photos.map(row => row.photo));
    const absent = () => new Set(past.flatMap(step => step.photos.map(row => row.photo)).filter(photo => !shown.has(photo))).size;
    while (past.length > STEPS || (past.length && absent() > ABSENT)) past.shift();
  }
  const go = (from, to) => {
    if (!from.length) return null;
    to.push(now);
    now = from.pop();
    tag = null;
    trim();
    return now;
  };

  return {
    // Starts again from here.
    reset(step) { past = []; future = []; now = step; tag = null; },
    // Keeps a change. `name` says which control made it, so that a run of small changes is one step.
    // Moving through the templates is always one step, however long it takes.
    add(step, name = null, at = Date.now()) {
      if (same(now, step)) return;
      if (!name || name !== tag || (name !== 'template' && at - when > PAUSE)) past.push(now);
      now = step;
      future = [];
      tag = name;
      when = at;
      trim();
    },
    // A change the visitor did not make, such as a default song arriving, joins the last step.
    amend(step) { now = step; },
    // Photos are made again, smaller, when many are added.
    swap(replace) {
      for (const step of [...past, now, ...future]) step.photos = step.photos.map(row => ({ ...row, photo: replace.get(row.photo) ?? row.photo }));
    },
    undo: () => go(past, future),
    redo: () => go(future, past),
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
  };
}
