// Turning the pages. Every link of the book is an ordinary link to an ordinary page and works without
// this file. With it, the page a link leads to is fetched, its leaves are put into the document, and
// the book turns to it: on a desk each leaf sweeps over about the fold (several in a riffle when the
// jump is long, and a page can be dragged across); on a phone the pages lie in a row and slide past, by a tap
// or under the finger.
// Nothing here is a framework: it is the one script of the site.

type Meta = { title: string; here: string; views: string[]; m: string };
type Turn = { anims: Animation[]; fwd: boolean; dur: number; add: (path: string[]) => void; start: (at: number) => void; end: () => void };
type Place = { u: URL; m: Meta; id: string; mid: string }; // an address, and the views it is on a desk and on a phone

const D = document, H = D.documentElement;
const $ = <T extends HTMLElement = HTMLElement>(sel: string, el: ParentNode = D) => el.querySelector<T>(sel);
const dk = $('.px.dk')!, ph = $('.px.ph')!, box = $('.px-views', dk)!, mbox = $('.px-views', ph)!, strip = $('.strip', dk)!;
const still = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width:920px),(min-width:700px) and (hover:hover) and (pointer:fine)'); // as in book.css
// the running order: [view, address] for the desk's spreads and for the phone's pages
const ORDER: string[][] = JSON.parse(dk.dataset.book!), MORDER: string[][] = JSON.parse(ph.dataset.book!);

const metas: Record<string, Meta> = {}, dv: Record<string, HTMLElement> = {}, mv: Record<string, HTMLElement> = {};
const loads: Record<string, Promise<void>> = {};
let cur = '', mcur = '', drag: any = null;

// ── the pages of the book, as they arrive ──
function take(doc: Document, path: string) {
  const views = [...doc.querySelectorAll<HTMLElement>('.px.dk .px-view')], mviews = [...doc.querySelectorAll<HTMLElement>('.px-mview')];
  for (const v of [...views, ...mviews]) {
    const phone = mviews.includes(v), set = phone ? mv : dv, id = v.dataset.v!;
    if (set[id]) continue;
    if (doc !== D) {
      v.classList.remove('px-on');
      // a page that is not open yet does not fetch its pictures, and the form that is not shown (a desk's or a phone's) has none until it is
      v.querySelectorAll('img').forEach((i) => {
        i.loading = 'lazy';
        if (phone !== wide.matches || !i.srcset) return;
        const { src, srcset } = i;
        i.removeAttribute('src');
        i.removeAttribute('srcset');
        wide.addEventListener('change', () => ((i.srcset = srcset), (i.src = src)), { once: true });
      });
      (phone ? mbox : box).append(v);
    }
    set[id] = v;
  }
  // the enlarged photographs lie outside the views
  if (doc !== D) D.body.append(...doc.querySelectorAll('.plate-full'));
  metas[path] = { title: doc.title, here: $('.px.dk', doc)!.dataset.here!, views: views.map((v) => v.dataset.v!), m: mviews[0].dataset.v! };
}
const load = (path: string) =>
  (loads[path] ??= metas[path]
    ? Promise.resolve()
    : fetch(path).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => take(new DOMParser().parseFromString(t, 'text/html'), path)));
loads[location.pathname] = Promise.resolve();
const thrifty = (navigator as any).connection?.saveData, all = () => thrifty || MORDER.forEach((o) => load(o[1].split('#')[0]).catch(() => {}));

/** Which views an address means. */
function where(u: URL): Place | undefined {
  const m = metas[u.pathname], h = u.hash.slice(1);
  if (!m) return;
  if (u.pathname === '/') return h === 'home' ? { u, m, id: 'open', mid: 'home' } : { u, m, id: 'cover', mid: 'cover' };
  return { u, m, id: m.views.includes(h) ? h : m.views[0], mid: m.m };
}
const posIn = (order: string[][], set: Record<string, HTMLElement>, id: string): number => {
  const i = order.findIndex((o) => o[0] === id), off = set[id]?.dataset.off;
  return i >= 0 ? i : off ? posIn(order, set, off) + 0.5 : NaN;
};
/** Every view from one to another, in the order the leaves lie; the ones between are fetched if need be. */
async function pathTo(order: string[][], set: Record<string, HTMLElement>, from: string, to: string) {
  const a = posIn(order, set, from), b = posIn(order, set, to);
  const mid = order.filter((_, q) => (b > a ? q > a && q < b : q < a && q > b));
  if (b < a) mid.reverse();
  const wait = Promise.all(mid.map((o) => load(new URL(o[1], location.href).pathname)));
  const ok = await Promise.race([wait.then(() => 1, () => 0), new Promise<number>((r) => setTimeout(r, 500, 0))]);
  return ok && mid.every((o) => set[o[0]]) ? [from, ...mid.map((o) => o[0]), to] : [from, to];
}

