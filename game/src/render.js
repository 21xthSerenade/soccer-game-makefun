// Stadion Nusantara presentation: broadcast camera, pitch, crowd, TV
// scoreboard bug, commentary ticker, goal celebration, replay, team
// select and screens. Draws the world state onto a 2D canvas.
// All art is code-drawn. The camera is a Tele Broadcast style view:
// the far touchline is compressed toward the top of the frame, the near
// touchline runs along the bottom edge, and the stands fill the top band.
// The projection is render-time only: world.js never sees screen
// coordinates, and every gameplay number stays in world space.

import { PITCH, TEAMS, VIEW } from './config.js';
import { clamp } from './random.js';

const CROWD_COLORS = ['#e8e8e8', '#f2c200', '#d7263d', '#1d5fd6', '#0e9e6e', '#ff7a1a', '#e86a17', '#ffffff'];
const CONFETTI_COLORS = ['#f2c200', '#d7263d', '#1d5fd6', '#0e9e6e', '#ff7a1a', '#ffffff'];
const SKIN_TONES = ['#e8b98a', '#d9a06b', '#f0c297', '#c98d5a'];

const confetti = [];
let confettiSeed = 0;

// Broadcast camera: how world ground (x, y) maps to the screen.
// farY is the screen height of the far touchline, nearY the near one;
// the scale grows from the far side to the near side, so far players
// and the far goal read smaller, exactly like a TV broadcast.
// The taper is gentle on purpose: the far touchline is only a little
// shorter than the near one, and the pitch spans most of the frame
// height, so the long pitch reads long instead of squashed into a wedge.
// The scales are also what make the wider world pitch fit: the pitch is
// 1000 units wide in the world, and the near scale of 0.96 pulls its
// corners back inside the 960-pixel frame.
const CAM = {
  farY: 108,
  nearY: VIEW.height - 26,
  farScale: 0.80,
  nearScale: 0.96,
  depthPow: 1.0,
};

export function projectPoint(wx, wy) {
  const t = clamp((wy - PITCH.top) / (PITCH.bottom - PITCH.top), 0, 1);
  const s = CAM.farScale + (CAM.nearScale - CAM.farScale) * t;
  const x = VIEW.width / 2 + (wx - VIEW.width / 2) * s;
  const y = CAM.farY + (CAM.nearY - CAM.farY) * Math.pow(t, CAM.depthPow);
  return { x, y, s, t };
}

// Inverse of projectPoint: screen pixels back to world ground.
// Used for the mouse aim, so a click shoots toward the spot the
// player sees, not toward a top-down coordinate.
export function unprojectPoint(sx, sy) {
  const u = clamp((sy - CAM.farY) / (CAM.nearY - CAM.farY), 0, 1);
  const t = Math.pow(u, 1 / CAM.depthPow);
  const s = CAM.farScale + (CAM.nearScale - CAM.farScale) * t;
  const x = VIEW.width / 2 + (sx - VIEW.width / 2) / s;
  const y = PITCH.top + t * (PITCH.bottom - PITCH.top);
  return { x, y };
}

function quad(ctx, a, b, c, d) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
}

function seg(ctx, a, b) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function polyline(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
}

function circlePoints(cx, cy, r, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push(projectPoint(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  return pts;
}

function lerpPoint(a, b, f) {
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, s: a.s + (b.s - a.s) * f };
}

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
  const x = 12 + frac * (VIEW.width - 24);
  const row = index % 4;
  const y = 10 + row * 24 + (index % 3) * 4;
  const jump = excite > 0.05 ? Math.abs(Math.sin(t * 9 + index * 1.7)) * 10 * excite : Math.abs(Math.sin(t * 1.3 + index)) * 1.5;
  return { x, y: y - jump, color: CROWD_COLORS[index % CROWD_COLORS.length] };
}

