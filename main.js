// Maple Corner: one episode file (episodes/<id>.json) → a story on the corner. ?fmt=long 1920x1080, ?fmt=short 1080x1920
// (only beats with "short": true). Page contract (core/README.md): window.READY, render(t), DUR, EV.
import * as THREE from 'three';
import { Diorama, setHalftone, clamp01, lerp, FRAME, W as PW, H as PH, SHORT, SUN } from './memphis.js';
import { person } from './people.js';
import { build, tick, SPOT, PROP, V3 } from './place.js';

const Q = new URLSearchParams(location.search), EPID = Q.get('ep') || 'ep001', FPS = 30;
const EP = await (await fetch(`episodes/${EPID}.json`)).json();
const VDUR = await (await fetch(`episodes/${EPID}/voice/dur.json`)).json();
const dio = new Diorama(document.getElementById('gl'), document.getElementById('c').getContext('2d'));
const WORLD = new THREE.Group(); dio.scene.add(WORLD); setHalftone(1);
build(WORLD);
const c01 = clamp01, sm = (x) => { x = c01(x); return x * x * (3 - 2 * x); }, seg = (t, a, b) => c01((t - a) / (b - a || 1e-9));
const io = (x) => { x = c01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const backOut = (x) => { x = c01(x); const s = 1.9; return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
const P = (v) => typeof v === 'string' ? SPOT[v] : v;   // a spot name or [x, z]

// ===================== timeline (one beat = one spoken line) =====================
const GAP = 0.35, T0 = 1.4, BEAT = {};
let T = T0;
for (const b of EP.beats) { b.inc = !SHORT || !!b.short; b.t0 = T; b.d = b.inc ? Math.max(b.hold || 0, VDUR[b.id] + GAP) : 0; T += b.d; BEAT[b.id] = b; }
const END = T + 0.3, DUR = END + 3.2;
const tAt = (spec, b) => { if (typeof spec === 'number') return b.t0 + (b.inc ? spec : 0); const m = /^(\w+)\+([\d.]+)$/.exec(spec), bb = BEAT[m[1]]; return bb.t0 + (bb.inc ? +m[2] : 0); };
const DEF = { walk: 2, wave: 1.4, cheer: 1.4, jump: 0.8, panic: 2, shrug: 1.6, facepalm: 2.2, tap: 2, look: 0.5, lie: 0.8, stand: 0.8, squash: 1.1 };
const ACT = [];
for (const b of EP.beats) for (const a of b.do || []) { a.t0 = tAt(a.at ?? 0, b); a.t1 = a.t0 + (b.inc ? (a.d ?? DEF[a.a] ?? 1) : 0.01); ACT.push(a); }
ACT.sort((x, y) => x.t0 - y.t0);
const EV = [];
for (const b of EP.beats) if (b.inc) EV.push({ t: b.t0, type: 'vo', id: b.id, who: b.who });
const SFX = { walk: 'steps', jump: 'boing', panic: 'panic', cheer: 'cheer', facepalm: 'slap', shrug: 'shrug', wave: 'sym', squash: 'squash', lie: 'whoosh', stand: 'whoosh' };
for (const a of ACT) if (SFX[a.a] && a.t1 - a.t0 > 0.02 && !EP.cast[a.who]?.ghost) EV.push({ t: a.t0, t1: a.t1, type: SFX[a.a] });
EV.push({ t: END, type: 'end' });

// ===================== cast =====================
// a ghost is a shadow with a life of its own: a flat 2D figure lying on the ground (purple, halftone, like every shadow in the style),
// cast away from the sun from wherever it stands. copy {of, until, lag}: it mimics another one until then.
const AWAY = Math.atan2(-SUN.z, -SUN.x);   // ground direction a shadow points (away from the sun)
function shadowSprite(k) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const L = 4.4 * k, Wd = L / 2;                            // metres: long late-afternoon shadow
  const m = new THREE.Mesh(new THREE.PlaneGeometry(Wd, L).translate(0, L / 2, 0).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: '#FFFFFF' }));
  m.userData.noOutline = true; m.castShadow = m.receiveShadow = false; m.renderOrder = 2; WORLD.add(m);
  return { m, cv, g: cv.getContext('2d'), tex };
}
function drawShadow(sp, q, ph, walking) {   // the figure in canvas space: feet at the bottom, head at the top
  const g = sp.g, H = 512, cx = 128; g.clearRect(0, 0, 256, 512);
  g.save(); g.fillStyle = 'rgba(88,64,160,0.5)'; g.strokeStyle = 'rgba(88,64,160,0.5)'; g.lineCap = 'round'; g.lineJoin = 'round';
  const curl = q.lie;   // lying in the sun: the shadow curls up into a round puddle
  g.translate(cx, H); g.scale(1 + curl * 0.6, 1 - curl * 0.55); g.translate(-cx, -H);
  const hip = [cx + q.jx * 40, H - 210 - q.y * 60], neck = [cx + q.jx * 40 + q.tilt * 60, H - 380 - q.y * 60], sw = walking ? Math.sin(ph) : 0;
  g.lineWidth = 74; g.beginPath(); g.moveTo(...hip); g.lineTo(...neck); g.stroke();
  g.lineWidth = 46; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(hip[0] + s * 12, hip[1]); g.lineTo(cx + s * 26 + s * sw * 40, H - 18 + Math.abs(sw) * 6); g.stroke(); }
  g.lineWidth = 38; for (const [s, a, f] of [[-1, q.aL, q.fL], [1, q.aR, q.fR]]) { const ang = a + f * 0.5, sh = [neck[0] + s * 22, neck[1] + 18]; g.beginPath(); g.moveTo(...sh); g.lineTo(sh[0] + s * Math.sin(ang) * 150, sh[1] + Math.cos(ang) * 150); g.stroke(); }
  g.beginPath(); g.arc(neck[0], neck[1] - 62, 66, 0, 7); g.fill();
  // halftone: light dots punched into the shade, like the print shadows around it
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.55)';
  for (let y = 8; y < H; y += 22) for (let x = (y / 22) % 2 ? 11 : 0; x < 256; x += 22) { g.beginPath(); g.arc(x, y, 4.2, 0, 7); g.fill(); }
  g.restore(); sp.tex.needsUpdate = true;
}
const CAST = Object.entries(EP.cast).map(([id, c]) => {
  const at = P(c.at), base = { id, x0: at[0], z0: at[1], h0: c.face !== undefined ? c.face : Math.PI / 2, ghost: !!c.ghost, copy: c.copy };
  if (c.ghost) return { ...base, sp: shadowSprite(c.scale || 1) };
  const p = person(WORLD, { col: c.col || '#FF5A5F', hat: c.hat });
  p.g.traverse((o) => { if (o.isMesh) o.castShadow = !c.noShadow; });
  return { ...base, p };
});
const CI = Object.fromEntries(CAST.map((c) => [c.id, c]));
for (const c of CAST) if (c.copy) c.copy.t = tAt(c.copy.until, BEAT[c.copy.until.split('+')[0]]);

