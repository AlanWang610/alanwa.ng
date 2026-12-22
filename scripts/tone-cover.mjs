// Prints the cover photograph in one ink, as the design settled it: contrast 1.30, then brightness 1.12,
// then grey mapped onto blue-black ink on cover stock. The dots of the screen are added in CSS.
// Run by hand when the photograph changes:  node scripts/tone-cover.mjs [frame.jpg]
// To use a picture edited elsewhere, save it over src/assets/cover/cover.jpg and skip this.
import sharp from 'sharp';

const src = process.argv[2] ?? 'src/assets/cover/606A2086.jpg';
const out = 'src/assets/cover/cover.jpg';
const INK = [[0.09, 0.47, 0.94], [0.17, 0.55, 0.9], [0.22, 0.55, 0.8]]; // shadow, middle, paper: R, G, B

const { data, info } = await sharp(src).rotate().removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
const clamp = (v) => Math.min(1, Math.max(0, v));
for (let i = 0; i < data.length; i += info.channels) {
  const [r, g, b] = [0, 1, 2].map((c) => clamp(clamp((data[i + c] / 255 - 0.5) * 1.3 + 0.5) * 1.12));
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  for (let c = 0; c < 3; c++) {
    const [lo, mid, hi] = INK[c];
    data[i + c] = Math.round(255 * (grey < 0.5 ? lo + (mid - lo) * 2 * grey : mid + (hi - mid) * (2 * grey - 1)));
  }
}
await sharp(data, { raw: info }).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toFile(out);
console.log(`${out}: ${info.width} × ${info.height}`);
