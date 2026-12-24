// Maple Corner in 3D: a real-looking street corner (Poly Haven CC0 textures, models and sky) for 2D characters to live in.
// build(scene) → named SPOTs; tick(t) moves the small things. x runs along the main street, z = 0 is its centre line.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const SPOT = {
  center: [2, 0], bob_door: [10, -5.4], bob_house: [10, -9], corner: [4.6, -5.4], cross_n: [8, -4.6], cross_s: [8, 4.6],
  park: [12, 11], park_sun: [13, 13.5], sundial: [5.4, 12.6], bench: [15, 9.2], fountain: [9, 12], bus_stop: [-8, 5.2], bakery: [-11, -5.4],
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
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = o.cast ?? true; m.receiveShadow = o.recv ?? true;
  if (o.ry) m.rotation.y = o.ry; parent.add(m); return m;
}
const boxG = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

export async function build(scene, brand = {}) {   // brand {sign, window}: a client's name on the shop front
  const W = new THREE.Group(); scene.add(W);
  // ground: grass everywhere, the street, kerbs, paved sidewalks, markings
  add(W, new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), pbr('leafy_grass', [90, 90], { color: '#B9E08A' }), 0, -0.01, 0, { cast: false });
  add(W, new THREE.PlaneGeometry(140, 8).rotateX(-Math.PI / 2), pbr('asphalt_02', [35, 2]), 0, 0, 0, { cast: false });
  add(W, new THREE.PlaneGeometry(8, 60).rotateX(-Math.PI / 2), pbr('asphalt_02', [2, 15]), 0, 0.002, -34, { cast: false });
  const pave = pbr('brick_pavement_02', [36, 1], { color: '#FFF1DF' }), curb = std('#C9C4BC', { roughness: 0.7 });
  for (const s of [-1, 1]) { add(W, boxG(140, 0.15, 3), pave, 0, 0, s * 5.5, { cast: false }); add(W, boxG(140, 0.16, 0.25), curb, 0, 0, s * 4.1, { cast: false }); }
  for (const sx of [-1, 1]) { add(W, boxG(3, 0.15, 56), pbr('brick_pavement_02', [1, 14]), sx * 5.5, 0, -35, { cast: false }); }
  const paint = std('#F2F0E8', { roughness: 0.6 }), yel = std('#F2C230', { roughness: 0.6 });
  for (let x = -66; x < 70; x += 4.5) if (Math.abs(x) > 5) add(W, boxG(2.2, 0.01, 0.16), yel, x, 0.004, 0, { cast: false });
  for (let z = -3.4; z <= 3.5; z += 0.85) add(W, boxG(2.4, 0.012, 0.45), paint, 8, 0.004, z, { cast: false });
  // the park: lawn, a gravel path, a stone fountain, flower beds
  add(W, boxG(22, 0.12, 12), pbr('leafy_grass', [7, 4], { color: '#C4EB8E' }), 13, 0, 13.2, { cast: false });
  add(W, boxG(2, 0.13, 12), std('#D8C7A6', { roughness: 0.95 }), 8, 0, 13.2, { cast: false });
  fountain(W, 9, 12);
  sundial(W, 4.6, 11.4);
  // north side: the bakery, the side street, Bob's house and two more; south: the bus stop and Nei's house
  building(W, -12, -7, 10, 7.5, { tex: 'brick_wall_09', tint: '#FFFFFF', shop: brand.sign || 'BAKERY', client: !!brand.sign, shopWin: brand.window || 'FRESH TODAY', awning: ['#D94A3D', '#FFF4E6'], roof: '#7A4A3A' });
  building(W, -24, -7, 9, 9.5, { tex: 'clay_plaster', tint: '#9FC7E8', roof: '#4E5A6B' });
  PROP.bob_house = building(W, 10, -7, 8, 6.8, { tex: 'clay_plaster', tint: '#FFD86B', roof: '#B5523B', door: '#D9473A' });
  building(W, 19.5, -7, 8.5, 9, { tex: 'clay_plaster', tint: '#C6B3F0', roof: '#4E5A6B', door: '#2F5BBF' });
  building(W, 29, -7, 8.5, 7.5, { tex: 'brick_wall_09', tint: '#F4C6A8', roof: '#7A4A3A' });
  PROP.nei_house = building(W, -19, 7, 8, 7, { tex: 'clay_plaster', tint: '#9EE0C2', roof: '#B5523B', face: -1, door: '#2F8F6B' });
  building(W, -29, 7, 9, 9, { tex: 'brick_wall_09', tint: '#FFFFFF', roof: '#4E5A6B', face: -1 });
  busStop(W, -8, 6.6);
  // the rest of the town, so no shot ever ends in an empty field: more fronts on both sides, a taller row behind
  const PAL = [['clay_plaster', '#F7B7A3'], ['brick_wall_09', '#FFFFFF'], ['clay_plaster', '#A8D8EA'], ['clay_plaster', '#FFE08A'], ['brick_wall_09', '#E8C4A8'], ['clay_plaster', '#C9E4A6'], ['clay_plaster', '#E4C1F9']];
  const ROOF = ['#B5523B', '#4E5A6B', '#7A4A3A', '#3F5F4F'];
  let k = 0; const filler = (x, z, w, h, face) => { const [tex, tint] = PAL[k % PAL.length]; building(W, x, z, w, h, { tex, tint, roof: ROOF[k % 4], face, door: ['#3F6FB5', '#D9473A', '#2F8F6B', '#7A5236'][k % 4] }); k++; };
  for (const x of [38.5, 48, 57.5, -33.5, -43, -52.5]) filler(x, -7, 8.5, 7 + (k % 3) * 1.4, 1);
  for (const x of [-39, -48.5, -58, 27, 36.5, 46, 55.5]) filler(x, 7, 8.5, 7 + (k % 3) * 1.4, -1);
  for (let x = -60; x <= 60; x += 9.5) if (Math.abs(x) > 6) filler(x, -17, 9, 11 + (k % 4) * 1.6, 1);
  for (let x = -12; x <= 42; x += 9.5) filler(x, 26, 9, 9 + (k % 3) * 1.5, -1);
  for (let x = -38; x <= 38; x += 9.5) if (Math.abs(x) > 6) filler(x, -27, 9, 13 + (k % 3) * 1.8, 1);
  filler(0, -62, 14, 12, 1);
  for (const bx of [-7, 15.5, 25]) bunting(W, bx);
  for (const [x, z, ry, col] of [[-22, -3.1, 0, '#C8323A'], [31, -3.1, 0, '#2F6FD6'], [-36, -3.1, 0, '#F2F0E8'], [-27, 3.1, Math.PI, '#3A3F4A'], [33, 3.1, Math.PI, '#E8B43A'], [44, -3.1, 0, '#5FA36A']]) car(W, x, z, ry, col);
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
  const trim = std('#F7F2E8', { roughness: 0.6 });
  add(g, boxG(w + 0.4, 0.3, d + 0.4), trim, 0, h - 0.3, 0); add(g, boxG(w + 0.6, 0.14, d + 0.6), trim, 0, h - 0.04, 0);   // cornice
  for (let y = 2.85; y < h - 1.5; y += 2.8) add(g, boxG(w + 0.12, 0.16, d + 0.12), trim, 0, y, 0, { cast: false });       // floor bands
  for (const sx of [-1, 1]) add(g, boxG(0.45, h - 0.5, 0.12), trim, sx * (w / 2 - 0.2), 0.5, (face * d / 2) + face * 0.02, { cast: false });   // corner quoins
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
    const shop = canvasTex(1024, 384, (c, W2, H2) => {   // a bakery window: warm light, three shelves of loaves, croissants and buns, a reflection
      const gr = c.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, '#6B4A35'); gr.addColorStop(1, '#3B2A22'); c.fillStyle = gr; c.fillRect(0, 0, W2, H2);
      c.fillStyle = 'rgba(255,214,150,0.35)'; for (const x of [200, 520, 840]) { c.beginPath(); c.ellipse(x, 40, 150, 70, 0, 0, 7); c.fill(); }
      const R = (i) => Math.abs(Math.sin(i * 91.7) * 4375.85) % 1;
      for (let r = 0; r < 3; r++) { const y = 120 + r * 100; c.fillStyle = '#C9A37A'; c.fillRect(20, y, W2 - 40, 12);
        for (let i = 0; i < 9; i++) { const x = 70 + i * 105 + R(r * 9 + i) * 20, k = (r + i) % 3;
          c.strokeStyle = '#5A3418'; c.lineWidth = 4;
          if (k === 0) { c.fillStyle = '#D8964A'; c.beginPath(); c.ellipse(x, y - 24, 44, 24, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); for (const d of [-18, 0, 18]) { c.moveTo(x + d - 8, y - 38); c.lineTo(x + d + 8, y - 14); } c.stroke(); }
          if (k === 1) { c.fillStyle = '#E8A85A'; c.beginPath(); c.moveTo(x - 40, y - 8); c.quadraticCurveTo(x, y - 60, x + 40, y - 8); c.quadraticCurveTo(x, y - 24, x - 40, y - 8); c.fill(); c.stroke(); }
          if (k === 2) { c.fillStyle = '#F2D08A'; for (const d of [-18, 18]) { c.beginPath(); c.arc(x + d, y - 20, 20, 0, 7); c.fill(); c.stroke(); } } } }
      c.fillStyle = 'rgba(255,255,255,0.16)'; c.beginPath(); c.moveTo(80, 0); c.lineTo(220, 0); c.lineTo(60, H2); c.lineTo(-80, H2); c.fill();
      c.fillStyle = '#F7E7B8'; c.font = '800 46px IT, serif'; c.textAlign = 'center'; c.fillText(o.shopWin, W2 / 2, H2 - 18);
    });
    add(g, boxG(w - 3.5, 2.1, 0.14), new THREE.MeshStandardMaterial({ map: shop, roughness: 0.08, metalness: 0.2, envMapIntensity: 0.8 }), -1, 0.65, F + face * 0.08, { recv: false });
    const stripes = canvasTex(512, 64, (c, w2, h2) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? o.awning[1] : o.awning[0]; c.fillRect(i * 32, 0, 32, h2); } });
    stripes.wrapS = THREE.RepeatWrapping;
    const aw = add(g, new THREE.BoxGeometry(w - 0.6, 0.06, 1.8), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9 }), 0, 3.25, F + face * 0.85); aw.rotation.x = face * 0.35;
    const sign = canvasTex(1024, 220, (c, w2, h2) => { c.fillStyle = '#2B3A33'; c.fillRect(0, 0, w2, h2); c.strokeStyle = '#E9C46A'; c.lineWidth = 12; c.strokeRect(14, 14, w2 - 28, h2 - 28); c.fillStyle = '#F7E7B8'; c.font = '800 140px IT, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.shop, w2 / 2, h2 / 2 + 8, w2 - 80); });
    if (o.client) add(g, boxG(5.2, 1.22, 0.16), std('#2B3A33'), 1.5, 3.75, F + face * 0.55);   // a client's sign stands in front of the upstairs windows
    const sg = add(g, o.client ? new THREE.PlaneGeometry(5.1, 1.1) : new THREE.PlaneGeometry(4.6, 1.0), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 }), o.client ? 1.5 : -0.5, o.client ? 4.36 : 4.0, F + face * (o.client ? 0.64 : 0.05), { cast: false }); if (face < 0) sg.rotation.y = Math.PI;
  } else for (let sx = -w / 2 + 1.6; sx <= w / 2 - 1.5; sx += 2.6) if (Math.abs(sx) > 1.2) window_(g, sx, 1.3, F, face, glass, frame, shut, false);
  // door with a step, a lamp and a small canopy
  const dx = o.shop ? w / 2 - 1.2 : 0;
  add(g, boxG(1.4, 2.5, 0.12), frame, dx, 0.3, F + face * 0.06);
  add(g, boxG(1.1, 2.25, 0.16), pbr('wood_planks', [0.6, 1], { color: o.door || '#7A5236' }), dx, 0.3, F + face * 0.08);
  add(g, new THREE.SphereGeometry(0.06, 10, 8), std('#D8B04A', { metalness: 0.8, roughness: 0.3 }), dx + 0.38, 1.45, F + face * 0.2);
  add(g, boxG(1.8, 0.3, 0.9), std('#BDB6AA'), dx, 0, F + face * 0.45);
  const can = add(g, boxG(1.9, 0.1, 0.8), std(o.roof || '#4E5A6B', { roughness: 0.6 }), dx, 2.95, F + face * 0.4); can.rotation.x = face * 0.18;
  for (const s of [-1, 1]) { add(g, boxG(0.18, 0.32, 0.18), std('#22252B', { metalness: 0.6, roughness: 0.4 }), dx + s * 1.0, 2.1, F + face * 0.16); add(g, boxG(0.12, 0.2, 0.2), new THREE.MeshStandardMaterial({ color: '#FFE2A8', emissive: '#FFC870', emissiveIntensity: 0.7 }), dx + s * 1.0, 2.16, F + face * 0.16, { cast: false }); }
  const num = canvasTex(128, 96, (c, w2, h2) => { c.fillStyle = '#1F3A5F'; c.fillRect(0, 0, w2, h2); c.fillStyle = '#F7F2E8'; c.font = '800 70px IT, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(Math.abs(Math.round(x)) % 40 + 2), w2 / 2, h2 / 2 + 4); });
  const np = add(g, new THREE.PlaneGeometry(0.34, 0.26), new THREE.MeshStandardMaterial({ map: num, roughness: 0.5 }), dx - 1.0, 2.55, F + face * 0.07, { cast: false }); if (face < 0) np.rotation.y = Math.PI;
  return g;
}
const INTERIORS = ['#F2C9A0', '#C9DDF2', '#F2E3A6', '#E8C6E0'].map((cur) => canvasTex(128, 160, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3B3550'); gr.addColorStop(1, '#6B5A55'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,214,150,0.35)'; c.beginPath(); c.ellipse(w * 0.6, h * 0.35, 40, 30, 0, 0, 7); c.fill();   // a lamp glowing inside
  c.fillStyle = cur; for (const sx of [0, w - 30]) { c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx + 30, 0); c.quadraticCurveTo(sx + (sx ? 6 : 24), h * 0.6, sx + 30, h); c.lineTo(sx, h); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.moveTo(20, 0); c.lineTo(60, 0); c.lineTo(10, h); c.lineTo(-30, h); c.fill();      // a streak of sky reflection
}));
const PANES = INTERIORS.map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.06, metalness: 0.25, envMapIntensity: 1.3 }));
let wi = 0;
const SHUT = {};
function shutterMat(col) {
  if (!SHUT[col]) { const t = canvasTex(64, 256, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); for (let y = 10; y < h - 6; y += 16) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(6, y + 9, w - 12, 5); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(6, y, w - 12, 3); } c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); });
    SHUT[col] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); }
  return SHUT[col];
}
function window_(g, x, y, F, face, glass, frame, shut, box) {
  const zf = (dz) => F + face * dz;
  add(g, boxG(1.3, 1.6, 0.1), frame, x, y - 0.1, zf(0.05));
  add(g, boxG(1.05, 1.35, 0.06), PANES[(wi++ * 7 + Math.round(x * 3)) % PANES.length], x, y + 0.02, zf(0.07), { cast: false, recv: false });   // no self-shadow on glass: it shimmered
  add(g, boxG(1.05, 0.06, 0.12), frame, x, y + 0.66, zf(0.1), { cast: false }); add(g, boxG(0.06, 1.35, 0.12), frame, x, y + 0.02, zf(0.1), { cast: false });
  add(g, boxG(1.55, 0.12, 0.3), frame, x, y - 0.18, zf(0.15));                                   // sill
  add(g, boxG(1.5, 0.22, 0.16), frame, x, y + 1.42, zf(0.09));                                   // lintel
  for (const s of [-1, 1]) add(g, boxG(0.45, 1.5, 0.06), shutterMat(shut), x + s * 0.92, y - 0.05, zf(0.06));   // louvres are painted in a mipmapped texture: real slats were thinner than a pixel and flickered
  if (box) flowerBox(g, x, y - 0.45, zf(0.3), face);
}
const LEAF = std('#3E8A3A', { roughness: 0.85 }), BOXW = std('#7A4F35', { roughness: 0.8 }), FLOWER = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
function flowerBox(g, x, y, z, face) {   // a planter with a mound of leaves and small flowers (merged: two draw calls)
  add(g, boxG(1.45, 0.3, 0.42), BOXW, x, y, z);
  const leaves = [], flowers = [], col = new THREE.Color();
  for (let i = 0; i < 7; i++) leaves.push(new THREE.IcosahedronGeometry(0.2 + 0.05 * Math.sin(i * 3.1 + x), 1).scale(1, 0.75, 0.8).translate(-0.6 + i * 0.2, 0.36 + 0.05 * Math.sin(i * 2.3), 0));
  const hue = [0.98, 0.12, 0.88, 0.6, 0.02][Math.abs(Math.round(x * 7 + y)) % 5];
  for (let i = 0; i < 16; i++) { const f = new THREE.IcosahedronGeometry(0.065, 0).translate(-0.62 + (i % 8) * 0.18 + (i > 7 ? 0.09 : 0), 0.46 + (i > 7 ? 0.08 : 0) + 0.04 * Math.sin(i * 5.7), (i % 3 - 1) * 0.1 * face);
    col.setHSL((hue + (i % 3) * 0.03) % 1, 0.8, i % 4 ? 0.62 : 0.92); const n = f.attributes.position.count, cs = new Float32Array(n * 3); for (let k = 0; k < n; k++) col.toArray(cs, k * 3); f.setAttribute('color', new THREE.BufferAttribute(cs, 3)); flowers.push(f); }
  add(g, mergeGeometries(leaves), LEAF, x, y, z); add(g, mergeGeometries(flowers.map((f) => f.toNonIndexed ? f.toNonIndexed() : f)), FLOWER, x, y, z, { cast: false });
}
function sundial(W, x, z) {   // a stone pedestal, a bronze dial with hour marks, a tall gnomon: its shadow is the clock
  const g = new THREE.Group(); g.position.set(x, 0.12, z); W.add(g); PROP.sundial = g;
  const stone = std('#D9D2C3', { roughness: 0.85 }), bronze = std('#B0874A', { metalness: 0.8, roughness: 0.35 });
  add(g, new THREE.CylinderGeometry(0.42, 0.55, 1.0, 24).translate(0, 0.5, 0), stone);
  add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.08, 40).translate(0, 1.04, 0), bronze);
  const face = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#C8A46A'; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill(); c.strokeStyle = '#5A3E1E'; c.lineWidth = 5; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; c.beginPath(); c.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); c.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116); c.stroke(); } c.beginPath(); c.arc(128, 128, 118, 0, 7); c.stroke(); });
  add(g, new THREE.CircleGeometry(0.6, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: face, metalness: 0.5, roughness: 0.4 }), 0, 1.085, 0, { cast: false });
  const gs = new THREE.Shape(); gs.moveTo(-0.45, 0); gs.lineTo(0.45, 0); gs.lineTo(-0.45, 0.55); gs.closePath();
  add(g, new THREE.ExtrudeGeometry(gs, { depth: 0.04, bevelEnabled: false }).translate(0, 0, -0.02), bronze, 0, 1.08, 0);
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
function car(W, x, z, ry, col) {   // a small rounded hatchback, glossy paint
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; W.add(g);
  const paint = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.35, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.15 });
  const glass = new THREE.MeshStandardMaterial({ color: '#1E2A38', roughness: 0.05, metalness: 0.7 }), tyre = std('#1B1B1F', { roughness: 0.9 }), chrome = std('#D8D8DC', { metalness: 1, roughness: 0.25 });
  add(g, new RoundedBoxGeometry(3.9, 0.75, 1.75, 4, 0.28).translate(0, 0.72, 0), paint);
  add(g, new RoundedBoxGeometry(2.2, 0.62, 1.55, 4, 0.25).translate(-0.25, 1.32, 0), paint);
  for (const sz of [-1, 1]) add(g, boxG(1.9, 0.44, 0.02), glass, -0.25, 1.12, sz * 0.78, { cast: false });
  add(g, boxG(0.02, 0.44, 1.3), glass, 0.86, 1.12, 0, { cast: false }); add(g, boxG(0.02, 0.4, 1.3), glass, -1.36, 1.12, 0, { cast: false });
  for (const sx of [-1.25, 1.25]) for (const sz of [-0.82, 0.82]) { const w = add(g, new THREE.CylinderGeometry(0.34, 0.34, 0.24, 20).rotateX(Math.PI / 2), tyre, sx, 0.34, sz); add(g, new THREE.CylinderGeometry(0.18, 0.18, 0.26, 16).rotateX(Math.PI / 2), chrome, sx, 0.34, sz); }
  for (const sz of [-0.55, 0.55]) add(g, new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: '#FFF6D8', emissive: '#FFF0C0', emissiveIntensity: 0.4 }), 1.92, 0.8, sz, { cast: false });
}
function bunting(W, x) {   // a sagging string of little flags from one side of the street to the other
  const pts = [], flags = [], col = new THREE.Color(), cols = ['#E2504A', '#F2C230', '#3FA0D8', '#F7F3E8', '#5FB55A', '#E87CB0'];
  for (let i = 0; i <= 24; i++) { const u = i / 24, z = -6.4 + 12.8 * u; pts.push(V3(x, 7.2 - 1.3 * Math.sin(Math.PI * u), z)); }
  add(W, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.015, 4), std('#3A3A40'), 0, 0, 0, { cast: false });
  for (let i = 1; i < 24; i++) { const p = pts[i], f = new THREE.BufferGeometry().setFromPoints([V3(0, 0, -0.2), V3(0, 0, 0.2), V3(0, -0.5, 0)]); f.translate(p.x, p.y, p.z); f.computeVertexNormals();
    col.set(cols[i % cols.length]); f.setAttribute('color', new THREE.BufferAttribute(new Float32Array([...col.toArray(), ...col.toArray(), ...col.toArray()]), 3)); flags.push(f); }
  add(W, mergeGeometries(flags), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), 0, 0, 0);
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
  const greens = [['#3F7F33', '#5A9E45', '#86C060'], ['#356B44', '#4F8F55', '#7DB86E'], ['#B5578A', '#D879A8', '#F2A8CC']][k];
  const R = (i) => Math.abs(Math.sin(i * 12.9898 + x * 78.233 + z) * 43758.5453) % 1;
  for (const a of [0.6, 2.7, 4.6]) { const b = add(g, new THREE.CylinderGeometry(0.05, 0.09, 1.3, 6).translate(0, 0.65, 0), std('#6B4A35', { roughness: 0.95 }), 0, 2.1, 0); b.rotation.set(0.7 * Math.cos(a), 0, 0.7 * Math.sin(a)); }
  const lumpy = (r, i) => { const geo = new THREE.IcosahedronGeometry(r, 2), p = geo.attributes.position; for (let v = 0; v < p.count; v++) { const n = 1 + 0.16 * Math.sin(p.getX(v) * 5.1 + i) * Math.sin(p.getY(v) * 4.3 + i * 2) * Math.sin(p.getZ(v) * 4.7); p.setXYZ(v, p.getX(v) * n, p.getY(v) * n, p.getZ(v) * n); } geo.computeVertexNormals(); return geo; };
  for (let i = 0; i < 13; i++) { const r = 0.7 + R(i) * 0.55, a = i / 13 * 6.283 * 2, rad = i < 4 ? 0.3 : 1.05; add(c, lumpy(r, i), std(greens[i % 2], { roughness: 0.9 }), Math.cos(a) * rad, 0.5 + R(i + 9) * 1.7 + (i < 4 ? 1 : 0), Math.sin(a) * rad); }
  for (let i = 0; i < 5; i++) add(c, lumpy(0.45, i + 20), std(greens[2], { roughness: 0.85 }), -0.8 + R(i + 30) * 0.6, 1.9 + R(i + 40) * 0.9, 0.5 + R(i + 50) * 0.6, { cast: false });   // sunlit tips toward the camera side
  TREES.push({ c, ph: R(3) * 6.28 });
}
export function tick(t) {
  for (const tr of TREES) { tr.c.rotation.z = 0.025 * Math.sin(t * 1.2 + tr.ph); tr.c.rotation.x = 0.015 * Math.sin(t * 0.9 + tr.ph * 2); }
  for (const j of PROP.fountain.userData.jets) { const u = (t * 0.9 + j.a / 6.283) % 1; j.m.position.set(Math.cos(j.a) * 1.4 * u, 2.05 + 1.4 * u - 2.1 * u * u, Math.sin(j.a) * 1.4 * u); }
}
