// Maple Corner (3D): episodes/<id>.json → a story on a real-looking street corner, 2D characters standing in it.
// ?fmt=short 1080x1920 (beats with "short": true), ?fmt=long 1920x1080. Page contract: window.READY, render(t), DUR, EV.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { makePost } from '/core/three/post.js';
import { build, tick, SPOT, PROP, V3 } from './scene.js';
import { draw, LOOKS, CW, CH, setStyle } from './chars.js';

const Q = new URLSearchParams(location.search), EPID = Q.get('ep') || 'ep001', SHORT = Q.get('fmt') === 'short';
const W = SHORT ? 1080 : 1920, H = SHORT ? 1920 : 1080;
const EP = await (await fetch(`episodes/${EPID}.json`)).json();
const VDUR = await (await fetch(`episodes/${EPID}/voice/dur.json`)).json();
setStyle(EP.style || 'A');   // the cast's face design (chars.js STYLES)
const gl = document.getElementById('gl'), out = document.getElementById('c'), g2 = out.getContext('2d');
for (const c of [gl, out]) { c.width = W; c.height = H; }
const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(SHORT ? 46 : 32, W / H, 0.1, 600);
const sky = await new RGBELoader().loadAsync('assets/sky.hdr'); sky.mapping = THREE.EquirectangularReflectionMapping;
scene.background = sky; scene.environment = sky; scene.fog = new THREE.Fog('#D9E6F2', 40, 170); scene.backgroundIntensity = 1.0; scene.environmentIntensity = 0.45;
const SUN = V3(-0.88, 0.42, 0.14).normalize();   // low afternoon sun from the left: every shadow lies long to the right, on the ground in view
const SUN_YAW = Math.atan2(SUN.x, SUN.z);
const AWAY = Math.atan2(-SUN.z, -SUN.x);   // ground direction every shadow points
const groundY = (x, z) => (x > 2 && x < 24 && z > 7.2 && z < 19.2) ? 0.12 : (Math.abs(z) > 4.1 && Math.abs(z) < 7) || (Math.abs(x) > 4 && Math.abs(x) < 7 && z < -4) ? 0.15 : Math.abs(z) <= 4.1 || (Math.abs(x) < 4 && z < 0) ? 0.002 : 0;
const sun = new THREE.DirectionalLight('#FFDFA8', 3.8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target, new THREE.HemisphereLight('#CFE3FF', '#6F8F55', 0.18));
const VI = 'aăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậếềểễệốồổỗộớờởỡợứừửữựíìỉĩịýỳỷỹỵ₫';
if (EP.brand) await Promise.all(['800 96px CAP', '800 96px IT', '600 30px IT'].map((f) => document.fonts.load(f, 'Aa' + VI)));   // Vietnamese glyphs, before the shop sign is painted
await build(scene, EP.brand);
const post = makePost(renderer, scene, camera, W, H, { ssaa: 1, ao: false });
post.bloom.strength = 0.12; post.bloom.threshold = 1.2;
Object.assign(post.vig.uniforms, { amt: { value: 0.3 }, warm: { value: 0.35 }, contrast: { value: 0.22 }, sat: { value: 1.2 }, fade: { value: 1 } });
await document.fonts.load('800 96px CAP'); await document.fonts.load('600 30px IT');

