// Stadion Nusantara match engine: ball physics, dribbling, passing,
// shooting, tackling, goalkeeper saves, halves, kickoffs, restarts,
// commentary events, match stats and a replay buffer for goal replays.
// Pure logic: no DOM, no canvas, so the logic tests can import it in Node.

import { BALL, FORMATION, MATCH, PITCH, PLAYER, SQUAD_NAMES, SQUAD_NUMBERS, TEAMS, COMMENTARY_LINES } from './config.js';
import { clamp, distance, makeRandom } from './random.js';

const POST_RADIUS = 4;
const CROSSBAR_Z = 46;
const REPLAY_FPS = 10;
const REPLAY_MAX_FRAMES = 50;

function formationSpot(team, slot, half) {
  const base = FORMATION[slot];
  const dir = half === 1 ? team.attackDirection : -team.attackDirection;
  const x = dir === 1
    ? PITCH.left + base.x * (PITCH.right - PITCH.left)
    : PITCH.right - base.x * (PITCH.right - PITCH.left);
  const y = PITCH.top + base.y * (PITCH.bottom - PITCH.top);
  return { x, y, dir };
}

function makePlayer(team, side, slot, spot, names) {
  const [first, last] = names[slot];
  return {
    team: side,
    teamIndex: 0,
    role: FORMATION[slot].role,
    name: `${first} ${last}`,
    shortName: first,
    number: SQUAD_NUMBERS[slot],
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    homeX: spot.x,
    homeY: spot.y,
    facing: spot.dir,
    stamina: PLAYER.staminaMax,
    tackleCooldown: 0,
    hasBall: false,
    targetX: spot.x,
    targetY: spot.y,
  };
}

export function createWorld(seed, homeIndex, awayIndex) {
  const rng = makeRandom(seed);
  const homeTeam = TEAMS[homeIndex];
  const awayTeam = TEAMS[awayIndex];
  const world = {
    seed,
    rng,
    homeTeam,
    awayTeam,
    half: 1,
    phase: 'kickoff',
    phaseTimer: 0,
    clock: MATCH.halfSeconds,
    score: { home: 0, away: 0 },
    players: [],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, trail: [] },
    controlledIndex: 3,
    lastTouch: null,
    lastScorer: null,
    soundEvents: [],
    commentary: [],
    stats: {
      shots: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      tackles: { home: 0, away: 0 },
      possession: { home: 0, away: 0 },
    },
    replayFrames: [],
    replay: null,
    replayTimer: 0,
    crowdExcite: 0,
    switchTimer: 0,
    kickoffTeam: 'home',
    goalFlash: 0,
  };
  for (let slot = 0; slot < MATCH.playersPerTeam; slot++) {
    const homeSpot = formationSpot(homeTeam, slot, 1);
    const homePlayer = makePlayer(homeTeam, 'home', slot, homeSpot, SQUAD_NAMES);
    homePlayer.teamIndex = 0;
    world.players.push(homePlayer);
    const awaySpot = formationSpot(awayTeam, slot, 1);
    const awayPlayer = makePlayer(awayTeam, 'away', slot, awaySpot, SQUAD_NAMES);
    awayPlayer.teamIndex = 1;
    world.players.push(awayPlayer);
  }
  resetKickoff(world, 'home');
  return world;
}

export function teamOf(world, side) {
  return side === 'home' ? world.homeTeam : world.awayTeam;
}

export function otherSide(side) {
  return side === 'home' ? 'away' : 'home';
}

function addCommentary(world, kind) {
  const lines = COMMENTARY_LINES[kind];
  if (!lines) return;
  const text = world.rng.pick(lines);
  world.commentary.push({ text, at: world.clock, half: world.half });
  if (world.commentary.length > 4) world.commentary.shift();
}

function pushSound(world, name) {
  world.soundEvents.push(name);
}

