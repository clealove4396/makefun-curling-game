// Aurora Sheet — match flow and input. You skip EMBER against the AI's FROST
// over six ends: aim with the mouse, set curl with A/D, hold to charge the
// weight, release to throw, then sweep your own stone home. Hammer (last
// stone) starts with you and passes to whoever did not score the end; a
// blank end keeps the hammer where it was.

import { W, H, SHEET, TEAMS, ENDS, STONES_PER_END, clamp, powerToSpeed, mulberry32 } from './config.js';
import { makeStone, stepPhysics, anyMoving, judgeThrow, scoreEnd, speedOf } from './physics.js';
import { chooseShot, aiWantsSweep } from './ai.js';
import { render } from './render.js';
import * as sfx from './audio.js';

const canvas = document.getElementById('rink');
const g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const rng = params.has('seed') ? mulberry32(Number(params.get('seed'))) : Math.random;

const state = {
  mode: 'title', // title | aim | charge | slide | aiThink | banner | over
  stones: [], particles: [], brushTrail: [],
  end: 1, hammer: 0, turn: 0,
  thrown: [0, 0], totals: [0, 0], endScores: [],
  aimAngle: 0, power: 0.42, spin: 0.85, chargeDir: 1,
  activeStone: null, activeKind: 'draw', sweeping: false,
  commentary: 'Welcome to the Aurora Sheet.', hint: '', phaseLabel: '',
  banner: null, bannerUntil: 0, aiAt: 0, countingIds: [],
  stonesLeft: [STONES_PER_END, STONES_PER_END],
};
let sweepHeld = false;
let lastSweepSound = 0;

function say(text) { state.commentary = text; }

function refreshDerived() {
  state.stonesLeft = [0, 1].map((t) => STONES_PER_END - state.thrown[t]);
  const scored = scoreEnd(state.stones);
  state.countingIds = scored.counting
    .map((c) => state.stones.find((s) => s.inPlay && s.team === c.team &&
      Math.abs(Math.hypot(s.x - SHEET.teeX, s.y - SHEET.cy) - c.d) < 0.01)?.id)
    .filter(Boolean);
  const turnTeam = TEAMS[state.turn];
  state.phaseLabel = state.mode === 'over'
    ? 'Match complete'
    : `${turnTeam.name} to throw · stone ${state.thrown[state.turn] + 1} of ${STONES_PER_END}` +
      (state.turn === state.hammer && state.thrown[state.turn] === STONES_PER_END - 1 ? ' · HAMMER STONE' : '');
}

function startMatch() {
  state.end = 1; state.hammer = 0; state.totals = [0, 0]; state.endScores = [];
  startEnd();
  say('End 1: you hold the hammer. Draw one to the button and make FROST chase it.');
}

function startEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.activeStone = null;
  state.brushTrail = [];
  // The team without hammer throws first; then alternate.
  state.turn = 1 - state.hammer;
  nextTurn();
}

function nextTurn() {
  refreshDerived();
  if (state.thrown[0] >= STONES_PER_END && state.thrown[1] >= STONES_PER_END) return finishEnd();
  if (state.turn === 0) {
    state.mode = 'aim';
    state.power = 0.42;
    state.aimAngle = Math.atan2(SHEET.cy - 40 - SHEET.cy, SHEET.teeX - SHEET.hackX);
  } else {
    state.mode = 'aiThink';
    state.aiAt = performance.now() + 900;
    say('FROST skip is reading the ice…');
  }
  refreshDerived();
}

function throwStone(team, angle, speed, spin, kind) {
  const stone = makeStone(team, SHEET.hackX, SHEET.cy);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.thrown = true;
  state.stones.push(stone);
  state.thrown[team]++;
  state.activeStone = stone;
  state.activeKind = kind;
  state.mode = 'slide';
  sfx.releaseSound();
  refreshDerived();
}

function playerThrow() {
  throwStone(0, state.aimAngle, powerToSpeed(state.power), state.spin,
    state.power > 0.78 ? 'takeout' : state.power < 0.38 ? 'guard' : 'draw');
  say(state.power > 0.78 ? 'Hit weight! Granite incoming.' :
      state.power < 0.38 ? 'A guard, tucked in front of the house.' :
      'Draw weight — sweep it home if it dies.');
}

