// One ride for everybody: from the ground to the roof while a night passes behind the tower.
// Phones and tablets: one swipe is one chapter, which then plays itself; a new swipe takes over at once.
// Computers: scrolling drives the ride directly, and each chapter holds for a while (data-hold, in screen heights).
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, wide = matchMedia('(min-width:860px),(orientation:landscape) and (max-height:520px)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, soft = t => t * t * (3 - 2 * t), seg = (p, a, b) => clamp((p - a) / (b - a));
const root = document.documentElement, stops = $$('.stop'), LAST = stops.length - 1;

// ---------- chapters: words and names, fine without 3D ----------
let at = 0, stirred = () => {}, peek = () => {};
const swipes = matchMedia('(pointer:coarse)').matches; root.classList.toggle('swipes', swipes);
const nav = $('nav'), PLAY = stops.map(s => +s.dataset.play);   // PLAY: seconds a chapter needs to show everything
let goal = 0, pos = 0, vel = 0, q = 1, pace = 7;           // pos: where the lift is (0..5), q: how much of the chapter has played
const names = stops.map((s, i) => { const b = document.createElement('button'); b.textContent = s.dataset.n; b.onclick = () => go(i); nav.append(b); return b; });
const measure = () => root.style.setProperty('--mh', stops[at].offsetHeight + 58 + 'px');
function open_(s, v) { const m = s.querySelector('.more'), b = s.querySelector('.look'); if (!m) return; m.classList.toggle('open', v); b.setAttribute('aria-expanded', v); if (!v && s.id === 'projects') hush(); if (v || s === stops[at]) peek(v ? (s.id === 'projects' ? .125 : .05) : 0); }
function chapter(i) {
  stops.forEach((s, j) => { s.classList.toggle('on', j === i); s.classList.toggle('past', j < i); if (j !== i) open_(s, false); });
  at = i; peek(0); measure(); stirred(i);
}
const lis = $$('#kit li'), beats = stops.map(s => [...s.querySelectorAll('.beat')]);
function reveal(i, k) {                   // words and icons of chapter i, k: how much of it has played
  beats[i].forEach((b, n) => { const v = calm || k > (n + (swipes ? .15 : .35)) / beats[i].length * .85; if (v !== b.classList.contains('seen')) { b.classList.toggle('seen', v); if (v) setTimeout(() => stops[i].scrollTo({ top: 1e4, behavior: 'smooth' }), 300); } });
  if (stops[i].id === 'tools') lis.forEach((l, n) => l.classList.toggle('lit', calm || !window.gsap || k > .04 + n / lis.length * .8));
}
const bar = (i, k) => names.forEach((b, j) => { b.style.setProperty('--p', j < i ? 1 : j > i ? 0 : k.toFixed(3)); j === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
function show_() {
  const i = Math.abs(pos - goal) < .5 || Math.abs(pos - at) > .5 ? goal : at; if (i !== at) chapter(i);
  bar(goal, q); if (i === goal) reveal(i, q);
}
let last = 0, busy = false;
function run(t) {                         // a spring, so an interrupted ride bends instead of stopping
  let d = Math.min(.12, (t - last) / 1000 || .016); last = t;
  for (let n = 0; n < 8; n++) { const e = d / 8; vel += ((goal - pos) * pace * pace - 2 * pace * vel) * e; pos += vel * e; }
  const near = Math.abs(goal - pos); if (near < .0006 && Math.abs(vel) < .004) { pos = goal; vel = 0; }
  if (near < .4 && q < 1) q = Math.min(1, q + d / PLAY[goal]);
  show_(); if (pos !== goal || q < 1) requestAnimationFrame(run); else busy = false;
}
function go(i) {
  i = clamp(i, 0, LAST); if (!swipes) return glide(i); if (i === goal) return;
  const up = i > pos; goal = i; pace = 7 / (1 + .16 * Math.max(0, Math.abs(i - pos) - 1)); q = up && PLAY[i] && !calm ? 0 : 1;   // coming back down, a chapter is already complete
  stops[i].scrollTop = 0;
  if (calm) { pos = goal; vel = 0; return show_(); }
  if (!busy) { busy = true; last = performance.now(); requestAnimationFrame(run); }
}
// ---------- computers: the scroll position is the ride ----------
const road = $('#road'), HOLD = stops.map(s => +s.dataset.hold), MOVE = .88, from = []; let U = 1, glide = () => {};
function where() {                        // s: chapter number, q: how far through that chapter's hold
  if (swipes) return { s: pos, q };
  const v = clamp(scrollY / U, 0, from[LAST]); let i = LAST; while (i && from[i] > v + .001) i--;
  const d = v - from[i]; return d <= HOLD[i] || i === LAST ? { s: i, q: HOLD[i] ? clamp(d / HOLD[i]) : 1 } : { s: i + (d - HOLD[i]) / MOVE, q: 1 };
}
if (!swipes) {
  let y = 0; HOLD.forEach((h, i) => { from[i] = y; y += h + (i < LAST ? MOVE : 0); }); road.style.height = `calc(${(from[LAST] + 1) * 100}svh + 2px)`;
  const units = () => { U = (road.offsetHeight - 2) / (from[LAST] + 1); }; units(); addEventListener('resize', () => { const v = scrollY / U, w = U; units(); if (Math.abs(U - w) > 2) scrollTo(0, v * U); });
  let id_ = 0, gliding = false, idle, rest = 0, way = 1, y_ = 0;
  const sync = () => { const { s, q } = where(), i = Math.round(s), k = i > s ? 0 : q; goal = i; if (i !== at) chapter(i); bar(i, k); reveal(i, k); };
  glide = (i, first) => {                 // our own slow scroll, given up the moment the person scrolls; first: stop where the chapter begins
    i = clamp(i, 0, LAST); const y0 = scrollY, y1 = first ? from[i] * U + 2 : (from[i] + HOLD[i]) * U, ms = calm ? 0 : 700 + 600 * Math.sqrt(Math.abs(y1 - y0) / U), t0 = performance.now(), id = ++id_;
    if (!ms) return scrollTo(0, y1);
    gliding = true; const step = t => { if (id !== id_) return; const k = clamp((t - t0) / ms); scrollTo(0, lerp(y0, y1, k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)); k < 1 ? requestAnimationFrame(step) : gliding = false; }; requestAnimationFrame(step);
  };
  ['wheel', 'touchstart', 'keydown'].forEach(n => addEventListener(n, () => { id_++; gliding = false; }, { passive: true }));
  addEventListener('scroll', () => {      // never come to rest between two floors
    if (scrollY !== y_) way = Math.sign(scrollY - y_); y_ = scrollY; sync(); clearTimeout(idle); if (calm) return;
    idle = setTimeout(() => { if (gliding) return; const { s } = where(), f = s - Math.floor(s); if (f > .001) { const lo = Math.floor(s), up = way > 0 ? lo === rest || f > .3 : lo + 1 !== rest && f > .7; glide(lo + up, up); } else rest = s; }, 150);
  }, { passive: true });
  setTimeout(sync);
}
// a long call transcript, or words taller than a tiny screen, scroll by themselves first
const inside = (el, w) => { for (; el && el !== document.body; el = el.parentElement) if (/auto|scroll/.test(getComputedStyle(el).overflowY)) { const room = el.scrollHeight - el.clientHeight; if (w > 0 ? room - el.scrollTop > 14 : el.scrollTop > 14) return true; } return false; };
if (swipes) { // fingers: the ride starts while the finger is still moving; one swipe is always one chapter
  let f = null; const off = { passive: true };
  addEventListener('touchstart', e => { const t = e.touches[0]; f = e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY, t: performance.now(), dn: inside(e.target, 1), up: inside(e.target, -1) }; }, off);
  const swipe = (t, far) => { if (!f) return; const y = f.y - t.clientY, x = f.x - t.clientX; if (Math.abs(y) < far || Math.abs(y) < Math.abs(x) * 1.2) return; const w = Math.sign(y), own = w > 0 ? f.dn : f.up; f = null; if (!own) go(goal + w); };
  addEventListener('touchmove', e => { if (e.touches.length > 1) f = null; swipe(e.touches[0], 32); }, off);
  addEventListener('touchend', e => { if (f && performance.now() - f.t < 300) swipe(e.changedTouches[0], 14); f = null; }, off);
  addEventListener('touchcancel', () => { f = null; }, off);
}
if (swipes) { // a trackpad on a tablet: the tail a trackpad sends after a flick is not a second flick
  let t0 = -1e4, fired = -1e4, way = 0, low = 0, sum = 0, own = false;
  addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
    const t = performance.now(), d = e.deltaY * (e.deltaMode ? 33 : 1), a = Math.abs(d), w = Math.sign(d), fresh = t - t0 > 180 || w !== way; t0 = t; way = w;
    if (fresh) { sum = 0; low = 1e9; own = inside(e.target, w); }
    if (own) return;
    const again = !fresh && t - fired > 420 && a > 12 && (a > low * 1.8 || (a >= 90 && a >= low && t - fired > 650)); low = Math.min(low, a);
    if (fresh || sum >= 0) { sum += a; if (sum >= 18 && t - fired > 200) { sum = -1; fired = t; low = a; go(goal + w); } }
    else if (again) { fired = t; low = a; go(goal + w); }
  }, { passive: true });
}
if (swipes) addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return; const k = e.key, on = document.activeElement, act = on?.closest?.('button,a');
  const w = k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey && !act) ? 1 : k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey && !act) ? -1 : 0;
  if (w) { if (e.repeat || inside(on === document.body ? stops[at] : on, w)) return; e.preventDefault(); go(goal + w); } else if (k === 'Home') go(0); else if (k === 'End') go(LAST);
});
$$('.next').forEach(b => b.onclick = () => go(goal + 1)); $('#down').onclick = () => go(0);
$$('.look').forEach(b => b.onclick = () => open_(b.closest('.stop'), b.getAttribute('aria-expanded') !== 'true'));
{ const o = new ResizeObserver(measure); stops.forEach(s => o.observe(s)); }

