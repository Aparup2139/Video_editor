// The phone with the preview, its player, and making the video.

import { useEffect, useRef } from 'react';
import { animate, motion, useAnimationFrame, useInView, useSpring, useTransform } from 'motion/react';
import { createRenderer } from '../core/clips.js';
import { GLIDE, calm, pointerX, pointerY, toward } from '../effects.js';
import { player } from '../player.js';
import { castOf, fewest, make, redo, saveCover, seek, setPlaying, share, totalOf, turnPhone, undo, useStudio } from '../studio.js';
import { MainButton } from './ui.jsx';

function Phone({ result }) {
  const { showingVideo, making, progress, video, settings: { template } } = useStudio();
  const rig = useRef(null), view = useRef(null), seen = useInView(view);

  // The phone has a soft spring: it leans towards the pointer, sways a little, and turns over to show the video.
  const soft = { stiffness: 60, damping: 11 };
  const leanX = useSpring(0, soft), leanY = useSpring(0, soft), flip = useSpring(0, { stiffness: 55, damping: 13 });
  const rotateY = useTransform(() => leanY.get() + flip.get());
  useAnimationFrame(now => {
    if (calm || !seen) return;
    const { left, top, width, height } = rig.current.getBoundingClientRect(), less = showingVideo || making ? .25 : 1;
    leanY.set((toward(pointerX, left + width / 2, 620) * 20 + Math.sin(now / 1900) * 5) * less);
    leanX.set((toward(pointerY, top + height / 2, 520) * -11 + Math.cos(now / 2300) * 2.5) * less);
  });
  useEffect(() => { if (calm) flip.jump(showingVideo ? 180 : 0); else flip.set(showingVideo ? 180 : 0); }, [showingVideo, flip]);

  useEffect(() => {
    let last, render, drawing = false, queued = false, disposed = false;
    // A decoder may take longer than a display frame. Skip intermediate requests while seeking.
    const paint = async time => {
      const state = useStudio.getState();
      if (disposed || !view.current || !state.photos.length || state.making || (state.playing && !seen)) return;
      if (drawing) { queued = true; return; }
      drawing = true;
      try {
        if (last?.photos !== state.photos || last?.settings !== state.settings) {
          render = createRenderer(view.current.getContext('2d'), castOf(state), state.settings);
          last = state;
        }
        await render(time);
      } catch (error) {
        console.warn('Video preview failed', error);
      } finally {
        drawing = false;
        if (queued) { queued = false; paint(player.time); }
      }
    };
    const unsubscribe = player.subscribe(paint);
    paint(player.time);
    return () => { disposed = true; unsubscribe(); };
  }, [seen]);

  // A new template fades in.
  const first = useRef(true);
  useEffect(() => {
    if (!first.current && !calm) animate(view.current, { opacity: [0, 1], scale: [1.05, 1] }, { duration: .7, ease: GLIDE });
    first.current = false;
  }, [template]);

  return (
    <div className="rig" ref={rig}>
      <motion.div className={`phone ${showingVideo ? 'flipped' : ''} ${making ? 'making' : ''}`} id="phone" style={{ rotateX: leanX, rotateY, '--made': progress }}>
        {Array.from({ length: 9 }, (_, i) => <i key={i} style={{ transform: `translateZ(${(i - 9) * 1.6}px)` }} />)}
        <div className="front"><canvas id="view" ref={view} width="540" height="960" role="img" aria-label="Preview of the reel" /></div>
        <div className="back" inert={!showingVideo}><video id="result" ref={result} src={video?.url} controls playsInline /></div>
      </motion.div>
    </div>
  );
}

function Player() {
  const { playing } = useStudio(), bar = useRef(null), clock = useRef(null);
  useEffect(() => player.subscribe(time => {
    bar.current.value = time / totalOf(useStudio.getState());
    clock.current.textContent = `${time.toFixed(1)}s`;
  }), []);
  return (
    <div className="player">
      <button id="play" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
      <input id="seek" ref={bar} type="range" min="0" max="1" step="0.001" defaultValue="0" aria-label="Position in the reel" onChange={e => seek(+e.target.value)} />
      <span id="clock" ref={clock}>0.0s</span>
    </div>
  );
}

export function Stage() {
  const state = useStudio(), { busy, photos, canUndo, canRedo, showingVideo, video, making, progress, status } = state;
  const result = useRef(null);
  useEffect(() => { if (!showingVideo) result.current.pause(); }, [showingVideo]);
  const cover = () => {
    if (!showingVideo) return saveCover();
    result.current.pause();
    saveCover(result.current.currentTime);
  };
  return (
    <section className={`stage ${showingVideo ? 'showing' : ''}`} aria-label="Preview">
      <Phone result={result} />
      <Player />
      <div className="edits">
        <div className="history" role="group" aria-label="History">
          <button id="undo" disabled={busy || !canUndo} onClick={undo}>Undo</button><button id="redo" disabled={busy || !canRedo} onClick={redo}>Redo</button>
        </div>
        <button id="cover" disabled={busy || !photos.length} onClick={cover}>Save this frame as cover</button>
      </div>
      {video && (
        <motion.div id="done" initial={calm ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, ease: GLIDE }}>
          <MainButton as="a" className="button" id="save" href={video.url} download={video.file.name}>Save {video.ext.toUpperCase()}</MainButton>
          {video.shareable && <button id="share" onClick={share}>Share</button>}
          <button id="flip" onClick={turnPhone}>{showingVideo ? 'Turn the phone back' : 'Show the finished video'}</button>
        </motion.div>
      )}
      <MainButton id="make" disabled={busy || photos.length < fewest(state)} onClick={make}>Make the video</MainButton>
      {making && <progress id="progress" max="1" value={progress} />}
      <p id="status" role="status">{status}</p>
    </section>
  );
}

// On a phone the preview scrolls away, so a small copy stays in the corner while text is typed.
export function Peek() {
  const canvas = useRef(null);
  useEffect(() => player.subscribe(() => {
    const view = document.getElementById('view');
    if (useStudio.getState().editing && view) requestAnimationFrame(() => canvas.current?.getContext('2d').drawImage(view, 0, 0, 216, 384));
  }), []);
  return <canvas id="peek" ref={canvas} width="216" height="384" aria-hidden="true" />;
}
