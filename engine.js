// Bob Tries — daily stick-figure comedy engine. One episode file (episodes/<id>.json) → a vertical Short (?fmt=short, beats with "short":true)
// and a horizontal full story (?fmt=long). Look: even-hose stick people on warm paper, one accent colour (Bob), ink line-art props.
// Page API for core/render: window.DUR, window.render(t), window.EV, window.READY.
const Q = new URLSearchParams(location.search), EPID = Q.get('ep') || 'ep001', SHORT = Q.get('fmt') === 'short';
const W = SHORT ? 1080 : 1920, H = SHORT ? 1920 : 1080;
const cv = document.getElementById('c'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
const C = { paper: '#F3F0EA', ink: '#24242C', mute: '#9C978C', tint: '#E2DDD2', sig: '#EB4A2A', soft: '#F4C3B4', bread: '#EBD9B4', toast: '#D9A35F' };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, seg = (t, a, b) => clamp((t - a) / (b - a || 1e-9));
const ss = t => { t = clamp(t); return t * t * (3 - 2 * t); }, eo = t => 1 - Math.pow(1 - clamp(t), 3);
function popS(tau, w = 17, z = .45) { if (tau <= 0) return 0; const wd = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * tau) * (Math.cos(wd * tau) + z * w / wd * Math.sin(wd * tau)); }
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (i, s = 0) => { const n = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return n - Math.floor(n); };

const EP = await (await fetch(`episodes/${EPID}.json`)).json();
const VDUR = await (await fetch(`episodes/${EPID}/voice/dur.json`)).json();
await Promise.all([document.fonts.load('600 40px Jost'), document.fonts.load('500 40px Jost')]);

// ===================== timeline =====================
const GAP = .35, T0 = SHORT ? .3 : .9, BEAT = {};
let T = T0;
for (const b of EP.beats) { b.inc = !SHORT || !!b.short; b.t0 = T; b.d = b.inc ? Math.max(b.hold || 0, VDUR[b.id] + GAP) : 0; T += b.d; BEAT[b.id] = b; }
const END = T + .2, DUR = END + (SHORT ? 2.6 : 4.2);
const tAt = (spec, b) => { if (typeof spec === 'number') return b.t0 + (b.inc ? spec : 0); const m = /^(\w+)\+([\d.]+)$/.exec(spec), bb = BEAT[m[1]]; return bb.t0 + (bb.inc ? +m[2] : 0); };
const DEF = { walk: 1.2, cheer: 1.2, reach: .6, place: .3, throw: .5, tap: 2, peek: 2, jump: .7, panic: 2, facepalm: 2.5, shrug: 1.4, sym: 1.4, word: 1, smoke: 3, set: .2, fly: 1.5, splash: .7, sparks: .5 };
const ACT = [];
for (const b of EP.beats) for (const a of b.do || []) {
  a.t0 = tAt(a.at ?? 0, b); a.t1 = a.end ? tAt(a.end, b) : a.t0 + (b.inc ? (a.d ?? DEF[a.a] ?? .3) : .01); if (a.t1 <= a.t0) a.t1 = a.t0 + .01; ACT.push(a);
}
ACT.sort((x, y) => x.t0 - y.t0);
const EV = [];
for (const b of EP.beats) if (b.inc) EV.push({ t: b.t0, type: 'vo', id: b.id, who: b.who });
const SFX = { walk: 'steps', jump: 'boing', word: 'word', hold: 'pop', place: 'pop', show: 'pop', smoke: 'smoke', splash: 'splash', sparks: 'zap', fly: 'whoosh', panic: 'panic', cheer: 'cheer', facepalm: 'slap', tap: 'tap', sym: 'sym', throw: 'whoosh', reach: 'reach', peek: 'reach', shrug: 'shrug' };
for (const a of ACT) { const ty = a.sfx || SFX[a.a]; if (ty && a.t1 - a.t0 > .02) EV.push({ t: a.t0, t1: a.t1, type: ty, text: a.text }); }
EV.push({ t: END, type: 'end' });
// camera keys [x, zoom, seconds to get there]
const CAMS = [{ t: 0, x: EP.beats[0].cam?.[0] ?? 0, z: EP.beats[0].cam?.[1] ?? 1, d: .01 }];
for (const b of EP.beats) if (b.cam && b.inc && b !== EP.beats[0]) CAMS.push({ t: b.t0, x: b.cam[0], z: b.cam[1], d: b.cam[2] ?? .9 });
function cam(t) { let x = CAMS[0].x, z = CAMS[0].z; for (const c of CAMS) if (t >= c.t) { const u = ss(seg(t, c.t, c.t + c.d)); x = lerp(x, c.x, u); z = lerp(z, c.z, u); } return [x + 12 * Math.sin(t * .21), z * (SHORT ? 1.22 : 1.38) * (1 + .01 * Math.sin(t * .17))]; }

