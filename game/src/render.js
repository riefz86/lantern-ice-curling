// render.js — everything drawn: the frozen harbour at first light seen from
// above, the sheet and house, granite stones with coloured handles, brush
// trails polished into the ice, aim guide, and the end / hammer / score HUD.

import { SHEET } from './physics.js';
import { TEAMS } from './match.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

let backdropCache = null;

function seededRandom(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// Static scene: dawn sky glow on harbour water, moored boats, dock, sheet, house.
export function buildBackdrop() {
  if (backdropCache) return backdropCache;
  const c = document.createElement('canvas');
  c.width = VIEW_W; c.height = VIEW_H;
  const g = c.getContext('2d');
  const rng = seededRandom(20261229);

  // Harbour water around the sheet, deep indigo warming toward the sunrise (right).
  const water = g.createLinearGradient(0, 0, VIEW_W, 0);
  water.addColorStop(0, '#0a1a33'); water.addColorStop(0.55, '#10304d');
  water.addColorStop(0.85, '#274b5e'); water.addColorStop(1, '#6b4a3a');
  g.fillStyle = water; g.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < 260; i++) {                     // dawn sparkle on the water
    g.fillStyle = `rgba(255,${170 + rng() * 60},110,${0.05 + rng() * 0.16})`;
    g.fillRect(rng() * VIEW_W, rng() * VIEW_H, 2 + rng() * 14, 1.4);
  }
  drawMooredBoats(g, rng);
  drawDockPlanks(g);

  // The sheet: polished ice, indigo in shadow, amber where the sun touches it.
  const ice = g.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, '#b9d4e2'); ice.addColorStop(0.45, '#d7e9ef');
  ice.addColorStop(0.8, '#f2e7d3'); ice.addColorStop(1, '#f7ddba');
  roundRect(g, SHEET.left - 14, SHEET.top - 14, SHEET.right - SHEET.left + 28, SHEET.bottom - SHEET.top + 28, 26);
  g.fillStyle = ice; g.fill();
  g.strokeStyle = 'rgba(255,190,110,0.85)'; g.lineWidth = 3; g.stroke();

  g.save();
  roundRect(g, SHEET.left - 14, SHEET.top - 14, SHEET.right - SHEET.left + 28, SHEET.bottom - SHEET.top + 28, 26);
  g.clip();
  for (let i = 0; i < 900; i++) {                     // pebble texture of curling ice
    g.fillStyle = `rgba(255,255,255,${0.10 + rng() * 0.22})`;
    g.beginPath(); g.arc(SHEET.left + rng() * (SHEET.right - SHEET.left), SHEET.top + rng() * (SHEET.bottom - SHEET.top), 1 + rng() * 1.8, 0, 7); g.fill();
  }
  for (let i = 0; i < 90; i++) {                      // skate scratches
    g.strokeStyle = `rgba(120,160,180,${0.08 + rng() * 0.12})`; g.lineWidth = 1;
    const x = SHEET.left + rng() * (SHEET.right - SHEET.left), y = SHEET.top + rng() * (SHEET.bottom - SHEET.top);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + rng() * 90, y + (rng() - 0.5) * 16); g.stroke();
  }
  drawSheetLines(g);
  drawHouseRings(g);
  g.restore();

  drawLanternStrings(g, rng);
  backdropCache = c;
  return c;
}

function drawMooredBoats(g, rng) {
  const boats = [
    { x: 205, y: 102, len: 190, hull: '#5a3226', trim: '#c98a4b' },
    { x: 1085, y: 100, len: 215, hull: '#24384f', trim: '#7fb3c8' },
  ];
  for (const b of boats) {
    g.save(); g.translate(b.x, b.y);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(4, 8, b.len / 2, 26, 0, 0, 7); g.fill();
    g.fillStyle = b.hull;
    g.beginPath();
    g.moveTo(-b.len / 2, 0); g.quadraticCurveTo(-b.len / 4, -26, b.len / 3, -20);
    g.quadraticCurveTo(b.len / 2, -8, b.len / 2 + 16, 0);
    g.quadraticCurveTo(b.len / 3, 20, -b.len / 4, 26);
    g.quadraticCurveTo(-b.len / 2, 12, -b.len / 2, 0); g.fill();
    g.strokeStyle = b.trim; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(240,230,210,0.9)';
    g.fillRect(-b.len / 5, -11, b.len / 3.2, 22);     // cabin
    g.fillStyle = '#ffd98a';
    for (let i = 0; i < 4; i++) g.fillRect(-b.len / 5 + 8 + i * 18, -5, 9, 9); // lit windows
    g.strokeStyle = 'rgba(230,220,200,0.7)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(b.len / 4, 0); g.lineTo(b.len / 4, -34); g.stroke(); // mast
    g.restore();
  }
  void rng;
}

