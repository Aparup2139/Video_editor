// Small pieces that the rest of the page is built from.

import { useRef } from 'react';
import { motion, useInView, useMotionTemplate, useMotionValue, useMotionValueEvent, useSpring } from 'motion/react';
import { FORMATS } from '../core/formats.js';
import { GLIDE, calm, hasMouse, pointerX, pointerY } from '../effects.js';
import { useStudio } from '../studio.js';

/* ---------- headings whose letters rise under the pointer ---------- */

function Letter({ children, order, near }) {
  const box = useRef(null), pull = useSpring(0, { stiffness: 170, damping: 14 });
  const y = useMotionTemplate`0 ${pull}px`;
  useMotionValueEvent(near, 'change', close => {
    if (!close) return pull.set(0);
    const { left, top, width, height } = box.current.getBoundingClientRect();
    pull.set(-9 * Math.max(0, 1 - Math.hypot(close.x - left - width / 2, (close.y - top - height / 2) * 1.2) / 220));
  });
  useMotionValueEvent(pull, 'change', value => { box.current.style.color = value < -3 ? 'var(--accent)' : ''; });
  return (
    <motion.span ref={box} style={{ translate: y }} variants={{ away: { opacity: 0, y: '60%', rotate: 8 }, in: { opacity: 1, y: 0, rotate: 0 } }}
      transition={{ duration: .8, ease: GLIDE, delay: order * .03 }}>{children === ' ' ? '\u00A0' : children}</motion.span>
  );
}

export function Heading({ children }) {
  const ref = useRef(null), seen = useInView(ref), near = useMotionValue(null);
  const follow = () => {
    if (!hasMouse || !seen) return;
    const { top, bottom } = ref.current.getBoundingClientRect(), x = pointerX.get(), y = pointerY.get();
    if (y > top - 160 && y < bottom + 160) near.set({ x, y }); else if (near.get()) near.set(null);
  };
  useMotionValueEvent(pointerX, 'change', follow);
  useMotionValueEvent(pointerY, 'change', follow);
  if (calm) return <h2 className="stretch">{children}</h2>;
  return (
    <motion.h2 ref={ref} className="stretch" aria-label={children} initial="away" whileInView="in" viewport={{ once: true }}>
      <span aria-hidden="true">{[...children].map((letter, i) => <Letter key={i} order={i} near={near}>{letter}</Letter>)}</span>
    </motion.h2>
  );
}

/* ---------- panels that swing in ---------- */

export function Panel({ as = 'section', className = '', children, ...props }) {
  const Box = motion[as], x = useMotionValue('50%'), y = useMotionValue('0px');
  // The light on a panel's edge follows the pointer.
  const light = e => {
    const box = e.currentTarget.getBoundingClientRect();
    x.set(`${e.clientX - box.left}px`);
    y.set(`${e.clientY - box.top}px`);
  };
  return (
    <Box className={`panel ${className}`} {...props} style={{ '--mx': x, '--my': y, transformPerspective: 1300 }} onPointerMove={calm || !hasMouse ? undefined : light}
      initial={calm ? false : { opacity: 0, y: 60, rotateX: -12 }} whileInView={{ opacity: 1, y: 0, rotateX: 0 }} viewport={{ once: true, margin: '0px 0px 60px 0px' }}
      transition={{ duration: calm ? 0 : 1.3, ease: GLIDE }}>{children}</Box>
  );
}

/* ---------- main buttons, which lean towards the pointer ---------- */

export function MainButton({ as = 'button', className = '', ...props }) {
  const Button = motion[as], spring = { stiffness: 220, damping: 16 };
  const x = useSpring(0, spring), y = useSpring(0, spring), translate = useMotionTemplate`${x}px ${y}px`;
  const lean = e => {
    const box = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - box.left - box.width / 2) * .14);
    y.set((e.clientY - box.top - box.height / 2) * .22);
  };
  return <Button className={`primary ${className}`} style={{ translate }} onPointerMove={calm || !hasMouse ? undefined : lean} onPointerLeave={() => { x.set(0); y.set(0); }} {...props} />;
}

/* ---------- fields ---------- */

// Whether the picked template uses a control. `templates` is a list of names; `viral` stands for all viral formats.
export const useShown = templates => useStudio(({ settings: { template } }) => !templates || templates.split(' ').some(name => name === template || (name === 'viral' && template in FORMATS)));

// A labelled control that shows only for the templates that use it.
export function Field({ templates, label, note, children, ...props }) {
  const shown = useShown(templates);
  return <label hidden={!shown} {...props}><span>{label}{note}</span>{children}</label>;
}