function show(id: string) {
  dv[cur]?.classList.remove('px-on');
  dv[(cur = id)].classList.add('px-on');
  dk.dataset.at = id;
}
function mshow(id: string) {
  mv[mcur]?.classList.remove('px-on');
  const v = mv[(mcur = id)];
  v.classList.remove('px-pan', 'px-tuck');
  v.classList.add('px-on');
  v.inert = false;
}
function mark(m: Meta) {
  D.title = m.title;
  strip.querySelectorAll<HTMLElement>('a.jm').forEach((a) => {
    const on = a.dataset.k === m.here;
    a.classList.toggle('here', on);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
}

// ── a desk: real leaves ──
const LW = 520, PD = 2600, GAP = 144; // the leaf's width and how far off the eye is, in px; from one leaf's lifting to the next one's, in ms
const ez = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t ** 0.9);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mk = (cls: string, par?: Element) => {
  const e = D.createElement('div');
  e.className = cls;
  par?.append(e);
  return e;
};
const copy = (pg: Element | null, par: Element) => pg && par.append(pg.cloneNode(true));
const pages = (id: string) => ({ l: $('.page.verso', dv[id]), r: $('.page.recto,.page.cover', dv[id]) });

// The two pages that stay lie underneath; every leaf between the old view and the new one is there with a
// face on either side, and turns through 180° about the fold in one sweep. A lifted leaf throws a shadow on
// the side it leaves and on the side it comes down on. The cover is a leaf too, and the book moves over as
// it opens or shuts. More leaves can be added while the first are in the air: all of them take the same time,
// and none lifts sooner than GAP after the one before it. `linear` is for a drag: the pointer sets the angle.
function build(path: string[], fwd: boolean, linear?: boolean): Turn {
  const sg = fwd ? -1 : 1, dur = linear ? 1000 : path.length === 2 ? 860 : 720;
  const anims: Animation[] = [], tn = mk('tn'), book = mk('tn-book', tn);
  const now = () => D.timeline.currentTime as number, born = now();
  // the leaves so far; when the last of them lifts, counted from the first; when the first did; the page they uncover
  let n = 0, at = -GAP, t0: number | undefined, bed: HTMLElement | undefined;
  // what a leaf moves, by its own angle in degrees
  const A = (el: Element, prop: string, fn: (a: number) => string | number) => {
    const K = Math.round(dur / 34), kf: Keyframe[] = [];
    for (let k = 0; k <= K; k++) kf.push({ offset: k / K, [prop]: fn(180 * (linear ? k / K : ez(k / K))) });
    const an = el.animate(kf, { duration: dur, delay: at, fill: 'both' });
    t0 === undefined ? an.pause() : (an.startTime = t0);
    anims.push(an);
  };
  const cos = (a: number) => Math.cos((a * Math.PI) / 180);
  const shade = (a: number) => (0.27 * Math.sin((a * Math.PI) / 180)).toFixed(3);
  const cast = (a: number) => (a <= 0 || a >= 90 ? 0 : Math.min(1, a / 14) * (1 - (0.6 * a) / 90)).toFixed(3);
  const shL = mk('tn-shd l', book), shR = mk('tn-shd r', book), gut = mk('tn-gut', book);
  const under = (pg: Element | null, x: number) => {
    if (!pg) return;
    const e = mk('tn-pg', book);
    e.style.left = x + 'px';
    copy(pg, e);
    return e;
  };
  const cover = () => {
    const shC = mk('tn-shd c', book), lf = (a: number) => (fwd ? clamp((a / 180 - 0.6) / 0.3) : clamp(1 - a / 72));
    A(book, 'transform', (a) => {
      const q = Math.min(1, a / 90);
      return `translateX(${(-260 * (fwd ? 1 - q : q)).toFixed(2)}px)`;
    });
    for (const s of [shL, gut, shR]) A(s, 'opacity', lf);
    A(shC, 'opacity', (a) => 1 - lf(a));
  };
  const add = (path: string[]) => {
    const P = path.map(pages), z = P.length - 1;
    // the page uncovered so far is the face of the first leaf that is added
    bed?.remove();
    bed = under(fwd ? P[z].r : P[z].l, fwd ? LW : 0);
    for (let i = 0; i < z; i++, n++) {
      // one asked for later than that takes as long to lift as the first did, so that steady taps turn steadily
      at = Math.max(at + GAP, t0 === undefined ? 0 : now() - born);
      if (path[fwd ? i : i + 1] === 'cover') cover();
      // the side that shows first, and the side that shows once the leaf is over
      const pa = fwd ? P[i].r : P[i].l, pb = fwd ? P[i + 1].l : P[i + 1].r;
      const zA = 100 - 2 * n, zB = 200 + 2 * n;
      const cA = mk('tn-cast ' + (fwd ? 'r' : 'l'), book), cB = mk('tn-cast ' + (fwd ? 'l' : 'r'), book);
      cA.style.zIndex = zA - 1 + '';
      cB.style.zIndex = zB - 1 + '';
      A(cA, 'transform', (a) => `scaleX(${Math.max(0.001, cos(a) * 1.07).toFixed(4)})`);
      A(cA, 'opacity', cast);
      A(cB, 'transform', (a) => `scaleX(${Math.max(0.001, -cos(a) * 1.07).toFixed(4)})`);
      A(cB, 'opacity', (a) => cast(180 - a));
      const fa = mk('tn-f', book), fb = mk('tn-f', book);
      fa.style.cssText = `left:${fwd ? LW : 0}px;z-index:${zA};transform-origin:${fwd ? 0 : 100}% 50%`;
      fb.style.cssText = `left:${fwd ? 0 : LW}px;z-index:${zB};transform-origin:${fwd ? 100 : 0}% 50%`;
      copy(pa, fa);
      copy(pb, fb);
      A(fa, 'transform', (a) => `perspective(${PD}px) rotateY(${(sg * a).toFixed(3)}deg)`);
      A(fb, 'transform', (a) => `perspective(${PD}px) rotateY(${(sg * (a - 180)).toFixed(3)}deg)`);
      A(mk('tn-sh', fa), 'opacity', shade);
      A(mk('tn-sh', fb), 'opacity', shade);
    }
  };
  const first = pages(path[0]);
  under(fwd ? first.l : first.r, fwd ? 0 : LW);
  add(path);
  mk('staple s1', book);
  mk('staple s2', book);
  tn.inert = true;
  box.append(tn);
  box.classList.add('tn-on');
  return {
    anims,
    fwd,
    dur,
    add,
    start(at) {
      t0 = at;
      for (const a of anims) a.startTime ??= at;
    },
    end() {
      anims.forEach((a) => a.cancel());
      tn.remove();
      box.classList.remove('tn-on');
    },
  };
}
let turn: Turn | undefined;
/** Turns the leaves, or adds them to the ones that are turning the same way. */
async function leaf(path: string[], fwd: boolean) {
  if (turn) return turn.add(path);
  const t = (turn = build(path, fwd));
  // two frames for the copies to be painted before anything moves
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  t.anims.forEach((a) => a.play());
  t.start((await t.anims[0].ready).startTime as number);
  for (let n = 0; n < t.anims.length; ) {
    n = t.anims.length;
    await Promise.all(t.anims.map((a) => a.finished));
  }
  t.end();
  turn = undefined;
  next();
}

// ── a phone: the pages lie in a row ──
const laid: Record<string, number> = {}; // the pages beside the open one, and how far down each is scrolled
const level = () => Object.entries(laid).forEach(([id, y]) => (mv[id].style.top = scrollY - y + 'px'));
/** Lays a page in the row, scrolled down by `y`. It is moved into its place beside the open one by a transform. */
function lay(id: string, y = 0) {
  mbox.classList.add('pan');
  mv[id].classList.add('px-pan');
  mv[id].classList.remove('px-tuck');
  laid[id] = y;
  level();
}
// on the way back the browser scrolls the open page to where it was: the others stay where they are
addEventListener('scroll', level);
/** Leaves the open page alone in its place, with the two next to it underneath if they are there. */
function alone() {
  const ids = [beside(1)?.mid, beside(-1)?.mid];
  for (const [id, v] of Object.entries(mv)) {
    delete laid[id];
    v.style.top = v.style.transform = '';
    if (v.classList.contains('px-pan') && ids.includes(id)) tuck(id);
    else v.classList.remove('px-pan', 'px-tuck');
  }
}
// The two pages next to the open one lie underneath it, laid out and drawn, where they are not seen. A page that is
// drawn only when the finger moves keeps the finger waiting (a tenth of a second and more on a slow phone).
const beside = (k: number) => ((to) => (to ? where(new URL(to, location.href)) : undefined))(corner(k > 0));
function tuck(id: string) {
  mbox.classList.add('pan');
  mv[id].classList.add('px-pan', 'px-tuck');
  mv[id].inert = true;
}
const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 1000 }) : setTimeout(f, 120));
let soon = false;
/** Puts them there, one at a time, when there is nothing else to do. */
function ready() {
  const lacking = () => [1, -1].map(beside).find((t) => t && !mv[t.mid].classList.contains('px-pan'));
  if (soon || wide.matches || thrifty || !lacking()) return;
  soon = true;
  idle(() => {
    soon = false;
    const t = lacking();
    if (hand || glide || busy || !t) return; // asked again when that is over
    tuck(t.mid);
    ready();
  });
}
/** The page that was open, scrolled down by `y`, goes, and the last of the path comes, past the ones between. */
async function pan(path: string[], fwd: boolean, y: number) {
  const n = path.length - 1, sg = fwd ? 1 : -1, TT = 340 + (n - 1) * 150;
  const pos = (t: number) => n * (n > 1 ? ez(t / TT) : 1 - (1 - t / TT) ** 3);
  scrollTo(0, 0);
  path.forEach((id, k) => k < n && lay(id, k ? 0 : y));
  const K = Math.max(2, Math.round(TT / 30));
  const anims = path.map((id, k) => {
    const kf: Keyframe[] = [];
    for (let q = 0; q <= K; q++) kf.push({ offset: q / K, transform: `translateX(${(sg * (k - pos((q / K) * TT)) * 100).toFixed(3)}%)` });
    return mv[id].animate(kf, { duration: TT, fill: 'both' });
  });
  await Promise.all(anims.map((a) => a.finished));
  anims.forEach((a) => a.cancel());
  alone();
}

