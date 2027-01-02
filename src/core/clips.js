import { shotAt, FORMATS } from './formats.js';
import { startOf, timed } from './timelines.js';
import { drawFrame } from './templates.js';

export const isVideo = file => file.type?.startsWith('video/') || /\.(mp4|mov|webm|m4v|ogv)$/i.test(file.name ?? '');

function waitFor(video, event) {
  return new Promise((resolve, reject) => {
    const finish = e => {
      clearTimeout(timer);
      video.removeEventListener(event, finish);
      video.removeEventListener('error', finish);
      if (e?.type === event) resolve();
      else reject(new Error('Could not decode video'));
    };
    const timer = setTimeout(finish, 15000);
    video.addEventListener(event, finish);
    video.addEventListener('error', finish);
  });
}

// History may still reference a removed clip. Release its URL once the decoder is unreachable.
const urls = new FinalizationRegistry(url => URL.revokeObjectURL(url));
export async function openClip(blob) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const url = URL.createObjectURL(blob);
  try {
    const ready = waitFor(video, 'loadeddata');
    video.src = url;
    await ready;
    // WebM recordings can omit the duration header. Seeking to the end lets the browser measure it.
    if (video.duration === Infinity) {
      for (const time of [1e9, 0]) {
        const ready = waitFor(video, 'seeked');
        video.currentTime = time;
        await ready;
      }
    }
    if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) throw Error('Invalid video');
    urls.register(video, url);
    return video;
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export function clipTime(photo, elapsed, ramp = 0) {
  const { trimIn, trimOut, speed } = photo;
  // Integrate a fast-slow-fast speed curve. Both ends land on the same cuts as normal playback.
  const position = Math.max(0, elapsed) * speed * (1 + ramp);
  return trimIn + position % (trimOut - trimIn);
}

async function decode(photo, target) {
  const { clip } = photo, { video } = clip;
  while (clip.pending) await clip.pending;
  if (clip.at === target && clip.frame?.width === photo.w && clip.frame.height === photo.h) return;
  if (Math.abs(video.currentTime - target) > .00001) {
    const ready = waitFor(video, 'seeked');
    video.currentTime = target;
    clip.pending = ready;
    try { await ready; } finally { clip.pending = null; }
  }
  clip.frame ??= document.createElement('canvas');
  const frame = clip.frame;
  if (frame.width !== photo.w || frame.height !== photo.h) {
    frame.width = photo.w;
    frame.height = photo.h;
  }
  frame.getContext('2d').drawImage(video, 0, 0, photo.w, photo.h);
  clip.at = target;
}

// Discover which sources the template draws, including nested tiles and split screens.
// Only seek those decoders. The first pass stays off the output canvas until all frames are ready.
export function createRenderer(ctx, photos, settings) {
  const { width, height } = ctx.canvas;
  if (!photos.some(p => p.clip)) return time => drawFrame(ctx, width, height, time, photos, settings);
  const plan = timed(photos, settings);
  const scratch = document.createElement('canvas');
  scratch.width = width;
  scratch.height = height;
  const probe = scratch.getContext('2d');
  const used = new Set();
  const cast = photos.map((photo, index) => photo.clip ? {
    ...photo,
    get mips() {
      used.add(index);
      return photo.clip.frame ? [photo.clip.frame] : photo.mips;
    },
  } : photo);
  const starts = photos.map((p, i) => p.clip ? startOf(i, plan, photos.length, false) : 0);
  return async time => {
    used.clear();
    drawFrame(probe, width, height, time, cast, plan);
    const shot = FORMATS[plan.template] && shotAt(time, photos.length, plan);
    await Promise.all([...used].map(i => {
      const elapsed = shot && [shot.photo, shot.other].includes(i) ? shot.since : time < starts[i] ? time : time - starts[i];
      const ramp = plan.template === 'velocity' && shot.u ? .72 * Math.sin(2 * Math.PI * shot.u) / (2 * Math.PI * shot.u) : 0;
      return decode(cast[i], clipTime(cast[i], elapsed, ramp));
    }));
    drawFrame(ctx, width, height, time, cast, plan);
  };
}
