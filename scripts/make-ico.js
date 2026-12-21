'use strict';

// Génère icon.ico à partir de icon.png (ICO avec charge PNG, Windows Vista+).
// Usage : node scripts/make-ico.js

const fs = require('fs');
const path = require('path');

const png = fs.readFileSync(path.join(__dirname, '..', 'icon.png'));

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);

const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0); // largeur : 0 = image PNG (taille > 256 ou implicite)
entry.writeUInt8(0, 1); // hauteur
entry.writeUInt8(0, 2); // palette
entry.writeUInt8(0, 3); // réservé
entry.writeUInt16LE(1, 4); // plans
entry.writeUInt16LE(32, 6); // bits par pixel
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(6 + 16, 12);

const out = path.join(__dirname, '..', 'icon.ico');
fs.writeFileSync(out, Buffer.concat([header, entry, png]));
console.log('Icône générée : ' + out);