export function resetKickoff(world, kickingTeam) {
  const { homeTeam, awayTeam, half } = world;
  world.players.forEach((p) => {
    const team = p.teamIndex === 0 ? homeTeam : awayTeam;
    const slot = world.players.filter((q) => q.teamIndex === p.teamIndex).indexOf(p);
    const spot = formationSpot(team, slot, half);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.homeX = spot.x;
    p.homeY = spot.y;
    p.facing = spot.dir;
    p.stamina = PLAYER.staminaMax;
    p.tackleCooldown = 0;
    p.hasBall = false;
    p.targetX = spot.x;
    p.targetY = spot.y;
  });
  const ball = world.ball;
  ball.x = (PITCH.left + PITCH.right) / 2;
  ball.y = (PITCH.top + PITCH.bottom) / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail = [];
  const kicker = world.players.find(
    (p) => p.team === kickingTeam && p.role === 'forward',
  );
  ball.owner = kicker || null;
  if (kicker) kicker.hasBall = true;
  world.kickoffTeam = kickingTeam;
  world.lastTouch = kickingTeam;
  world.phase = 'play';
  world.phaseTimer = 0;
  world.controlledIndex = world.players.findIndex(
    (p) => p.team === 'home' && p.role === 'midfielder',
  );
  world.switchTimer = 0;
}

export function startSecondHalf(world) {
  world.half = 2;
  world.clock = MATCH.halfSeconds;
  resetKickoff(world, 'away');
  addCommentary(world, 'kickoff');
  pushSound(world, 'whistle');
}

export function startMatch(world) {
  world.phase = 'play';
  world.clock = MATCH.halfSeconds;
  world.half = 1;
  addCommentary(world, 'kickoff');
  pushSound(world, 'whistle');
}

function ballSpeed(ball) {
  return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
}

function giveBallTo(world, player) {
  if (world.ball.owner) world.ball.owner.hasBall = false;
  world.ball.owner = player;
  player.hasBall = true;
  world.lastTouch = player.team;
}

function looseBall(world, vx, vy, vz) {
  const ball = world.ball;
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz || 0;
}

export function shootBall(world, player, targetX, targetY) {
  const ball = world.ball;
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const rise = dist > 140 ? BALL.shotRise : BALL.shotRise * 0.6;
  looseBall(world, (dx / len) * BALL.shotSpeed, (dy / len) * BALL.shotSpeed, rise);
  world.stats.shots[player.team] += 1;
  world.lastTouch = player.team;
  pushSound(world, 'kick');
  addCommentary(world, 'shot');
}

export function passBall(world, player, targetX, targetY) {
  const ball = world.ball;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate === player) continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 30) continue;
    const aimDx = targetX - player.x;
    const aimDy = targetY - player.y;
    const aimLen = Math.sqrt(aimDx * aimDx + aimDy * aimDy) || 1;
    const dot = (dx * aimDx + dy * aimDy) / (dist * aimLen);
    const forward = mate.teamIndex === 0
      ? (mate.x - player.x) * (world.half === 1 ? 1 : -1)
      : (mate.x - player.x) * (world.half === 1 ? -1 : 1);
    const score = dot * 2 + Math.min(forward / 200, 1) - dist / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) {
    shootBall(world, player, targetX, targetY);
    return;
  }
  const leadX = best.x + best.vx * 0.25;
  const leadY = best.y + best.vy * 0.25;
  const dx = leadX - player.x;
  const dy = leadY - player.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  looseBall(world, (dx / len) * BALL.passSpeed, (dy / len) * BALL.passSpeed, 0);
  world.lastTouch = player.team;
  pushSound(world, 'kick');
  if (world.rng.chance(0.35)) addCommentary(world, 'pass');
}

function movePlayerToward(player, tx, ty, dt, speedScale) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 2) {
    player.vx *= Math.max(0, 1 - PLAYER.friction * dt);
    player.vy *= Math.max(0, 1 - PLAYER.friction * dt);
    return;
  }
  const speed = PLAYER.walkSpeed * (speedScale || 1);
  const wantVx = (dx / dist) * speed;
  const wantVy = (dy / dist) * speed;
  player.vx += (wantVx - player.vx) * Math.min(1, PLAYER.accel * dt / speed);
  player.vy += (wantVy - player.vy) * Math.min(1, PLAYER.accel * dt / speed);
  if (dist > 4) player.facing = dx >= 0 ? 1 : -1;
}

