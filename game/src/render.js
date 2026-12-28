// Rendering: an aurora-lit night rink seen from above. Ice texture, house
// rings, stones, brush trails, HUD scoreboard and overlays — all Canvas 2D,
// pre-rendered where it is static so the frame stays cheap.

import { W, H, SHEET, STONE_R, TEAMS, ENDS, STONES_PER_END, clamp, mulberry32 } from './config.js';

let iceCanvas = null;

function buildIce() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rng = mulberry32(20261229);

  // Arena darkness with aurora wash
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#071426'); bg.addColorStop(0.5, '#0a1e38'); bg.addColorStop(1, '#050d1a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 220; i++) { // stars / crowd sparkle
    g.fillStyle = `rgba(200,230,255,${0.12 + rng() * 0.5})`;
    g.fillRect(rng() * W, rng() * 150, rng() < 0.12 ? 2 : 1, 1);
  }
  const aurora = (yBase, color, amp, phase) => {
    g.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y = yBase + Math.sin(x / 210 + phase) * amp + Math.sin(x / 67 + phase * 2) * 7;
      x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    for (let x = W; x >= 0; x -= 16) {
      const y = yBase + 46 + Math.sin(x / 210 + phase) * amp;
      g.lineTo(x, y);
    }
    g.closePath();
    const grad = g.createLinearGradient(0, yBase - 20, 0, yBase + 60);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.45, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fill();
  };
  aurora(26, 'rgba(64,255,190,.20)', 16, 0.6);
  aurora(52, 'rgba(90,160,255,.16)', 22, 2.4);
  aurora(8, 'rgba(190,110,255,.12)', 12, 4.1);

  // Boards
  roundRect(g, SHEET.x - 14, SHEET.y - 16, SHEET.w + 28, SHEET.h + 32, 18);
  g.fillStyle = '#123a5e'; g.fill();
  g.strokeStyle = 'rgba(140,210,255,.5)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(220,242,255,.85)';
  g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'center';
  const boards = ['AURORA SHEET', 'GRANITE & GLOW', 'SWEEP HARD', 'NORTHLIGHT RINK', 'BUTTON OR BUST'];
  boards.forEach((t, i) => g.fillText(t, 170 + i * 238, SHEET.y - 3));

  // Ice sheet
  const ice = g.createLinearGradient(SHEET.x, SHEET.y, SHEET.x, SHEET.y + SHEET.h);
  ice.addColorStop(0, '#dceefb'); ice.addColorStop(0.5, '#f4faff'); ice.addColorStop(1, '#cfe6f7');
  roundRect(g, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 10);
  g.fillStyle = ice; g.fill();
  g.save();
  roundRect(g, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 10); g.clip();
  // pebbled ice speckle + skate scratches
  for (let i = 0; i < 5200; i++) {
    const x = SHEET.x + rng() * SHEET.w, y = SHEET.y + rng() * SHEET.h;
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(150,190,225,.35)';
    g.fillRect(x, y, 1.4, 1.4);
  }
  g.strokeStyle = 'rgba(160,200,235,.28)'; g.lineWidth = 1;
  for (let i = 0; i < 90; i++) {
    const x = SHEET.x + rng() * SHEET.w, y = SHEET.y + rng() * SHEET.h;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + 40 + rng() * 90, y + (rng() - 0.5) * 26, x + 90 + rng() * 160, y + (rng() - 0.5) * 40);
    g.stroke();
  }
  // faint aurora reflection streaks on the ice
  for (let i = 0; i < 7; i++) {
    const x = SHEET.x + rng() * SHEET.w;
    const grad = g.createLinearGradient(x, SHEET.y, x + 130, SHEET.y + SHEET.h);
    grad.addColorStop(0, 'rgba(80,255,200,0)'); grad.addColorStop(0.5, 'rgba(80,255,200,.07)'); grad.addColorStop(1, 'rgba(80,255,200,0)');
    g.fillStyle = grad; g.fillRect(x, SHEET.y, 130, SHEET.h);
  }

  // House rings: 12ft blue, 8ft white, 4ft red, button white
  const ringColors = ['#2f7fd0', '#f7fbff', '#e23b3b', '#f7fbff'];
  SHEET.houseR.forEach((r, i) => {
    g.beginPath(); g.arc(SHEET.teeX, SHEET.cy, r, 0, Math.PI * 2);
    g.fillStyle = ringColors[i]; g.fill();
    g.strokeStyle = 'rgba(20,60,110,.35)'; g.lineWidth = 1.5; g.stroke();
  });
  g.beginPath(); g.arc(SHEET.teeX, SHEET.cy, 3, 0, Math.PI * 2);
  g.fillStyle = '#123a5e'; g.fill();

  // Lines: centre, tee, hog, back, hack
  g.strokeStyle = 'rgba(30,90,160,.55)'; g.lineWidth = 2;
  line(g, SHEET.x, SHEET.cy, SHEET.x + SHEET.w, SHEET.cy);
  line(g, SHEET.teeX, SHEET.y, SHEET.teeX, SHEET.y + SHEET.h);
  g.strokeStyle = 'rgba(226,59,59,.75)'; g.lineWidth = 5;
  line(g, SHEET.hogX, SHEET.y, SHEET.hogX, SHEET.y + SHEET.h);
  g.strokeStyle = 'rgba(30,90,160,.8)'; g.lineWidth = 3;
  line(g, SHEET.backX, SHEET.y, SHEET.backX, SHEET.y + SHEET.h);
  g.fillStyle = 'rgba(30,90,160,.9)';
  g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'left';
  g.fillText('HOG LINE', SHEET.hogX + 6, SHEET.y + 16);
  g.fillText('BACK LINE', SHEET.backX - 74, SHEET.y + SHEET.h - 8);
  // hack footholds
  g.fillStyle = '#8fb8d8';
  roundRect(g, SHEET.hackX - 34, SHEET.cy - 22, 26, 13, 4); g.fill();
  roundRect(g, SHEET.hackX - 34, SHEET.cy + 9, 26, 13, 4); g.fill();
  g.fillStyle = 'rgba(30,90,160,.9)';
  g.fillText('HACK', SHEET.hackX - 40, SHEET.cy - 30);
  g.restore();

  // sheet edge shading
  roundRect(g, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 10);
  g.strokeStyle = 'rgba(90,160,220,.65)'; g.lineWidth = 2; g.stroke();
  return c;
}