function drawDockPlanks(g) {
  g.fillStyle = '#4a3626';
  g.fillRect(0, SHEET.top - 34, 44, SHEET.bottom - SHEET.top + 68);
  g.fillRect(VIEW_W - 44, SHEET.top - 34, 44, SHEET.bottom - SHEET.top + 68);
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
  for (let y = SHEET.top - 34; y < SHEET.bottom + 34; y += 26) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(44, y); g.stroke();
    g.beginPath(); g.moveTo(VIEW_W - 44, y); g.lineTo(VIEW_W, y); g.stroke();
  }
}

function drawSheetLines(g) {
  const midY = SHEET.houseY;
  g.strokeStyle = 'rgba(20,70,110,0.55)'; g.lineWidth = 2;
  g.setLineDash([10, 8]);
  g.beginPath(); g.moveTo(SHEET.left, midY); g.lineTo(SHEET.right, midY); g.stroke();
  g.setLineDash([]);
  // Hog lines and tee line.
  for (const [x, colour, w] of [[SHEET.hogLineX, '#c23b2e', 5], [SHEET.houseX, 'rgba(20,70,110,0.7)', 3], [330, '#c23b2e', 5]]) {
    g.strokeStyle = colour; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, SHEET.top); g.lineTo(x, SHEET.bottom); g.stroke();
  }
  g.fillStyle = 'rgba(194,59,46,0.9)';
  g.font = 'bold 15px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText('HOG LINE', SHEET.hogLineX, SHEET.top + 22);
  // Free guard zone shading between hog line and house.
  g.fillStyle = 'rgba(245,166,35,0.10)';
  g.fillRect(SHEET.hogLineX, midY - SHEET.ringRadii[0], SHEET.houseX - SHEET.ringRadii[0] - SHEET.hogLineX, SHEET.ringRadii[0] * 2);
  g.fillStyle = 'rgba(140,90,10,0.75)';
  g.font = 'bold 13px system-ui, sans-serif';
  g.fillText('FREE GUARD ZONE', (SHEET.hogLineX + SHEET.houseX - SHEET.ringRadii[0]) / 2, midY - SHEET.ringRadii[0] + 18);
  // The hack: two footholds the delivery pushes from.
  g.fillStyle = '#33506b';
  roundRect(g, SHEET.hackX - 26, midY - 30, 16, 24, 4); g.fill();
  roundRect(g, SHEET.hackX - 26, midY + 6, 16, 24, 4); g.fill();
  g.fillStyle = 'rgba(30,60,90,0.8)';
  g.font = 'bold 14px system-ui, sans-serif';
  g.fillText('HACK', SHEET.hackX - 18, midY + 58);
}

function drawHouseRings(g) {
  const rings = ['#e8862a', '#f6ecd9', '#12877a', '#f5a623'];
  SHEET.ringRadii.forEach((r, i) => {
    g.beginPath(); g.arc(SHEET.houseX, SHEET.houseY, r, 0, 7);
    g.fillStyle = rings[i]; g.fill();
    g.strokeStyle = 'rgba(40,50,70,0.35)'; g.lineWidth = 2; g.stroke();
  });
  g.beginPath(); g.arc(SHEET.houseX, SHEET.houseY, 4, 0, 7);
  g.fillStyle = '#7a3c00'; g.fill();
  g.fillStyle = 'rgba(90,45,0,0.85)';
  g.font = 'bold 14px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText('BUTTON', SHEET.houseX, SHEET.houseY + SHEET.ringRadii[0] + 24);
}