// ── going somewhere ──
/** The leaves (on a phone, the pages) from the view that is open to a place, and which way they go. */
async function way(t: Place) {
  const [order, set, from, to] = wide.matches ? [ORDER, dv, cur, t.id] : [MORDER, mv, mcur, t.mid];
  const a = posIn(order, set, from), b = posIn(order, set, to);
  if (still.matches || !box.animate || from === to || a !== a || b !== b) return;
  return { path: await pathTo(order, set, from, to), fwd: b > a };
}
/** Opens a place, without moving anything. */
function arrive(t: Place, push: boolean) {
  $(':popover-open')?.hidePopover();
  show(t.id);
  mshow(t.mid);
  mark(t.m);
  if (push) history.pushState(0, '', t.u.pathname + t.u.hash);
}
/** Goes to a place. On a phone it is done when the pages lie still; on a desk the leaves are on their way. */
async function go(t: Place, w: Awaited<ReturnType<typeof way>>, push: boolean) {
  const desk = wide.matches, same = t.mid === mcur, y = scrollY;
  arrive(t, push);
  if (w) await (desk ? void leaf(w.path, w.fwd) : pan(w.path, w.fwd, y));
  else if (!desk) scrollTo({ top: 0, behavior: same && !still.matches ? 'smooth' : 'auto' });
}

