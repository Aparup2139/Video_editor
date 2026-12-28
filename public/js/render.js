// Draws one frame of the reel onto a 2D canvas context.

import { cameraAt, clampSpot } from './motion.js';

const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
const MAX_NESTING = 4; // tiles inside tiles inside tiles

// The part of a photo that fits the frame shape. `shift` slides it along the spare side.
export function cropOf(photo, shape) {
  let w = photo.w, h = w * shape;
  if (h > photo.h) { h = photo.h; w = h / shape; }
  return { x: (photo.w - w) * photo.shift, y: (photo.h - h) * photo.shift, w, h };
}

// The smallest copy that is still sharp when `width` of the photo fills `target` pixels, so small
// tiles do not shimmer. `k` turns places in the photo into places in the copy.
export function copyFor(photo, width, target) {
  let source = photo.mips[0], k = source.width / photo.w;
  for (const mip of photo.mips) {
    const scale = mip.width / photo.w;
    if (width * scale >= target) { source = mip; k = scale; }
  }
  return { source, k };
}

// Draw photo `index`, seen through `view`, into the box, with the previous photos nested in it.
export function drawPhoto(ctx, photos, index, view, box, settings, depth = 0) {
  const { tile, shape } = settings, photo = photos[index], crop = cropOf(photo, shape);
  const sw = crop.w * view.size, sh = crop.h * view.size;
  const sx = crop.x + (view.cx - view.size / 2) * crop.w;
  const sy = crop.y + (view.cy - view.size / 2) * crop.h;

  const { source, k } = copyFor(photo, sw, box.w);

  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.drawImage(source, sx * k, sy * k, sw * k, sh * k, box.x, box.y, box.w, box.h);

  if (index > 0 && depth < MAX_NESTING) {
    const zoom = box.w / view.size, w = tile * zoom, h = w * shape;
    if (w > 2) {
      const [tx, ty] = clampSpot(photo.spot, tile);
      drawPhoto(ctx, photos, index - 1, { cx: .5, cy: .5, size: 1 }, {
        x: box.x + (tx - view.cx + view.size / 2) * zoom - w / 2,
        y: box.y + (ty - view.cy + view.size / 2) * zoom * shape - h / 2,
        w, h,
      }, settings, depth + 1);
    }
  }
  ctx.restore();
}

export function drawFrame(ctx, W, H, time, photos, settings) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low'; // the copies are already smooth and close to the right size
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (!photos.length) return;

  const h = Math.min(H, Math.round(W * settings.shape)), y = Math.round((H - h) / 2);
  const view = cameraAt(time, photos.map(p => p.spot), settings);
  drawPhoto(ctx, photos, view.index, view, { x: 0, y, w: W, h }, settings);

  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,.28)';
  ctx.shadowBlur = W * .012;
  drawText(ctx, settings.left, 'left', W * .124, y + h / 2, W);
  drawText(ctx, settings.right, 'right', W * .842, y + h / 2, W);
  ctx.restore();
}

function drawText(ctx, text, align, x, y, W) {
  const size = W * .0385, max = W * .36;
  ctx.textAlign = align;
  ctx.font = `400 ${size}px ${FONT}`;
  const width = ctx.measureText(text).width;
  if (width > max) ctx.font = `400 ${size * max / width}px ${FONT}`;
  ctx.fillText(text, x, y);
}
