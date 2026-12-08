// Stadion Nusantara presentation: pitch, crowd, TV scoreboard bug,
// commentary ticker, goal celebration, replay, team select and screens.
// Draws the world state onto a 2D canvas. All art is code-drawn.

import { PITCH, TEAMS, VIEW } from './config.js';
import { clamp } from './random.js';

const CROWD_COLORS = ['#e8e8e8', '#f2c200', '#d7263d', '#1d5fd6', '#0e9e6e', '#ff7a1a', '#e86a17', '#ffffff'];
const CONFETTI_COLORS = ['#f2c200', '#d7263d', '#1d5fd6', '#0e9e6e', '#ff7a1a', '#ffffff'];

const confetti = [];
let confettiSeed = 0;

export function spawnGoalConfetti(x, y) {
  confettiSeed += 1;
  for (let i = 0; i < 160; i++) {
    const angle = (i / 160) * Math.PI * 2 + confettiSeed;
    const speed = 60 + ((i * 37) % 220);
    confetti.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120,
      size: 3 + (i % 4),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      life: 1.6 + ((i % 10) / 10),
      rot: (i * 0.7) % Math.PI,
      vr: ((i % 5) - 2) * 3,
    });
  }
}

function crowdDot(index, t, excite) {
  const hash = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  const frac = hash - Math.floor(hash);
  const x = 20 + frac * (VIEW.width - 40);
  const band = index % 2 === 0 ? 0 : 1;
  const y = band === 0 ? 14 + (index % 5) * 9 : VIEW.height - 14 - (index % 5) * 9;
  const jump = excite > 0.05 ? Math.abs(Math.sin(t * 9 + index * 1.7)) * 10 * excite : Math.abs(Math.sin(t * 1.3 + index)) * 1.5;
  return { x, y: y - jump, color: CROWD_COLORS[index % CROWD_COLORS.length] };
}

function drawCrowd(ctx, t, excite) {
  ctx.fillStyle = '#101c2e';
  ctx.fillRect(0, 0, VIEW.width, 58);
  ctx.fillRect(0, VIEW.height - 58, VIEW.width, 58);
  for (let i = 0; i < 260; i++) {
    const d = crowdDot(i, t, excite);
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 56, VIEW.width, 2);
  ctx.fillRect(0, VIEW.height - 58, VIEW.width, 2);
}

