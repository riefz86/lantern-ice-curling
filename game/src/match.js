// match.js — the rules of a Lantern Ice match: ends, hammer, real curling scoring
// (only the team closest to the button scores, one point per stone beating the
// opponent's best), blank ends, extra end on a tie, free-guard-zone protection,
// and shot classification (draw / guard / takeout / freeze).

import { SHEET } from './physics.js';

export const TEAMS = {
  lantern: { key: 'lantern', name: 'LANTERN', handle: '#f5a623', deep: '#b96a00' },
  tide:    { key: 'tide',    name: 'TIDE',    handle: '#19b8a6', deep: '#0b6e63' },
};
export const otherTeam = (t) => (t === 'lantern' ? 'tide' : 'lantern');

export class MatchState {
  constructor({ ends = 8, stonesPerEnd = 8, difficulty = 'club' } = {}) {
    this.totalEnds = ends;
    this.stonesPerEnd = stonesPerEnd;
    this.difficulty = difficulty;
    this.end = 1;
    this.hammer = 'lantern';           // lantern throws last in end 1
    this.score = { lantern: 0, tide: 0 };
    this.endScores = [];               // [{lantern, tide, hammer}]
    this.stones = [];
    this.thrownThisEnd = { lantern: 0, tide: 0 };
    this.extraEnd = false;
    this.finished = false;
    this.winner = null;
    this.stats = {
      lantern: { shots: 0, takeouts: 0, drawsInHouse: 0, guards: 0, freezes: 0, sweptMetres: 0 },
      tide:    { shots: 0, takeouts: 0, drawsInHouse: 0, guards: 0, freezes: 0, sweptMetres: 0 },
    };
  }

  // Team to throw next: alternate, hammer team throws the last stone of the end.
  teamToThrow() {
    const thrown = this.thrownThisEnd.lantern + this.thrownThisEnd.tide;
    if (thrown >= this.stonesPerEnd * 2) return null;
    const first = otherTeam(this.hammer);
    return thrown % 2 === 0 ? first : this.hammer;
  }
  stonesLeft(team) { return this.stonesPerEnd - this.thrownThisEnd[team]; }
  endComplete() { return this.teamToThrow() === null; }

  // Live count: who is sitting shot stone right now, and for how many.
  currentCount() { return scoreEnd(this.stones); }

  finishEnd() {
    const result = scoreEnd(this.stones);
    this.endScores.push({ lantern: result.lantern, tide: result.tide, hammer: this.hammer });
    this.score.lantern += result.lantern;
    this.score.tide += result.tide;
    // Hammer passes to the team that did not score; a blank end keeps the hammer.
    if (result.scorer) this.hammer = otherTeam(result.scorer);
    const playedAll = this.end >= this.totalEnds;
    if (playedAll && this.score.lantern !== this.score.tide) {
      this.finished = true;
      this.winner = this.score.lantern > this.score.tide ? 'lantern' : 'tide';
    } else {
      if (playedAll) this.extraEnd = true;   // tied: one more end decides it
      this.end += 1;
      this.stones = [];
      this.thrownThisEnd = { lantern: 0, tide: 0 };
    }
    return result;
  }
}

// Real curling scoring: rank every stone in the house by distance to the button;
// the closest team scores one per stone closer than the opponent's closest.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => s.inHouse())
    .map((s) => ({ team: s.team, dist: s.distanceToButton(), stone: s }))
    .sort((a, b) => a.dist - b.dist);
  if (inHouse.length === 0) return { lantern: 0, tide: 0, scorer: null, counting: [] };
  const scorer = inHouse[0].team;
  const counting = [];
  for (const entry of inHouse) {
    if (entry.team !== scorer) break;
    counting.push(entry.stone);
  }
  return {
    lantern: scorer === 'lantern' ? counting.length : 0,
    tide: scorer === 'tide' ? counting.length : 0,
    scorer,
    counting,
  };
}

// Free guard zone: before the fifth stone of the end, an opponent guard in front
// of the house may not be removed from play. Returns the offending guard or null.
export function freeGuardViolation(before, after, throwingTeam, stonesThrownBefore) {
  if (stonesThrownBefore >= 4) return null;
  for (const b of before) {
    if (b.team === throwingTeam || !b.inPlay) continue;
    const wasGuard = b.x < SHEET.houseX - SHEET.ringRadii[0] && b.x > SHEET.hogLineX - 40
      && Math.abs(b.y - SHEET.houseY) < SHEET.ringRadii[0];
    if (!wasGuard) continue;
    const a = after.find((s) => s.id === b.id);
    if (a && !a.inPlay) return b;
  }
  return null;
}

// Name what the shot actually did, from before/after snapshots.
export function classifyShot(before, after, thrownId, throwingTeam) {
  const thrown = after.find((s) => s.id === thrownId);
  const removed = before.filter((b) => {
    if (b.team === throwingTeam || !b.inPlay) return false;
    const a = after.find((s) => s.id === b.id);
    return a && (!a.inPlay || Math.hypot(a.x - b.x, a.y - b.y) > SHEET.stoneRadius * 2.2);
  });
  if (removed.length >= 2) return { kind: 'double', label: 'DOUBLE TAKEOUT!' };
  if (removed.length === 1) return { kind: 'takeout', label: 'TAKEOUT' };
  if (!thrown || !thrown.inPlay) return { kind: 'through', label: 'THROUGH THE HOUSE' };
  const nearOpponent = after.some((s) => s.team !== throwingTeam && s.inPlay && s.inHouse()
    && Math.hypot(s.x - thrown.x, s.y - thrown.y) < SHEET.stoneRadius * 2.5);
  if (thrown.inHouse() && nearOpponent) return { kind: 'freeze', label: 'FREEZE' };
  if (thrown.inHouse()) {
    return thrown.distanceToButton() < SHEET.ringRadii[3] + SHEET.stoneRadius
      ? { kind: 'button', label: 'ON THE BUTTON!' } : { kind: 'draw', label: 'DRAW TO THE HOUSE' };
  }
  const inGuardZone = thrown.x > SHEET.hogLineX - 60 && thrown.x < SHEET.houseX - SHEET.ringRadii[0]
    && Math.abs(thrown.y - SHEET.houseY) < SHEET.ringRadii[0] + 30;
  if (inGuardZone) return { kind: 'guard', label: 'GUARD UP' };
  return { kind: 'short', label: 'SHORT OF THE HOUSE' };
}
