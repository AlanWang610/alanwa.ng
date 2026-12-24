// Turning the pages. Every link of the book is an ordinary link to an ordinary page and works without
// this file. With it, the page a link leads to is fetched, its leaves are put into the document, and
// the book turns to it: on a desk each leaf sweeps over about the fold (several in a riffle when the
// jump is long, and a page can be dragged across); on a phone the pages slide past in a row.
// Nothing here is a framework: it is the one script of the site.

type Meta = { title: string; here: string; views: string[]; m: string };
type Turn = { anims: Animation[]; TT: number; end: () => void };
type Place = { u: URL; m: Meta; id: string; open: boolean };

const D = document, H = D.documentElement;
const $ = <T extends HTMLElement = HTMLElement>(sel: string, el: ParentNode = D) => el.querySelector<T>(sel);
const dk = $('.px.dk')!, ph = $('.px.ph')!, box = $('.px-views', dk)!, mbox = $('.px-views', ph)!, strip = $('.strip', dk)!;
const still = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width:920px)');
// the running order: [view, address] for the desk's spreads and for the phone's pages
const ORDER: string[][] = JSON.parse(dk.dataset.book!), MORDER: string[][] = JSON.parse(ph.dataset.book!);

const metas: Record<string, Meta> = {}, dv: Record<string, HTMLElement> = {}, mv: Record<string, HTMLElement> = {};
const loads: Record<string, Promise<void>> = {};
let cur = '', mcur = '', drag: any = null;

// ── the pages of the book, as they arrive ──
function take(doc: Document, path: string) {
  const views = [...doc.querySelectorAll<HTMLElement>('.px.dk .px-view')], m = $('.px-mview', doc)!;
  for (const v of [...views, m]) {
    const set = v === m ? mv : dv, id = v.dataset.v!;
    if (set[id]) continue;
    if (doc !== D) {
      v.classList.remove('px-on');
      // a page that is not open yet does not fetch its pictures
      v.querySelectorAll('img').forEach((i) => i.closest('.cover') || (i.loading = 'lazy'));
      (v === m ? mbox : box).append(v);
    }
    set[id] = v;
  }
  metas[path] = { title: doc.title, here: $('.px.dk', doc)!.dataset.here!, views: views.map((v) => v.dataset.v!), m: m.dataset.v! };
}
const load = (path: string) =>
  (loads[path] ??= metas[path]
    ? Promise.resolve()
    : fetch(path).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => take(new DOMParser().parseFromString(t, 'text/html'), path)));
loads[location.pathname] = Promise.resolve();

