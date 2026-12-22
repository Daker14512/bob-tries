// The 2D cast, drawn fresh every frame on a canvas that stands in the 3D street as a billboard.
// Big squircle head with expressive eyes and a talking mouth, a coloured top, thick ink stick limbs.
// draw(g, look, q): look = character design; q = { aL, aR, fL, fR, y, tilt, walk, ph, mood, talk, dir, sil }
const INK = '#2B2233', SKIN = '#FBE3CC';
export const LOOKS = {
  bob: { top: '#F2675A', topDark: '#C94A40', hair: 'spikes', hairCol: '#E8742A', freckles: true, pants: '#3D4B6B' },
  nei: { top: '#59C9A5', topDark: '#3E9E80', hair: 'bob', hairCol: '#2A2230', glasses: true, pants: '#5A4A6B' },
  guest: { top: '#F2C230', topDark: '#C99B1E', hair: 'cap', hairCol: '#3F6FD6', pants: '#3D4B6B' },
};
export const CW = 512, CH = 768;   // canvas size; the figure stands on the bottom edge
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
export function draw(g, L, q) {
  g.clearRect(0, 0, CW, CH);
  g.save(); g.translate(CW / 2, CH - 20 - q.y * 300);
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
  arm(1, q.aR + (q.walk ? sw * 0.35 : 0), q.fR);
  // head: a soft squircle
  const hy = shY - 150, HW = 170, HH = 150;
  g.save(); g.translate(0, hy); g.rotate(q.tilt * 0.5);
  if (L.hair === 'bob' && !fill) { g.fillStyle = L.hairCol; rr(g, -HW - 14, -HH - 16, 2 * HW + 28, HH * 1.75, 80); g.fill(); }
  g.fillStyle = F(SKIN); g.strokeStyle = F(INK); g.lineWidth = 10; rr(g, -HW, -HH, 2 * HW, 2 * HH, 120); g.fill(); g.stroke();
  if (L.hair === 'spikes') { g.fillStyle = F(L.hairCol); g.beginPath(); g.moveTo(-120, -HH + 34); [[-95, -HH - 70], [-55, -HH + 10], [-5, -HH - 95], [35, -HH + 8], [90, -HH - 62], [125, -HH + 36]].forEach(([x, y]) => g.lineTo(x, y)); g.quadraticCurveTo(0, -HH - 18, -120, -HH + 34); g.fill(); if (!fill) { g.lineWidth = 8; g.stroke(); } }
  if (L.hair === 'bob' && !fill) { g.fillStyle = L.hairCol; g.beginPath(); g.moveTo(-HW + 6, -30); g.quadraticCurveTo(-HW, -HH - 10, 0, -HH - 12); g.quadraticCurveTo(HW, -HH - 10, HW - 6, -30); g.quadraticCurveTo(60, -78, -HW + 6, -30); g.fill(); }
  if (L.hair === 'cap') { g.fillStyle = F(L.hairCol); g.beginPath(); g.ellipse(0, -HH + 26, HW - 8, 64, 0, Math.PI, 0); g.fill(); rr(g, 10, -HH + 16, 190, 26, 13); g.fill(); }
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
function face(g, L, q) {
  const m = q.mood || 'calm', look = q.dir < 0 ? -1 : 1, px = 12 * look * (q.lookX ?? 1);
  // cheeks and freckles
  g.fillStyle = 'rgba(242,120,120,0.35)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 96, 46, 30, 18, 0, 0, 7); g.fill(); }
  if (L.freckles) { g.fillStyle = '#C9855A'; for (const [x, y] of [[-100, 30], [-84, 40], [-108, 48], [100, 30], [86, 42], [110, 48]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } }
  // eyes
  g.lineWidth = 7; g.strokeStyle = INK;
  for (const s of [-1, 1]) {
    const ex = s * 58, ey = -14;
    if (m === 'happy' || m === 'closed') { g.beginPath(); m === 'happy' ? g.arc(ex, ey + 12, 24, Math.PI * 1.15, Math.PI * 1.85) : (g.moveTo(ex - 24, ey + 4), g.lineTo(ex + 24, ey + 4)); g.lineWidth = 9; g.stroke(); g.lineWidth = 7; continue; }
    const big = m === 'panic' ? 1.25 : 1, pr = m === 'panic' ? 11 : 17;
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(ex, ey, 30 * big, 40 * big, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(ex + px, ey + 6, pr, 0, 7); g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(ex + px + 6, ey - 2, 5, 0, 7); g.fill();
    if (m === 'flat') { g.fillStyle = SKIN; g.fillRect(ex - 34, ey - 46, 68, 38); g.beginPath(); g.moveTo(ex - 32, ey - 8); g.lineTo(ex + 32, ey - 8); g.stroke(); }
  }
  if (L.glasses) { g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 58, -12, 44, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(-14, -16); g.lineTo(14, -16); g.stroke(); }
  // brows
  const bt = { panic: [-0.35, -22], annoyed: [0.35, 4], flat: [0, -2], up: [-0.2, -16] }[m] || [0, -8];
  g.lineWidth = 11; for (const s of [-1, 1]) { g.save(); g.translate(s * 58, -72 + bt[1]); g.rotate(s * bt[0]); g.beginPath(); g.moveTo(-24, 0); g.lineTo(24, 0); g.stroke(); g.restore(); }
  // mouth: talking opens and closes with the line
  g.lineWidth = 8; g.fillStyle = '#7A2E3A';
  const open = q.talk > 0 ? q.talk : m === 'panic' ? 0.9 : m === 'happy' ? 0.55 : 0;
  if (open > 0.05) { g.beginPath(); g.ellipse(0, 72, 30 + 8 * open, 8 + 30 * open, 0, 0, 7); g.fill(); g.stroke(); if (open > 0.35) { g.fillStyle = '#F07C8A'; g.beginPath(); g.ellipse(0, 72 + 14 * open, 16, 8 * open, 0, 0, 7); g.fill(); } }
  else if (m === 'flat' || m === 'annoyed') { g.beginPath(); g.moveTo(-26, 74); g.lineTo(26, 70); g.stroke(); }
  else { g.beginPath(); g.arc(0, 54, 32, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke(); }
}
