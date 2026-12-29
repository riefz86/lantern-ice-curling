// main.js — Lantern Ice game controller: screens, delivery input (aim, curl,
// charge-and-release weight), live sweeping, the AI skip's turns, end scoring,
// shot replay, match statistics, and staged scenes for screenshots (?scene=).

import { SHEET, StoneBody, stepStonePhysics, resolveAllCollisions, anyStoneMoving, simulateDelivery } from './physics.js';
import { MatchState, TEAMS, otherTeam, classifyShot, freeGuardViolation, scoreEnd } from './match.js';
import { planAiShot } from './ai.js';
import { HarbourAudio } from './audio.js';
import {
  VIEW_W, VIEW_H, buildBackdrop, drawBrushTrail, drawStone, drawSweepers,
  drawAimGuide, drawHud, drawBottomPanel, drawBanner,
} from './render.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const audio = new HarbourAudio();
const $ = (id) => document.getElementById(id);

const SHOT_PRESETS = { 1: ['draw', 322], 2: ['guard', 268], 3: ['takeout', 438], 4: ['freeze', 345] };

const game = {
  match: new MatchState({ ends: 8 }),
  phase: 'menu',            // menu | aim | sliding | aiAim | endScore | replay | over
  difficulty: 'club',
  aimY: SHEET.houseY,
  spin: 1,
  basePower: 322,
  shotKind: 'draw',
  charging: false,
  chargeStart: 0,
  power: 322,
  message: '',
  banner: null,             // {title, subtitle, until}
  brushTrail: [],
  activeStone: null,
  sweepIntensity: 0,
  mouseSweep: 0,
  keys: new Set(),
  paused: false,
  frozen: false,            // staged screenshot scenes hold still
  beforeShot: null,
  thrownBefore: 0,
  replayFrames: [],
  replayIndex: 0,
  aiTimer: 0,
  aiPlan: null,
  time: 0,
  lastFrame: performance.now(),
};

function setMessage(text) { game.message = text; }
function showBanner(title, subtitle, seconds = 2.2) {
  game.banner = { title, subtitle, until: game.time + seconds };
}

function startMatch(ends) {
  game.match = new MatchState({ ends, difficulty: game.difficulty });
  game.brushTrail = [];
  game.replayFrames = [];
  $('menu').classList.add('hidden');
  $('gameOver').classList.add('hidden');
  $('tutorial').classList.add('hidden');
  beginTurn();
  showBanner(ends === 4 ? 'QUICK MATCH' : 'FULL MATCH',
    `End 1 · ${TEAMS[game.match.hammer].name} holds the hammer`, 2.4);
}

function beginTurn() {
  const team = game.match.teamToThrow();
  if (!team) return finishEndPhase();
  game.activeStone = null;
  game.sweepIntensity = 0;
  if (team === 'lantern') {
    game.phase = 'aim';
    setMessage(`Your stone — ${game.match.stonesLeft('lantern')} left · aim with mouse, hold to charge`);
  } else {
    game.phase = 'aiAim';
    game.aiTimer = game.time + 1.1;
    game.aiPlan = planAiShot(game.match, 'tide');
    game.aimY = SHEET.hackY + Math.tan(game.aiPlan.angle) * (SHEET.houseX - SHEET.hackX);
    game.spin = Math.sign(game.aiPlan.spin) || 1;
    game.power = game.aiPlan.speed;
    game.shotKind = game.aiPlan.kind;
    setMessage(`TIDE skip is reading the ice… calling a ${game.aiPlan.kind}`);
  }
}

function deliver(team, angle, speed, spin) {
  const stone = new StoneBody(team, SHEET.hackX, SHEET.hackY);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.thrown = true;
  game.beforeShot = game.match.stones.map((s) => s.clone());
  game.thrownBefore = game.match.thrownThisEnd.lantern + game.match.thrownThisEnd.tide;
  game.match.stones.push(stone);
  game.match.thrownThisEnd[team] += 1;
  game.match.stats[team].shots += 1;
  game.activeStone = stone;
  game.phase = 'sliding';
  game.replayFrames = [];
  game.frameTick = 0;
  audio.ensureStarted();
  audio.releaseThud();
  setMessage(team === 'lantern' ? 'Away! Sweep with mouse wiggle or hold S' : 'TIDE stone away — sweepers at work');
}

