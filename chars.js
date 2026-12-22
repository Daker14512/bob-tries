// The 2D cast, drawn fresh every frame on a canvas that stands in the 3D street as a billboard.
// Big squircle head with expressive eyes and a talking mouth, a coloured top, thick ink stick limbs.
// draw(g, look, q): look = character design; q = { aL, aR, fL, fR, y, tilt, walk, ph, mood, talk, dir, sil }
const INK = '#2B2233', SKIN = '#FBE3CC';
export const LOOKS = {
  bob: { top: '#F2675A', topDark: '#C94A40', hair: 'spikes', hairCol: '#E8742A', freckles: true, iris: '#6B8F3A', pants: '#3D4B6B' },
  nei: { top: '#59C9A5', topDark: '#3E9E80', hair: 'bob', hairCol: '#2A2230', glasses: true, lashes: true, iris: '#3F5E8C', pants: '#5A4A6B' },
  guest: { top: '#F2C230', topDark: '#C99B1E', hair: 'cap', hairCol: '#3F6FD6', pants: '#3D4B6B' },
  baker: { fit: 0.82, top: '#FFFFFF', topDark: '#E2DCD0', hair: 'chef', hairCol: '#6B4A35', mustache: true, iris: '#6B4A2E', pants: '#3D3B45', scarf: '#D9473A' },
  granny: { top: '#9B6BB5', topDark: '#7A4F94', hair: 'bun', hairCol: '#D6D6DC', glasses: true, iris: '#6B4A2E', pants: '#6B5A7A' },
  leo: { top: '#F2C230', topDark: '#C99B1E', hair: 'cap', hairCol: '#2F6FD6', freckles: true, iris: '#3F5E8C', pants: '#3D4B6B' },
  dot: { top: '#3F6FB5', topDark: '#2E5390', hair: 'mail', hairCol: '#9A4A2E', capCol: '#2E5390', lashes: true, iris: '#6B8F3A', pants: '#2E3E5C', bag: '#8A5A3B' },
  dog: { kind: 'dog', fur: '#D89A55', furDark: '#A86C34' },
};
export const CW = 512, CH = 860;
// three head-and-face designs to choose from; the body, clothes and poses are shared
export const STYLES = {
  A: { name: 'Soft round', HW: 160, HH: 158, R: 158, lw: 8, eye: 'glossy', ey: -2, es: 62, nose: true, shine: true },
  B: { name: 'Bean eyes', HW: 140, HH: 172, R: 120, lw: 9, eye: 'bean', ey: -18, es: 50, nose: false, shine: true },
  C: { name: 'Big eyes', HW: 175, HH: 150, R: 110, lw: 8, eye: 'big', ey: -6, es: 64, nose: false, shine: true },
};
let ST = null;   // null: the original squircle face
export function setStyle(k) { ST = STYLES[k] || null; }   // canvas size; the figure stands on the bottom edge
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
export function draw(g, L, q) {
  g.clearRect(0, 0, CW, CH);
  if (L.kind === 'dog') return dog(g, L, q);
  g.save(); g.translate(CW / 2, CH - 20 - q.y * 300); if (L.fit) g.scale(L.fit, L.fit);   // fit: tall hats stay on the canvas
  if (q.dir < 0) g.scale(-1, 1);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const fill = q.sil ? '#2A1F3D' : null, F = (c) => fill || c;
  const hipY = -215, shY = -425, sw = q.walk ? Math.sin(q.ph) : 0;
  g.rotate(q.tilt * 0.6);
  // a thick limb: ink outline, then the cloth colour on top (sleeves, trouser legs)
  const limb = (pts, w, col) => { g.beginPath(); g.moveTo(...pts[0]); if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]); else g.lineTo(...pts[1]);
    g.strokeStyle = F(INK); g.lineWidth = w + 12; g.stroke(); if (!fill) { g.strokeStyle = col; g.lineWidth = w; g.stroke(); } };
  // legs: trousers and chunky shoes
  for (const s of [-1, 1]) {
    const fx = s * 36 + s * sw * 30, lift = q.walk ? Math.max(0, s * Math.cos(q.ph)) * 30 : 0;
    limb([[s * 34, hipY], [fx, -lift - 34]], 40, L.pants);
    g.fillStyle = F(INK); g.beginPath(); g.ellipse(fx + s * 16, -lift - 18, 40, 22, 0, 0, 7); g.fill();
    if (!fill) { g.fillStyle = '#F4F1EA'; g.fillRect(fx + s * 16 - 36, -lift - 9, 72, 6); }
  }
  // arms (behind the top): sideways raise a, forward f bends the hand toward the face
  const arm = (s, a, f) => {
    const sx = s * 78, sy = shY + 30, len = 165;
    let hx = sx + s * Math.sin(a) * len, hy = sy + Math.cos(a) * len;
    if (f > 1) { const k = Math.min(1, f - 1); hx = hx + (s * 40 - hx) * k; hy = hy + (shY - 150 - hy) * k; }
    const ex = (sx + hx) / 2 + s * 20, ey = (sy + hy) / 2;
    limb([[sx, sy], [ex, ey], [hx, hy]], 34, L.top);
    g.fillStyle = F(SKIN); g.strokeStyle = F(INK); g.lineWidth = 6; g.beginPath(); g.arc(hx, hy, 23, 0, 7); g.fill(); if (!fill) g.stroke();
  };
  arm(-1, q.aL + (q.walk ? -sw * 0.35 : 0), 0);
  // the top: a full, rounded body with a hem, shaded on the side away from the light
  const body = () => { g.beginPath(); g.moveTo(-84, shY); g.quadraticCurveTo(-112, hipY - 60, -100, hipY + 12); g.quadraticCurveTo(0, hipY + 30, 100, hipY + 12); g.quadraticCurveTo(112, hipY - 60, 84, shY); g.quadraticCurveTo(0, shY - 26, -84, shY); g.closePath(); };
  g.fillStyle = F(L.top); g.strokeStyle = F(INK); g.lineWidth = 10; body(); g.fill();
  if (!fill) {
    g.save(); body(); g.clip(); g.fillStyle = 'rgba(40,20,60,0.16)'; g.fillRect(30, shY - 40, 120, 260); g.fillStyle = L.topDark; g.fillRect(-120, hipY - 8, 240, 40);
      if (L.hair === 'spikes') { g.strokeStyle = L.topDark; g.lineWidth = 7; rr(g, -52, hipY - 92, 104, 52, 14); g.stroke(); g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 22, shY + 4); g.lineTo(s * 26, shY + 70); g.stroke(); } }
    else { g.strokeStyle = '#FFFFFF'; g.lineWidth = 12; g.beginPath(); g.moveTo(-104, hipY - 70); g.lineTo(104, hipY - 70); g.stroke(); g.fillStyle = L.topDark; g.beginPath(); g.ellipse(0, shY + 2, 54, 20, 0, 0, Math.PI); g.fill(); }
    g.restore();
  }
  body(); g.stroke();
  if (L.bag && !fill) { g.strokeStyle = '#5A3A22'; g.lineWidth = 12; g.beginPath(); g.moveTo(-70, shY + 10); g.lineTo(80, hipY - 20); g.stroke(); g.fillStyle = L.bag; g.strokeStyle = INK; g.lineWidth = 7; rr(g, 48, hipY - 60, 90, 74, 12); g.fill(); g.stroke(); }
  if (L.scarf && !fill) { g.fillStyle = L.scarf; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(-50, shY - 4); g.lineTo(50, shY - 4); g.lineTo(0, shY + 56); g.closePath(); g.fill(); g.stroke(); }
  arm(1, q.aR + (q.walk ? sw * 0.35 : 0), q.fR);
  // head: a soft squircle
  const HW = ST ? ST.HW : 170, HH = ST ? ST.HH : 150, hy = shY - HH;
  g.save(); g.translate(0, hy); g.rotate(q.tilt * 0.5);
  if (L.hair === 'bob' && !fill) { g.fillStyle = L.hairCol; rr(g, -HW - 14, -HH - 16, 2 * HW + 28, HH * 1.75, 80); g.fill(); }
  g.fillStyle = F(SKIN); g.strokeStyle = F(INK); g.lineWidth = 10; rr(g, -HW, -HH, 2 * HW, 2 * HH, ST ? Math.min(ST.R, HW, HH) : 120); g.fill(); g.lineWidth = ST ? ST.lw + 2 : 10; g.stroke();
  if (ST && !fill) { g.save(); rr(g, -HW, -HH, 2 * HW, 2 * HH, Math.min(ST.R, HW, HH)); g.clip(); g.fillStyle = 'rgba(200,120,100,0.13)'; g.beginPath(); g.ellipse(HW * 0.55, HH * 0.35, HW * 0.75, HH * 1.1, 0, 0, 7); g.fill(); g.restore(); }
  if (L.hair === 'spikes') {   // a full mop of hair: covers the top of the head, a fringe, three tufts flicking up
    g.fillStyle = F(L.hairCol); g.strokeStyle = F(INK); g.lineWidth = ST ? ST.lw : 8;
    g.beginPath(); g.moveTo(-HW - 8, -HH * 0.18);
    g.quadraticCurveTo(-HW - 14, -HH - 20, -HW * 0.35, -HH - 34); g.lineTo(-HW * 0.45, -HH - 92); g.lineTo(-HW * 0.08, -HH - 40); g.lineTo(HW * 0.1, -HH - 110); g.lineTo(HW * 0.32, -HH - 36); g.lineTo(HW * 0.62, -HH - 80); g.lineTo(HW * 0.66, -HH - 22);
    g.quadraticCurveTo(HW + 16, -HH - 8, HW + 8, -HH * 0.18);
    g.quadraticCurveTo(HW * 0.6, -HH * 0.62, HW * 0.15, -HH * 0.48); g.quadraticCurveTo(-HW * 0.2, -HH * 0.72, -HW * 0.45, -HH * 0.46); g.quadraticCurveTo(-HW * 0.8, -HH * 0.6, -HW - 8, -HH * 0.18); g.closePath();
    g.fill(); if (!fill) { g.stroke(); if (ST?.shine) { g.strokeStyle = 'rgba(255,236,190,0.75)'; g.lineWidth = 10; g.beginPath(); g.moveTo(-HW * 0.65, -HH * 0.78); g.quadraticCurveTo(-HW * 0.25, -HH - 18, HW * 0.2, -HH * 0.92); g.stroke(); } }
  }
  if (L.hair === 'bob' && !fill) { g.fillStyle = L.hairCol; g.beginPath(); g.moveTo(-HW + 6, -30); g.quadraticCurveTo(-HW, -HH - 10, 0, -HH - 12); g.quadraticCurveTo(HW, -HH - 10, HW - 6, -30); g.quadraticCurveTo(60, -78, -HW + 6, -30); g.fill(); if (ST?.shine) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 12; g.beginPath(); g.arc(-20, -HH + 40, HW * 0.7, Math.PI * 1.15, Math.PI * 1.45); g.stroke(); } }
  if (L.hair === 'chef' && !fill) {   // sideburns, then a tall puffy toque
    g.fillStyle = L.hairCol; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * (HW - 14), -HH * 0.25, 22, 50, 0, 0, 7); g.fill(); } }
  if (L.hair === 'chef') { g.fillStyle = F('#FFFFFF'); g.strokeStyle = F(INK); g.lineWidth = 8; rr(g, -HW * 0.75, -HH - 50, HW * 1.5, 70, 14); g.fill(); g.stroke();
    for (const [x, y, r] of [[-70, -HH - 95, 62], [70, -HH - 95, 62], [0, -HH - 135, 72]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); }
    g.beginPath(); g.ellipse(0, -HH - 70, HW * 0.72, 40, 0, 0, 7); g.fill(); }
  if (L.hair === 'bun') { g.fillStyle = F(L.hairCol); g.strokeStyle = F(INK); g.lineWidth = 8;
    g.beginPath(); g.arc(0, -HH - 40, 60, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-HW - 6, -HH * 0.1); g.quadraticCurveTo(-HW - 10, -HH - 26, 0, -HH - 24); g.quadraticCurveTo(HW + 10, -HH - 26, HW + 6, -HH * 0.1); g.quadraticCurveTo(HW * 0.5, -HH * 0.7, 0, -HH * 0.62); g.quadraticCurveTo(-HW * 0.5, -HH * 0.7, -HW - 6, -HH * 0.1); g.fill(); g.stroke(); }
  if (L.hair === 'mail') { g.fillStyle = F(L.hairCol); g.strokeStyle = F(INK); g.lineWidth = 8;
    g.beginPath(); g.ellipse(-HW - 20, -HH * 0.05, 34, 80, 0.3, 0, 7); g.fill(); g.stroke();   // ponytail
    g.beginPath(); g.moveTo(-HW - 4, -HH * 0.15); g.quadraticCurveTo(-HW, -HH - 10, 0, -HH - 10); g.quadraticCurveTo(HW, -HH - 10, HW + 4, -HH * 0.15); g.quadraticCurveTo(HW * 0.3, -HH * 0.55, -HW - 4, -HH * 0.15); g.fill(); g.stroke();
    g.fillStyle = F(L.capCol); g.beginPath(); g.ellipse(0, -HH + 6, HW * 0.92, 66, 0, Math.PI, 0); g.fill(); g.stroke(); rr(g, -20, -HH - 8, HW + 60, 24, 12); g.fill(); g.stroke(); }
  if (L.hair === 'cap') {   // a baseball cap worn backwards over a few tufts
    g.fillStyle = F('#6B4A35'); for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * (HW - 20), -HH * 0.35, 26, 40, 0, 0, 7); g.fill(); }
    g.fillStyle = F(L.hairCol); g.strokeStyle = F(INK); g.lineWidth = 8;
    g.beginPath(); g.moveTo(-HW - 4, -HH * 0.3); g.quadraticCurveTo(-HW, -HH - 40, 0, -HH - 42); g.quadraticCurveTo(HW, -HH - 40, HW + 4, -HH * 0.3); g.quadraticCurveTo(0, -HH * 0.52, -HW - 4, -HH * 0.3); g.fill(); g.stroke();
    rr(g, -HW - 70, -HH * 0.42, 110, 26, 13); g.fill(); g.stroke();
    if (!fill) { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(0, -HH - 40, 12, 0, 7); g.fill(); }
  }
  if (!fill) face(g, L, q);
  else if (q.eyes > 0.05) {   // a shadow that stood up: two white eyes, nothing else
    g.globalAlpha = q.eyes; g.fillStyle = '#FFFFFF';
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 56, -10, 26, 34, 0, 0, 7); g.fill(); }
    g.fillStyle = '#2A1F3D'; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 56 + 8, -4, 12, 0, 7); g.fill(); }
    if (q.mood === 'flat' || q.mood === 'annoyed') { g.fillStyle = '#2A1F3D'; for (const s of [-1, 1]) g.fillRect(s * 56 - 30, -46, 60, 26); }
    g.globalAlpha = 1;
  }
  g.restore();
  g.restore();
}
function dog(g, L, q) {   // a side-on dog: round body, floppy ear, wagging tail, legs that trot; head turns with dir
  const F = (c) => (q.sil ? '#2A1F3D' : c), lw = 9;
  g.save(); g.translate(CW / 2, CH - 20 - q.y * 300); if (q.dir < 0) g.scale(-1, 1); g.lineCap = 'round'; g.lineJoin = 'round';
  const ph = q.walk ? q.ph * 1.6 : 0, wag = Math.sin((q.t || 0) * 14) * 0.5;
  g.strokeStyle = F(INK); g.lineWidth = lw;
  for (const [x, o] of [[-70, 0], [-40, Math.PI], [55, Math.PI], [85, 0]]) { g.fillStyle = F(L.furDark); g.beginPath(); g.roundRect(x - 13, -110 + Math.max(0, Math.sin(ph + o)) * -14, 26, 104, 12); g.fill(); g.stroke(); }
  g.save(); g.translate(-105, -170); g.rotate(-0.9 + wag); g.fillStyle = F(L.fur); g.beginPath(); g.ellipse(0, -40, 13, 48, 0, 0, 7); g.fill(); g.stroke(); g.restore();   // tail
  g.fillStyle = F(L.fur); g.beginPath(); g.ellipse(0, -160, 120, 70, 0, 0, 7); g.fill(); g.stroke();                       // body
  if (!q.sil) { g.fillStyle = '#F5E6D0'; g.beginPath(); g.ellipse(20, -128, 70, 32, 0, 0, Math.PI); g.fill(); }
  g.save(); g.translate(105, -235 + (q.talk || q.think ? Math.sin((q.t || 0) * 9) * 4 : 0));
  g.fillStyle = F(L.fur); g.beginPath(); g.ellipse(0, 0, 78, 70, 0, 0, 7); g.fill(); g.stroke();                              // head
  g.beginPath(); g.ellipse(62, 22, 46, 34, 0, 0, 7); g.fill(); g.stroke();                                                  // snout
  if (!q.sil) {
    g.fillStyle = INK; g.beginPath(); g.ellipse(102, 8, 16, 12, 0, 0, 7); g.fill();                                          // nose
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(22, -14, 18, 22, 0, 0, 7); g.fill(); g.lineWidth = 6; g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(28, -10, 10, 0, 7); g.fill(); g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(32, -15, 4, 0, 7); g.fill();
    g.lineWidth = 9; g.beginPath(); g.moveTo(2, -42); g.lineTo(40, q.mood === 'annoyed' ? -36 : -46); g.stroke();
    if (q.mood === 'happy' || q.talk) { g.fillStyle = '#F07C8A'; g.beginPath(); g.ellipse(70, 56, 14, 20, 0, 0, Math.PI); g.fill(); }
  }
  g.fillStyle = F(L.furDark); g.beginPath(); g.ellipse(-38, 10, 26, 58, 0.35, 0, 7); g.fill(); g.lineWidth = lw; g.stroke();   // floppy ear
  g.restore(); g.restore();
}
function face(g, L, q) {
  const m = q.mood || 'calm', look = q.dir < 0 ? -1 : 1, px = 12 * look * (q.lookX ?? 1);
  // cheeks and freckles
  g.fillStyle = 'rgba(242,120,120,0.35)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 96, 46, 30, 18, 0, 0, 7); g.fill(); }
  if (L.freckles) { g.fillStyle = '#C9855A'; for (const [x, y] of [[-100, 30], [-84, 40], [-108, 48], [100, 30], [86, 42], [110, 48]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } }
  // eyes
  g.lineWidth = 7; g.strokeStyle = INK;
  for (const s of [-1, 1]) {
    const ex = s * (ST ? ST.es : 58), ey = ST ? ST.ey : -14;
    if (q.blink && m !== 'happy' && m !== 'closed' && m !== 'panic') { g.beginPath(); g.moveTo(ex - 26, ey + 6); g.quadraticCurveTo(ex, ey + 14, ex + 26, ey + 6); g.lineWidth = 9; g.stroke(); g.lineWidth = 7; continue; }
    if (m === 'happy' || m === 'closed') { g.beginPath(); m === 'happy' ? g.arc(ex, ey + 12, 24, Math.PI * 1.15, Math.PI * 1.85) : (g.moveTo(ex - 24, ey + 4), g.lineTo(ex + 24, ey + 4)); g.lineWidth = 9; g.stroke(); g.lineWidth = 7; continue; }
    const big = m === 'panic' ? 1.25 : m === 'up' ? 1.12 : 1, pr = m === 'panic' ? 11 : 17;
    if (ST?.eye === 'bean') { g.fillStyle = INK; g.beginPath(); g.ellipse(ex + px * 0.5, ey, 15 * big, 27 * big, 0, 0, 7); g.fill(); g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(ex + px * 0.5 + 5, ey - 11, 6, 0, 7); g.fill(); continue; }
    if (ST?.eye === 'glossy' || ST?.eye === 'big') {
      const k = ST.eye === 'big' ? 1.25 : 1, iris = L.iris || '#6B4A2E';
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(ex, ey, 32 * k * big, 38 * k * big, 0, 0, 7); g.fill(); g.lineWidth = ST.lw; g.stroke();
      g.save(); g.beginPath(); g.ellipse(ex, ey, 32 * k * big, 38 * k * big, 0, 0, 7); g.clip();
      g.fillStyle = iris; g.beginPath(); g.arc(ex + px, ey + 6, (m === 'panic' ? 14 : 24) * k, 0, 7); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(ex + px, ey + 6, (m === 'panic' ? 8 : 13) * k, 0, 7); g.fill();
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(ex + px + 9 * k, ey - 4, 8 * k, 0, 7); g.fill(); g.beginPath(); g.arc(ex + px - 8 * k, ey + 16, 3.5 * k, 0, 7); g.fill();
      g.restore();
      if (ST.eye === 'big') { g.lineWidth = ST.lw + 3; g.beginPath(); g.ellipse(ex, ey, 32 * k * big, 38 * k * big, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); if (L.lashes) for (const d of [0.15, 0.32]) { g.beginPath(); const a2 = Math.PI * (s > 0 ? 1.92 - d : 1.08 + d); g.moveTo(ex + Math.cos(a2) * 38, ey + Math.sin(a2) * 46); g.lineTo(ex + Math.cos(a2) * 52, ey + Math.sin(a2) * 58); g.stroke(); } }
      if (m === 'flat') { g.fillStyle = SKIN; g.fillRect(ex - 44, ey - 56, 88, 50); g.lineWidth = ST.lw; g.beginPath(); g.moveTo(ex - 36, ey - 6); g.lineTo(ex + 36, ey - 6); g.stroke(); }
      continue;
    }
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(ex, ey, 30 * big, 40 * big, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(ex + px, ey + 6, pr, 0, 7); g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(ex + px + 6, ey - 2, 5, 0, 7); g.fill();
    if (m === 'flat') { g.fillStyle = SKIN; g.fillRect(ex - 34, ey - 46, 68, 38); g.beginPath(); g.moveTo(ex - 32, ey - 8); g.lineTo(ex + 32, ey - 8); g.stroke(); }
  }
  if (ST?.nose) { g.fillStyle = 'rgba(200,110,90,0.5)'; g.beginPath(); g.ellipse(0, 30, 12, 8, 0, 0, 7); g.fill(); }
  if (L.glasses) { g.lineWidth = 6; const es = ST ? ST.es : 58, gy = ST ? ST.ey : -12, gr = ST?.eye === 'big' ? 54 : 46; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * es, gy, gr, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(-14, -16); g.lineTo(14, -16); g.stroke(); }
  // brows
  const bt = { panic: [-0.35, -22], annoyed: [0.35, 4], flat: [0, -2], up: [-0.2, -16] }[m] || [0, -8];
  g.lineWidth = ST ? ST.lw + 3 : 11; for (const s of [-1, 1]) { g.save(); g.translate(s * (ST ? ST.es : 58), (ST ? ST.ey - (ST.eye === 'big' ? 72 : 58) : -72) + bt[1]); g.rotate(s * bt[0]); g.beginPath(); g.moveTo(-24, 0); g.lineTo(24, 0); g.stroke(); g.restore(); }
  if (L.mustache) { g.fillStyle = L.hairCol; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * 30, 44, 36, 16, sx * -0.25, 0, 7); g.fill(); } }
  // mouth: talking opens and closes with the line
  g.lineWidth = 8; g.fillStyle = '#7A2E3A';
  const open = q.talk > 0 ? q.talk : m === 'panic' ? 0.9 : m === 'happy' ? 0.55 : 0;
  if (open > 0.05) { g.beginPath(); g.ellipse(0, 72, 30 + 8 * open, 8 + 30 * open, 0, 0, 7); g.fill(); g.stroke(); if (open > 0.35) { g.fillStyle = '#F07C8A'; g.beginPath(); g.ellipse(0, 72 + 14 * open, 16, 8 * open, 0, 0, 7); g.fill(); } }
  else if (m === 'flat' || m === 'annoyed') { g.beginPath(); g.moveTo(-26, 74); g.lineTo(26, 70); g.stroke(); }
  else { g.beginPath(); g.arc(0, 54, 32, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke(); }
}