function aiThrow() {
  const stonesLeft = STONES_PER_END - state.thrown[1];
  const shot = chooseShot(state.stones, 1, stonesLeft, state.hammer === 1, rng);
  say(`FROST calls: ${shot.label}.`);
  throwStone(1, shot.angle, shot.speed, shot.spin, shot.kind);
}

function settleThrow() {
  const verdict = judgeThrow(state.stones, state.activeStone);
  if (verdict === 'hogged') say('Hogged! Short of the hog line with no contact — stone pulled.');
  state.activeStone = null;
  state.sweeping = false;
  sfx.stopSlide();
  state.turn = 1 - state.turn;
  // If one side is out of stones the other throws the rest (hammer endgame).
  if (state.thrown[state.turn] >= STONES_PER_END) state.turn = 1 - state.turn;
  refreshDerived();
  nextTurn();
}

function finishEnd() {
  const scored = scoreEnd(state.stones);
  const row = [0, 0];
  if (scored.team >= 0) row[scored.team] = scored.points;
  state.endScores[state.end - 1] = row;
  state.totals[0] += row[0];
  state.totals[1] += row[1];
  // Hammer passes to the team that did not score; a blank keeps it.
  if (scored.team >= 0) state.hammer = 1 - scored.team;
  refreshDerived();
  const last = state.end >= ENDS;
  if (scored.team === -1) {
    state.banner = { title: 'BLANK END', color: '#a8d8ff',
      subtitle: `No stones counting. ${TEAMS[state.hammer].name} keeps the hammer.\nScore: EMBER ${state.totals[0]} — ${state.totals[1]} FROST` };
  } else {
    const t = TEAMS[scored.team];
    state.banner = { title: `${t.name} +${scored.points}`, color: t.main,
      subtitle: `End ${state.end} to ${t.name}. Hammer to ${TEAMS[state.hammer].name}.\nScore: EMBER ${state.totals[0]} — ${state.totals[1]} FROST` };
    sfx.scoreSound(scored.points);
  }
  state.mode = last ? 'over' : 'banner';
  state.bannerUntil = performance.now() + 3400;
  if (last) {
    const winner = state.totals[0] === state.totals[1] ? -1 : state.totals[0] > state.totals[1] ? 0 : 1;
    state.banner = {
      title: winner === -1 ? 'DEAD HEAT' : `${TEAMS[winner].name} WINS`,
      color: winner === -1 ? '#a8d8ff' : TEAMS[winner].main,
      subtitle: `Final: EMBER ${state.totals[0]} — ${state.totals[1]} FROST over ${ENDS} ends.\n` +
        (winner === 0 ? 'The aurora applauds. Click or press R for a rematch.' :
         winner === 1 ? 'FROST takes the sheet tonight. Click or press R for a rematch.' :
         'Honours even under the lights. Click or press R for a rematch.'),
    };
    if (winner === 0) sfx.fanfareSound();
    say('Match complete.');
  }
  refreshDerived();
}

function spawnSparks(x, y, power) {
  const n = Math.min(22, 4 + Math.floor(power / 14));
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = 30 + rng() * power * 0.55;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: 1 + rng() * 2.2, life: 1,
      color: rng() < 0.5 ? 'rgba(255,230,170,A)' : 'rgba(190,235,255,A)',
    });
  }
}