// where someone stands and which way they face at t; walking: phase of the step
function place(c, t) {
  const cp = c.copy;
  if (cp && t < cp.t) return place(CI[cp.of], t - (cp.lag ?? 0.15));
  let s = cp ? { ...place(CI[cp.of], cp.t - (cp.lag ?? 0.15)), walking: null } : { x: c.x0, z: c.z0, h: c.h0, walking: null };
  for (const a of ACT) {
    if (a.who !== c.id || t < a.t0) continue;
    if (a.a === 'walk') {
      const to = P(a.to), fx = s.x, fz = s.z, u = seg(t, a.t0, a.t1), k = sm(u), dist = Math.hypot(to[0] - fx, to[1] - fz);
      s = { x: lerp(fx, to[0], k), z: lerp(fz, to[1], k), h: dist > 0.01 ? Math.atan2(to[1] - fz, to[0] - fx) : s.h, walking: u < 1 ? { ph: dist * k * 2.6 } : null };
      if (u >= 1 && a.face !== undefined) s.h = a.face;
    } else if (a.a === 'look') {
      const tg = a.at_who ? place(CI[a.at_who], a.t0) : null, to = tg ? [tg.x, tg.z] : P(a.to), h1 = Math.atan2(to[1] - s.z, to[0] - s.x);
      let dh = h1 - s.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); s = { ...s, h: s.h + dh * sm(seg(t, a.t0, a.t1)) };
    }
  }
  return s;
}
const env = (t, a, r = 0.22) => sm(seg(t, a.t0, a.t0 + r)) * (1 - sm(seg(t, a.t1 - r, a.t1)));
// the body: arms raised sideways (aL, aR), swung forward (fL, fR), hop height, tilt, lying down
function pose(c, t) {
  if (c.copy && t < c.copy.t) return pose(CI[c.copy.of], t - (c.copy.lag ?? 0.15));
  const q = { aL: 0.12, aR: 0.12, fL: 0, fR: 0, y: 0, tilt: 0, lie: 0, sx: 1, sy: 1, jx: 0 };
  q.y = 0.012 * Math.sin(t * 2.2 + c.x0);
  for (const a of ACT) {
    if (a.who !== c.id || t < a.t0) continue;
    if (a.a === 'lie') q.lie = sm(seg(t, a.t0, a.t1));
    if (a.a === 'stand') q.lie = 1 - sm(seg(t, a.t0, a.t1));
    if (t >= a.t1) continue;
    const u = seg(t, a.t0, a.t1), w = env(t, a), tt = t - a.t0;
    switch (a.a) {
      case 'wave': q.aR = lerp(q.aR, 2.6 + 0.35 * Math.sin(tt * 12), w); break;
      case 'cheer': q.aL = lerp(q.aL, 2.7 + 0.2 * Math.sin(tt * 10), w); q.aR = lerp(q.aR, 2.7 + 0.2 * Math.sin(tt * 10 + 1), w); q.y += w * 0.12 * Math.abs(Math.sin(tt * 8)); break;
      case 'jump': { const k = seg(u, 0.25, 0.85); q.y += 0.9 * Math.sin(Math.PI * k); const sq = u < 0.25 ? 0.18 * Math.sin(Math.PI * u / 0.25) : u > 0.85 ? 0.14 * Math.sin(Math.PI * (u - 0.85) / 0.15) : 0; q.sy = 1 - sq; q.sx = 1 + sq * 0.6; q.aL = q.aR = lerp(0.12, 2.3, Math.sin(Math.PI * k)); break; }
      case 'panic': q.aL = lerp(q.aL, 2.4 + 0.7 * Math.sin(tt * 17), w); q.aR = lerp(q.aR, 2.4 + 0.7 * Math.sin(tt * 17 + 2), w); q.jx = w * 0.25 * Math.sin(tt * 9); q.y += w * 0.1 * Math.abs(Math.sin(tt * 14)); break;
      case 'shrug': q.aL = lerp(q.aL, 0.95, w); q.aR = lerp(q.aR, 0.95, w); q.fL = q.fR = 0.5 * w; q.tilt = 0.12 * w; q.y += 0.06 * w; break;
      case 'facepalm': q.fR = lerp(0, 2.55, w); q.aR = lerp(q.aR, 0.35, w); q.tilt = -0.18 * w; break;
      case 'tap': q.y += 0.06 * Math.max(0, Math.sin(tt * 10)) * w; q.tilt = 0.06 * Math.sin(tt * 1.4) * w; break;
      case 'squash': break;
    }
  }
  return q;
}
function setRig(c, t) {
  const s = place(c, t), q = pose(c, t), p = c.p;
  if (c.sp) { c.sp.m.position.set(s.x, 0.2, s.z); c.sp.m.rotation.y = Math.atan2(-Math.cos(AWAY), -Math.sin(AWAY)); drawShadow(c.sp, q, s.walking ? s.walking.ph : 0, !!s.walking); return s; }
  const ph = s.walking ? s.walking.ph : 0, wk = s.walking ? 1 : 0;
  p.g.position.set(s.x + q.jx * Math.cos(s.h + 1.57), 0.15 + q.y + wk * Math.abs(Math.sin(ph)) * 0.08 + q.lie * 0.15, s.z + q.jx * Math.sin(s.h + 1.57));
  p.g.rotation.set(0, -s.h, 0); p.g.scale.set(q.sx, q.sy, q.sx);
  p.body.rotation.z = wk * Math.sin(ph) * 0.06;
  p.body.rotation.x = q.tilt; p.head.position.y = 1.72; p.head.rotation.z = q.tilt;
  p.legs[0].rotation.z = wk * Math.sin(ph) * 0.5; p.legs[1].rotation.z = -wk * Math.sin(ph) * 0.5;
  p.arms[0].rotation.set(q.aL, 0, -wk * Math.sin(ph) * 0.45 + q.fL); p.arms[1].rotation.set(-q.aR, 0, wk * Math.sin(ph) * 0.45 + q.fR);
  if (q.lie > 0) { p.g.rotation.z = q.lie * 1.52; p.g.position.y += q.lie * 0.25; }
  return s;
}

