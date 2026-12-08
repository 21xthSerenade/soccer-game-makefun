// Screenshot staging and the demo autopilot.
// stageScene puts the world into a fixed, readable state for one named shot
// so the screenshots are deterministic renders of the real game.
// autopilot drives the human side hands-free so a live action shot can be
// captured while the match plays itself.

import { MATCH, PITCH } from './config.js';
import { passBall, shootBall, startMatch } from './world.js';

function setPositions(world, spots) {
  for (const [index, x, y] of spots) {
    const p = world.players[index];
    if (!p) continue;
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
  }
}

export function stageScene(world, name) {
  const cx = (PITCH.left + PITCH.right) / 2;
  const cy = (PITCH.top + PITCH.bottom) / 2;
  if (name === 'title') {
    world.phase = 'title';
    return;
  }
  if (name === 'goal') {
    startMatch(world);
    world.score.home = 2;
    world.score.away = 0;
    world.clock = 47;
    world.half = 2;
    const scorer = world.players.find((p) => p.team === 'home' && p.role === 'forward');
    world.lastScorer = scorer;
    world.phase = 'goal';
    world.phaseTimer = MATCH.goalCelebrationSeconds;
    world.crowdExcite = 1;
    world.crowdWave = 1;
    world.goalFlash = 1;
    // The ball is in the right-hand net, so the net is still bulging.
    world.netRipple = { side: 1, t: 0.85 };
    setPositions(world, [
      [0, 60, 300], [1, 900, 300], [2, 280, 150], [3, 760, 160], [4, 280, 300], [5, 760, 300],
      [6, 280, 450], [7, 760, 450], [8, 430, 220], [9, 640, 200], [10, 480, 380], [11, 560, 420],
      [12, 520, 180], [13, 520, 240], [14, 560, 300], [15, 600, 360], [16, 760, 260], [17, 420, 260],
      [18, 820, 330], [19, 360, 340], [20, 700, 420], [21, 440, 180],
    ]);
    world.ball.x = 990;
    world.ball.y = 300;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.trail = [{ x: 760, y: 300 }, { x: 830, y: 300 }, { x: 890, y: 300 }, { x: 940, y: 300 }];
    return;
  }
  if (name === 'end') {
    startMatch(world);
    world.score.home = 3;
    world.score.away = 1;
    world.clock = 0;
    world.half = 2;
    world.phase = 'fulltime';
    // A match that was actually played: realistic final stats.
    world.stats.shots = { home: 9, away: 6 };
    world.stats.saves = { home: 3, away: 5 };
    world.stats.tackles = { home: 7, away: 8 };
    world.stats.possession = { home: 68, away: 52 };
    // Give the players real numbers too, so the Man of the Match
    // award has someone to honour: a hat-trick for the centre forward.
    world.players[18].goals = 3;
    world.players[0].saves = 3;
    world.players[1].saves = 5;
    world.players[8].tackles = 4;
    world.players[9].tackles = 5;
    setPositions(world, [
      [0, 60, 300], [1, 900, 300], [2, 280, 150], [3, 760, 160], [4, 280, 300], [5, 760, 300],
      [6, 280, 450], [7, 760, 450], [8, 430, 220], [9, 640, 200], [10, 480, 380], [11, 560, 420],
      [12, 520, 180], [13, 520, 240], [14, 560, 300], [15, 600, 360], [16, 760, 260], [17, 420, 260],
      [18, 820, 330], [19, 360, 340], [20, 700, 420], [21, 440, 180],
    ]);
    world.ball.x = cx;
    world.ball.y = cy;
    return;
  }
  // 'play': mid-match action, Garuda on the attack. The centre forward
  // has the ball in the box, charging a shot, so the power meter and
  // aim line show in the action screenshot. The frame is frozen so the
  // staged moment stays exactly as set.
  startMatch(world);
  world.score.home = 1;
  world.score.away = 0;
  world.clock = 72;
  world.half = 2;
  setPositions(world, [
    [0, 60, 300], [1, 900, 300], [2, 280, 150], [3, 840, 140], [4, 280, 300], [5, 820, 420],
    [6, 280, 450], [7, 760, 450], [8, 430, 220], [9, 600, 160], [10, 470, 400], [11, 560, 420],
    [12, 520, 180], [13, 520, 240], [14, 600, 310], [15, 560, 420], [16, 700, 240], [17, 500, 200],
    [18, 700, 280], [19, 360, 340], [20, 680, 420], [21, 440, 180],
  ]);
  const striker = world.players[18];
  world.ball.owner = striker;
  striker.hasBall = true;
  world.ball.x = striker.x + 16;
  world.ball.y = striker.y + 8;
  world.ball.trail = [{ x: 620, y: 300 }, { x: 650, y: 295 }, { x: 680, y: 288 }];
  world.controlledIndex = 18;
  world.stagedAim = { power: 0.72, aimX: PITCH.right, aimY: 300 };
  world.crowdExcite = 0.5;
  world.demoFreeze = true;
  world.phase = 'play';
}

// Hands-free driver for the human side: chase the ball, pass or shoot.
// Used by the screenshot tool to capture live action and by the title demo.
export function autopilot(world, input, dt) {
  const controlled = world.players[world.controlledIndex];
  if (!controlled || world.phase !== 'play') return;
  const ball = world.ball;
  const goalX = world.half === 1 ? PITCH.right : PITCH.left;
  const goalY = (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2;
  if (controlled.hasBall) {
    const goalDist = Math.hypot(goalX - controlled.x, goalY - controlled.y);
    if (goalDist < 210) {
      shootBall(world, controlled, goalX, goalY + (world.rng.next() - 0.5) * 60);
      return;
    }
    const nearestOpp = world.players
      .filter((p) => p.team !== controlled.team)
      .reduce((best, p) => {
        const d = Math.hypot(p.x - controlled.x, p.y - controlled.y);
        const bd = Math.hypot(best.x - controlled.x, best.y - controlled.y);
        return d < bd ? p : best;
      });
    const oppDist = Math.hypot(nearestOpp.x - controlled.x, nearestOpp.y - controlled.y);
    if (oppDist < 40) {
      passBall(world, controlled, goalX, goalY);
      return;
    }
    input.moveX = goalX > controlled.x ? 1 : -1;
    input.moveY = Math.abs(goalY - controlled.y) > 24 ? (goalY > controlled.y ? 1 : -1) : 0;
    input.sprint = true;
    return;
  }
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const len = Math.hypot(dx, dy) || 1;
  input.moveX = dx / len;
  input.moveY = dy / len;
  input.sprint = len > 140;
}

export function stageNames() {
  return ['title', 'play', 'goal', 'end'];
}
