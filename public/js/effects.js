// Movement of the page itself: headings that stretch, panels that swing in, the phone that leans,
// template cards in a coverflow, and page colours taken from the reel.
// All of it is decoration: every control works the same with this file's effects switched off.

export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;

/* ---------- colours from the reel ---------- */

const probe = document.createElement('canvas');
probe.width = probe.height = 12;
const pen = probe.getContext('2d', { willReadFrequently: true });

// OKLab a and b of an sRGB colour: enough to know its hue and how vivid it is.
function chroma(r, g, b) {
  const [x, y, z] = [r, g, b].map(v => (v / 255) ** 2.2);
  const l = Math.cbrt(.4122 * x + .5363 * y + .0515 * z), m = Math.cbrt(.2119 * x + .6807 * y + .1074 * z), s = Math.cbrt(.0883 * x + .2817 * y + .63 * z);
  return [1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s];
}

let hue = 42;
// Turns the page towards the strongest colour in `canvas`. Grey pictures leave it as it was.
export function takeHue(canvas, onChange) {
  pen.drawImage(canvas, 0, 0, 12, 12);
  const { data } = pen.getImageData(0, 0, 12, 12);
  let a = 0, b = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [x, y] = chroma(data[i], data[i + 1], data[i + 2]), weight = Math.hypot(x, y);
    a += x * weight;
    b += y * weight;
  }
  if (Math.hypot(a, b) / 144 < .0012) return;
  const found = Math.atan2(b, a) * 180 / Math.PI;
  const turn = ((found - hue) % 360 + 540) % 360 - 180; // the short way round
  if (Math.abs(turn) < 8) return;
  hue += turn;
  root.style.setProperty('--hue', hue.toFixed(1));
  onChange?.(hue);
}

// The accent colour as WebGL wants it.
export function accentRgb(h = hue, l = .66, c = .17) {
  const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180);
  const L = (l + .3963 * a + .2158 * b) ** 3, M = (l - .1056 * a - .0639 * b) ** 3, S = (l - .0895 * a - 1.2915 * b) ** 3;
  return [4.0767 * L - 3.3077 * M + .231 * S, -1.2685 * L + 2.6098 * M - .3413 * S, -.0042 * L - .7034 * M + 1.7076 * S]
    .map(v => Math.min(1, Math.max(0, v)) ** (1 / 2.2));
}

/* ---------- headings whose letters widen under the pointer ---------- */

const headings = [...document.querySelectorAll('[data-stretch]')].map(el => {
  const text = el.textContent;
  el.setAttribute('aria-label', text);
  const letters = [...text].map(letter => {
    const span = document.createElement('span');
    span.textContent = letter === ' ' ? '\u00A0' : letter;
    span.setAttribute('aria-hidden', 'true');
    return span;
  });
  el.replaceChildren(...letters);
  return { el, letters, live: false };
});

let pointer = null, queued = false;
function stretch() {
  queued = false;
  for (const { el, letters, live } of headings) {
    if (!live) continue;
    const box = el.getBoundingClientRect();
    const close = pointer && pointer.y > box.top - 160 && pointer.y < box.bottom + 160;
    if (!close && !el.dataset.warm) continue;
    // Measure everything first, then write, so the browser lays the line out once.
    const pulls = letters.map(span => {
      const b = span.getBoundingClientRect();
      return close ? Math.max(0, 1 - Math.hypot(pointer.x - b.left - b.width / 2, (pointer.y - b.top - b.height / 2) * 1.2) / 220) : 0;
    });
    letters.forEach((span, i) => { span.style.fontVariationSettings = pulls[i] ? `"wdth" ${100 + 50 * pulls[i]}, "wght" ${640 + 260 * pulls[i]}` : ''; });
    if (close) el.dataset.warm = 1; else delete el.dataset.warm;
  }
}

/* ---------- panels ---------- */