// ===================== camera: each beat may push in to a spot ([spot, distance] or [x, z, distance]) =====================
const DIR = V3(0.38, 0.8, 1).normalize(), KS = SHORT ? 1.55 : 1;
const camKey = (c) => { const [x, z, d] = typeof c[0] === 'string' ? [...SPOT[c[0]], c[1]] : c; return { x, z, d }; };
const CAMS = [{ t: 0, ...camKey(EP.open || ['center', 95]), dur: 0.01 }];
for (const b of EP.beats) if (b.cam && b.inc) CAMS.push({ t: b.t0, ...camKey(b.cam), dur: b.cam_s ?? 1.6 });
CAMS.push({ t: END - 0.6, ...camKey(EP.close || ['center', 95]), dur: 3.2 });
function camAt(t) {
  let x = CAMS[0].x, z = CAMS[0].z, d = CAMS[0].d;
  for (const c of CAMS) if (t >= c.t) { const u = io(seg(t, c.t, c.t + c.dur)); x = lerp(x, c.x, u); z = lerp(z, c.z, u); d = Math.exp(lerp(Math.log(d), Math.log(c.d), u)); }
  if (t < 4) d *= 1 + 0.12 * (1 - sm(t / 4));                     // the opening settles in
  const look = V3(x, 1.0 + d * 0.01, z), drift = 0.015 * Math.sin(t * 0.13);
  const dir = DIR.clone().applyAxisAngle(V3(0, 1, 0), drift);
  return { pos: look.clone().addScaledVector(dir, d * KS), look };
}

