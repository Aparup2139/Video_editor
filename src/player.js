// The preview's clock. The time changes many times a second, so it stays out of React's state:
// whatever shows it subscribes here and draws itself.

const listeners = new Set();
let time = 0;

export const player = {
  get time() { return time; },
  set time(value) { time = value; },
  paint() { for (const draw of listeners) draw(time); },
  subscribe(draw) {
    listeners.add(draw);
    return () => listeners.delete(draw);
  },
};
