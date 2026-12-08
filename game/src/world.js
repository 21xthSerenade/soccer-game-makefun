// Stadion Nusantara match engine: ball physics, dribbling, passing,
// shooting, tackling, goalkeeper saves, halves, kickoffs, restarts,
// commentary events, match stats and a replay buffer for goal replays.
// Pure logic: no DOM, no canvas, so the logic tests can import it in Node.

import { BALL, BENCH_NUMBERS, DIFFICULTY, FORMATION, MATCH, PITCH, PLAYER, SQUAD_NUMBERS, TEAMS, TEAM_BENCH, TEAM_SQUADS, COMMENTARY_LINES } from './config.js';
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
    goals: 0,
    tackles: 0,
    saves: 0,
    diveTimer: 0,
    diveDir: 1,
  };
}

// Team stat modifiers, computed once per match from TEAMS stats:
// speed scales movement, attack scales shot speed, defense shortens
// tackle recovery. All near 1.0 so no team is ever broken, just distinct.
function teamModifiers(team) {
  const s = team.stats;
  return {
    speed: 0.88 + s.speed * 0.0025,
    attack: 0.92 + s.attack * 0.0016,
    defense: 1.12 - s.defense * 0.0016,
  };
}

export function createWorld(seed, homeIndex, awayIndex, difficultyKey) {
  const rng = makeRandom(seed);
  const homeTeam = TEAMS[homeIndex];
  const awayTeam = TEAMS[awayIndex];
  const difficulty = DIFFICULTY[difficultyKey] || DIFFICULTY.pro;
  const world = {
    seed,
    rng,
    homeTeam,
    awayTeam,
    difficultyKey: difficultyKey || 'pro',
    difficulty,
    teamMods: {
      home: teamModifiers(homeTeam),
      away: teamModifiers(awayTeam),
    },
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
    crowdWave: 0,
    hitStop: 0,
    shotClock: 0,
    looseId: 0,
    blockedLooseId: -1,
    charging: null,
    stagedAim: null,
    setPiece: null,
    subs: [],
    switchTimer: 0,
    kickoffTeam: 'home',
    goalFlash: 0,
    netRipple: null,
  };
  for (let slot = 0; slot < MATCH.playersPerTeam; slot++) {
    const homeSpot = formationSpot(homeTeam, slot, 1);
    const homePlayer = makePlayer(homeTeam, 'home', slot, homeSpot, TEAM_SQUADS[homeTeam.id]);
    homePlayer.teamIndex = 0;
    world.players.push(homePlayer);
    const awaySpot = formationSpot(awayTeam, slot, 1);
    const awayPlayer = makePlayer(awayTeam, 'away', slot, awaySpot, TEAM_SQUADS[awayTeam.id]);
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
    p.diveTimer = 0;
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
  world.charging = null;
  world.setPiece = null;
  world.hitStop = 0;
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
  // Every loose ball is a new episode the keeper may react to once,
  // whether it came from a shot, a pass, or a tackle.
  world.looseId += 1;
}

// Shot with a power level from 0.3 (a quick tap) to 1.0 (a fully
// charged strike). Power scales shot speed and lift, and the shooter's
// team attack stat scales it a little further, so a Merapi striker
// genuinely hits it harder than a Cendrawasih one.
export function shootBall(world, player, targetX, targetY, power) {
  const ball = world.ball;
  const p = power === undefined ? 1 : clamp(power, 0.3, 1);
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const rise = dist > 140 ? BALL.shotRise * p : BALL.shotRise * 0.6 * p;
  const speed = BALL.shotSpeed * (0.6 + 0.4 * p) * world.teamMods[player.team].attack;
  looseBall(world, (dx / len) * speed, (dy / len) * speed, rise);
  world.stats.shots[player.team] += 1;
  world.lastTouch = player.team;
  world.shotClock = 1.2;
  pushSound(world, 'kick');
  pushSound(world, 'cheer');
  addCommentary(world, 'shot');
}

// Man of the Match: goals count most, then saves for a keeper, then
// tackles. Ties go to the first player found, which is deterministic.
export function manOfTheMatch(world) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of world.players) {
    const score = p.goals * 3 + p.saves * 1.5 + p.tackles * 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore > 0 ? best : null;
}

