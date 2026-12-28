// The songs that ship with the app. See public/tracks/README.md.

// The listed song for a template, or null when the visitor has made their own choice.
export function defaultTrack(list, template, saved) {
  const entry = list[template];
  const usable = entry && typeof entry.file === 'string' && /^[\w-][\w .-]*$/.test(entry.file);
  return !saved && usable ? entry : null;
}
