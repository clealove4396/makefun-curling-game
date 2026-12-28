// The AI skip. It plans the way a human skip thinks — draw, guard, freeze,
// takeout, peel — but checks every candidate with the real physics simulator
// and keeps the one whose settled house evaluates best. Believable error is
// added after the choice, scaled by how hard the shot is, so it misses like
// a curler instead of like a dice roll.

import { SHEET, STONE_R, clamp, speedForDistance } from './config.js';
import { simulateThrow, scoreEnd } from './physics.js';

const HACK = { x: SHEET.hackX, y: SHEET.cy };

// Value of a settled house from `team`'s point of view. Points now dominate,
// then shot-rock distance, then guards sitting in front of counting stones.
export function evaluate(stones, team) {
  const scored = scoreEnd(stones);
  let value = 0;
  if (scored.team === team) value += scored.points * 100;
  else if (scored.team === 1 - team) value -= scored.points * 100;
  for (const s of stones) {
    if (!s.inPlay) continue;
    const d = Math.hypot(s.x - SHEET.teeX, s.y - SHEET.cy);
    const inHouse = d <= SHEET.houseR[0] + STONE_R;
    const guardZone = s.x > SHEET.hogX && s.x < SHEET.teeX - SHEET.houseR[0] && Math.abs(s.y - SHEET.cy) < 90;
    const sign = s.team === team ? 1 : -1;
    if (inHouse) value += sign * Math.max(0, 34 - d * 0.22);
    else if (guardZone) value += sign * 7;
  }
  return value;
}

function aimAt(tx, ty) {
  return Math.atan2(ty - HACK.y, tx - HACK.x);
}

// Candidate shots, described the way a skip calls them. Each carries the
// release angle/speed/spin the simulator will judge.
function candidates(stones, team, stonesLeft, hammer) {
  const list = [];
  const opp = stones.filter((s) => s.inPlay && s.team !== team);
  const mine = stones.filter((s) => s.inPlay && s.team === team);
  const scored = scoreEnd(stones);
  const late = stonesLeft <= 2;

  // Draws: to the button, and to tucked spots either side of it. Aim wide of
  // the target and let the curl bring it back — that is the whole sport.
  const drawSpots = [
    [SHEET.teeX, SHEET.cy], [SHEET.teeX - 26, SHEET.cy - 34], [SHEET.teeX - 26, SHEET.cy + 34],
    [SHEET.teeX + 40, SHEET.cy - 20], [SHEET.teeX + 40, SHEET.cy + 20],
    [SHEET.teeX - 62, SHEET.cy], [SHEET.teeX + 6, SHEET.cy - 62], [SHEET.teeX + 6, SHEET.cy + 62],
  ];
  for (const [tx, ty] of drawSpots) {
    for (const spin of [-0.85, 0.85]) {
      const aimY = ty - spin * 46; // start it out, curl it home
      list.push({
        kind: 'draw', label: 'Draw to the house',
        angle: aimAt(tx, aimY), speed: speedForDistance(Math.hypot(tx - HACK.x, ty - HACK.y) + 14),
        spin, difficulty: 0.5,
      });
    }
  }

  // Guards: sit in front of the house, on the centre line or offset to cover
  // a counting stone. Only worth calling early, or to protect shot rock.
  if (!late || scored.team === team) {
    for (const gy of [SHEET.cy, SHEET.cy - 52, SHEET.cy + 52]) {
      const gx = SHEET.teeX - SHEET.houseR[0] - 58;
      list.push({
        kind: 'guard', label: 'Centre guard',
        angle: aimAt(gx, gy - 26), speed: speedForDistance(gx - HACK.x + 10),
        spin: 0.55, difficulty: 0.4,
      });
    }
  }

  // Takeouts and peels on every opponent stone that matters: hit it full or
  // on the nose with enough weight to remove it (and maybe stay).
  for (const target of opp) {
    const d = Math.hypot(target.x - SHEET.teeX, target.y - SHEET.cy);
    const matters = d <= SHEET.houseR[0] + STONE_R || (target.x > SHEET.hogX && Math.abs(target.y - SHEET.cy) < 80);
    if (!matters) continue;
    for (const weight of [1.28, 1.5]) {
      list.push({
        kind: weight > 1.4 ? 'peel' : 'takeout',
        label: weight > 1.4 ? 'Peel it out' : 'Takeout',
        angle: aimAt(target.x, target.y),
        speed: speedForDistance(target.x - HACK.x) * weight,
        spin: 0.18, difficulty: 0.75,
      });
    }
    // Freeze: draw right up against their shot stone.
    if (d <= SHEET.houseR[0]) {
      const fx = target.x - STONE_R * 2 - 2;
      list.push({
        kind: 'freeze', label: 'Freeze on shot rock',
        angle: aimAt(fx, target.y - 30), speed: speedForDistance(fx - HACK.x + 26),
        spin: 0.6, difficulty: 0.9,
      });
    }
  }

  // With hammer and the last stone, a blank can be better than a forced one:
  // the peel-everything option is already above; add a soft hit-and-roll.
  if (hammer && stonesLeft === 1 && scored.team === 1 - team) {
    for (const target of opp.slice(0, 3)) {
      list.push({
        kind: 'hitroll', label: 'Hit and roll',
        angle: aimAt(target.x, target.y + STONE_R * 0.8),
        speed: speedForDistance(target.x - HACK.x) * 1.16,
        spin: -0.3, difficulty: 0.85,
      });
    }
  }
  void mine;
  return list;
}

