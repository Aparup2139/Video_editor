// What the moving parts of the page share: whether to move at all, and where the pointer is.
// All of it is decoration: every control works the same with less animation.

import { motionValue } from 'motion/react';

// Set by the script in index.html: the visitor's own choice, or else what their system asks for.
export const calm = document.documentElement.classList.contains('calm');
export const smoothly = calm ? 'instant' : 'smooth'; // for scrolling

export const hasMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

// The pointer, in pixels from the window's corner. Nothing leans until it has `moved`: a phone may never have one.
export const pointerX = motionValue(0), pointerY = motionValue(0);
let moved = false;
if (!calm) addEventListener('pointermove', e => { moved = true; pointerX.set(e.clientX); pointerY.set(e.clientY); }, { passive: true });

// Where the pointer is from a middle point, between -1 and 1. Farther than `reach` pixels counts as 1.
export const toward = (pointer, middle, reach) => (moved ? Math.max(-1, Math.min(1, (pointer.get() - middle) / reach)) : 0);

export const GLIDE = [.16, 1, .3, 1]; // the page's easing

export function chooseMotion(full) {
  localStorage.setItem('recap-motion', full ? 'full' : 'calm');
  location.reload();
}