function update(dt, now) {
  // particles + brush trail fade
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt * 1.7;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const b of state.brushTrail) b.life -= dt * 0.55;
  state.brushTrail = state.brushTrail.filter((b) => b.life > 0);

  if (state.mode === 'charge') {
    state.power += state.chargeDir * dt * 0.55;
    if (state.power >= 1) { state.power = 1; state.chargeDir = -1; }
    if (state.power <= 0.02) { state.power = 0.02; state.chargeDir = 1; }
  }
  if (state.mode === 'aiThink' && now >= state.aiAt) aiThrow();
  if (state.mode === 'banner' && now >= state.bannerUntil) {
    state.banner = null;
    state.end++;
    startEnd();
    say(`End ${state.end}: ${TEAMS[state.hammer].name} holds the hammer.`);
  }

  if (state.mode === 'slide') {
    const stone = state.activeStone;
    const wantSweep = stone && stone.inPlay && (
      (stone.team === 0 && sweepHeld) ||
      (stone.team === 1 && aiWantsSweep(stone, state.activeKind)));
    state.sweeping = Boolean(wantSweep);
    const events = stepPhysics(state.stones, dt, state.sweeping ? stone.team : -1);
    for (const e of events) { sfx.clickSound(e.power); spawnSparks(e.x, e.y, e.power); }
    if (stone && stone.inPlay) {
      stone.trail.push({ x: stone.x, y: stone.y });
      if (stone.trail.length > 42) stone.trail.shift();
      sfx.setSlideLevel(speedOf(stone) / 2600);
      if (state.sweeping && speedOf(stone) > 20) {
        state.brushTrail.push({
          x: stone.x + Math.cos(Math.atan2(stone.vy, stone.vx)) * 34,
          y: stone.y + Math.sin(Math.atan2(stone.vy, stone.vx)) * 34,
          angle: Math.atan2(stone.vy, stone.vx) + Math.PI / 2 + Math.sin(now / 28) * 0.5,
          life: 1,
        });
        if (now - lastSweepSound > 190) { sfx.sweepSound(); lastSweepSound = now; }
      }
    }
    if (!anyMoving(state.stones)) settleThrow();
  }
  refreshDerived();
}

// ---- input ---------------------------------------------------------------
function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (W / rect.width),
    y: (ev.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener('mousemove', (ev) => {
  if (state.mode !== 'aim' && state.mode !== 'charge') return;
  const p = canvasPos(ev);
  const a = Math.atan2(p.y - SHEET.cy, Math.max(60, p.x - SHEET.hackX));
  state.aimAngle = clamp(a, -0.30, 0.30);
});

function pressDown() {
  sfx.audioInit();
  if (state.mode === 'title') { startMatch(); return; }
  if (state.mode === 'over') { state.banner = null; startMatch(); return; }
  if (state.mode === 'aim') { state.mode = 'charge'; state.power = 0.04; state.chargeDir = 1; }
  sweepHeld = true;
}
function pressUp() {
  sweepHeld = false;
  if (state.mode === 'charge') playerThrow();
}
canvas.addEventListener('mousedown', pressDown);
window.addEventListener('mouseup', pressUp);

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === ' ') { ev.preventDefault(); if (!ev.repeat) pressDown(); }
  else if (k === 'a' || k === 'arrowleft') state.spin = -0.85;
  else if (k === 'd' || k === 'arrowright') state.spin = 0.85;
  else if (k === 's' && state.mode === 'aim') state.spin = 0;
  else if (k === 'w' && state.mode === 'aim') state.power = clamp(state.power + 0.02, 0.02, 1);
  else if (k === 'm') say(sfx.toggleMute() ? 'Sound off.' : 'Sound on.');
  else if (k === 'r') { state.banner = null; startMatch(); }
  else if ((k === 'arrowup' || k === 'arrowdown') && state.mode === 'aim') {
    ev.preventDefault();
    state.aimAngle = clamp(state.aimAngle + (k === 'arrowup' ? -0.004 : 0.004), -0.30, 0.30);
  }
});
window.addEventListener('keyup', (ev) => {
  if (ev.key === ' ') { ev.preventDefault(); pressUp(); }
});

