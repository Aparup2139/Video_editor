// The 3D drum behind the title: photos circle the word like pictures in a zoetrope.
// Plain WebGL2, no library. Everything is a quad: photo cards, and letters stacked into thick blocks.

const VERTEX = `#version 300 es
in vec2 at;                      // -0.5 to 0.5
uniform mat4 view, model;
uniform vec2 size;
uniform float bend;              // how tightly a card curves around the drum
out vec2 uv;
out float facing, depth;
void main() {
  vec2 p = at * size;
  float a = p.x * bend;
  vec3 pos = bend > .001 ? vec3(sin(a) / bend, p.y, (cos(a) - 1.) / bend) : vec3(p, 0.);
  vec3 normal = mat3(model) * vec3(sin(a), 0., cos(a));
  vec4 world = model * vec4(pos, 1.);
  gl_Position = view * world;
  uv = vec2(at.x + .5, .5 - at.y);
  facing = normalize(normal).z;
  depth = gl_Position.w;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
in float facing, depth;
uniform sampler2D picture;
uniform vec2 size, haze;         // haze: the depths where a card starts and ends fading
uniform vec4 ink;                // letters: colour and strength. Cards: strength only
uniform float glyph;
out vec4 color;
void main() {
  vec4 texel = texture(picture, uv);
  if (glyph > .5) {
    float a = texel.a * ink.a;
    // Letter fronts (glyph 2) run from a bright blue at the top down to the ink colour.
    vec3 tone = glyph > 1.5 ? mix(vec3(.13, .55, .98), ink.rgb, smoothstep(.12, .8, uv.y)) : ink.rgb;
    color = vec4(tone * a, a);
    return;
  }
  vec2 q = abs((uv - .5) * size) - size * .5 + .09;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .09;
  float edge = clamp(.5 - d / fwidth(d), 0., 1.);
  // Cards seen from behind are pale, as if the sky shone through them.
  vec3 paint = gl_FrontFacing ? texel.rgb * (.78 + .26 * max(facing, 0.)) : mix(texel.rgb, vec3(.8, .92, 1.), .55);
  float rim = smoothstep(.022, .0, -d) * (gl_FrontFacing ? .35 : .15);
  float a = edge * ink.a * (1. - smoothstep(haze.x, haze.y, depth));
  color = vec4(min(paint + rim, 1.) * a, a);
}`;

/* ---------- a little matrix maths, column-major ---------- */

