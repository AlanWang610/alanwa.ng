// Keeps src/data/now-reading.json in step with the currently-reading shelf on Goodreads.
//
//   node scripts/now-reading.mjs
//
// Goodreads has no API and no feed any more; what still answers without a sign-in is the shelf widget it
// offers for blogs: a short piece of JavaScript that carries each book's title and author. It carries no
// dates, so a book is stamped with the day this script first sees it, and keeps that date afterwards.
// The file is rewritten only when the list has changed. If Goodreads does not answer, or answers with
// something this cannot read, the file is left as it is. It can also be edited by hand.
import { readFile, writeFile } from 'node:fs/promises';

const SHELF = '135334538'; // the number in the address of the Goodreads profile
const MOST = 6; // as many rows as the slip on page 7 has room for
const FILE = new URL('../src/data/now-reading.json', import.meta.url);

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (html) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e) =>
      e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (entities[e.toLowerCase()] ?? all),
    )
    .replace(/\s+/g, ' ')
    .trim();

/** The books in the widget's answer, or null when the answer is not the widget. */
export function read(js) {
  const code = js.match(/var widget_code = '((?:[^'\\]|\\.)*)'/s)?.[1];
  if (!code || !/gr_custom_container_/.test(code)) return null;
  const html = code.replace(/\\n/g, '\n').replace(/\\(.)/gs, '$1');
  const books = [];
  for (const part of html.split(/<div class="gr_custom_each_container_\d+">/).slice(1)) {
    const title = part.match(/gr_custom_title_\d+">\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1];
    const author = part.match(/gr_custom_author_\d+">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/)?.[1];
    if (title) books.push({ title: plain(title), author: plain(author ?? '') });
  }
  return books;
}

const write = (books) => '[\n' + books.map((b) => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n';

async function main() {
  const url = `https://www.goodreads.com/review/custom_widget/${SHELF}?shelf=currently-reading&show_author=1&num_books=${MOST}&widget_id=${Date.now()}`;
  let books;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    books = read(await res.text());
    if (!books) throw new Error('the answer is not the shelf widget');
  } catch (e) {
    console.log(`Goodreads: ${e.message}. The file is left as it is.`);
    return;
  }
  const before = JSON.parse(await readFile(FILE, 'utf8'));
  const same = (a, b) => a.title === b.title && a.author === b.author;
  const today = new Date().toISOString().slice(0, 10);
  const now = books.slice(0, MOST).map((b) => ({ ...b, since: before.find((o) => same(o, b))?.since ?? today }));
  if (now.length === before.length && now.every((b, i) => same(b, before[i]) && b.since === before[i].since)) {
    console.log(`No change: ${now.length} on the shelf.`);
    return;
  }
  await writeFile(FILE, write(now));
  console.log(`Updated: ${now.map((b) => b.title).join('; ') || 'the shelf is empty'}`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) await main();
