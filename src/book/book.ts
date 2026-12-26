// The one place that knows the order of the book.
//
// It takes the site's data, sets each chapter into pages by a line budget, pairs the pages into
// spreads, and derives everything that follows from the order: page numbers, the titles at the
// corners, which spreads a URL shows. Adding an entry to a JSON file re-imposes the whole book.
// Build-time only; nothing here reaches the browser.
import workoutsData from '../data/workouts.json';
import coursesData from '../data/teaching.json';
import photosData from '../data/photos.json';
import nowReading from '../data/now-reading.json';
import { SONGS, song, phraseDesk, type Song, type SongKey } from './songs';
import { INTRO } from './text';
import { STICKERS } from './stickers';

export type ChapterKey = 'home' | SongKey;

export interface Trk {
  no: string;
  title: string;
  right: string;
  note?: string;
  link?: { label: string; href: string };
  go?: string; // the whole row opens a page of the book
}
export interface Plate {
  file: string;
  caption: string;
  alt: string; // what is to be seen in it, for a reader who cannot see it
  n: number;
  tall?: boolean; // two rows high, if it stands upright
}
export type Block =
  | { t: 'head'; song: Song }
  | { t: 'preface' }
  | { t: 'verse'; chapter: ChapterKey }
  | { t: 'sec'; label: string }
  | { t: 'trks'; items: Trk[]; top?: boolean }
  | { t: 'boxes'; boxes: { title: string; items: Trk[] }[] }
  | { t: 'plates'; cls: string; items: Plate[] }
  | { t: 'letter' }
  | { t: 'pocket' }
  | { t: 'project'; slug: string }
  | { t: 'memo' };

export interface Sticker {
  name: string;
  style: string;
  top?: number; // where it starts, for the test against the page's content
}
export interface Page {
  id: string;
  chapter: ChapterKey | 'project' | 'filler' | 'cover';
  cls: string;
  blocks: Block[];
  folio: string; // '· 2 ·', or a word
  folioZh?: boolean;
  stickers: Sticker[];
  cont?: boolean; // a later page of its chapter
  end?: number; // estimated bottom of its content, px from the top of the page
}
export interface Cue {
  label: string;
  href: string;
}
export interface Spread {
  id: string;
  verso: Page;
  recto: Page;
  back: Cue | null; // the corner of the left page
  on: Cue | null; // the corner of the right page
}

// ───────────────────────── the names of things ─────────────────────────
export const HOME = { zh: '首頁', en: 'Home', url: '/', title: '序' };
export const CHAPTERS: { key: ChapterKey; zh: string; en: string; url: string; title: string }[] = [
  { key: 'home', ...HOME },
  ...SONGS.map((s) => ({ key: s.key as ChapterKey, zh: s.zh, en: s.en, url: s.url, title: s.title })),
];
export const chapter = (key: ChapterKey) => CHAPTERS.find((c) => c.key === key)!;
/** Where 首頁 Home leads: 序, on the opened book. The bare address is the cover. */
export const HOME_OPEN = '/#home';

export const LINKS = {
  github: 'https://github.com/AlanWang610',
  linkedin: 'https://www.linkedin.com/in/alanwang2024/',
  youtube: 'https://www.youtube.com/channel/UCtxHcguyCi5ufBJXPDU4YjA',
  writing: 'https://substack.com/@alan878553',
  reading: 'https://www.goodreads.com/user/show/135334538-alan-wang',
};

const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const zhNum = (n: number): string => (n <= 10 ? NUM[n - 1] : n < 20 ? '十' + NUM[n - 11] : NUM[Math.floor(n / 10) - 1] + '十' + (n % 10 ? NUM[(n % 10) - 1] : ''));
export const plateNo = (n: number) => '圖' + zhNum(n);
const two = (n: number) => String(n).padStart(2, '0');