/** Which views an address means. */
function where(u: URL): Place | undefined {
  const m = metas[u.pathname], h = u.hash.slice(1);
  if (!m) return;
  const home = u.pathname === '/';
  return { u, m, id: home ? (h === 'home' ? 'open' : 'cover') : m.views.includes(h) ? h : m.views[0], open: home && h === 'home' };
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
  mv[(mcur = id)].classList.add('px-on');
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
const LW = 520, PD = 2600;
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
// it opens or shuts. `linear` is for a drag: the pointer sets the angle.
function build(path: string[], fwd: boolean, linear?: boolean): Turn {
  const n = path.length - 1, sg = fwd ? -1 : 1, dur = linear ? 1000 : n === 1 ? 860 : 720, gap = n === 1 ? 0 : dur * 0.2, TT = (n - 1) * gap + dur;
  const anims: Animation[] = [], P = path.map(pages), tn = mk('tn'), book = mk('tn-book', tn);
  const A = (el: Element, prop: string, fn: (t: number) => string | number) => {
    const K = Math.max(2, Math.round(TT / 34)), kf: Keyframe[] = [];
    for (let k = 0; k <= K; k++) kf.push({ offset: k / K, [prop]: fn((k / K) * TT) });
    const an = el.animate(kf, { duration: TT, fill: 'both' });
    an.pause();
    anims.push(an);
  };
  const phi = (i: number, t: number) => 180 * (linear ? clamp((t - i * gap) / dur) : ez(clamp((t - i * gap) / dur)));
  const cos = (i: number, t: number) => Math.cos((phi(i, t) * Math.PI) / 180);
  const shade = (i: number) => (t: number) => (0.27 * Math.sin((phi(i, t) * Math.PI) / 180)).toFixed(3);
  const cast = (a: number) => (a <= 0 || a >= 90 ? 0 : Math.min(1, a / 14) * (1 - (0.6 * a) / 90)).toFixed(3);
  const ci = fwd ? (path[0] === 'cover' ? 0 : -1) : path[n] === 'cover' ? n - 1 : -1;
  const shL = mk('tn-shd l', book), shR = mk('tn-shd r', book), gut = mk('tn-gut', book);
  if (ci >= 0) {
    const shC = mk('tn-shd c', book);
    const lf = (t: number) => {
      const q = phi(ci, t) / 180;
      return fwd ? clamp((q - 0.6) / 0.3) : clamp(1 - q / 0.4);
    };
    A(book, 'transform', (t) => {
      const q = Math.min(1, phi(ci, t) / 90);
      return `translateX(${(-260 * (fwd ? 1 - q : q)).toFixed(2)}px)`;
    });
    for (const s of [shL, gut, shR]) A(s, 'opacity', lf);
    A(shC, 'opacity', (t) => 1 - lf(t));
  }
  const under = (pg: Element | null, x: number) => {
    if (pg) {
      const e = mk('tn-pg', book);
      e.style.left = x + 'px';
      copy(pg, e);
    }
  };
  under(fwd ? P[0].l : P[n].l, 0);
  under(fwd ? P[n].r : P[0].r, LW);
  for (let i = 0; i < n; i++) {
    // the side that shows first, and the side that shows once the leaf is over
    const pa = fwd ? P[i].r : P[i].l, pb = fwd ? P[i + 1].l : P[i + 1].r;
    const zA = 100 - 2 * i, zB = 200 + 2 * i;
    const cA = mk('tn-cast ' + (fwd ? 'r' : 'l'), book), cB = mk('tn-cast ' + (fwd ? 'l' : 'r'), book);
    cA.style.zIndex = zA - 1 + '';
    cB.style.zIndex = zB - 1 + '';
    A(cA, 'transform', (t) => `scaleX(${Math.max(0.001, cos(i, t) * 1.07).toFixed(4)})`);
    A(cA, 'opacity', (t) => cast(phi(i, t)));
    A(cB, 'transform', (t) => `scaleX(${Math.max(0.001, -cos(i, t) * 1.07).toFixed(4)})`);
    A(cB, 'opacity', (t) => cast(180 - phi(i, t)));
    const fa = mk('tn-f', book), fb = mk('tn-f', book);
    fa.style.cssText = `left:${fwd ? LW : 0}px;z-index:${zA};transform-origin:${fwd ? 0 : 100}% 50%`;
    fb.style.cssText = `left:${fwd ? 0 : LW}px;z-index:${zB};transform-origin:${fwd ? 100 : 0}% 50%`;
    copy(pa, fa);
    copy(pb, fb);
    A(fa, 'transform', (t) => `perspective(${PD}px) rotateY(${(sg * phi(i, t)).toFixed(3)}deg)`);
    A(fb, 'transform', (t) => `perspective(${PD}px) rotateY(${(sg * (phi(i, t) - 180)).toFixed(3)}deg)`);
    A(mk('tn-sh', fa), 'opacity', shade(i));
    A(mk('tn-sh', fb), 'opacity', shade(i));
  }
  mk('staple s1', book);
  mk('staple s2', book);
  tn.inert = true;
  box.append(tn);
  box.classList.add('tn-on');
  return {
    anims,
    TT,
    end() {
      anims.forEach((a) => a.cancel());
      tn.remove();
      box.classList.remove('tn-on');
    },
  };
}
/** Turns the leaves, and is done when they lie flat. */
const leaf = (path: string[], fwd: boolean) =>
  new Promise<void>((done) => {
    const t = build(path, fwd);
    // two frames for the copies to be painted before anything moves
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        t.anims.forEach((a) => a.play());
        Promise.all(t.anims.map((a) => a.finished)).then(() => (t.end(), done()));
      }),
    );
  });

