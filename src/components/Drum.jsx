// The 3D scene behind the title: photos circle the word like pictures in a zoetrope, and unroll
// into a tunnel as the page scrolls. The letters are windows onto the photos.

import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CustomBlending, DoubleSide, GLSL3, Matrix4, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, CanvasTexture, LinearMipmapLinearFilter, Vector2, Vector3, Vector4 } from 'three';
import { useSpring } from 'motion/react';
import { calm, pointerX, pointerY, toward } from '../effects.js';
import { cardFragment, letterFragment, vertex } from './drumShader.js';

const FOV = .7, CAMERA = 11;
const PACE = .2;                  // how fast the drum turns by itself, in radians a second
const FONT = '"Host Grotesk", Inter, sans-serif', TRACKING = -.03; // extra space after a letter, in ems
const WEIGHT = 500;               // how thick the title is: 300 to 800
const CARDS = 22, SLICES = 4;     // SLICES: layers that give a letter its slim edge
const SHOWN = 5.2, BLEND = 2.4;   // seconds each photo fills the title, and how much of that is spent changing to the next
const TITLE = ['Yaad', 'reel'];   // one word, or two lines on a tall screen
const FACE = [.04, .16, .29], EDGE = [.05, .2, .38]; // a letter's front until the photos load, and its slim edge

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const out = t => 1 - (1 - t) ** 4;

const move = (x, y, z) => new Matrix4().makeTranslation(x, y, z);
const turnX = a => new Matrix4().makeRotationX(a), turnY = a => new Matrix4().makeRotationY(a), turnZ = a => new Matrix4().makeRotationZ(a);
const scale = k => new Matrix4().makeScale(k, k, k);
const chain = (first, ...rest) => rest.reduce((all, next) => all.multiply(next), first.clone());

const plane = new PlaneGeometry(1, 1, 12, 1); // 12 columns, enough for a card to bend smoothly

function textureOf(canvas) {
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}
// Textures live on the graphics card, so they are let go when their pictures change.
function useTextures(canvases) {
  const textures = useMemo(() => canvases.map(textureOf), [canvases]);
  useEffect(() => () => textures.forEach(texture => texture.dispose()), [textures]);
  return textures;
}

const materialOf = (fragmentShader, uniforms) => new ShaderMaterial({
  glslVersion: GLSL3, vertexShader: vertex, fragmentShader, uniforms, side: DoubleSide,
  transparent: true, depthTest: false, depthWrite: false,
  blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true,
});

/* ---------- the title, one texture per letter ---------- */

function makeTitle() {
  const glyphs = {}, pen = document.createElement('canvas').getContext('2d');
  pen.font = `${WEIGHT} 100px ${FONT}`;
  for (const letter of new Set(TITLE.join(''))) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), px = 256, font = `${WEIGHT} ${px}px ${FONT}`;
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(letter).width + 24);
    canvas.height = 330;
    ctx.font = font;
    ctx.fillStyle = '#fff';
    ctx.fillText(letter, 12, 240);
    glyphs[letter] = { texture: textureOf(canvas), w: canvas.width / px, h: 330 / px };
  }
  // Places the letters on one line, or on two when the screen is tall. `width` is the widest line.
  const layout = lines => {
    // Each letter's room, with the font's own kerning towards the next one.
    const room = (line, i) => (pen.measureText(line.slice(i, i + 2)).width - pen.measureText(line.slice(i + 1, i + 2)).width) / 100 + TRACKING;
    const lengths = lines.map(line => [...line].reduce((sum, _, i) => sum + room(line, i), 0)), letters = [];
    lines.forEach((line, row) => {
      let x = -lengths[row] / 2;
      [...line].forEach((letter, i) => {
        letters.push({ ...glyphs[letter], x: x + pen.measureText(letter).width / 200, y: ((lines.length - 1) / 2 - row) * .8 });
        x += room(line, i);
      });
    });
    return { letters, width: Math.max(...lengths), height: (lines.length - 1) * .8 + 1 };
  };
  return { wide: layout([TITLE.join('')]), tall: layout(TITLE) };
}

// Picks the photo in the title and the next one, each drifting slowly while it shows.
function fillTitle(shared, fills, time, ratio) {
  const turn = time / SHOWN, index = Math.floor(turn), change = clamp((turn % 1 - (1 - BLEND / SHOWN)) / (BLEND / SHOWN));
  [[shared.fillA, shared.frameA], [shared.fillB, shared.frameB]].forEach(([fill, frame], next) => {
    fill.value = fills[(index + next) % fills.length];
    const { width, height } = fill.value.image, photo = width / height;
    // Seconds since this photo began to appear, so its drift carries on through the change.
    const seen = calm ? 0 : (turn - index - next) * SHOWN + BLEND;
    const zoom = .8 + .016 * seen, wide = Math.min(1, ratio / photo) * zoom, high = Math.min(1, photo / ratio) * zoom;
    frame.value.set((1 - wide) / 2, (1 - high) * .45, wide, high);
  });
  shared.change.value = change * change * (3 - 2 * change);
}