const c01 = (x) => Math.max(0, Math.min(1, x)), lerp = (a, b, u) => a + (b - a) * u, sm = (x) => { x = c01(x); return x * x * (3 - 2 * x); };
const seg = (t, a, b) => c01((t - a) / (b - a || 1e-9)), io = (x) => { x = c01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const backOut = (x) => { x = c01(x); const s = 1.9; return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
const P = (v) => typeof v === 'string' ? SPOT[v] : v;

// ===================== timeline: one beat = one spoken line =====================
const GAP = 0.3, T0 = 0.8, BEAT = {};
let T = T0;
for (const b of EP.beats) { b.inc = !SHORT || !!b.short; b.t0 = T; b.d = b.inc ? Math.max(b.hold || 0, VDUR[b.id] + GAP) : 0; T += b.d; BEAT[b.id] = b; }
const END = T + 0.3, DUR = END + 2.8;
const tAt = (spec, b) => { if (typeof spec === 'number') return b.t0 + (b.inc ? spec : 0); const m = /^(\w+)\+([\d.]+)$/.exec(spec), bb = BEAT[m[1]]; return bb.t0 + (bb.inc ? +m[2] : 0); };
const DEF = { float: 3, walk: 2, wave: 1.4, cheer: 1.4, jump: 0.8, panic: 2, shrug: 1.6, facepalm: 2.2, tap: 2, look: 0.5, lie: 0.8, stand: 0.8, squash: 1.1 };
const ACT = [];
for (const b of EP.beats) for (const a of b.do || []) { a.t0 = tAt(a.at ?? 0, b); a.t1 = a.until ? tAt(a.until, BEAT[a.until.split('+')[0]]) : a.t0 + (b.inc ? (a.d ?? DEF[a.a] ?? 1) : 0.01); if (a.t1 <= a.t0) a.t1 = a.t0 + 0.01; ACT.push(a); }   // until: an end anchored to another beat
ACT.sort((x, y) => x.t0 - y.t0);
const EV = [];
for (const b of EP.beats) if (b.inc) { EV.push({ t: b.t0, type: 'vo', id: b.id, who: b.who, thought: !!b.thought }); if (b.thought) EV.push({ t: b.t0 - 0.05, t1: b.t0 + 0.3, type: 'sym' }); }
const SFX = { walk: 'steps', jump: 'boing', panic: 'panic', cheer: 'cheer', facepalm: 'slap', shrug: 'shrug', wave: 'sym', squash: 'squash', lie: 'whoosh', stand: 'whoosh' };
for (const a of ACT) if (SFX[a.a] && a.t1 - a.t0 > 0.02 && !EP.cast[a.who]?.ghost) EV.push({ t: a.t0, t1: a.t1, type: SFX[a.a] });
EV.push({ t: END, type: 'end' });

// ===================== cast: canvas billboards that cast real shadows =====================
const HGT = 2.07;   // metres from shoe to the top of the head
const CAST = Object.entries(EP.cast).map(([id, c]) => {
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const w = HGT * CW / CH * (c.scale || 1), h = HGT * (c.scale || 1);
  const geo = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: c.ghost ? 0.02 : 0.4, side: THREE.DoubleSide, depthWrite: !c.ghost });
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = false; if (c.ghost) m.renderOrder = 3; scene.add(m);
  // the shadow: an invisible copy of the figure turned toward the sun, so the shadow is the whole silhouette whatever the camera does
  let sc = null;
  if (!c.ghost && !c.noShadow) {
    sc = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, map: tex, alphaTest: 0.4, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }));
    sc.castShadow = true; sc.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4 }); scene.add(sc);
  }
  const at = P(c.at);
  return { id, m, sc, lying: !!c.lying, cv, g: cv.getContext('2d'), tex, look: LOOKS[c.look || id] || LOOKS.guest, x0: at[0], z0: at[1], h0: c.face ?? 0, ghost: !!c.ghost, copy: c.copy };
});
const CI = Object.fromEntries(CAST.map((c) => [c.id, c]));
const cloudTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 200; const x = c.getContext('2d');
  x.fillStyle = '#FFFFFF'; x.strokeStyle = '#2B2233'; x.lineWidth = 8;
  const blob = () => { x.beginPath(); for (const [cx, cy, r] of [[70, 80, 46], [128, 60, 56], [186, 80, 46], [100, 112, 44], [160, 112, 44]]) { x.moveTo(cx + r, cy); x.arc(cx, cy, r, 0, 7); } };
  blob(); x.stroke(); blob(); x.fill();
  for (const [cx, cy, r] of [[60, 160, 16], [36, 186, 10]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.stroke(); }
  x.fillStyle = '#2B2233'; for (const cx of [100, 128, 156]) { x.beginPath(); x.arc(cx, 88, 9, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
for (const c of CAST) { c.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, depthWrite: false })); c.bubble.visible = false; c.bubble.renderOrder = 4; scene.add(c.bubble); }
function bubble(c, s, t) {   // pops up on the character's own thought lines
  const b = EP.beats.find((b) => b.inc && b.thought && b.who === c.id && t >= b.t0 - 0.15 && t < b.t0 + b.d - 0.1);
  if (!b) { c.bubble.visible = false; return; }
  const k = backOut(seg(t, b.t0 - 0.15, b.t0 + 0.2)) * (1 - sm(seg(t, b.t0 + b.d - 0.35, b.t0 + b.d - 0.1)));
  const h = (EP.cast[c.id].scale || 1) * HGT * (c.look.kind === 'dog' ? 0.42 : 0.98);
  const right = V3(camera.matrixWorld.elements[0], 0, camera.matrixWorld.elements[2]).normalize();
  c.bubble.position.set(s.x, 0.15 + h + 0.35, s.z).addScaledVector(right, 0.45); c.bubble.scale.set(0.95 * k, 0.74 * k, 1); c.bubble.visible = k > 0.02;
}
const SHOFF = EP.shadowsOff && EP.shadowsOff.map((sp) => tAt(sp, BEAT[sp.split('+')[0]]));
for (const c of CAST) if (c.copy) c.copy.t = tAt(c.copy.until, BEAT[c.copy.until.split('+')[0]]);

