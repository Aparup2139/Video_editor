import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion, useInView, useScroll, useSpring, useTransform } from 'motion/react';
import { calm, chooseMotion } from '../effects.js';
import { drumPictures } from '../cards.js';
import { say, useStudio } from '../studio.js';
import { MainButton } from './ui.jsx';

const Drum = lazy(() => import('./Drum.jsx')); // three.js is large, so the page does not wait for it

const canDraw3D = (() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } })();

// Without 3D the page keeps its plain title.
class Attempt extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.warn('The 3D title could not start', error); this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function Hero({ onAdd }) {
  const hero = useRef(null), seen = useInView(hero);
  const { busy, posters, photos } = useStudio();
  const [paused, setPaused] = useState(false), [ready, setReady] = useState(false), [show, setShow] = useState(null), [font, setFont] = useState(false);

  // The camera follows the scroll a moment behind, which evens out the steps of a mouse wheel.
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end end'] });
  const dive = useSpring(scrollYProgress, { stiffness: 90, damping: 22 });
  const opacity = useTransform(scrollYProgress, [0, .31], [1, 0]), visibility = useTransform(opacity, value => (value ? 'visible' : 'hidden'));

  // The cards draw themselves first, because the drum shows them.
  useEffect(() => { if (canDraw3D && useStudio.getState().photos.length) setShow(drumPictures(useStudio.getState().photos)); }, [posters]);
  useEffect(() => { document.fonts.load('500 100px "Host Grotesk"').catch(() => {}).finally(() => setFont(true)); }, []);

  return (
    <header className={`hero ${ready ? 'has-scene' : ''}`} id="top" ref={hero}>
      <div className="pin">
        {show && font && photos.length > 0 && (
          <Attempt onFail={() => setReady(false)}>
            <Suspense fallback={null}><Drum {...show} running={seen && !busy && !paused} dive={dive} onReady={() => setReady(true)} /></Suspense>
          </Attempt>
        )}
        <h1>Yaadreel</h1>
        <motion.div className="intro" style={calm ? undefined : { opacity, visibility }}>
          <div className="row"><MainButton id="heroAdd" disabled={busy} onClick={onAdd}>Add photos or videos</MainButton><a className="button" href="#looks">See the templates</a></div>
        </motion.div>
        <div className="motion">
          {ready && <button id="spin" onClick={() => setPaused(!paused)}>{paused ? 'Turn the drum' : 'Pause'}</button>}
          <button id="motion" disabled={busy} onClick={() => { try { chooseMotion(calm); } catch { say('This browser cannot remember that choice.'); } }}>{calm ? 'Turn on all animation' : 'Less animation'}</button>
        </div>
      </div>
    </header>
  );
}
