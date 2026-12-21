'use strict';

// Génère icon.png (1024x1024) : hexagone doré sur fond sombre.
// Usage : node scripts/generate-icon.js

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 1024;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R = SIZE * 0.36;
const RING = SIZE * 0.035;
const BG = [29, 31, 38];
const GOLD = [255, 217, 102];

function apothem(r) {
  return r * Math.sqrt(3) / 2;
}

function hexDepth(x, y, r) {
  // Distance signée : <= apothem(r) si le point est dans l'hexagone « plats en haut ».
  const a = apothem(r);
  let max = -Infinity;
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 180 * (30 + 60 * i);
    const d = x * Math.cos(angle) + y * Math.sin(angle);
    if (d > max) max = d;
  }
  return max - a;
}

function pixel(x, y) {
  const dx = x - CX;
  const dy = y - CY;
  const outer = hexDepth(dx, dy, R);
  const inner = hexDepth(dx, dy, R - RING);
  const inRing = outer <= 0 && inner > 0;
  const inCore = Math.hypot(dx, dy) <= R * 0.22;
  if (inRing || inCore) return GOLD;
  return BG;
}

// --- Encodage PNG minimal (RGBA 8 bits, sans filtre) ---

const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (SIZE * 4 + 1);
  raw[rowStart] = 0;
  for (let x = 0; x < SIZE; x++) {
    const [r, g, b] = pixel(x + 0.5, y + 0.5);
    const o = rowStart + 1 + x * 4;
    raw[o] = r;
    raw[o + 1] = g;
    raw[o + 2] = b;
    raw[o + 3] = 255;
  }
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;
ihdr[9] = 6;

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const out = path.join(__dirname, '..', 'icon.png');
fs.writeFileSync(out, png);
console.log('Icône générée : ' + out);