function updateControlled(world, input, dt) {
  const player = world.players[world.controlledIndex];
  if (!player) return;
  const speedScale = input.sprint && player.stamina > 5 ? PLAYER.sprintSpeed / PLAYER.walkSpeed : 1;
  if (input.sprint && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }
  const mx = input.moveX || 0;
  const my = input.moveY || 0;
  if (mx !== 0 || my !== 0) {
    const len = Math.sqrt(mx * mx + my * my);
    const speed = PLAYER.walkSpeed * speedScale;
    player.vx += ((mx / len) * speed - player.vx) * Math.min(1, PLAYER.accel * dt / speed);
    player.vy += ((my / len) * speed - player.vy) * Math.min(1, PLAYER.accel * dt / speed);
    player.facing = mx >= 0 ? 1 : -1;
  } else {
    player.vx *= Math.max(0, 1 - PLAYER.friction * dt);
    player.vy *= Math.max(0, 1 - PLAYER.friction * dt);
  }
  player.x = clamp(player.x + player.vx * dt, PITCH.left + 8, PITCH.right - 8);
  player.y = clamp(player.y + player.vy * dt, PITCH.top + 8, PITCH.bottom - 8);

  if (player.hasBall) {
    if (input.consumePress && input.consumePress('shootPressed')) {
      const aimX = input.hasMouse ? input.aimX : player.x + player.facing * 300;
      const aimY = input.hasMouse ? input.aimY : player.y;
      shootBall(world, player, aimX, aimY);
    } else if (input.consumePress && input.consumePress('passPressed')) {
      const aimX = input.hasMouse ? input.aimX : player.x + player.facing * 300;
      const aimY = input.hasMouse ? input.aimY : player.y;
      passBall(world, player, aimX, aimY);
    }
  }
}