function settleShot() {
  const match = game.match;
  const stone = game.activeStone;
  // Hog-line rule for the delivered stone.
  const touched = match.stones.some((s) => s !== stone && s.thrown
    && Math.hypot(s.x - stone.x, s.y - stone.y) < SHEET.stoneRadius * 2.6);
  if (stone.inPlay && stone.x + SHEET.stoneRadius < SHEET.hogLineX && !touched) {
    stone.inPlay = false;
    showBanner('HOGGED!', 'Stopped short of the hog line — stone removed', 2.0);
  }
  // Free guard zone: restore the position, remove the thrown stone.
  const violation = freeGuardViolation(game.beforeShot, match.stones, stone.team, game.thrownBefore);
  if (violation) {
    for (const s of match.stones) {
      const before = game.beforeShot.find((b) => b.id === s.id);
      if (before) { s.x = before.x; s.y = before.y; s.inPlay = before.inPlay; }
    }
    stone.inPlay = false;
    showBanner('FREE GUARD ZONE', 'That guard was protected — position restored', 2.4);
  } else if (stone.inPlay || true) {
    const result = classifyShot(game.beforeShot, match.stones, stone.id, stone.team);
    const stats = match.stats[stone.team];
    if (result.kind === 'takeout' || result.kind === 'double') stats.takeouts += result.kind === 'double' ? 2 : 1;
    if (result.kind === 'draw' || result.kind === 'button') stats.drawsInHouse += 1;
    if (result.kind === 'guard') stats.guards += 1;
    if (result.kind === 'freeze') stats.freezes += 1;
    if (!game.banner || game.banner.until < game.time)
      showBanner(result.label, `${TEAMS[stone.team].name} · ${describeCount()}`, 1.9);
  }
  audio.setSlideLevel(0); audio.setSweepLevel(0);
  game.activeStone = null;
  if (match.endComplete()) setTimeout(() => { if (!game.frozen) finishEndPhase(); }, 1500);
  else setTimeout(() => { if (!game.frozen && game.phase === 'settling') beginTurn(); }, 1300);
  game.phase = 'settling';
}

function describeCount() {
  const count = scoreEnd(game.match.stones);
  if (!count.scorer) return 'house is empty — blank so far';
  return `${TEAMS[count.scorer].name} counting ${count[count.scorer]}`;
}

function finishEndPhase() {
  game.phase = 'endScore';
  const count = scoreEnd(game.match.stones);
  if (count.scorer) audio.scoreBells(count[count.scorer]);
  setMessage(count.scorer
    ? `End ${game.match.end}: ${TEAMS[count.scorer].name} scores ${count[count.scorer]} — click or Enter to continue`
    : `End ${game.match.end} blanked — hammer stays with ${TEAMS[game.match.hammer].name} · click or Enter`);
}

function advanceAfterEnd() {
  const result = game.match.finishEnd();
  void result;
  game.brushTrail = [];
  if (game.match.finished) return showGameOver();
  showBanner(game.match.extraEnd ? 'EXTRA END' : `END ${game.match.end}`,
    `${TEAMS[game.match.hammer].name} holds the hammer · LANTERN ${game.match.score.lantern} — ${game.match.score.tide} TIDE`, 2.4);
  beginTurn();
}

function showGameOver() {
  game.phase = 'over';
  const m = game.match;
  const won = m.winner === 'lantern';
  $('winnerTitle').textContent = won ? '🏮 Lantern wins the harbour!' : '🌊 Tide takes the harbour';
  $('winnerText').textContent =
    `Final score LANTERN ${m.score.lantern} — ${m.score.tide} TIDE over ${m.endScores.length} ends.`;
  const s = m.stats.lantern, t = m.stats.tide;
  $('matchStats').innerHTML =
    `<b>Your match:</b> ${s.shots} stones · ${s.takeouts} takeouts · ${s.drawsInHouse} draws in the house · ` +
    `${s.guards} guards · ${s.freezes} freezes · swept ${Math.round(s.sweptMetres)} m of ice<br>` +
    `<b>TIDE skip:</b> ${t.shots} stones · ${t.takeouts} takeouts · ${t.drawsInHouse} draws in the house`;
  $('gameOver').classList.remove('hidden');
  audio.scoreBells(3);
}

