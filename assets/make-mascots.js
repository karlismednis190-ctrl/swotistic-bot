'use strict';
const fs = require('fs');
const path = require('path');
const { createCanvas } = require('@napi-rs/canvas');
const GIFEncoder = require('gif-encoder-2');
const W = 1280, H = 720, FPS = 24, FRAMES = 72;
const OUT_DIR = 'D:\\SwotisticBot\\assets'; fs.mkdirSync(OUT_DIR, { recursive: true });
const canvas = createCanvas(W, H); const ctx = canvas.getContext('2d');
ctx.lineJoin = 'round'; ctx.lineCap = 'round';
const INK = '#141414';
let boil = 0; // line-boil seed, changes every 2 frames
function rnd(seed) { const x = Math.sin(seed * 127.1 + boil * 311.7) * 43758.5453; return x - Math.floor(x); }
function jit(amt, seed) { return (rnd(seed) - 0.5) * 2 * amt; }

// rough (hand-drawn) ellipse
function rell(cx, cy, rx, ry, fill, lw = 9, seed = 1) {
  ctx.beginPath();
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr2 = 1 + jit(0.035, seed * 50 + i);
    const x = cx + Math.cos(a) * rx * rr2, y = cy + Math.sin(a) * ry * (2 - rr2) * (1 + jit(0.03, seed * 70 + i));
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke(); }
}
function rline(x1, y1, x2, y2, w, color, seed = 3) {
  ctx.beginPath(); ctx.moveTo(x1 + jit(2, seed), y1 + jit(2, seed + 1));
  const mx = (x1 + x2) / 2 + jit(4, seed + 2), my = (y1 + y2) / 2 + jit(4, seed + 3);
  ctx.quadraticCurveTo(mx, my, x2 + jit(2, seed + 4), y2 + jit(2, seed + 5));
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}
function rpoly(pts, fill, lw = 9, seed = 5) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => { const px = x + jit(3, seed + i * 3), py = y + jit(3, seed + i * 3 + 1); i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); });
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke(); }
}
function rrect(x, y, w, h, r, fill, lw = 9, seed = 7) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke(); }
}
function limb(x1, y1, x2, y2, x3, y3, w, color, seed = 9) {
  rline(x1, y1, x2, y2, w + 10, INK, seed); rline(x1, y1, x2, y2, w, color, seed + 1);
  rline(x2, y2, x3, y3, w + 10, INK, seed + 2); rline(x2, y2, x3, y3, w, color, seed + 3);
}
function hand(cx, cy, r, skin = '#ffd9b3') { rell(cx, cy, r, r * 0.92, skin, 7, cx * 0.01 + cy); }

// ---- expressions: mode 0 = smug/deadpan, 1 = hyped wide-eye, 2 = laughing ----
function eyeMode(cx, cy, w, h, mode, lookX = 0, seed = 11) {
  if (mode === 2) { // >_< closed happy, thick arc
    ctx.beginPath(); ctx.arc(cx, cy + h * 0.18, w * 0.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); return;
  }
  rell(cx, cy, w / 2, h / 2, '#fff', 7, seed);
  if (mode === 0) { // half-lidded
    ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.16, w / 2 + 3, h * 0.26, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd9b3'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - w / 2 - 4, cy - h * 0.1); ctx.lineTo(cx + w / 2 + 4, cy - h * 0.14);
    ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(cx + lookX, cy + h * 0.08, w * 0.17, h * (mode === 1 ? 0.2 : 0.15), 0, 0, Math.PI * 2);
  ctx.fillStyle = INK; ctx.fill();
}
function brow(cx, cy, w, mode, seed = 13) {
  const lift = mode === 1 ? -16 : mode === 2 ? -6 : 0;
  const tilt = mode === 0 ? 6 : -4;
  rline(cx - w / 2, cy + tilt + lift, cx + w / 2, cy - tilt + lift, 8, INK, seed);
}
function mouthMode(cx, cy, w, mode, seed = 17) {
  if (mode === 0) { // smug flat smirk
    ctx.beginPath(); ctx.moveTo(cx - w / 2, cy);
    ctx.quadraticCurveTo(cx + w * 0.1, cy + 12, cx + w / 2, cy - 8);
    ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke(); return;
  }
  if (mode === 2) { // open laugh
    ctx.beginPath(); ctx.ellipse(cx, cy + 8, w / 2, w * 0.34, 0, 0, Math.PI);
    ctx.closePath(); ctx.fillStyle = '#7a2d1d'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy + 22, w * 0.26, 10, 0, 0, Math.PI * 2); ctx.fillStyle = '#ff8fa3'; ctx.fill(); return;
  }
  // hyped jagged toothy grin
  const teeth = 6, tw = w / teeth, th = 26;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - 4);
  for (let i = 0; i <= teeth; i++) ctx.lineTo(cx - w / 2 + i * tw, cy + (i % 2 ? th : 2));
  ctx.lineTo(cx + w / 2, cy - 4); ctx.closePath();
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.stroke();
}
function sweat(cx, cy) {
  ctx.beginPath(); ctx.moveTo(cx, cy - 22);
  ctx.quadraticCurveTo(cx + 15, cy + 4, cx + 12, cy + 14);
  ctx.quadraticCurveTo(cx + 6, cy + 24, cx, cy + 24);
  ctx.quadraticCurveTo(cx - 6, cy + 24, cx - 12, cy + 14);
  ctx.quadraticCurveTo(cx - 15, cy + 4, cx, cy - 22);
  ctx.closePath(); ctx.fillStyle = '#6ec6ff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
}

