// Reordering the photo strip.

// A copy of the list with one item moved. The same list when either place is outside it.
export function moveItem(list, from, to) {
  const inside = i => i >= 0 && i < list.length;
  if (!inside(from) || !inside(to)) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