function updateAIPlayer(world, player, dt) {
  const ball = world.ball;
  const isHome = player.teamIndex === 0;
  const team = isHome ? world.homeTeam : world.awayTeam;
  const dir = world.half === 1 ? team.attackDirection : -team.attackDirection;
  const goalX = dir === 1 ? PITCH.right : PITCH.left;
  const ownGoalX = dir === 1 ? PITCH.left : PITCH.right;
  const hasPossession = ball.owner && ball.owner.team === player.team;
  const oppHasBall = ball.owner && ball.owner.team !== player.team;
  const ballLoose = !ball.owner;

  let tx = player.homeX;
  let ty = player.homeY;
  let speedScale = 1;
  let sprinting = false;

  if (player.role === 'goalkeeper') {
    tx = ownGoalX + (dir === 1 ? 18 : -18);
    ty = clamp(ball.y, PITCH.goalMouthTop - 14, PITCH.goalMouthBottom + 14);
    const ballDist = distance(player.x, player.y, ball.x, ball.y);
    const ballComing = ball.vx * (dir === 1 ? -1 : 1) > 120;
    if (ballLoose && ballDist < 200 && ballComing) {
      ty = ball.y;
      speedScale = 1.5;
      sprinting = true;
    }
  } else {
    const shiftX = (ball.x - (PITCH.left + PITCH.right) / 2) * (player.role === 'defender' ? 0.25 : player.role === 'midfielder' ? 0.45 : 0.6);
    const shiftY = (ball.y - (PITCH.top + PITCH.bottom) / 2) * (player.role === 'defender' ? 0.2 : 0.4);
    tx = clamp(player.homeX + shiftX, PITCH.left + 10, PITCH.right - 10);
    ty = clamp(player.homeY + shiftY, PITCH.top + 10, PITCH.bottom - 10);

    const distToBall = distance(player.x, player.y, ball.x, ball.y);
    const mates = world.players.filter((p) => p.team === player.team && p.role !== 'goalkeeper');
    const closestMate = mates.reduce((best, p) => (distance(p.x, p.y, ball.x, ball.y) < distance(best.x, best.y, ball.x, ball.y) ? p : best), mates[0]);
    const isClosest = closestMate === player;

    if (ballLoose && isClosest) {
      tx = ball.x;
      ty = ball.y;
      speedScale = 1.25;
      sprinting = true;
    } else if (oppHasBall && isClosest && distToBall < 260) {
      tx = ball.x;
      ty = ball.y;
      speedScale = 1.3;
      sprinting = true;
    } else if (hasPossession) {
      if (player.role === 'forward') {
        tx = clamp(goalX - dir * 120, PITCH.left + 20, PITCH.right - 20);
        ty = clamp(ball.y + (player.homeY - ball.y) * 0.3, PITCH.top + 20, PITCH.bottom - 20);
        speedScale = 1.1;
      } else if (player.role === 'midfielder') {
        tx = clamp(player.homeX + shiftX * 1.4, PITCH.left + 10, PITCH.right - 10);
        ty = clamp(player.homeY + shiftY * 1.4, PITCH.top + 10, PITCH.bottom - 10);
      }
    }
    if (player.hasBall) {
      // AI with the ball: dribble toward goal, shoot when close, pass when pressed.
      const goalDist = distance(player.x, player.y, goalX, (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2);
      const nearestOpp = world.players
        .filter((p) => p.team !== player.team)
        .reduce((best, p) => (distance(p.x, p.y, player.x, player.y) < distance(best.x, best.y, player.x, player.y) ? p : best));
      const oppDist = nearestOpp ? distance(nearestOpp.x, nearestOpp.y, player.x, player.y) : 999;
      if (goalDist < 190 && world.rng.chance(0.5)) {
        const aimY = (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2 + world.rng.range(-40, 40);
        shootBall(world, player, goalX, aimY);
        return;
      }
      if (oppDist < 34 && world.rng.chance(0.4)) {
        passBall(world, player, goalX, (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2);
        return;
      }
      tx = goalX - dir * 60;
      ty = clamp(player.y + (world.rng.next() - 0.5) * 30, PITCH.top + 20, PITCH.bottom - 20);
      speedScale = 1.15;
      sprinting = true;
    }
  }

  if (sprinting && player.stamina > 5) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }
  movePlayerToward(player, tx, ty, dt, speedScale);
  player.x = clamp(player.x + player.vx * dt, PITCH.left + 8, PITCH.right - 8);
  player.y = clamp(player.y + player.vy * dt, PITCH.top + 8, PITCH.bottom - 8);
}

function updateTackles(world, dt) {
  const ball = world.ball;
  if (!ball.owner) return;
  const owner = ball.owner;
  for (const p of world.players) {
    if (p.team === owner.team || p === owner) continue;
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    const d = distance(p.x, p.y, owner.x, owner.y);
    if (d < PLAYER.tackleRange && p.tackleCooldown <= 0) {
      p.tackleCooldown = PLAYER.tackleCooldown;
      world.stats.tackles[p.team] += 1;
      const angle = Math.atan2(owner.y - p.y, owner.x - p.x) + world.rng.range(-0.6, 0.6);
      looseBall(world, Math.cos(angle) * 260, Math.sin(angle) * 260, 0);
      pushSound(world, 'tackle');
      if (world.rng.chance(0.4)) addCommentary(world, 'tackle');
      return;
    }
  }
}

function updateBallPickup(world) {
  const ball = world.ball;
  if (ball.owner) return;
  if (ballSpeed(ball) > BALL.minControlSpeed) return;
  if (ball.z > 12) return;
  let best = null;
  let bestDist = PLAYER.controlRadius;
  for (const p of world.players) {
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  if (best) {
    giveBallTo(world, best);
    if (best.role === 'goalkeeper') {
      world.stats.saves[best.team] += 1;
      pushSound(world, 'save');
      addCommentary(world, 'save');
    }
  }
}

function updateBallPhysics(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.facing * 16;
    ball.y = o.y + 8;
    ball.z = 0;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.vz = 0;
  } else {
    ball.vx *= Math.exp(-BALL.friction * dt);
    ball.vy *= Math.exp(-BALL.friction * dt);
    if (Math.abs(ball.vx) < 4) ball.vx = 0;
    if (Math.abs(ball.vy) < 4) ball.vy = 0;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0) {
      ball.vz -= 520 * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    // Posts: bounce off the four goal-post circles.
    const posts = [
      { x: PITCH.left, y: PITCH.goalMouthTop },
      { x: PITCH.left, y: PITCH.goalMouthBottom },
      { x: PITCH.right, y: PITCH.goalMouthTop },
      { x: PITCH.right, y: PITCH.goalMouthBottom },
    ];
    for (const post of posts) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const minD = BALL.radius + POST_RADIUS;
      if (d > 0 && d < minD && ball.z < CROSSBAR_Z) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.7;
          ball.vy *= 0.7;
          ball.x = post.x + nx * minD;
          ball.y = post.y + ny * minD;
          pushSound(world, 'post');
        }
      }
    }
    // Top and bottom walls always bounce.
    if (ball.y < PITCH.top + BALL.radius) {
      ball.y = PITCH.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.6;
    }
    if (ball.y > PITCH.bottom - BALL.radius) {
      ball.y = PITCH.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.6;
    }
    // Side walls bounce unless the ball is inside a goal mouth below the bar.
    const inMouth = ball.y > PITCH.goalMouthTop && ball.y < PITCH.goalMouthBottom;
    if (ball.x < PITCH.left + BALL.radius && !(inMouth && ball.z < CROSSBAR_Z)) {
      ball.x = PITCH.left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.6;
    }
    if (ball.x > PITCH.right - BALL.radius && !(inMouth && ball.z < CROSSBAR_Z)) {
      ball.x = PITCH.right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.6;
    }
  }
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 14) ball.trail.shift();
}

