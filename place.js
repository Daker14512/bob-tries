// Maple Corner: the one place every episode happens in. A T-junction, a bakery, Bob's row of houses,
// a bus stop, Nei's house and a pocket park with a fountain. Built once; tick(t) moves the small things.
import * as THREE from 'three';
import { flat, mesh, box, rng } from './memphis.js';
import { person, walk } from './people.js';

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const R = rng(2027), rr = (a, b) => a + (b - a) * R();
const cache = new Map();
export const M = (hex, o = {}) => { const k = hex + JSON.stringify(o); if (!cache.has(k)) cache.set(k, flat(hex, o)); return cache.get(k); };
const lt = (hex, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color(k > 0 ? '#FFFFFF' : '#3A2F66'), Math.abs(k)).getHexString();

// named places an episode can walk to or point the camera at ([x, z]; the main street runs along x at z = 0)
export const SPOT = {
  center: [4, 2], bob_door: [11, -6.2], bob_house: [11, -11], corner: [4.6, -5.2], cross_n: [8, -5.2], cross_s: [8, 5.2],
  park: [13, 13], park_sun: [13.5, 16.5], bench: [16, 9.6], fountain: [9, 13], bus_stop: [-8, 5.4], bakery: [-11, -6.2],
  nei_house: [-18, 6.8], street: [0, 0], far_west: [-30, -5.2], far_east: [34, -5.2],
};
export const PROP = {};   // named groups an episode can squash, light or move

export function build(W) {
  // ground: warm grass far and wide, then the streets on top
  mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), M('#8EE3A0', { pat: 1, patCol: '#74D68A', patScale: 2.4 }), 0, 0, 0, W).castShadow = false;
  const road = M('#FFCFA8', { pat: 1, patCol: '#FFBF92', patScale: 1.6 }), walkM = M('#FFF2C9', { pat: 1, patCol: '#FFE3A0', patScale: 1.0 });
  const flatBox = (w, h, d, m, x, z, y = 0) => { const b = mesh(box(w, h, d), m, x, y, z, W); b.castShadow = false; return b; };
  flatBox(140, 0.06, 8, road, 0, 0);                               // main street
  flatBox(8, 0.06, 60, road, 0, -34);                              // side street, away from the camera
  for (const s of [-1, 1]) flatBox(140, 0.16, 2.6, walkM, 0, s * 5.3);                       // sidewalks
  flatBox(2.6, 0.16, 56, walkM, -5.3, -34.6); flatBox(2.6, 0.16, 56, walkM, 5.3, -34.6);
  for (let x = -66; x < 70; x += 5) if (Math.abs(x) > 6) flatBox(2.4, 0.08, 0.28, M('#FFD234'), x, 0);   // centre dashes
  for (let z = -3.2; z <= 3.3; z += 0.8) flatBox(2.2, 0.09, 0.42, M('#FFFFFF'), 8, z);                    // crossing
  // the pocket park: a lawn with a path, a fountain, a bench and five kinds of tree
  flatBox(22, 0.1, 14, M('#5EDFB0', { pat: 1, patCol: '#86EBC4', patScale: 0.9 }), 13.5, 14.2);
  flatBox(1.8, 0.12, 13, walkM, 8, 13.6);
  fountain(W, 9, 13); bench(W, 16, 10.6);
  tree(W, 3.2, 20.5, 'round', ['#2FCB7A', '#7BE3A0']); tree(W, 25, 19.5, 'cloud', ['#FF7EB3', '#FFB8D9']); tree(W, 23, 9.5, 'cone', ['#14B8A0', '#62E0C8'], 0.9);
  tree(W, 21.5, 13.6, 'egg', ['#FFD234', '#FFE680'], 0.9); tree(W, 22.5, 20.5, 'column', ['#2F9C6A', '#5FD08E'], 0.85);
  // north side: the bakery on the far corner, Bob's house and a neighbour across the side street
  house(W, -11, -11.5, 7.6, 6, { wall: '#FFB8D9', roof: ['#FF5A5F', '#FFE0DF'], shop: 'BAKERY', two: true });
  PROP.bob_house = house(W, 11, -11.5, 7.2, 6, { wall: '#FFEFA8', roof: ['#2F5BFF', '#FFFFFF'], door: '#FF5A5F' });
  house(W, 20.5, -11.5, 7.4, 6, { wall: '#B9A0FF', roof: ['#14B8A0', '#B8F0DC'], two: true });
  house(W, -20.5, -11.5, 7.4, 6, { wall: '#5CC8FF', roof: ['#FFD234', '#F39C12'] });
  house(W, 30, -11.5, 7.4, 6, { wall: '#FF9C6B', roof: ['#4A4468', '#8D86C0'] });
  // south side: the bus stop and Nei's house
  busStop(W, -8, 7.4);
  PROP.nei_house = house(W, -18.5, 12, 7.2, 6, { wall: '#5EDFB0', roof: ['#FF5A5F', '#FFE0DF'], face: -1 });
  house(W, -28, 12, 7.2, 6, { wall: '#FFEFA8', roof: ['#2F5BFF', '#FFFFFF'], face: -1, two: true });
  for (const [x, z] of [[-15, -5.6], [17, -5.6], [-14, 5.6], [5.4, 5.6], [27, 5.6]]) lamp(W, x, z);
  for (const [x, z, k] of [[-30, 20, 'round'], [-36, 8, 'cone'], [36, 12, 'cloud'], [40, -10, 'egg'], [-34, -22, 'round'], [26, -24, 'cone'], [-12, -24, 'cloud'], [14, -24, 'egg']])
    tree(W, x, z, k, ['#2FCB7A', '#7BE3A0'], 1.1);
  ambient(W);
}