// Half-time substitutions: the two most tired outfield players on each
// side make way for fresh bench players. Runs once, the moment the
// half-time whistle blows, so the half-time screen can show the changes.
export function applySubstitutions(world) {
  for (const side of ['home', 'away']) {
    const tired = world.players
      .filter((p) => p.team === side && p.role !== 'goalkeeper')
      .sort((a, b) => a.stamina - b.stamina)
      .slice(0, 2);
    tired.forEach((p, i) => {
      const benchIndex = i;
      const bench = TEAM_BENCH[side === 'home' ? world.homeTeam.id : world.awayTeam.id];
      const [first, last] = bench[benchIndex];
      world.subs.push({
        team: side,
        out: p.name,
        outNumber: p.number,
        in: `${first} ${last}`,
        inNumber: BENCH_NUMBERS[benchIndex],
      });
      p.name = `${first} ${last}`;
      p.shortName = first;
      p.number = BENCH_NUMBERS[benchIndex];
      p.stamina = PLAYER.staminaMax;
      p.goals = 0;
      p.tackles = 0;
      p.saves = 0;
    });
  }
  if (world.subs.length > 0) addCommentary(world, 'sub');
}

// Set pieces: corners, goal kicks and free kicks. The ball is placed,
// the taker walks to the spot, play freezes for a beat with a banner,
// then the ball is given to the taker and play resumes.
export function startSetPiece(world, type, team, x, y) {
  const ball = world.ball;
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail = [];
  let kicker = null;
  let bestDist = Infinity;
  for (const p of world.players) {
    if (p.team !== team || p.role === 'goalkeeper') continue;
    const d = distance(p.x, p.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      kicker = p;
    }
  }
  if (!kicker) return;
  // Walk the taker to the spot: just inside the field for a corner,
  // right on the ball for a free kick, beside it for a goal kick.
  const cx = (PITCH.left + PITCH.right) / 2;
  if (type === 'corner') {
    kicker.x = x + (cx - x > 0 ? 26 : -26);
    kicker.y = y + (300 - y > 0 ? 22 : -22);
  } else if (type === 'freekick') {
    kicker.x = x - (team === 'home' ? 18 : -18);
    kicker.y = y;
  } else {
    kicker.x = x;
    kicker.y = y + 14;
  }
  kicker.vx = 0;
  kicker.vy = 0;
  world.setPiece = { type, team, x, y, timer: type === 'corner' ? 1.4 : 1.2, kicker };
  world.phase = 'setpiece';
  world.charging = null;
  if (type === 'corner') addCommentary(world, 'corner');
  else if (type === 'freekick') {
    addCommentary(world, 'freekick');
    pushSound(world, 'whistle');
  } else addCommentary(world, 'goalkick');
}

function completeSetPiece(world) {
  const sp = world.setPiece;
  if (!sp) return;
  giveBallTo(world, sp.kicker);
  world.setPiece = null;
  world.phase = 'play';
}

// The ball has crossed a goal line without scoring. If the defending
// team touched it last, the attackers get a corner; otherwise the
// defenders restart with a goal kick.
function handleGoalLineExit(world) {
  const ball = world.ball;
  const cx = (PITCH.left + PITCH.right) / 2;
  const cy = (PITCH.top + PITCH.bottom) / 2;
  const end = ball.x < cx ? 'left' : 'right';
  const homeDir = world.half === 1 ? world.homeTeam.attackDirection : -world.homeTeam.attackDirection;
  const attackers = (end === 'left') === (homeDir === -1) ? 'home' : 'away';
  const defenders = otherSide(attackers);
  if (world.lastTouch === defenders) {
    const cornerY = ball.y > cy ? PITCH.bottom : PITCH.top;
    const cornerX = end === 'left' ? PITCH.left : PITCH.right;
    startSetPiece(world, 'corner', attackers, cornerX, cornerY);
  } else {
    const goalX = end === 'left' ? PITCH.left + 70 : PITCH.right - 70;
    startSetPiece(world, 'goalkick', defenders, goalX, cy);
  }
}

