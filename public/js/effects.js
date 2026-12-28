// Movement of the page itself: headings that stretch, panels that swing in, the phone that leans,
// and template cards in a coverflow.
// All of it is decoration: every control works the same with this file's effects switched off.

// Set by the script in index.html: the visitor's own choice, or else what their system asks for.
export const calm = document.documentElement.classList.contains('calm');
const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---------- headings whose letters rise under the pointer ---------- */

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
    letters.forEach((span, i) => {
      span.style.transform = pulls[i] ? `translateY(${-9 * pulls[i]}px)` : '';
      span.style.color = pulls[i] > .35 ? 'var(--accent)' : '';
    });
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
  if (!calm) document.body.classList.add('moving');
  for (const el of document.querySelectorAll('.panel, [data-stretch]')) seen.observe(el);

  if (calm || !mouse) return;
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
  if (calm) return;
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
      if (card.hidden) continue;
      const d = (card.offsetLeft + card.offsetWidth / 2 - middle) / card.offsetWidth, far = Math.min(4, Math.abs(d));
      const near = Math.max(0, 1 - far), side = Math.max(-1, Math.min(1, d));
      card.style.zIndex = 20 - Math.round(far * 4);
      card.firstElementChild.style.transform = calm ? '' :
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
    pose,
    // Brings a card to the middle without moving the page up or down.
    centre(card, smooth = true) {
      picker.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - picker.clientWidth / 2, behavior: smooth && !calm ? 'smooth' : 'instant' });
    },
  };
}