function checkGoal(world) {
  const ball = world.ball;
  if (ball.owner) return false;
  const inMouth = ball.y > PITCH.goalMouthTop && ball.y < PITCH.goalMouthBottom;
  if (!inMouth || ball.z >= CROSSBAR_Z) return false;
  if (ball.x < PITCH.left - 4) {
    return 'away';
  }
  if (ball.x > PITCH.right + 4) {
    return 'home';
  }
  return false;
}

function checkOutOfBounds(world) {
  const ball = world.ball;
  if (ball.owner) return false;
  const overBar = ball.z >= CROSSBAR_Z;
  const inMouth = ball.y > PITCH.goalMouthTop && ball.y < PITCH.goalMouthBottom;
  const outLeft = ball.x < PITCH.left - PITCH.goalDepth;
  const outRight = ball.x > PITCH.right + PITCH.goalDepth;
  if ((outLeft || outRight) && !(inMouth && !overBar)) return true;
  if (overBar && (ball.x < PITCH.left || ball.x > PITCH.right)) return true;
  return false;
}

function restartFromOut(world) {
  const ball = world.ball;
  const exitX = clamp(ball.x, PITCH.left + 30, PITCH.right - 30);
  const exitY = clamp(ball.y, PITCH.top + 30, PITCH.bottom - 30);
  const receivingTeam = world.lastTouch ? otherSide(world.lastTouch) : 'home';
  let nearest = null;
  let nearestDist = Infinity;
  for (const p of world.players) {
    if (p.team !== receivingTeam || p.role === 'goalkeeper') continue;
    const d = distance(p.x, p.y, exitX, exitY);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = p;
    }
  }
  ball.x = exitX;
  ball.y = exitY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail = [];
  if (nearest) giveBallTo(world, nearest);
  addCommentary(world, 'pass');
}

function onGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  const scorer = world.ball.owner;
  world.lastScorer = scorer && scorer.team === scoringTeam
    ? scorer
    : world.players.find((p) => p.team === scoringTeam && p.role === 'forward');
  world.phase = 'goal';
  world.phaseTimer = MATCH.goalCelebrationSeconds;
  world.crowdExcite = 1;
  world.goalFlash = 1;
  // Freeze the replay buffer: keep the last 3 seconds for the replay.
  const frames = world.replayFrames.slice(-Math.floor(MATCH.replaySeconds * REPLAY_FPS));
  world.replay = { frames, index: 0 };
  world.replayTimer = 0;
  pushSound(world, 'goal');
  pushSound(world, 'whistle');
  addCommentary(world, 'goal');
}

function recordReplayFrame(world) {
  const frame = {
    ball: { x: world.ball.x, y: world.ball.y, z: world.ball.z },
    players: world.players.map((p) => ({ x: p.x, y: p.y, team: p.team, role: p.role, number: p.number })),
    score: { ...world.score },
  };
  world.replayFrames.push(frame);
  if (world.replayFrames.length > REPLAY_MAX_FRAMES) world.replayFrames.shift();
}

function pickControlled(world) {
  const ball = world.ball;
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.team !== 'home' || p.role === 'goalkeeper') continue;
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  if (best !== null) {
    const current = world.players[world.controlledIndex];
    const currentDist = current ? distance(current.x, current.y, ball.x, ball.y) : Infinity;
    if (best !== world.controlledIndex && (bestDist < currentDist - 20 || currentDist > 320)) {
      world.controlledIndex = best;
    }
  }
}

export function updateWorld(world, input, dt) {
  if (world.phase === 'paused' || world.phase === 'halftime' || world.phase === 'fulltime' || world.phase === 'select' || world.phase === 'title') {
    return;
  }
  if (world.phase === 'goal') {
    world.phaseTimer -= dt;
    world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.3);
    world.goalFlash = Math.max(0, world.goalFlash - dt * 0.8);
    if (world.phaseTimer <= 0) {
      world.phase = 'replay';
      world.replayTimer = 0;
      if (world.replay) world.replay.index = 0;
    }
    return;
  }
  if (world.phase === 'replay') {
    world.replayTimer += dt;
    if (world.replay && world.replay.frames.length > 0) {
      world.replay.index = Math.min(
        world.replay.frames.length - 1,
        Math.floor(world.replayTimer * REPLAY_FPS),
      );
    }
    const total = world.replay ? world.replay.frames.length / REPLAY_FPS : 0;
    if (world.replayTimer >= Math.max(total, 1.2)) {
      const conceding = otherSide(world.lastScorer ? world.lastScorer.team : 'home');
      resetKickoff(world, conceding);
    }
    return;
  }
  if (world.phase !== 'play') return;

  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    if (world.half === 1) {
      world.phase = 'halftime';
      addCommentary(world, 'halftime');
      pushSound(world, 'whistle');
    } else {
      world.phase = 'fulltime';
      addCommentary(world, 'fulltime');
      pushSound(world, 'fulltime');
    }
    return;
  }

  // Possession clock.
  if (world.ball.owner) {
    world.stats.possession[world.ball.owner.team] += dt;
  }

  // Controlled player switching.
  world.switchTimer -= dt;
  if (world.switchTimer <= 0) {
    pickControlled(world);
    world.switchTimer = 0.4;
  }

  // Move everyone.
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (i === world.controlledIndex) {
      updateControlled(world, input, dt);
    } else {
      updateAIPlayer(world, p, dt);
    }
  }

  updateTackles(world, dt);
  updateBallPhysics(world, dt);
  updateBallPickup(world);

  const goalTeam = checkGoal(world);
  if (goalTeam) {
    onGoal(world, goalTeam);
    return;
  }
  if (checkOutOfBounds(world)) {
    restartFromOut(world);
  }

  // Replay recording (10 frames a second).
  world.replayAcc = (world.replayAcc || 0) + dt;
  if (world.replayAcc >= 1 / REPLAY_FPS) {
    world.replayAcc = 0;
    recordReplayFrame(world);
  }
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.12);
}