const multiply = (a, b) => {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    out[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
  return out;
};
const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const scale = (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
const turnX = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
const turnY = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
const turnZ = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
const chain = (...all) => all.reduce(multiply);
const lens = (fov, aspect, near, far) => {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
};

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const out = t => 1 - (1 - t) ** 4;

const FOV = .7, CAMERA = 11;
const PACE = .2;                  // how fast the drum turns by itself, in radians a second
const TRACKING = 1.005;          // room for the thickness between letters
const CARDS = 22, SLICES = 9;     // SLICES: layers that make a letter thick
const TITLE = ['yaad', 'reel'];   // one word, or two lines on a tall screen

// Returns null when the browser has no WebGL2: the page then keeps its plain title.
export async function createScene(canvas, { calm = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const u = Object.fromEntries(['view', 'model', 'size', 'bend', 'haze', 'ink', 'glyph'].map(n => [n, gl.getUniformLocation(program, n)]));

  // One strip of 12 columns, enough for a card to bend smoothly.
  const strip = [];
  for (let i = 0; i <= 12; i++) strip.push(i / 12 - .5, .5, i / 12 - .5, -.5);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'at');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function texture(source) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /* ---------- the title, one texture per letter ---------- */

  await document.fonts.load('800 100px Outfit', TITLE.join('')).catch(() => {});
  const glyphs = {};
  for (const letter of new Set(TITLE.join(''))) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), px = 256;
    x.font = `800 ${px}px Outfit, Inter, sans-serif`;
    const wide = x.measureText(letter).width;
    c.width = Math.ceil(wide + 24);
    c.height = 330;
    x.font = `800 ${px}px Outfit, Inter, sans-serif`;
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#fff';
    x.fillText(letter, 12, 240);
    glyphs[letter] = { texture: texture(c), advance: wide / px * TRACKING, w: c.width / px, h: 330 / px };
  }

  // Places the letters on one line, or on two when the screen is tall. `width` is the widest line.
  function layout(tall) {
    const lines = tall ? TITLE : [TITLE.join('')], letters = [];
    const lengths = lines.map(line => [...line].reduce((sum, l) => sum + (glyphs[l]?.advance ?? .34), 0));
    lines.forEach((line, row) => {
      let x = -lengths[row] / 2;
      for (const letter of line) {
        const g = glyphs[letter], advance = g?.advance ?? .34;
        if (g) letters.push({ ...g, x: x + advance / 2, y: ((lines.length - 1) / 2 - row) * .86 });
        x += advance;
      }
    });
    return { letters, width: Math.max(...lengths) };
  }

  /* ---------- the cards ---------- */

  let pictures = [];
  function setPictures(sources) {
    for (const p of pictures) gl.deleteTexture(p.texture);
    pictures = sources.map(source => ({ texture: texture(source), ratio: clamp(source.width / source.height, .56, 1.6) }));
    if (!frame) draw();
  }

  /* ---------- pointer, drag and scroll ---------- */

  let width = 1, height = 1, title = layout(false), tall = false;
  let aimX = 0, aimY = 0, lookX = 0, lookY = 0; // where the pointer asks to look, and where the camera has got to
  let spin = 0, speed = PACE, frame = 0, before = 0, dragging = null, dive = 0;
  const born = performance.now();

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.6 : 1.75);
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    tall = width / height < .95;
    title = layout(tall);
    if (!frame) draw();
  }
  new ResizeObserver(resize).observe(canvas);

  addEventListener('pointermove', e => {
    aimX = e.clientX / innerWidth * 2 - 1;
    aimY = e.clientY / innerHeight * 2 - 1;
    if (dragging?.id === e.pointerId) {
      speed = clamp((e.clientX - dragging.x) * .06, -5, 5);
      dragging.x = e.clientX;
    }
  }, { passive: true });
  canvas.addEventListener('pointerdown', e => { dragging = { id: e.pointerId, x: e.clientX }; canvas.classList.add('held'); });
  for (const name of ['pointerup', 'pointercancel']) addEventListener(name, () => { dragging = null; canvas.classList.remove('held'); });

  /* ---------- one frame ---------- */

  function put(model, size, tex, ink, glyph, bend = 0) {
    gl.uniformMatrix4fv(u.model, false, model);
    gl.uniform2f(u.size, size[0], size[1]);
    gl.uniform1f(u.bend, bend);
    gl.uniform4f(u.ink, ...ink);
    gl.uniform1f(u.glyph, glyph);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, strip.length / 2);
  }

  const FACE = [.02, .22, .56], SIDE = [.5, .78, .99]; // the foot of the letters' front, and their thickness
  function draw(now = performance.now()) {
    const age = calm ? 10 : (now - born) / 1000, time = now / 1000;
    const aspect = width / height;
    const across = 2 * CAMERA * Math.tan(FOV / 2) * aspect; // how much of the world is visible at the title
    const arrive = out(clamp(age / 2.2));
    const tunnel = smooth(.08, .75, dive);
    const camera = chain(lens(FOV, aspect, .1, 80), turnX(lookY * .09 * (1 - tunnel)), turnY(lookX * .16), move(-lookX * .5, lookY * .3, -CAMERA));

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix4fv(u.view, false, camera);
    gl.uniform2f(u.haze, CAMERA + 3, CAMERA + mix(11, 24, tunnel));

    const queue = [];

    // Photos: a tilted drum, which unrolls into a tunnel as the page scrolls.
    const radius = tall ? across * .74 : Math.min(across * .41, 6.2), size = tall ? .8 : 1.22;
    // On wide, short screens the drum is flatter, so that the near photos stay in view.
    const deep = tall ? .92 : clamp(1.55 / aspect, .6, .97);
    // Tilted so that the near side passes above the word and the far side below it.
    const tilt = chain(move(0, tall ? .5 : (1 - deep) * 1.9 - .15, 0), turnZ(tall ? .16 : .12), turnX(tall ? -.88 : -.31));
    for (let i = 0; i < CARDS && pictures.length; i++) {
      const picture = pictures[i % pictures.length], share = i / CARDS;
      const angle = share * Math.PI * 2 + spin, wave = Math.sin(i * 2.4 + time * .7) * .16;
      const r = radius * mix(.1, 1, arrive);
      const p = [Math.sin(angle) * r, wave, Math.cos(angle) * r * deep];
      const h = size * (.86 + .28 * ((i * 7) % 5) / 4), w = h * picture.ratio;

      // In the tunnel each card hangs on the wall and rushes past the camera.
      const wall = i * 2.399, far = 34, z = ((share * far + dive * 26 + spin * .3) % far + far) % far - far + CAMERA - 1;
      const q = [Math.sin(wall) * mix(3.4, 4.6, share) * (tall ? .62 : 1.25), Math.cos(wall) * (tall ? 3.5 : 2.7), z];

      const drum = chain(tilt, move(...p), turnY(angle));
      const hang = chain(move(...q), turnY(-Math.sin(wall) * .7), turnX(Math.cos(wall) * .35), turnZ(Math.sin(i * 5) * .12));
      // Mixing the two matrices is not a pure turn, but it reads as the card swinging over.
      const model = drum.map((v, k) => mix(v, hang[k], tunnel));
      const strength = arrive * smooth(CAMERA + .2, CAMERA - 2.2, model[14]);
      queue.push({ z: model[14], run: () => put(model, [w, h], picture.texture, [1, 1, 1, strength], 0, mix(1 / r, .02, tunnel)) });
    }

    // The title: each letter is a stack of slices, darker towards the back.
    const fit = Math.min(across * (tall ? .86 : .74) / title.width, tall ? 2.4 : 2.9);
    title.letters.forEach((l, i) => {
      const enter = out(clamp((age - .25 - i * .07) / 1.5));
      const near = Math.exp(-(((l.x * fit - lookX * across * .5) / 1.7) ** 2));
      const away = smooth(.05, .62, dive), sideways = (l.x * fit) * away * 2.2;
      const model = chain(
        move(l.x * fit + sideways, l.y * fit + (l.y || (i % 2 ? .5 : -.5)) * away * 3 + (tall ? .4 : .3), mix(-26, 0, enter) + near * .7 + away * (CAMERA + 1.5)),
        turnY(mix(3.4, 0, enter) + Math.sin(time * .8 - i * .45) * .2 + lookX * .3 + away * (i % 2 ? 1 : -1) * .8),
        turnX(Math.sin(time * .6 + i * .6) * .07 - lookY * .2 + away * .6),
        scale(fit, fit, fit));
      queue.push({ z: model[14] * .999 + .01, run: () => {
        const strength = enter * (1 - smooth(.42, .62, dive));
        for (let s = SLICES; s >= 0; s--) {
          const shade = 1 - s / SLICES, front = s === 0;
          const layer = multiply(model, move(0, 0, -s * .028));
          put(layer, [l.w, l.h], l.texture, [...(front ? FACE : SIDE.map(v => v * (.7 + .3 * shade))), strength], front ? 2 : 1);
        }
      } });
    });

    // Far things first, so that near cards pass in front of the word.
    for (const item of queue.sort((a, b) => a.z - b.z)) item.run();
  }

  function loop(now) {
    const step = Math.min(.05, (now - before) / 1000);
    before = now;
    if (!calm) {
      lookX += (aimX - lookX) * Math.min(1, step * 4);
      lookY += (aimY - lookY) * Math.min(1, step * 4);
    }
    if (!dragging) speed += ((speed < 0 ? -PACE : PACE) - speed) * Math.min(1, step * 1.4);
    spin += speed * step;
    draw(now);
    frame = requestAnimationFrame(loop);
  }

  resize();
  return {
    setPictures,
    draw,
    // 0 at the top of the page, 1 when the hero has scrolled away.
    setDive(value) { if (!calm) { speed += (value - dive) * 2.5; dive = value; } },
    run(wanted) {
      if (wanted && !frame) { before = performance.now(); frame = requestAnimationFrame(loop); }
      if (!wanted && frame) { cancelAnimationFrame(frame); frame = 0; }
    },
  };
}