// ── a phone: the pages between pass in a row ──
async function pan(path: string[], fwd: boolean, top: () => number) {
  const n = path.length - 1, sg = fwd ? 1 : -1, els = path.map((id) => mv[id]), TT = 340 + (n - 1) * 150, y = scrollY;
  const pos = (t: number) => n * (n > 1 ? ez(t / TT) : 1 - (1 - t / TT) ** 3);
  mbox.style.height = innerHeight + 'px';
  mbox.classList.add('pan');
  els.forEach((v) => v.classList.add('px-pan'));
  const land = top();
  els.forEach((v, k) => (v.style.top = -(k ? (k === n ? land : 0) : y) + 'px'));
  scrollTo(0, 0);
  const K = Math.max(2, Math.round(TT / 30));
  const anims = els.map((v, k) => {
    const kf: Keyframe[] = [];
    for (let q = 0; q <= K; q++) kf.push({ offset: q / K, transform: `translateX(${(sg * (k - pos((q / K) * TT)) * 100).toFixed(3)}%)` });
    return v.animate(kf, { duration: TT, fill: 'both' });
  });
  await Promise.all(anims.map((a) => a.finished));
  anims.forEach((a) => a.cancel());
  els.forEach((v) => (v.classList.remove('px-pan'), (v.style.top = '')));
  mbox.classList.remove('pan');
  mbox.style.height = '';
  scrollTo(0, land);
}
const stripTop = (id: string) => () => $('.strip', mv[id])!.offsetTop;

// ── going somewhere ──
/** Goes to a place, and is done when the pages lie still. `trail` is what the browser's history gets. */
async function go(t: Place, trail: Place[]) {
  const desk = wide.matches, move = !still.matches && !!box.animate;
  const from = cur, mfrom = mcur, a = posIn(ORDER, dv, from), b = posIn(ORDER, dv, t.id), ma = posIn(MORDER, mv, mfrom), mb = posIn(MORDER, mv, t.m.m);
  let moving: Promise<void> | undefined;
  if (desk && move && t.id !== from && a === a && b === b) {
    const path = await pathTo(ORDER, dv, from, t.id);
    show(t.id);
    moving = leaf(path, b > a);
  } else show(t.id);
  if (!desk && move && t.m.m !== mfrom && ma === ma && mb === mb) {
    const path = await pathTo(MORDER, mv, mfrom, t.m.m);
    mshow(t.m.m);
    moving = pan(path, mb > ma, t.open ? stripTop(t.m.m) : () => 0);
  } else {
    const same = t.m.m === mfrom;
    mshow(t.m.m);
    if (!desk) scrollTo({ top: t.open ? stripTop(t.m.m)() : 0, behavior: same && move ? 'smooth' : 'auto' });
  }
  for (const p of trail) {
    mark(p.m);
    history.pushState(0, '', p.u.pathname + p.u.hash);
  }
  mark(t.m);
  await moving;
}

// the corners of the view that is open, or of another
const corner = (fwd: boolean, id = wide.matches ? cur : mcur) =>
  (wide.matches ? $<HTMLAnchorElement>(fwd ? '.px-hot.next' : '.px-hot.prev', dv[id]) : $<HTMLAnchorElement>(fwd ? '.mflip a[rel=next]' : '.mflip a[rel=prev]', mv[id]))?.href;