// where the corners of the view that is open lead
const corner = (fwd: boolean) =>
  (wide.matches ? cur : mcur) === 'cover'
    ? fwd ? '/#home' : undefined
    : (wide.matches ? $<HTMLAnchorElement>(fwd ? '.px-hot.next' : '.px-hot.prev', dv[cur]) : $<HTMLAnchorElement>(fwd ? '.mflip a[rel=next]' : '.mflip a[rel=prev]', mv[mcur]))?.href;

// A page that is turning always comes down. What is asked for in the meantime (a step is an arrow or a corner)
// joins it when it goes the same way, and otherwise waits until the leaves lie flat. A step waits behind the
// steps before it; a link takes the place of whatever was waiting, since it names where to end up. `seen` is for
// a way back that the browser has already shown (a swipe from the edge of the screen).
type Ask = { fwd: boolean } | { href: string; push: boolean; seen?: boolean };
let asks: Ask[] = [], busy = false;
function step(fwd: boolean) {
  asks.push({ fwd });
  next();
}
function link(href: string, push = true, seen = false) {
  asks = [{ href, push, seen }];
  next();
}
async function next() {
  const a = asks[0];
  if (!a && wide.matches && !thrifty) near(); // for a hand that takes the next page at once
  if (busy || drag || hand?.on || glide || !a) return;
  busy = true;
  try {
    const h = 'fwd' in a ? corner(a.fwd) : a.href;
    const u = h && new URL(h, location.href);
    // a step is often one of several: the pages after it are fetched along with it
    if ('fwd' in a && wide.matches) all();
    // a page that does not come is left to the browser
    const t = u ? await load(u.pathname).then(() => where(u), () => void (location.href = u.href)) : undefined;
    const w = t && !('seen' in a && a.seen) ? await way(t) : undefined;
    if (asks[0] === a) {
      if (turn && t && t.id !== cur && turn.fwd !== w?.fwd) return; // the last leaf to come down asks again
      asks.shift();
      if (t) await go(t, w, !('push' in a) || a.push);
    }
  } finally {
    busy = false;
  }
  ready();
  next();
}

