import test from 'node:test';
import assert from 'node:assert/strict';
import { BITRATE, createQuality } from '../public/js/quality.js';

// Encodes `seconds` of frames whose size at quantizer 20 is `mbps`, halving every 6 steps as H.264 does.
// Sizes are reported a few frames late, as a real encoder does. Returns the average Mbps and the quantizers.
function encode(mbps, seconds, late = 6) {
  const quality = createQuality(), waiting = [], used = [];
  let bytes = 0;
  for (let i = 0; i < seconds * 30; i++) {
    const quantizer = quality.next();
    used.push(quantizer);
    waiting.push(mbps * 1e6 / 8 / 30 * 2 ** ((20 - quantizer) / 6));
    if (waiting.length > late) { const size = waiting.shift(); bytes += size; quality.spent(size, 1 / 30); }
  }
  return { mbps: (bytes + waiting.reduce((a, b) => a + b, 0)) * 8 / seconds / 1e6, used };
}

test('a reel within the budget keeps the same fine quality all the way through', () => {
  assert.deepEqual(new Set(encode(12, 20).used), new Set([20]));
});

test('grainy photos are held near the budget, without the quality jumping about', () => {
  for (const mbps of [30, 85]) {
    const { mbps: got, used } = encode(mbps, 20), settled = used.slice(120);
    assert.ok(got < BITRATE / 1e6 * 1.15, `${mbps} came out at ${got}`);
    assert.ok(Math.max(...settled) - Math.min(...settled) <= 3, `quantizer ${Math.min(...settled)} to ${Math.max(...settled)}`);
  }
});

test('a short burst is paid for from what quieter frames saved, and quality comes back after a long one', () => {
  const quality = createQuality(), second = mbps => { for (let i = 0; i < 30; i++) quality.spent(mbps * 1e6 / 8 / 30, 1 / 30); return quality.next(); };
  assert.equal(second(3), 20);
  assert.equal(second(26), 20);
  assert.ok(second(40) > 20);
  second(2); second(2);
  assert.equal(second(2), 20);
});