function drawLanternStrings(g, rng) {
  for (const yBase of [SHEET.top - 30, SHEET.bottom + 30]) {
    g.strokeStyle = 'rgba(20,20,30,0.6)'; g.lineWidth = 2;
    g.beginPath();
    for (let x = 60; x <= 1220; x += 20) {
      const y = yBase + Math.sin(x / 145) * 9;
      x === 60 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
    for (let x = 84; x <= 1200; x += 62) {
      const y = yBase + Math.sin(x / 145) * 9 + 8;
      const glow = g.createRadialGradient(x, y, 1, x, y, 26);
      glow.addColorStop(0, 'rgba(255,205,110,0.95)');
      glow.addColorStop(0.35, 'rgba(255,170,70,0.45)');
      glow.addColorStop(1, 'rgba(255,170,70,0)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(x, y, 26, 0, 7); g.fill();
      g.fillStyle = '#ffe3a8';
      g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill();
      g.strokeStyle = '#8a5a20'; g.lineWidth = 1.4; g.stroke();
    }
  }
  void rng;
}

// Polished brush marks left in the ice where sweepers worked.
export function drawBrushTrail(g, trail) {
  for (const seg of trail) {
    g.strokeStyle = `rgba(255,252,240,${seg.alpha * 0.55})`;
    g.lineWidth = seg.width;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(seg.x1, seg.y1); g.lineTo(seg.x2, seg.y2); g.stroke();
    g.strokeStyle = `rgba(190,220,235,${seg.alpha * 0.7})`;
    g.lineWidth = 1.6;
    for (const off of [-seg.width / 3, 0, seg.width / 3]) {
      g.beginPath(); g.moveTo(seg.x1, seg.y1 + off); g.lineTo(seg.x2, seg.y2 + off); g.stroke();
    }
  }
}

export function drawStone(g, stone, { counting = false, pulse = 0 } = {}) {
  const r = SHEET.stoneRadius;
  const team = TEAMS[stone.team];
  g.save(); g.translate(stone.x, stone.y);
  g.fillStyle = 'rgba(15,35,55,0.35)';
  g.beginPath(); g.ellipse(4, 6, r, r * 0.82, 0, 0, 7); g.fill();
  const granite = g.createRadialGradient(-r * 0.35, -r * 0.4, 2, 0, 0, r);
  granite.addColorStop(0, '#c8d2d8'); granite.addColorStop(0.6, '#8d9aa4'); granite.addColorStop(1, '#5d6a74');
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = granite; g.fill();
  g.strokeStyle = 'rgba(30,40,50,0.6)'; g.lineWidth = 1.6; g.stroke();
  const rng = seededRandom(stone.id * 7919);
  g.fillStyle = 'rgba(40,50,60,0.5)';
  for (let i = 0; i < 14; i++) {
    const a = rng() * 7, d = rng() * r * 0.8;
    g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.8, 1.8);
  }
  // Coloured running band and handle, rotating with the stone's spin.
  g.beginPath(); g.arc(0, 0, r * 0.78, 0, 7);
  g.strokeStyle = team.handle; g.lineWidth = 4; g.stroke();
  g.rotate(stone.angle);
  g.fillStyle = team.deep;
  roundRect(g, -r * 0.62, -3.4, r * 1.24, 6.8, 3.4); g.fill();
  g.fillStyle = team.handle;
  roundRect(g, -r * 0.62, -3.4, r * 1.24, 3.2, 1.6); g.fill();
  g.beginPath(); g.arc(0, 0, 3.6, 0, 7); g.fillStyle = '#e8e2d4'; g.fill();
  g.restore();
  if (counting) {
    g.save();
    g.strokeStyle = `rgba(255,215,90,${0.75 + Math.sin(pulse * 5) * 0.25})`;
    g.lineWidth = 3.4; g.setLineDash([7, 5]);
    g.beginPath(); g.arc(stone.x, stone.y, r + 7, pulse * 1.4, pulse * 1.4 + 7); g.stroke();
    g.restore();
  }
}

// Two brush heads working the ice ahead of a moving stone.
export function drawSweepers(g, stone, intensity, time) {
  if (intensity <= 0.03 || !stone.moving) return;
  const speed = stone.speed || 1;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  for (const side of [-1, 1]) {
    const wobble = Math.sin(time * 26 + side * 2.2) * 13 * intensity;
    const bx = stone.x + ux * 34 - uy * (side * 20 + wobble);
    const by = stone.y + uy * 34 + ux * (side * 20 + wobble);
    g.save(); g.translate(bx, by); g.rotate(Math.atan2(uy, ux));
    g.strokeStyle = '#7a5230'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-30, side * 16); g.stroke();
    g.fillStyle = side < 0 ? '#f5a623' : '#19b8a6';
    roundRect(g, -5, -15, 10, 30, 4); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = -12; i <= 12; i += 4) g.fillRect(4, i, 5, 2);
    g.restore();
  }
  // Ice spray kicked up by the brushes.
  g.fillStyle = 'rgba(255,255,255,0.8)';
  const rng = seededRandom(Math.floor(time * 24) * 131 + stone.id);
  for (let i = 0; i < 16 * intensity; i++) {
    const a = rng() * 7, d = 20 + rng() * 26;
    g.fillRect(stone.x + ux * 30 + Math.cos(a) * d, stone.y + uy * 30 + Math.sin(a) * d * 0.6, 2.4, 2.4);
  }
}