// ───────────────────────── the line budget ─────────────────────────
// A desk page is 520 × 740 px with 448 px of column. Heights below are as the browser lays them out
// (measured on the prototype); the typewriter face is fixed-pitch, so a line's wrap can be counted.
const PAGE_TOP = 26;
const LIMIT = 700; // content ends here at the latest; the foot sits at 712
const COL = 448;
const CH = 11.8 * (0.6 - 0.015); // one typewriter character, with its tracking
const WIDE = 11.8 * (1 - 0.015); // one Chinese character or full-width mark
const NO_W = 11.8 * 2.1; // the entry number's column
const L1 = 17.7, L2 = 17.11, VERSE = 18.29;

const textWidth = (s: string) => [...s].reduce((w, c) => w + (c.charCodeAt(0) < 0x2000 ? CH : WIDE), 0);
/** Lines a text takes in `width` px, breaking at spaces as the browser does. */
function lines(text: string, width: number): number {
  let n = 1, x = 0;
  for (const word of text.split(' ')) {
    const w = textWidth(word);
    if (x > 0 && x + CH + w > width + 0.01) {
      n += 1;
      x = w;
    } else x += (x > 0 ? CH : 0) + w;
  }
  return n;
}
function trkHeight(t: Trk, boxed = false): number {
  if (boxed) return 19.1;
  const titleW = COL - NO_W - textWidth(t.right) - 16; // the leader keeps at least 10 px, and 3 px either side
  const note = t.note ? t.note + (t.link ? ' ・ ' + t.link.label + ' ↗' : '') : t.link ? t.link.label + ' ↗' : '';
  return 8 + L1 * lines(t.title, titleW) + (note ? L2 * lines(note, COL - NO_W) : 0);
}
const HEAD = (s: Song) => 101.3 + (s.credits.length > 4 ? 9.2 : 0);
const jianpuHeight = (s: Song) => Number(/viewBox="0 0 [\d.]+ ([\d.]+)"/.exec(phraseDesk(s))![1]);
const plain = (html: string) => html.replace(/<[^>]+>/g, '');

/** A block as the browser lays it out: its height, and the margins that collapse with its neighbours'. */
interface Box {
  mt: number;
  h: number;
  mb: number;
}
export function box(b: Block): Box {
  switch (b.t) {
    case 'head':
      return { mt: 0, h: HEAD(b.song) + 3 + jianpuHeight(b.song), mb: 14 };
    case 'verse':
      return { mt: 8, h: VERSE * lines(plain(INTRO[b.chapter as SongKey] ?? ''), COL), mb: 2 };
    case 'sec':
      return { mt: 13, h: 10.6, mb: 5 };
    case 'trks':
      return { mt: b.top ? 2 : 0, h: b.items.reduce((h, t) => h + trkHeight(t), 0), mb: 0 };
    case 'boxes':
      return { mt: 8, h: Math.max(...b.boxes.map((x) => 12.4 + 17.6 + x.items.length * 19.1)), mb: 0 };
    default:
      return { mt: 0, h: 0, mb: 0 };
  }
}

// ───────────────────────── the chapters' content ─────────────────────────
type W = (typeof workoutsData)[number];
for (const w of workoutsData)
  if (!w.tags.some((t) => ['Run', 'Cycle', 'Strength'].includes(t)))
    throw new Error(`src/data/workouts.json: "${w.title}" would not be printed anywhere. It is tagged ${JSON.stringify(w.tags)}, and a workout needs one of "Run", "Cycle" or "Strength".`);
const tagged = (tag: string) => workoutsData.filter((w) => w.tags.includes(tag));
const workoutTrk = (w: W, i: number): Trk => ({
  no: two(i + 1),
  title: w.title,
  right: w.distance || w.duration,
  note: w.note || undefined,
  link: w.link ? { label: new URL(w.link).hostname.replace(/^www\./, '').split('.')[0], href: w.link } : undefined,
});
export const RUNS = tagged('Run').map(workoutTrk);
export const CYCLES = tagged('Cycle').map(workoutTrk);
const strength = tagged('Strength');
const days = [...new Set(strength.map((w) => w.duration))];
let sn = 0;
export const STRENGTH = days.map((d) => ({
  title: d,
  items: strength.filter((w) => w.duration === d).map((w) => ({ no: two(++sn), title: w.title, right: w.distance })),
}));
export const COURSES: Trk[] = coursesData.map((c, i) => ({
  no: two(i + 1),
  title: c.title,
  right: c.semester,
  note: c.note,
  link: { label: 'View', href: c.link },
}));
export const PHOTOS: Plate[] = photosData.map((p, i) => ({ ...p, n: i + 1 }));
export const NOW = nowReading as { title: string; author: string; since: string }[];