// ---- simulation step -------------------------------------------------------

function stepGame(dt) {
  game.time += dt;
  const match = game.match;
  if (game.phase === 'aiAim' && game.time >= game.aiTimer) {
    deliver('tide', game.aiPlan.angle, game.aiPlan.speed, game.aiPlan.spin);
  }
  if (game.phase === 'replay') {
    game.replayIndex += dt * 30;
    if (game.replayIndex >= game.replayFrames.length) { game.phase = 'aim'; setMessage('Replay done — your stone'); }
    return;
  }
  if (game.phase !== 'sliding') return;

  // Sweeping: mouse wiggle or held S for the player; the AI brushes its own.
  let sweep = 0;
  const stone = game.activeStone;
  if (stone && stone.team === 'lantern') {
    sweep = Math.max(game.mouseSweep, game.keys.has('s') || game.keys.has(' ') ? 0.85 : 0);
    match.stats.lantern.sweptMetres += sweep * stone.speed * dt / 46;
  } else if (stone) {
    sweep = stone.speed < 190 && stone.x < SHEET.houseX ? 0.55 : 0.18;
  }
  game.sweepIntensity += (sweep - game.sweepIntensity) * Math.min(1, dt * 9);
  game.mouseSweep = Math.max(0, game.mouseSweep - dt * 1.7);

  const sub = 4, sdt = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of match.stones) stepStonePhysics(s, sdt, s === stone ? game.sweepIntensity : 0);
    const impact = resolveAllCollisions(match.stones);
    if (impact > 0.03) audio.stoneClack(impact);
  }
  if (stone && stone.moving && game.sweepIntensity > 0.12) addBrushTrail(stone);
  for (const seg of game.brushTrail) seg.alpha = Math.max(0.16, seg.alpha - dt * 0.012);

  game.frameTick = (game.frameTick || 0) + 1;
  if (game.frameTick % 2 === 0)
    game.replayFrames.push(match.stones.map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y, angle: s.angle, inPlay: s.inPlay })));

  const fastest = Math.max(0, ...match.stones.map((s) => (s.inPlay ? s.speed : 0)));
  audio.setSlideLevel(fastest);
  audio.setSweepLevel(game.sweepIntensity * (stone && stone.moving ? 1 : 0));
  if (!anyStoneMoving(match.stones)) settleShot();
}

function addBrushTrail(stone) {
  const speed = stone.speed || 1;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  const cx = stone.x + ux * 36, cy = stone.y + uy * 36;
  const last = game.brushTrail[game.brushTrail.length - 1];
  if (last && Math.hypot(cx - last.x2, cy - last.y2) < 7) return;
  game.brushTrail.push({
    x1: last ? last.x2 : cx, y1: last ? last.y2 : cy, x2: cx, y2: cy,
    alpha: 0.5, width: 24 + game.sweepIntensity * 14,
  });
  if (game.brushTrail.length > 420) game.brushTrail.splice(0, 60);
}

// ---- rendering -------------------------------------------------------------

function ghostPreview() {
  if (game.phase !== 'aim') return null;
  const angle = Math.atan2(game.aimY - SHEET.hackY, SHEET.houseX - SHEET.hackX);
  const thrown = new StoneBody('lantern', SHEET.hackX, SHEET.hackY);
  thrown.vx = Math.cos(angle) * game.power;
  thrown.vy = Math.sin(angle) * game.power;
  thrown.spin = game.spin;
  thrown.thrown = true;
  const { path } = simulateDelivery(game.match.stones, thrown, 0, true);
  return path.slice(0, Math.ceil(path.length * 0.55));
}