// ===================== type under the frame (STYLE §4): title / the spoken line / small data =====================
const K = SHORT ? 1.9 : 1, CX = PW / 2, Y0 = FRAME.cy + FRAME.hh + 64 * (SHORT ? 1.3 : 1);
const TITLE = `Maple Corner · ${EP.title}`, DATA = EP.data || `DAY ${String(+EPID.replace(/\D/g, '') || 1).padStart(2, '0')} · MAPLE CORNER`;
function wrapLines(g, s, maxW) { const out = []; let line = ''; for (const w of s.split(' ')) { const tr = line ? line + ' ' + w : w; if (g.measureText(tr).width > maxW && line) { out.push(line); line = w; } else line = tr; } if (line) out.push(line); return out; }
function lineAt(t) {   // the beat being spoken; it stays until the next one starts
  let cur = null; for (const b of EP.beats) if (b.inc && t >= b.t0 - 0.2) cur = b; return cur && t < END ? cur : null;
}
function type(g, t, base) {
  if (base <= 0) return;
  g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const mx = CX, my = Y0; g.globalAlpha = base;
  g.fillStyle = '#FFC93C'; g.beginPath(); g.arc(mx - 24 * K, my, 5 * K, 0, 7); g.fill();
  g.fillStyle = '#FF7FAA'; g.beginPath(); g.moveTo(mx - 5.5 * K, my + 4.5 * K); g.lineTo(mx, my - 5.5 * K); g.lineTo(mx + 5.5 * K, my + 4.5 * K); g.closePath(); g.fill();
  g.strokeStyle = '#2E5BE6'; g.lineWidth = 2.2 * K; g.lineCap = 'round'; g.beginPath(); g.moveTo(mx + 16 * K, my); g.lineTo(mx + 20 * K, my - 3.5 * K); g.lineTo(mx + 24.5 * K, my + 3.5 * K); g.lineTo(mx + 29 * K, my); g.stroke();
  g.fillStyle = '#2B2840'; g.font = `600 ${25 * K}px IT, sans-serif`; g.fillText(TITLE, CX, Y0 + 34 * K);
  // the spoken line cross-fades (0.25 s out, 0.25 s in) when the speaker changes
  const b = lineAt(t);
  if (b) {
    const a = base * sm(seg(t, b.t0 - 0.2, b.t0 + 0.05)) * (1 - sm(seg(t, b.t0 + b.d - 0.25, b.t0 + b.d))) || 0;
    const who = b.who === 'N' ? '' : (EP.names?.[b.who] || b.who).toUpperCase() + ':  ';
    g.globalAlpha = Math.max(a, 0); g.font = `${b.who === 'N' ? 400 : 600} ${22 * K}px IT, sans-serif`; g.fillStyle = b.who === 'N' ? '#5E5A78' : '#25214A';
    const lines = wrapLines(g, who + (b.who === 'N' ? b.text : `“${b.text}”`), SHORT ? 940 : 1700);
    lines.forEach((ln, i) => g.fillText(ln, CX, Y0 + (64 + i * 30) * K));
  }
  g.globalAlpha = base; g.fillStyle = '#B7B4C6'; g.font = `400 ${15 * K}px PM, monospace`; g.fillText(DATA, CX, Y0 + (SHORT ? 156 : 91) * K);
  g.restore();
}
function endCard(g, t) {   // after the frame draws in: what happens tomorrow
  const a = sm(seg(t, END + 1.0, END + 1.6)); if (a <= 0) return;
  g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.fillStyle = '#B7B4C6'; g.font = `400 ${16 * K}px PM, monospace`; g.fillText('MAPLE CORNER · A NEW STORY EVERY DAY', CX, PH / 2 - 60 * K);
  g.fillStyle = '#2B2840'; g.font = `600 ${40 * K}px IT, sans-serif`; wrapLines(g, EP.next, SHORT ? 900 : 1500).forEach((ln, i) => g.fillText(ln, CX, PH / 2 + i * 52 * K));
  g.restore();
}

