// How finely each frame of an export is encoded. Pure maths, no DOM, so it can be tested in Node.
//
// A fixed bitrate spends as much on a still photo as on a fast cut. A fixed quality spends only what
// each frame needs, but has no ceiling, and grainy photos can make it huge. So quality stays fixed
// until a reel runs over the budget, and drops just enough to come back to it.

export const BITRATE = 14e6; // the budget, and the bitrate where the browser cannot fix the quality
const FINE = 20, COARSE = 36; // H.264 quantizers: lower is finer. 20 looks as good as 14 Mbps did
const SPARE = 1;             // seconds of budget a reel may save up or start with, for bursts of cuts
const STEP = 12;             // how much coarser each second of debt makes the next frames

export function createQuality(bitrate = BITRATE) {
  let debt = -SPARE; // seconds of budget spent beyond what the frames so far were due
  return {
    // Tell it about each encoded frame: its size, and how long it shows in seconds.
    spent(bytes, seconds) { debt = Math.max(-SPARE, debt + bytes * 8 / bitrate - seconds); },
    // The quantizer for the next frame.
    next: () => Math.min(COARSE, FINE + Math.ceil(Math.max(0, debt) * STEP)),
  };
}
