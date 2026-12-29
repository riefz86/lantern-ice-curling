// ai.js — the opposing skip. It plans like a curler: builds candidate shots
// (draws to spots in the house, guards, takeouts on shot stone, freezes),
// simulates each one on the real physics, values the position it leaves, and
// picks the best its difficulty level can see. Execution error is added after.

import { SHEET, StoneBody, simulateDelivery, drawWeightSpeed } from './physics.js';
import { scoreEnd, otherTeam } from './match.js';

export const DIFFICULTIES = {
  harbour: { label: 'Harbour (easy)', candidates: 26, aimError: 0.020, weightError: 0.055, pickNoise: 26 },
  club:    { label: 'Club (medium)',  candidates: 70, aimError: 0.009, weightError: 0.028, pickNoise: 9 },
  skip:    { label: 'Skip (hard)',    candidates: 150, aimError: 0.004, weightError: 0.013, pickNoise: 2.5 },
};

// Value of a position for `team`: points it would score now, shot stone, guards.
export function evaluatePosition(stones, team) {
  const foe = otherTeam(team);
  const count = scoreEnd(stones);
  let value = (count[team] - count[foe]) * 34;
  const mine = stones.filter((s) => s.team === team && s.inPlay);
  const theirs = stones.filter((s) => s.team === foe && s.inPlay);
  const myBest = Math.min(...mine.map((s) => s.distanceToButton()), 260);
  const theirBest = Math.min(...theirs.map((s) => s.distanceToButton()), 260);
  if (myBest < theirBest) value += 18;                       // sitting shot
  value += Math.max(0, (theirBest - myBest)) * 0.05;         // closer is better
  for (const s of mine) {
    if (s.inHouse()) value += 11;                            // stones in the house are the currency
    const guarding = s.x > SHEET.hogLineX - 40 && s.x < SHEET.houseX - SHEET.ringRadii[0]
      && Math.abs(s.y - SHEET.houseY) < 90;
    if (guarding && myBest < theirBest) value += 8;          // guard over shot stone
  }
  for (const s of theirs) if (s.inHouse()) value -= 9;
  return value;
}

function candidateShots(stones, team, rng) {
  const foe = otherTeam(team);
  const shots = [];
  const add = (aimY, speed, spin, kind) => shots.push({ aimY, speed, spin, kind });

  // Draws: to the button and to spots around it, both curls.
  for (const dy of [-64, -34, 0, 34, 64])
    for (const spin of [-1.4, 1.4])
      add(SHEET.houseY + dy - spin * 26, drawWeightSpeed(SHEET.houseX - Math.abs(dy) * 0.4), spin, 'draw');
  // Guards: centre and corner, in front of the house.
  for (const dy of [-78, -30, 0, 30, 78])
    add(SHEET.houseY + dy, drawWeightSpeed(SHEET.houseX - SHEET.ringRadii[0] - 46), dy > 0 ? -1.2 : 1.2, 'guard');
  // Takeouts and freezes on every opposing stone that matters.
  for (const target of stones.filter((s) => s.team === foe && s.inPlay && s.x > SHEET.hogLineX - 80)) {
    const angle = Math.atan2(target.y - SHEET.hackY, target.x - SHEET.hackX);
    for (const spin of [-1.2, 0, 1.2]) {
      const aimY = SHEET.hackY + Math.tan(angle) * (SHEET.houseX - SHEET.hackX) - spin * 18;
      add(aimY, drawWeightSpeed(target.x) * 1.22, spin, 'takeout');
      add(aimY, drawWeightSpeed(target.x - SHEET.stoneRadius * 2.1), spin, 'freeze');
    }
  }
  // Jittered variants fill the candidate budget at higher difficulties.
  const base = [...shots];
  for (const s of base) {
    add(s.aimY + (rng() - 0.5) * 46, s.speed * (1 + (rng() - 0.5) * 0.07), s.spin, s.kind);
    add(s.aimY + (rng() - 0.5) * 22, s.speed * (1 + (rng() - 0.5) * 0.035), -s.spin * 0.7, s.kind);
  }
  return shots;
}

// Plan one delivery. Returns {angle, speed, spin, kind} ready to throw.
export function planAiShot(match, team, rng = Math.random) {
  const level = DIFFICULTIES[match.difficulty] || DIFFICULTIES.club;
  const candidates = candidateShots(match.stones, team, rng).slice(0, level.candidates + 40);
  let best = null;
  for (const cand of candidates) {
    const thrown = new StoneBody(team, SHEET.hackX, SHEET.hackY);
    const angle = Math.atan2(cand.aimY - SHEET.hackY, SHEET.houseX - SHEET.hackX);
    thrown.vx = Math.cos(angle) * cand.speed;
    thrown.vy = Math.sin(angle) * cand.speed;
    thrown.spin = cand.spin;
    thrown.thrown = true;
    const { stones, thrown: landed } = simulateDelivery(match.stones, thrown, 0.2);
    // Last stone of the end is worth more: value the count it leaves doubled.
    const lastStone = match.thrownThisEnd[team] === match.stonesPerEnd - 1;
    let value = evaluatePosition(stones, team) * (lastStone ? 1.7 : 1);
    if (!landed.inPlay) value -= 24;                         // rolling out wastes the stone
    const stonesThrown = match.thrownThisEnd.lantern + match.thrownThisEnd.tide;
    if (stonesThrown < 4 && (cand.kind === 'guard' || cand.kind === 'draw')) value += 12; // build the end first
    if (stonesThrown < 4 && cand.kind === 'takeout') value -= 16; // free guard zone: guards are protected
    value += (rng() - 0.5) * 2 * level.pickNoise;
    if (!best || value > best.value) best = { ...cand, angle, value };
  }
  // Execution error: even a skip misses the broom sometimes.
  const angle = best.angle + (rng() - 0.5) * 2 * level.aimError;
  const speed = best.speed * (1 + (rng() - 0.5) * 2 * level.weightError);
  return { angle, speed, spin: best.spin, kind: best.kind };
}