// ---- staged scenes for screenshots (?shot=1..4) ---------------------------
// Real game states, arranged deterministically so the entry screenshots show
// the house, both teams, a brush trail, and the end/hammer/score on screen.
function stageShot(n) {
  const put = (team, x, y, angle = 0.4) => {
    const s = makeStone(team, x, y); s.angle = angle; state.stones.push(s); return s;
  };
  state.mode = 'aim';
  if (n === 1) { // mid-end house battle, player to throw
    state.end = 3; state.hammer = 0; state.turn = 0;
    state.totals = [3, 2]; state.endScores = [[2, 0], [1, 2]];
    state.thrown = [5, 6];
    put(1, SHEET.teeX - 8, SHEET.cy - 18, 0.9);
    put(0, SHEET.teeX + 34, SHEET.cy + 26, 2.1);
    put(0, SHEET.teeX - 58, SHEET.cy + 44, 1.2);
    put(1, SHEET.teeX + 78, SHEET.cy - 52, 0.2);
    put(0, SHEET.teeX - 168, SHEET.cy - 6, 1.7); // centre guard
    put(1, SHEET.teeX - 196, SHEET.cy + 58, 2.8);
    put(1, SHEET.teeX + 118, SHEET.cy + 70, 0.6);
    state.power = 0.43; state.spin = 0.85;
    state.aimAngle = Math.atan2(-44, SHEET.teeX - SHEET.hackX);
    say('End 3: FROST sits shot rock. Draw around the guard and bury it on the button.');
  } else if (n === 2) { // sweeping a dying draw home
    state.end = 2; state.hammer = 1; state.turn = 0;
    state.totals = [2, 0]; state.endScores = [[2, 0]];
    state.thrown = [4, 4];
    put(1, SHEET.teeX + 16, SHEET.cy + 30, 1.1);
    put(0, SHEET.teeX - 44, SHEET.cy - 40, 2.4);
    put(1, SHEET.teeX - 150, SHEET.cy + 20, 0.3);
    const sliding = put(0, 806, SHEET.cy - 34, 0.8);
    sliding.vx = 150; sliding.vy = 12; sliding.spin = 0.85;
    for (let i = 0; i < 34; i++) sliding.trail.push({ x: 806 - i * 11, y: SHEET.cy - 34 - Math.sin(i / 6) * 4 - i * 0.35 });
    for (let i = 0; i < 26; i++) {
      state.brushTrail.push({ x: 842 - i * 13, y: SHEET.cy - 30 + Math.sin(i / 3) * 7, angle: 1.2 + Math.sin(i) * 0.4, life: 1 - i / 30 });
    }
    state.mode = 'slide'; state.activeStone = sliding; state.sweeping = true;
    say('SWEEP! The draw is dying — brush it the last two metres home.');
  } else if (n === 3) { // takeout moment, sparks
    state.end = 5; state.hammer = 0; state.turn = 1;
    state.totals = [5, 5]; state.endScores = [[2, 0], [0, 3], [3, 0], [0, 2]];
    state.thrown = [7, 6];
    put(0, SHEET.teeX - 4, SHEET.cy - 6, 0.5);
    put(0, SHEET.teeX + 52, SHEET.cy + 38, 1.9);
    put(1, SHEET.teeX - 70, SHEET.cy + 52, 2.6);
    const hit = put(1, SHEET.teeX - 66, SHEET.cy - 30, 1.4);
    hit.vx = 210; hit.vy = 26;
    for (let i = 0; i < 30; i++) hit.trail.push({ x: hit.x - i * 13, y: hit.y - i * 1.1 });
    spawnSparks(SHEET.teeX - 34, SHEET.cy - 18, 260);
    state.mode = 'slide'; state.activeStone = hit;
    say('FROST calls the takeout — granite on granite at hit weight!');
  } else { // end scored banner over a full house
    state.end = 4; state.hammer = 1; state.turn = 0;
    state.totals = [6, 4]; state.endScores = [[2, 0], [1, 2], [0, 2], [3, 0]];
    state.thrown = [8, 8];
    put(0, SHEET.teeX - 6, SHEET.cy + 8, 0.7);
    put(0, SHEET.teeX + 38, SHEET.cy - 30, 2.2);
    put(0, SHEET.teeX - 52, SHEET.cy - 44, 1.5);
    put(1, SHEET.teeX + 84, SHEET.cy + 46, 0.1);
    put(1, SHEET.teeX - 112, SHEET.cy + 66, 2.9);
    put(0, SHEET.teeX - 178, SHEET.cy - 12, 1.0);
    state.banner = { title: 'EMBER +3', color: TEAMS[0].main,
      subtitle: 'End 4 to EMBER. Hammer to FROST.\nScore: EMBER 6 — 4 FROST' };
    state.mode = 'banner'; state.bannerUntil = performance.now() + 60000;
    say('Three counting stones, all inside FROST\'s best. A steal of three!');
  }
  refreshDerived();
}

const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) stageShot(shot);
else refreshDerived();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt, now);
  else { // keep particles alive in staged scenes without moving stones
    for (const p of state.particles) { p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.life -= 0.004; }
  }
  render(g, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for local play-testing in the console.
window.__aurora = { state, startMatch, stageShot };