// Dark stadium: the whole frame is painted first, so no white shows
// anywhere. The stands fill the top band, with an LED board strip
// along the far touchline.
function drawStands(ctx, t, excite) {
  ctx.fillStyle = '#0a1424';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#101c2e';
  ctx.fillRect(0, 0, VIEW.width, CAM.farY);
  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, r * (CAM.farY / 4), VIEW.width, CAM.farY / 4);
  }
  for (let i = 0; i < 320; i++) {
    const d = crowdDot(i, t, excite);
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // LED board strip along the far touchline.
  const farLeft = projectPoint(PITCH.left, PITCH.top);
  const farRight = projectPoint(PITCH.right, PITCH.top);
  ctx.fillStyle = '#0a1424';
  ctx.fillRect(farLeft.x, CAM.farY - 14, farRight.x - farLeft.x, 14);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(farLeft.x, CAM.farY - 14, farRight.x - farLeft.x, 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GARUDA SOCCER  •  STADION NUSANTARA  •  MAKE.FUN', (farLeft.x + farRight.x) / 2, CAM.farY - 6);
}

function drawPitch(ctx) {
  const { left, top, right, bottom } = PITCH;
  const w = right - left;
  const h = bottom - top;
  const cy = (top + bottom) / 2;
  const circleR = h * 0.135;
  // Mow stripes, as projected quads.
  for (let i = 0; i < 8; i++) {
    const x0 = left + (i * w) / 8;
    const x1 = left + ((i + 1) * w) / 8;
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3c';
    quad(
      ctx,
      projectPoint(x0, top),
      projectPoint(x1, top),
      projectPoint(x1, bottom),
      projectPoint(x0, bottom),
    );
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  // Outer boundary.
  quad(
    ctx,
    projectPoint(left, top),
    projectPoint(right, top),
    projectPoint(right, bottom),
    projectPoint(left, bottom),
  );
  ctx.stroke();
  // Halfway line and centre circle.
  seg(ctx, projectPoint((left + right) / 2, top), projectPoint((left + right) / 2, bottom));
  polyline(ctx, circlePoints((left + right) / 2, cy, circleR, 28));
  ctx.stroke();
  const spot = projectPoint((left + right) / 2, cy);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(spot.x, spot.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends. Sizes are fractions
  // of the pitch, so the markings stay in real football proportion
  // whatever the pitch size: box 16.5m deep and 40.3m wide, six-yard
  // 5.5m deep and 18.3m wide, penalty spot 11m out, centre circle
  // 9.15m radius, corner arc 1m.
  const boxDepth = w * 0.157;
  const boxSpan = h * 0.59;
  const sixDepth = w * 0.052;
  const sixSpan = h * 0.27;
  const spotDist = w * 0.105;
  const cornerR = 12;
  const boxTop = top + (h - boxSpan) / 2;
  const boxBottom = bottom - (h - boxSpan) / 2;
  const sixTop = top + (h - sixSpan) / 2;
  const sixBottom = bottom - (h - sixSpan) / 2;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? left : right;
    const dir = side === 0 ? 1 : -1;
    quad(
      ctx,
      projectPoint(x0, boxTop),
      projectPoint(x0 + dir * boxDepth, boxTop),
      projectPoint(x0 + dir * boxDepth, boxBottom),
      projectPoint(x0, boxBottom),
    );
    ctx.stroke();
    quad(
      ctx,
      projectPoint(x0, sixTop),
      projectPoint(x0 + dir * sixDepth, sixTop),
      projectPoint(x0 + dir * sixDepth, sixBottom),
      projectPoint(x0, sixBottom),
    );
    ctx.stroke();
    const ps = projectPoint(x0 + dir * spotDist, cy);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ps.x, ps.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cornerY of [top, bottom]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * (Math.PI / 2);
        const px = x0 + dir * Math.cos(a) * cornerR;
        const py = cornerY + (cornerY === top ? 1 : -1) * Math.sin(a) * cornerR;
        pts.push(projectPoint(px, py));
      }
      polyline(ctx, pts);
      ctx.stroke();
    }
  }
  // Goals, both ends.
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
}

