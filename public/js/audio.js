// Song playback for the preview and the sound track for the export. The song stays on this device.

export const RATE = 48000;
const FADE = .6; // seconds of fade-out at the end of the video

let context;
const audio = () => (context ??= new AudioContext());

export const decodeSong = async blob => audio().decodeAudioData(await blob.arrayBuffer());

// Browsers keep sound off until the page has been tapped or typed in.
export const unlock = () => { context?.resume(); };

let playing = null; // { source, from, at }: the song position `from` was heard at clock time `at`

export function stop() {
  playing?.source.stop();
  playing = null;
}

// Call on every preview frame: starts, restarts or stops the song to match the picture.
export function follow(buffer, position, wanted) {
  if (!buffer || !wanted || context?.state !== 'running' || position >= buffer.duration) return stop();
  if (playing?.source.buffer === buffer && Math.abs(playing.from + context.currentTime - playing.at - position) < .12) return;
  stop();
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start(0, position);
  playing = { source, from: position, at: context.currentTime };
}

// The stretch of the song that goes into a video of `length` seconds, faded out at the end.
export function renderTrack(buffer, start, length) {
  const offline = new OfflineAudioContext(2, Math.ceil(length * RATE), RATE);
  const source = offline.createBufferSource(), gain = offline.createGain();
  source.buffer = buffer;
  gain.gain.setValueAtTime(1, Math.max(0, length - FADE));
  gain.gain.linearRampToValueAtTime(0, length);
  source.connect(gain).connect(offline.destination);
  source.start(0, start);
  return offline.startRendering();
}