let ate = false;
D.addEventListener('click', (e) => {
  const t = e.target as Element, a = t.closest<HTMLAnchorElement>('a[href]');
  if (ate) return e.preventDefault();
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a) {
    if (a.origin !== location.origin || a.target) return;
    e.preventDefault();
    // a corner pressed again before its page has lifted is another step, not the same one
    (busy || turn || glide) && a.matches('.px-hot,.mflip a') ? step(a.matches('.next,[rel=next]')) : link(a.href);
  } else if ((wide.matches || (e as PointerEvent).pointerType === 'mouse') && t.closest('.page.cover')) link('/#home'); // a finger swipes it open, or taps its link
  // while a page turns, the view it turns to is hidden and cannot be pressed, but its corners are where they will be
  else if ((busy || turn) && wide.matches) {
    const at = (q: string) => [...dv[cur].querySelectorAll(q)].some((c) => ((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)(c.getBoundingClientRect()));
    if (at('.px-hot.next,.page.cover')) step(true);
    else if (at('.px-hot.prev')) step(false);
  }
});
addEventListener('popstate', (e) => link(location.href, false, (e as any).hasUAVisualTransition));
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest?.('input') || $(':popover-open')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    // a key held down turns one page after another, and stops when it is let go
    if (!e.repeat || !(busy || turn || asks.length)) step(e.key === 'ArrowRight');
  }
});