function place(c, t) {   // where someone stands, which way they face (radians in xz), walking phase
  const cp = c.copy;
  if (cp && t < cp.t) return place(CI[cp.of], t - (cp.lag ?? 0.15));
  let s = cp ? { ...place(CI[cp.of], cp.t - (cp.lag ?? 0.15)), walking: null } : { x: c.x0, z: c.z0, h: c.h0, walking: null };
  for (const a of ACT) {
    if (a.who !== c.id || t < a.t0) continue;
    if (a.a === 'walk') {
      const to = P(a.to), fx = s.x, fz = s.z, u = seg(t, a.t0, a.t1), k = sm(u), dist = Math.hypot(to[0] - fx, to[1] - fz);
      s = { x: lerp(fx, to[0], k), z: lerp(fz, to[1], k), h: dist > 0.01 ? Math.atan2(to[1] - fz, to[0] - fx) : s.h, walking: u < 1 ? { ph: dist * k * 3.2 } : null };
      if (u >= 1 && a.face !== undefined) s.h = a.face;
    } else if (a.a === 'look') {
      const tg = a.at_who ? place(CI[a.at_who], a.t0) : null, to = tg ? [tg.x, tg.z] : P(a.to), h1 = Math.atan2(to[1] - s.z, to[0] - s.x);
      let dh = h1 - s.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); s = { ...s, h: s.h + dh * sm(seg(t, a.t0, a.t1)) };
    }
  }
  return s;
}
const env = (t, a, r = 0.2) => sm(seg(t, a.t0, a.t0 + r)) * (1 - sm(seg(t, a.t1 - r, a.t1)));
const MOOD = { panic: 'panic', cheer: 'happy', jump: 'happy', shrug: 'flat', facepalm: 'closed', tap: 'annoyed', wave: 'happy', lie: 'closed' };
function lieAt(c, t) { let v = c.lying ? 1 : 0; for (const a of ACT) if (a.who === c.id && t >= a.t0 && (a.a === 'lie' || a.a === 'stand')) { const u = sm(seg(t, a.t0, a.t1)); v = a.a === 'lie' ? Math.max(v, u) : Math.min(v, 1 - u); } return v; }
function pose(c, t) {
  if (c.copy && t < c.copy.t) return { ...pose(CI[c.copy.of], t - (c.copy.lag ?? 0.15)), lie: lieAt(c, t) };
  const q = { aL: 0.18, aR: 0.18, fL: 0, fR: 0, y: 0, tilt: 0, lie: 0, mood: null };
  q.y = 0.008 * Math.sin(t * 2.2 + c.x0);
  q.lie = lieAt(c, t);
  for (const a of ACT) {
    if (a.who !== c.id || t < a.t0) continue;
    if (t >= a.t1) continue;
    const u = seg(t, a.t0, a.t1), w = env(t, a), tt = t - a.t0;
    if (MOOD[a.a] && w > 0.3) q.mood = MOOD[a.a];
    switch (a.a) {
      case 'wave': q.aR = lerp(q.aR, 2.5 + 0.35 * Math.sin(tt * 12), w); break;
      case 'cheer': q.aL = lerp(q.aL, 2.6 + 0.2 * Math.sin(tt * 10), w); q.aR = lerp(q.aR, 2.6 + 0.2 * Math.sin(tt * 10 + 1), w); q.y += w * 0.06 * Math.abs(Math.sin(tt * 8)); break;
      case 'jump': { const k = seg(u, 0.2, 0.85); q.y += 0.55 * Math.sin(Math.PI * k); q.aL = q.aR = lerp(0.18, 2.4, Math.sin(Math.PI * k)); break; }
      case 'panic': q.aL = lerp(q.aL, 2.4 + 0.7 * Math.sin(tt * 17), w); q.aR = lerp(q.aR, 2.4 + 0.7 * Math.sin(tt * 17 + 2), w); q.tilt = w * 0.12 * Math.sin(tt * 9); q.y += w * 0.05 * Math.abs(Math.sin(tt * 14)); break;
      case 'shrug': q.aL = lerp(q.aL, 1.25, w); q.aR = lerp(q.aR, 1.25, w); q.tilt = 0.1 * w; q.y += 0.02 * w; break;
      case 'facepalm': q.fR = 1 + w; q.aR = lerp(q.aR, 0.8, w); q.tilt = -0.12 * w; break;
      case 'float': q.y += w * (0.7 + 0.08 * Math.sin(tt * 3.1 + c.x0)); q.aL = lerp(q.aL, 0.9, w); q.aR = lerp(q.aR, 0.9, w); break;   // no shadow: nothing seems to touch the ground
      case 'tap': q.y += 0.025 * Math.max(0, Math.sin(tt * 10)) * w; q.tilt = 0.05 * Math.sin(tt * 1.4) * w; break;
    }
  }
  return q;
}
function talkAt(c, t) {   // mouth opening while this character's own line plays
  for (const b of EP.beats) if (b.inc && !b.thought && b.who === c.id && t >= b.t0 && t < b.t0 + VDUR[b.id]) return 0.25 + 0.75 * Math.abs(Math.sin((t - b.t0) * 13) * Math.sin((t - b.t0) * 5.3 + 1));
  return 0;
}
function setRig(c, t) {
  const s = place(c, t), q = pose(c, t);
  const toCam = Math.atan2(camera.position.x - s.x, camera.position.z - s.z);
  const gy = groundY(s.x, s.z), away = Math.atan2(-Math.cos(AWAY), -Math.sin(AWAY));
  let dy = away - toCam; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  c.m.position.set(s.x, gy + 0.006 * q.lie, s.z); c.m.rotation.set(-q.lie * Math.PI / 2, toCam + dy * q.lie, 0, 'YXZ'); c.m.scale.set(1, 1 + 1.2 * q.lie, 1);
  if (c.ghost) c.m.material.opacity = lerp(0.88, 0.6, q.lie);
  // which way the drawing faces on screen: the walk/look heading projected onto the camera's right vector
  const right = V3(Math.cos(toCam), 0, -Math.sin(toCam)), dir = Math.cos(s.h) * right.x + Math.sin(s.h) * right.z;
  if (c.sc) { c.sc.position.copy(c.m.position); c.sc.rotation.set(0, SUN_YAW, 0); }
  // life: listeners turn to whoever speaks, everyone startles when a thought slips out, talkers gesture, eyes blink
  const ph = c.x0 * 1.7 + c.z0, cur = EP.beats.find((b) => b.inc && t >= b.t0 && t < b.t0 + b.d), talking = talkAt(c, t) > 0;
  const looking = ACT.some((a) => a.who === c.id && a.a === 'look' && t >= a.t0 && t < a.t0 + 2.5);
  const busy = ACT.some((a) => a.who === c.id && a.a !== 'look' && a.a !== 'walk' && t >= a.t0 && t < a.t1);
  let d2 = dir, lookX = Math.min(1, Math.abs(dir) * 2 + 0.2);
  if (!s.walking && cur && !looking && !c.ghost) {
    if (cur.who === 'N' && cur.thought) lookX = 0;   // the narrator was heard: everyone stares into the camera
    else if (cur.who !== c.id && CI[cur.who] && !CI[cur.who].ghost) { const o = place(CI[cur.who], t), dx = (o.x - s.x) * right.x + (o.z - s.z) * right.z; if (Math.abs(dx) > 0.3) { d2 = dx; lookX = 1; } }
  }
  if (cur?.thought && cur.who !== c.id && t - cur.t0 < 1.1 && !busy) { q.mood = cur.who === 'N' ? 'panic' : q.mood || 'up'; if (t - cur.t0 < 0.45) q.y += 0.05 * Math.sin(Math.PI * (t - cur.t0) / 0.45); }
  if (talking && !busy) { q.aR += 0.6 * Math.max(0, Math.sin(t * 2.7 + ph)); q.aL += 0.3 * Math.max(0, Math.sin(t * 2.1 + ph + 1)); q.tilt += 0.05 * Math.sin(t * 3 + ph); }
  q.blink = ((t + ph * 3) % 3.4 + 3.4) % 3.4 < 0.12;
  draw(c.g, c.look, { ...q, lie: 0, walk: !!s.walking, ph: s.walking ? s.walking.ph : 0, dir: c.ghost ? 1 : d2 < -0.15 ? -1 : 1, lookX, talk: talkAt(c, t), t, sil: c.ghost, eyes: c.ghost ? 1 - q.lie : 0 });
  c.tex.needsUpdate = true;
  bubble(c, s, t);
  return s;
}

