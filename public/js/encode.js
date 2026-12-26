// Makes the video file in the browser: WebCodecs to MP4, or MediaRecorder where that is missing.

import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { FPS, duration } from './motion.js';
import { drawFrame } from './render.js';

const WIDTH = 1080, HEIGHT = 1920, BITRATE = 14e6;

// Returns { blob, ext }. `onProgress` is called with 0 to 1.
export async function makeVideo(photos, settings, onProgress = () => {}) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  const draw = time => drawFrame(ctx, WIDTH, HEIGHT, time, photos, settings);
  const length = duration(photos.length, settings.seconds);
  const config = await h264Config();
  return config ? encodeMp4(canvas, draw, length, config, onProgress) : record(canvas, draw, length, onProgress);
}

async function h264Config() {
  if (!('VideoEncoder' in window)) return null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
    for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
      const config = { codec, width: WIDTH, height: HEIGHT, bitrate: BITRATE, framerate: FPS, hardwareAcceleration, avc: { format: 'avc' } };
      try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* try the next one */ }
    }
  }
  return null;
}

async function encodeMp4(canvas, draw, length, config, onProgress) {
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: WIDTH, height: HEIGHT, frameRate: FPS },
    fastStart: 'in-memory',
  });
  let failure = null;
  const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failure = e; } });
  encoder.configure(config);

  const frames = Math.round(length * FPS);
  for (let i = 0; i < frames; i++) {
    if (failure) throw failure;
    draw(i / FPS);
    const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
    encoder.encode(frame, { keyFrame: i % 60 === 0 });
    frame.close();
    onProgress(i / frames);
    // Let the page breathe, and wait when the encoder falls behind.
    do await new Promise(done => setTimeout(done)); while (encoder.encodeQueueSize > 4 && !failure);
  }
  await encoder.flush();
  if (failure) throw failure;
  encoder.close();
  muxer.finalize();
  return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
}

// Older browsers: play the reel once in real time and record the canvas.
async function record(canvas, draw, length, onProgress) {
  const mimeType = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    .find(type => window.MediaRecorder?.isTypeSupported(type));
  if (!mimeType || !canvas.captureStream) throw new Error('This browser has no video encoder');
  draw(0);
  const recorder = new MediaRecorder(canvas.captureStream(FPS), { mimeType, videoBitsPerSecond: BITRATE });
  const parts = [];
  recorder.ondataavailable = e => parts.push(e.data);
  const stopped = new Promise(done => { recorder.onstop = done; });
  recorder.start();
  const start = performance.now();
  await new Promise(done => {
    const step = () => {
      const time = (performance.now() - start) / 1000;
      if (time >= length) return done();
      draw(time);
      onProgress(time / length);
      requestAnimationFrame(step);
    };
    step();
  });
  recorder.stop();
  await stopped;
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  return { blob: new Blob(parts, { type: `video/${ext}` }), ext };
}