// ── a phone: the finger carries the page ──
// A page moves with the finger, and the one beside it in the row comes along. Let go past three tenths of the way,
// or flicked, it goes on to the next at the speed it had; otherwise it comes back. It can be caught on its way, and
// flicked on from there. Past the first and the last page there is nothing, and the page gives only a little.
// `at` is where the finger was, and when, from a tenth of a second ago until now.
type Hand = { id: number; x: number; y: number; o: number; on: boolean; moved: boolean; at: number[][] };
const been = (h: Hand, e: PointerEvent) => {
  h.at.push([e.clientX, e.timeStamp]); // when it happened: a busy phone hears of it late, and of several moves as one
  while (h.at.length > 2 && e.timeStamp - h.at[1][1] >= 100) h.at.shift();
};
let hand: Hand | undefined, glide: Animation[] | undefined;
let off = 0; // how far the open page is from its place, in px
let row: Record<number, Place> = {}; // the pages beside it: -1 is the one before, 1 the one after
const each = (fn: (id: string, x: number) => void) => (fn(mcur, 0), Object.entries(row).forEach(([k, t]) => fn(t.mid, +k * mbox.clientWidth)));
function put(o: number) {
  off = o;
  each((id, x) => (mv[id].style.transform = `translateX(${x + o}px)`));
}
function grab(h: Hand) {
  h.on = true;
  mbox.classList.add('pan', 'held');
  // a page that a swipe has just left is still there; the others are where the corners lead
  for (const k of [-1, 1]) {
    const t = beside(k);
    if (!row[k] && t) lay((row[k] = t).mid);
  }
}
// A page that is let go starts to move at once; that it is now the open one is seen to when it is on its way.
let due: (() => void) | undefined;
function done() {
  const f = due;
  due = undefined;
  f?.();
}
/** The open page goes to its place, or, with `k`, the one on that side of it does, starting at `v` px per ms. */
function settle(v: number, k = 0) {
  const to = -k * mbox.clientWidth, far = to - off;
  const dur = still.matches || !far ? 0 : Math.max(160, Math.min(280, (2.84 * Math.abs(far)) / Math.max(v * Math.sign(far), 0.01)));
  const all: Animation[] = (glide = []);
  each((id, x) => all.push(mv[id].animate([x + off, x + to].map((x) => ({ transform: `translateX(${x}px)` })), { duration: dur, easing: 'cubic-bezier(.215,.61,.355,1)', fill: 'both' })));
  Promise.all(all.map((a) => a.finished)).then(
    () => {
      done();
      all.forEach((a) => a.cancel());
      glide = undefined;
      off = 0;
      row = {};
      alone();
      ready();
      next();
    },
    () => {}, // caught
  );
}
ph.addEventListener('pointerdown', (e) => {
  if (hand || e.button || !e.isPrimary || (visualViewport?.scale ?? 1) > 1.05 || (e.target as Element).closest('input')) return;
  const h = (hand = { id: e.pointerId, x: e.clientX, y: e.clientY, o: 0, on: false, moved: false, at: [[e.clientX, e.timeStamp]] });
  if (!glide) return;
  done();
  off = h.o = new DOMMatrix(getComputedStyle(mv[mcur]).transform).m41;
  glide.forEach((a) => a.cancel());
  glide = undefined;
  grab(h);
  put(off);
});
addEventListener('pointermove', (e) => {
  const h = hand;
  if (!h || e.pointerId !== h.id) return;
  been(h, e);
  let dx = e.clientX - h.x;
  if (!h.on) {
    const ax = Math.abs(dx), ay = Math.abs(e.clientY - h.y);
    if (ax < 8 && ay < 12) return;
    // Up or down is the browser's, to scroll with. A thumb goes across in an arc, so a slanting way is still across,
    // and more so on a page with nothing to scroll.
    if (ax < ay * (H.scrollHeight > innerHeight + 1 ? 0.75 : 0.4)) return void (hand = undefined);
    if (busy) return;
    if (e.pointerType === 'mouse') H.dataset.drag = '1';
    // the page is under the finger at once, but for the few px that told a swipe from a tap
    h.x += Math.sign(dx) * Math.min(8, ax);
    dx = e.clientX - h.x;
    h.moved = true;
    grab(h);
  }
  const w = mbox.clientWidth, o = h.o + dx;
  h.moved ||= Math.abs(dx) > 8;
  put(row[o > 0 ? -1 : 1] ? Math.max(-w, Math.min(w, o)) : (o * w) / (2 * w + 2.5 * Math.abs(o)));
});
// a slanting swipe that has been taken for one is not the browser's to scroll with any more
ph.addEventListener('touchmove', (e) => hand?.on && e.cancelable && e.preventDefault(), { passive: false });
function drop(e: PointerEvent, cancel: boolean) {
  const h = hand;
  if (!h || e.pointerId !== h.id) return;
  hand = undefined;
  const dx = e.clientX - h.x;
  if (!h.on) return void (!cancel && busy && Math.abs(dx) > 56 && step(dx < 0)); // pages were still passing: it comes after them
  mbox.classList.remove('held');
  delete H.dataset.drag;
  if (h.moved) {
    ate = true;
    setTimeout(() => (ate = false));
  }
  // its speed since a tenth of a second ago, in px per ms: none if it was held still before it was lifted
  been(h, e);
  const [a, b] = [h.at[0], h.at[h.at.length - 1]];
  const w = mbox.clientWidth, v = (b[0] - a[0]) / Math.max(1, b[1] - a[1]), flick = Math.abs(v) > 0.2;
  // which page it goes to: a flick counts from the open one, and one against the way the finger went takes the page back
  const k = cancel || !h.moved ? 0 : flick ? (v * dx > 0 ? -Math.sign(v) : 0) : Math.abs(off) > w * 0.3 ? -Math.sign(off) : 0, t = row[k];
  if (!t && k && corner(k > 0)) asks.push({ fwd: k > 0 }); // the page has not come yet: it is gone to as by a tap
  settle(v, t && k);
  if (!t) return;
  due = () => {
    H.classList.add('swiped'); // the cover's hint has been taken
    const left = { ...where(new URL(location.href))!, mid: mcur }, y = scrollY, ys = { ...laid }, was = Object.entries(row);
    alone();
    arrive(t, true);
    scrollTo(0, 0);
    row = { [-k]: left };
    lay(left.mid, y);
    // one that was still on its way out goes on
    for (const [i, p] of was) if (+i === -k) lay((row[-2 * k] = p).mid, ys[p.mid]);
    put(off + k * w);
  };
  const all = glide!;
  all[0].ready.then(async () => {
    if (glide !== all) return;
    done();
    // then the page after that one is made ready, for a flick that follows at once
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    const n = beside(k);
    if (glide === all && !thrifty && n && !mv[n.mid].classList.contains('px-pan')) tuck(n.mid);
  }, () => {}); // caught
}
for (const n of ['pointerup', 'pointercancel'] as const)
  addEventListener(n, (e) => {
    drop(e, n === 'pointercancel');
    ready();
  });