function render() {
  g.drawImage(buildBackdrop(), 0, 0);
  drawBrushTrail(g, game.brushTrail);
  const match = game.match;
  const counting = game.phase === 'endScore' ? scoreEnd(match.stones).counting : [];
  if (game.phase === 'replay' && game.replayFrames.length) {
    const frame = game.replayFrames[Math.min(game.replayFrames.length - 1, Math.floor(game.replayIndex))];
    for (const s of frame) if (s.inPlay) drawStone(g, s);
    drawBanner(g, 'REPLAY', 'last delivery, stone by stone');
  } else {
    for (const s of match.stones) if (s.inPlay)
      drawStone(g, s, { counting: counting.includes(s), pulse: game.time });
  }
  if (game.phase === 'aim' || game.phase === 'aiAim') {
    const team = game.phase === 'aim' ? 'lantern' : 'tide';
    drawStone(g, { id: 999, team, x: SHEET.hackX, y: SHEET.hackY, angle: game.spin * 0.7 });
    drawAimGuide(g, { x: SHEET.hackX, y: SHEET.hackY }, { x: SHEET.houseX, y: game.aimY },
      ghostPreview(), game.spin);
  }
  if (game.activeStone && game.phase === 'sliding')
    drawSweepers(g, game.activeStone, game.sweepIntensity, game.time);
  if (game.banner && game.time < game.banner.until && game.phase !== 'replay')
    drawBanner(g, game.banner.title, game.banner.subtitle);
  drawHud(g, match, game.message);
  drawBottomPanel(g, match, {
    power: game.power,
    shotKind: game.shotKind,
    hint: game.phase === 'aim'
      ? 'Mouse aim · hold mouse/Space = weight, release = deliver · Q/E curl · 1 draw 2 guard 3 takeout 4 freeze'
      : game.phase === 'sliding' && game.activeStone?.team === 'lantern'
        ? 'SWEEP! Wiggle the mouse or hold S — brushing makes it run farther and straighter'
        : 'R replay · P pause · M mute · T tutorial · Esc menu',
  });
  if (game.paused) drawBanner(g, 'PAUSED', 'press P to keep curling');
}

function frame(now) {
  const dt = Math.min(0.05, (now - game.lastFrame) / 1000);
  game.lastFrame = now;
  if (!game.paused && !game.frozen) {
    if (game.charging) {
      const held = (now - game.chargeStart) / 1000;
      game.power = Math.min(660, 150 + held * 380);
    }
    stepGame(dt);
  } else if (game.frozen) {
    game.time += dt;   // pulses and lantern shimmer only; staged stones hold still
  }
  render();
  requestAnimationFrame(frame);
}