// ---------- the call ----------
const call = [
  ['a', 'Willkommen bei Pitstop. You are welcome to speak English or your own language. Wie kann ich Ihnen helfen?'],
  ['c', 'I want to make an appointment. For oil change on next Tuesday.'],
  ['t', 'Checks the calendar: Tuesday, free at 08:00, 09:00, 11:00, 12:00, 15:00, 16:00'],
  ['a', 'For Tuesday, December fifteenth, I have eight o’clock, eleven o’clock, or three o’clock available.'],
  ['c', '3:00 would be nice.'], ['a', 'What is the make and model of your car?'], ['c', 'BMW X5'],
  ['a', 'To confirm, an oil change on Tuesday, December fifteenth, at three o’clock. Is that correct?'], ['c', 'Yes.'],
  ['t', 'Sends the request: pending'],
  ['a', 'Your request has been sent, and a colleague will call you to confirm the appointment.']];
const log = $('#log'), play = $('#play'), stat = $('#stat'), act = $('#act');
log.innerHTML = call.map(([k, t]) => `<li class="${k}">${t}</li>`).join('');
const state = { ring: 0, lift: 0 }; let S = null, timer, screenTo = () => {}, touch = () => {};
const buzz = p => { try { navigator.vibrate?.(p); } catch { } };
const show = end => { $('#ticket').hidden = !end; log.hidden = end; };   // transcript and request share one place
function ask() { show(true); stat.textContent = 'Waiting for you'; act.style.display = ''; screenTo('Pending'); liftTo(0); }
function liftTo(v) { if (window.gsap && !calm) gsap.to(state, { lift: v, duration: 1.6, ease: 'power2.inOut', onUpdate: touch, overwrite: 'auto' }); else { state.lift = v; touch(); } }
play.onclick = () => {
  clearTimeout(timer); const li = [...log.children];
  if (play.dataset.on) { li.forEach(l => l.hidden = false); state.ring = 0; delete play.dataset.on; play.textContent = 'Play again'; ask(); return; }
  play.dataset.on = 1; play.textContent = 'Skip to the end'; show(false); li.forEach(l => l.hidden = true); state.ring = 1; screenTo('Ringing'); liftTo(0); buzz([180, 90, 180]);
  let i = 0; const next = () => {
    state.ring = 0; if (i < li.length) { li[i].hidden = false; log.scrollTop = 1e5; const d = 650 + call[i][1].length * 16; i++; timer = setTimeout(next, d); }
    else { delete play.dataset.on; play.textContent = 'Play again'; ask(); buzz(60); }
  }; timer = setTimeout(next, 1300);
};
const decide = ok => { stat.textContent = ok ? 'Confirmed. The car goes up.' : 'Declined. The hour is free again.'; act.style.display = 'none'; screenTo(ok ? 'Confirmed' : 'Declined'); liftTo(ok ? 1 : 0); buzz(ok ? [30, 40, 60] : 30); };
$('#yes').onclick = () => decide(true); $('#no').onclick = () => decide(false);

