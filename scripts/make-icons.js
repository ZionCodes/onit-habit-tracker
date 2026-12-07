// Draws the app icons and splash mark: a 5x5 dot grid whose lit dots trace a check mark.
// Usage: node scripts/make-icons.js assets   (no dependencies; writes PNGs directly)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const out = process.argv[2];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Coverage of a rounded rect at pixel (x, y), 4x4 supersampled.
function coverage(x, y, rx, ry, w, h, r) {
  let hit = 0;
  for (let sy = 0; sy < 4; sy++)
    for (let sx = 0; sx < 4; sx++) {
      const px = x + (sx + 0.5) / 4 - rx;
      const py = y + (sy + 0.5) / 4 - ry;
      if (px < 0 || py < 0 || px > w || py > h) continue;
      const cx = Math.min(Math.max(px, r), w - r);
      const cy = Math.min(Math.max(py, r), h - r);
      if ((px - cx) ** 2 + (py - cy) ** 2 <= r * r) hit++;
    }
  return hit / 16;
}

function blend(px, i, rgb, a) {
  const da = px[i + 3] / 255;
  const oa = a + da * (1 - a);
  if (oa === 0) return;
  for (let k = 0; k < 3; k++) px[i + k] = Math.round((rgb[k] * a + px[i + k] * da * (1 - a)) / oa);
  px[i + 3] = Math.round(oa * 255);
}

// 5x5 dot grid; the lit dots trace a check mark.
const LIT = new Set(['2,0', '3,1', '2,2', '1,3', '0,4'].map((k) => k.split(',').map(Number)).map(([r, c]) => `${r + 1},${c}`));
// Midnight Lime: near-black, lime check, grey dots.
const DIM = [0xa1, 0xa1, 0xaa];

function draw({ size, bg, gridFrac, color, dim = DIM, dimAlpha = 0.22 }) {
  const px = Buffer.alloc(size * size * 4);
  if (bg) for (let i = 0; i < size * size; i++) px.set([...bg, 255], i * 4);
  if (!gridFrac) return png(size, px);
  const grid = size * gridFrac;
  const pitch = grid / 5;
  const r = pitch * 0.36;
  const x0 = (size - grid) / 2;
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 5; col++) {
      const lit = LIT.has(row + ',' + col);
      const cx = x0 + (col + 0.5) * pitch;
      const cy = x0 + (row + 0.5) * pitch;
      const rr = lit ? r : r * 0.62;
      for (let y = Math.floor(cy - rr); y <= Math.ceil(cy + rr); y++)
        for (let x = Math.floor(cx - rr); x <= Math.ceil(cx + rr); x++) {
          const cov = coverage(x, y, cx - rr, cy - rr, rr * 2, rr * 2, rr);
          if (cov > 0) blend(px, (y * size + x) * 4, lit ? color : dim, cov * (lit ? 1 : dimAlpha));
        }
    }
  return png(size, px);
}

const BG2 = [0x0b, 0x0b, 0x0f];
const SUN = [0xc8, 0xf0, 0x4a];
const write = (name, buf) => fs.writeFileSync(path.join(out, name), buf);
write('icon.png', draw({ size: 1024, bg: BG2, gridFrac: 0.62, color: SUN, dimAlpha: 0.3 }));
write('android-icon-foreground.png', draw({ size: 512, gridFrac: 0.46, color: SUN, dimAlpha: 0.3 }));
write('android-icon-monochrome.png', draw({ size: 512, gridFrac: 0.46, color: [255, 255, 255], dim: [255, 255, 255], dimAlpha: 0.3 }));
write('android-icon-background.png', draw({ size: 512, bg: BG2, gridFrac: 0, color: SUN }));
write('splash-icon.png', draw({ size: 512, gridFrac: 0.9, color: SUN, dimAlpha: 0.3 }));
write('favicon.png', draw({ size: 48, bg: BG2, gridFrac: 0.8, color: SUN, dimAlpha: 0.3 }));
console.log('icons written to', out);