function line(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function drawStone(g, s, opts = {}) {
  const team = TEAMS[s.team];
  const r = STONE_R;
  // shadow
  g.beginPath(); g.ellipse(s.x + 3, s.y + 5, r * 0.98, r * 0.9, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(10,40,80,.30)'; g.fill();
  if (opts.glow) {
    g.beginPath(); g.arc(s.x, s.y, r + 7, 0, Math.PI * 2);
    g.fillStyle = team.glow; g.fill();
  }
  // granite body
  const body = g.createRadialGradient(s.x - r * 0.35, s.y - r * 0.4, r * 0.15, s.x, s.y, r);
  body.addColorStop(0, '#fdfefe'); body.addColorStop(0.55, '#c9d6e2'); body.addColorStop(1, '#7e93a8');
  g.beginPath(); g.arc(s.x, s.y, r, 0, Math.PI * 2);
  g.fillStyle = body; g.fill();
  g.strokeStyle = 'rgba(40,70,100,.55)'; g.lineWidth = 1.2; g.stroke();
  // running band
  g.beginPath(); g.arc(s.x, s.y, r * 0.82, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(90,120,150,.5)'; g.lineWidth = 2; g.stroke();
  // coloured handle: a bar across the top, rotated by the stone's turn
  g.save();
  g.translate(s.x, s.y); g.rotate(s.angle);
  const handle = g.createLinearGradient(0, -6, 0, 6);
  handle.addColorStop(0, team.main); handle.addColorStop(1, team.deep);
  roundRect(g, -r * 0.72, -5, r * 1.44, 10, 5);
  g.fillStyle = handle; g.fill();
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.stroke();
  g.beginPath(); g.arc(0, 0, 3.4, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
  g.restore();
  if (opts.counting) {
    g.beginPath(); g.arc(s.x, s.y, r + 4.5, 0, Math.PI * 2);
    g.strokeStyle = '#ffd94d'; g.lineWidth = 2.4;
    g.setLineDash([6, 5]); g.stroke(); g.setLineDash([]);
  }
}

function panel(g, x, y, w, h) {
  roundRect(g, x, y, w, h, 14);
  g.fillStyle = 'rgba(8,24,46,.82)'; g.fill();
  g.strokeStyle = 'rgba(120,200,255,.35)'; g.lineWidth = 1.4; g.stroke();
}

// Top HUD: title, end/hammer, scoreboard table, stones remaining.
export function drawHud(g, state) {
  panel(g, 36, 18, 1208, 148);
  g.textAlign = 'left';
  g.fillStyle = '#eaf6ff';
  g.font = '900 34px system-ui, sans-serif';
  g.fillText('AURORA SHEET', 58, 62);
  g.font = '600 14px system-ui, sans-serif';
  g.fillStyle = 'rgba(180,220,255,.85)';
  g.fillText('curling under the northern lights · you are EMBER, first to the button wins the end', 58, 86);

  const hammerTeam = TEAMS[state.hammer];
  g.font = '800 17px system-ui, sans-serif';
  g.fillStyle = '#ffd94d';
  g.fillText(`END ${Math.min(state.end, ENDS)} / ${ENDS}`, 58, 122);
  g.fillStyle = hammerTeam.main;
  g.fillText(`HAMMER: ${hammerTeam.name}`, 180, 122);
  g.fillStyle = 'rgba(220,240,255,.9)';
  g.font = '600 14px system-ui, sans-serif';
  g.fillText(state.phaseLabel, 58, 146);

  // Scoreboard grid: ends across, totals at the right
  const gx = 612, gy = 34, cw = 52, rh = 34;
  g.textAlign = 'center';
  g.font = '700 12px system-ui, sans-serif';
  g.fillStyle = 'rgba(170,215,255,.8)';
  for (let e = 0; e < ENDS; e++) g.fillText(String(e + 1), gx + cw * e + cw / 2, gy + 12);
  g.fillText('TOTAL', gx + cw * ENDS + 38, gy + 12);
  TEAMS.forEach((team, t) => {
    const y = gy + 22 + t * rh;
    g.textAlign = 'left';
    g.font = '900 16px system-ui, sans-serif';
    g.fillStyle = team.main;
    g.fillText(team.name, gx - 92, y + 22);
    if (state.hammer === t) {
      g.fillStyle = '#ffd94d'; g.font = '900 13px system-ui, sans-serif';
      g.fillText('HAMMER', gx - 92, y + 38);
    }
    g.textAlign = 'center';
    for (let e = 0; e < ENDS; e++) {
      const v = state.endScores[e]?.[t];
      roundRect(g, gx + cw * e + 3, y, cw - 6, rh - 4, 7);
      g.fillStyle = e === state.end - 1 ? 'rgba(255,217,77,.20)' : 'rgba(255,255,255,.07)';
      g.fill();
      g.font = '800 17px system-ui, sans-serif';
      g.fillStyle = v ? '#ffffff' : 'rgba(190,220,250,.45)';
      g.fillText(v === undefined ? '·' : String(v), gx + cw * e + cw / 2, y + 22);
    }
    roundRect(g, gx + cw * ENDS + 6, y, 64, rh - 4, 7);
    g.fillStyle = team.deep; g.fill();
    g.font = '900 20px system-ui, sans-serif'; g.fillStyle = '#fff';
    g.fillText(String(state.totals[t]), gx + cw * ENDS + 38, y + 23);
    // stones remaining pips
    const left = state.stonesLeft[t];
    for (let i = 0; i < STONES_PER_END; i++) {
      g.beginPath();
      g.arc(gx + cw * ENDS + 96 + i * 17, y + 15, 6.5, 0, Math.PI * 2);
      g.fillStyle = i < left ? team.main : 'rgba(255,255,255,.14)';
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.stroke();
    }
  });
  g.textAlign = 'left';
  g.font = '600 12px system-ui, sans-serif';
  g.fillStyle = 'rgba(170,215,255,.75)';
  g.fillText('stones left →', gx + cw * ENDS + 92, gy + 12);
}

// Bottom bar: aim/power/curl controls or the sweeping prompt, plus commentary.
export function drawControls(g, state) {
  panel(g, 36, 624, 1208, 158);
  g.textAlign = 'left';
  g.font = '700 15px system-ui, sans-serif';
  g.fillStyle = 'rgba(200,232,255,.95)';
  g.fillText(state.commentary, 58, 656);

  if (state.mode === 'aim' || state.mode === 'charge') {
    // power meter with shot-weight markers
    const x = 58, y = 690, w = 640, h = 26;
    roundRect(g, x, y, w, h, 9);
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fill();
    const grad = g.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#37c8e8'); grad.addColorStop(0.55, '#7dffb0');
    grad.addColorStop(0.8, '#ffd94d'); grad.addColorStop(1, '#ff5a3c');
    roundRect(g, x, y, w * clamp(state.power, 0, 1), h, 9);
    g.fillStyle = grad; g.fill();
    g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center';
    const marks = [[0.06, 'LIGHT'], [0.22, 'GUARD'], [0.41, 'DRAW'], [0.68, 'HIT'], [0.92, 'PEEL']];
    for (const [p, label] of marks) {
      g.fillStyle = 'rgba(230,246,255,.9)';
      g.fillRect(x + w * p, y - 4, 2, h + 8);
      g.fillText(label, x + w * p, y + h + 18);
    }
    g.textAlign = 'left';
    g.font = '800 16px system-ui, sans-serif'; g.fillStyle = '#fff';
    g.fillText(`WEIGHT ${Math.round(state.power * 100)}%`, x, y - 12);
    // curl selector
    const cx = 760;
    g.font = '800 16px system-ui, sans-serif';
    g.fillText('CURL', cx, y - 12);
    const curls = [['◀ IN', -0.85], ['STRAIGHT', 0], ['OUT ▶', 0.85]];
    curls.forEach(([label, v], i) => {
      const bx = cx + i * 118;
      roundRect(g, bx, y, 108, h, 9);
      g.fillStyle = Math.abs(state.spin - v) < 0.1 ? '#ffd94d' : 'rgba(255,255,255,.12)';
      g.fill();
      g.fillStyle = Math.abs(state.spin - v) < 0.1 ? '#20304a' : '#eaf6ff';
      g.font = '800 13px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(label, bx + 54, y + 18);
    });
    g.textAlign = 'left';
    g.font = '600 13.5px system-ui, sans-serif';
    g.fillStyle = 'rgba(190,225,255,.9)';
    g.fillText('Mouse aims · hold SPACE / mouse to charge weight, release to throw · A/D or ←/→ set curl · W/S fine weight', 58, 762);
  } else if (state.mode === 'slide') {
    g.font = '900 26px system-ui, sans-serif';
    g.fillStyle = state.sweeping ? '#7dffb0' : '#ffd94d';
    g.fillText(state.sweeping ? 'SWEEPING! friction down, line held' : 'HOLD SPACE / MOUSE TO SWEEP', 58, 716);
    g.font = '600 14px system-ui, sans-serif';
    g.fillStyle = 'rgba(190,225,255,.9)';
    g.fillText('Brushing melts a film of water: the stone runs farther and curls less. Sweep a dying draw home, or hold a takeout straight.', 58, 746);
  } else {
    g.font = '600 14px system-ui, sans-serif';
    g.fillStyle = 'rgba(190,225,255,.9)';
    g.fillText(state.hint, 58, 716);
  }
  g.textAlign = 'right';
  g.font = '600 12.5px system-ui, sans-serif';
  g.fillStyle = 'rgba(160,205,245,.75)';
  g.fillText('M mute · R restart match', 1222, 762);
  g.textAlign = 'left';
}

// Aim guide: dotted predicted line (straight, curl bends it late) + target ring.
export function drawAim(g, state) {
  if (state.mode !== 'aim' && state.mode !== 'charge') return;
  const { aimAngle, spin } = state;
  g.save();
  g.strokeStyle = 'rgba(255,217,77,.85)';
  g.lineWidth = 2.4;
  g.setLineDash([3, 11]);
  g.beginPath();
  let x = SHEET.hackX, y = SHEET.cy, a = aimAngle;
  g.moveTo(x, y);
  // integrate the same curl model at draw weight for an honest preview
  let speed = 330;
  for (let i = 0; i < 260 && speed > 6; i++) {
    const dt = 1 / 60;
    const late = clamp(1 - speed / 400, 0, 1);
    a += 0.30 * spin * late * late * dt;
    speed -= 62 * dt;
    x += Math.cos(a) * speed * dt;
    y += Math.sin(a) * speed * dt;
    g.lineTo(x, y);
    if (x > SHEET.backX) break;
  }
  g.stroke();
  g.setLineDash([]);
  g.beginPath(); g.arc(x, y, STONE_R + 3, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(255,217,77,.9)'; g.lineWidth = 2; g.stroke();
  g.restore();
}

export function drawBrushTrail(g, trail) {
  for (const p of trail) {
    const alpha = clamp(p.life, 0, 1) * 0.75;
    g.save();
    g.translate(p.x, p.y); g.rotate(p.angle);
    g.fillStyle = `rgba(38,130,215,${alpha})`;
    roundRect(g, -26, -3, 52, 6, 3); g.fill();
    g.fillStyle = `rgba(255,255,255,${alpha * 0.8})`;
    roundRect(g, -20, -1.4, 40, 2.8, 1.4); g.fill();
    g.restore();
  }
}

export function drawParticles(g, particles) {
  for (const p of particles) {
    g.beginPath();
    g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    g.fillStyle = p.color.replace('A', String(clamp(p.life, 0, 1)));
    g.fill();
  }
}

export function drawBanner(g, title, subtitle, color = '#ffd94d') {
  g.fillStyle = 'rgba(4,14,30,.55)';
  g.fillRect(0, 0, W, H);
  panel(g, W / 2 - 360, H / 2 - 110, 720, 220);
  g.textAlign = 'center';
  g.font = '900 52px system-ui, sans-serif';
  g.fillStyle = color;
  g.fillText(title, W / 2, H / 2 - 18);
  g.font = '600 19px system-ui, sans-serif';
  g.fillStyle = '#eaf6ff';
  subtitle.split('\n').forEach((row, i) => g.fillText(row, W / 2, H / 2 + 26 + i * 28));
  g.textAlign = 'left';
}

export function drawTitle(g, state) {
  drawBanner(g, 'AURORA SHEET',
    'Six ends. Eight stones each. Hammer to the loser of the end.\n' +
    'Draw to the button, guard it, take out theirs — and sweep like you mean it.\n' +
    'Click or press SPACE to throw the first stone.', '#7dffb0');
  void state;
}

export function render(g, state) {
  if (!iceCanvas) iceCanvas = buildIce();
  g.drawImage(iceCanvas, 0, 0);
  drawBrushTrail(g, state.brushTrail);
  // stone motion trails
  for (const s of state.stones) {
    if (!s.inPlay || s.trail.length < 2) continue;
    g.beginPath();
    s.trail.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.strokeStyle = TEAMS[s.team].glow;
    g.lineWidth = 5; g.lineCap = 'round'; g.stroke();
  }
  drawAim(g, state);
  const counting = new Set(state.countingIds);
  for (const s of state.stones) {
    if (s.inPlay) drawStone(g, s, { counting: counting.has(s.id), glow: s === state.activeStone });
  }
  if (state.mode === 'aim' || state.mode === 'charge') {
    drawStone(g, { team: state.turn, x: SHEET.hackX, y: SHEET.cy, angle: state.spin * 0.9 }, { glow: true });
  }
  drawParticles(g, state.particles);
  drawHud(g, state);
  drawControls(g, state);
  if (state.mode === 'title') drawTitle(g, state);
  if (state.banner) drawBanner(g, state.banner.title, state.banner.subtitle, state.banner.color);
}