function drawGoal(ctx, side) {
  const gx = side === 0 ? PITCH.left : PITCH.right;
  const dir = side === 0 ? -1 : 1;
  const postH = 26;
  const top = projectPoint(gx, PITCH.goalMouthTop);
  const bottom = projectPoint(gx, PITCH.goalMouthBottom);
  const backTop = projectPoint(gx + dir * PITCH.goalDepth, PITCH.goalMouthTop);
  const backBottom = projectPoint(gx + dir * PITCH.goalDepth, PITCH.goalMouthBottom);
  const topPostTop = { x: top.x, y: top.y - postH * top.s };
  const bottomPostTop = { x: bottom.x, y: bottom.y - postH * bottom.s };
  const backTopTop = { x: backTop.x, y: backTop.y - postH * backTop.s };
  const backBottomTop = { x: backBottom.x, y: backBottom.y - postH * backBottom.s };
  // Net side face with a mesh pattern.
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  quad(ctx, top, backTop, backBottom, bottom);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.30)';
  ctx.lineWidth = 1;
  for (const f of [1 / 3, 2 / 3]) {
    seg(ctx, lerpPoint(top, backTop, f), lerpPoint(bottom, backBottom, f));
  }
  for (const f of [0.25, 0.5, 0.75]) {
    seg(ctx, lerpPoint(top, bottom, f), lerpPoint(backTop, backBottom, f));
  }
  // Net top edges and back edge.
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  seg(ctx, topPostTop, backTopTop);
  seg(ctx, bottomPostTop, backBottomTop);
  seg(ctx, backTopTop, backBottomTop);
  seg(ctx, backTop, backBottom);
  // White posts and crossbar, drawn last so they stand out.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  seg(ctx, top, topPostTop);
  seg(ctx, bottom, bottomPostTop);
  seg(ctx, topPostTop, bottomPostTop);
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(top.x, top.y, 3.5, 0, Math.PI * 2);
  ctx.arc(bottom.x, bottom.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx, ball) {
  const g = projectPoint(ball.x, ball.y);
  const s = g.s;
  const shadowScale = 1 - Math.min(ball.z / 120, 0.55);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(g.x, g.y + 2 * s, (8 * shadowScale + 2) * s, (3.5 * shadowScale + 1) * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pass trail, projected.
  if (ball.trail && ball.trail.length > 2) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const first = projectPoint(ball.trail[0].x, ball.trail[0].y);
    ctx.moveTo(first.x, first.y);
    for (const p of ball.trail) {
      const q = projectPoint(p.x, p.y);
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
  }
  // The ball rises above its shadow when a shot climbs.
  const by = g.y - ball.z * 0.55 * s;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(g.x, by, 7.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(g.x - 2 * s, by - 1 * s, 1.9 * s, 0, Math.PI * 2);
  ctx.arc(g.x + 2.5 * s, by + 2 * s, 1.6 * s, 0, Math.PI * 2);
  ctx.fill();
}

// A small stylised person, not a dot: head, kit torso with the shirt
// number, shorts, legs that run, arms that swing, and a shadow under
// the feet. Feet stand on the projected ground point; the body rises
// straight up in screen space, like a broadcast camera sees it.
function drawPlayer(ctx, p, team, controlled, now) {
  const g = projectPoint(p.x, p.y);
  const s = g.s;
  const shirt = p.role === 'goalkeeper' ? team.keeperShirt : team.shirt;
  const skin = SKIN_TONES[p.number % SKIN_TONES.length];
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const run = clamp(speed / 240, 0, 1);
  const phase = now * (5 + 9 * run) + p.number * 1.7;
  const swing = run * 6.5 * s;
  const legSwing = Math.sin(phase) * swing;
  const armSwing = Math.sin(phase + Math.PI) * swing * 0.7;
  const hipY = g.y - 15 * s;
  const shoulderY = g.y - 27 * s;
  const headR = 5 * s;
  const headY = g.y - 33 * s;
  const fx = (p.facing || 1) >= 0 ? 1 : -1;
  // Shadow on the ground.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(g.x, g.y + 2 * s, 12 * s, 3.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring on the ground.
  if (controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y + 1 * s, 16 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Legs: alternating strides while running, together when standing.
  ctx.strokeStyle = '#232733';
  ctx.lineWidth = 3.6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(g.x - 2.8 * s, hipY);
  ctx.lineTo(g.x - 2.8 * s + legSwing, g.y - 1 * s);
  ctx.moveTo(g.x + 2.8 * s, hipY);
  ctx.lineTo(g.x + 2.8 * s - legSwing, g.y - 1 * s);
  ctx.stroke();
  // Shorts.
  ctx.fillStyle = team.shorts;
  ctx.fillRect(g.x - 6 * s, hipY - 3 * s, 12 * s, 5 * s);
  // Arms, swinging opposite the legs.
  ctx.strokeStyle = skin;
  ctx.lineWidth = 2.8 * s;
  ctx.beginPath();
  ctx.moveTo(g.x - 6.5 * s, shoulderY + 2 * s);
  ctx.lineTo(g.x - 8 * s + armSwing, hipY - 2 * s);
  ctx.moveTo(g.x + 6.5 * s, shoulderY + 2 * s);
  ctx.lineTo(g.x + 8 * s - armSwing, hipY - 2 * s);
  ctx.stroke();
  // Torso in the kit colour, with the shirt number.
  ctx.fillStyle = shirt;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, g.x - 7 * s, shoulderY, 14 * s, 13 * s, 3.5 * s);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(7, 9 * s)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), g.x, shoulderY + 6.5 * s);
  // Head with hair, turned slightly toward the facing direction.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(g.x + fx * 1.2 * s, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20242e';
  ctx.beginPath();
  ctx.arc(g.x + fx * 1.2 * s, headY - 1 * s, headR, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  // Stamina bar, name tag and marker above the controlled player.
  if (controlled) {
    const w = 30 * s;
    const barY = g.y - 44 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(g.x - w / 2, barY, w, 5 * s);
    ctx.fillStyle = p.stamina > 30 ? '#37d67a' : '#ffb020';
    ctx.fillRect(g.x - w / 2, barY, (w * p.stamina) / 100, 5 * s);
    ctx.font = `bold ${Math.max(9, 11 * s)}px sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    const label = `${p.shortName} ${p.number}`;
    ctx.strokeText(label, g.x, g.y - 51 * s);
    ctx.fillText(label, g.x, g.y - 51 * s);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(g.x, g.y - 61 * s);
    ctx.lineTo(g.x - 5 * s, g.y - 69 * s);
    ctx.lineTo(g.x + 5 * s, g.y - 69 * s);
    ctx.closePath();
    ctx.fill();
  }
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
  drawStands(ctx, now, world.crowdExcite);
  drawPitch(ctx);
  // Y-sort: players lower on the screen (nearer the camera) draw over
  // players higher up, so bodies overlap like a broadcast frame.
  const order = players.map((p, i) => i).sort((a, b) => players[a].y - players[b].y);
  for (const i of order) {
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
  drawStands(ctx, now, 0.25);
  drawPitch(ctx);
  ctx.fillStyle = 'rgba(5,10,20,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('MAKE.FUN  •  STADION NUSANTARA', VIEW.width / 2, 122);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('GARUDA SOCCER', VIEW.width / 2, 182);
  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#dfe8ff';
  ctx.fillText(`${world.homeTeam.name}  vs  ${world.awayTeam.name}`, VIEW.width / 2, 228);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#ffffff';
  const lines = [
    'Move: WASD or Arrow Keys   •   Sprint: Shift (uses stamina)',
    'Shoot: click toward the cursor   •   Pass: Space',
    'Pause: P   •   Restart: R   •   Mute: M   •   First to lead when the clock ends wins',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 282 + i * 26));
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Click or press Enter to kick off', VIEW.width / 2, 392);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#9fb2d8';
  ctx.fillText('2 halves of 60 seconds  •  Goals, replays, commentary and a roaring crowd', VIEW.width / 2, 440);
}

function drawTeamSelect(ctx, view, now) {
  drawStands(ctx, now, 0.15);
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
  ctx.fillText('STADION NUSANTARA', VIEW.width / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, 186);
  drawScoreLine(ctx, world, 226);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = winner ? '#ffd23e' : '#ffffff';
  ctx.fillText(
    winner ? `${winner.name} WIN THE MATCH!` : 'A DRAW UNDER THE LIGHTS!',
    VIEW.width / 2,
    272,
  );
  // Stats start a touch lower than half-time's, so the winner line and
  // the GRD/KMD header never crowd each other.
  drawStatsBlock(ctx, world, 320);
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
