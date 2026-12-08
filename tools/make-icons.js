'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function renderIcon(size, mask) {
  const w = size;
  const h = size;
  const px = new Uint8Array(w * h * 4);

  const pad = mask ? 0 : Math.round(size * 0.06);
  const box = size - 2 * pad;
  const rad = mask ? 0 : Math.round(size * 0.18);

  const cx = size / 2;
  const cy = size / 2;
  const ringR = Math.round(size * 0.30);
  const ringW = Math.round(size * 0.055);
  const bullR = Math.round(size * 0.115);

  const dartW = Math.round(size * 0.20);
  const dartH = Math.round(size * 0.075);
  const dartR = Math.round(size * 0.025);
  const dartCx = Math.round(size * 0.665);
  const dartCy = Math.round(size * 0.335);

  function insideRoundedRect(x, y) {
    if (rad <= 0) return true;
    const rx = rad;
    const ry = rad;
    const x0 = pad;
    const y0 = pad;
    const x1 = pad + box;
    const y1 = pad + box;
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const mx = Math.min(x - x0, x1 - x);
    const my = Math.min(y - y0, y1 - y);
    if (mx >= rx || my >= ry) return true;
    const dx = rx - mx;
    const dy = ry - my;
    return dx * dx + dy * dy <= rx * rx;
  }

  function ringAlpha(x, y) {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    const outer = ringR + ringW / 2;
    const inner = ringR - ringW / 2;
    if (d > outer || d < inner) return 0;
    const edgeOut = outer - d;
    const edgeIn = d - inner;
    const cov = Math.min(Math.min(edgeOut, edgeIn), 1);
    return Math.max(0, Math.min(1, cov));
  }

  function bullAlpha(x, y) {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    return d <= bullR ? 1 : 0;
  }

  function dartAlpha(x, y) {
    const dx = x - dartCx;
    const dy = y - dartCy;
    const ca = Math.SQRT1_2;
    const sa = Math.SQRT1_2;
    const lx = dx * ca + dy * sa;
    const ly = -dx * sa + dy * ca;
    const hw = dartW / 2;
    const hh = dartH / 2;
    const qx = Math.abs(lx) - (hw - dartR);
    const qy = Math.abs(ly) - (hh - dartR);
    const ax = Math.max(qx, 0);
    const ay = Math.max(qy, 0);
    const dist = Math.sqrt(ax * ax + ay * ay) - dartR;
    if (dist > 0.5) return 0;
    const outside = Math.max(qx, qy);
    if (outside <= 0) return 1;
    return Math.max(0, Math.min(1, 0.5 - dist));
  }

  function grad(nx, ny) {
    const tRaw = 0.5 + (nx + ny) / (2 * size * 0.5);
    const t = Math.max(0, Math.min(1, tRaw));
    const r0 = 255, g0 = 0x2D, b0 = 0x78;
    const r1 = 0xA2, g1 = 0x4D, b1 = 0xFF;
    return [Math.round(r0 + (r1 - r0) * t), Math.round(g0 + (g1 - g0) * t), Math.round(b0 + (b1 - b0) * t)];
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const px0 = x + 0.5;
      const py0 = y + 0.5;
      if (!insideRoundedRect(px0, py0)) continue;
      const aRing = ringAlpha(px0, py0);
      const aBull = bullAlpha(px0, py0);
      const aDart = dartAlpha(px0, py0);
      const bg = [0x0B, 0x0A, 0x14];
      let [r, g, b] = bg;
      if (aDart > 0) {
        const [dr, dg, db] = [0xF2, 0xEF, 0xFF];
        r = r + (dr - r) * aDart;
        g = g + (dg - g) * aDart;
        b = b + (db - b) * aDart;
      }
      const aGrad = Math.max(aRing, aBull);
      if (aGrad > 0) {
        const [gr, gg, gb] = grad(px0 - cx, py0 - cy);
        r = r + (gr - r) * aGrad;
        g = g + (gg - g) * aGrad;
        b = b + (gb - b) * aGrad;
      }
      px[i] = Math.round(r);
      px[i + 1] = Math.round(g);
      px[i + 2] = Math.round(b);
      px[i + 3] = 255;
    }
  }
  return { w, h, px };
}

function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c;
    }
    return t;
  })());
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xFF];
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function pngEncode(w, h, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy ? rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
      : Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length).copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

const outDir = process.argv[2] || path.join(__dirname, 'icons');
fs.mkdirSync(outDir, { recursive: true });

const variants = [
  ['icon-192', 192, false],
  ['icon-512', 512, false],
  ['icon-mask-192', 192, true],
  ['icon-mask-512', 512, true]
];

for (const [name, size, mask] of variants) {
  const { w, h, px } = renderIcon(size, mask);
  const buf = Buffer.from(px.buffer, px.byteOffset, px.length);
  const png = pngEncode(w, h, buf);
  fs.writeFileSync(path.join(outDir, name + '.png'), png);
  console.log(name + '.png ' + w + 'x' + h + ' ' + png.length + ' B');
}
