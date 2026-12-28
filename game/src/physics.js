// Stone physics: friction, curl, sweeping and granite-on-granite collisions.
// Pure and DOM-free so the AI can simulate candidate shots with the exact
// same integrator the live game uses — what the AI plans is what happens.

import { SHEET, STONE_R, PHYS, clamp } from './config.js';

let nextId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextId++, team, x, y, vx: 0, vy: 0,
    spin: 0,            // -1 (curls up) .. +1 (curls down), set at release
    angle: Math.random() * Math.PI * 2, // handle orientation, purely visual
    inPlay: true, thrown: false, touched: false, // touched = made contact this throw
    trail: [],
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const anyMoving = (stones) => stones.some((s) => s.inPlay && speedOf(s) > PHYS.stopSpeed);

// Advance every stone by dt. `sweepTeam` is the team currently brushing
// (or -1): their moving stones get the melted-film friction/curl bonus.
// Returns collision events [{x, y, power}] for sound and sparks.
export function stepPhysics(stones, dt, sweepTeam = -1) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let n = 0; n < sub; n++) {
    for (const s of stones) {
      if (!s.inPlay) continue;
      let speed = speedOf(s);
      if (speed <= 0) continue;
      const sweeping = sweepTeam === s.team;
      // Curl: rotate the velocity vector, never add energy. The turn rate
      // grows quadratically as the stone slows, so draws bend late and
      // takeout-weight stones run almost straight — like real ice.
      if (s.spin !== 0 && speed > PHYS.stopSpeed) {
        const late = clamp(1 - speed / PHYS.curlRefSpeed, 0, 1);
        let omega = PHYS.curlRate * s.spin * late * late;
        if (sweeping) omega *= PHYS.sweepCurl;
        const cos = Math.cos(omega * h), sin = Math.sin(omega * h);
        const vx = s.vx * cos - s.vy * sin;
        const vy = s.vx * sin + s.vy * cos;
        s.vx = vx; s.vy = vy;
      }
      // Constant-deceleration friction (sweeping lowers it).
      const decel = PHYS.friction * (sweeping ? PHYS.sweepFriction : 1);
      speed = speedOf(s);
      const next = Math.max(0, speed - decel * h);
      if (speed > 0) { s.vx *= next / speed; s.vy *= next / speed; }
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * 1.6;
      if (next <= PHYS.stopSpeed && speed > 0 && next < speed) {
        // settle: kill the crawl so ends resolve cleanly
        if (next <= PHYS.stopSpeed) { s.vx = 0; s.vy = 0; }
      }
    }
    collide(stones, events);
    applyBoundaries(stones);
  }
  return events;
}

// Equal-mass elastic collisions: exchange the velocity components along the
// line of centres, keep the tangential parts. Positional separation stops
// stones from sinking into each other at rest in a crowded house.
function collide(stones, events) {
  const minD = STONE_R * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.inPlay) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.inPlay) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      const push = (minD - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const van = a.vx * nx + a.vy * ny;
      const vbn = b.vx * nx + b.vy * ny;
      const closing = van - vbn;
      if (closing <= 0) continue;
      const e = PHYS.restitution;
      const impulse = ((1 + e) / 2) * closing;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.touched = true; b.touched = true;
      // a struck stone inherits a whisper of the striker's turn
      b.spin = clamp(b.spin + a.spin * 0.25, -1, 1);
      if (closing > 18) events.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: closing });
    }
  }
}

// Out of play: fully across a sideline or the back line. The hog-line rule
// for the thrown stone is judged when everything stops (see judgeThrow).
function applyBoundaries(stones) {
  for (const s of stones) {
    if (!s.inPlay) continue;
    const outSide = s.y < SHEET.y - STONE_R || s.y > SHEET.y + SHEET.h + STONE_R;
    const outBack = s.x - STONE_R > SHEET.backX;
    const outFront = s.x < SHEET.x - STONE_R;
    if (outSide || outBack || outFront) {
      s.inPlay = false; s.vx = 0; s.vy = 0;
    }
  }
}

// After a throw settles: a thrown stone that stopped short of the hog line
// without touching anything is pulled from play (hogged).
export function judgeThrow(stones, thrown) {
  if (thrown && thrown.inPlay && !thrown.touched && thrown.x + STONE_R < SHEET.hogX) {
    thrown.inPlay = false;
    return 'hogged';
  }
  return null;
}

// Score an end: the team holding the stone closest to the button counts one
// for each of its stones closer than the opponent's best. Only stones
// touching the house (within the 12-foot ring) can count.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => s.inPlay)
    .map((s) => ({ team: s.team, d: Math.hypot(s.x - SHEET.teeX, s.y - SHEET.cy) }))
    .filter((s) => s.d <= SHEET.houseR[0] + STONE_R)
    .sort((a, b) => a.d - b.d);
  if (!inHouse.length) return { team: -1, points: 0, counting: [] };
  const winner = inHouse[0].team;
  const bestOther = inHouse.find((s) => s.team !== winner);
  const limit = bestOther ? bestOther.d : Infinity;
  const counting = inHouse.filter((s) => s.team === winner && s.d < limit);
  return { team: winner, points: counting.length, counting };
}

// Simulate a throw on a clone and return the settled stones. The AI plans
// with this; sweeping is not simulated (the AI sweeps by feel, like a human).
export function simulateThrow(stones, team, angle, speed, spin) {
  const sim = cloneStones(stones);
  const stone = makeStone(team, SHEET.hackX, SHEET.cy);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.thrown = true;
  sim.push(stone);
  let guard = 0;
  while (anyMoving(sim) && guard++ < 240 * 14) stepPhysics(sim, 1 / 240, -1);
  judgeThrow(sim, stone);
  return sim;
}
