// Finds the tempo and first beat of a song. Pure maths, no DOM, so it can be tested in Node.

const HOP = 512;
const SLOW = 70, FAST = 160; // tempos outside this are folded into it
const LISTEN = 60;           // seconds of the song that are looked at

// How sharply the loudness rises in each slice of the song.
function onsets(samples, rate) {
  const n = Math.floor(Math.min(samples.length, rate * LISTEN) / HOP);
  const rise = new Float32Array(n);
  let before = 0;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = i * HOP; j < (i + 1) * HOP; j++) sum += samples[j] * samples[j];
    const loud = Math.log1p(100 * Math.sqrt(sum / HOP));
    rise[i] = Math.max(0, loud - before);
    before = loud;
  }
  // Widen each hit a little, so a beat that falls between two slices still counts.
  return rise.map((v, i) => Math.max(v, .6 * (rise[i - 1] ?? 0), .6 * (rise[i + 1] ?? 0)));
}

// The best place to start a grid of beats `period` slices apart, and how much it hits.
function comb(env, period) {
  let best = { score: 0, phase: 0 };
  for (let phase = 0; phase < period; phase++) {
    let sum = 0, n = 0;
    for (let at = phase; at < env.length - .5; at += period) { sum += env[Math.round(at)]; n++; }
    if (sum / n > best.score) best = { score: sum / n, phase };
  }
  return best;
}

// Returns { bpm, offset } with offset in seconds, or null when there is nothing to follow.
export function detectBeats(samples, rate) {
  const env = onsets(samples, rate), perSecond = rate / HOP;
  const at = bpm => ({ bpm, ...comb(env, perSecond * 60 / bpm) });

  let best = at(SLOW);
  for (let i = 1; i <= (FAST - SLOW) * 10; i++) {
    const found = at(SLOW + i / 10);
    if (found.score > best.score) best = found;
  }
  if (!best.score) return null;

  // Half time hits just as well as the real tempo, so take the faster one when it does too.
  if (best.bpm * 2 <= FAST) {
    for (let d = -10; d <= 10; d++) {
      const double = at(best.bpm * 2 + d / 10);
      if (double.bpm <= FAST && double.score > best.score * .8) { best = double; break; }
    }
  }
  return { bpm: Math.round(best.bpm * 10) / 10, offset: best.phase / perSecond };
}
