// The building. Every object is boxes and cylinders merged into one mesh plus one set of edge lines,
// so the whole scene stays under ~150 draw calls on a phone.
// scene.js only builds things; page.js decides when they move.
const Scene3D = (() => {
  const T = THREE, F = 3.2, W = 6, D = 5;           // floor height, building width (x) and depth (z)
  const LEVEL = { B: -F, G: 0, 1: F, 2: 2 * F, 3: 3 * F, R: 4 * F };
  // graphite and pale metal; the only strong colours are the crane and whatever is lit
  const C = { con: '#7d879c', con2: '#5f6980', steel: '#8e99b0', white: '#e4e9f3', ink: '#161c2b', dark: '#262f43', wall: '#39445e', red: '#ff5a2c', lamp: '#ffc987',
    blue: '#3f7cff', sky: '#8fc4ff', car: '#c5cedd', soil: '#3a4257', soil2: '#2d3549', rock: '#232a3b' };

  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-5, 5, 5, -5, 1, 120);
  const sun = new T.DirectionalLight('#fff', 2.3), hemi = new T.HemisphereLight('#ffffff', '#b9b4c8', 1.7);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
  sun.shadow.normalBias = .04;
  scene.add(sun, sun.target, hemi);

  const M = {
    solid: new T.MeshLambertMaterial({ vertexColors: true }),
    room: new T.MeshLambertMaterial({ vertexColors: true, emissive: '#ffdcae', emissiveIntensity: 0 }),
    lit: new T.MeshBasicMaterial({ vertexColors: true }),
    ink: new T.LineBasicMaterial({ color: '#b9c8ea', transparent: true, opacity: .34 }),
  };
  // lamps at night: glow in the object's own colour instead of a flat tint
  M.room.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n totalEmissiveRadiance *= vColor;'); };
  const ghosts = {};                                 // per level: blueprint lines, fade once that level is built
  const parts = {}, storeys = {};                    // storeys: one group per level, so floors above can slide away

  class Kit {
    constructor() { this.p = []; this.n = []; this.c = []; this.e = []; }
    add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, edges = true) {
      const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1));
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m), c = new T.Color(color), k = g.attributes.position.count;
      for (const v of g.attributes.position.array) this.p.push(v);
      for (const v of g.attributes.normal.array) this.n.push(v);
      for (let i = 0; i < k; i++) this.c.push(c.r, c.g, c.b);
      if (edges) for (const v of new T.EdgesGeometry(geo, 28).applyMatrix4(m).attributes.position.array) this.e.push(v);
      return this;
    }
    box(w, h, d, color, x = 0, y = 0, z = 0, edges = true) { return this.add(new T.BoxGeometry(w, h, d), color, x, y + h / 2, z, 0, 0, 0, edges); }
    cyl(r, h, color, x = 0, y = 0, z = 0, r2 = r, seg = 14) { return this.add(new T.CylinderGeometry(r2, r, h, seg), color, x, y + h / 2, z); }
    build(mat = M.solid, shadow = true) {
      const g = new T.Group(), b = new T.BufferGeometry();
      b.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      b.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      b.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      const mesh = new T.Mesh(b, mat); mesh.castShadow = shadow; mesh.receiveShadow = shadow;
      const lb = new T.BufferGeometry(); lb.setAttribute('position', new T.Float32BufferAttribute(this.e, 3));
      g.add(mesh, new T.LineSegments(lb, M.ink)); g.userData.edges = this.e;
      return g;
    }
  }
  const kit = f => { const k = new Kit(); f(k); return k; };

  // put(level, name, group, position) registers a part and copies its edges into that level's blueprint
  function put(lv, name, g, x = 0, y = 0, z = 0, ghost = true) {
    g.position.set(x, LEVEL[lv] + y, z); g.userData.y = LEVEL[lv] + y;
    if (!storeys[lv]) scene.add(storeys[lv] = new T.Group()); storeys[lv].add(g); (parts[lv] ||= {})[name] = g;
    if (ghost && g.userData.edges) {
      const e = g.userData.edges, a = (ghosts[lv] ||= { pts: [] }).pts;
      for (let i = 0; i < e.length; i += 3) a.push(e[i] + x, e[i + 1] + LEVEL[lv] + y, e[i + 2] + z);
    }
    return g;
  }
  function panel(w, h, px, draw, lit = true) {        // flat picture: screens, plans, blackboard
    const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w);
    const g = c.getContext('2d'), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), lit ? new T.MeshBasicMaterial({ map: t }) : new T.MeshLambertMaterial({ map: t }));
    m.userData.draw = f => { g.save(); f(g, c.width, c.height); g.restore(); t.needsUpdate = true; };
    m.userData.draw(draw); return m;
  }

  const spot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), a = g.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, '#fff'); a.addColorStop(.25, 'rgba(255,255,255,.45)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const glows = [];                                  // soft light around screens and lamps, fades by day
  function glow(color, size, x, y, z, o = .5) { const s = new T.Sprite(new T.SpriteMaterial({ map: spot, color, transparent: true, opacity: o, depthWrite: false, blending: T.AdditiveBlending })); s.scale.setScalar(size); s.position.set(x, y, z); s.userData.o = o; s.raycast = () => {}; glows.push(s); return s; }
  // a cable in the wall of every floor, with small packets of light running up it and along to the room's machine
  const flows = [];
  function flow(lv, end) {
    const pts = [[-2.78, -.2, -2.28], [-2.78, 2.62, -2.28], [end[0], 2.62, -2.28], end].map(p => new T.Vector3(...p)), g = new T.Group(), n = 5, len = [0];
    for (let i = 1; i < 4; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
    g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: '#6fa8ff', transparent: true, opacity: .55 })));
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const m = new T.Points(b, new T.PointsMaterial({ map: spot, color: '#a9d0ff', size: 14, sizeAttenuation: false, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); m.frustumCulled = false; m.raycast = () => {}; g.add(m);
    flows.push({ m, run(t) { for (let i = 0; i < n; i++) { const d = ((t * 1.5 + i * len[3] / n) % len[3]); let s = 1; while (s < 3 && len[s] < d) s++; const k = (d - len[s - 1]) / (len[s] - len[s - 1]); b.attributes.position.setXYZ(i, ...['x', 'y', 'z'].map(a => pts[s - 1][a] + (pts[s][a] - pts[s - 1][a]) * k)); } b.attributes.position.needsUpdate = true; } });
    put(lv, 'flow', g, 0, 0, 0, false);
  }

  // ---------- shared structure of a storey ----------
  function storey(lv, floor, wallA, wallB) {
    put(lv, 'slab', kit(k => k.box(W + .3, .3, D + .3, C.con, 0, -.3, 0).box(W - .1, .03, D - .1, floor, 0, 0, 0, false)).build());
    put(lv, 'cols', kit(k => {
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1]]) k.box(.34, F - .3, .34, C.con2, x * (W / 2 - .17), 0, z * (D / 2 - .17));
      k.cyl(.07, F - .3, C.steel, W / 2 - .12, 0, D / 2 - .12);
    }).build());
    const h = F - .3, win = (k, len, col, along) => {   // wall with a wide window, built from four pieces
      const a = len * .24, o = len - 2 * a;
      const b = (l, hh, off, y, c2 = col, t = .14) => along === 'x' ? k.box(l, hh, t, c2, off, y, 0) : k.box(t, hh, l, c2, 0, y, off);
      b(a, h, -(len - a) / 2, 0); b(a, h, (len - a) / 2, 0); b(o, .95, 0, 0); b(o, .5, 0, h - .5);
      b(.07, h - 1.45, 0, .95, C.white, .08);
    };
    put(lv, 'strip', kit(k => k.box(W - .8, .05, .05, wallB, .1, F - .42, -D / 2 + .22, false).box(.05, .05, D - .8, wallB, -W / 2 + .22, F - .42, .1, false)).build(M.lit, false), 0, 0, 0, false);
    put(lv, 'wallZ', kit(k => win(k, W - .68, wallA, 'x')).build(M.room), 0, 0, -D / 2 + .1);
    put(lv, 'wallX', kit(k => win(k, D - .68, wallA, 'z')).build(M.room), -W / 2 + .1, 0, 0);
  }

  // ---------- ground and foundations ----------
  put('B', 'earth', kit(k => {
    const layers = [[-4.7, .7, C.rock], [-4, 1.1, C.soil2], [-2.9, 1.5, C.soil], [-1.4, 1.1, '#424b62'], [-.3, .3, '#4a546c']];
    for (const [y, h, c] of layers) { k.box(3.6, h, 9, c, -4.95, y, -1.85); k.box(6.3, h, 3.7, c, 0, y, -4.5); }
    k.box(6.3, .7, 5.3, C.rock, 0, -4.7, 0).box(6.3, .5, 5.3, C.soil2, 0, -4, 0);
  }).build(), 0, F, 0, false);
  put('B', 'raft', kit(k => { k.box(6.2, .3, 5.2, C.con2, 0, -.3, 0); for (const x of [-2.4, 2.4]) for (const z of [-1.9, 1.9]) k.box(1.1, .4, 1.1, C.con, x, 0, z); }).build());
  put('B', 'cols', kit(k => { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(.34, F - .7, .34, C.con2, x * 2.4, .4, z * 1.9); }).build());
  const leds = panel(1, 2, 96, () => {}), led = (seed) => (c, w, h) => { c.fillStyle = '#0a0f1c'; c.fillRect(0, 0, w, h); for (let y = 0; y < 14; y++) { c.fillStyle = '#1b2438'; c.fillRect(6, 6 + y * 13, w - 12, 10); for (let x = 0; x < 7; x++) if ((x * 7 + y * 13 + seed * (3 + (x + y) % 4)) % 5 < 2) { c.fillStyle = (x + y) % 6 ? '#6fb0ff' : C.lamp; c.fillRect(12 + x * 10, 9 + y * 13, 5, 4); } } };
  leds.userData.draw(led(0));
  put('B', 'racks', (() => { const k = new Kit(); for (let i = 0; i < 3; i++) k.box(.95, 2.15, .9, C.dark, i * 1.15, 0, 0).box(.95, .05, .9, C.steel, i * 1.15, 2.15, 0); const g = k.build(M.room); for (let i = 0; i < 3; i++) { const p = new T.Mesh(new T.PlaneGeometry(.8, 1.9), leds.material); p.position.set(i * 1.15, 1.08, .46); g.add(p); } g.add(glow('#5fa4ff', 3.6, 1.1, 1.1, .7, .4)); return g; })(), -1.5, .05, -1.1);
  // ---------- G: a robot arm that builds a small tower, block by block ----------
  const rr = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const codeLines = [[14, 70, '#8fc4ff'], [30, 110, '#e4e9f3'], [30, 80, C.lamp], [46, 96, '#e4e9f3'], [46, 60, '#8fc4ff'], [30, 50, C.red], [30, 104, '#e4e9f3'], [14, 40, '#8fc4ff']];
  const code = (c, w, h) => { rr(c, 0, 0, w, h, '#0b1120'); codeLines.forEach(([x, l, f], i) => rr(c, x, 14 + i * 15, l, 6, f)); };
  storey('G', '#4a556f', C.wall, C.lamp); flow('G', [.9, 2.3, -2.28]);
  put('G', 'monitor', (() => { const g = kit(k => k.box(2.5, 1.35, .08, C.ink)).build(M.room), p = panel(2.36, 1.22, 220, code); p.position.set(0, .675, .05); g.add(p, glow(C.sky, 4.2, 0, .7, .3, .32)); return g; })(), .7, .95, -2.2);
  put('G', 'bench', kit(k => { k.box(3.3, .12, 1.9, C.steel, 0, .72, 0).box(3.1, .72, .08, C.dark, 0, 0, -.8); for (const x of [-1.5, 1.5]) for (const z of [-.8, .8]) k.box(.1, .72, .1, C.dark, x, 0, z); k.box(.9, .03, .9, C.ink, .85, .84, .1).box(.7, .03, .7, C.ink, -1.1, .84, .1); }).build(M.room), .3, 0, .35);
  put('G', 'shelf', kit(k => { k.box(.45, 1.7, 1.4, C.dark); for (const y of [.15, .68, 1.2]) k.box(.03, .4, 1.25, C.ink, .22, y, 0); for (let i = 0; i < 4; i++) k.box(.24, .26, .2, i % 2 ? C.steel : C.white, .16, .68, -.45 + i * .28); }).build(M.room), -2.45, 0, -.6);
  const arm = (() => {
    const L1 = 1.02, L2 = .98, g = new T.Group(), turn = new T.Group(), sh = new T.Group(), el = new T.Group(), wr = new T.Group();
    g.add(kit(k => k.cyl(.26, .12, C.dark, 0, 0, 0, .3)).build(M.room), turn); turn.add(kit(k => k.cyl(.17, .3, C.white, 0, .12, 0)).build(M.room), sh); sh.position.y = .46;
    const bone = L => kit(k => k.box(.16, L, .16, C.white).add(new T.CylinderGeometry(.13, .13, .24, 14), C.red, 0, 0, 0, Math.PI / 2, 0, 0)).build(M.room);
    sh.add(bone(L1), el); el.position.y = L1; el.add(bone(L2), wr); wr.position.y = L2;
    wr.add(kit(k => { k.add(new T.CylinderGeometry(.1, .1, .2, 12), C.red, 0, 0, 0, Math.PI / 2, 0, 0).box(.3, .06, .1, C.dark, 0, -.14, 0); for (const x of [-.13, .13]) k.box(.04, .16, .09, C.steel, x, -.3, 0); }).build(M.room), glow(C.sky, .7, 0, -.2, 0, .5));
    const N = 5, cubes = [...Array(N)].map((_, i) => { const m = kit(k => k.box(.34, .2, .34, i === N - 1 ? C.red : i % 2 ? C.blue : C.white)).build(M.room); g.add(m); return m; });
    const from = i => [-1.1 + (i % 2) * .34 - .17, .02 + Math.floor(i / 2) * .21, .42 - (i > 3 ? .1 : 0)], to = i => [.85, .02 + i * .205, .22], s = x => x * x * (3 - 2 * x), c01 = x => Math.min(1, Math.max(0, x)), mixv = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    let last = [.2, 1.2, .5];
    function reach([x, y, z]) { const r = Math.hypot(x, z), h = y + .38 - .46, d = Math.min(L1 + L2 - .02, Math.hypot(r, h)), a = Math.atan2(r, h), q = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)), e = Math.acos((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)); turn.rotation.y = Math.atan2(-z, x); sh.rotation.z = -(a - q); el.rotation.z = -(Math.PI - e); wr.rotation.z = -(sh.rotation.z + el.rotation.z); }
    function run(t) {
      const D = 2.8, T0 = D * N + 3, u = t % T0, i = Math.min(N, Math.floor(u / D)), f = i < N ? (u - i * D) / D : 0, rest = [.1, 1.15, .75]; let hand;
      cubes.forEach((m, j) => { const out = c01((u - D * N - 2.2) / .7), p = j < i ? to(j) : from(j); m.position.set(...p); m.scale.setScalar(Math.max(.001, j < i || i === N ? 1 - s(out) : 1)); if (i < N && u < .6) m.scale.setScalar(Math.max(.001, s(u / .6))); });
      if (i < N) { const a = from(i), b = to(i), up = p => [p[0], 1.25, p[2]], home = i ? up(to(i - 1)) : rest;
        hand = f < .25 ? mixv(home, up(a), s(f / .25)) : f < .37 ? mixv(up(a), a, s((f - .25) / .12)) : f < .47 ? mixv(a, up(a), s((f - .37) / .1)) : f < .75 ? mixv(up(a), up(b), s((f - .47) / .28)) : f < .88 ? mixv(up(b), b, s((f - .75) / .13)) : mixv(b, up(b), s((f - .88) / .12));
        if (f >= .37) cubes[i].position.set(...(f < .88 ? hand : b)); }
      else hand = mixv([.85, 1.25, .22], rest, s(c01((u - D * N) / 1.2)));
      const r = Math.hypot(hand[0], hand[2]); if (r < .45) { const k = .45 / (r || 1); hand = [hand[0] * k, hand[1], hand[2] * k]; }
      last = hand; reach([hand[0], hand[1] + .2, hand[2]]);
    }
    run(0); put('G', 'arm', g, .3, .84, .1); g.userData.run = run; return g;
  })();

  // ---------- 1: work, the PlanRadar room ----------
  storey('1', '#465169', C.wall, C.sky); flow('1', [1.2, 2.45, -2.28]);
  put('1', 'model', kit(k => {
    k.box(1.9, .1, 1.7, C.dark, 0, .7, 0); for (const x of [-.85, .85]) for (const z of [-.75, .75]) k.box(.08, .7, .08, C.ink, x, 0, z);
    for (let i = 0; i < 6; i++) { k.box(.86, .05, .72, C.white, .15, .8 + i * .3, .05); if (i < 5) for (const x of [-.36, 0, .36]) for (const z of [-.28, .28]) k.box(.05, .25, .05, C.steel, .15 + x, .85 + i * .3, .05 + z); } k.box(.2, 1.7, .2, C.blue, .3, .8, 0);
    k.box(.36, .4, .4, C.white, -.62, .8, .4).box(.36, .7, .36, C.white, -.62, .8, -.4);
  }).build(M.room), .1, 0, 1.25); parts['1'].model.children.forEach(m => m.scale.setScalar(.78));
  const dash = (c, w, h) => { rr(c, 0, 0, w, h, '#0d1424'); rr(c, 0, 0, 44, h, '#141d33'); for (let i = 0; i < 4; i++) rr(c, 14, 20 + i * 34, 16, 16, i ? '#2b3857' : C.blue); };
  const line = (c, p, col, wd = 2.5) => { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.stroke(); };
  const plans = {
    model: (c, w, h) => { dash(c, w, h); const P = (x, y, z) => [190 + (x - z) * 30, 196 + (x + z) * 15 - y * 27]; for (let y = 0; y < 6; y++) { line(c, [P(0, y, 0), P(2.4, y, 0), P(2.4, y, 2.4), P(0, y, 2.4), P(0, y, 0)], '#8fc4ff'); if (y < 5) for (const [x, z] of [[0, 0], [2.4, 0], [2.4, 2.4], [0, 2.4]]) line(c, [P(x, y, z), P(x, y + 1, z)], '#5b7fb8', 1.6); } c.fillStyle = C.red; c.beginPath(); c.arc(...P(2.4, 3.5, 1.2), 13, 0, 7); c.fill(); rr(c, 300, 60, 100, 60, '#1c2945'); rr(c, 312, 74, 60, 7, '#e4e9f3'); rr(c, 312, 92, 74, 5, '#6f82ab'); rr(c, 312, 104, 44, 5, '#6f82ab'); },
    tree: (c, w, h) => { dash(c, w, h); [[0, 130], [1, 110], [2, 150], [2, 120], [1, 90], [2, 140]].forEach(([d, l], i) => { const x = 70 + d * 36, y = 24 + i * 34; if (i === 2) rr(c, 52, y - 7, w - 66, 32, '#1f2f55'); rr(c, x, y + 2, 20, 15, d < 2 ? C.lamp : '#8fc4ff'); rr(c, x + 32, y + 6, l, 7, '#e4e9f3'); rr(c, 350, y + 6, 46, 7, '#4f6290'); if (d) rr(c, x - 22, y + 9, 16, 2, '#4f6290'); }); },
    agent: (c, w, h) => { dash(c, w, h); const n = [[110, 120], [220, 62], [220, 178], [340, 120]]; [[0, 1], [0, 2], [1, 3], [2, 3]].forEach(([a, b]) => line(c, [n[a], n[b]], '#8fc4ff', 3)); n.forEach(([x, y], i) => { rr(c, x - 40, y - 22, 80, 44, i === 3 ? C.red : '#22315a'); rr(c, x - 26, y - 6, 52, 5, '#e4e9f3'); rr(c, x - 26, y + 5, 34, 4, '#8f9fc4'); }); },
  };
  put('1', 'plan', (() => { const g = kit(k => k.box(3.1, 1.8, .07, C.ink)).build(M.room), p = plans.mesh = panel(2.98, 1.68, 420, plans.model); p.position.set(0, .9, .045); g.add(p, glow(C.sky, 5, 0, .9, .3, .36)); return g; })(), .55, .7, -2.2);
  put('1', 'desk', (() => { const g = kit(k => { k.box(.95, .08, 2.3, C.steel, 0, .78, 0); for (const z of [-1.05, 1.05]) k.box(.85, .78, .07, C.dark, 0, 0, z); for (const z of [-.5, .55]) k.box(.05, .62, .95, C.ink, -.2, 1, z).box(.1, .16, .1, C.dark, -.2, .86, z); k.box(.26, .03, .75, C.dark, .2, .86, -.45).cyl(.06, .14, C.white, .22, .86, .55); }).build(M.room); for (const z of [-.5, .55]) { const p = panel(.87, .54, 200, code); p.rotation.y = Math.PI / 2; p.position.set(-.165, 1.31, z); g.add(p); } g.add(glow(C.sky, 2.6, .1, 1.3, 0, .35)); return g; })(), -2.2, 0, .1);
  put('1', 'chair', kit(k => k.cyl(.28, .05, C.dark, 0, 0, 0).cyl(.05, .45, C.steel).box(.52, .09, .52, C.ink, 0, .45, 0).box(.09, .6, .5, C.ink, .27, .6, 0)).build(M.room), -1.25, 0, -.35);

  // ---------- 2: the tools, a wall of lit tiles read from the icons in the page ----------
  storey('2', '#404b64', C.wall, C.sky); flow('2', [-.2, 2.3, -2.28]);
  const tiles = [], wall = new T.Group(), tileGeo = new T.BoxGeometry(.56, .56, .06), rows = 6;
  document.querySelectorAll('#kit li').forEach((li, i) => {
    li.style.setProperty('--c', li.dataset.c);
    const p = panel(.56, .56, 128, c => { rr(c, 0, 0, 128, 128, '#141b2e'); c.strokeStyle = '#33415f'; c.lineWidth = 4; c.strokeRect(2, 2, 124, 124); c.translate(28, 28); c.scale(72 / li.dataset.v, 72 / li.dataset.v); c.fillStyle = li.dataset.c; li.querySelectorAll('path').forEach(q => c.fill(new Path2D(q.getAttribute('d')), 'evenodd')); });
    p.geometry = tileGeo; p.userData.at = [(i % rows - 2.5) * .65, (2 - Math.floor(i / rows)) * .63]; p.position.set(...p.userData.at, 0); wall.add(p); tiles.push(p);
  });
  put('2', 'wall', wall, .15, 1.68, .35, false); wall.rotation.y = .74; wall.add(glow(C.sky, 6.5, 0, -.1, -.6, .3));
  put('2', 'base', kit(k => k.box(4, .1, .5, C.dark, 0, 0, 0).box(3.8, .03, .06, C.sky, 0, .1, 0, false)).build(M.room), .15, 0, .35); parts['2'].base.rotation.y = .74;
  put('2', 'case', kit(k => { k.box(.7, 1.5, .7, C.dark, 0, 0, 0); for (let i = 0; i < 5; i++) k.box(.03, .2, .6, C.steel, .35, .12 + i * .27, 0); }).build(M.room), -2.4, 0, -1.7);

  // ---------- 3: Pitstop AI, the workshop ----------
  storey('3', '#4a5268', '#42405a', C.red); flow('3', [.2, 2.55, -2.28]);
  const profile = (pts, depth, bevel) => { const s = new T.Shape(); s.moveTo(...pts[0]); s.splineThru ? 0 : 0; pts.slice(1).forEach(p => p.length > 2 ? s.quadraticCurveTo(...p) : s.lineTo(...p)); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -depth / 2); return g; };
  const car = kit(k => {
    const smooth = (g, c, e) => k.add(g, c, 0, 0, 0, 0, 0, 0, e);
    smooth(profile([[-1.66, .34], [-1.72, .6, -1.6, .84], [-1.3, .92, -.95, .92], [.72, .86], [1.35, .8, 1.62, .62], [1.7, .5, 1.66, .34]], 1.12, .09), C.car, false);
    smooth(profile([[-1.38, .94], [-.95, 1.3, -.42, 1.34], [.1, 1.36, .84, .9]], .92, .05), '#0d1322', false);
    smooth(profile([[-.86, 1.28], [-.5, 1.4, -.1, 1.38], [.06, 1.37, .2, 1.3], [-.1, 1.34, -.5, 1.34]], .9, .03), C.car, false);
    k.box(3.1, .08, 1.24, '#0d1322', 0, .26, 0, false).box(2.5, .02, 1.33, '#8d99b0', 0, .6, 0, false);
    for (const x of [-1.02, 1.02]) for (const z of [-.6, .6]) k.add(new T.CylinderGeometry(.33, .33, .2, 24), '#0a0e18', x, .32, z, Math.PI / 2, 0, 0, false).add(new T.CylinderGeometry(.21, .21, .22, 10), C.steel, x, .32, z, Math.PI / 2, 0, 0);
    k.box(.05, .07, .34, '#ffffff', 1.7, .62, .38, false).box(.05, .07, .34, '#ffffff', 1.7, .62, -.38, false).box(.04, .06, 1.1, C.red, -1.76, .7, 0, false);
  }).build(M.room);
  car.add(glow('#d9e8ff', 1.1, 1.8, .64, .4, .8), glow('#d9e8ff', 1.1, 1.8, .64, -.4, .8));
  put('3', 'lift', kit(k => { for (const z of [-1.1, 1.1]) k.box(.22, 2.2, .18, C.steel, 0, 0, z).box(.6, .06, .5, C.ink, 0, 0, z).box(.06, 1.7, .03, C.red, .12, .3, z, false); }).build(M.room), .35, 0, .3);
  put('3', 'arms', kit(k => { for (const z of [-.8, .8]) k.box(1.9, .08, .1, C.dark, 0, .14, z).box(.3, .16, .3, C.steel, 0, .08, z); }).build(M.room), .35, 0, .3);
  put('3', 'car', car, .35, .12, .25);
  const drawScreen = st => (c, w, h) => { rr(c, 0, 0, w, h, '#0d1424'); rr(c, 0, 0, w, 38, '#16203a'); c.fillStyle = '#fff'; c.font = '700 22px "Red Hat Display",sans-serif'; c.fillText('Pitstop AI', 14, 27); c.fillStyle = '#e4e9f3'; c.font = '600 21px "Red Hat Text",sans-serif'; c.fillText('Oil change, BMW X5', 14, 74); c.fillStyle = '#9fb0d6'; c.fillText('Tue 15 Dec, 15:00', 14, 102); rr(c, 14, 120, 150, 36, st === 'Confirmed' ? '#1f9d68' : st === 'Declined' ? '#5a6784' : st === 'Ringing' ? C.blue : C.red); c.fillStyle = '#fff'; c.fillText(st, 26, 145); for (let i = 0; i < 2; i++) { rr(c, 14, 174 + i * 22, 210 - i * 40, 7, '#2b3857'); } };
  const screen = panel(1.95, 1.33, 320, drawScreen('Pending'));
  put('3', 'screen', (() => { const g = kit(k => k.box(2.05, 1.43, .09, C.ink)).build(M.room); screen.position.set(0, .715, .055); g.add(screen, glow(C.sky, 3.6, 0, .7, .3, .32)); return g; })(), 1.05, 1.2, -2.18);
  put('3', 'phone', kit(k => k.box(.12, .8, .5, C.white).box(.12, .7, .15, C.ink, .12, .06, -.1).box(.03, .34, .2, C.steel, .07, .1, .12)).build(M.room), -2.74, 1.2, 1.55);
  put('3', 'tools', kit(k => { k.box(.6, 1.05, 1.15, C.dark, 0, .1, 0); for (let i = 0; i < 4; i++) k.box(.03, .18, 1, C.steel, .31, .18 + i * .24, 0); }).build(M.room), -2.4, 0, -1.2);
  // the voice of the agent, as a wave of light in front of the left wall
  const BARS = 26, wave = new T.InstancedMesh(new T.BoxGeometry(.05, 1, .05), new T.MeshBasicMaterial({ color: '#ff8a5c' }), BARS), m4 = new T.Matrix4(); wave.frustumCulled = false; wave.raycast = () => {};
  const speak = (t, loud) => { for (let i = 0; i < BARS; i++) { const e = Math.sin(Math.PI * (i + .5) / BARS), v = .05 + e * loud * (.32 + .3 * Math.sin(t * 5.1 + i * .9) + .24 * Math.sin(t * 8.7 - i * 1.7)); m4.makeScale(1, Math.max(.05, v), 1).setPosition(0, 0, (BARS / 2 - i) * .098); wave.setMatrixAt(i, m4); } wave.instanceMatrix.needsUpdate = true; }; speak(0, .6);
  { const g = new T.Group(); g.add(wave, glow(C.red, 3.4, .1, 0, 0, .35)); put('3', 'wave', g, -2.45, 2.15, -.15, false); }

  // ---------- roof ----------
  put('R', 'slab', kit(k => k.box(W + .3, .3, D + .3, C.con, 0, -.3, 0).box(W + .3, .5, .16, C.con, 0, 0, -D / 2 - .07).box(.16, .5, D + .1, C.con, -W / 2 - .07, 0, .08)).build());
  put('R', 'rebar', kit(k => { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const X = x * 2.7, Z = z * 2.2; k.box(.36, .3, .36, C.con2, X, 0, Z); for (const a of [-.1, .1]) for (const b of [-.1, .1]) k.add(new T.CylinderGeometry(.022, .022, 1.3, 5), C.red, X + a, .9, Z + b, 0, 0, 0, false); } }).build());
  put('R', 'solar', kit(k => { for (const z of [-1.1, .1]) { k.add(new T.BoxGeometry(2, .06, 1), '#1b3a80', 0, .5, z, .42, 0, 0); for (const x of [-.8, .8]) k.box(.05, .7, .05, C.steel, x, 0, z - .38).box(.05, .3, .05, C.steel, x, 0, z + .38); } }).build(), -1.35, 0, -.3);
  put('R', 'mast', (() => { const g = kit(k => { k.box(.7, .5, .7, C.con2).cyl(.05, 2.7, C.steel, 0, .5, 0, .025); for (const y of [1.6, 2.1, 2.6]) k.box(.7, .035, .035, C.steel, 0, y, 0, false); }).build(); g.add(glow('#ff6a3c', 1.2, 0, 3.2, 0, .9)); return g; })(), 1.6, 0, -1.5);
  put('R', 'seat', kit(k => { k.cyl(.3, .04, C.white, 0, .5, 0).cyl(.035, .5, C.steel).cyl(.06, .13, C.red, .08, .54, .04).box(.55, .06, .55, C.ink, .9, .4, 0).box(.06, .62, .55, C.ink, 1.17, .43, 0); for (const x of [.7, 1.1]) for (const z of [-.22, .22]) k.box(.04, .4, .04, C.steel, x, 0, z); }).build(), .75, 0, 1.2);

  // lines only: the floor that does not exist yet
  ghosts.N = { pts: [] };
  for (const n of ['cols', 'wallZ', 'wallX', 'slab']) { const g = parts['3'][n], e = g.userData.edges; for (let i = 0; i < e.length; i += 3) ghosts.N.pts.push(e[i] + g.position.x, e[i + 1] + g.position.y + F * (n === 'slab' ? 2 : 1), e[i + 2] + g.position.z); }

  for (const k in ghosts) {
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(ghosts[k].pts, 3));
    const m = new T.LineBasicMaterial({ color: '#fff', transparent: true, opacity: 0 }), n = ghosts[k].pts.length / 3;
    const l = new T.LineSegments(b, m); l.frustumCulled = false; scene.add(l);
    ghosts[k] = { line: l, mat: m, n, draw: 1, op: k === 'N' ? 0 : 1, base: k === 'B' ? .8 : .85 };
  }

  // heights beside the drawing, as on a section
  const dims = new T.Group(); {
    const p = [], x = W / 2 + .9, z = -D / 2, y0 = LEVEL.B, y1 = LEVEL.R; p.push(x, y0, z, x, y1, z);
    for (const k in LEVEL) { const y = LEVEL[k]; p.push(x - .35, y, z, x + .2, y, z);
      const t = panel(1.7, .5, 200, (c) => { c.fillStyle = '#fff'; c.font = '600 44px sans-serif'; c.fillText((y > 0 ? '+' : y < 0 ? '−' : '±') + Math.abs(y).toFixed(2), 6, 44); });
      t.material.transparent = true; t.position.set(x + .95, y + .3, z - .75); t.userData.face = 1; dims.add(t); }
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(p, 3)); dims.add(new T.LineSegments(b, new T.LineBasicMaterial({ color: '#fff', transparent: true }))); scene.add(dims);
  }

  // ---------- tower crane ----------
  const crane = new T.Group(); crane.position.set(-5.4, 0, 1.1); scene.add(crane);
  const lattice = (k, len, s, axis, col) => {           // four chords and zigzag braces
    const t = .055, bx = (w, h, d, x, y, z, r = [0, 0, 0]) => k.add(new T.BoxGeometry(w, h, d), col, x, y, z, ...r, false);
    if (axis === 'y') { for (const a of [-s, s]) for (const b of [-s, s]) bx(t * 1.4, len, t * 1.4, a, len / 2, b); const d = Math.hypot(2 * s, len), an = Math.atan2(2 * s, len); bx(t, d, t, 0, len / 2, s, [0, 0, an]); bx(t, d, t, s, len / 2, 0, [an, 0, 0]); bx(2 * s, t, t, 0, 0, s); bx(t, t, 2 * s, s, 0, 0); }
    else { bx(len, t * 1.4, t * 1.4, len / 2, 0, s); bx(len, t * 1.4, t * 1.4, len / 2, 0, -s); bx(len, t * 1.4, t * 1.4, len / 2, s * 1.9, 0); const n = Math.round(len / .8); for (let i = 0; i < n; i++) { const st = len / n, d = Math.hypot(st, s * 1.9); bx(d, t * .8, t * .8, st * (i + .5), s * .95, s * .5, [0, 0, (i % 2 ? -1 : 1) * Math.atan2(s * 1.9, st)]); } }
  };
  const segGeo = (() => { const k = new Kit(); lattice(k, 1, .3, 'y', C.red); return k.build().children[0].geometry; })();
  const mast = new T.InstancedMesh(segGeo, M.room, 26); mast.castShadow = true; mast.frustumCulled = false;
  for (let i = 0; i < 26; i++) mast.setMatrixAt(i, new T.Matrix4().makeTranslation(0, i, 0)); crane.add(mast);
  const head = new T.Group(); crane.add(head);
  head.add(kit(k => { lattice(k, 13.5, .26, 'x', C.red); k.box(3, .12, .5, C.red, -1.6, -.05, 0).box(.9, .9, .6, C.steel, -2.6, -.85, 0).box(.7, .8, .6, C.white, .1, -.8, .55).box(.1, 1.9, .1, C.red, 0, 0, 0); k.add(new T.BoxGeometry(7.2, .035, .035), C.steel, 3.5, 1.2, 0, 0, 0, -.2, false).add(new T.BoxGeometry(3, .035, .035), C.steel, -1.35, 1.15, 0, 0, 0, .52, false); }).build(M.room));
  head.add(glow('#ff6a3c', 1.5, 13.4, .3, 0, .9));
  const trolley = kit(k => k.box(.5, .16, .6, C.ink, 0, -.2, 0)).build(); head.add(trolley);
  const cable = new T.Mesh(new T.BoxGeometry(.045, 1, .045), new T.MeshBasicMaterial({ color: '#aeb9d0' })); scene.add(cable);
  const hook = kit(k => k.box(.3, .3, .3, C.lamp)).build(); scene.add(hook);
  const slings = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, -2.6, -2, 2.1, 0, 0, 0, 2.6, -2, 2.1, 0, 0, 0, -2.6, -2, -2.1, 0, 0, 0, 2.6, -2, -2.1], 3)), M.ink); scene.add(slings);

  function setCrane(h, p, load) {                       // h: mast height, p: hook position, load: sling half-span (0 = empty)
    crane.visible = cable.visible = hook.visible = h > .3; slings.visible = load > 0 && h > .3;
    mast.count = Math.max(1, Math.ceil(h)); head.position.y = h; mast.position.y = h - Math.ceil(h);
    const dx = p.x - crane.position.x, dz = p.z - crane.position.z;
    head.rotation.y = Math.atan2(-dz, dx); trolley.position.x = Math.min(13, Math.hypot(dx, dz));
    const top = h - .2, len = Math.max(.1, top - p.y); cable.scale.y = len; cable.position.set(p.x, p.y + len / 2, p.z);
    hook.position.set(p.x, p.y - .15, p.z); slings.position.copy(p); slings.scale.set(load, load ? 1 : 1, load);
  }

  // ---------- the lift, outside at the back corner: rails, and a lit cabin with one visitor in it ----------
  const rails = kit(k => { const h = 5 * F + 2.6; for (const x of [-.62, .62]) for (const z of [-.62, .62]) k.box(.06, h, .06, C.steel, x, 0, z, false); for (let i = 0; i <= 5; i++) for (const z of [-.62, .62]) k.box(1.24, .06, .06, C.steel, 0, i * F, z, false); k.box(1.45, .14, 1.45, C.con2, 0, h, 0); }).build(M.room);
  const cabin = kit(k => { k.box(1.1, .08, 1.1, C.ink).box(1.1, .08, 1.1, C.ink, 0, 2.2, 0).box(1.02, 2.1, .04, '#c98f55', 0, .1, -.52, false).box(.04, 2.1, 1.02, '#a87443', -.52, .1, 0, false); for (const [x, z] of [[.52, .52], [.52, -.52], [-.52, .52]]) k.box(.05, 2.1, .05, C.ink, x, .1, z, false);
    k.cyl(.07, .72, '#20283b', -.07, .1, .04, .085).cyl(.07, .72, '#20283b', .11, .1, .04, .085).add(new T.CylinderGeometry(.19, .14, .62, 14), '#35425f', .02, 1.1, .04, 0, 0, 0, false).add(new T.SphereGeometry(.13, 14, 10), '#20283b', .02, 1.56, .04, 0, 0, 0, false); }).build(M.lit, false);
  cabin.add(glow(C.lamp, 3.6, 0, 1.5, .2, .34));
  for (const g of [rails, cabin]) { g.position.set(W / 2 + .95, LEVEL.B, -D / 2 + .75); scene.add(g); }
  const lamp = new T.PointLight('#ffd2a0', 0, 9, 1.4), cool = new T.PointLight('#7fb2ff', 0, 8, 1.4); scene.add(lamp, cool);   // follow the visitor from room to room

  return { T, F, LEVEL, C, scene, cam, sun, hemi, M, ghosts, parts, dims, setCrane, screen, drawScreen, plans, storeys, rails, cabin, lamp, cool, arm, tiles, speak, flows, glows, leds, led };
})();