// Pick a shot. `rng` is injectable for deterministic tests and screenshots.
export function chooseShot(stones, team, stonesLeft, hammer, rng = Math.random) {
  const base = evaluate(stones, team);
  let best = null;
  for (const cand of candidates(stones, team, stonesLeft, hammer)) {
    const settled = simulateThrow(stones, team, cand.angle, cand.speed, cand.spin);
    let value = evaluate(settled, team) - base;
    // Small taste bonuses: prefer keeping your shooter, dislike blanking
    // away the hammer late, reward removing their counting stones.
    if (cand.kind === 'draw' || cand.kind === 'freeze') value += 2;
    if (hammer && stonesLeft === 1 && scoreEnd(settled).team === -1) value += 6; // blank keeps hammer
    if (!best || value > best.value) best = { ...cand, value };
  }
  if (!best) {
    best = { kind: 'draw', label: 'Draw to the house', angle: 0, speed: speedForDistance(SHEET.teeX - HACK.x), spin: 0.7, difficulty: 0.5, value: 0 };
  }
  // Believable error: line error grows with difficulty, weight error is a
  // percentage. A gaussian-ish sum of uniforms keeps disasters rare.
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  const lineErr = gauss() * 0.0038 * (0.6 + best.difficulty);
  const weightErr = 1 + gauss() * 0.016 * (0.6 + best.difficulty);
  return {
    ...best,
    angle: best.angle + lineErr,
    speed: clamp(best.speed * weightErr, 180, 560),
  };
}

// Should the AI sweep its own sliding stone? Sweep when the stone is dying
// short of the house on a draw, or drifting off line; never on a peel.
export function aiWantsSweep(stone, shotKind) {
  if (!stone || !stone.inPlay) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 12 || speed > 300) return false;
  if (shotKind === 'peel' || shotKind === 'takeout') return false;
  const distToHouse = SHEET.teeX - SHEET.houseR[0] - stone.x;
  const stopping = (speed * speed) / (2 * 62);
  if (distToHouse > 0 && stopping < distToHouse + 30) return true; // dying short: brush it home
  if (Math.abs(stone.y - SHEET.cy) > 70 && stone.x > SHEET.hogX) return true; // hold the line
  return false;
}