// ===================== camera: each beat may cut or glide to [spot, distance, yaw°] or [x, z, distance, yaw°] =====================
const camKey = (c) => { const [x, z, d, yaw, up] = typeof c[0] === 'string' ? [...SPOT[c[0]], c[1], c[2], c[3]] : c; return { x, z, d, yaw: ((yaw ?? 12) * Math.PI) / 180, up: up ?? 0 }; };   // up: extra camera height (m), to look down at the ground
const CAMS = [{ t: 0, ...camKey(EP.open || ['center', 42, 8]), dur: 0.01 }];
for (const b of EP.beats) if (b.cam && b.inc) CAMS.push({ t: b.t0, ...camKey(b.cam), dur: (b.cut ?? (EP.cuts && !b.cam_s)) ? 0.01 : (b.cam_s ?? 1.4) });   // EP.cuts: a hard cut on every beat, like Shorts
CAMS.push({ t: END - 0.4, ...camKey(EP.close || ['center', 42, 8]), dur: 2.6 });
function camAt(t) {
  let { x, z, d, yaw, up } = CAMS[0];
  for (const c of CAMS) if (t >= c.t) { const u = io(seg(t, c.t, c.t + c.dur)); x = lerp(x, c.x, u); z = lerp(z, c.z, u); d = Math.exp(lerp(Math.log(d), Math.log(c.d), u)); yaw = lerp(yaw, c.yaw, u); up = lerp(up, c.up, u); }
  const last = CAMS.filter((c) => t >= c.t).pop(); if (EP.cuts && last) d *= 1 - 0.07 * sm(seg(t, last.t, last.t + 4));   // a slow push-in inside every shot
  const breathe = 1 + 0.015 * Math.sin(t * 0.35), dd = d * breathe * (SHORT ? 1.05 : 1);
  const look = V3(x, 1.22 + dd * 0.025, z), hgt = 1.25 + dd * 0.16 + up;   // near eye level, like a person filming on the street
  return { pos: V3(x + Math.sin(yaw) * dd, hgt, z + Math.cos(yaw) * dd), look, d: dd };
}

