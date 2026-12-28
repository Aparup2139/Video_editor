// What plays before a visitor adds photos: the files in public/photos, or drawn landscapes if those fail to load.

import { loadPhoto, makePhoto } from './photos.js';

export const STARTERS = [
  'canyon.jpg', 'beach.jpg', 'rooftop.jpg', 'meadow.jpg', 'tyres.jpg', 'bikes.jpg', 'water.jpg',
  'arcade.jpg', 'friends.jpg', 'cliffs.jpg', 'cablecar.jpg', 'falls.jpg', 'silhouettes.jpg', 'ridge.jpg',
  'morning.jpg', 'mist.jpg', 'snowpeak.jpg', 'quads.jpg', 'jump.jpg', 'summit.jpg', 'mirror.jpg',
  'passports.jpg', 'roadtrip.jpg', 'departures.jpg', 'trail.jpg', 'pisa.jpg', 'dusk.jpg', 'sky.jpg',
  'cats.jpg', 'flight.jpg', 'ledge.jpg', 'selfie.jpg', 'jeep.jpg',
];

export async function starterPhotos(settings) {
  try {
    return await Promise.all(STARTERS.map(async name => {
      const response = await fetch(`photos/${name}`);
      if (!response.ok) throw new Error(`${name}: ${response.status}`);
      return loadPhoto(await response.blob(), settings, { sample: true }, STARTERS.length);
    }));
  } catch (error) {
    console.warn('Showing drawn scenes instead of the sample photos', error);
    return samplePhotos(settings);
  }
}

const W = 2400, H = 1800;

