// Turns HEIC photos, which most browsers cannot open, into JPGs. The decoder is large, so it is
// only fetched when a photo needs it, and it works in a worker so that the page stays responsive.

const text = (bytes, from, to) => String.fromCharCode(...bytes.subarray(from, to));

// Whether a file is HEIC, going by its first bytes: names and types are often missing or wrong.
export function isHeic(bytes) {
  if (bytes.length < 16 || text(bytes, 4, 8) !== 'ftyp') return false;
  const end = Math.min(bytes.length, 256, new DataView(bytes.buffer, bytes.byteOffset).getUint32(0));
  for (let at = 8; at + 4 <= end; at += 4) if (at !== 12 && /^he(ic|ix|im|is|vc|vx)$/.test(text(bytes, at, at + 4))) return true;
  return false;
}

// Whether the photo's colours are Display P3, as an iPhone's are. The decoder does not convert
// colours, and P3 numbers shown as ordinary ones look dull.
export function isWide(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), last = Math.min(bytes.length - 20, 1 << 20);
  for (let i = 4; i < last; i++) {
    if (bytes[i] !== 0x63 || text(bytes, i, i + 4) !== 'colr') continue;
    const kind = text(bytes, i + 4, i + 8);
    if (kind === 'nclx' && view.getUint16(i + 8) === 12) return true;
    // The profile's name is written with a zero byte before each letter, or plainly in old files.
    if (/^(prof|rICC)$/.test(kind) && new TextDecoder('latin1').decode(bytes.subarray(i + 8, i - 4 + view.getUint32(i - 4))).replaceAll('\0', '').includes('Display P3')) return true;
  }
  return false;
}

const REST = 20000; // ms without work before the decoder and its memory are let go
let worker = null, timer = null, nextId = 0;
const waiting = new Map();

function finish(id, settle) {
  const job = waiting.get(id);
  waiting.delete(id);
  if (job) settle(job);
  if (!waiting.size) timer = setTimeout(stop, REST);
}
function stop() {
  worker?.terminate();
  worker = null;
}
function start() {
  worker = new Worker(new URL('heic-worker.js', document.baseURI)); // in public/, beside the decoder it loads
  worker.onmessage = ({ data: { id, blob, error } }) => finish(id, job => (blob ? job.resolve(blob) : job.reject(new Error(error))));
  worker.onerror = event => { // it could not start, or ran out of memory
    stop();
    for (const id of [...waiting.keys()]) finish(id, job => job.reject(new Error(event.message || 'The HEIC decoder stopped')));
  };
}

// Gives a JPG of the photo, turned the right way up. Rejects if it cannot be read.
export function heicToJpeg(bytes) {
  clearTimeout(timer);
  if (!worker) start();
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, bytes, wide: isWide(bytes) }, [bytes.buffer]);
  });
}