function background(t, hype) {
  ctx.fillStyle = '#f4f1e6'; ctx.fillRect(0, 0, W, H);
  // halftone dots
  ctx.fillStyle = 'rgba(20,20,20,0.10)';
  for (let x = 24; x < W; x += 46) for (let y = 24; y < 540; y += 46) { ctx.beginPath(); ctx.arc(x + ((y / 46) % 2) * 22, y, 4, 0, 7); ctx.fill(); }
  // floor scribble band
  ctx.fillStyle = '#d8d2c0'; ctx.fillRect(0, 578, W, H - 578);
  for (let i = 0; i < 26; i++) rline(40 + i * 50, 592 + (i % 3) * 22, 92 + i * 50, 590 + (i % 3) * 22, 4, 'rgba(20,20,20,0.35)', i);
  // speed lines when hyped
  if (hype) {
    ctx.strokeStyle = 'rgba(20,20,20,0.5)';
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, r1 = 300 + (i % 4) * 45, r2 = r1 + 70 + (i % 3) * 30;
      ctx.lineWidth = 5; ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r1, 330 + Math.sin(a) * r1);
      ctx.lineTo(W / 2 + Math.cos(a) * r2, 330 + Math.sin(a) * r2); ctx.stroke();
    }
  }
  // glitch bars
  if ((boil % 17) === 0) {
    ctx.fillStyle = 'rgba(255,45,120,0.35)'; ctx.fillRect(0, 180, W, 16);
    ctx.fillStyle = 'rgba(45,200,255,0.35)'; ctx.fillRect(0, 210, W, 10);
    ctx.fillStyle = 'rgba(20,20,20,0.25)'; ctx.fillRect(430, 300, 420, 12);
  }
}