export function drawAimGuide(g, from, aimPoint, ghostPath, spin) {
  g.save();
  g.strokeStyle = 'rgba(20,60,100,0.65)'; g.lineWidth = 2.4; g.setLineDash([9, 8]);
  g.beginPath(); g.moveTo(from.x, from.y); g.lineTo(aimPoint.x, aimPoint.y); g.stroke();
  g.setLineDash([]);
  // Predicted first stretch of the real simulated line, curl included.
  if (ghostPath) {
    g.fillStyle = 'rgba(194,59,46,0.85)';
    ghostPath.forEach((p, i) => {
      if (i % 2) return;
      g.beginPath(); g.arc(p.x, p.y, 3.4, 0, 7); g.fill();
    });
  }
  // The skip's broom held at the aim point.
  g.translate(aimPoint.x, aimPoint.y);
  g.strokeStyle = '#7a5230'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(16, -42); g.stroke();
  g.fillStyle = '#c23b2e';
  roundRect(g, -13, -6, 26, 12, 4); g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 13px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText(spin === 0 ? 'STRAIGHT' : spin > 0 ? 'CURL ↷' : 'CURL ↶', 0, 30);
  g.restore();
}

// Top bar: end, hammer and score — on screen in every frame of the game.
export function drawHud(g, match, message) {
  g.fillStyle = 'rgba(6,18,36,0.92)';
  g.fillRect(0, 0, VIEW_W, 66);
  g.fillStyle = '#ffd98a';
  g.font = 'bold 21px Georgia, serif'; g.textAlign = 'left';
  g.fillText('🏮 LANTERN ICE', 18, 30);
  g.font = '13px system-ui, sans-serif'; g.fillStyle = '#a9c6d8';
  g.fillText('harbour curling at first light', 20, 52);

  const endLabel = match.extraEnd ? 'EXTRA END' : `END ${match.end} OF ${match.totalEnds}`;
  g.textAlign = 'center';
  g.fillStyle = '#ffffff'; g.font = 'bold 25px system-ui, sans-serif';
  g.fillText(endLabel, 500, 32);
  g.font = 'bold 16px system-ui, sans-serif';
  g.fillStyle = TEAMS[match.hammer].handle;
  g.fillText(`🔨 HAMMER: ${TEAMS[match.hammer].name} (throws last)`, 500, 56);

  g.textAlign = 'right';
  g.font = 'bold 27px system-ui, sans-serif';
  g.fillStyle = TEAMS.lantern.handle;
  g.fillText(`LANTERN ${match.score.lantern}`, 1006, 36);
  g.textAlign = 'center';
  g.fillStyle = '#ffffff'; g.fillText('—', 1032, 36);
  g.textAlign = 'left';
  g.fillStyle = TEAMS.tide.handle;
  g.fillText(`${match.score.tide} TIDE`, 1058, 36);
  g.textAlign = 'right';
  g.font = '13px system-ui, sans-serif'; g.fillStyle = '#a9c6d8';
  g.fillText('you are LANTERN · the skip AI is TIDE', 1262, 57);

  if (message) {
    g.textAlign = 'center';
    g.font = 'bold 19px system-ui, sans-serif';
    const w = g.measureText(message).width + 36;
    g.fillStyle = 'rgba(6,18,36,0.82)';
    roundRect(g, VIEW_W / 2 - w / 2, 76, w, 34, 17); g.fill();
    g.fillStyle = '#ffe9bd';
    g.fillText(message, VIEW_W / 2, 99);
  }
}