// ===================== captions: big white words in the middle (Short) / a bold line at the bottom (long) =====================
function chunks(text) { const out = [], words = text.split(' '); let cur = []; for (const w of words) { cur.push(w); if (cur.join(' ').length > (EP.capLen || (SHORT ? 10 : 26)) || (EP.capLen ? /[.!?…]$/ : /[.,!?…]$/).test(w)) { out.push(cur.join(' ')); cur = []; } } if (cur.length) out.push(cur.join(' ')); return out; }
function wrap(g, s, max) { const out = []; let cur = ''; for (const w of s.split(' ')) { const tr = cur ? cur + ' ' + w : w; if (cur && g.measureText(tr).width > max) { out.push(cur); cur = w; } else cur = tr; } return [...out, cur]; }
function captions(t) {
  const b = EP.beats.find((b) => b.inc && t >= b.t0 && t < b.t0 + Math.max(VDUR[b.id] + 0.25, 0.9)); if (!b) return;
  const ch = chunks(b.text), tot = ch.reduce((s, c) => s + c.length + 3, 0), span = VDUR[b.id];
  let acc = 0, i = ch.length - 1; for (let k = 0; k < ch.length; k++) { acc += ch[k].length + 3; if (t < b.t0 + span * acc / tot) { i = k; break; } }
  const st = b.t0 + span * ch.slice(0, i).reduce((s, c) => s + c.length + 3, 0) / tot, pop = 0.82 + 0.18 * backOut(seg(t, st, st + 0.18));
  const size = SHORT ? 92 : 64, y = SHORT ? H * 0.64 : H - 120, col = b.thought ? '#A8DCFF' : b.who === 'N' ? '#FFFFFF' : b.who === 'shadow' ? '#C9B8FF' : '#FFE15A';
  g2.save(); g2.translate(W / 2, y); g2.scale(pop, pop); if (b.thought) g2.transform(1, 0, -0.18, 1, 0, 0); g2.font = `800 ${size}px CAP, IT, sans-serif`; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineJoin = 'round';
  g2.lineWidth = size * 0.22; g2.strokeStyle = '#111018'; g2.fillStyle = col;
  const ls = wrap(g2, ch[i], W * 0.86); for (const pass of ['strokeText', 'fillText']) ls.forEach((ln, k) => g2[pass](ln, 0, (k - (ls.length - 1) / 2) * size * 1.12));
  g2.restore();
}
function hud(t) {   // series tag, top-left; end card
  const a = sm(seg(t, 0.4, 1.0)) * (1 - sm(seg(t, END, END + 0.5)));
  g2.save(); g2.globalAlpha = a * 0.9; g2.font = `600 ${SHORT ? 30 : 24}px IT, sans-serif`; g2.fillStyle = '#FFFFFF'; g2.shadowColor = 'rgba(0,0,0,.55)'; g2.shadowBlur = 8;
  g2.fillText(EP.kicker || `MAPLE CORNER · DAY ${String(+EPID.replace(/\D/g, '')).padStart(2, '0')}`, SHORT ? 56 : 64, SHORT ? 120 : 70); g2.restore();
  const e = sm(seg(t, END + 0.2, END + 0.8)); if (e <= 0) return;
  g2.save(); g2.globalAlpha = e * 0.55; g2.fillStyle = '#0E0C16'; g2.fillRect(0, 0, W, H); g2.globalAlpha = e; g2.textAlign = 'center'; g2.lineJoin = 'round';
  const size = SHORT ? 76 : 64, lines = []; g2.font = `800 ${size}px CAP, IT, sans-serif`;
  for (const part of EP.next.split('\n')) lines.push(...wrap(g2, part, W * 0.82));   // \n: a forced line break
  lines.forEach((ln, i) => { const y = H / 2 + (i - (lines.length - 1) / 2) * size * 1.15; g2.lineWidth = size * 0.2; g2.strokeStyle = '#111018'; g2.strokeText(ln, W / 2, y); g2.fillStyle = '#FFE15A'; g2.fillText(ln, W / 2, y); });
  g2.restore();
}