// ── a desk: dragging a page across ──
// Pressing the outer edge of a page, or a bottom corner, and moving starts the same turn as a click, held.
// The pointer sets how far through it is; letting go finishes the turn or lays the page back down.
const EDGE = 72;
let cand: any = null;
function zone(e: PointerEvent) {
  const pg = (e.target as Element).closest?.('.px-view.px-on .page');
  if (!pg || (e.target as Element).closest('.ghostpage')) return null;
  const r = pg.getBoundingClientRect(), k = r.width / LW, x = (e.clientX - r.left) / k, y = (r.bottom - e.clientY) / k;
  const right = pg.matches('.recto,.cover'), left = pg.matches('.verso');
  const fwd = right && (x > LW - EDGE || (y < 64 && x > LW - 176)), back = left && (x < EDGE || (y < 64 && x < 176));
  if (!fwd && !back) return null;
  const href = corner(fwd);
  const t = href && where(new URL(href, location.href));
  if (!t || !dv[t.id]) return null;
  const b = box.getBoundingClientRect(), mid = b.left + b.width / 2, fold = right ? r.left : r.right;
  return { fwd, t, k, fold, shift: (t.id === 'cover' ? mid - (LW * k) / 2 : mid) - fold, r: Math.max(60, right ? x : LW - x), x0: e.clientX, y0: e.clientY };
}
// how far the turn has gone (0 to 1) when the point that was taken sits under the pointer
function solve(c: any, px: number) {
  const s = c.fwd ? 1 : -1, r = c.r;
  // opening or closing the book moves the fold as well: it gets there by the time the leaf stands upright
  const g = (th: number) => (s * (px - c.fold - c.shift * Math.min(1, (2 * th) / Math.PI))) / c.k - (r * Math.cos(th) * PD) / (PD - r * Math.sin(th));
  if (g(0) >= 0) return 0;
  if (g(Math.PI) <= 0) return 1;
  let lo = 2 * Math.atan(r / PD), hi = Math.PI;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    g(m) < 0 ? (lo = m) : (hi = m);
  }
  return (lo + hi) / 2 / Math.PI;
}
function frame() {
  const d = drag;
  if (!d) return;
  let over = false;
  if (d.follow) d.f += (d.target - d.f) * 0.34;
  else {
    const t = Math.min(1, (performance.now() - d.t0) / d.dur);
    d.f = d.f0 + (d.end - d.f0) * (1 - (1 - t) ** 3);
    over = t >= 1;
  }
  d.turn.anims.forEach((a: Animation) => (a.currentTime = d.f * d.turn.dur));
  if (!over) return requestAnimationFrame(frame);
  d.turn.end();
  drag = null;
  delete H.dataset.drag;
  if (d.end) {
    mshow(d.c.t.mid);
    mark(d.c.t.m);
    history.pushState(0, '', d.c.t.u.pathname + d.c.t.u.hash);
  } else show(d.from); // laid back down
  next();
}
function release(cancel: boolean) {
  cand = null;
  const d = drag;
  if (!d || !d.follow) return;
  ate = true;
  setTimeout(() => (ate = false));
  const v = performance.now() - d.lt > 90 ? 0 : d.vx * (d.c.fwd ? -1 : 1); // px per ms, towards the turn
  d.follow = false;
  d.f0 = d.f;
  d.end = !cancel && (v > 0.45 || (v > -0.45 && d.target >= 0.5)) ? 1 : 0; // past the middle, or flicked across
  d.t0 = performance.now();
  d.dur = 170 + 360 * Math.abs(d.end - d.f);
}
dk.addEventListener('pointerdown', (e) => {
  if (e.button || !e.isPrimary || H.matches('.big') || drag || busy || turn || still.matches || !box.animate) return;
  cand = zone(e);
  if (cand && e.pointerType === 'mouse') e.preventDefault(); // no text selection from the handle
});
dk.addEventListener('pointermove', (e) => {
  if (drag || cand) return;
  const z = zone(e);
  z ? (dk.dataset.edge = z.fwd ? 'fwd' : 'back') : delete dk.dataset.edge;
});
dk.addEventListener('pointerleave', () => delete dk.dataset.edge);
addEventListener('pointermove', (e) => {
  const d = drag, c = cand;
  if (d?.follow) {
    const now = performance.now();
    d.vx = d.vx * 0.5 + (0.5 * (e.clientX - d.lx)) / Math.max(1, now - d.lt);
    d.lx = e.clientX;
    d.lt = now;
    d.target = solve(d.c, e.clientX);
    return;
  }
  if (!c || d) return;
  const dx = e.clientX - c.x0, dy = e.clientY - c.y0;
  if (Math.abs(dx) < 6) return;
  cand = null;
  if (busy || turn || Math.abs(dy) > Math.abs(dx) || c.fwd !== dx < 0) return;
  H.dataset.drag = '1';
  drag = { c, from: cur, f: 0, target: solve(c, e.clientX), follow: true, vx: 0, lx: e.clientX, lt: performance.now(), turn: build([cur, c.t.id], c.fwd, true) };
  show(c.t.id);
  frame();
});
addEventListener('pointerup', () => release(false));
addEventListener('pointercancel', () => release(true));
addEventListener('dragstart', (e) => (cand || drag || hand) && e.preventDefault());