function Scene({ pictures, fills, dive, drag }) {
  const cards = useRef([]), letters = useRef([]);
  const { width, height } = useThree(state => state.size), invalidate = useThree(state => state.invalidate);
  const cardTextures = useTextures(pictures), fillTextures = useTextures(fills);
  const titles = useMemo(makeTitle, []);
  const aspect = width / height, tall = aspect < .95, title = tall ? titles.tall : titles.wide;
  const lookX = useSpring(0, { stiffness: 38, damping: 13 }), lookY = useSpring(0, { stiffness: 38, damping: 13 });
  const moving = useRef({ spin: 0, speed: PACE, depth: 0, age: 0 });

  const { shared, cardMaterials, letterMaterials } = useMemo(() => {
    const shared = { fillA: { value: null }, fillB: { value: null }, frameA: { value: new Vector4() }, frameB: { value: new Vector4() }, change: { value: 0 }, haze: { value: new Vector2() } };
    const { fillA, fillB, frameA, frameB, change, haze } = shared;
    return {
      shared,
      cardMaterials: Array.from({ length: CARDS }, () => materialOf(cardFragment, { picture: { value: null }, size: { value: new Vector2() }, bend: { value: 0 }, strength: { value: 0 }, haze })),
      letterMaterials: Array.from({ length: TITLE.join('').length * (SLICES + 1) }, () => materialOf(letterFragment, {
        picture: { value: null }, size: { value: new Vector2() }, bend: { value: 0 }, strength: { value: 0 }, front: { value: false },
        ink: { value: new Vector3() }, place: { value: new Vector4() }, fillA, fillB, frameA, frameB, change,
      })),
    };
  }, []);

  useEffect(() => { invalidate(); }, [cardTextures, fillTextures, invalidate]); // a paused drum is drawn once more

  useFrame(({ camera, clock }, delta) => {
    const now = moving.current, step = Math.min(.05, delta), time = clock.elapsedTime;
    now.age = calm ? 10 : now.age + Math.min(.1, delta);
    if (!calm) {
      lookX.set(toward(pointerX, innerWidth / 2, innerWidth / 2));
      lookY.set(toward(pointerY, innerHeight / 2, innerHeight / 2));
      const depth = clamp(dive.get());
      now.speed += (depth - now.depth) * 1.6; // scrolling gives the drum a push
      now.depth = depth;
    }
    if (drag.current.held) now.speed = clamp(drag.current.pull * .06, -5, 5);
    else now.speed += ((now.speed < 0 ? -PACE : PACE) - now.speed) * Math.min(1, step * 1.4);
    drag.current.pull *= .6;
    now.spin += now.speed * step;

    const lx = lookX.get(), ly = lookY.get(), depth = now.depth;
    const across = 2 * CAMERA * Math.tan(FOV / 2) * aspect; // how much of the world is visible at the title
    const arrive = out(clamp(now.age / 2.8)), tunnel = smooth(.08, .75, depth);
    camera.matrixAutoUpdate = false;
    camera.matrix.copy(chain(turnX(ly * .09 * (1 - tunnel)), turnY(lx * .16), move(-lx * .5, ly * .3, -CAMERA)).invert());
    camera.matrixWorldNeedsUpdate = true;
    shared.haze.value.set(CAMERA + mix(1, 3, tunnel), CAMERA + mix(10, 24, tunnel));

    const order = [];

    // Photos: a tilted drum, which unrolls into a tunnel as the page scrolls.
    const radius = tall ? across * .74 : Math.min(across * .41, 6.2), size = tall ? .8 : 1.22;
    // On wide, short screens the drum is flatter, so that the near photos stay in view.
    const deep = tall ? .92 : clamp(1.55 / aspect, .6, .97);
    // Tilted so that the near side passes above the word and the far side below it.
    const tilt = chain(move(0, tall ? .5 : (1 - deep) * 1.9 - .15, 0), turnZ(tall ? .16 : .12), turnX(tall ? -.88 : -.31));
    cards.current.forEach((mesh, i) => {
      const texture = cardTextures[i % cardTextures.length];
      if (!mesh || !texture) return;
      const { picture, size: area, bend, strength } = mesh.material.uniforms;
      const share = i / CARDS, angle = share * Math.PI * 2 + now.spin, wave = Math.sin(i * 2.4 + time * .7) * .16, r = radius * mix(.1, 1, arrive);
      const h = size * (.86 + .28 * ((i * 7) % 5) / 4), w = h * clamp(texture.image.width / texture.image.height, .56, 1.6);
      const drum = chain(tilt, move(Math.sin(angle) * r, wave, Math.cos(angle) * r * deep), turnY(angle));

      // In the tunnel each card hangs on the wall and rushes past the camera.
      const wall = i * 2.399, far = 34, z = ((share * far + depth * 26 + now.spin * .3) % far + far) % far - far + CAMERA - 1;
      const hang = chain(move(Math.sin(wall) * mix(3.4, 4.6, share) * (tall ? .62 : 1.25), Math.cos(wall) * (tall ? 3.5 : 2.7), z),
        turnY(-Math.sin(wall) * .7), turnX(Math.cos(wall) * .35), turnZ(Math.sin(i * 5) * .12));
      // Mixing the two matrices is not a pure turn, but it reads as the card swinging over.
      for (let k = 0; k < 16; k++) mesh.matrix.elements[k] = mix(drum.elements[k], hang.elements[k], tunnel);
      const near = mesh.matrix.elements[14];
      picture.value = texture;
      area.value.set(w, h);
      bend.value = mix(1 / r, .02, tunnel);
      strength.value = arrive * smooth(CAMERA + .2, CAMERA - 2.2, near);
      order.push([near, mesh]);
    });

    const fit = Math.min(across * (tall ? .7 : .52) / title.width, 2.05);
    if (fillTextures.length) fillTitle(shared, fillTextures, time, title.width / title.height);
    title.letters.forEach((l, i) => {
      const enter = out(clamp((now.age - .2 - i * .08) / 2.1));
      const near = Math.exp(-(((l.x * fit - lx * across * .5) / 1.7) ** 2));
      const away = smooth(.05, .62, depth), sideways = l.x * fit * away * 2.2;
      const model = chain(
        move(l.x * fit + sideways, l.y * fit + (l.y || (i % 2 ? .5 : -.5)) * away * 3 + (tall ? .4 : .3), mix(-26, 0, enter) + near * .45 + away * (CAMERA + 1.5)),
        turnY(mix(3.4, 0, enter) + Math.sin(time * .6 - i * .4) * .1 + lx * .3 + away * (i % 2 ? 1 : -1) * .8),
        turnX(Math.sin(time * .5 + i * .5) * .05 - ly * .2 + away * .6),
        scale(fit));
      for (let s = SLICES; s >= 0; s--) {
        const mesh = letters.current[i * (SLICES + 1) + s];
        if (!mesh) continue;
        const { picture, size: area, strength, front, ink, place } = mesh.material.uniforms;
        mesh.matrix.multiplyMatrices(model, move(0, 0, -s * .008));
        picture.value = l.texture;
        area.value.set(l.w, l.h);
        front.value = !s && fillTextures.length > 0;
        ink.value.set(...(s ? EDGE : FACE));
        strength.value = enter * (1 - smooth(.42, .62, depth));
        place.value.set((l.x - l.w / 2) / title.width + .5, .5 - (l.y + l.h / 2 - .1) / title.height, l.w / title.width, l.h / title.height);
        order.push([model.elements[14] * .999 + .01 - s * 1e-6, mesh]);
      }
    });

    // Far things first, so that near cards pass in front of the word.
    order.sort((a, b) => a[0] - b[0]).forEach(([, mesh], i) => {
      mesh.renderOrder = i;
      mesh.matrixWorldNeedsUpdate = true;
    });
  });

  return (
    <>
      {cardMaterials.map((material, i) => <mesh key={i} ref={mesh => { cards.current[i] = mesh; }} geometry={plane} material={material} matrixAutoUpdate={false} frustumCulled={false} dispose={null} />)}
      {letterMaterials.map((material, i) => <mesh key={i} ref={mesh => { letters.current[i] = mesh; }} geometry={plane} material={material} matrixAutoUpdate={false} frustumCulled={false} dispose={null} />)}
    </>
  );
}

// `dive` is a motion value: 0 at the top of the page, 1 when the hero has scrolled away.
export default function Drum({ pictures, fills, running, dive, onReady }) {
  const drag = useRef({ held: null, x: 0, pull: 0 });
  useEffect(() => {
    const pull = e => {
      if (drag.current.held !== e.pointerId) return;
      drag.current.pull = e.clientX - drag.current.x;
      drag.current.x = e.clientX;
    };
    const release = () => { drag.current.held = null; };
    addEventListener('pointermove', pull, { passive: true });
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    return () => {
      removeEventListener('pointermove', pull);
      removeEventListener('pointerup', release);
      removeEventListener('pointercancel', release);
    };
  }, []);
  return (
    <Canvas id="scene" aria-hidden="true" flat linear style={{ position: 'absolute' }}
      frameloop={running ? 'always' : 'demand'} dpr={Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.6 : 1.75)}
      camera={{ fov: FOV * 180 / Math.PI, near: .1, far: 80 }} gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      onCreated={onReady} onPointerDown={e => { drag.current = { held: e.pointerId, x: e.clientX, pull: 0 }; }}>
      <Scene pictures={pictures} fills={fills} dive={dive} drag={drag} />
    </Canvas>
  );
}
