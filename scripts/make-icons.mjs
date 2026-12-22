// The tab icon is drawn once, in public/favicon.svg. This makes the two copies asked for by what cannot use a
// drawing: favicon.ico (32 px) for browsers that take no SVG icon, and apple-touch-icon.png (180 px) for a
// phone's home screen. Run by hand when the drawing changes:  node scripts/make-icons.mjs
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const svg = await readFile('public/favicon.svg', 'utf8');
const BOX = 64; // the drawing's viewBox
const draw = (text, px) => sharp(Buffer.from(text), { density: (72 * px) / BOX }).resize(px, px);

// an .ico is a short header in front of the picture, which may be a PNG
const png = await draw(svg, 32).png({ compressionLevel: 9 }).toBuffer();
const head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); // an icon
head.writeUInt16LE(1, 4); // holding one picture
head.writeUInt8(32, 6); // its width
head.writeUInt8(32, 7); // and height
head.writeUInt16LE(1, 10); // colour planes
head.writeUInt16LE(32, 12); // bits to a pixel
head.writeUInt32LE(png.length, 14);
head.writeUInt32LE(head.length, 18); // where the picture starts
await writeFile('public/favicon.ico', Buffer.concat([head, png]));

// a home screen cuts its own corners and shows black where a picture is clear: square paper, without the hairline
const paper = /<rect width="64" height="64" rx="6" fill="(#[0-9a-f]{6})"\/>/.exec(svg);
if (!paper) throw new Error('public/favicon.svg no longer starts with its paper tile: see scripts/make-icons.mjs');
const square = svg.replace(paper[0], '').replace(/<rect[^>]*fill="none"[^>]*\/>/, '');
await draw(square, 180).flatten({ background: paper[1] }).png({ compressionLevel: 9, palette: true }).toFile('public/apple-touch-icon.png');
console.log('public/favicon.ico', head.length + png.length, 'bytes; public/apple-touch-icon.png written');