// ---------- builders ----------
const TREES = [];
function tree(W, x, z, kind, [c, hi], s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); W.add(g);
  const trunk = M('#A8705A'), main = M(c, { pat: 1, patCol: lt(c, -0.12), patScale: 0.75 }), light = M(hi, { pat: 1, patCol: lt(hi, 0.25), patScale: 0.6 });
  const th = kind === 'column' ? 1.5 : 2.1;
  mesh(new THREE.CylinderGeometry(0.18, 0.34, th, 8).translate(0, th / 2, 0), trunk, 0, 0, 0, g);
  const cr = new THREE.Group(); cr.position.y = th; g.add(cr);
  const L = (geo, m, px, py, pz) => mesh(geo, m, px, py, pz, cr);
  if (kind === 'cloud') { for (const [dx, dy, dz, r] of [[0, 1.7, 0, 1.45], [1.15, 1.05, 0.35, 1.1], [-1.05, 1.15, -0.3, 1.15], [0.25, 2.5, -0.35, 1.0], [-0.4, 1.0, 0.95, 0.95]]) L(new THREE.SphereGeometry(r, 18, 12), main, dx, dy, dz); L(new THREE.SphereGeometry(0.62, 14, 10), light, -0.75, 2.35, 0.6); }
  if (kind === 'round') { L(new THREE.SphereGeometry(1.85, 22, 14).scale(1, 0.92, 1), main, 0, 1.5, 0); L(new THREE.SphereGeometry(0.85, 14, 10), light, -0.85, 2.3, 0.78); }
  if (kind === 'egg') { L(new THREE.SphereGeometry(1.45, 18, 12).scale(0.85, 1.35, 0.85), main, 0, 1.8, 0); L(new THREE.SphereGeometry(0.6, 14, 10).scale(0.85, 1.25, 0.85), light, -0.55, 2.5, 0.5); }
  if (kind === 'cone') { for (const [r, h, y] of [[1.9, 2.0, 0.9], [1.5, 1.8, 2.0], [1.05, 1.6, 3.0]]) L(new THREE.ConeGeometry(r, h, 18), main, 0, y, 0); L(new THREE.SphereGeometry(0.3, 10, 8), light, 0, 3.85, 0); }
  if (kind === 'column') { L(new THREE.CapsuleGeometry(0.9, 2.6, 6, 14), main, 0, 2.0, 0); L(new THREE.CapsuleGeometry(0.38, 1.3, 6, 10), light, -0.55, 2.6, 0.45); }
  TREES.push({ cr, ph: R() * 6.28 });
}