// Bottom strip: stones in hand, power meter with shot-weight markers, scoreboard.
export function drawBottomPanel(g, match, view) {
  g.fillStyle = 'rgba(6,18,36,0.92)';
  g.fillRect(0, 596, VIEW_W, VIEW_H - 596);
  g.textAlign = 'left';
  for (const [team, y] of [['lantern', 630], ['tide', 666]]) {
    g.fillStyle = TEAMS[team].handle;
    g.font = 'bold 15px system-ui, sans-serif';
    g.fillText(TEAMS[team].name, 18, y + 5);
    for (let i = 0; i < match.stonesPerEnd; i++) {
      const x = 118 + i * 30;
      g.beginPath(); g.arc(x, y, 11, 0, 7);
      if (i < match.stonesLeft(team)) {
        g.fillStyle = '#93a5b1'; g.fill();
        g.strokeStyle = TEAMS[team].handle; g.lineWidth = 3.4; g.stroke();
      } else {
        g.strokeStyle = 'rgba(160,180,195,0.4)'; g.lineWidth = 1.6; g.stroke();
      }
    }
    if (match.hammer === team) {
      g.font = '17px system-ui, sans-serif';
      g.fillText('🔨', 118 + match.stonesPerEnd * 30 + 4, y + 6);
    }
  }

  // Power meter with named shot weights.
  const px = 430, pw = 430, py = 632;
  g.fillStyle = '#a9c6d8'; g.font = 'bold 14px system-ui, sans-serif';
  g.fillText(view.shotKind ? `SHOT: ${view.shotKind.toUpperCase()}` : 'POWER', px, py - 10);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(g, px, py, pw, 20, 10); g.fill();
  const frac = Math.max(0, Math.min(1, (view.power - 150) / (660 - 150)));
  const grad = g.createLinearGradient(px, 0, px + pw, 0);
  grad.addColorStop(0, '#19b8a6'); grad.addColorStop(0.55, '#f5a623'); grad.addColorStop(1, '#c23b2e');
  g.fillStyle = grad;
  if (frac > 0.01) { roundRect(g, px, py, pw * frac, 20, 10); g.fill(); }
  g.font = 'bold 12px system-ui, sans-serif'; g.textAlign = 'center';
  for (const [label, speed] of [['GUARD', 268], ['DRAW', 322], ['FREEZE', 345], ['TAKEOUT', 438]]) {
    const x = px + ((speed - 150) / 510) * pw;
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, py - 3); g.lineTo(x, py + 23); g.stroke();
    g.fillStyle = '#d7e9ef'; g.fillText(label, x, py + (label === 'FREEZE' ? 54 : 40));
  }
  g.textAlign = 'left'; g.fillStyle = '#8fb2c6'; g.font = '13px system-ui, sans-serif';
  g.fillText(view.hint || '', px, py + 72);

  drawScoreboard(g, match, 905, 612);
}

function drawScoreboard(g, match, x, y) {
  const cols = Math.max(match.totalEnds, match.endScores.length);
  const cw = Math.min(34, 330 / (cols + 2));
  g.font = 'bold 13px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillStyle = '#a9c6d8';
  g.fillText('END', x + cw / 2, y + 12);
  for (let i = 0; i < cols; i++) g.fillText(String(i + 1), x + cw * (i + 1.5), y + 12);
  g.fillText('TOT', x + cw * (cols + 1.5), y + 12);
  [['lantern', y + 36], ['tide', y + 62]].forEach(([team, ry]) => {
    g.fillStyle = TEAMS[team].handle; g.textAlign = 'left';
    g.fillText(team === 'lantern' ? 'LAN' : 'TID', x - 2, ry);
    g.textAlign = 'center'; g.fillStyle = '#ffffff';
    for (let i = 0; i < cols; i++) {
      const s = match.endScores[i];
      g.fillText(s ? String(s[team]) : '·', x + cw * (i + 1.5), ry);
    }
    g.font = 'bold 16px system-ui, sans-serif';
    g.fillText(String(match.score[team]), x + cw * (cols + 1.5), ry);
    g.font = 'bold 13px system-ui, sans-serif';
  });
  g.strokeStyle = 'rgba(160,190,210,0.35)'; g.lineWidth = 1;
  g.strokeRect(x - 8, y - 4, cw * (cols + 2) + 10, 76);
}

export function drawBanner(g, title, subtitle) {
  g.save(); g.textAlign = 'center';
  g.font = 'bold 42px Georgia, serif';
  const w = Math.max(g.measureText(title).width, 420) + 80;
  g.fillStyle = 'rgba(6,18,36,0.88)';
  roundRect(g, 560 - w / 2, 196, w, subtitle ? 104 : 78, 20); g.fill();
  g.strokeStyle = '#f5a623'; g.lineWidth = 2.4; g.stroke();
  g.fillStyle = '#ffe9bd';
  g.fillText(title, 560, 252);
  if (subtitle) {
    g.font = '19px system-ui, sans-serif'; g.fillStyle = '#cfe3ee';
    g.fillText(subtitle, 560, 282);
  }
  g.restore();
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