function samplePhotos(settings) {
  // A seeded random, so the scenes look the same on every visit.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const sky = (x, ...colors) => {
    const g = x.createLinearGradient(0, 0, 0, H);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
  };
  const ridge = (x, y, height, color) => {
    let pts = [y + (rnd() - .5) * height * .6, y + (rnd() - .5) * height * .6], step = height;
    while (pts.length < 520) {
      pts = pts.flatMap((p, i) => (i === pts.length - 1 ? [p] : [p, (p + pts[i + 1]) / 2 + (rnd() - .5) * step]));
      step *= .55;
    }
    x.fillStyle = color;
    x.beginPath();
    x.moveTo(0, H);
    pts.forEach((p, i) => x.lineTo(i / (pts.length - 1) * W, p));
    x.lineTo(W, H);
    x.fill();
  };
  const disc = (x, cx, cy, r, color) => {
    x.fillStyle = color;
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.fill();
  };
  const shape = (x, color, ...points) => {
    x.fillStyle = color;
    x.beginPath();
    points.forEach(p => x.lineTo(...p));
    x.fill();
  };
  const line = (x, width, ...points) => {
    x.lineWidth = width;
    x.beginPath();
    points.forEach(p => x.lineTo(...p));
    x.stroke();
  };
  const pine = (x, cx, base, h, color) => {
    for (let i = 0; i < 7; i++) {
      const y = base - h + i * h / 7.6, w = h * (.05 + i * .034);
      shape(x, color, [cx, y - h * .05], [cx + w, y + h * .19], [cx - w, y + h * .19]);
    }
    x.fillRect(cx - h * .015, base - h * .1, h * .03, h * .1);
  };
  const hiker = (x, cx, base, h, color, bag) => {
    const at = (dx, dy) => [cx + h * dx, base - h * dy];
    disc(x, ...at(0, .9), h * .085, color);
    x.strokeStyle = color;
    x.lineCap = 'round';
    line(x, h * .2, at(0, .7), at(0, .48));
    line(x, h * .085, at(-.04, .42), at(-.09, 0));
    line(x, h * .085, at(.04, .42), at(.12, 0));
    line(x, h * .085, at(.08, .7), at(.24, .48));
    line(x, h * .02, at(.24, .62), at(.3, 0));
    x.fillStyle = bag;
    x.beginPath();
    x.roundRect(cx - h * .24, base - h * .8, h * .17, h * .36, h * .05);
    x.fill();
  };

  const scenes = [
    function sunset(x) {
      sky(x, '#e9704f', '#f6a35f', '#fbd9a0');
      disc(x, 1650, 820, 150, '#fff0c9');
      ridge(x, 1050, 260, '#b7503f');
      ridge(x, 1230, 300, '#8b3438');
      ridge(x, 1450, 240, '#571f2d');
      hiker(x, 820, 1560, 470, '#240c17', '#d9a441');
      ridge(x, 1600, 120, '#240c17');
    },
    function snow(x) {
      sky(x, '#1552a8', '#4a90d6', '#b9dcf2');
      ridge(x, 1000, 520, '#f3f8fd');
      x.globalAlpha = .5;
      ridge(x, 1180, 420, '#8fb2d6');
      x.globalAlpha = 1;
      ridge(x, 1330, 260, '#48719f');
      ridge(x, 1500, 200, '#1d3f68');
      hiker(x, 1700, 1700, 430, '#0b1c33', '#d43c7b');
      ridge(x, 1690, 110, '#0b1c33');
    },
    function fog(x) {
      sky(x, '#dfe8ea', '#cbd8da', '#b3c4c6');
      ['#a9bcbd', '#86a09f', '#5e7f7b', '#37605a', '#143a36'].forEach((color, layer) => {
        const y = 1020 + layer * 190;
        for (let i = 0; i < 34; i++) pine(x, rnd() * W, y + rnd() * 90 + 70, 260 + layer * 95 + rnd() * 150, color);
        x.fillRect(0, y + 130, W, H);
      });
    },
    function camp(x) {
      sky(x, '#070b1f', '#101a3d', '#2c3566');
      for (let i = 0; i < 1500; i++) {
        x.globalAlpha = .25 + rnd() * .75;
        disc(x, rnd() * W, rnd() * 1250, .8 + rnd() * rnd() * 4, '#fff');
      }
      x.globalAlpha = 1;
      ridge(x, 1180, 420, '#1a2145');
      ridge(x, 1380, 260, '#0d1230');
      x.fillStyle = '#070a1a';
      x.fillRect(0, 1560, W, 300);
      const glow = x.createRadialGradient(1000, 1590, 20, 1000, 1590, 620);
      glow.addColorStop(0, '#ffb65cdd');
      glow.addColorStop(1, '#ffb65c00');
      x.fillStyle = glow;
      x.fillRect(300, 900, 1500, 900);
      shape(x, '#ffc566', [1000, 1330], [1290, 1640], [710, 1640]);
      shape(x, '#c5562c', [1000, 1330], [1070, 1640], [930, 1640]);
      hiker(x, 1500, 1660, 330, '#04060f', '#8e2f4f');
    },
    function lake(x) {
      sky(x, '#f3b7c6', '#f9d9cf', '#fdeedd');
      ridge(x, 900, 380, '#c98fae');
      ridge(x, 1060, 240, '#8d6796');
      x.fillStyle = '#5c83a8';
      x.fillRect(0, 1150, W, H);
      for (let i = 0; i < 420; i++) {
        x.globalAlpha = .12 + rnd() * .3;
        x.fillStyle = rnd() < .5 ? '#fbd6d3' : '#2f5378';
        const y = 1160 + rnd() * 640;
        x.fillRect(rnd() * W, y, 60 + rnd() * 260 * (y - 1000) / 500, 3 + (y - 1150) / 90);
      }
      x.globalAlpha = 1;
      x.fillStyle = '#3a1b32';
      x.beginPath();
      x.moveTo(1250, 1420);
      x.quadraticCurveTo(1600, 1560, 1950, 1420);
      x.lineTo(1870, 1510);
      x.quadraticCurveTo(1600, 1590, 1330, 1510);
      x.fill();
      disc(x, 1600, 1270, 44, '#3a1b32');
      x.fillStyle = '#c81f63';
      x.beginPath();
      x.roundRect(1540, 1310, 120, 170, 40);
      x.fill();
      x.strokeStyle = '#3a1b32';
      line(x, 14, [1420, 1590], [1780, 1310]);
    },
  ];

  return scenes.map(paint => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    paint(canvas.getContext('2d'));
    return makePhoto(canvas, W, H, settings, { sample: true });
  });
}
