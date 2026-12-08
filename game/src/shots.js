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
    world.goalFlash = 1;
    setPositions(world, [
      [0, 100, 300], [1, 860, 300], [2, 300, 190], [3, 720, 180], [4, 320, 420], [5, 700, 430],
      [6, 480, 260], [7, 580, 300], [8, 640, 330], [9, 480, 380],
      [10, 780, 240], [11, 660, 440], [12, 700, 300], [13, 420, 200],
    ]);
    world.ball.x = 945;
    world.ball.y = 300;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.trail = [{ x: 720, y: 300 }, { x: 800, y: 300 }, { x: 870, y: 300 }, { x: 920, y: 300 }];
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
    setPositions(world, [
      [0, 100, 300], [1, 860, 300], [2, 300, 190], [3, 720, 180], [4, 320, 420], [5, 700, 430],
      [6, 480, 260], [7, 580, 300], [8, 640, 330], [9, 480, 380],
      [10, 780, 240], [11, 660, 440], [12, 700, 300], [13, 420, 200],
    ]);
    world.ball.x = cx;
    world.ball.y = cy;
    return;
  }
  // 'play': mid-match action, Garuda on the attack, ball travelling.
  startMatch(world);
  world.score.home = 1;
  world.score.away = 0;
  world.clock = 72;
  world.half = 2;
  setPositions(world, [
    [0, 100, 300], [1, 860, 300], [2, 330, 170], [3, 720, 200], [4, 340, 430], [5, 700, 410],
    [6, 500, 300], [7, 580, 280], [8, 660, 350], [9, 620, 380],
    [10, 740, 260], [11, 680, 440], [12, 560, 340], [13, 400, 220],
  ]);
  world.ball.owner = null;
  world.ball.x = 580;
  world.ball.y = 290;
  world.ball.z = 0;
  world.ball.vx = 300;
  world.ball.vy = -40;
  world.ball.trail = [{ x: 490, y: 300 }, { x: 520, y: 297 }, { x: 550, y: 293 }, { x: 580, y: 290 }];
  world.controlledIndex = 6;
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
