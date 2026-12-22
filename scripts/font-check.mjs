// After a build: does every Chinese character on the pages have a glyph in the site's font files?
// The files carry only the characters the pages used when they were cut (src/assets/fonts/chars.json).
// A character added since still shows, in whatever face the reader's system has, which is not the book's.
// This only warns. To add the character: scripts/cut-fonts.py.
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

async function* html(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const url = new URL(e.name + (e.isDirectory() ? '/' : ''), dir);
    if (e.isDirectory()) yield* html(url);
    else if (e.name.endsWith('.html')) yield url;
  }
}

export default function fontCheck() {
  return {
    name: 'font-check',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const record = JSON.parse(await readFile(new URL('../src/assets/fonts/chars.json', import.meta.url), 'utf8'));
        const have = new Set(Object.values(record).join(''));
        const missing = new Map();
        for await (const file of html(dir)) {
          const text = (await readFile(file, 'utf8')).replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, '');
          for (const ch of text) {
            // CJK, kana, full-width forms and CJK punctuation; Latin text is covered whole
            if (ch.codePointAt(0) >= 0x3001 && !have.has(ch)) missing.set(ch, fileURLToPath(file).slice(fileURLToPath(dir).length - 1));
          }
        }
        if (missing.size)
          logger.warn(
            `not in the font files, so shown in a system face: ${[...missing].map(([ch, page]) => `${ch} (${page})`).join(' ')}. ` +
              'Add them to src/assets/fonts/chars.json and run scripts/cut-fonts.py.',
          );
      },
    },
  };
}
