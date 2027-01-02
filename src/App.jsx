import { useEffect, useRef, useState } from 'react';
import { useAnimationFrame } from 'motion/react';
import { stop, unlock } from './core/audio.js';
import { smoothly } from './effects.js';
import { addFiles, addSong, redo, start, tick, undo, useStudio } from './studio.js';
import { EditPanel, MusicPanel } from './components/Edit.jsx';
import { Hero } from './components/Hero.jsx';
import { PhotoPanel, PhotosPanel, SpotPanel } from './components/Photos.jsx';
import { Peek, Stage } from './components/Stage.jsx';
import { Templates } from './components/Templates.jsx';
import { Panel } from './components/ui.jsx';

// Some computers leave HEIC out of “images”. Phones do not, and an iPhone asked for HEIC would stop making JPGs itself.
const PHOTOS = matchMedia('(pointer: coarse)').matches ? 'image/*,video/*' : 'image/*,video/*,.heic,.heif,.mov,.m4v,.webm';

// Listens on the whole window for as long as the page is open.
function useWindow(events) {
  const latest = useRef(events);
  useEffect(() => { latest.current = events; });
  useEffect(() => {
    const names = Object.keys(latest.current), listen = e => latest.current[e.type](e);
    for (const name of names) addEventListener(name, listen);
    return () => { for (const name of names) removeEventListener(name, listen); };
  }, []);
}

function onKey(e) {
  unlock();
  if (e.target.closest?.('dialog') || !(e.metaKey || e.ctrlKey) || e.altKey || e.target.matches?.('input:not([type=range], [type=color]), textarea')) return; // text boxes have their own undo
  const key = e.key.toLowerCase();
  if (key !== 'z' && !(key === 'y' && e.ctrlKey)) return;
  e.preventDefault();
  if (key === 'y' || e.shiftKey) redo(); else undo();
}

export default function App() {
  const file = useRef(null), fromHero = useRef(false), [over, setOver] = useState(false);
  const editing = useStudio(state => state.editing);
  useEffect(() => { start(); }, []);
  useEffect(() => { document.body.classList.toggle('editing', editing); }, [editing]);
  useAnimationFrame((_, delta) => tick(Math.min(.1, delta / 1000)));

  useWindow({
    keydown: onKey,
    pointerdown: unlock, // browsers keep sound off until the page has been tapped
    visibilitychange: () => { if (document.hidden) stop(); },
    dragover: e => { e.preventDefault(); setOver(true); },
    dragleave: e => { if (!e.relatedTarget) setOver(false); },
    drop: async e => {
      e.preventDefault();
      setOver(false);
      const files = [...e.dataTransfer.files], isAudio = f => /^audio\//.test(f.type);
      await addSong(files.find(isAudio));
      addFiles(files.filter(f => !isAudio(f)));
    },
  });

  const add = hero => {
    fromHero.current = hero;
    file.current.click();
  };
  const picked = e => {
    if (fromHero.current && e.target.files.length) document.getElementById('studio').scrollIntoView({ behavior: smoothly });
    addFiles([...e.target.files]);
    e.target.value = '';
  };

  return (
    <>
      <main>
        <Hero onAdd={() => add(true)} />
        <Templates />
        <div className="studio" id="studio">
          <Stage />
          <div className="panels">
            <PhotosPanel onAdd={() => add(false)} over={over} />
            <PhotoPanel />
            <SpotPanel />
            <MusicPanel />
            <EditPanel />
            <Panel as="details">
              <summary>Posting it with a song</summary>
              <ol>
                <li>A song added here is saved inside the video. Instagram may mute or block music you do not have the rights to.</li>
                <li>To use Instagram audio instead, remove the song here and add it inside Instagram.</li>
                <li>For a cover, stop the preview on a good frame and press “Save this frame as cover”. Then pick that picture when Instagram asks for a cover. The profile grid trims its top and bottom.</li>
                <li>If cuts miss the beat, move “Song speed” or “Seconds per photo”, then save again.</li>
              </ol>
            </Panel>
          </div>
        </div>
        <input id="file" ref={file} type="file" accept={PHOTOS} multiple hidden onChange={picked} />
        <Peek />
      </main>
      <footer>Made by Aparup ft Avash · <a href="https://github.com/Aparup2139/Video_editor">Source code on GitHub</a></footer>
    </>
  );
}