export function passBall(world, player, targetX, targetY) {
  const ball = world.ball;
  const team = player.teamIndex === 0 ? world.homeTeam : world.awayTeam;
  const dir = world.half === 1 ? team.attackDirection : -team.attackDirection;
  const goalX = dir === 1 ? PITCH.right : PITCH.left;
  let best = null;
  let bestScore = -Infinity;
  let nearest = null;
  let nearestDist = Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate === player) continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = mate;
    }
    // Never thread a pass to a teammate standing on the goal line:
    // the ball would sail past them and into the net.
    if (Math.abs(goalX - mate.x) < 150) continue;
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
  // No forward option: keep it simple and safe with the nearest
  // teammate instead of turning the pass into a shot at the keeper.
  const receiver = best || nearest;
  if (!receiver) {
    shootBall(world, player, targetX, targetY);
    return;
  }
  const leadX = receiver.x + receiver.vx * 0.25;
  const leadY = receiver.y + receiver.vy * 0.25;
  const dx = leadX - player.x;
  const dy = leadY - player.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  // Pass speed scales with distance so the ball arrives at a speed the
  // receiver can trap, instead of flying past them into the goal.
  const passSpeed = clamp(len * 1.8, 200, BALL.passSpeed);
  looseBall(world, (dx / len) * passSpeed, (dy / len) * passSpeed, 0);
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
  const mods = world.teamMods[player.team];
  const speedScale = (input.sprint && player.stamina > 5 ? PLAYER.sprintSpeed / PLAYER.walkSpeed : 1) * mods.speed;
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
    // Hold the mouse to charge a shot, release to strike. The power
    // meter fills over 0.7 seconds; a quick tap still gets a solid hit.
    if (input.consumePress && input.consumePress('shootPressed')) {
      if (input.hasMouse) {
        world.charging = {
          power: 0.55,
          aimX: input.aimX,
          aimY: input.aimY,
        };
      } else {
        shootBall(world, player, player.x + player.facing * 300, player.y, 1);
      }
    }
    if (world.charging) {
      if (input.mouseDown) {
        world.charging.power = Math.min(1, world.charging.power + dt / 0.7);
        world.charging.aimX = input.hasMouse ? input.aimX : player.x + player.facing * 300;
        world.charging.aimY = input.hasMouse ? input.aimY : player.y;
      } else {
        const c = world.charging;
        world.charging = null;
        shootBall(world, player, c.aimX, c.aimY, c.power);
      }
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
  // Opponents scale with the chosen difficulty; the human side and its
  // AI teammates always play at the Pro baseline. Team speed stats
  // scale everyone a little.
  const isOpponent = player.team === 'away';
  const diff = isOpponent ? world.difficulty : DIFFICULTY.pro;
  const mods = world.teamMods[player.team];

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
      // The keeper throws himself at it: a dive the camera can see.
      if (player.diveTimer <= 0) {
        player.diveTimer = 0.55;
        player.diveDir = ball.y >= player.y ? 1 : -1;
      }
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
      if (goalDist < 175 && world.rng.chance(0.35)) {
        // Aim between the centre and a post: better tiers pick their
        // spot (hard to save), weaker tiers shoot straighter at the
        // keeper and spray more. Aim 30 inside the post so the ball
        // does not just hit the woodwork.
        const postY = world.rng.next() < 0.5
          ? PITCH.goalMouthTop + 30
          : PITCH.goalMouthBottom - 30;
        const centreY = (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2;
        const aimBase = centreY + (postY - centreY) * diff.placement;
        const aimY = aimBase + world.rng.range(-25, 25) * diff.aiAimError;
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
  // Team speed stats scale everyone; difficulty scales the opponent
  // further, and the keeper's reactions scale with it too.
  speedScale *= mods.speed;
  if (player.role === 'goalkeeper') speedScale *= diff.gkSpeed;
  else if (isOpponent) speedScale *= diff.aiSpeed;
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
      p.tackleCooldown = PLAYER.tackleCooldown * world.teamMods[p.team].defense;
      p.tackles += 1;
      world.stats.tackles[p.team] += 1;
      // A mistimed challenge is a foul: the referee blows, the ball
      // stops, and the fouled team gets a free kick from the spot.
      if (world.rng.chance(0.22)) {
        startSetPiece(world, 'freekick', owner.team, owner.x, owner.y);
        return;
      }
      const angle = Math.atan2(owner.y - p.y, owner.x - p.x) + world.rng.range(-0.6, 0.6);
      looseBall(world, Math.cos(angle) * 260, Math.sin(angle) * 260, 0);
      pushSound(world, 'tackle');
      if (world.rng.chance(0.4)) addCommentary(world, 'tackle');
      return;
    }
  }
}

