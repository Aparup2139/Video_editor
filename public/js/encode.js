// Makes the video file in the browser: WebCodecs to MP4, or MediaRecorder where that is missing.

import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { FPS } from './motion.js';
import { drawFrame } from './templates.js';
import { lengthOf, timed } from './timelines.js';
import { RATE, renderTrack } from './audio.js';
import { BITRATE, createQuality } from './quality.js';

const WIDTH = 1080, HEIGHT = 1920;
const KEYFRAME = 5 * FPS; // frames between the ones a player can jump to

// Returns { blob, ext, sound }. `onProgress` is called with 0 to 1.
// `track` is { buffer, start } for a video with a song.
export async function makeVideo(photos, settings, onProgress = () => {}, track = null) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  const draw = time => drawFrame(ctx, WIDTH, HEIGHT, time, photos, settings);
  const length = lengthOf(photos.length, timed(photos, settings));
  const music = track && await renderTrack(track.buffer, track.start, length);
  const steady = await h264Config({ bitrateMode: 'quantizer' });
  if (steady) {
    try { return await encodeMp4(canvas, draw, length, steady, onProgress, music); } catch (error) { console.warn('Trying again with a fixed bitrate', error); }
  }
  const config = await h264Config({ bitrate: BITRATE });
  return config ? encodeMp4(canvas, draw, length, config, onProgress, music) : record(canvas, draw, length, onProgress, music);
}

// The best H.264 encoder here that takes `rate`: a fixed quality or a bitrate.
async function h264Config(rate) {
  if (!('VideoEncoder' in window)) return null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
    for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
      const config = { codec, width: WIDTH, height: HEIGHT, framerate: FPS, hardwareAcceleration, avc: { format: 'avc' }, ...rate };
      // A browser that does not know the setting drops it, and would use a bitrate of its own choosing.
      try {
        const { supported, config: read } = await VideoEncoder.isConfigSupported(config);
        if (supported && (!rate.bitrateMode || read.bitrateMode === rate.bitrateMode)) return config;
      } catch { /* try the next one */ }
    }
  }
  return null;
}

async function audioConfig() {
  if (!('AudioEncoder' in window)) return null;
  for (const [name, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) {
    const config = { codec, sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 };
    try { if ((await AudioEncoder.isConfigSupported(config)).supported) return { name, config }; } catch { /* try the next one */ }
  }
  return null;
}

async function encodeSound(muxer, music, config) {
  let failure = null;
  const encoder = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: e => { failure = e; } });
  encoder.configure(config);
  for (let from = 0; from < music.length; from += RATE / 10) {
    const frames = Math.min(RATE / 10, music.length - from);
    const data = new Float32Array(frames * 2);
    for (const channel of [0, 1]) data.set(music.getChannelData(channel).subarray(from, from + frames), channel * frames);
    const chunk = new AudioData({
      format: 'f32-planar', sampleRate: RATE, numberOfChannels: 2, numberOfFrames: frames,
      timestamp: Math.round(from * 1e6 / RATE), data,
    });
    encoder.encode(chunk);
    chunk.close();
  }
  await encoder.flush();
  if (failure) throw failure;
  encoder.close();
}

// Lets the page handle clicks and repaint. Timers would do, but browsers slow them to one a second
// in a tab that is not showing, and to 4 ms each elsewhere.
const bell = new MessageChannel();
const breathe = () => new Promise(done => {
  bell.port1.onmessage = done;
  bell.port2.postMessage(0);
});

// Waits until the encoder has worked off some of its queue, or has failed.
const roomIn = encoder => new Promise(done => {
  const timer = setTimeout(done, 100); // for browsers without the event
  encoder.addEventListener('dequeue', () => { clearTimeout(timer); done(); }, { once: true });
});

async function encodeMp4(canvas, draw, length, config, onProgress, music) {
  const sound = music && await audioConfig();
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: WIDTH, height: HEIGHT, frameRate: FPS },
    ...(sound && { audio: { codec: sound.name, numberOfChannels: 2, sampleRate: RATE } }),
    fastStart: 'in-memory',
  });
  let failure = null;
  const quality = config.bitrateMode === 'quantizer' ? createQuality() : null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      quality?.spent(chunk.byteLength, 1 / FPS);
      muxer.addVideoChunk(chunk, meta);
    },
    error: e => { failure = e; },
  });
  encoder.configure(config);

  const frames = Math.round(length * FPS);
  let rested = performance.now();
  for (let i = 0; i < frames; i++) {
    if (failure) throw failure;
    draw(i / FPS);
    const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
    encoder.encode(frame, { keyFrame: i % KEYFRAME === 0, ...(quality && { avc: { quantizer: quality.next() } }) });
    frame.close();
    onProgress(i / frames);
    while (encoder.encodeQueueSize > 4 && !failure) await roomIn(encoder);
    if (performance.now() - rested > 12) {
      await breathe();
      rested = performance.now();
    }
  }
  await encoder.flush();
  if (failure) throw failure;
  encoder.close();
  if (sound) await encodeSound(muxer, music, sound.config);
  muxer.finalize();
  return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4', sound: sound?.name ?? null };
}

// Older browsers: play the reel once in real time and record the canvas.
async function record(canvas, draw, length, onProgress, music) {
  const mimeType = [...(music ? ['video/mp4;codecs=avc1,mp4a.40.2'] : []), 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    .find(type => window.MediaRecorder?.isTypeSupported(type));
  if (!mimeType || !canvas.captureStream) throw new Error('This browser has no video encoder');
  draw(0);
  const stream = canvas.captureStream(FPS);
  let player = null, source = null;
  if (music) {
    player = new AudioContext();
    await player.resume();
    const out = player.createMediaStreamDestination();
    source = player.createBufferSource();
    source.buffer = music;
    source.connect(out);
    stream.addTrack(out.stream.getAudioTracks()[0]);
  }
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITRATE });
  const parts = [];
  recorder.ondataavailable = e => parts.push(e.data);
  const stopped = new Promise(done => { recorder.onstop = done; });
  recorder.start();
  source?.start();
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
  player?.close();
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  return { blob: new Blob(parts, { type: `video/${ext}` }), ext, sound: music ? 'recorded' : null };
}
