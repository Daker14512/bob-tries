// Maple Corner in 3D: a real-looking street corner (Poly Haven CC0 textures, models and sky) for 2D characters to live in.
// build(scene) → named SPOTs; tick(t) moves the small things. x runs along the main street, z = 0 is its centre line.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const SPOT = {
  center: [2, 0], bob_door: [10, -5.4], bob_house: [10, -9], corner: [4.6, -5.4], cross_n: [8, -4.6], cross_s: [8, 4.6],
  park: [12, 11], park_sun: [13, 13.5], bench: [15, 9.2], fountain: [9, 12], bus_stop: [-8, 5.2], bakery: [-11, -5.4],
  nei_house: [-19, 6], street: [0, 0], far_west: [-30, -5.2], far_east: [32, -5.2],
};
export const PROP = {};
const TEX = new THREE.TextureLoader(), cacheT = {};
function pbr(name, rep = [1, 1], o = {}) {   // a Poly Haven texture set as a standard material, tiled rep times
  const map = (k, srgb) => { const key = name + k + rep; if (!cacheT[key]) { const t = TEX.load(`assets/tex/${name}_${k}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cacheT[key] = t; } return cacheT[key]; };
  return new THREE.MeshStandardMaterial({ map: map('diff', true), normalMap: map('nor'), roughnessMap: map('rough'), ...o });
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
function add(parent, geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = o.cast ?? true; m.receiveShadow = true;
  if (o.ry) m.rotation.y = o.ry; parent.add(m); return m;
}
const boxG = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

export async function build(scene) {
  const W = new THREE.Group(); scene.add(W);
  // ground: grass everywhere, the street, kerbs, paved sidewalks, markings
  add(W, new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), pbr('leafy_grass', [90, 90], { color: '#C8D8A8' }), 0, -0.01, 0, { cast: false });
  add(W, new THREE.PlaneGeometry(140, 8).rotateX(-Math.PI / 2), pbr('asphalt_02', [35, 2]), 0, 0, 0, { cast: false });
  add(W, new THREE.PlaneGeometry(8, 60).rotateX(-Math.PI / 2), pbr('asphalt_02', [2, 15]), 0, 0.002, -34, { cast: false });
  const pave = pbr('brick_pavement_02', [36, 1], { color: '#F2ECE4' }), curb = std('#C9C4BC', { roughness: 0.7 });
  for (const s of [-1, 1]) { add(W, boxG(140, 0.15, 3), pave, 0, 0, s * 5.5, { cast: false }); add(W, boxG(140, 0.16, 0.25), curb, 0, 0, s * 4.1, { cast: false }); }
  for (const sx of [-1, 1]) { add(W, boxG(3, 0.15, 56), pbr('brick_pavement_02', [1, 14]), sx * 5.5, 0, -35, { cast: false }); }
  const paint = std('#F2F0E8', { roughness: 0.6 }), yel = std('#F2C230', { roughness: 0.6 });
  for (let x = -66; x < 70; x += 4.5) if (Math.abs(x) > 5) add(W, boxG(2.2, 0.01, 0.16), yel, x, 0.004, 0, { cast: false });
  for (let z = -3.4; z <= 3.5; z += 0.85) add(W, boxG(2.4, 0.012, 0.45), paint, 8, 0.004, z, { cast: false });
  // the park: lawn, a gravel path, a stone fountain, flower beds
  add(W, boxG(22, 0.12, 12), pbr('leafy_grass', [7, 4]), 13, 0, 13.2, { cast: false });
  add(W, boxG(2, 0.13, 12), std('#D8C7A6', { roughness: 0.95 }), 8, 0, 13.2, { cast: false });
  fountain(W, 9, 12);
  // north side: the bakery, the side street, Bob's house and two more; south: the bus stop and Nei's house
  building(W, -12, -7, 10, 7.5, { tex: 'brick_wall_09', tint: '#FFFFFF', shop: 'BAKERY', awning: ['#D94A3D', '#FFF4E6'], roof: '#7A4A3A' });
  building(W, -24, -7, 9, 9.5, { tex: 'clay_plaster', tint: '#9FC7E8', roof: '#4E5A6B' });
  PROP.bob_house = building(W, 10, -7, 8, 6.8, { tex: 'clay_plaster', tint: '#FFD86B', roof: '#B5523B', door: '#D9473A' });
  building(W, 19.5, -7, 8.5, 9, { tex: 'clay_plaster', tint: '#C6B3F0', roof: '#4E5A6B', door: '#2F5BBF' });
  building(W, 29, -7, 8.5, 7.5, { tex: 'brick_wall_09', tint: '#F4C6A8', roof: '#7A4A3A' });
  PROP.nei_house = building(W, -19, 7, 8, 7, { tex: 'clay_plaster', tint: '#9EE0C2', roof: '#B5523B', face: -1, door: '#2F8F6B' });
  building(W, -29, 7, 9, 9, { tex: 'brick_wall_09', tint: '#FFFFFF', roof: '#4E5A6B', face: -1 });
  busStop(W, -8, 6.6);
  for (const [x, z, s, k] of [[20.5, 19.6, 1.1, 0], [23.5, 16.5, 1.25, 1], [21, 8.4, 0.9, 2], [-34, 14, 1.2, 0], [36, 12, 1.3, 1], [17.5, 8.2, 1.0, 2], [-4, -13, 1.1, 1], [38, -14, 1.2, 0]]) tree(W, x, z, s, k);
  // props from Poly Haven
  const L = new GLTFLoader(), put = async (name, x, z, o = {}) => {
    const g = (await L.loadAsync(`assets/${name}/${name}.gltf`)).scene; g.position.set(x, o.y ?? 0.15, z); g.rotation.y = o.ry || 0; g.scale.setScalar(o.s || 1);
    g.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); W.add(g); if (o.id) PROP[o.id] = g; return g;
  };
  await Promise.all([
    ...[[-15, -4.5], [16, -4.5], [-12, 4.5], [5, 4.5], [26, 4.5]].map(([x, z]) => put('street_lamp_01', x, z, { ry: z < 0 ? 0 : Math.PI })),
    put('painted_wooden_bench', 15, 10.6, { y: 0.12, ry: Math.PI, id: 'bench' }),
    put('fire_hydrant', 5.2, -4.6), put('metal_trash_can', 13.6, -4.5), put('utility_box_01', -4.8, -6.4, { ry: Math.PI / 2 }),
    put('outdoor_table_chair_set_01', -13.5, -5.3), put('outdoor_table_chair_set_01', -9.5, -5.3),
    put('wooden_crate_01', -6.9, -6.4), put('wooden_crate_01', -6.6, -6.4, { y: 0.6, ry: 0.4 }),
    put('planter_box_01', 7.3, -6.6), put('potted_plant_02', 12.6, -6.6), put('potted_plant_02', -16.3, 5.0), put('planter_box_01', 11, 7.6, { y: 0.12 }),
  ]);
  return W;
}

// ---------- builders ----------
function building(W, x, z, w, h, o) {
  const face = o.face || 1, d = 6, g = new THREE.Group(); g.position.set(x, 0, z + (face > 0 ? -d / 2 : d / 2)); W.add(g);
  const F = face * d / 2, wall = pbr(o.tex, [w / 3, h / 3], { color: o.tint });
  if (o.tex.includes('plaster')) { wall.map = null; wall.roughness = 0.9; }   // painted walls: their own bright colour, the plaster only as relief
  add(g, boxG(w, h, d), wall);
  add(g, boxG(w + 0.3, 0.5, d + 0.3), std('#BDB6AA'), 0, 0, 0);                                    // plinth
  add(g, boxG(w + 0.4, 0.3, d + 0.4), std('#EDE6DA'), 0, h - 0.3, 0);                              // cornice
  // pitched roof of clay tiles
  const rise = 2.2, run = d / 2 + 0.5, Ls = Math.hypot(run, rise), th = Math.atan2(rise, run), roof = pbr('clay_roof_tiles_02', [w / 2.5, Ls / 2.5], { color: o.roof });
  for (const sd of [-1, 1]) { const r = add(g, new THREE.BoxGeometry(w + 0.6, 0.18, Ls), roof, 0, h + rise / 2, sd * run / 2); r.rotation.x = sd * th; }
  const gs = new THREE.Shape(); gs.moveTo(-d / 2, 0); gs.lineTo(d / 2, 0); gs.lineTo(0, rise - 0.1); gs.closePath();
  add(g, new THREE.ExtrudeGeometry(gs, { depth: w - 0.02, bevelEnabled: false }).translate(0, 0, -(w - 0.02) / 2).rotateY(Math.PI / 2), wall, 0, h, 0);
  add(g, boxG(0.8, 1.6, 0.8), pbr('brick_wall_09', [0.4, 0.6], { color: '#C98B70' }), w / 2 - 1.2, h + 0.6, -face * 1.0);   // chimney
  const glass = new THREE.MeshStandardMaterial({ color: '#2C3E57', roughness: 0.08, metalness: 0.6, envMapIntensity: 1.4 }), frame = std('#FAF7F0', { roughness: 0.5 });
  const shut = o.door || '#3F6FB5';
  const rows = []; for (let y = 3.6; y < h - 1; y += 2.8) rows.push(y);
  for (const fy of rows) for (let sx = -w / 2 + 1.6; sx <= w / 2 - 1.5; sx += 2.6) window_(g, sx, fy, F, face, glass, frame, shut, true);
  if (o.shop) {   // shop front: big window, striped awning, painted sign
    add(g, boxG(w - 3.2, 2.4, 0.12), frame, -1, 0.5, F + face * 0.06);
    add(g, boxG(w - 3.5, 2.1, 0.14), glass, -1, 0.65, F + face * 0.08);
    const stripes = canvasTex(512, 64, (c, w2, h2) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? o.awning[1] : o.awning[0]; c.fillRect(i * 32, 0, 32, h2); } });
    stripes.wrapS = THREE.RepeatWrapping;
    const aw = add(g, new THREE.BoxGeometry(w - 0.6, 0.06, 1.8), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9 }), 0, 3.25, F + face * 0.85); aw.rotation.x = face * 0.35;
    const sign = canvasTex(1024, 220, (c, w2, h2) => { c.fillStyle = '#2B3A33'; c.fillRect(0, 0, w2, h2); c.strokeStyle = '#E9C46A'; c.lineWidth = 12; c.strokeRect(14, 14, w2 - 28, h2 - 28); c.fillStyle = '#F7E7B8'; c.font = '800 140px IT, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.shop, w2 / 2, h2 / 2 + 8); });
    const sg = add(g, new THREE.PlaneGeometry(4.6, 1.0), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 }), -0.5, 4.0, F + face * 0.05, { cast: false }); if (face < 0) sg.rotation.y = Math.PI;
  } else for (let sx = -w / 2 + 1.6; sx <= w / 2 - 1.5; sx += 2.6) if (Math.abs(sx) > 1.2) window_(g, sx, 1.3, F, face, glass, frame, shut, false);
  // door with a step, a lamp and a small canopy
  const dx = o.shop ? w / 2 - 1.2 : 0;
  add(g, boxG(1.4, 2.5, 0.12), frame, dx, 0.3, F + face * 0.06);
  add(g, boxG(1.1, 2.25, 0.16), pbr('wood_planks', [0.6, 1], { color: o.door || '#7A5236' }), dx, 0.3, F + face * 0.08);
  add(g, new THREE.SphereGeometry(0.06, 10, 8), std('#D8B04A', { metalness: 0.8, roughness: 0.3 }), dx + 0.38, 1.45, F + face * 0.2);
  add(g, boxG(1.8, 0.3, 0.9), std('#BDB6AA'), dx, 0, F + face * 0.45);
  return g;
}
function window_(g, x, y, F, face, glass, frame, shut, box) {
  add(g, boxG(1.3, 1.6, 0.1), frame, x, y - 0.1, F + face * 0.05);
  add(g, boxG(1.05, 1.35, 0.12), glass, x, y + 0.02, F + face * 0.07);
  add(g, boxG(1.05, 0.06, 0.14), frame, x, y + 0.66, F + face * 0.08, { cast: false });
  for (const s of [-1, 1]) add(g, boxG(0.45, 1.5, 0.06), std(shut, { roughness: 0.7 }), x + s * 0.92, y - 0.05, F + face * 0.06);
  if (box) {
    add(g, boxG(1.4, 0.28, 0.4), std('#8A5A3B'), x, y - 0.4, F + face * 0.25);
    for (let k = -0.5; k <= 0.51; k += 0.25) add(g, new THREE.SphereGeometry(0.14, 10, 8), std(['#E2504A', '#F2C230', '#F08CB4', '#F7F3E8', '#B04AD9'][Math.round((k + 0.5) * 4) % 5], { roughness: 0.9 }), x + k, y - 0.06, F + face * 0.28);
  }
}
function fountain(W, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0.12, z); W.add(g); PROP.fountain = g;
  const stone = std('#D9D2C3', { roughness: 0.85 });
  add(g, new THREE.CylinderGeometry(2.1, 2.3, 0.6, 40).translate(0, 0.3, 0), stone);
  add(g, new THREE.CylinderGeometry(1.85, 1.85, 0.1, 40).translate(0, 0.52, 0), new THREE.MeshStandardMaterial({ color: '#4E8FB8', roughness: 0.05, metalness: 0.3 }), 0, 0, 0, { cast: false });
  add(g, new THREE.CylinderGeometry(0.25, 0.35, 1.5, 20).translate(0, 0.75, 0), stone, 0, 0.5, 0);
  add(g, new THREE.CylinderGeometry(0.85, 0.55, 0.22, 32), stone, 0, 1.95, 0);
  const drop = new THREE.MeshStandardMaterial({ color: '#CFE8F7', roughness: 0.1, transparent: true, opacity: 0.8 });
  g.userData.jets = Array.from({ length: 14 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), drop); g.add(m); return { m, a: i / 14 * 6.283 }; });
}
function busStop(W, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0.15, z); W.add(g); PROP.bus_stop = g;
  const metal = std('#3A4A5C', { metalness: 0.7, roughness: 0.35 }), glass = new THREE.MeshStandardMaterial({ color: '#BFD9E8', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 });
  add(g, boxG(4, 0.1, 1.6), metal, 0, 2.5, 0);
  for (const sx of [-1.9, 1.9]) add(g, boxG(0.1, 2.5, 0.1), metal, sx, 0, 0.7);
  add(g, boxG(3.8, 2.1, 0.04), glass, 0, 0.3, 0.72, { cast: false });
  add(g, boxG(2.4, 0.08, 0.45), std('#C47A3A'), 0, 0.5, 0.35);
  add(g, new THREE.CylinderGeometry(0.04, 0.04, 2.9, 8).translate(0, 1.45, 0), metal, 2.5, 0, -0.4);
  const sign = canvasTex(256, 256, (c) => { c.fillStyle = '#2F6FD6'; c.beginPath(); c.arc(128, 128, 120, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '800 130px IT, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('B', 128, 136); });
  add(g, new THREE.CircleGeometry(0.38, 32), new THREE.MeshStandardMaterial({ map: sign }), 2.5, 2.8, -0.37, { cast: false });
}
const TREES = [];
function tree(W, x, z, s, k) {   // stylised, soft-shaded: a trunk and a cluster of leaf blobs
  const g = new THREE.Group(); g.position.set(x, 0.1, z); g.scale.setScalar(s); W.add(g);
  add(g, new THREE.CylinderGeometry(0.16, 0.26, 2.6, 10).translate(0, 1.3, 0), std('#6B4A35', { roughness: 0.95 }));
  const c = new THREE.Group(); c.position.y = 2.6; g.add(c);
  const greens = [['#4E8F3A', '#6FAE4E', '#8CC46A'], ['#3F7F4F', '#5C9E5E', '#7FBF73'], ['#C76B9B', '#E08BB8', '#F2B0D0']][k];
  const R = (i) => Math.abs(Math.sin(i * 12.9898 + x * 78.233 + z) * 43758.5453) % 1;
  for (let i = 0; i < 9; i++) { const r = 0.9 + R(i) * 0.7, a = i / 9 * 6.283; add(c, new THREE.IcosahedronGeometry(r, 2), std(greens[i % 3], { roughness: 0.9 }), Math.cos(a) * 0.9 * (i % 3 ? 1 : 0.3), 0.6 + R(i + 9) * 1.4, Math.sin(a) * 0.9 * (i % 3 ? 1 : 0.3)); }
  TREES.push({ c, ph: R(3) * 6.28 });
}
export function tick(t) {
  for (const tr of TREES) { tr.c.rotation.z = 0.025 * Math.sin(t * 1.2 + tr.ph); tr.c.rotation.x = 0.015 * Math.sin(t * 0.9 + tr.ph * 2); }
  for (const j of PROP.fountain.userData.jets) { const u = (t * 0.9 + j.a / 6.283) % 1; j.m.position.set(Math.cos(j.a) * 1.4 * u, 2.05 + 1.4 * u - 2.1 * u * u, Math.sin(j.a) * 1.4 * u); }
}