function drawPitch(ctx) {
  const { left, top, right, bottom } = PITCH;
  const w = right - left;
  const h = bottom - top;
  // Mow stripes.
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3c';
    ctx.fillRect(left + (i * w) / 8, top, w / 8, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(left, top, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo((left + right) / 2, top);
  ctx.lineTo((left + right) / 2, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc((left + right) / 2, (top + bottom) / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc((left + right) / 2, (top + bottom) / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? left : right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 120), top + 92, 120, h - 184);
    ctx.strokeRect(Math.min(x0, x0 + dir * 48), top + 168, 48, h - 336);
    ctx.beginPath();
    ctx.arc(x0 + dir * 84, (top + bottom) / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [top, bottom]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Goals: white posts and net.
  for (const side of [0, 1]) {
    const gx = side === 0 ? left : right;
    const dir = side === 0 ? -1 : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, gx + dir * PITCH.goalDepth), PITCH.goalMouthTop, PITCH.goalDepth, PITCH.goalMouthBottom - PITCH.goalMouthTop);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(Math.min(gx, gx + dir * PITCH.goalDepth), PITCH.goalMouthTop, PITCH.goalDepth, PITCH.goalMouthBottom - PITCH.goalMouthTop);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx, PITCH.goalMouthTop, 5, 0, Math.PI * 2);
    ctx.arc(gx, PITCH.goalMouthBottom, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = PITCH.lineWidth;
  }
}

function drawBall(ctx, ball) {
  const shadowScale = 1 - Math.min(ball.z / 120, 0.55);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 5, 8 * shadowScale + 2, 3.5 * shadowScale + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pass trail.
  if (ball.trail && ball.trail.length > 2) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ball.trail[0].x, ball.trail[0].y);
    for (const p of ball.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  const by = ball.y - ball.z * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, by, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(ball.x - 2, by - 1, 1.8, 0, Math.PI * 2);
  ctx.arc(ball.x + 2.5, by + 2, 1.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, p, team, controlled, now) {
  const shirt = p.role === 'goalkeeper' ? team.keeperShirt : team.shirt;
  if (controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 30);
    ctx.lineTo(p.x - 6, p.y - 40);
    ctx.lineTo(p.x + 6, p.y - 40);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 10, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shirt;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  // Stamina bar under the controlled player.
  if (controlled) {
    const w = 30;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y + 20, w, 5);
    ctx.fillStyle = p.stamina > 30 ? '#37d67a' : '#ffb020';
    ctx.fillRect(p.x - w / 2, p.y + 20, (w * p.stamina) / 100, 5);
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    const label = `${p.shortName} ${p.number}`;
    ctx.strokeText(label, p.x, p.y - 46);
    ctx.fillText(label, p.x, p.y - 46);
  }
  void now;
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function drawTvBug(ctx, world) {
  const home = world.homeTeam;
  const away = world.awayTeam;
  const x = 14;
  const y = 12;
  const w = 250;
  const h = 34;
  ctx.fillStyle = 'rgba(8,16,32,0.88)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = home.shirt;
  roundRect(ctx, x, y, 4, h, 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${home.short}  ${world.score.home} - ${world.score.away}  ${away.short}`, x + 12, y + h / 2 + 0.5);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  const halfLabel = world.half === 1 ? '1ST' : '2ND';
  ctx.fillText(`${formatClock(world.clock)}  ${halfLabel}`, x + w - 10, y + h / 2 + 0.5);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTicker(ctx, world, now) {
  const barY = VIEW.height - 26;
  ctx.fillStyle = 'rgba(5,10,20,0.92)';
  ctx.fillRect(0, barY, VIEW.width, 26);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(0, barY, 4, 26);
  const latest = world.commentary.length > 0
    ? world.commentary[world.commentary.length - 1].text
    : 'Welcome to Stadion Nusantara — Garuda versus Komodo under the lights.';
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(latest, 14, barY + 13);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('STADION NUSANTARA', VIEW.width - 12, barY + 13);
}

function drawGoalBanner(ctx, world, now) {
  const scorer = world.lastScorer;
  const team = scorer ? (scorer.team === 'home' ? world.homeTeam : world.awayTeam) : world.homeTeam;
  ctx.save();
  ctx.globalAlpha = clamp(world.goalFlash, 0, 1) * 0.25;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const pulse = 1 + Math.sin(now * 6) * 0.04;
  ctx.save();
  ctx.translate(VIEW.width / 2, 210);
  ctx.scale(pulse, pulse);
  ctx.font = 'bold 84px sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText('GOOOL!', 0, 0);
  ctx.fillStyle = team.shirt;
  ctx.fillText('GOOOL!', 0, 0);
  ctx.restore();
  if (scorer) {
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(`${scorer.name}  •  ${scorer.number}`, VIEW.width / 2, 268);
    ctx.fillText(`${scorer.name}  •  ${scorer.number}`, VIEW.width / 2, 268);
  }
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${world.homeTeam.name} ${world.score.home} - ${world.score.away} ${world.awayTeam.name}`, VIEW.width / 2, 300);
}

function drawReplayBug(ctx) {
  ctx.fillStyle = 'rgba(8,16,32,0.88)';
  roundRect(ctx, VIEW.width - 132, 12, 118, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(VIEW.width - 116, 27, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('REPLAY', VIEW.width - 104, 27.5);
}

function drawConfetti(ctx, dt) {
  for (let i = confetti.length - 1; i >= 0; i--) {
    const c = confetti[i];
    c.life -= dt;
    if (c.life <= 0) {
      confetti.splice(i, 1);
      continue;
    }
    c.vy += 260 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawMatchScene(ctx, world, now, dt, replayFrame, hideTags) {
  const players = replayFrame ? replayFrame.players : world.players;
  const ball = replayFrame ? replayFrame.ball : world.ball;
  const score = replayFrame ? replayFrame.score : world.score;
  drawCrowd(ctx, now, world.crowdExcite);
  drawPitch(ctx);
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const team = p.team === 'home' ? world.homeTeam : world.awayTeam;
    const isControlled = !hideTags && !replayFrame && i === world.controlledIndex;
    const full = replayFrame ? p : world.players[i];
    drawPlayer(ctx, full, team, isControlled, now);
  }
  // Ball drawn last so it reads on top of the players.
  if (!replayFrame) {
    drawBall(ctx, world.ball);
  } else {
    drawBall(ctx, { ...ball, trail: [] });
  }
  drawTvBug(ctx, { ...world, score });
  drawTicker(ctx, world, now);
  void dt;
}

function drawTitle(ctx, world, now) {
  drawCrowd(ctx, now, 0.25);
  drawPitch(ctx);
  ctx.fillStyle = 'rgba(5,10,20,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('MAKE.FUN  •  STADION NUSANTARA', VIEW.width / 2, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('GARUDA SOCCER', VIEW.width / 2, 168);
  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#dfe8ff';
  ctx.fillText(`${world.homeTeam.name}  vs  ${world.awayTeam.name}`, VIEW.width / 2, 214);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#ffffff';
  const lines = [
    'Move: WASD or Arrow Keys   •   Sprint: Shift (uses stamina)',
    'Shoot: click toward the cursor   •   Pass: Space',
    'Pause: P   •   Restart: R   •   Mute: M   •   First to lead when the clock ends wins',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 268 + i * 26));
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Click or press Enter to kick off', VIEW.width / 2, 380);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#9fb2d8';
  ctx.fillText('2 halves of 60 seconds  •  Goals, replays, commentary and a roaring crowd', VIEW.width / 2, 430);
}

function drawTeamSelect(ctx, view, now) {
  drawCrowd(ctx, now, 0.15);
  ctx.fillStyle = 'rgba(5,10,20,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('SELECT YOUR TEAMS', VIEW.width / 2, 66);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('GARUDA SOCCER', VIEW.width / 2, 110);
  drawTeamRow(ctx, view, 0, 168, 'YOUR TEAM');
  drawTeamRow(ctx, view, 1, 330, 'OPPONENT');
  const blink = Math.sin(now * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('Click a team, then press Enter or KICK OFF', VIEW.width / 2, 512);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  roundRect(ctx, VIEW.width / 2 - 90, 528, 180, 42, 8);
  ctx.fillStyle = '#d7263d';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('KICK OFF', VIEW.width / 2, 550);
}

function drawTeamRow(ctx, view, row, y, label) {
  ctx.fillStyle = '#9fb2d8';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, 60, y - 8);
  const cardW = 196;
  const cardH = 118;
  const gap = 12;
  const startX = 60;
  for (let i = 0; i < TEAMS.length; i++) {
    const team = TEAMS[i];
    const x = startX + i * (cardW + gap);
    const selected = (row === 0 ? view.selectedHome : view.selectedAway) === i;
    const activeRow = view.selectRow === row;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.16)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, x, y, cardW, cardH, 10);
    ctx.fill();
    ctx.lineWidth = selected ? 3 : 1;
    ctx.strokeStyle = selected ? '#ffd23e' : 'rgba(255,255,255,0.25)';
    ctx.stroke();
    // Shirt swatch.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(x + cardW / 2, y + 34, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(team.short, x + cardW / 2, y + 34.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(team.name, x + cardW / 2, y + 76);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#9fb2d8';
    ctx.fillText(activeRow && selected ? '▼ selected' : '', x + cardW / 2, y + 98);
  }
}

function drawHalfTime(ctx, world) {
  ctx.fillStyle = 'rgba(5,10,20,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('STADION NUSANTARA', VIEW.width / 2, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('HALF-TIME', VIEW.width / 2, 178);
  drawScoreLine(ctx, world, 240);
  drawStatsBlock(ctx, world, 300);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('Press Enter for the second half — teams swap ends', VIEW.width / 2, 420);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(5,10,20,0.86)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const winner = world.score.home > world.score.away ? world.homeTeam : world.score.away > world.score.home ? world.awayTeam : null;
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('STADION NUSANTARA', VIEW.width / 2, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, 164);
  drawScoreLine(ctx, world, 226);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = winner ? '#ffd23e' : '#ffffff';
  ctx.fillText(
    winner ? `${winner.name} WIN THE MATCH!` : 'A DRAW UNDER THE LIGHTS!',
    VIEW.width / 2,
    272,
  );
  drawStatsBlock(ctx, world, 312);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('Press R to play again', VIEW.width / 2, 436);
}

function drawScoreLine(ctx, world, y) {
  ctx.font = 'bold 34px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${world.homeTeam.short}  ${world.score.home}  -  ${world.score.away}  ${world.awayTeam.short}`,
    VIEW.width / 2,
    y,
  );
}

function drawStatsBlock(ctx, world, y) {
  const homePoss = world.stats.possession.home;
  const awayPoss = world.stats.possession.away;
  const total = homePoss + awayPoss;
  const homePct = total > 0 ? Math.round((homePoss / total) * 100) : 50;
  const rows = [
    ['Shots', String(world.stats.shots.home), String(world.stats.shots.away)],
    ['Saves', String(world.stats.saves.home), String(world.stats.saves.away)],
    ['Tackles', String(world.stats.tackles.home), String(world.stats.tackles.away)],
    ['Possession', `${homePct}%`, `${100 - homePct}%`],
  ];
  ctx.font = '16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#dfe8ff';
  rows.forEach((row, i) => {
    const ry = y + i * 26;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(row[1], VIEW.width / 2 - 120, ry);
    ctx.fillStyle = '#9fb2d8';
    ctx.fillText(row[0], VIEW.width / 2, ry);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(row[2], VIEW.width / 2 + 120, ry);
  });
  ctx.fillStyle = '#9fb2d8';
  ctx.font = '13px sans-serif';
  ctx.fillText(`${world.homeTeam.short}          ${world.awayTeam.short}`, VIEW.width / 2, y - 24);
}

export function drawWorld(ctx, world, view, now, dt) {
  ctx.save();
  if (view.shake > 0.5) {
    const mag = view.shake;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  if (view.screen === 'select') {
    drawTeamSelect(ctx, view, now);
  } else if (view.screen === 'title') {
    drawTitle(ctx, world, now);
  } else if (view.screen === 'halftime') {
    drawMatchScene(ctx, world, now, dt, null, true);
    drawHalfTime(ctx, world);
  } else if (view.screen === 'fulltime') {
    drawMatchScene(ctx, world, now, dt, null, true);
    drawFullTime(ctx, world);
  } else if (view.screen === 'paused') {
    drawMatchScene(ctx, world, now, dt, null, true);
    ctx.fillStyle = 'rgba(5,10,20,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '16px sans-serif';
    ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 44);
  } else if (world.phase === 'replay' && world.replay && world.replay.frames.length > 0) {
    const frame = world.replay.frames[world.replay.index];
    drawMatchScene(ctx, world, now, dt, frame);
    drawReplayBug(ctx);
  } else {
    drawMatchScene(ctx, world, now, dt, null);
    if (world.phase === 'goal') {
      drawGoalBanner(ctx, world, now);
      drawConfetti(ctx, dt);
    }
  }
  ctx.restore();
}