export interface ProjectEntry {
  slug: string;
  title: string;
  tags: string[];
  year: string;
  summary: string;
  page: boolean; // it has text of its own, so a page of its own
}

// what stands in the white of each page (decision 6: all sixteen were kept; these are where the prototype put them)
const STICK: Record<string, Sticker[]> = {
  icv: [
    { name: 'cassette', style: 'width:150px;left:78px;top:150px;transform:rotate(-8deg)' },
    { name: 'taiwan', style: 'width:70px;left:330px;top:300px;transform:rotate(7deg)' },
    { name: 'guitar', style: 'width:74px;left:150px;top:420px;transform:rotate(14deg)' },
  ],
  'workouts-last': [{ name: 'bicycle', style: 'width:176px;left:176px;top:470px;transform:rotate(-5deg)', top: 470 }],
  teaching: [{ name: 'notes', style: 'width:60px;left:330px;top:560px;transform:rotate(9deg)', top: 560 }],
  projects: [{ name: 'hat', style: 'width:170px;left:170px;top:330px;transform:rotate(-5deg)', top: 330 }],
  project: [{ name: 'scooter', style: 'width:150px;left:250px;top:470px;transform:rotate(6deg)', top: 470 }],
  memo: [
    { name: 'lantern', style: 'width:84px;left:318px;top:136px;transform:rotate(7deg)' },
    { name: 'boba', style: 'width:58px;left:92px;top:402px;transform:rotate(-8deg)' },
    { name: 'slippers', style: 'width:104px;left:318px;top:520px;transform:rotate(11deg)' },
  ],
  photography: [{ name: 'cloud', style: 'width:104px;right:52px;bottom:52px;transform:rotate(-5deg)', top: 600 }],
  writing: [
    { name: 'palm', style: 'width:92px;left:92px;top:520px;transform:rotate(-6deg)', top: 520 },
    { name: 'note', style: 'width:40px;left:372px;top:560px;transform:rotate(10deg)', top: 560 },
  ],
  reading: [{ name: 'bear', style: 'width:86px;left:338px;top:560px;transform:rotate(7deg)', top: 560 }],
};
/** A sticker keeps its place while the page's content ends above it. Past that it moves down, and where there is no room it is left out. */
function fits(set: string, end: number): Sticker[] {
  const out: Sticker[] = [];
  for (const s of STICK[set] ?? []) {
    if (s.top === undefined || end <= s.top) {
      out.push(s);
      continue;
    }
    const [, , vw, vh] = STICKERS[s.name].viewBox.split(' ').map(Number);
    const height = (Number(/width:(\d+)px/.exec(s.style)![1]) * vh) / vw;
    const top = Math.ceil(end + 16);
    if (top + height <= LIMIT - 16) out.push({ ...s, top, style: s.style.replace(/top:\d+px/, `top:${top}px`) });
  }
  return out;
}

