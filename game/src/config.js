// Aurora Sheet — shared geometry, teams and tuning constants.
// Logical canvas is 1280x800; the sheet is drawn left (hack) to right (house)
// every end so the player's controls never mirror.

export const W = 1280;
export const H = 800;

export const SHEET = {
  x: 36, y: 196, w: 1208, h: 404,
  cy: 398,                 // centre line
  hackX: 150,              // release point
  hogX: 742,               // far hog line: stop short of it (no contact) and the stone is pulled
  teeX: 1058,              // house centre
  backX: 1196,             // back line: fully past it and the stone is out
  houseR: [132, 88, 44, 12], // 12ft, 8ft, 4ft, button
};

export const STONE_R = 15;
export const STONES_PER_END = 8;
export const ENDS = 6;

export const TEAMS = [
  { id: 0, name: 'EMBER', skip: 'You', main: '#ff5a3c', deep: '#c22e18', glow: 'rgba(255,90,60,.55)' },
  { id: 1, name: 'FROST', skip: 'AI Skip', main: '#37c8e8', deep: '#14708f', glow: 'rgba(55,200,232,.55)' },
];

// Physics tuning (pixels, seconds). Constant-deceleration friction, so the
// power control maps to a stopping distance: d = v^2 / (2a).
export const PHYS = {
  friction: 62,            // px/s^2 on clean ice
  curlRate: 0.30,          // rad/s of velocity-vector turning at full spin, late in the slide
  curlRefSpeed: 400,       // above this speed the stone barely curls (takeouts run straight)
  restitution: 0.94,       // granite on granite: nearly elastic, a whisper of loss
  sweepFriction: 0.80,     // sweeping melts a film: friction multiplier while brushing
  sweepCurl: 0.42,         // sweeping holds the line: curl multiplier while brushing
  stopSpeed: 4,            // below this a stone is at rest
  powerMinDist: 500,       // power 0 stopping distance from the hack (hogged)
  powerMaxDist: 1500,      // power 1 stopping distance (a full peel)
};

export function powerToSpeed(power) {
  const dist = PHYS.powerMinDist + (PHYS.powerMaxDist - PHYS.powerMinDist) * power;
  return Math.sqrt(2 * PHYS.friction * dist);
}

export function speedForDistance(dist) {
  return Math.sqrt(2 * PHYS.friction * Math.max(0, dist));
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

// Small deterministic RNG so staged screenshot scenes and AI error are stable
// when seeded, while normal play seeds from the clock.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