export function startEffects() {
  const seen = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      const heading = headings.find(h => h.el === target);
      if (heading) heading.live = isIntersecting;
      if (isIntersecting) target.classList.add('in');
    }
  }, { rootMargin: '0px 0px 60px 0px' });
  if (!still) document.body.classList.add('moving');
  for (const el of document.querySelectorAll('.panel, [data-stretch]')) seen.observe(el);

  if (still || !mouse) return;
  addEventListener('pointermove', e => {
    pointer = { x: e.clientX, y: e.clientY };
    if (!queued) { queued = true; requestAnimationFrame(stretch); }
    // The light on a panel's edge follows the pointer.
    const panel = e.target.closest?.('.panel');
    if (panel) {
      const box = panel.getBoundingClientRect();
      panel.style.setProperty('--mx', `${e.clientX - box.left}px`);
      panel.style.setProperty('--my', `${e.clientY - box.top}px`);
    }
  }, { passive: true });

  // Main buttons lean towards the pointer.
  for (const button of document.querySelectorAll('.primary')) {
    button.addEventListener('pointermove', e => {
      const box = button.getBoundingClientRect();
      button.style.translate = `${(e.clientX - box.left - box.width / 2) * .14}px ${(e.clientY - box.top - box.height / 2) * .22}px`;
    });
    button.addEventListener('pointerleave', () => { button.style.translate = ''; });
  }
}

/* ---------- the phone ---------- */

// Gives the phone its thickness and lets it lean towards the pointer on a soft spring.
export function startPhone(phone) {
  for (let i = 1; i <= 9; i++) {
    const slice = document.createElement('i');
    slice.style.transform = `translateZ(${-i * 1.6}px)`;
    phone.prepend(slice);
  }
  if (still) return;
  let x = 0, y = 0, vx = 0, vy = 0, live = false, frame = 0;
  const step = now => {
    const box = phone.parentElement.getBoundingClientRect();
    const calm = phone.classList.contains('flipped') || phone.classList.contains('making') ? .25 : 1;
    const wantX = (pointer ? Math.max(-1, Math.min(1, (pointer.x - box.left - box.width / 2) / 620)) * 20 : 0) * calm + Math.sin(now / 1900) * 5 * calm;
    const wantY = (pointer ? Math.max(-1, Math.min(1, (pointer.y - box.top - box.height / 2) / 520)) * -11 : 0) * calm + Math.cos(now / 2300) * 2.5 * calm;
    vx = (vx + (wantX - x) * .035) * .86;
    vy = (vy + (wantY - y) * .035) * .86;
    x += vx;
    y += vy;
    phone.style.setProperty('--ry', `${x.toFixed(2)}deg`);
    phone.style.setProperty('--rx', `${y.toFixed(2)}deg`);
    frame = live ? requestAnimationFrame(step) : 0;
  };
  new IntersectionObserver(([entry]) => {
    live = entry.isIntersecting;
    if (live && !frame) frame = requestAnimationFrame(step);
  }).observe(phone.parentElement);
}

/* ---------- template coverflow ---------- */

// Turns a sideways scroller of buttons into a coverflow. Scrolling, snapping and focus stay the browser's own.
export function startCoverflow(picker) {
  const pose = () => {
    const middle = picker.scrollLeft + picker.clientWidth / 2;
    for (const card of picker.children) {
      const d = (card.offsetLeft + card.offsetWidth / 2 - middle) / card.offsetWidth, far = Math.min(4, Math.abs(d));
      const near = Math.max(0, 1 - far), side = Math.max(-1, Math.min(1, d));
      card.style.zIndex = 20 - Math.round(far * 4);
      card.firstElementChild.style.transform = still ? '' :
        `perspective(1000px) translateX(${-side * Math.max(0, far - .6) * 20}%) translateZ(${near * 70 - far * 55}px) rotateY(${-side * 42}deg)`;
      card.style.setProperty('--near', near.toFixed(3));
    }
  };
  let queued = false;
  picker.addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; pose(); }); }
  }, { passive: true });
  new ResizeObserver(pose).observe(picker);
  pose();
  return {
    // Brings a card to the middle without moving the page up or down.
    centre(card, smooth = true) {
      picker.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - picker.clientWidth / 2, behavior: smooth && !still ? 'smooth' : 'instant' });
    },
  };
}