// ---- input -----------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * VIEW_W / rect.width,
    y: (event.clientY - rect.top) * VIEW_H / rect.height,
  };
}
let lastMouse = null;
canvas.addEventListener('mousemove', (event) => {
  const p = canvasPoint(event);
  if (game.phase === 'aim') game.aimY = Math.max(SHEET.top + 26, Math.min(SHEET.bottom - 26, p.y));
  if (lastMouse && game.phase === 'sliding')
    game.mouseSweep = Math.min(1, game.mouseSweep + Math.hypot(p.x - lastMouse.x, p.y - lastMouse.y) / 130);
  lastMouse = p;
});
canvas.addEventListener('mousedown', (event) => {
  audio.ensureStarted();
  if (game.phase === 'endScore') return advanceAfterEnd();
  if (game.phase !== 'aim' || event.button !== 0) return;
  game.charging = true;
  game.chargeStart = performance.now();
  game.power = 150;
});
window.addEventListener('mouseup', () => {
  if (!game.charging) return;
  game.charging = false;
  if (game.phase !== 'aim') return;
  const angle = Math.atan2(game.aimY - SHEET.hackY, SHEET.houseX - SHEET.hackX);
  deliver('lantern', angle, game.power, game.spin);
  game.power = game.basePower;
});
canvas.addEventListener('wheel', (event) => {
  if (game.phase !== 'aim') return;
  event.preventDefault();
  game.basePower = Math.max(180, Math.min(640, game.basePower - Math.sign(event.deltaY) * 12));
  game.power = game.basePower;
}, { passive: false });

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  game.keys.add(key);
  audio.ensureStarted();
  if (key === 'q') game.spin = Math.max(-2, game.spin - 1);
  if (key === 'e') game.spin = Math.min(2, game.spin + 1);
  if (SHOT_PRESETS[key] && game.phase === 'aim') {
    [game.shotKind, game.basePower] = SHOT_PRESETS[key];
    game.power = game.basePower;
    setMessage(`${game.shotKind} weight called — hold and release near the ${game.shotKind.toUpperCase()} mark`);
  }
  if (key === ' ' && game.phase === 'aim' && !game.charging) {
    event.preventDefault();
    game.charging = true; game.chargeStart = performance.now(); game.power = 150;
  }
  if (key === 'enter' && game.phase === 'endScore') advanceAfterEnd();
  if (key === 'p') game.paused = !game.paused;
  if (key === 'm') $('soundBtn').textContent = audio.toggleMute() ? '🔇 Sound off' : '🔊 Sound on';
  if (key === 't') $('tutorial').classList.toggle('hidden');
  if (key === 'escape') { game.phase = 'menu'; $('menu').classList.remove('hidden'); }
  if (key === 'r' && game.phase === 'aim' && game.replayFrames.length > 4) {
    game.phase = 'replay'; game.replayIndex = 0;
  }
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  game.keys.delete(key);
  if (key === ' ' && game.charging) window.dispatchEvent(new Event('mouseup'));
});

// ---- menu wiring -----------------------------------------------------------

$('quickBtn').addEventListener('click', () => { audio.ensureStarted(); audio.uiClick(); startMatch(4); });
$('fullBtn').addEventListener('click', () => { audio.ensureStarted(); audio.uiClick(); startMatch(8); });
$('againBtn').addEventListener('click', () => startMatch(game.match.totalEnds));
$('menuBtn').addEventListener('click', () => {
  $('gameOver').classList.add('hidden'); $('menu').classList.remove('hidden'); game.phase = 'menu';
});
$('howBtn').addEventListener('click', () => $('tutorial').classList.remove('hidden'));
$('closeTutorial').addEventListener('click', () => $('tutorial').classList.add('hidden'));
$('soundBtn').addEventListener('click', () => {
  audio.ensureStarted();
  $('soundBtn').textContent = audio.toggleMute() ? '🔇 Sound off' : '🔊 Sound on';
});
for (const btn of document.querySelectorAll('#difficultyRow button')) {
  btn.addEventListener('click', () => {
    game.difficulty = btn.dataset.diff;
    for (const b of document.querySelectorAll('#difficultyRow button')) b.classList.toggle('chosen', b === btn);
  });
}

// ---- staged scenes for screenshots: real match states, held still ----------