// ───────────────────────── setting a chapter into pages ─────────────────────────
/** Break a run of blocks into pages. A list splits between its rows; a section heading travels with at least one row. */
function flow(blocks: Block[]): { blocks: Block[]; end: number }[] {
  const pages: { blocks: Block[]; end: number }[] = [];
  let cur: Block[] = [];
  let y = PAGE_TOP; // the bottom of what is set so far
  let mb = 0; // its bottom margin, not yet spent
  let beforeSec = PAGE_TOP; // where the page stood before its last heading
  const after = (bx: Box) => y + (cur.length ? Math.max(mb, bx.mt) : bx.mt) + bx.h;
  const place = (b: Block, bx = box(b)) => {
    if (b.t === 'sec') beforeSec = y;
    y = after(bx);
    mb = bx.mb;
    cur.push(b);
  };
  const close = () => {
    pages.push({ blocks: cur, end: y });
    cur = [];
    y = PAGE_TOP;
    mb = 0;
  };
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.t !== 'trks') {
      const bx = box(b);
      let need = after(bx);
      const next = blocks[i + 1];
      // a heading needs room for itself and for one row, or the boxes, after it
      if (b.t === 'sec' && next) need += next.t === 'trks' ? bx.mb + trkHeight(next.items[0]) : Math.max(bx.mb, box(next).mt) + box(next).h;
      if (need > LIMIT && cur.length) close();
      place(b, bx);
      continue;
    }
    let rows: Trk[] = [];
    const put = () => {
      if (rows.length) cur.push({ t: 'trks', items: rows, top: cur.length === 0 });
      rows = [];
    };
    for (const row of b.items) {
      const h = trkHeight(row);
      const lead = rows.length ? 0 : cur.length ? mb : 2; // a list that opens a page stands 2 px down
      if (y + lead + h > LIMIT && (cur.length || rows.length)) {
        const alone = !rows.length && cur[cur.length - 1]?.t === 'sec';
        put();
        // a heading left alone at the foot goes over with its rows
        const carry = alone ? cur.pop()! : null;
        if (carry) y = beforeSec;
        close();
        if (carry) place(carry);
      }
      if (!rows.length) {
        y += cur.length ? mb : 2;
        mb = 0;
      }
      rows.push(row);
      y += h;
    }
    put();
  }
  if (cur.length) close();
  return pages;
}

// ───────────────────────── the whole book ─────────────────────────
export interface Book {
  pages: Page[]; // in the order the leaves lie; even index = left page
  spreads: Spread[];
  /** the spreads a chapter's address shows, in order */
  of: (key: ChapterKey) => Spread[];
  /** every page of a chapter, for a phone */
  own: (key: ChapterKey) => Page[];
  /** a chapter as one page, for a phone */
  phone: (key: ChapterKey) => Block[];
  /** the page whose print shows through a phone page */
  behind: (key: ChapterKey | 'project') => ChapterKey | null;
  /** a chapter's page number on a phone, where every chapter is one page */
  mfolio: (key: ChapterKey) => string;
  neighbours: (key: ChapterKey) => { prev: Cue | null; next: Cue | null };
  projectSpread: (p: ProjectEntry, index: number) => Spread;
  /** the running order, for the page-turning script: [view, address] on a desk and on a phone */
  order: string[][];
  morder: string[][];
  /** the spread a project's page lies after */
  projectsAt: string;
}