function drawLTLCS(t, mode) {
  const bounce = mode === 1 ? -26 : mode === 2 ? -12 : 0;
  const bob = Math.sin(t * Math.PI * 4) * (mode === 0 ? 4 : 9);
  ctx.save(); ctx.translate(380, 612 + bounce + bob); ctx.rotate(mode === 1 ? -0.04 : 0.02);
  // legs/shoes (baggy jeans, scuffed red sneakers)
  rrect(-58, -108, 44, 86, 12, '#333a5e', 9, 21); rrect(14, -108, 44, 86, 12, '#333a5e', 9, 22);
  rell(-40, -14, 40, 18, '#e63946', 8, 23); rell(40, -14, 40, 18, '#e63946', 8, 24);
  rline(-64, -20, -20, -20, 5, 'rgba(255,255,255,0.8)', 25);
  // pointing arm (right, toward viewer/right)
  const px = 150, py = mode === 2 ? -168 : -150;
  limb(66, -178, 118, -172, px, py, 24, '#232323', 31);
  hand(px, py, 21);
  rline(px, py, px + 44, py - 6, 13, '#ffd9b3', 33); // pointing finger
  // other arm in pocket
  limb(-66, -175, -96, -110, -52, -118, 24, '#232323', 35);
  // body: oversized black hoodie, white scribble star
  rrect(-84, -218, 168, 142, 30, '#232323', 10, 37);
  ctx.save(); ctx.translate(0, -158);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 13 : 28, a = (i * Math.PI) / 5 - Math.PI / 2; const X = Math.cos(a) * r, Y = Math.sin(a) * r; i === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
  ctx.closePath(); ctx.fillStyle = '#f4f1e6'; ctx.fill(); ctx.restore();
  rline(-20, -212, -23, -186, 6, '#f4f1e6', 39); rline(20, -212, 23, -186, 6, '#f4f1e6', 40);
  // head
  rell(-104, -296, 19, 24, '#ffd9b3', 8, 41); rell(104, -296, 19, 24, '#ffd9b3', 8, 42);
  rell(0, -292, 108, 103, '#ffd9b3', 10, 43);
  // spiky swoop hair (covers top, fringe spikes down)
  rpoly([[-106, -312], [-96, -382], [-52, -356], [-34, -398], [2, -362], [36, -396], [58, -360], [98, -378], [104, -312], [66, -336], [30, -318], [-6, -342], [-44, -320], [-76, -340]], '#26307a', 9, 45);
  rline(-60, -366, -30, -352, 6, 'rgba(255,255,255,0.35)', 47);
  // face
  brow(-42, -322, 52, mode, 51); brow(42, -322, 52, mode === 0 ? 1 : mode, 52);
  eyeMode(-42, -292, 38, mode === 1 ? 58 : 46, mode, 10, 53);
  eyeMode(42, -292, 38, mode === 1 ? 58 : 46, mode === 0 ? 0 : mode, 10, 54);
  mouthMode(0, -240, mode === 1 ? 86 : 64, mode, 55);
  rline(58, -258, 76, -240, 6, '#c97b4a', 56); // cheek scar-ish scratch
  if (mode === 1) sweat(118, -330);
  ctx.restore();
}

function drawP0UI(t, mode) {
  const bounce = mode === 1 ? -22 : mode === 2 ? -14 : 0;
  const bob = Math.sin(t * Math.PI * 4 + Math.PI) * (mode === 0 ? 4 : 10);
  ctx.save(); ctx.translate(895, 612 + bounce + bob); ctx.rotate(mode === 1 ? 0.04 : -0.02);
  // legs/shoes
  rrect(-46, -66, 34, 50, 10, '#4a4e69', 8, 61); rrect(12, -66, 34, 50, 10, '#4a4e69', 8, 62);
  rell(-32, -12, 33, 16, '#f4f1e6', 8, 63); rell(32, -12, 33, 16, '#f4f1e6', 8, 64);
  const fy = mode === 2 ? -222 : -196;
  // body: oversized striped maroon sweater
  rrect(-76, -164, 152, 114, 28, '#8e2434', 10, 71);
  rline(-70, -128, 70, -128, 10, '#f4f1e6', 72); rline(-72, -94, 72, -94, 10, '#f4f1e6', 73);
  // choker
  rrect(-34, -176, 68, 18, 8, '#141414', 6, 74);
  // head + messy bob
  rell(0, -272, 118, 76, '#232323', 10, 75); // hair mass behind (top only, no beard point)
  rrect(-122, -300, 36, 150, 14, '#232323', 9, 76); rrect(86, -300, 36, 140, 14, '#232323', 9, 77);
  rell(0, -230, 102, 98, '#ffe3c9', 10, 78);
  // choppy fringe with pink streak
  rpoly([[-102, -268], [-88, -338], [-40, -320], [-18, -348], [16, -318], [42, -346], [66, -318], [100, -332], [102, -268], [70, -292], [44, -266], [18, -296], [-12, -268], [-42, -294], [-72, -270]], '#232323', 9, 79);
  rpoly([[-40, -338], [-30, -292], [-14, -300], [-20, -344]], '#ff6fa5', 6, 80);
  // headphones around neck (band ends at sides, cups below ears)
  rrect(-104, -238, 26, 50, 10, '#141414', 7, 81); rrect(78, -238, 26, 50, 10, '#141414', 7, 82);
  // arms + phone drawn in FRONT of hair so they read clearly
  limb(-62, -142, -104, -176, -128, -196, 22, '#5c1a24', 65);
  hand(-130, -198, 19);
  limb(62, -142, 96, -168, 104, fy, 22, '#5c1a24', 69);
  hand(104, fy - 10, 20);
  ctx.save(); ctx.translate(-148, -222); ctx.rotate(-0.18);
  rrect(-26, -42, 52, 84, 10, '#141414', 8, 67);
  ctx.fillStyle = '#9be7ff'; ctx.fillRect(-18, -30, 36, 52);
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(-18, -30, 36, 52);
  rell(0, 6, 8, 8, '#141414', 0, 68);
  ctx.restore();
  // face: one eye often covered by fringe -> visible wide eye + fringe-side eye drawn smaller/lower
  brow(-40, -282, 48, mode, 83); brow(40, -282, 48, mode, 84);
  eyeMode(-40, -238, 36, mode === 1 ? 54 : 42, mode, -8, 85);
  eyeMode(40, -240, 34, mode === 1 ? 50 : 38, mode === 2 ? 2 : mode, -8, 86);
  mouthMode(0, -192, mode === 1 ? 78 : 58, mode, 87);
  rell(-64, -208, 14, 9, 'rgba(255,110,140,0.45)', 0, 88); rell(66, -208, 14, 9, 'rgba(255,110,140,0.45)', 0, 89);
  if (mode !== 2) sweat(-108, -272);
  ctx.restore();
}