function updateKeeperBlocks(world) {
  const ball = world.ball;
  if (ball.owner) return;
  if (world.blockedLooseId === world.looseId) return;
  const speed = ballSpeed(ball);
  if (speed < 200) return;
  for (const gk of world.players) {
    if (gk.role !== 'goalkeeper') continue;
    const team = gk.teamIndex === 0 ? world.homeTeam : world.awayTeam;
    const dir = world.half === 1 ? team.attackDirection : -team.attackDirection;
    const goalX = dir === 1 ? PITCH.left : PITCH.right;
    const towardGoal = dir === 1 ? ball.vx < 0 : ball.vx > 0;
    if (!towardGoal) continue;
    if (Math.abs(ball.x - goalX) > 70) continue;
    if (ball.y < PITCH.goalMouthTop - 25 || ball.y > PITCH.goalMouthBottom + 25) continue;
    if (Math.abs(gk.y - ball.y) > 80) continue;
    // One attempt per loose ball: the keeper commits to the dive.
    world.blockedLooseId = world.looseId;
    const goalDist = distance(ball.x, ball.y, goalX, (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2);
    const gkFactor = gk.team === 'away' ? world.difficulty.gkSpeed : 1.0;
    // Placement beats the keeper: a shot tucked near the post is far
    // harder to save than one straight at him. Speed and distance
    // decide how much time he has to react.
    const placement = Math.abs(ball.y - (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2);
    let p = 1.05 - 0.005 * placement - 0.0012 * (speed - 300) + 0.0008 * goalDist;
    p = clamp(p, 0.15, 0.95) * gkFactor;
    p = clamp(p, 0.1, 0.95);
    gk.diveTimer = 0.55;
    gk.diveDir = ball.y >= gk.y ? 1 : -1;
    if (world.rng.chance(p)) {
      // Parried away from the goal.
      const away = dir === 1 ? 1 : -1;
      ball.vx = away * Math.abs(ball.vx) * 0.5;
      ball.vy += world.rng.range(-140, 140);
      ball.vz = 130;
      gk.saves += 1;
      world.stats.saves[gk.team] += 1;
      pushSound(world, 'save');
      addCommentary(world, 'save');
    }
    return;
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
      best.saves += 1;
      world.stats.saves[best.team] += 1;
      // A save off a live shot is a big moment: the keeper dives.
      if (world.shotClock > 0) {
        best.diveTimer = 0.55;
        best.diveDir = world.ball.y >= best.y ? 1 : -1;
      }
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
    // No side walls: a ball that crosses a goal line is out of play and
    // becomes a corner or a goal kick (checked below), exactly like real
    // football. Inside the goal mouth below the bar it is a goal instead.
    // Top and bottom walls always bounce.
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
  const outLeft = ball.x < PITCH.left - 4;
  const outRight = ball.x > PITCH.right + 4;
  if ((outLeft || outRight) && !(inMouth && !overBar)) return true;
  if (overBar && (ball.x < PITCH.left || ball.x > PITCH.right)) return true;
  return false;
}

function onGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  const scorer = world.ball.owner;
  world.lastScorer = scorer && scorer.team === scoringTeam
    ? scorer
    : world.players.find((p) => p.team === scoringTeam && p.role === 'forward');
  if (world.lastScorer) world.lastScorer.goals += 1;
  world.phase = 'goal';
  world.phaseTimer = MATCH.goalCelebrationSeconds;
  world.crowdExcite = 1;
  world.crowdWave = 1;
  world.hitStop = 0.16;
  world.goalFlash = 1;
  // The net bulges where the ball hit it, then settles: the ripple
  // is strongest on the goal that was just scored in.
  world.netRipple = { side: scoringTeam === 'home' ? 1 : 0, t: 1 };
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
  // Screenshot staging freezes the action so a staged frame stays put.
  if (world.demoFreeze) return;
  if (world.phase === 'paused' || world.phase === 'halftime' || world.phase === 'fulltime' || world.phase === 'select' || world.phase === 'title') {
    return;
  }
  if (world.phase === 'setpiece') {
    const sp = world.setPiece;
    if (sp) {
      sp.timer -= dt;
      if (sp.timer <= 0) completeSetPiece(world);
    } else {
      world.phase = 'play';
    }
    return;
  }
  if (world.phase === 'goal') {
    // Hit-stop: freeze the celebration for a beat so the goal lands.
    if (world.hitStop > 0) {
      world.hitStop -= dt;
      return;
    }
    world.phaseTimer -= dt;
    world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.3);
    world.crowdWave = Math.max(0, world.crowdWave - dt * 0.25);
    world.goalFlash = Math.max(0, world.goalFlash - dt * 0.8);
    if (world.netRipple) {
      world.netRipple.t -= dt * 0.9;
      if (world.netRipple.t <= 0) world.netRipple = null;
    }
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
      applySubstitutions(world);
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

  // Per-frame timers: keeper dives, the crowd wave and the live-shot
  // window all decay while play runs.
  for (const p of world.players) {
    p.diveTimer = Math.max(0, p.diveTimer - dt);
  }
  world.crowdWave = Math.max(0, world.crowdWave - dt * 0.25);
  world.shotClock = Math.max(0, world.shotClock - dt);
  if (world.netRipple) {
    world.netRipple.t -= dt * 0.9;
    if (world.netRipple.t <= 0) world.netRipple = null;
  }

  // A charge dies if the shooter loses the ball mid-charge.
  if (world.charging && world.ball.owner !== world.players[world.controlledIndex]) {
    world.charging = null;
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
  updateKeeperBlocks(world);
  updateBallPickup(world);

  const goalTeam = checkGoal(world);
  if (goalTeam) {
    onGoal(world, goalTeam);
    return;
  }
  if (checkOutOfBounds(world)) {
    handleGoalLineExit(world);
  }

  // Replay recording (10 frames a second).
  world.replayAcc = (world.replayAcc || 0) + dt;
  if (world.replayAcc >= 1 / REPLAY_FPS) {
    world.replayAcc = 0;
    recordReplayFrame(world);
  }
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.12);
}