// ===================== skeleton (even-hose stick person; units: figure height = 1) =====================
const GEO = { thigh: .215, shin: .215, hipH: .42, spine: .285, sh: .065, upper: .18, fore: .155, headR: .112, stance: .09 };
const rest = () => ({ hx: 0, hy: 0, lean: 0, bend: 0, head: 0, la: -.56, lb: .24, ra: .56, rb: -.24, lfx: 0, lfy: 0, rfx: 0, rfy: 0, hdx: 0, hdy: 0 });
const KEYS = Object.keys(rest()), dirv = a => [Math.sin(a), Math.cos(a)];
function ik(Hh, F, L1, L2, side) {
  let dx = F[0] - Hh[0], dy = F[1] - Hh[1], d = Math.hypot(dx, dy); const m = (L1 + L2) * .9995;
  if (d > m) { F = [Hh[0] + dx / d * m, Hh[1] + dy / d * m]; dx = F[0] - Hh[0]; dy = F[1] - Hh[1]; d = m; }
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), px = Hh[0] + a * dx / d, py = Hh[1] + a * dy / d; let nx = -dy / d, ny = dx / d;
  if (nx * side < 0) { nx = -nx; ny = -ny; } return [[px + nx * h, py + ny * h], F];
}
function joints(f, p) {
  const S = f.S, bx = f.x, gy = 0, prof = !!f.prof, face = f.face || 1;
  const Hp = [bx + p.hx * S, gy - (GEO.hipH - p.hy) * S], sd = dirv(Math.PI - p.lean), N = [Hp[0] + sd[0] * GEO.spine * S, Hp[1] + sd[1] * GEO.spine * S];
  const mid = [(Hp[0] + N[0]) / 2, (Hp[1] + N[1]) / 2], perp = [-sd[1], sd[0]], Cc = [mid[0] + perp[0] * p.bend * S, mid[1] + perp[1] * p.bend * S], u = 1 - GEO.sh / GEO.spine;
  const Sh = [(1 - u) * (1 - u) * Hp[0] + 2 * (1 - u) * u * Cc[0] + u * u * N[0], (1 - u) * (1 - u) * Hp[1] + 2 * (1 - u) * u * Cc[1] + u * u * N[1]];
  const lag = clamp(p.hdx / GEO.headR * .9, -.35, .35), hd = dirv(Math.PI - (p.lean + p.head + lag)), hr = GEO.headR * S, Hd = [N[0] + hd[0] * hr, N[1] + hd[1] * hr];
  const arm = (a, b) => { const e = dirv(a), E = [Sh[0] + e[0] * GEO.upper * S, Sh[1] + e[1] * GEO.upper * S], w = dirv(a + b); return [E, [E[0] + w[0] * GEO.fore * S, E[1] + w[1] * GEO.fore * S]]; };
  const st = prof ? 0 : GEO.stance, footL = [bx + (-st + p.lfx) * S, gy - p.lfy * S], footR = [bx + (st + p.rfx) * S, gy - p.rfy * S];
  return { Hp, N, Cc, Sh, Hd, aL: arm(p.la, p.lb), aR: arm(p.ra, p.rb), lL: ik(Hp, footL, GEO.thigh * S, GEO.shin * S, prof ? face : -1), lR: ik(Hp, footR, GEO.thigh * S, GEO.shin * S, prof ? face : 1) };
}
function ctrl(A, B, E, k) { const m = [(A[0] + E[0]) / 2, (A[1] + E[1]) / 2]; return [B[0] + (B[0] - m[0]) * k, B[1] + (B[1] - m[1]) * k]; }
function figure(f, p) {
  const j = joints(f, p), col = f.col, k = .8;
  g.save(); g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 8; g.beginPath();
  for (const [K, F] of [j.lL, j.lR]) { const Qp = ctrl(j.Hp, K, F, k); g.moveTo(...j.Hp); g.quadraticCurveTo(...Qp, ...F); }
  g.moveTo(...j.Hp); g.quadraticCurveTo(...j.Cc, ...j.N);
  for (const [El, Hn] of [j.aL, j.aR]) { const Qp = ctrl(j.Sh, El, Hn, k); g.moveTo(...j.Sh); g.quadraticCurveTo(...Qp, ...Hn); }
  g.stroke(); g.beginPath(); g.arc(...j.Hd, GEO.headR * f.S, 0, 7); g.fillStyle = f.fill; g.fill(); g.lineWidth = 7.5; g.stroke(); g.restore();
  return j;
}
const SPR = { hx: [20, .8], hy: [24, .62], lean: [13, .6], bend: [12, .55], head: [9, .42], la: [13, .58], ra: [13, .58], lb: [9.5, .46], rb: [9.5, .46], lfx: [30, .85], lfy: [30, .85], rfx: [30, .85], rfy: [30, .85] };
function simulate(n, target, t0, t1) {   // damped springs at a fixed step: forearms arrive late, renders repeat exactly
  const dt = 1 / 1200, every = 5, out = [], st = [];
  for (let i = 0; i < n; i++) { const p = target(i, t0), v = {}; for (const k in p) v[k] = 0; st.push({ p: { ...p }, v, hp: null, hv: [0, 0] }); }
  const rigidHead = p => { const hy = GEO.hipH - p.hy; return [p.hx + Math.sin(p.lean) * GEO.spine + Math.sin(p.lean + p.head) * GEO.headR, hy + Math.cos(p.lean) * GEO.spine + Math.cos(p.lean + p.head) * GEO.headR]; };
  let step = 0;
  for (let t = t0; t <= t1 + 1e-9; t += dt, step++) {
    if (step % every === 0) out.push(st.map(s => ({ ...s.p })));
    for (let i = 0; i < n; i++) {
      const s = st[i], tg = target(i, t);
      for (const k in SPR) { const [w, z] = SPR[k], a = w * w * (tg[k] - s.p[k]) - 2 * z * w * s.v[k]; s.v[k] += a * dt; s.p[k] += s.v[k] * dt; }
      const Rr = rigidHead(s.p); if (!s.hp) s.hp = [...Rr];
      for (let q = 0; q < 2; q++) { const a = 256 * (Rr[q] - s.hp[q]) - 2 * .38 * 16 * s.hv[q]; s.hv[q] += a * dt; s.hp[q] += s.hv[q] * dt; }
      s.p.hdx = clamp(s.hp[0] - Rr[0], -.03, .03); s.p.hdy = clamp(s.hp[1] - Rr[1], -.03, .03);
    }
  }
  return t => { const f = (t - t0) * 240, i = clamp(Math.floor(f), 0, out.length - 2), u = clamp(f - i); return out[i].map((p, k) => { const q = {}; for (const key of KEYS) q[key] = lerp(p[key], out[i + 1][k][key], u); return q; }); };
}

