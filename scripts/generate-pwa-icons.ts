// Generates deterministic PNG icons for PWA manifest (192x192, 512x512, maskable 512x512, and 180x180 apple-touch-icon)
// without requiring native canvas dependencies.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createBrandPng(size: number, maskable: boolean): Buffer {
  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const primaryRed: [number, number, number] = [217, 35, 50];
  const deepRed: [number, number, number] = [185, 31, 44];
  const white: [number, number, number] = [255, 255, 255];
  const softPink: [number, number, number] = [255, 224, 227];

  const pad = maskable ? 0.16 : 0.08;
  const scale = 1 - pad * 2;

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const nx = (x / width - pad) / scale;
      const ny = (y / height - pad) / scale;

      let rgb: [number, number, number] = primaryRed;

      // Bus body
      if (nx >= 0.18 && nx <= 0.82 && ny >= 0.14 && ny <= 0.69) {
        rgb = white;
        // Destination sign
        if (nx >= 0.34 && nx <= 0.66 && ny >= 0.17 && ny <= 0.21) {
          rgb = softPink;
        }
        // Windshield
        if (nx >= 0.25 && nx <= 0.75 && ny >= 0.24 && ny <= 0.46) {
          rgb = deepRed;
        }
        // Headlights
        const dLeft = Math.hypot(nx - 0.31, ny - 0.58);
        const dRight = Math.hypot(nx - 0.69, ny - 0.58);
        if (dLeft < 0.055 || dRight < 0.055) {
          rgb = primaryRed;
        }
      }
      // Wheels
      if (ny > 0.69 && ny <= 0.78 && ((nx >= 0.25 && nx <= 0.36) || (nx >= 0.64 && nx <= 0.75))) {
        rgb = white;
      }
      // Crisp route underline
      if (nx >= 0.22 && nx <= 0.78 && ny >= 0.84 && ny <= 0.88) {
        rgb = softPink;
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = rgb[0];
      raw[px + 1] = rgb[1];
      raw[px + 2] = rgb[2];
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, {level: 9});
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const publicDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(publicDir, {recursive: true});

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createBrandPng(192, false));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createBrandPng(512, false));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createBrandPng(512, true));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createBrandPng(180, false));
console.log('Generated Red & White PWA PNG icons in public/');