function hush() { if (play.dataset.on) { clearTimeout(timer); delete play.dataset.on; play.textContent = 'Play the call'; state.ring = 0; [...log.children].forEach(l => l.hidden = false); } }

chapter(0); show_();

if (window.gsap) {
S = null; try { if (window.THREE) S = Scene3D; } catch (e) { console.warn(e); }
let R = null; try { if (S) R = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { console.warn('no WebGL', e); }

// One view per chapter. y, a, e: camera height, turn, tilt. w, h (mh on phones): world size that must fit.
// m, d: where the tower stands on phone and desktop. sun, hz: [phone, desktop].
const Y = l => S ? S.LEVEL[l] : 0, INK = '#141a2e', LV = ['B', 'G', '1', '2', '3', 'R'];
// The whole ride is one night: sunset at the ground, work after dark, sunrise on the roof.
const NIGHT = { fg: '#ffffff', inv: '#10162a', g: '#8fb6ff', n: 0, lit: 1, sunI: 1.5, sunC: '#9db8ff', hemI: 1.25, hemC: '#8fa6e0' };
const V = [
  { ...NIGHT, y: 4.6, w: 12.4, h: 22, mh: 41, a: .6, e: .42, m: [.48, .32], d: [.72, .52], x: 0, hz: [.5, .68], sky: '#131a33', mid: '#3a3660', glow: '#b0664f', far: '#2c2a4c', land: '#181b32', sun: [[.86, .35], [.52, .6]], sunO: 1, disc: '#ffb27a', moon: [[.2, .5], [.6, .5]], moonO: 0, stars: .35, sunI: 2.1, sunC: '#ffc3a0', hemI: 1.3 },
  { ...NIGHT, y: 1, w: 9.4, h: 14.6, mh: 12.8, a: .7, e: .5, m: [.44, .32], d: [.735, .54], x: .16, hz: [.42, .56], sky: '#0e1530', mid: '#232d58', glow: '#574a72', far: '#1f274c', land: '#141a33', sun: [[.86, .7], [.52, .9]], sunO: 0, disc: '#ff8a5c', moon: [[.2, .22], [.56, .24]], moonO: .8, stars: .7 },
  { ...NIGHT, y: 1.3 + Y('1'), w: 9.4, h: 12.8, a: .8, e: .48, m: [.44, .32], d: [.71, .52], x: .4, hz: [.42, .64], sky: '#0a1024', mid: '#152142', glow: '#283a69', far: '#172448', land: '#101830', sun: [[.5, .7], [.72, .95]], sunO: 0, disc: '#ff8a5c', moon: [[.42, .1], [.7, .13]], moonO: 1, stars: 1 },
  { ...NIGHT, y: 1.3 + Y('2'), w: 9.4, h: 12.8, a: .74, e: .44, m: [.44, .32], d: [.71, .52], x: .68, hz: [.42, .7], sky: '#080d1d', mid: '#101c38', glow: '#1d3459', far: '#132143', land: '#0d152a', sun: [[.2, .7], [.9, 1]], sunO: 0, disc: '#ff8a5c', moon: [[.74, .1], [.84, .12]], moonO: 1, stars: 1 },
  { ...NIGHT, y: 1.3 + Y('3'), w: 9.2, h: 12.8, a: .84, e: .46, m: [.44, .3], d: [.71, .52], x: .86, hz: [.42, .76], sky: '#0b1126', mid: '#1f2750', glow: '#6d4a68', far: '#242a54', land: '#151a34', sun: [[.84, .66], [.94, 1]], sunO: 0, disc: '#ff8a5c', moon: [[.92, .2], [.95, .24]], moonO: .7, stars: .8 },
  { y: 1.7 + Y('R'), w: 12.6, h: 18, a: .74, e: .4, m: [.47, .34], d: [.71, .54], x: 1, hz: [.5, .8], sky: '#7fa6d6', mid: '#e9c3b4', glow: '#ffdba6', far: '#b99fb4', land: '#ecd3bd', sun: [[.84, .38], [.93, .6]], sunO: 1, disc: '#fff1c4', moon: [[.95, .4], [.97, .5]], moonO: 0, stars: 0, g: '#2a4fc4', fg: '#10162a', inv: '#ffffff', n: 1, lit: .25, sunI: 2.8, sunC: '#ffe0bd', hemI: 1.9, hemC: '#e6ecff' }];
const P = Array(9).fill(0); let dirty = 3, desk = false;      // P: how much of each floor is built
let moved = true;                          // moved: something big changed place, so shadows must be drawn again
touch = () => { dirty = Math.max(dirty, 2); moved = true; };
const mix = (a, b, t) => { const o = {}; for (const k in b) { const x = a[k], y = b[k]; o[k] = k === 'fg' || k === 'inv' ? (t > .5 ? y : x) : typeof y === 'number' ? lerp(x, y, t) : Array.isArray(y) ? y.map((q, i) => Array.isArray(q) ? q.map((z, n) => lerp(x[i][n], z, t)) : lerp(x[i], q, t)) : x === y ? x : gsap.utils.interpolate(x, y, t); } return o; };
for (const v of V) v.mh ||= v.h;
const ride = { y: 0, up: 0 }, open = LV.map(() => 0), AWAY = 15; let now = V[0], c = 0, sway = 0, intro = null;
let inner = 0, tq = 0;                    // inner: smoothed progress inside a chapter, tq: how far the tools have unwound
const room = { up: 0 }; peek = v => gsap.to(room, { up: v, duration: calm ? .01 : 1, ease: 'power3.out', overwrite: true, onUpdate: touch });
const num = f => f(now), col = k => now[k];
function place(v) {                       // v: 0..5
  c = v; const i = Math.min(LAST - 1, Math.floor(v)), f = v - i; now = f <= 0 ? V[i] : f >= 1 ? V[i + 1] : mix(V[i], V[i + 1], f);
  const lift = [0, 0, Y('1'), Y('2'), Y('3'), Y('R')]; ride.y = lerp(lift[i], lift[i + 1], f) + .02;
  // leaving the ground the tower opens, top floor first; after that each floor comes back down as you reach it
  for (let j = 2; j <= 5; j++) open[j] = AWAY * (v < 1 ? soft(seg(v, (5 - j) * .07, .7 + (5 - j) * .07)) : 1 - soft(seg(v, j - 1 + .04, j - .06)));
  touch();
}


// ---------- the tower puts itself up once, when the page opens ----------
const lv = LV, slot = [2, 3, 4, 5, 6, 8]; let toys = [];
if (R) {
  const pop = (tl, g, at, d = .16) => tl.fromTo(g.scale, { x: .001, y: .001, z: .001 }, { x: 1, y: 1, z: 1, duration: d, ease: 'back.out(1.15)' }, at);
  const grow = (tl, g, at, d) => tl.fromTo(g.scale, { y: .001 }, { y: 1, duration: d, ease: 'power2.out' }, at);
  intro = gsap.timeline({ onUpdate: touch });
  lv.forEach((l, i) => { const tl = gsap.timeline(), p = S.parts[l]; intro.add(tl, 1.1 + i * .42);
    tl.fromTo(P, { [slot[i]]: 0 }, { [slot[i]]: 1, duration: 1, ease: 'none' }, 0);
    if (l === 'B') { tl.fromTo(p.earth.position, { y: -11 }, { y: 0, duration: .3, ease: 'power2.out' }, .02); pop(tl, p.earth, .02, .06); grow(tl, p.raft, .34, .1); grow(tl, p.cols, .42, .2); }
    else if (l !== 'R') { grow(tl, p.cols, .4, .16); grow(tl, p.wallZ, .48, .16); grow(tl, p.wallX, .54, .16); }
    const base = ['earth', 'raft', 'cols', 'wallZ', 'wallX', 'slab', 'car'], items = Object.keys(p).filter(k => !base.includes(k)); toys.push(...items.map(k => p[k]));
    items.forEach((k, j) => pop(tl, p[k], (l === '3' ? .42 : .62) + j * (l === '3' ? .04 : .26 / items.length)));
  });
  toys.push(S.parts[3].car); if (calm) { tq = 1; helix(0); } S.dims.userData.o = 0; const pen = { t: 0 };
  for (const k of lv) S.ghosts[k].draw = 0;
  intro.to(pen, { t: 1, duration: 1.2, ease: 'power1.inOut', onUpdate: () => { lv.forEach((k, i) => S.ghosts[k].draw = seg(pen.t, i * .1, i * .1 + .5)); S.dims.userData.o = seg(pen.t, .6, 1); } }, 0);
  intro.to(ride, { up: 1, duration: .8, ease: 'power2.out' }, 3.5);
  intro.timeScale(1.5); if (calm) intro.progress(1);
}

// ---------- render ----------
const orbit = { a: 0, mx: 0, my: 0, tx: 0, ty: 0 }, hz = $('#hz'), svg = $('#hz svg'), sun = $('#sun'), stars = $('#stars'), moon = $('#moon'), seen = {}, slabKeys = { G: 3, 1: 4, 2: 5, 3: 6, R: 8 };
let vw = 0, vh = 0, dpr = 1, svgW = 0;
function size() {
  const c = $('#gl'); vw = c.clientWidth; vh = c.clientHeight; desk = wide.matches; dpr = Math.min(devicePixelRatio || 1, desk ? 2 : 2, slow ? 1.25 : 9);
  svgW = svg.getBoundingClientRect().width;
  if (R) { R.setPixelRatio(dpr); R.setSize(vw, vh, false); } touch();
}
let slow = false, ft = 0, fn = 0;
if (R) { R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; const s = devicePixelRatio > 1 && innerWidth < 860 ? 1024 : 2048; S.sun.shadow.mapSize.set(s, s); }
size(); new ResizeObserver(size).observe($('#gl'));

const hook = R && new THREE.Vector3(), rest = R && new THREE.Vector3(), from = R && new THREE.Vector3(), t1 = R && new THREE.Vector3();
const cs = root.style; let cSky = '';
function crane() {
  const L = S.LEVEL, order = [[2, 0], [3, L.G], [4, L[1]], [5, L[2]], [6, L[3]], [8, L.R]]; let h = 0, load = 0;
  // mast climbs with the building
  for (const [i, y] of order) if (P[i] > 0) h = lerp(h, y + 9.2, ease(seg(P[i], i === 2 ? .15 : 0, i === 2 ? .7 : .2)));
  rest.set(4.6, 0, 3.4); let ry = 0; for (const [i, y] of order) if (P[i] > 0) ry = lerp(ry, y + 6.6, ease(seg(P[i], 0, .3))); rest.y = Math.min(ry, h - .8); hook.copy(rest);
  for (const k of ['G', '1', '2', '3', 'R']) {
    const p = P[slabKeys[k]], g = S.parts[k].slab, y = L[k], t = ease(seg(p, .06, .4));
    g.visible = p > .03; from.set(5.2, y + 6.4, 3); t1.set(0, y, 0);
    g.position.set(lerp(from.x, 0, ease(seg(p, .06, .28))), lerp(from.y, y, t), lerp(from.z, 0, ease(seg(p, .06, .28)))); g.rotation.y = lerp(.5, 0, ease(seg(p, .06, .3)));
    g.scale.setScalar(Math.max(.001, seg(p, .02, .07)));
    if (p > .02 && p < .43) { hook.set(g.position.x, g.position.y + 2.05, g.position.z); load = 1; }
    else if (p >= .43 && p < .6) { t1.set(0, y + 2.05, 0); hook.lerpVectors(t1, rest, ease(seg(p, .43, .6))); }
  }
  { // the car flies in to the top floor
    const p = P[6], c = S.parts[3].car, y = L[3], a = ease(seg(p, .5, .7)), b = ease(seg(p, .68, .84)), d = ease(seg(p, .84, .97));
    c.visible = p > .48; const x = lerp(5.6, .35, b), z = lerp(3.4, .25, b), yy = lerp(lerp(y - 9, y + 3.2, a), y + .12, d);
    c.position.set(x, yy + state.lift * 1.15, z); c.rotation.y = lerp(1.1, 0, b) + Math.sin(a * 9) * .12 * (1 - b); if (!c.userData.hop) c.scale.setScalar(1);
    if (p > .48 && p < .98) { hook.set(x, yy + 3, z); load = .42; } else if (p >= .98) { hook.lerpVectors(t1.set(.35, y + 4.4, .25), rest, ease(seg(P[8], 0, .3))); }
    S.parts[3].arms.position.y = y + state.lift * 1.15;
  }
  h = Math.max(h, 0); S.setCrane(h, hook, load);
}
const cA = R && new THREE.Color();
{ // stars, scattered once
  const k = document.createElement('canvas'), x = k.getContext('2d'); k.width = 1200; k.height = 700; let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 230; i++) { x.globalAlpha = .2 + rnd() * .7; x.fillStyle = i % 9 ? '#fff' : '#ffd9b0'; x.beginPath(); x.arc(rnd() * 1200, rnd() ** 1.4 * 700, .5 + rnd() ** 4 * 1.3, 0, 7); x.fill(); } stars.style.backgroundImage = `url(${k.toDataURL()})`; }
// The tools arrive as a turning double helix. Scrolling unwinds it: tile by tile they light up, fly out and lock into a wall.
function helix(time) {
  const n = S.tiles.length, spin = time * .55, turn = a => Math.atan2(Math.sin(a), Math.cos(a));
  S.tiles.forEach((g, i) => {
    const k = seg(tq, .03 + i / n * .66, .03 + i / n * .66 + .22), m = soft(k), arc = Math.sin(Math.PI * k), a = Math.floor(i / 2) * .5 + (i % 2) * Math.PI + spin, [x, y] = g.userData.at;
    g.position.set(lerp(Math.sin(a) * 1.28, x, m), lerp((i / (n - 1) - .5) * 2.35, y + Math.sin(time * 1.2 + i * .5) * .018, m) + arc * .3, lerp(Math.cos(a) * 1.28, 0, m) + arc * 1.1);
    g.rotation.y = lerp(turn(a), 0, m) + arc * 2.2; g.material.color.setScalar(lerp(.5, 1, m) + arc * .8);
  });
}
const back = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 1.9 * (t - 1) ** 3 + .9 * (t - 1) ** 2; let blink = 0, seed = 0, built = 0;
function render(time) {
  built = R ? seg(P[8], 0, 1) : 0;
  const g = i => desk ? i[1] : i[0];
  // sky, sun, moon, stars, skyline
  for (const k of ['sky', 'mid', 'glow', 'far', 'land', 'fg', 'inv']) if (seen[k] !== now[k]) cs.setProperty('--' + k, seen[k] = now[k]);
  const s = g(now.sun); sun.style.transform = `translate3d(${(s[0] * vw).toFixed(1)}px,${(s[1] * vh).toFixed(1)}px,0) translate(-50%,-50%)`; sun.style.background = now.disc; sun.style.opacity = now.sunO; sun.style.boxShadow = `0 0 110px 34px color-mix(in srgb,${now.disc} 45%,transparent)`;
  const mo = g(now.moon); moon.style.transform = `translate3d(${(mo[0] * vw).toFixed(1)}px,${(mo[1] * vh).toFixed(1)}px,0) translate(-50%,-50%)`; moon.style.opacity = now.moonO; stars.style.opacity = now.stars;
  hz.style.transform = `translate3d(0,${(g(now.hz) * vh).toFixed(1)}px,0)`; svg.style.transform = `translate3d(${(-now.x * (svgW - vw)).toFixed(1)}px,0,0)`;
  if (!R) return;
  const T = S.T;
  crane();
  // blueprint lines: full before, gone after the floor is built, faint behind the big words
  const lvl = { B: 2, G: 3, 1: 4, 2: 5, 3: 6, R: 8 }; cA.set(col('g'));
  for (const k in S.ghosts) { const q = S.ghosts[k], o = k === 'N' ? num(v => v.n) * .95 : clamp(q.base * (1 - seg(P[lvl[k]], .3, .62)));
    q.mat.opacity = o; q.mat.color.copy(cA); q.line.visible = o > .01; q.line.geometry.setDrawRange(0, Math.floor((k === 'N' ? num(v => v.n) : q.draw) * q.n / 2) * 2); }
  const dO = (S.dims.userData.o || 0) * (1 - clamp(P[2] * 2)); S.dims.visible = dO > .01;
  S.sun.intensity = now.sunI; S.sun.color.set(now.sunC); S.hemi.intensity = now.hemI; S.hemi.color.set(now.hemC); S.M.room.emissiveIntensity = now.lit * lerp(.62, .32, clamp(c));
  for (const q of S.glows) q.material.opacity = q.userData.o * (.12 + .88 * now.lit);
  const inside = c < .02 ? .35 : 1; S.lamp.position.set(1.2, ride.y + 2.5, 1.1); S.lamp.intensity = 19 * now.lit * inside * built; S.cool.position.set(.6, ride.y + 1.7, -1.2); S.cool.intensity = 9 * now.lit * inside * built;
  // hide what has not been built
  for (const l in S.parts) for (const k in S.parts[l]) if (k !== 'slab' && k !== 'car') { const o = S.parts[l][k]; o.visible = o.scale.y > .002; } S.parts.R.slab.visible = P[8] > .03;
  LV.forEach((l, i) => { const g = S.storeys[l]; g.position.y = open[i]; g.rotation.y = open[i] / AWAY * .5; g.visible = open[i] < AWAY - .1; });
  S.rails.visible = ride.up > .01; S.rails.scale.y = Math.max(.01, ride.up); S.cabin.visible = ride.up > .95; S.cabin.position.y = ride.y;
  // small life
  if (!calm) { if (S.parts.G.arm.visible && S.storeys.G.visible) S.arm.userData.run(time); S.flows.forEach(f => f.run(time));
    if (S.storeys[2].visible) helix(time);
    if (c > 3) S.speak(time, play.dataset.on ? 1.15 : .45); if (c < 1.6 && (blink -= 1) < 0) { blink = 14; S.leds.userData.draw(S.led(++seed)); } }
  S.parts[3].phone.rotation.x = state.ring && !calm ? Math.sin(time * 46) * .09 * (Math.sin(time * 5) > -.3) : 0;
  // camera
  const y = num(v => v.y), W = Math.max(num(v => v.w), num(v => !desk && v.mh || v.h) * vw / vh), H = W * vh / vw, a = num(v => v.a) + sway + (inner - .5) * .16 + orbit.a + orbit.mx * .1, e = num(v => v.e) + orbit.my * .05, cx = num(v => g2(v, 0)), cy = num(v => g2(v, 1)) - (desk ? 0 : room.up), cam = S.cam;
  cam.left = -cx * W; cam.right = (1 - cx) * W; cam.top = cy * H; cam.bottom = -(1 - cy) * H; cam.updateProjectionMatrix();
  cam.position.set(Math.sin(a) * Math.cos(e) * 50, y + Math.sin(e) * 50, Math.cos(a) * Math.cos(e) * 50); cam.lookAt(0, y, 0);
  if (S.dims.visible) S.dims.children.forEach(d => { d.material.opacity = dO; if (d.userData.face) d.quaternion.copy(cam.quaternion); });
  S.sun.position.set(9, y + 18, 6.5); S.sun.target.position.set(0, y - 1, 0);
  R.shadowMap.needsUpdate = moved || (desk && at === 1); moved = false; R.render(S.scene, cam);
}
const g2 = (v, i) => (desk ? v.d : v.m)[i];

// draw only when something moved; a phone at rest costs no battery
let was = 0, odd = false;
gsap.ticker.add((time, dt) => {
  { const { s, q } = where(), f = s - Math.floor(s), e = 1 - Math.exp(-Math.min(dt, 60) / 200), o = inner + tq, a = swipes || !f ? q : 1 - f,
      t = !swipes ? (s < 3 ? 0 : s > 3 ? 1 : q) : pos < 2.6 ? 0 : pos > 3.02 || goal > 3 ? 1 : goal === 3 ? q : tq;
    inner += (a - inner) * (calm ? 1 : e); tq += (t - tq) * (calm ? 1 : e); if (Math.abs(inner + tq - o) > .0002) touch(); }
  const { s } = where(), n = Math.floor(s), to = swipes ? pos : n + soft(seg(s - n, .04, .96)), gap = to - c;   // a swipe already moves like a spring; a scroll is smoothed here
  if (Math.abs(gap) > .0004 || (gap && swipes)) { if (intro?.isActive() && to > .02) intro.timeScale(7); place(swipes || calm ? to : c + gap * (1 - Math.exp(-Math.min(dt, 60) / 150))); }
  if (Math.abs(orbit.tx - orbit.mx) + Math.abs(orbit.ty - orbit.my) > .002) { orbit.mx += (orbit.tx - orbit.mx) * .05; orbit.my += (orbit.ty - orbit.my) * .05; dirty = Math.max(dirty, 1); }
  // life in the rooms: every frame on a computer, every second frame on a phone, none on a struggling device
  if (R && !calm && !document.hidden && (!slow || state.ring || play.dataset.on) && (desk || (odd = !odd))) { sway = desk ? Math.sin(time * .3) * .035 : 0; dirty = Math.max(dirty, 1); }
  if (!dirty) { was = 0; return; } dirty--; render(time);
  if (was && !slow) { ft += dt; if (++fn >= 50) { if (ft / fn > 26) { slow = true; if (R) { S.sun.shadow.mapSize.set(512, 512); S.sun.shadow.map?.dispose(); S.sun.shadow.map = null; } size(); } ft = fn = 0; } } was = 1;
});

// ---------- hands on the model ----------
if (R) {
  screenTo = st => { S.screen.userData.draw(S.drawScreen(st)); touch(); }; document.fonts?.ready.then(() => screenTo('Pending'));
  
    const c = $('#gl'); let d = null; const ray = new THREE.Raycaster(), v = new THREE.Vector2();
  c.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, a: orbit.a, t: performance.now() }; gsap.killTweensOf(orbit, 'a'); });
  addEventListener('pointermove', e => { if (d) { orbit.a = clamp(d.a - (e.clientX - d.x) * .006, -.7, .7); touch(); } else if (e.pointerType === 'mouse' && !calm) { orbit.tx = -(e.clientX / innerWidth * 2 - 1); orbit.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  const up = e => { if (!d) return; const tap = Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && performance.now() - d.t < 400 && e.type === 'pointerup'; d = null;
    gsap.to(orbit, { a: 0, duration: calm ? .01 : 1.3, ease: 'elastic.out(1,.55)', onUpdate: touch });
    if (tap && !calm) { v.set(e.clientX / vw * 2 - 1, 1 - e.clientY / vh * 2); ray.setFromCamera(v, S.cam); const h = ray.intersectObjects(toys.filter(t => t.visible), true).find(x => x.object.isMesh); if (h) hop(h.object); } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  function hop(o) { while (o && !toys.includes(o)) o = o.parent; if (!o || o.userData.hop) return; o.userData.hop = 1; buzz(15); const k = o.children[0].parent, ch = k.children, b = ch.map(x => x.position.y);
    const w = { y: 0 }; gsap.to(w, { y: .55, duration: .2, ease: 'power2.out', yoyo: true, repeat: 1, onUpdate: () => { ch.forEach((x, i) => x.position.y = b[i] + w.y); touch(); }, onComplete: () => { ch.forEach((x, i) => x.position.y = b[i]); o.userData.hop = 0; touch(); } });
     }
  // the big screen in the work room turns its pages
  const pages = ['model', 'tree', 'agent']; let page = 0, turn;
  const paint = k => { const o = { a: 0 }, m = S.plans.mesh.userData; gsap.to(o, { a: 1, duration: .8, ease: 'sine.inOut', onUpdate: () => m.draw((x, w, h) => { x.globalAlpha = o.a >= 1 ? 1 : o.a * .5 + .02; S.plans[k](x, w, h); }) }); };
  stirred = i => { clearInterval(turn); if (!calm && i === 2) turn = setInterval(() => paint(pages[++page % 3]), 3600); };
}
place(pos); stirred(at);
}
}