// ===================== props and cast state =====================
const PROPS = {}; for (const p of EP.props) PROPS[p.id] = { y: 0, ...p, st: { lever: 0, dial: 0, shake: 0, hot: 0, spin: 0 } };
const CAST = Object.entries(EP.cast).map(([id, c], i) => ({ id, i, x0: c.x, S: 380, col: c.accent ? C.sig : C.ink, fill: c.accent ? C.sig : C.paper }));
const CI = Object.fromEntries(CAST.map(c => [c.id, c]));
const acts = (pred) => ACT.filter(pred);
function walkState(c, t) {   // x, facing, walking?
  let x = c.x0, face = 1, walking = null;
  for (const a of ACT) if (a.who === c.id && a.a === 'walk' && t >= a.t0) { const from = x, u = seg(t, a.t0, a.t1); x = lerp(from, a.to, ss(u)); face = Math.sign(a.to - from) || face; if (u < 1) walking = { a, from }; }
  return { x, face, walking };
}
function propPos(p, t) {   // position (and hidden / held state) of a prop at t
  let x = p.x, y = p.y, hidden = !!p.hidden, held = null, rot = 0;
  for (const a of ACT) {
    if (a.prop !== p.id || t < a.t0) continue;
    if (a.a === 'hide') hidden = true; else if (a.a === 'show') hidden = false;
    else if (a.a === 'hold') held = a.who;
    else if (a.a === 'place' || a.a === 'throw') { const u = a.a === 'throw' ? seg(t, lerp(a.t0, a.t1, .5), a.t1) : seg(t, a.t0, a.t1); if (u > 0) { held = u < 1 ? { from: a.who, to: a.to, u, arc: a.a === 'throw' } : null; if (u >= 1) { [x, y] = a.to; if (a.a === 'throw') hidden = true; } } }
    else if (a.a === 'fly') { hidden = false; const u = seg(t, a.t0, a.t1), P = pathAt(a.path, u < 1 ? eoIn(u) : 1); x = P[0]; y = P[1]; rot = (a.spin || 0) * (u < 1 ? u : 1) * 6.283 * (u < 1 ? 1 : 0); }
  }
  return { x, y, hidden, held, rot };
}
const eoIn = u => u < .5 ? 2 * u * u * .9 + u * .1 : 1 - Math.pow(-2 * u + 2, 2) / 2 * .9 - (1 - u) * .1;
function pathAt(P, u) {   // Catmull-Rom through the points, uniform in segments
  const n = P.length - 1, f = clamp(u) * n, i = Math.min(n - 1, Math.floor(f)), s = f - i, p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)];
  const cr = (a, b, c, d) => .5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (-a + 3 * b - 3 * c + d) * s * s * s);
  return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
}
function propState(p, t) { const s = { ...p.st }; for (const a of ACT) if (a.a === 'set' && a.prop === p.id && t >= a.t0) s[a.key] = lerp(s[a.key] ?? 0, a.v, ss(seg(t, a.t0, a.t1))); return s; }

