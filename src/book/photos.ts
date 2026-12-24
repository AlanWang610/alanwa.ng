// The photographs, as the plates need them: a preview in several widths, the full picture for the
// lightbox, and a thumbnail of a few hundred bytes for where a plate shows through the next page.
import { getImage } from 'astro:assets';
import path from 'node:path';
import sharp from 'sharp';
import photosData from '../data/photos.json';

export interface Photo {
  id: string;
  n: number; // its place among the plates, from 1
  caption: string;
  src: string;
  srcset: string;
  width: number;
  height: number;
  full: string;
  tiny: string;
}
export interface ProjectPage {
  no: string;
  title: string;
  sub: string;
  html: string;
}
export interface Ctx {
  photos: Record<string, Photo>;
  project?: ProjectPage;
}

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/photos/*.JPG', { eager: true });
let cache: Promise<Record<string, Photo>> | undefined;

export function loadPhotos(): Promise<Record<string, Photo>> {
  return (cache ??= (async () => {
    const out: Record<string, Photo> = {};
    for (const [i, { file, caption }] of photosData.entries()) {
      const raw = files[`../assets/photos/${file}`].default;
      const preview = await getImage({ src: raw, width: 960, widths: [240, 480, 720, 960], format: 'avif', quality: 60 });
      const full = await getImage({ src: raw, width: 2560, format: 'avif', quality: 80 });
      const tiny = await sharp(path.join(process.cwd(), 'src/assets/photos', file)).rotate().resize(28).webp({ quality: 30 }).toBuffer();
      out[file] = {
        id: `plate-${i + 1}`,
        n: i + 1,
        caption,
        src: preview.src,
        srcset: preview.srcSet.attribute,
        // (the sizes come from the transform: reading them off the import would make the build ship the original)
        width: Number(full.attributes.width),
        height: Number(full.attributes.height),
        full: full.src,
        tiny: `data:image/webp;base64,${tiny.toString('base64')}`,
      };
    }
    return out;
  })());
}