function placeStone(team, x, y, angle = 0.6) {
  const s = new StoneBody(team, x, y);
  s.thrown = true; s.angle = angle;
  game.match.stones.push(s);
  return s;
}
function stageTrail(points) {
  for (let i = 1; i < points.length; i++)
    game.brushTrail.push({ x1: points[i - 1][0], y1: points[i - 1][1], x2: points[i][0], y2: points[i][1], alpha: 0.58, width: 34 });
}
function stageScene(name) {
  game.frozen = true;
  const m = game.match;
  m.end = 3; m.hammer = 'lantern'; m.score = { lantern: 4, tide: 2 };
  m.endScores = [{ lantern: 2, tide: 0, hammer: 'lantern' }, { lantern: 2, tide: 2, hammer: 'tide' }];
  if (name === 'menu') {
    placeStone('lantern', SHEET.houseX - 12, SHEET.houseY + 8, 0.4);
    placeStone('tide', SHEET.houseX + 58, SHEET.houseY - 44, 1.2);
    placeStone('lantern', SHEET.houseX - 96, SHEET.houseY + 66, 2.1);
    placeStone('tide', SHEET.houseX - 178, SHEET.houseY - 18, 0.9);
    stageTrail([[560, 420], [700, 404], [830, 392], [940, 380], [1002, 370]]);
    setMessage('End 3 under the lanterns — LANTERN counting one');
    return;
  }
  $('menu').classList.add('hidden');
  if (name === 'mid') {
    m.thrownThisEnd = { lantern: 5, tide: 5 };
    placeStone('lantern', SHEET.houseX - 10, SHEET.houseY + 6, 0.4);       // shot stone
    placeStone('tide', SHEET.houseX + 52, SHEET.houseY - 40, 1.2);
    placeStone('lantern', SHEET.houseX - 74, SHEET.houseY + 58, 2.0);
    placeStone('tide', SHEET.houseX + 96, SHEET.houseY + 52, 0.2);
    placeStone('lantern', SHEET.houseX - 196, SHEET.houseY - 14, 1.6);     // centre guard
    placeStone('tide', SHEET.houseX - 150, SHEET.houseY + 104, 2.8);       // corner guard
    placeStone('lantern', SHEET.houseX + 30, SHEET.houseY - 96, 1.0);
    placeStone('tide', SHEET.houseX - 40, SHEET.houseY - 118, 0.5);
    stageTrail([[520, 448], [660, 428], [800, 408], [920, 392], [998, 372]]);
    stageTrail([[600, 300], [740, 306], [870, 318], [962, 330]]);
    game.phase = 'aim'; game.aimY = SHEET.houseY - 86; game.spin = 1; game.power = 322; game.shotKind = 'draw';
    setMessage('Your stone — LANTERN counting 1 · draw around the guard, hammer in hand');
  } else if (name === 'sweep') {
    m.thrownThisEnd = { lantern: 6, tide: 6 };
    placeStone('tide', SHEET.houseX - 6, SHEET.houseY - 4, 1.1);
    placeStone('lantern', SHEET.houseX + 64, SHEET.houseY + 46, 0.3);
    placeStone('tide', SHEET.houseX - 190, SHEET.houseY + 20, 2.2);
    placeStone('lantern', SHEET.houseX - 88, SHEET.houseY - 70, 1.7);
    const runner = placeStone('lantern', 688, 398, 0.8);
    runner.vx = 210; runner.vy = -14; runner.spin = 1;
    game.activeStone = runner;
    game.phase = 'sliding';
    game.sweepIntensity = 0.95;
    game.power = 438; game.shotKind = 'takeout';
    stageTrail([[300, 438], [420, 430], [540, 418], [640, 406], [716, 394]]);
    setMessage('SWEEP! Brushing the takeout line — farther and straighter');
  } else if (name === 'score') {
    m.thrownThisEnd = { lantern: 8, tide: 8 };
    placeStone('lantern', SHEET.houseX - 8, SHEET.houseY + 4, 0.4);
    placeStone('lantern', SHEET.houseX + 44, SHEET.houseY - 34, 1.3);
    placeStone('lantern', SHEET.houseX - 66, SHEET.houseY + 52, 2.2);
    placeStone('tide', SHEET.houseX + 92, SHEET.houseY + 40, 0.8);
    placeStone('tide', SHEET.houseX - 118, SHEET.houseY - 58, 1.9);
    placeStone('tide', SHEET.houseX - 204, SHEET.houseY - 10, 0.1);
    stageTrail([[480, 430], [640, 412], [800, 396], [940, 380], [1004, 368]]);
    game.phase = 'endScore';
    game.power = 322; game.shotKind = 'draw';
    setMessage('End 3: LANTERN scores 3 — hammer passes to TIDE · click or Enter');
    showBanner('LANTERN SCORES 3', 'three amber stones beat the best teal · hammer to TIDE', 9999);
  }
}

const scene = new URLSearchParams(location.search).get('scene');
if (scene) stageScene(scene);
else setMessage('Pick a match — quick 4 ends or the full 8 under the lanterns');
requestAnimationFrame(frame);