// ===================== poses =====================
function walkPose(ph, k = 1) {
  const p = rest(), A = .16 * k; p.lfx = A * Math.sin(ph); p.rfx = -A * Math.sin(ph); p.lfy = .045 * k * Math.max(0, Math.cos(ph)); p.rfy = .045 * k * Math.max(0, -Math.cos(ph));
  p.hy = .012 + .012 * Math.abs(Math.cos(ph)); p.lean = .07 * k; p.bend = -.01; p.head = .04; p.la = -.75 * k * Math.sin(ph); p.lb = .55 + .25 * Math.sin(ph); p.ra = .75 * k * Math.sin(ph); p.rb = .55 - .25 * Math.sin(ph); return p;
}
const armTo = (dx, dy) => Math.atan2(dx, dy);   // angle whose direction is (dx, dy)
function target(c, t) {
  const ws = walkState(c, t); let p = rest();
  p.hy += .004 * Math.sin(t * 2.1 + c.i * 1.9); p.head += .02 * Math.sin(t * .9 + c.i);
  const holding = ACT.some(a => a.who === c.id && a.a === 'hold' && t >= a.t0 && !ACT.some(b => (b.a === 'place' || b.a === 'throw') && b.prop === a.prop && t >= b.t0 && b.t0 > a.t0));
  if (holding) { p.ra = -.3; p.rb = 1.9; }
  if (ws.walking) { const ph = (t - ws.walking.a.t0) * 11; p = walkPose(ph); if (holding) { p.ra = -.3; p.rb = 1.9; } if (ws.face < 0) for (const k of ['lean', 'head', 'lfx', 'rfx']) p[k] = -p[k]; }
  const a = [...ACT].reverse().find(a => a.who === c.id && t >= a.t0 && t < a.t1 && a.a !== 'walk' && a.a !== 'hold' && a.a !== 'sym');
  if (!a) return p;
  const u = seg(t, a.t0, a.t1), tt = t - a.t0;
  const Sh = [ws.x, -(GEO.hipH + GEO.spine - GEO.sh) * c.S];
  const reachTo = (X, Y) => { const dx = X - Sh[0], dy = Y - Sh[1], side = dx >= 0 ? 'r' : 'l'; p[side + 'a'] = armTo(dx, dy); p[side + 'b'] = side === 'r' ? -.12 : .12; p.lean = clamp(dx / c.S * .25, -.25, .25); };
  switch (a.a) {
    case 'cheer': if (u < .15) { p.hy = .04; p.la = -.3; p.ra = .3; } else { Object.assign(p, { la: -2.25 + .15 * Math.sin(tt * 9), lb: -.5, ra: 2.25 - .15 * Math.sin(tt * 9), rb: .5, hy: -.02 }); } break;
    case 'reach': { const pr = PROPS[a.prop], pp = propPos(pr, t); reachTo(pp.x + (a.dx || 0), pp.y + (a.dy ?? -40)); break; }
    case 'place': reachTo(...a.to); break;
    case 'throw': if (u < .4) { p.ra = 2.7; p.rb = .4; p.lean = -.1; } else { p.ra = armTo(a.to[0] - Sh[0], a.to[1] - Sh[1]); p.rb = -.1; p.lean = .12; } break;
    case 'tap': p.rfy = .03 * Math.max(0, Math.sin(tt * 11)); p.head = .08 * Math.sin(tt * 1.3); p.la = -.35; p.ra = .35; p.lean = .03 * Math.sin(tt * 1.3); break;
    case 'peek': Object.assign(p, { lean: .26 * a.dir, head: .16 * a.dir, hy: .04, ra: .4 * a.dir + .3, rb: -.6, la: -.4, lb: .5 }); break;
    case 'jump': if (u < .25) Object.assign(p, { hy: .05, la: .4, ra: -.4 }); else if (u < .7) Object.assign(p, { hy: -.22, lfy: .22, rfy: .2, la: -1.9, ra: 1.9, lb: -.4, rb: .4 }); else Object.assign(p, { hy: .035 }); break;
    case 'panic': Object.assign(p, { la: -2.3 + .7 * Math.sin(tt * 16), lb: .6 * Math.sin(tt * 13), ra: 2.3 + .7 * Math.sin(tt * 16 + 2), rb: .6 * Math.sin(tt * 13 + 1), hx: .28 * Math.sin(tt * 3.6), lfy: .09 * Math.max(0, Math.sin(tt * 15)), rfy: .09 * Math.max(0, -Math.sin(tt * 15)), lean: .1 * Math.cos(tt * 3.6) }); break;
    case 'facepalm': Object.assign(p, u < .08 ? { ra: 1.2 } : { ra: 2.45, rb: 1.75, lean: .05, hy: .02, head: -.12 + .05 * Math.sin(tt * 3), la: -.4 }); break;
    case 'shrug': Object.assign(p, { la: -1.35, lb: -1.1, ra: 1.35, rb: 1.1, hy: -.01, head: .15 }); break;
  }
  return p;
}
const SIM = simulate(CAST.length, (i, t) => target(CAST[i], t), 0, DUR);