// ── two fingers enlarge the page, which is the browser's to do ──
// The finger that was carrying a page lets go of it, and a page that is enlarged is moved about, not turned.
addEventListener('pointerdown', (e) => {
  if (!e.isPrimary && (hand || cand || drag)) dispatchEvent(new PointerEvent('pointercancel', { pointerId: hand?.id, clientX: hand?.at[0][0] }));
}, true);
// While two are down the page is drawn plainly (.pinch in pages.css), until they have been up for a moment; whether one
// finger moves it about is settled when they lift, so that nothing else is worked out on the way.
let two = false, plain: ReturnType<typeof setTimeout> | undefined;
const size = () => two || H.classList.toggle('big', (visualViewport?.scale ?? 1) > 1.05);
visualViewport?.addEventListener('resize', size);
addEventListener('touchstart', (e) => {
  clearTimeout(plain);
  if (e.touches.length < 2) return;
  two = true;
  H.classList.add('pinch');
}, { passive: true });
for (const t of ['touchend', 'touchcancel'] as const)
  addEventListener(t, (e) => {
    if (e.touches.length || !H.matches('.pinch')) return;
    two = false;
    size();
    plain = setTimeout(() => H.classList.remove('pinch'), 500);
  }, { passive: true });

// ── an enlarged photograph ──
// Until its file has come it is the picture on the page, enlarged. If the file never comes, it stays that.
D.addEventListener('beforetoggle', (e) => {
  const print = e.target as HTMLElement, big = $<HTMLImageElement>('img', print), small = $<HTMLImageElement>(`[popovertarget=${print.id}] img`, wide.matches ? dk : ph);
  if (!big || !small?.currentSrc) return;
  big.style.background = `url("${small.currentSrc}") 0 0/100% 100%`;
  big.onerror = () => {
    big.onerror = null;
    big.src = small.currentSrc;
  };
}, true);

// ── the contact card: the address is kept enciphered, and the right word is its key (as on the site before) ──
D.addEventListener('submit', async (e) => {
  const form = (e.target as Element).closest<HTMLFormElement>('form.blank');
  if (!form) return;
  e.preventDefault();
  const input = $<HTMLInputElement>('input', form)!, status = form.nextElementSibling!, guess = input.value.trim().toLowerCase();
  if (!guess) return;
  const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  try {
    const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(guess)), { name: 'AES-GCM' }, false, ['decrypt']);
    const email = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(form.dataset.iv!) }, key, bytes(form.dataset.ct!)));
    const link = D.createElement('a');
    link.href = `mailto:${email}`;
    link.textContent = email;
    status.replaceChildren(link);
    form.remove();
  } catch {
    status.textContent = form.dataset.no!;
    input.select();
  }
});

// ── start ──
take(D, location.pathname);
cur = $('.px-view.px-on', dk)!.dataset.v!;
mcur = $('.px-mview.px-on', ph)!.dataset.v!;
// the address can name the book lying open, or a later spread of a chapter that has grown
const at = where(new URL(location.href))!;
if (at.id !== cur) show(at.id);
if (at.mid !== mcur) mshow(at.mid);
H.classList.remove('open');
// the neighbours are fetched when the browser is idle, the rest of the book at the first step or when a hand nears the melody or a link
const near = () =>
  [true, false].forEach((f) => {
    const to = corner(f), u = to && new URL(to, location.href);
    // the cover's picture is fetched as well, so that the book does not shut on a blank one
    if (u) load(u.pathname).then(() => where(u)?.id === 'cover' && $('img', dv.cover)!.removeAttribute('loading'), () => {});
  });
// on a phone, where there is no melody, the nearest first and then one after another, and none unpacked under a moving finger
async function fill() {
  const here = posIn(MORDER, mv, mcur), far = (o: string[]) => Math.abs(MORDER.indexOf(o) - here);
  for (const o of [...MORDER].sort((a, b) => far(a) - far(b))) {
    do await new Promise<void>(idle);
    while (hand || glide || busy);
    await load(o[1].split('#')[0]).catch(() => {});
    ready();
  }
}
if (!thrifty) {
  wide.matches ? idle(near) : fill();
  D.addEventListener('pointerover', (e) => (e.target as Element).closest('.strip') && all());
}
