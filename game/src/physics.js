// physics.js — stone motion on harbour ice: friction, curl from handle rotation,
// elastic stone-to-stone collisions, sweeping that truly changes the line.
// Pure simulation, no DOM: the AI planner and the headless tests run this same code.

export const SHEET = {
  left: 70, right: 1210, top: 148, bottom: 572,   // playable ice rectangle (canvas px)
  hackX: 190, hackY: 360,                          // delivery point
  houseX: 1015, houseY: 360,                       // button (centre of the house)
  ringRadii: [132, 90, 50, 19],                    // 12ft, 8ft, 4ft, button
  stoneRadius: 16,
  hogLineX: 830,                                   // far hog line, just before the house
  backLineX: 1155,
};

export const ICE = {
  friction: 62,            // px/s^2 deceleration on unswept ice
  sweptFrictionFactor: 0.52, // sweeping cuts friction to about half
  curlAccel: 26,           // peak lateral acceleration from handle rotation
  restitution: 0.94,       // stones are hard granite: nearly elastic
  stopSpeed: 4,            // below this a stone is at rest
  maxSpeed: 660,
};

let nextStoneId = 1;

export class StoneBody {
  constructor(team, x, y) {
    this.id = nextStoneId++;
    this.team = team;            // 'lantern' | 'tide'
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.spin = 0;               // -2..2 handle rotation, sign = curl direction
    this.angle = Math.random() * Math.PI * 2; // handle orientation, rotates with spin
    this.inPlay = true;
    this.thrown = false;
    this.sweepHeat = 0;          // 0..1 how hard the ice ahead is being brushed
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get moving() { return this.inPlay && this.speed > ICE.stopSpeed; }
  clone() {
    const s = new StoneBody(this.team, this.x, this.y);
    s.id = this.id; s.vx = this.vx; s.vy = this.vy; s.spin = this.spin;
    s.angle = this.angle; s.inPlay = this.inPlay; s.thrown = this.thrown;
    return s;
  }
  distanceToButton() { return Math.hypot(this.x - SHEET.houseX, this.y - SHEET.houseY); }
  inHouse() { return this.inPlay && this.distanceToButton() <= SHEET.ringRadii[0] + SHEET.stoneRadius; }
}

// One fixed step of stone motion. `sweeping` is 0..1 brush intensity on this stone:
// it lowers friction (stone travels farther) and straightens the curl.
export function stepStonePhysics(stone, dt, sweeping = 0) {
  if (!stone.inPlay) return;
  const speed = stone.speed;
  if (speed <= 0) return;
  const ux = stone.vx / speed, uy = stone.vy / speed;

  // Curl: lateral acceleration grows as the stone slows, the way real curl bites late.
  const curlAmount = stone.spin * ICE.curlAccel * (46 / (speed + 46)) * (1 - 0.55 * sweeping);
  stone.vx += -uy * curlAmount * dt;
  stone.vy += ux * curlAmount * dt;

  // Friction opposes travel; a swept path is polished ice.
  const friction = ICE.friction * (1 - (1 - ICE.sweptFrictionFactor) * sweeping);
  const newSpeed = Math.max(0, stone.speed - friction * dt);
  const s2 = stone.speed || 1;
  stone.vx = (stone.vx / s2) * newSpeed;
  stone.vy = (stone.vy / s2) * newSpeed;
  if (newSpeed <= ICE.stopSpeed * 0.4) { stone.vx = 0; stone.vy = 0; }

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 1.6;

  // Off the sheet sideways or past the back line: stone leaves play.
  if (stone.y < SHEET.top - 6 || stone.y > SHEET.bottom + 6 || stone.x > SHEET.right + 10 || stone.x < SHEET.left - 30) {
    stone.inPlay = false; stone.vx = 0; stone.vy = 0;
  }
}

// Elastic collision between equal-mass stones; returns impact strength 0..1 for sound/shake.
export function resolveStoneCollision(a, b) {
  if (!a.inPlay || !b.inPlay) return 0;
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = SHEET.stoneRadius * 2;
  if (dist === 0 || dist >= minDist) return 0;
  const nx = dx / dist, ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const relVx = b.vx - a.vx, relVy = b.vy - a.vy;
  const closing = relVx * nx + relVy * ny;
  if (closing >= 0) return 0;
  const impulse = -(1 + ICE.restitution) * closing / 2;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  // A struck stone picks up a whisper of the shooter's rotation.
  b.spin = b.spin * 0.6 + a.spin * 0.25;
  return Math.min(1, Math.abs(closing) / 420);
}

export function resolveAllCollisions(stones) {
  let hardest = 0;
  for (let i = 0; i < stones.length; i++)
    for (let j = i + 1; j < stones.length; j++)
      hardest = Math.max(hardest, resolveStoneCollision(stones[i], stones[j]));
  return hardest;
}

export function anyStoneMoving(stones) { return stones.some((s) => s.moving); }

// Simulate a whole delivery on cloned stones. Used by the AI planner, the aim
// preview, and tests. `sweepPlan` optionally brushes the thrown stone (0..1).
export function simulateDelivery(stones, thrown, sweepPlan = 0, recordPath = false) {
  const sim = stones.map((s) => s.clone());
  const me = sim.find((s) => s.id === thrown.id) || thrown.clone();
  if (!sim.includes(me)) sim.push(me);
  const path = recordPath ? [{ x: me.x, y: me.y }] : null;
  const dt = 1 / 120;
  for (let t = 0; t < 14; t += dt) {
    stepStonePhysics(me, dt, sweepPlan);
    for (const s of sim) if (s !== me) stepStonePhysics(s, dt, 0);
    resolveAllCollisions(sim);
    if (recordPath && Math.round(t / dt) % 4 === 0) path.push({ x: me.x, y: me.y });
    if (!anyStoneMoving(sim)) break;
  }
  // Hog-line rule: a stone that stops short of the far hog line without touching
  // another stone is removed.
  const touched = sim.some((s) => s !== me && s.thrown && Math.hypot(s.x - me.x, s.y - me.y) < SHEET.stoneRadius * 2.6);
  if (me.inPlay && me.x + SHEET.stoneRadius < SHEET.hogLineX && !touched && me.x > SHEET.hackX + 40) {
    me.inPlay = false;
  }
  return { stones: sim, thrown: me, path };
}

// Speed needed for a stone to stop at a given x on a straight, unswept line.
export function drawWeightSpeed(targetX) {
  const d = Math.max(0, targetX - SHEET.hackX);
  return Math.sqrt(2 * ICE.friction * d);
}
