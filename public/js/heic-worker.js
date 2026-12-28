// Decodes HEIC photos away from the page. Started by heic.js.
/* global importScripts, libheif */

const LARGEST = 4096; // the longer side of the JPG; reels never need more
const FOLDER = '../vendor/libheif/';

importScripts(`${FOLDER}libheif.js`);
const ready = libheif({ locateFile: name => new URL(FOLDER + name, self.location.href).href });

async function convert(bytes, wide) {
  const heif = await ready, decoder = new heif.HeifDecoder(), images = decoder.decode(bytes);
  try {
    const image = images.find(one => one.is_primary()) ?? images[0];
    if (!image) throw new Error('No photo in this file');
    const width = image.get_width(), height = image.get_height();
    const pixels = new ImageData(width, height, { colorSpace: wide ? 'display-p3' : 'srgb' });
    if (!await new Promise(done => image.display(pixels, done))) throw new Error('This photo could not be decoded');
    let canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d').putImageData(pixels, 0, 0); // converts the colours
    const k = LARGEST / Math.max(width, height);
    if (k < 1) {
      const small = new OffscreenCanvas(Math.round(width * k), Math.round(height * k)), ctx = small.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, small.width, small.height);
      canvas = small;
    }
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: .95 });
  } finally {
    for (const image of images) image.free();
    if (decoder.decoder) heif.heif_context_free(decoder.decoder); // this photo's file
  }
}

// One at a time: a decoded photo can take 200 MB.
let queue = Promise.resolve();
self.onmessage = ({ data: { id, bytes, wide } }) => {
  queue = queue.then(() => convert(bytes, wide)).then(blob => self.postMessage({ id, blob }), error => self.postMessage({ id, error: String(error?.message ?? error) }));
};