// A page that is turning always comes down. What is asked for in the meantime waits: a step (an arrow, a corner,
// a swipe) behind the steps before it, and the steps that wait for each other in one direction turn as one riffle;
// a link instead of whatever was waiting, since it names where to end up.
type Ask = { fwd: boolean } | { href: string; push: boolean };
let asks: Ask[] = [], busy = false;
function step(fwd: boolean) {
  asks.push({ fwd });
  next();
}
function link(href: string, push = true) {
  asks = [{ href, push }];
  next();
}
async function next() {
  if (busy || drag) return;
  const a = asks.shift();
  if (!a) return;
  busy = true;
  const trail: Place[] = [], reach = async (href: string) => {
    const u = new URL(href, location.href);
    try {
      await load(u.pathname);
    } catch {
      // a page that does not come is left to the browser
      if (!trail.length) location.href = u.href;
      return;
    }
    trail.push(where(u)!);
    return trail.at(-1)!;
  };
  if ('fwd' in a) {
    const like = asks.findIndex((o) => !('fwd' in o) || o.fwd !== a.fwd), n = 1 + asks.splice(0, like < 0 ? asks.length : like).length;
    let id = wide.matches ? cur : mcur;
    for (let i = 0; i < n; i++) {
      // the first step from the cover opens the book (on a phone the cover and 序 are one page: it is the way down to 序)
      const h = a.fwd && (wide.matches ? id === 'cover' : !i && id === 'home' && scrollY < 200) ? '/#home' : corner(a.fwd, id);
      const t = h && (await reach(h));
      if (!t) break;
      id = wide.matches ? t.id : t.m.m;
    }
  } else await reach(a.href);
  try {
    if (trail.length) await go(trail.at(-1)!, 'push' in a && !a.push ? [] : trail);
  } finally {
    busy = false;
  }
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
    busy && a.matches('.px-hot,.mflip a') ? step(a.matches('.next,[rel=next]')) : link(a.href);
  } else if (t.closest('.page.cover')) link('/#home');
  // while a page turns, the view it turns to is hidden and cannot be pressed, but its corners are where they will be
  else if (busy && wide.matches) {
    const at = (q: string) => [...dv[cur].querySelectorAll(q)].some((c) => ((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)(c.getBoundingClientRect()));
    if (at('.px-hot.next,.page.cover')) step(true);
    else if (at('.px-hot.prev')) step(false);
  }
});
addEventListener('popstate', () => link(location.href, false));
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest?.('input,:popover-open')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    // a key held down turns one page after another, and stops when it is let go
    if (!e.repeat || !(busy || asks.length)) step(e.key === 'ArrowRight');
  }
});

// a sideways swipe on a phone
let sx: number | null = null, sy = 0;
ph.addEventListener('pointerdown', (e) => ((sx = e.clientX), (sy = e.clientY)));
ph.addEventListener('pointercancel', () => (sx = null));
ph.addEventListener('pointerup', (e) => {
  if (sx === null) return;
  const dx = e.clientX - sx, dy = e.clientY - sy;
  sx = null;
  if (Math.abs(dx) > 56 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0);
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
  const href = pg.matches('.cover') ? '/#home' : corner(fwd);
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
  d.turn.anims.forEach((a: Animation) => (a.currentTime = d.f * d.turn.TT));
  if (!over) return requestAnimationFrame(frame);
  d.turn.end();
  drag = null;
  delete H.dataset.drag;
  if (d.end) {
    mshow(d.c.t.m.m);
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
  if (e.button || drag || busy || still.matches || !box.animate) return;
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
  if (busy || Math.abs(dy) > Math.abs(dx) || c.fwd !== dx < 0) return;
  H.dataset.drag = '1';
  drag = { c, from: cur, f: 0, target: solve(c, e.clientX), follow: true, vx: 0, lx: e.clientX, lt: performance.now(), turn: build([cur, c.t.id], c.fwd, true) };
  show(c.t.id);
  frame();
});
addEventListener('pointerup', () => release(false));
addEventListener('pointercancel', () => release(true));
addEventListener('dragstart', (e) => (cand || drag) && e.preventDefault());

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
mcur = $('.px-mview', ph)!.dataset.v!;
// the address can name the book lying open, or a later spread of a chapter that has grown
const at = where(new URL(location.href))!.id;
if (at !== cur) show(at);
H.classList.remove('open');
// the neighbours are fetched when the browser is idle, the rest of the book when a hand nears the melody or a link
const near = () => [true, false].forEach((f) => corner(f) && load(new URL(corner(f)!).pathname).catch(() => {}));
const all = () => MORDER.forEach((o) => load(o[1]).catch(() => {}));
if (!(navigator as any).connection?.saveData) {
  (window.requestIdleCallback ?? setTimeout)(near);
  D.addEventListener('pointerover', (e) => (e.target as Element).closest('.strip,.cv-songs') && all());
  D.addEventListener('touchstart', all, { passive: true, once: true });
}
