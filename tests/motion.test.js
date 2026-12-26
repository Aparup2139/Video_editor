import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, HOLD_START, cameraAt, clampSpot, duration, ease } from '../public/js/motion.js';

const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, `${a} is not close to ${b}`);
const spots = [[.6, .2], [.1, .9], [.5, .5], [0, 1]];

test('ease starts at 0, ends at 1 and never backs up', () => {
  near(ease(0), 0);
  near(ease(1), 1);
  for (let u = 0; u < 1; u += .001) assert.ok(ease(u + .001) >= ease(u) - 1e-9);
});

test('duration adds one step per photo after the first', () => {
  near(duration(8, 2) - duration(7, 2), 2);
});

test('each zoom starts exactly on the tile, so the cut is invisible', () => {
  for (let i = 1; i < spots.length; i++) {
    const view = cameraAt(HOLD_START + (i - 1) * DEFAULTS.seconds + 1e-9, spots, DEFAULTS);
    const [x, y] = clampSpot(spots[i], DEFAULTS.tile);
    assert.equal(view.index, i);
    near(view.size, DEFAULTS.tile, 1e-4);
    near(view.cx, x, 1e-4);
    near(view.cy, y, 1e-4);
  }
});

test('the camera never looks past the edge of a photo', () => {
  for (let t = 0; t < duration(spots.length, DEFAULTS.seconds); t += .01) {
    const { cx, cy, size } = cameraAt(t, spots, DEFAULTS);
    for (const c of [cx, cy]) assert.ok(c - size / 2 > -1e-9 && c + size / 2 < 1 + 1e-9);
  }
});

test('the reel ends on the whole last photo', () => {
  const view = cameraAt(duration(spots.length, DEFAULTS.seconds), spots, DEFAULTS);
  assert.equal(view.index, spots.length - 1);
  near(view.size, 1);
});