function house(W, x, z, w, d, o) {
  const face = o.face || 1, g = new THREE.Group(); g.position.set(x, 0, z); W.add(g);
  const wc = o.wall, h = o.two ? 6.4 : 4.2, B = 0.45, F = face * (d / 2);
  mesh(box(w + 0.5, B, d + 0.5), M('#DCD4EE', { pat: 1, patCol: '#C9C0E3', patScale: 0.32 }), 0, 0, 0, g);
  mesh(box(w, h, d), M(wc, { pat: 6, patCol: lt(wc, -0.07), patScale: 0.5 }), 0, B, 0, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(box(0.24, h, 0.24), M('#FFFFFF'), sx * (w / 2 - 0.04), B, sz * (d / 2 - 0.04), g);
  const [rc, rp] = o.roof, run = d / 2 + 0.7, rise = 2.5, Ls = Math.hypot(run, rise), th = Math.atan2(rise, run);
  const roofM = M(rc, { pat: 6, patCol: rp, patScale: 0.55 });
  for (const sd of [-1, 1]) { const sl = mesh(new THREE.BoxGeometry(w + 1.1, 0.3, Ls), roofM, 0, B + h + rise / 2 + 0.05, sd * run / 2, g); sl.rotation.x = sd * th; }
  mesh(new THREE.CylinderGeometry(0.2, 0.2, w + 1.25, 10).rotateZ(Math.PI / 2), M(lt(rc, -0.15)), 0, B + h + rise + 0.12, 0, g);
  const gs = new THREE.Shape(); gs.moveTo(-d / 2, 0); gs.lineTo(d / 2, 0); gs.lineTo(0, rise - 0.15); gs.closePath();
  mesh(new THREE.ExtrudeGeometry(gs, { depth: w - 0.02, bevelEnabled: false }).translate(0, 0, -(w - 0.02) / 2).rotateY(Math.PI / 2), M(wc), 0, B + h, 0, g);
  const shut = o.door || '#2F5BFF';
  const floors = o.two ? [B + 1.55, B + 4.1] : [B + 1.55];
  for (const fy of floors) for (const sx of [-w / 4 - 0.15, w / 4 + 0.15]) {
    if (o.shop && fy < B + 2) continue;
    mesh(box(1.25, 1.3, 0.1), M('#FFFFFF'), sx, fy - 0.08, F + face * 0.03, g);
    mesh(box(0.98, 1.05, 0.14), M('#BFE4FF', { lit: true }), sx, fy + 0.04, F + face * 0.05, g);
    for (const ss of [-1, 1]) mesh(box(0.38, 1.15, 0.08), M(shut, { pat: 6, patCol: lt(shut, -0.2), patScale: 0.18 }), sx + ss * 0.85, fy - 0.03, F + face * 0.04, g);
    if (fy < B + 2) { mesh(box(1.35, 0.32, 0.45), M('#FFFFFF'), sx, fy - 0.42, F + face * 0.24, g); [-0.42, -0.14, 0.14, 0.42].forEach((k, j) => mesh(new THREE.SphereGeometry(0.17, 8, 6), M(['#FF5A5F', '#FFD234', '#FF7EB3', '#7FB2FF'][j]), sx + k, fy - 0.05, F + face * 0.28, g)); }
  }
  if (o.shop) {   // a shop front: a wide window, a striped awning and a sign
    mesh(box(w - 2.6, 2.1, 0.1), M('#FFFFFF'), -0.9, B + 0.35, F + face * 0.03, g);
    mesh(box(w - 3.0, 1.8, 0.14), M('#BFE4FF', { lit: true }), -0.9, B + 0.5, F + face * 0.05, g);
    const aw = mesh(box(w - 0.4, 0.1, 1.5), M('#FF5A5F', { pat: 4, patCol: '#FFFFFF', patScale: 0.5 }), 0, B + 2.85, F + face * 0.75, g); aw.rotation.x = face * 0.32;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), new THREE.MeshBasicMaterial({ map: signTex(o.shop) }));
    sign.position.set(-0.4, B + 3.55, F + face * 0.06); if (face < 0) sign.rotation.y = Math.PI; sign.userData.noOutline = true; g.add(sign);
  }
  const dc = o.door || '#14B8A0', dx = o.shop ? w / 2 - 1.1 : 0;
  mesh(box(1.25, 2.15, 0.1), M('#FFFFFF'), dx, B, F + face * 0.03, g);
  mesh(box(0.95, 1.95, 0.16), M(dc, { pat: 6, patCol: lt(dc, -0.18), patScale: 0.3 }), dx, B, F + face * 0.05, g);
  mesh(box(1.6, 0.18, 0.7), M('#DCD4EE'), dx, 0, F + face * 0.5, g);
  mesh(box(0.7, 1.7, 0.7), M('#FF7EB3', { pat: 6, patCol: '#E8679C', patScale: 0.3 }), w / 2 - 1.1, B + h + 1.0, -face * 0.7, g);
  return g;
}
function signTex(text) {
  const c = document.createElement('canvas'); c.width = 840; c.height = 180; const x = c.getContext('2d');
  x.fillStyle = '#FFFCF6'; x.fillRect(0, 0, 840, 180); x.strokeStyle = '#25214A'; x.lineWidth = 12; x.strokeRect(6, 6, 828, 168);
  x.fillStyle = '#FF5A5F'; x.font = '600 108px IT, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = '12px'; x.fillText(text, 420, 96);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function fountain(W, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); W.add(g); PROP.fountain = g;
  mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.6, 32), M('#FFFFFF', { pat: 1, patCol: '#E6E0F5', patScale: 0.3 }), 0, 0.3, 0, g);
  const water = mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.1, 32), M('#5CC8FF', { pat: 1, patCol: '#A9E3FF', patScale: 0.5 }), 0, 0.58, 0, g); water.castShadow = false;
  mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.4, 16).translate(0, 0.7, 0), M('#FF7EB3', { pat: 6, patCol: '#E8679C', patScale: 0.2 }), 0, 0.5, 0, g);
  mesh(new THREE.CylinderGeometry(1.0, 0.7, 0.25, 24), M('#FFFFFF'), 0, 1.95, 0, g);
  const drops = M('#A9E3FF', { lit: true, shadow: false });
  g.userData.jets = Array.from({ length: 10 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), drops); m.userData.noOutline = true; g.add(m); return { m, a: i / 10 * 6.283 }; });
}
function bench(W, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); W.add(g); PROP.bench = g;
  mesh(box(3.2, 0.14, 0.8), M('#FF9C6B', { pat: 6, patCol: '#E8805A', patScale: 0.2 }), 0, 0.62, 0, g);
  mesh(box(3.2, 0.7, 0.12), M('#FF9C6B', { pat: 6, patCol: '#E8805A', patScale: 0.2 }), 0, 0.9, 0.36, g).rotation.x = -0.12;
  for (const sx of [-1.3, 1.3]) mesh(box(0.16, 0.62, 0.7), M('#4A4468'), sx, 0, 0.05, g);
}
function busStop(W, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); W.add(g); PROP.bus_stop = g;
  mesh(box(4.2, 0.12, 1.6), M('#2F5BFF'), 0, 2.6, 0, g);
  for (const sx of [-1.9, 1.9]) mesh(box(0.14, 2.6, 0.14), M('#FFFFFF'), sx, 0, 0.6, g);
  mesh(box(4, 2.2, 0.1), M('#BFE4FF', { lit: true }), 0, 0.3, 0.7, g);
  mesh(box(2.6, 0.12, 0.5), M('#FFD234'), 0, 0.55, 0.35, g);
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 8).translate(0, 1.55, 0), M('#4A4468'), 2.6, 0, -0.4, g);
  mesh(new THREE.CircleGeometry(0.42, 24), M('#FF5A5F', { lit: true }), 2.6, 3.0, -0.38, g);
}
function lamp(W, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); W.add(g);
  mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.6, 10).translate(0, 2.3, 0), M('#2F5BFF'), 0, 0.15, 0, g);
  mesh(new THREE.SphereGeometry(0.42, 14, 10), M('#FFE38A', { lit: true }), 0, 4.95, 0, g);
  mesh(new THREE.ConeGeometry(0.55, 0.35, 14), M('#2F5BFF'), 0, 5.45, 0, g);
}
// ---------- small motions that make the place breathe ----------
const AMB = {};
function ambient(W) {
  AMB.walkers = [[{ col: '#FFD234', hat: '#2F5BFF' }, -5.6, 0.0, 1], [{ col: '#B9A0FF', hat: '#FF5A5F' }, 5.8, 0.45, -1]].map(([o, z, ph, dir]) => ({ p: person(W, o), z, ph, dir }));
  const bird = new THREE.MeshBasicMaterial({ color: '#25214A', side: THREE.DoubleSide });
  AMB.birds = Array.from({ length: 5 }, (_, i) => { const m = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([V3(-0.5, 0.15, 0), V3(0, 0, 0), V3(0.5, 0.15, 0), V3(0, 0.05, 0.08)]).setIndex([0, 1, 3, 1, 2, 3]), bird); m.userData.noOutline = true; W.add(m); return { m, i }; });
}
export function tick(t) {
  for (const tr of TREES) { tr.cr.rotation.z = 0.03 * Math.sin(t * 1.3 + tr.ph); tr.cr.rotation.x = 0.015 * Math.sin(t * 1.1 + tr.ph * 2); }
  for (const j of PROP.fountain.userData.jets) { const u = (t * 0.9 + j.a / 6.283) % 1; j.m.position.set(Math.cos(j.a) * 1.6 * u, 2.1 + 1.6 * u - 2.4 * u * u, Math.sin(j.a) * 1.6 * u); }
  for (const w of AMB.walkers) { const L = 120, s = ((t * 1.1 + w.ph * L) % L) - L / 2; walk(w.p, w.dir * s, w.z, w.dir > 0 ? 0 : Math.PI, t * 6.5 + w.ph * 9); w.p.g.visible = Math.abs(s) > 26; }
  for (const b of AMB.birds) { const a = t * 0.35 + b.i * 0.5, r = 16 + 2 * Math.sin(b.i * 3); b.m.position.set(-6 + Math.cos(a) * r, 15 + Math.sin(t * 0.7 + b.i), -16 + Math.sin(a) * r * 0.6); b.m.rotation.y = -a; b.m.scale.y = 1 + 0.6 * Math.sin(t * 9 + b.i); }
}