// ===================== drawing: props =====================
function L(pts, close = false) { g.beginPath(); g.moveTo(...pts[0]); for (const q of pts.slice(1)) g.lineTo(...q); if (close) g.closePath(); }
function rrect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
const ink = (w = 6, col = C.ink) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; };
function slice(fill, x, y, rot = 0) {   // a slice of bread or toast, origin = bottom centre
  g.save(); g.translate(x, y - 40); g.rotate(rot); g.translate(0, 40);
  g.beginPath(); g.moveTo(-32, 0); g.lineTo(-32, -50); g.bezierCurveTo(-46, -64, -40, -88, -14, -84); g.quadraticCurveTo(0, -92, 14, -84); g.bezierCurveTo(40, -88, 46, -64, 32, -50); g.lineTo(32, 0); g.closePath();
  g.fillStyle = fill; g.fill(); ink(5); g.stroke(); g.restore();
}
const DRAW = {
  ground(t) { ink(4, C.tint); L([[-4000, 0], [6000, 0]]); g.stroke(); },
  counter(p) { g.fillStyle = C.paper; rrect(p.x - 380, -190, 760, 190, 4); g.fill(); ink(6); g.stroke(); g.fillStyle = C.tint; rrect(p.x - 400, -206, 800, 18, 6); g.fill(); g.stroke();
    for (const dx of [-190, 190]) { rrect(p.x + dx - 160, -165, 320, 140, 8); g.stroke(); g.beginPath(); g.arc(p.x + dx + (dx < 0 ? 130 : -130), -95, 7, 0, 7); g.fillStyle = C.ink; g.fill(); } },
  toaster(p, s, t) {
    const sx = s.shake * 5 * Math.sin(t * 61), sy = s.shake * 3 * Math.sin(t * 47), x = p.x + sx, y = p.y + sy - 206 + 190;
    g.fillStyle = s.hot > 0 ? mixc(C.paper, C.soft, s.hot) : C.paper; rrect(x - 90, y - 118, 180, 118, 26); g.fill(); ink(6); g.stroke();
    for (const dx of [-38, 18]) { L([[x + dx, y - 118], [x + dx + 22, y - 118]]); ink(9); g.stroke(); }
    const ly = lerp(-92, -38, s.lever); ink(6); L([[x + 90, y - 98], [x + 90, y - 30]]); g.stroke(); rrect(x + 88, y + ly - 8, 26, 16, 6); g.fillStyle = C.ink; g.fill();
    g.beginPath(); g.arc(x + 40, y - 46, 16, 0, 7); g.fillStyle = C.paper; g.fill(); ink(5); g.stroke(); const da = -2.3 + 4.6 * s.dial; L([[x + 40, y - 46], [x + 40 + 12 * Math.sin(da), y - 46 - 12 * Math.cos(da)]]); g.stroke();
    ink(4, C.mute); L([[x - 60, y - 20], [x + 10, y - 20]]); g.stroke(); for (const dx of [-80, 70]) { L([[x + dx, y], [x + dx, y + 8]]); ink(6); g.stroke(); }
  },
  mug(p) { g.fillStyle = C.paper; rrect(p.x - 26, p.y - 64, 52, 64, 8); g.fill(); ink(5); g.stroke(); g.beginPath(); g.arc(p.x + 30, p.y - 34, 15, -1.3, 1.3); g.stroke(); },
  bread(p, s, t, pp) { slice(C.bread, pp.x, pp.y, pp.rot); },
  toast(p, s, t, pp) { slice(C.toast, pp.x, pp.y, pp.rot); ink(4, '#B97E3E'); g.save(); g.translate(pp.x, pp.y - 40); g.rotate(pp.rot); L([[-14, -10], [10, -30]]); g.stroke(); g.restore(); },
  bowl(p) { g.beginPath(); g.ellipse(p.x, p.y - 44, 62, 10, 0, 0, 7); g.fillStyle = C.tint; g.fill(); g.beginPath(); g.moveTo(p.x - 64, p.y - 44); g.quadraticCurveTo(p.x, p.y + 26, p.x + 64, p.y - 44); g.fillStyle = C.paper; g.fill(); ink(5); g.stroke(); g.beginPath(); g.ellipse(p.x, p.y - 44, 64, 11, 0, 0, 7); g.stroke();
    L([[p.x + 20, p.y - 50], [p.x + 60, p.y - 110]]); ink(6); g.stroke(); for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(p.x - 40 + k * 15, p.y - 47 + (k % 2) * 3, 5, 0, 7); g.fillStyle = C.toast; g.fill(); } },
  clock(p, s, t) { g.beginPath(); g.arc(p.x, p.y, 56, 0, 7); g.fillStyle = C.paper; g.fill(); ink(6); g.stroke(); const a = s.spin * t * 9, b = s.spin * t * .75 + 1; ink(6); L([[p.x, p.y], [p.x + 40 * Math.sin(a), p.y - 40 * Math.cos(a)]]); g.stroke(); L([[p.x, p.y], [p.x + 26 * Math.sin(b), p.y - 26 * Math.cos(b)]]); g.stroke();
    for (let k = 0; k < 12; k++) { const q = k / 12 * 6.283; L([[p.x + 46 * Math.sin(q), p.y - 46 * Math.cos(q)], [p.x + 50 * Math.sin(q), p.y - 50 * Math.cos(q)]]); ink(3); g.stroke(); } },
  sidewall(p) { ink(7); L([[p.x, 0], [p.x, -400]]); g.stroke(); L([[p.x, -690], [p.x, -1000]]); g.stroke(); ink(5); L([[p.x - 26, -400], [p.x + 26, -400]]); g.stroke(); L([[p.x - 26, -690], [p.x + 26, -690]]); g.stroke(); ink(3, C.mute); L([[p.x, -400], [p.x, -690]]); g.setLineDash([10, 14]); g.stroke(); g.setLineDash([]); },
  tree(p) { ink(7); L([[p.x - 14, 0], [p.x - 8, -300]]); g.stroke(); L([[p.x + 14, 0], [p.x + 8, -300]]); g.stroke();
    g.beginPath(); for (const [dx, dy, r] of [[-90, -360, 90], [30, -430, 110], [110, -330, 80], [-10, -320, 90]]) { g.moveTo(p.x + dx + r, p.y + dy); g.arc(p.x + dx, p.y + dy, r, 0, 7); } g.fillStyle = C.paper; g.fill('nonzero'); ink(6); g.stroke(); },
  table(p) { g.fillStyle = C.tint; rrect(p.x - 150, -158, 300, 16, 6); g.fill(); ink(6); g.stroke(); L([[p.x - 120, -142], [p.x - 130, 0]]); g.stroke(); L([[p.x + 120, -142], [p.x + 130, 0]]); g.stroke(); },
  plate(p) { g.beginPath(); g.ellipse(p.x, p.y - 6, 56, 9, 0, 0, 7); g.fillStyle = C.paper; g.fill(); ink(5); g.stroke(); },
};
function mixc(a, b, u) { const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = h(a), B = h(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], clamp(u)))).join(',')})`; }

// ===================== drawing: effects =====================
function word(a, t) {
  const s = popS(t - a.t0) * (1 - ss(seg(t, a.t1 - .25, a.t1))); if (s <= 0) return;
  g.save(); g.translate(a.x, a.y); g.rotate(-.08 + .16 * hash(a.t0)); g.scale(s, s); g.font = '600 96px Jost'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 14; g.strokeStyle = C.paper; g.lineJoin = 'round'; g.strokeText(a.text, 0, 0); g.fillStyle = C.sig; g.fillText(a.text, 0, 0); g.restore();
}
function sym(a, t, j) {
  const s = popS(t - a.t0) * (1 - ss(seg(t, a.t1 - .2, a.t1))); if (s <= 0 || !j) return;
  const [x, y] = [j.Hd[0] + 46, j.Hd[1] - 70];
  g.save(); g.translate(x, y); g.scale(s, s);
  if (a.s === 'sweat') { for (const [dx, dy, r] of [[0, 0, 13], [-34, 34, 9]]) { g.beginPath(); g.moveTo(dx, dy - r * 2.2); g.quadraticCurveTo(dx + r * 1.3, dy, dx, dy + r); g.quadraticCurveTo(dx - r * 1.3, dy, dx, dy - r * 2.2); g.fillStyle = C.paper; g.fill(); ink(4); g.stroke(); } }
  else { g.font = '600 84px Jost'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = C.ink; g.fillText(a.s, 0, 0); }
  g.restore();
}
function smoke(a, t) {
  for (let k = 0; k < 60; k++) {
    const born = a.t0 + k * .22; if (born > Math.min(t, a.t1)) break; const age = t - born, life = 2.4; if (age > life) continue;
    const u = age / life, x = a.x + (hash(k, 1) - .5) * 60 + Math.sin(age * 2 + k) * 24 + age * 30, y = a.y - age * 170, r = 20 + u * 60;
    g.globalAlpha = 1 - u * u; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = C.tint; g.fill(); ink(4, C.mute); g.stroke(); g.globalAlpha = 1;
  }
}
function splash(a, t) { const u = (t - a.t0) / .7; if (u < 0 || u > 1) return; for (let k = 0; k < 14; k++) { const an = -Math.PI * hash(k, 3), v = 180 + 260 * hash(k, 4); const x = a.x + Math.cos(an) * v * u, y = a.y + Math.sin(an) * v * u + 600 * u * u; g.globalAlpha = 1 - u; g.beginPath(); g.arc(x, y, 9 * (1 - u * .5), 0, 7); g.fillStyle = '#6B4A35'; g.fill(); g.globalAlpha = 1; } }
function sparks(a, t) { const u = (t - a.t0) / .5; if (u < 0 || u > 1) return; ink(6, C.sig); for (let k = 0; k < 10; k++) { const an = k / 10 * 6.283 + hash(k, 7), r0 = 40 + 120 * u, r1 = r0 + 50 * (1 - u); L([[a.x + Math.cos(an) * r0, a.y + Math.sin(an) * r0], [a.x + Math.cos(an) * r1, a.y + Math.sin(an) * r1]]); g.stroke(); } }

// ===================== type =====================
function txt(s, x, y, { size = 34, w = 500, col = C.ink, align = 'left', track = 0, a = 1 } = {}) { g.save(); g.globalAlpha = a; g.font = `${w} ${size}px Jost`; g.letterSpacing = track + 'px'; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); g.restore(); }
function wrap(s, size, w, maxW) { g.font = `${w} ${size}px Jost`; const out = []; let line = ''; for (const wd of s.split(' ')) { const tr = line ? line + ' ' + wd : wd; if (g.measureText(tr).width > maxW && line) { out.push(line); line = wd; } else line = tr; } if (line) out.push(line); return out; }
const EPNO = 'EP. ' + EP.id.replace(/\D/g, '').replace(/^0+/, '').padStart(2, '0');
function captions(t) {
  const b = EP.beats.find(b => b.inc && t >= b.t0 && t < b.t0 + Math.max(b.d, 1.8) && t < (EP.beats.find(n => n.inc && n.t0 > b.t0)?.t0 ?? END));
  if (!b) return;
  const spoken = b.who === 'N' ? b.text : `“${b.text}”`, col = b.who === 'N' ? C.ink : C.sig;
  if (!SHORT) {   // the page's subtitles: bottom-left, an accent bar at the margin
    g.fillStyle = C.sig; g.fillRect(124, H - 118, 4, 46); txt(b.who === 'N' ? '' : b.who.toUpperCase(), 144, H - 126, { size: 18, w: 500, col: C.mute, track: 3 });
    txt(spoken, 144, H - 78, { size: 42, w: 500, col }); return;
  }
  // Short: big centred phrases, 2–4 words at a time, timed by length over the line
  const words = spoken.split(' '), chunks = []; let cur = [];
  for (const wd of words) { cur.push(wd); if (cur.join(' ').length > 13 || /[.,!?…—]$/.test(wd)) { chunks.push(cur.join(' ')); cur = []; } } if (cur.length) chunks.push(cur.join(' '));
  const total = chunks.reduce((s, c) => s + c.length + 2, 0), span = VDUR[b.id]; let acc = 0, ci = chunks.length - 1;
  for (let i = 0; i < chunks.length; i++) { const st = b.t0 + span * acc / total; acc += chunks[i].length + 2; if (t < b.t0 + span * acc / total) { ci = i; break; } }
  const cst = b.t0 + span * chunks.slice(0, ci).reduce((s, c) => s + c.length + 2, 0) / total, sc = .9 + .1 * popS(t - cst, 22, .5);
  g.save(); g.translate(W / 2, 1600); g.scale(sc, sc); g.font = '600 84px Jost'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = 16; g.strokeStyle = C.paper; g.strokeText(chunks[ci], 0, 0); g.fillStyle = col; g.fillText(chunks[ci], 0, 0); g.restore();
}
function titles(t) {
  if (SHORT) {   // the hook line stays on top for the whole Short
    txt('BOB TRIES · ' + EPNO, 90, 210, { size: 26, w: 500, col: C.mute, track: 4 });
    wrap(EP.title, 76, 600, W - 180).forEach((ln, i) => txt(ln, 90, 300 + i * 84, { size: 76, w: 600, track: -2 }));
    return;
  }
  const a = seg(t, .2, .7) * (1 - seg(t, 3.6, 4.2)), dy = 18 * (1 - eo(seg(t, .2, .8))); if (a <= 0) return;
  txt('BOB TRIES · ' + EPNO, 124, 112 + dy, { size: 22, w: 500, col: C.mute, track: 3, a }); txt(EP.title, 124, 200 + dy, { size: 84, w: 600, track: -2, a });
}
function endCard(t) {
  const a = seg(t, END, END + .5); if (a <= 0) return;
  g.save(); g.globalAlpha = a * .88; g.fillStyle = C.paper; g.fillRect(0, 0, W, H); g.restore();
  const dy = 20 * (1 - eo(seg(t, END + .1, END + .7))), x = SHORT ? 90 : 124, y0 = SHORT ? 860 : 470;
  txt('BOB TRIES · A NEW ONE EVERY DAY', x, y0 + dy, { size: SHORT ? 28 : 22, col: C.mute, track: 3, a });
  wrap(EP.next, SHORT ? 72 : 76, 600, W - 2 * x).forEach((ln, i) => { const [hd, ...rest] = ln.split(':'); txt(ln, x, y0 + 100 + i * (SHORT ? 84 : 86) + dy, { size: SHORT ? 72 : 76, w: 600, track: -2, a: seg(t, END + .3, END + .8) }); });
  if (t > END + 1.2) { g.save(); g.globalAlpha = seg(t, END + 1.2, END + 1.7); g.fillStyle = C.sig; g.beginPath(); g.arc(x + 22, y0 + (SHORT ? 330 : 280), 22, 0, 7); g.fill(); g.restore(); txt('Follow Bob for tomorrow’s try.', x + 62, y0 + (SHORT ? 342 : 291), { size: SHORT ? 40 : 34, w: 500, a: seg(t, END + 1.2, END + 1.7) }); }
}

// ===================== frame =====================
let paperC = null;
function paper() { if (!paperC) { paperC = document.createElement('canvas'); paperC.width = W; paperC.height = H; const x = paperC.getContext('2d'); x.fillStyle = C.paper; x.fillRect(0, 0, W, H); const id = x.getImageData(0, 0, W, H), d = id.data, r = mulberry(11); for (let i = 0; i < d.length; i += 4) { const n = (r() + r() - 1) * 3.2; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(id, 0, 0); } g.drawImage(paperC, 0, 0); }
const GY = SHORT ? 1330 : 900;
function render(t) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; paper();
  const [cx, z] = cam(t); g.setTransform(z, 0, 0, z, W / 2 - cx * z, GY);
  DRAW.ground(t);
  const poses = SIM(t), J = {}, held = [];
  for (const p of Object.values(PROPS)) {
    const pp = propPos(p, t); if (pp.hidden) continue;
    if (pp.held) { held.push([p, pp]); continue; }
    g.save(); DRAW[p.type](p, propState(p, t), t, pp); g.restore();
  }
  for (const a of ACT) if (a.a === 'smoke' && t >= a.t0) smoke(a, t);
  CAST.forEach((c, i) => { const ws = walkState(c, t); J[c.id] = figure({ x: ws.x, S: c.S, col: c.col, fill: c.fill, prof: !!ws.walking, face: ws.face }, poses[i]); });
  for (const [p, pp] of held) {   // props in a hand, or travelling from a hand to where they land
    const h = typeof pp.held === 'string' ? pp.held : pp.held.from, hand = J[h].aR[1];
    let x = hand[0], y = hand[1] + 30;
    if (typeof pp.held !== 'string') { const u = pp.held.u; x = lerp(x, pp.held.to[0], u); y = lerp(y, pp.held.to[1], u) - (pp.held.arc ? 160 * Math.sin(Math.PI * u) : 0); }
    g.save(); DRAW[p.type]({ ...p, x, y }, propState(p, t), t, { x, y, rot: 0 }); g.restore();
  }
  for (const a of ACT) { if (t < a.t0) continue; if (a.a === 'word') word(a, t); else if (a.a === 'sym') sym(a, t, J[a.who]); else if (a.a === 'splash') splash(a, t); else if (a.a === 'sparks') sparks(a, t); }
  g.setTransform(1, 0, 0, 1, 0, 0);
  titles(t); endCard(t); if (t < END) captions(t);
}
window.EV = EV.sort((a, b) => a.t - b.t); window.DUR = DUR; window.render = render;
render(+(Q.get('t') ?? 3));
window.READY = true;