function squash(t) {
  for (const a of ACT) if (a.a === 'squash' && PROP[a.prop] && t > a.t0 && t < a.t0 + 1.1) {
    const sy = t < a.t0 + 0.35 ? 1 - 0.18 * io(seg(t, a.t0, a.t0 + 0.35)) : lerp(0.82, 1, backOut(seg(t, a.t0 + 0.35, a.t0 + 1.0)));
    PROP[a.prop].scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
  }
}
function render(t) {
  tick(t); squash(t);
  const c = camAt(t);
  camera.position.copy(c.pos); camera.lookAt(c.look); camera.updateMatrixWorld();
  for (const ch of CAST) setRig(ch, t);
  sun.target.position.set(c.look.x, 0, c.look.z); sun.position.copy(sun.target.position).addScaledVector(SUN, 60);
  const r = Math.max(10, c.d * 0.9), sc = sun.shadow.camera; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix();
  post.dof.focus = camera.position.distanceTo(c.look); post.dof.aper = SHORT ? 3.2 : 4.5; post.dof.maxCoc = 14;
  post.vig.uniforms.fade.value = sm(seg(t, 0, 0.5));
  // EP.shadowsOff [from, to]: every cast shadow in the world fades out, then back in
  if (SHOFF) sun.shadow.intensity = 1 - sm(seg(t, SHOFF[0], SHOFF[0] + 0.9)) + sm(seg(t, SHOFF[1], SHOFF[1] + 0.9));
  post.composer.render();
  g2.drawImage(gl, 0, 0);
  if (t < END) captions(t);
  hud(t);
}
window.EV = EV.sort((a, b) => a.t - b.t); window.DUR = DUR; window.render = render;
render(+(Q.get('t') ?? 3));
window.READY = true;