export function impose(projects: ProjectEntry[]): Book {
  const pages: Page[] = [];
  let folio = 0;
  const numbered = () => `· ${++folio} ·`;
  const add = (p: Omit<Page, 'stickers'> & { stickers?: Sticker[] }) => pages.push({ stickers: [], ...p });
  // the sentence under a song's opening phrase, where the song has one
  const verse = (key: SongKey): Block[] => (INTRO[key] ? [{ t: 'verse', chapter: key }] : []);

  // inside the cover, then 序
  add({ id: 'icv', chapter: 'cover', cls: 'icv', blocks: [], folio: '', stickers: STICK.icv });
  add({ id: 'home', chapter: 'home', cls: 'pfx', blocks: [{ t: 'preface' }], folio: numbered() });

  const whole: Partial<Record<ChapterKey, Block[]>> = { home: [{ t: 'preface' }] };
  const set = (key: SongKey, blocks: Block[], sticks: (last: boolean, end: number) => Sticker[]) => {
    whole[key] = [{ t: 'head', song: song(key) }, ...blocks];
    const parts = flow([{ t: 'head', song: song(key) }, ...blocks]);
    parts.forEach((part, i) =>
      add({
        id: i ? `${key}-${i + 1}` : key,
        chapter: key,
        cls: '',
        blocks: part.blocks,
        folio: numbered(),
        cont: i > 0,
        end: part.end,
        stickers: sticks(i === parts.length - 1, part.end),
      }),
    );
  };

  set(
    'workouts',
    [
      ...verse('workouts'),
      { t: 'sec', label: '一　Run' },
      { t: 'trks', items: RUNS },
      { t: 'sec', label: '二　Cycle' },
      { t: 'trks', items: CYCLES },
      { t: 'sec', label: '三　Strength' },
      { t: 'boxes', boxes: STRENGTH },
    ],
    (last, end) => (last ? fits('workouts-last', end) : []),
  );
  set('teaching', [...verse('teaching'), { t: 'trks', items: COURSES }], (last, end) => (last ? fits('teaching', end) : []));
  set(
    'projects',
    [
      ...verse('projects'),
      {
        t: 'trks',
        items: projects.map((p, i) => ({
          no: two(i + 1),
          title: p.title,
          right: p.year,
          note: [p.summary, ...p.tags].join(' ・ '),
          go: p.page ? `/projects/${p.slug}/` : undefined,
        })),
      },
    ],
    (last, end) => (last ? fits('projects', end) : []),
  );

  // the plates open on a left page, so that the photographs are seen as a spread
  if (pages.length % 2) add({ id: 'memo', chapter: 'filler', cls: 'memo', blocks: [{ t: 'memo' }], folio: numbered(), stickers: STICK.memo });
  // ten to a spread: one tall and two beside it under the header, then rows of two, three and two.
  // More photographs add whole spreads of the same rows.
  const rest = PHOTOS.slice(3);
  const rows: Block[] = [];
  for (let i = 0, k = 0; i < rest.length; k++) {
    const n = k % 3 === 1 ? 3 : 2;
    rows.push({ t: 'plates', cls: n === 3 ? 'three' : '', items: rest.slice(i, i + n) });
    i += n;
  }
  whole.photography = [{ t: 'head', song: song('photography') }, ...verse('photography'), { t: 'plates', cls: 'one', items: PHOTOS }];
  whole.writing = [{ t: 'head', song: song('writing') }, ...verse('writing'), { t: 'letter' }];
  whole.reading = [{ t: 'head', song: song('reading') }, { t: 'pocket' }];
  const first: Block = { t: 'plates', cls: 'first', items: PHOTOS.slice(0, 3).map((p, i) => ({ ...p, tall: i === 0 })) };
  add({
    id: 'photography', chapter: 'photography', cls: 'plate', folio: '插頁', folioZh: true,
    blocks: [{ t: 'head', song: song('photography') }, ...verse('photography'), first],
    stickers: STICK.photography,
  });
  for (let i = 0, n = 2; i < rows.length || n === 2; i += 3, n++) {
    add({ id: `photography-${n}`, chapter: 'photography', cls: 'plate', folio: '插頁', folioZh: true, blocks: rows.slice(i, i + 3), cont: true });
    if (i + 3 >= rows.length) break;
  }
  if (pages.length % 2) add({ id: 'photography-memo', chapter: 'photography', cls: 'plate', folio: '插頁', folioZh: true, blocks: [], cont: true });

  add({
    id: 'writing', chapter: 'writing', cls: '', folio: numbered(),
    blocks: [{ t: 'head', song: song('writing') }, ...verse('writing'), { t: 'letter' }],
    stickers: STICK.writing,
  });
  add({
    id: 'reading', chapter: 'reading', cls: '', folio: numbered(),
    blocks: [{ t: 'head', song: song('reading') }, { t: 'pocket' }],
    stickers: STICK.reading,
  });
  // a page that would face nothing gets a ruled page for notes
  if (pages.length % 2) add({ id: 'memo-end', chapter: 'filler', cls: 'memo', blocks: [{ t: 'memo' }], folio: numbered(), stickers: STICK.memo });

  // ── spreads, and where their corners lead ──
  const urlOf = (p: Page): string => (p.chapter === 'cover' ? '/' : p.chapter === 'filler' ? '' : chapter(p.chapter as ChapterKey).url);
  const titleOf = (p: Page): string => (p.chapter === 'cover' ? '封面' : chapter(p.chapter as ChapterKey).title);
  const spreads: Spread[] = [];
  for (let i = 0; i < pages.length; i += 2) spreads.push({ id: pages[i + 1].id === 'home' ? 'home' : pages[i].id, verso: pages[i], recto: pages[i + 1], back: null, on: null });
  const real = (p: Page | undefined, step: number, i: number): Page | undefined => {
    // a filler has no address of its own: look past it
    while (p && p.chapter === 'filler') p = pages[(i += step)];
    return p;
  };
  const spreadOf = (p: Page) => spreads[Math.floor(pages.indexOf(p) / 2)];
  // where a corner leads: the chapter of the page next door, and the spread it lies on when that is not the chapter's first
  const hrefTo = (p: Page): string => {
    if (p.chapter === 'cover') return '/';
    const key = p.chapter as ChapterKey;
    if (key === 'home') return HOME_OPEN;
    const s = spreadOf(p);
    return urlOf(p) + (spreads.find((x) => [x.verso, x.recto].some((q) => q.chapter === key)) === s ? '' : `#${s.id}`);
  };
  spreads.forEach((s, k) => {
    const before = k === 0 ? undefined : real(pages[2 * k - 1], -1, 2 * k - 1);
    const after = real(pages[2 * k + 2], 1, 2 * k + 2);
    if (k === 0) s.back = { label: '封面', href: '/' };
    else if (before) s.back = { label: titleOf(before), href: hrefTo(before) };
    if (after) s.on = { label: after.chapter === s.recto.chapter ? '續下頁' : titleOf(after), href: hrefTo(after) };
  });

  const own = (key: ChapterKey) => pages.filter((p) => p.chapter === key);
  const of = (key: ChapterKey) => spreads.filter((s) => [s.verso, s.recto].some((p) => p.chapter === key));
  const order = CHAPTERS.map((c) => c.key);
  const viewId = (s: Spread) => (s === spreads[0] ? 'open' : s.id);
  const address = (s: Spread) => {
    const p = s.verso.chapter === 'filler' || s.verso.chapter === 'cover' ? s.recto : s.verso;
    const c = chapter(p.chapter as ChapterKey);
    return c.key === 'home' ? HOME_OPEN : of(c.key)[0] === s ? c.url : `${c.url}#${s.id}`;
  };
  const lastProjects = own('projects').slice(-1)[0];
  return {
    order: [['cover', '/'], ...spreads.map((s) => [viewId(s), address(s)])],
    morder: [['cover', '/'], ...CHAPTERS.map((c) => [c.key, c.key === 'home' ? HOME_OPEN : c.url])],
    projectsAt: viewId(spreads.find((s) => s.verso === lastProjects || s.recto === lastProjects)!),
    pages,
    spreads,
    of,
    own,
    phone: (key) => whole[key]!,
    // on a phone every chapter is one leaf: what shows through is the chapter before it (after it, for 序); plates are opaque
    behind: (key) => {
      if (key === 'project') return 'projects';
      if (key === 'photography') return null;
      const i = order.indexOf(key);
      return i === 0 ? order[1] : order[i - 1];
    },
    mfolio: (key) => `· ${order.indexOf(key) + 1} ·`,
    neighbours: (key) => {
      const i = order.indexOf(key);
      const prev = i === 0 ? { label: '封面', href: '/' } : { label: chapter(order[i - 1]).title, href: i === 1 ? HOME_OPEN : chapter(order[i - 1]).url };
      const next = i === order.length - 1 ? null : { label: chapter(order[i + 1]).title, href: chapter(order[i + 1]).url };
      return { prev, next };
    },
    // a project's own page is off the running order: it lies between page 5 and the plates, and is reached from its line only
    projectSpread: (p, index) => ({
      id: `project-${p.slug}`,
      verso: { id: `project-${p.slug}`, chapter: 'project', cls: 'proj', blocks: [{ t: 'project', slug: p.slug }], folio: '附錄', folioZh: true, stickers: STICK.project },
      recto: { id: 'memo', chapter: 'filler', cls: 'memo', blocks: [{ t: 'memo' }], folio: '附錄', folioZh: true, stickers: STICK.memo },
      back: { label: chapter('projects').title, href: chapter('projects').url },
      on: { label: chapter('photography').title, href: chapter('photography').url },
    }),
  };
}