// ===================== frame =====================
function squash(t) {   // a landmark squats and springs back (STYLE §8)
  for (const a of ACT) if (a.a === 'squash' && PROP[a.prop]) {
    const g = PROP[a.prop]; let sy = 1;
    if (t > a.t0 && t < a.t0 + 0.4) sy = 1 - 0.2 * io(seg(t, a.t0, a.t0 + 0.4)); else if (t >= a.t0 + 0.4 && t < a.t0 + 1.1) sy = lerp(0.8, 1, backOut(seg(t, a.t0 + 0.4, a.t0 + 1.0)));
    if (t > a.t0 && t < a.t0 + 1.1) g.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
  }
}
function render(t) {
  tick(t); squash(t);
  for (const c of CAST) setRig(c, t);
  const c = camAt(t);
  dio.cam.fov = 30; dio.cam.position.copy(c.pos); dio.cam.lookAt(c.look); dio.cam.updateProjectionMatrix();
  dio.fitShadow(V3(c.look.x, 0, c.look.z), 40);
  const R = Math.hypot(FRAME.hw, FRAME.hh) + 200;
  let grow = 1e9;
  if (t < 1.3) grow = R * Math.pow(t / 1.3, 0.8); else if (t > END) grow = R * (1 - io((t - END) / 0.95));
  dio.render(t, Math.round(t * 60), { grow });
  const base = Math.min(sm(seg(t, 0.9, 1.6)), 1 - sm(seg(t, END, END + 0.7)));
  type(dio.ctx, t, base); endCard(dio.ctx, t);
}
window.EV = EV.sort((a, b) => a.t - b.t); window.DUR = DUR; window.render = render;
await Promise.all(['600 25px IT', '400 22px IT', '400 15px PM'].map((f) => document.fonts.load(f, 'Aa')));
render(+(Q.get('t') ?? 3));
window.READY = true;
// fonts.py markers (it collects Chinese characters only between these; this film has none)
const TEXT = [];
const TITLE_ = '';