function drawFrame(t, f) {
  boil = f >> 1; // line boil: redraw jitter every 2 frames
  const modeL = Math.floor(t / 0.75) % 3;
  const modeP = (Math.floor(t / 0.75) + 1) % 3;
  background(t, modeL === 1 || modeP === 1);
  drawLTLCS(t, modeL);
  drawP0UI(t, modeP);
  // scribbled ground shadow lines already in bg; add impact stars on hype
  if (modeL === 1) { ctx.save(); ctx.rotate(0.4); }
  if (modeL === 1 || modeP === 1) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t; ctx.moveTo(640 + Math.cos(a) * 60, 120 + Math.sin(a) * 30); ctx.lineTo(640 + Math.cos(a) * 95, 120 + Math.sin(a) * 48); }
    ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
  }
}

// sheet: pick a frame where both are mid-expression, eyes open (t=1.0 -> L mode1 hyped, P mode2 laugh... choose 0.8)
drawFrame(0.8, 19);
ctx.save(); ctx.translate(380, 686); ctx.rotate(-0.03);
ctx.font = 'bold 52px Arial'; ctx.textAlign = 'center';
ctx.lineWidth = 10; ctx.strokeStyle = '#141414'; ctx.strokeText('LTLCS', 0, 0); ctx.fillStyle = '#26307a'; ctx.fillText('LTLCS', 0, 0); ctx.restore();
ctx.save(); ctx.translate(895, 686); ctx.rotate(0.03);
ctx.font = 'bold 52px Arial'; ctx.textAlign = 'center';
ctx.lineWidth = 9; ctx.strokeStyle = '#141414'; ctx.strokeText('P0UI', 0, 0); ctx.fillStyle = '#8e2434'; ctx.fillText('P0UI', 0, 0); ctx.restore();
fs.writeFileSync(path.join(OUT_DIR, 'swotistic-mascots.png'), canvas.toBuffer('image/png'));
console.log('wrote v2 sheet');

const encoder = new GIFEncoder(W, H, 'octree', false);
encoder.setRepeat(0); encoder.setDelay(Math.round(1000 / FPS)); encoder.start();
for (let f = 0; f < FRAMES; f++) { drawFrame(f / FPS, f); encoder.addFrame(ctx); }
encoder.finish();
fs.writeFileSync(path.join(OUT_DIR, 'swotistic-mascots-animation.gif'), encoder.out.getData());
console.log('wrote v2 gif');
