// Numbered notation (簡譜) set as inline SVG from a plain text line, at build time.
//
//   1-7 notes, 0 rest          '  octave up     ,  octave down
//   -   held beat              .  dotted        |  bar line     ||  final bar
//   _   the notes that follow in this beat are eighths (one underline)
//   =   ... are sixteenths (two underlines); _ and = can change inside a beat
//   ( ) slur or tie, opened before a note and closed after one; may cross beats and bars
//
// One whitespace-separated token is one beat (or a lone note of a split beat):
//   3 _03 | 3 _6,6, | 1 _(6,5,) | 6, - |
//
// `words` sets one character under each sung note. A rest or a held beat takes none, and the
// notes under one slur or tie share the character of the first. '_' in words leaves a note bare.

type Note = { dash?: true; d?: string; hi?: number; lo?: number; dot?: boolean; open?: boolean; close?: boolean; lvl: number };
type Bar = [Note[][], string | null];

const NOTE = /(\()?([0-7])([',]*)(\.)?(\))?/y;
const ADV = [1.0, 0.74, 0.66]; // advance per note, in em, by underline level
const DOT_ADV = 0.28; // extra advance for an augmentation dot
const GAP = 0.4; // natural space between beats
const PAD = 0.46; // and beside a bar line
// vertical positions in em from the top of the line
const Y_HI = 0.5, Y_TOP = 0.66, Y_MID = 1.025, Y_BASE = 1.39, Y_U1 = 1.535, Y_U2 = 1.665, HEIGHT = 2.02;
// the line of words: one size on every page, and one distance below the digits' baseline (px of the SVG's own scale)
const LY_PX = 11.5, LY_DROP = 19;
const LY_SIZE = 0.68, Y_LY = 2.64, HEIGHT_LY = 2.82;
// bar lines are short ticks, the height of a digit
const BAR_Y1 = Y_TOP - 0.06, BAR_Y2 = Y_BASE + 0.06;

export function parse(src: string): Bar[] {
  const bars: Bar[] = [];
  let cur: Note[][] = [];
  for (const tok of src.split(/\s+/).filter(Boolean)) {
    if (tok === '|' || tok === '||') {
      bars.push([cur, tok]);
      cur = [];
    } else if (tok === '-') {
      cur.push([{ dash: true, lvl: 0 }]);
    } else {
      const beat: Note[] = [];
      let lvl = 0, i = 0;
      while (i < tok.length) {
        if (tok[i] === '_' || tok[i] === '=') {
          lvl = tok[i] === '_' ? 1 : 2;
          i += 1;
          continue;
        }
        NOTE.lastIndex = i;
        const m = NOTE.exec(tok);
        if (!m) throw new Error(`jianpu: cannot read ${JSON.stringify(tok)} in ${JSON.stringify(src)}`);
        const marks = m[3] ?? '';
        beat.push({ d: m[2], hi: marks.split("'").length - 1, lo: marks.split(',').length - 1, dot: !!m[4], open: !!m[1], close: !!m[5], lvl });
        i = NOTE.lastIndex;
      }
      cur.push(beat);
    }
  }
  if (cur.length) bars.push([cur, null]);
  return bars;
}

/** How many characters each bar of a phrase takes. */
export function slots(src: string): number[] {
  const out: number[] = [];
  let slur = false;
  for (const [bar] of parse(src)) {
    let k = 0;
    for (const beat of bar)
      for (const n of beat) {
        if (n.dash) continue;
        if (n.d !== '0' && !slur) k += 1;
        slur = (slur || !!n.open) && !n.close;
      }
    out.push(k);
  }
  return out;
}

export function bars(src: string): string[] {
  return src.split('|').map((b) => b.trim()).filter(Boolean);
}

/** The words that fall under bars `from` to `to` of a phrase. */
export function wordsFor(src: string, words: string, from: number, to: number): string {
  const sl = slots(src);
  const total = sl.reduce((a, b) => a + b, 0);
  const chars = [...words];
  if (total !== chars.length) throw new Error(`jianpu: ${chars.length} characters for ${total} sung notes in ${JSON.stringify(src)}`);
  const a = sl.slice(0, from).reduce((x, y) => x + y, 0);
  const b = sl.slice(0, to).reduce((x, y) => x + y, 0);
  return chars.slice(a, b).join('');
}

/** An inline SVG `width` px wide. `size` is the largest digit size; long lines shrink to fit. */
export function svg(src: string, opts: { width?: number; size?: number; words?: string; label?: string; cls?: string } = {}): string {
  const width = opts.width ?? 448;
  const words = opts.words ?? '';
  const music = parse(src);
  let natural = 0, nslots = 0, fixed = 0;
  for (const [bar] of music) {
    for (const beat of bar) for (const n of beat) natural += ADV[n.lvl] + (n.dot ? DOT_ADV : 0);
    nslots += bar.length - 1 + 2;
    fixed += (bar.length - 1) * GAP + 2 * PAD;
  }
  const size = Math.min(opts.size ?? 19, width / (natural + fixed + 0.12));
  const em = width / size;
  const extra = (em - 0.12 - natural - fixed) / nslots; // justify: spread what is left over every gap
  const gap = GAP + extra, pad = PAD + extra;
  const out: string[] = [];
  const chars = [...words.replace(/[ 　]/g, '')];
  let ci = 0;
  const lySize = LY_PX / size; // in em of the digits
  const yLy = Y_BASE + LY_DROP / size;
  const heightLy = yLy + (lySize * (HEIGHT_LY - Y_LY)) / LY_SIZE;
  const f = (v: number) => (v * size).toFixed(2);
  let x = 0;
  let slur: number | null = null;
  let hiUnder = false;

  for (const [bar, end] of music) {
    x += pad;
    bar.forEach((beat, bi) => {
      if (bi) x += gap;
      const runs2: [number, number][] = [];
      let first1: number | null = null, last1 = 0;
      for (const n of beat) {
        const adv = ADV[n.lvl];
        const cx = x + adv / 2;
        if (n.dash) {
          out.push(`<path d="M${f(cx - 0.24)} ${f(Y_MID)}H${f(cx + 0.24)}" stroke-width="${f(0.085)}"/>`);
        } else {
          if (words && n.d !== '0' && slur === null) {
            const ch = ci < chars.length ? chars[ci++] : '_';
            if (ch !== '_')
              out.push(`<text class="ly" x="${f(cx)}" y="${f(yLy)}" font-size="${f(lySize)}" stroke-width="${f((0.016 * lySize) / LY_SIZE)}">${ch}</text>`);
          }
          out.push(`<text x="${f(cx)}" y="${f(Y_BASE)}">${n.d}</text>`);
          for (let k = 0; k < (n.hi ?? 0); k++) out.push(`<circle cx="${f(cx)}" cy="${f(Y_HI - 0.2 * k)}" r="${f(0.072)}"/>`);
          const low = [Y_BASE + 0.19, Y_U1 + 0.15, Y_U2 + 0.15][n.lvl];
          for (let k = 0; k < (n.lo ?? 0); k++) out.push(`<circle cx="${f(cx)}" cy="${f(low + 0.2 * k)}" r="${f(0.072)}"/>`);
          if (n.dot) out.push(`<circle cx="${f(cx + 0.44)}" cy="${f(Y_MID + 0.02)}" r="${f(0.066)}"/>`);
          if (n.open) {
            slur = cx;
            hiUnder = false;
          }
          if (slur !== null && n.hi) hiUnder = true;
          if (n.close && slur !== null) {
            const ys = Y_TOP - (hiUnder ? 0.36 : 0.1);
            const rise = Math.min(0.34, 0.2 + (cx - slur) * 0.05);
            out.push(`<path d="M${f(slur)} ${f(ys)}Q${f((slur + cx) / 2)} ${f(ys - rise * 1.6)} ${f(cx)} ${f(ys)}" fill="none" stroke-width="${f(0.06)}"/>`);
            slur = null;
          }
        }
        const endX = x + adv + (n.dot ? DOT_ADV : 0);
        if (n.lvl >= 1) {
          if (first1 === null) first1 = x;
          last1 = endX;
        }
        if (n.lvl === 2) {
          const last = runs2[runs2.length - 1];
          if (last && Math.abs(last[1] - x) < 1e-6) last[1] = endX;
          else runs2.push([x, endX]);
        }
        x = endX;
      }
      if (first1 !== null) out.push(`<path d="M${f(first1 + 0.07)} ${f(Y_U1)}H${f(last1 - 0.07)}" stroke-width="${f(0.075)}"/>`);
      for (const [a, b] of runs2) out.push(`<path d="M${f(a + 0.07)} ${f(Y_U2)}H${f(b - 0.07)}" stroke-width="${f(0.075)}"/>`);
    });
    x += pad;
    if (end === '||')
      out.push(
        `<path d="M${f(x - 0.2)} ${f(BAR_Y1)}V${f(BAR_Y2)}" stroke-width="${f(0.06)}"/>` +
          `<path d="M${f(x + 0.03)} ${f(BAR_Y1)}V${f(BAR_Y2)}" stroke-width="${f(0.17)}"/>`,
      );
    else if (end) out.push(`<path d="M${f(x)} ${f(BAR_Y1)}V${f(BAR_Y2)}" stroke-width="${f(0.06)}"/>`);
  }
  const aria = opts.label ? `role="img" aria-label="${opts.label}"` : 'aria-hidden="true"';
  const h = ((words ? heightLy : HEIGHT) * size).toFixed(1);
  return (
    `<svg class="jps ${opts.cls ?? ''}${words ? ' ly' : ''}" viewBox="0 0 ${width} ${h}" ${aria}>` +
    `<g font-size="${size.toFixed(2)}" text-anchor="middle" fill="currentColor" stroke="currentColor" stroke-width="0">` +
    `${out.join('')}</g></svg>`
  );
}
