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
import { manOfTheMatch } from './world.js';

const CROWD_COLORS = ['#c9ccd4', '#d8d8d8', '#e8e8e8', '#8a8f98', '#5a6270', '#3a4152', '#f2c200', '#d7263d', '#1d5fd6', '#0e9e6e', '#ff7a1a', '#ffffff'];
const CONFETTI_COLORS = ['#f2c200', '#d7263d', '#1d5fd6', '#0e9e6e', '#ff7a1a', '#ffffff'];
const CONFETTI_SHAPES = ['rect', 'circle', 'rect', 'circle', 'diamond'];
const SKIN_TONES = ['#e8b98a', '#d9a06b', '#f0c297', '#c98d5a'];
const HAIR_COLORS = ['#20242e', '#3a2a1a', '#141414', '#4a3220'];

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

// Broadcast camera pan: the frame eases gently toward the ball, like a
// TV camera following play, and drifts back to centre when the ball is
// central. The pan is small (at most 80 units) so the pitch stays
// full-bleed. Both projections share it, so the mouse aim stays exact.
let camX = VIEW.width / 2;

export function updateCamera(targetX, dt) {
  const target = clamp(targetX, VIEW.width / 2 - 80, VIEW.width / 2 + 80);
  camX += (target - camX) * Math.min(1, dt * 1.8);
}

export function projectPoint(wx, wy) {
  const t = clamp((wy - PITCH.top) / (PITCH.bottom - PITCH.top), 0, 1);
  const s = CAM.farScale + (CAM.nearScale - CAM.farScale) * t;
  const x = camX + (wx - camX) * s;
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
  const x = camX + (sx - camX) / s;
  const y = PITCH.top + t * (PITCH.bottom - PITCH.top);
  return { x, y };
}

// Hit-test for the three difficulty pills on the team select screen.
// Geometry matches drawDifficultyRow exactly.
export function difficultyButtonAt(x, y) {
  const bw = 130;
  const bh = 30;
  const gap = 12;
  const startX = VIEW.width / 2 - (bw * 3 + gap * 2) / 2;
  const by = 480;
  if (y < by || y > by + bh) return -1;
  for (let i = 0; i < 3; i++) {
    const bx = startX + i * (bw + gap);
    if (x >= bx && x <= bx + bw) return i;
  }
  return -1;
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
      size: 3 + (i % 5),
      shape: CONFETTI_SHAPES[i % CONFETTI_SHAPES.length],
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      life: 1.6 + ((i % 10) / 10),
      rot: (i * 0.7) % Math.PI,
      vr: ((i % 5) - 2) * 3,
    });
  }
}

function crowdDot(index, t, excite, wave) {
  const hash = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  const frac = hash - Math.floor(hash);
  const hash2 = Math.sin(index * 269.5 + 183.3) * 28001.8384;
  const frac2 = hash2 - Math.floor(hash2);
  const x = 12 + frac * (VIEW.width - 24);
  const row = index % 4;
  const y = 12 + row * 24 + (index % 3) * 4;
  let jump = excite > 0.05 ? Math.abs(Math.sin(t * 9 + index * 1.7)) * 10 * excite : Math.abs(Math.sin(t * 1.3 + index)) * 1.5;
  // A goal sends a Mexican wave rolling across the stands.
  if (wave > 0.05) jump += Math.max(0, Math.sin(t * 7 - x / 90)) * 16 * wave;
  return { x, y: y - jump, r: 2.2 + frac2 * 1.6, color: CROWD_COLORS[index % CROWD_COLORS.length] };
}

// A few supporters wave small flags in the home and away colours.
function crowdFlag(index, t, excite) {
  const hash = Math.sin(index * 91.7 + 57.3) * 12543.1234;
  const frac = hash - Math.floor(hash);
  const x = 30 + frac * (VIEW.width - 60);
  const row = index % 3;
  const y = 22 + row * 30;
  const wave = Math.sin(t * 3 + index * 2.1) * 0.35;
  const home = index % 2 === 0;
  return { x, y, wave, color: home ? '#d7263d' : '#1d5fd6', trim: home ? '#ffffff' : '#ffd23e', excite };
}

// Dusk stadium: the whole frame is painted first, so no white shows
// anywhere. The stands fill the top band under a dusk sky with
// floodlights, with an LED board strip along the far touchline.
// `flashes` is 0..1: camera flashes in the crowd after a goal.
function drawStands(ctx, t, excite, wave, flashes) {
  ctx.fillStyle = '#0a1424';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Dusk sky: deep indigo at the top warming to a floodlit orange glow
  // at the far touchline, like a 7pm kickoff under the lights.
  const sky = ctx.createLinearGradient(0, 0, 0, CAM.farY);
  sky.addColorStop(0, '#14102e');
  sky.addColorStop(0.45, '#331b52');
  sky.addColorStop(0.8, '#6e2f45');
  sky.addColorStop(1, '#8a3d2b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, CAM.farY);
  // A few early stars in the top of the sky.
  for (let i = 0; i < 42; i++) {
    const hash = Math.sin(i * 83.3 + 19.7) * 43758.5453;
    const frac = hash - Math.floor(hash);
    const hash2 = Math.sin(i * 47.1 + 91.9) * 28001.8384;
    const frac2 = hash2 - Math.floor(hash2);
    ctx.fillStyle = `rgba(255,255,255,${0.25 + frac2 * 0.45})`;
    ctx.fillRect(8 + frac * (VIEW.width - 16), 4 + frac2 * 26, 1.6, 1.6);
  }
  // Floodlight glows in the sky, with soft cones of light falling
  // toward the far touchline.
  for (const fx of [150, 810]) {
    const glow = ctx.createRadialGradient(fx, 26, 4, fx, 26, 90);
    glow.addColorStop(0, 'rgba(255,244,200,0.85)');
    glow.addColorStop(0.35, 'rgba(255,220,150,0.28)');
    glow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 90, 0, 180, 110);
    const cone = ctx.createLinearGradient(0, 20, 0, CAM.farY);
    cone.addColorStop(0, 'rgba(255,240,190,0.18)');
    cone.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(fx - 8, 22);
    ctx.lineTo(fx + 8, 22);
    ctx.lineTo(fx + 120, CAM.farY);
    ctx.lineTo(fx - 120, CAM.farY);
    ctx.closePath();
    ctx.fill();
  }
  // Stand tiers: four rows with divider lines so the crowd reads as
  // a stadium, not a scatter of dots.
  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, r * (CAM.farY / 4), VIEW.width, CAM.farY / 4);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, r * (CAM.farY / 4), VIEW.width, 1);
  }
  for (let i = 0; i < 320; i++) {
    const d = crowdDot(i, t, excite, wave);
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Waving flags in the home and away colours.
  for (let i = 0; i < 22; i++) {
    const f = crowdFlag(i, t, excite);
    const lift = excite > 0.05 ? Math.abs(Math.sin(t * 9 + i)) * 4 * excite : 0;
    const fy = f.y - lift;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(f.x, fy);
    ctx.lineTo(f.x, fy - 9);
    ctx.stroke();
    ctx.save();
    ctx.translate(f.x, fy - 9);
    ctx.rotate(f.wave);
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(9, 2.5);
    ctx.lineTo(0, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = f.trim;
    ctx.fillRect(0, 0, 2, 5);
    ctx.restore();
  }
  // Camera flashes in the crowd when a goal goes in: brief white
  // sparks blinking on and off, like a hundred phones at once.
  if (flashes > 0.05) {
    for (let i = 0; i < 26; i++) {
      const h1 = Math.sin(i * 91.7 + 57.3) * 12543.1234;
      const fx = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 47.1 + 91.9) * 28001.8384;
      const fy = h2 - Math.floor(h2);
      if (Math.sin(i * 13.7 + Math.floor(t * 4) * 2.3) <= 0.55) continue;
      ctx.fillStyle = `rgba(255,255,255,${0.75 * flashes})`;
      ctx.beginPath();
      ctx.arc(16 + fx * (VIEW.width - 32), 10 + fy * (CAM.farY - 26), 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // LED board strip along the far touchline, with scrolling text.
  const farLeft = projectPoint(PITCH.left, PITCH.top);
  const farRight = projectPoint(PITCH.right, PITCH.top);
  const stripY = CAM.farY - 14;
  const stripW = farRight.x - farLeft.x;
  ctx.fillStyle = '#0a1424';
  ctx.fillRect(farLeft.x, stripY, stripW, 14);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(farLeft.x, stripY, stripW, 2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(farLeft.x, stripY, stripW, 14);
  ctx.clip();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const ledText = 'GARUDA SOCCER  •  STADION NUSANTARA  •  MAKE.FUN  •  ';
  const segW = ctx.measureText(ledText).width;
  const offset = (t * 46) % segW;
  for (let x = farLeft.x - offset; x < farRight.x + segW; x += segW) {
    ctx.fillText(ledText, x, stripY + 8);
  }
  ctx.restore();
  // Fade the strip at both ends so words scrolling out of frame look
  // deliberate instead of chopped mid-word.
  const fadeL = ctx.createLinearGradient(farLeft.x, 0, farLeft.x + 26, 0);
  fadeL.addColorStop(0, '#0a1424');
  fadeL.addColorStop(1, 'rgba(10,20,36,0)');
  ctx.fillStyle = fadeL;
  ctx.fillRect(farLeft.x, stripY, 26, 14);
  const fadeR = ctx.createLinearGradient(farRight.x - 26, 0, farRight.x, 0);
  fadeR.addColorStop(0, 'rgba(10,20,36,0)');
  fadeR.addColorStop(1, '#0a1424');
  ctx.fillStyle = fadeR;
  ctx.fillRect(farRight.x - 26, stripY, 26, 14);
}

function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// Garuda emblem painted in the centre circle: a gold ring, a red
// shield with a white star, and two wing arcs. Small, but it is the
// one mark that says whose stadium this is.
function drawGarudaEmblem(ctx, x, y, s) {
  const k = 24 * s;
  ctx.strokeStyle = 'rgba(255,210,62,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, k + 4, 0, Math.PI * 2);
  ctx.stroke();
  // Wings: two gold arcs sweeping out from the shield.
  ctx.strokeStyle = 'rgba(255,210,62,0.9)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x - k * 0.55, y - k * 0.1);
  ctx.quadraticCurveTo(x - k * 1.15, y - k * 0.55, x - k * 1.35, y - k * 0.95);
  ctx.moveTo(x + k * 0.55, y - k * 0.1);
  ctx.quadraticCurveTo(x + k * 1.15, y - k * 0.55, x + k * 1.35, y - k * 0.95);
  ctx.stroke();
  // Shield.
  ctx.fillStyle = '#d7263d';
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - k * 0.5, y - k * 0.55);
  ctx.lineTo(x + k * 0.5, y - k * 0.55);
  ctx.lineTo(x + k * 0.5, y + k * 0.1);
  ctx.quadraticCurveTo(x + k * 0.5, y + k * 0.5, x, y + k * 0.68);
  ctx.quadraticCurveTo(x - k * 0.5, y + k * 0.5, x - k * 0.5, y + k * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Star on the shield.
  ctx.fillStyle = '#ffffff';
  drawStar(ctx, x, y - k * 0.02, k * 0.34);
  ctx.fill();
}

function drawPitch(ctx, ripple) {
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
  // Subtle grass texture: deterministic speckles so the turf reads as
  // grass, not flat paint. Same speckle every frame (hashed by index).
  for (let i = 0; i < 420; i++) {
    const h1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const fx = h1 - Math.floor(h1);
    const h2 = Math.sin(i * 269.5 + 183.3) * 28001.8384;
    const fy = h2 - Math.floor(h2);
    const sp = projectPoint(left + fx * w, top + fy * h);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.045)';
    ctx.fillRect(sp.x, sp.y, 1.6 * sp.s, 1.6 * sp.s);
  }
  // Soft under-glow so the markings stay crisp on the grass.
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 6;
  quad(
    ctx,
    projectPoint(left, top),
    projectPoint(right, top),
    projectPoint(right, bottom),
    projectPoint(left, bottom),
  );
  ctx.stroke();
  seg(ctx, projectPoint((left + right) / 2, top), projectPoint((left + right) / 2, bottom));
  polyline(ctx, circlePoints((left + right) / 2, cy, circleR, 28));
  ctx.stroke();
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
  drawGarudaEmblem(ctx, spot.x, spot.y, spot.s);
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
  // Goals, both ends. A scored-in net still bulges from the ball.
  const ripple0 = ripple && ripple.side === 0 ? ripple.t : 0;
  const ripple1 = ripple && ripple.side === 1 ? ripple.t : 0;
  drawGoal(ctx, 0, ripple0);
  drawGoal(ctx, 1, ripple1);
}

function drawGoal(ctx, side, rippleAmount) {
  const gx = side === 0 ? PITCH.left : PITCH.right;
  const dir = side === 0 ? -1 : 1;
  const postH = 26;
  const top = projectPoint(gx, PITCH.goalMouthTop);
  const bottom = projectPoint(gx, PITCH.goalMouthBottom);
  const backTop = projectPoint(gx + dir * PITCH.goalDepth, PITCH.goalMouthTop);
  const backBottom = projectPoint(gx + dir * PITCH.goalDepth, PITCH.goalMouthBottom);
  // Net ripple: the back of the net bows outward where the ball hit
  // it, then settles back as the ripple decays. With no ripple the
  // back edge is straight, so the idle look is unchanged.
  const bulge = (rippleAmount || 0) * 14;
  const backTopRip = { x: backTop.x + dir * bulge, y: backTop.y };
  const backBottomRip = { x: backBottom.x + dir * bulge, y: backBottom.y };
  const backMidRip = {
    x: (backTopRip.x + backBottomRip.x) / 2 + dir * bulge * 0.6,
    y: (backTopRip.y + backBottomRip.y) / 2,
  };
  const topPostTop = { x: top.x, y: top.y - postH * top.s };
  const bottomPostTop = { x: bottom.x, y: bottom.y - postH * bottom.s };
  const backTopTop = { x: backTopRip.x, y: backTopRip.y - postH * backTop.s };
  const backBottomTop = { x: backBottomRip.x, y: backBottomRip.y - postH * backBottom.s };
  // Net side face with a mesh pattern, visible enough to read as a
  // net. The back edge bows outward while the net ripples.
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(backTopRip.x, backTopRip.y);
  ctx.quadraticCurveTo(backMidRip.x, backMidRip.y, backBottomRip.x, backBottomRip.y);
  ctx.lineTo(bottom.x, bottom.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (const f of [1 / 3, 2 / 3]) {
    seg(ctx, lerpPoint(top, backTopRip, f), lerpPoint(bottom, backBottomRip, f));
  }
  for (const f of [0.25, 0.5, 0.75]) {
    seg(ctx, lerpPoint(top, bottom, f), lerpPoint(backTopRip, backBottomRip, f));
  }
  // Net top edges and back edge.
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  seg(ctx, topPostTop, backTopTop);
  seg(ctx, bottomPostTop, backBottomTop);
  seg(ctx, backTopTop, backBottomTop);
  ctx.beginPath();
  ctx.moveTo(backTopRip.x, backTopRip.y);
  ctx.quadraticCurveTo(backMidRip.x, backMidRip.y, backBottomRip.x, backBottomRip.y);
  ctx.stroke();
  // White posts and crossbar, drawn last so they stand out.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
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

function drawBall(ctx, ball, now) {
  const g = projectPoint(ball.x, ball.y);
  const s = g.s;
  const shadowScale = 1 - Math.min(ball.z / 120, 0.55);
  // Softer, bigger shadow: a faint wide halo plus a darker core.
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(g.x, g.y + 2 * s, (12 * shadowScale + 2) * s, (5 * shadowScale + 1) * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(g.x, g.y + 2 * s, (8 * shadowScale + 2) * s, (3.5 * shadowScale + 1) * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pass trail that fades toward its tail.
  if (ball.trail && ball.trail.length > 2) {
    for (let i = 0; i < ball.trail.length - 1; i++) {
      const a = projectPoint(ball.trail[i].x, ball.trail[i].y);
      const b = projectPoint(ball.trail[i + 1].x, ball.trail[i + 1].y);
      ctx.strokeStyle = `rgba(255,255,255,${0.15 + 0.4 * (i / (ball.trail.length - 1))})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // The ball rises above its shadow when a shot climbs.
  const by = g.y - ball.z * 0.55 * s;
  const speed = Math.hypot(ball.vx || 0, ball.vy || 0);
  const spin = now * (1.5 + speed / 90);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(g.x, by, 7.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Spinning patches: a dark centre and three small patches that
  // rotate with the ball, so a moving ball reads as moving.
  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(g.x, by, 2.6 * s, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    const px = g.x + Math.cos(a) * 5 * s;
    const py = by + Math.sin(a) * 5 * s;
    ctx.beginPath();
    ctx.arc(px, py, 1.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Kit patterns: each club's shirt reads differently at a glance, so
// the two teams never blur into each other on a small screen. Drawn
// clipped to the torso rectangle (or the team-select swatch circle).
function drawKitPattern(ctx, x, y, w, h, team) {
  if (!team.pattern || team.pattern === 'solid') return;
  ctx.fillStyle = team.patternColor;
  if (team.pattern === 'stripes') {
    ctx.fillRect(x + w * 0.28, y, w * 0.14, h);
    ctx.fillRect(x + w * 0.58, y, w * 0.14, h);
  } else if (team.pattern === 'hoops') {
    ctx.fillRect(x, y + h * 0.22, w, h * 0.16);
    ctx.fillRect(x, y + h * 0.6, w, h * 0.16);
  } else if (team.pattern === 'sash') {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(-0.6);
    ctx.fillRect(-w, -h * 0.1, w * 2, h * 0.2);
    ctx.restore();
  } else if (team.pattern === 'band') {
    ctx.fillRect(x, y + h * 0.28, w, h * 0.18);
  }
}

// A small stylised person, not a dot: head, kit torso with the shirt
// number, shorts, legs that run, arms that swing, and a shadow under
// the feet. Feet stand on the projected ground point; the body rises
// straight up in screen space, like a broadcast camera sees it.
function drawPlayer(ctx, p, team, controlled, now, celebrate) {
  const g = projectPoint(p.x, p.y);
  const s = g.s;
  const shirt = p.role === 'goalkeeper' ? team.keeperShirt : team.shirt;
  const skin = SKIN_TONES[p.number % SKIN_TONES.length];
  const hair = HAIR_COLORS[p.number % HAIR_COLORS.length];
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const run = clamp(speed / 240, 0, 1);
  const phase = now * (5 + 9 * run) + p.number * 1.7;
  const swing = run * 6.5 * s;
  const legSwing = celebrate ? 0 : Math.sin(phase) * swing;
  const armSwing = celebrate ? 0 : Math.sin(phase + Math.PI) * swing * 0.7;
  const bob = run > 0.05 ? Math.abs(Math.sin(phase)) * 1.6 * s * run : 0;
  const jump = celebrate ? Math.abs(Math.sin(now * 7 + p.number * 1.3)) * 7 * s : 0;
  const hipY = g.y - 15 * s;
  const shoulderY = g.y - 28 * s;
  const headR = 5.5 * s;
  const headY = g.y - 34.5 * s;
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
  // Legs in the team sock colour with dark boots; a diving keeper
  // leans hard sideways, arms thrown wide. A celebrating scorer jumps
  // with both arms in the air.
  const diving = p.diveTimer > 0;
  const lean = diving ? p.diveDir * 0.5 : 0;
  ctx.save();
  ctx.translate(g.x, g.y - bob - jump);
  ctx.rotate(lean);
  ctx.translate(-g.x, -g.y);
  ctx.strokeStyle = team.socks;
  ctx.lineWidth = 3.6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(g.x - 2.8 * s, hipY);
  ctx.lineTo(g.x - 2.8 * s + legSwing, g.y - 1 * s);
  ctx.moveTo(g.x + 2.8 * s, hipY);
  ctx.lineTo(g.x + 2.8 * s - legSwing, g.y - 1 * s);
  ctx.stroke();
  // Boots.
  ctx.fillStyle = '#1a1d24';
  ctx.beginPath();
  ctx.ellipse(g.x - 2.8 * s + legSwing, g.y - 1 * s, 3.4 * s, 2 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(g.x + 2.8 * s - legSwing, g.y - 1 * s, 3.4 * s, 2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shorts.
  ctx.fillStyle = team.shorts;
  ctx.fillRect(g.x - 6 * s, hipY - 3 * s, 12 * s, 5 * s);
  // Arms: swinging opposite the legs, thrown wide in a dive, or up
  // in the air in a celebration.
  ctx.strokeStyle = skin;
  ctx.lineWidth = 2.8 * s;
  ctx.beginPath();
  if (diving) {
    ctx.moveTo(g.x - 6.5 * s, shoulderY + 2 * s);
    ctx.lineTo(g.x - 16 * s, shoulderY - 4 * s);
    ctx.moveTo(g.x + 6.5 * s, shoulderY + 2 * s);
    ctx.lineTo(g.x + 16 * s, shoulderY - 4 * s);
  } else if (celebrate) {
    ctx.moveTo(g.x - 6.5 * s, shoulderY + 2 * s);
    ctx.lineTo(g.x - 12 * s, shoulderY - 12 * s);
    ctx.moveTo(g.x + 6.5 * s, shoulderY + 2 * s);
    ctx.lineTo(g.x + 12 * s, shoulderY - 12 * s);
  } else {
    ctx.moveTo(g.x - 6.5 * s, shoulderY + 2 * s);
    ctx.lineTo(g.x - 8 * s + armSwing, hipY - 2 * s);
    ctx.moveTo(g.x + 6.5 * s, shoulderY + 2 * s);
    ctx.lineTo(g.x + 8 * s - armSwing, hipY - 2 * s);
  }
  ctx.stroke();
  // Sleeve caps at the shoulders.
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(g.x - 6.5 * s, shoulderY + 2 * s, 3 * s, 0, Math.PI * 2);
  ctx.arc(g.x + 6.5 * s, shoulderY + 2 * s, 3 * s, 0, Math.PI * 2);
  ctx.fill();
  // Captain's armband: a gold band on the left sleeve.
  if (p.role !== 'goalkeeper' && p.number === team.captain) {
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(g.x - 9.5 * s, shoulderY, 3 * s, 6 * s);
  }
  // Torso in the kit colour, shaded darker on one side, with the
  // shirt number in bold white with a dark outline.
  ctx.fillStyle = shirt;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, g.x - 7.5 * s, shoulderY, 15 * s, 14 * s, 3.5 * s);
  ctx.fill();
  ctx.save();
  roundRect(ctx, g.x - 7.5 * s, shoulderY, 15 * s, 14 * s, 3.5 * s);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(g.x + 1.5 * s, shoulderY, 6 * s, 14 * s);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(g.x - 7.5 * s, shoulderY, 3.5 * s, 14 * s);
  // The club's kit pattern, clipped to the torso; keepers stay solid.
  if (p.role !== 'goalkeeper') drawKitPattern(ctx, g.x - 7.5 * s, shoulderY, 15 * s, 14 * s, team);
  ctx.restore();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(8, 10.5 * s)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(String(p.number), g.x, shoulderY + 7 * s);
  ctx.fillText(String(p.number), g.x, shoulderY + 7 * s);
  // Head with hair, turned slightly toward the facing direction.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(g.x + fx * 1.2 * s, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(g.x + fx * 1.2 * s, headY - 1 * s, headR, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  // A headband for every fifth shirt number.
  if (p.number % 5 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(g.x + fx * 1.2 * s - headR, headY - 2.5 * s, headR * 2, 2.4 * s);
  }
  ctx.restore();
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
  const w = 296;
  const h = 36;
  // Broadcast bug: a dark panel with a gold top line, team colour
  // chips with the club codes, a big score in the middle, and the
  // clock and half on the right.
  ctx.fillStyle = 'rgba(8,16,32,0.92)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(x + 6, y, w - 12, 2);
  ctx.textBaseline = 'middle';
  // Home chip.
  ctx.fillStyle = home.shirt;
  roundRect(ctx, x + 8, y + 7, 46, 22, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(home.short, x + 31, y + h / 2 + 0.5);
  // Score.
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`${world.score.home}  -  ${world.score.away}`, x + 108, y + h / 2 + 0.5);
  // Away chip.
  ctx.fillStyle = away.shirt;
  roundRect(ctx, x + 140, y + 7, 46, 22, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(away.short, x + 163, y + h / 2 + 0.5);
  // Clock and half.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + 196, y + 7, 1, 22);
  const halfLabel = world.half === 1 ? '1ST' : '2ND';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(formatClock(world.clock), x + w - 44, y + h / 2 + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(halfLabel, x + w - 10, y + h / 2 + 0.5);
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
  // The ticker always matches the moment: the kickoff line must never
  // sit under a full-time screen.
  let latest;
  if (world.phase === 'fulltime') {
    const winner = world.score.home > world.score.away ? world.homeTeam : world.score.away > world.score.home ? world.awayTeam : null;
    latest = winner ? `Full time at Stadion Nusantara — ${winner.name} win the match!` : 'Full time at Stadion Nusantara — honours even under the lights.';
  } else if (world.phase === 'halftime') {
    latest = 'Half-time at Stadion Nusantara — the teams head for the dressing rooms.';
  } else if (world.phase === 'goal') {
    // Built from the scorer, not the commentary log, so a staged goal
    // never shows a stale kickoff line.
    const scorer = world.lastScorer;
    latest = scorer
      ? `GOAL! ${scorer.name} scores for ${(scorer.team === 'home' ? world.homeTeam : world.awayTeam).name}!`
      : 'GOAL at Stadion Nusantara!';
  } else {
    latest = world.commentary.length > 0
      ? world.commentary[world.commentary.length - 1].text
      : 'Welcome to Stadion Nusantara — Garuda versus Komodo under the lights.';
  }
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
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Drop shadow, then a crisp white outline, then a gold-to-red
  // gradient fill: a goal banner that reads like a TV graphic.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText('GOOOL!', 5, 7);
  ctx.lineWidth = 13;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('GOOOL!', 0, 0);
  const goalGrad = ctx.createLinearGradient(0, -42, 0, 42);
  goalGrad.addColorStop(0, '#ffe14d');
  goalGrad.addColorStop(0.55, '#ff7a1a');
  goalGrad.addColorStop(1, team.shirt);
  ctx.fillStyle = goalGrad;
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
    if (c.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, c.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (c.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -c.size / 2);
      ctx.lineTo(c.size / 2, 0);
      ctx.lineTo(0, c.size / 2);
      ctx.lineTo(-c.size / 2, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Warm pools of floodlight on the turf, plus a soft vignette that
// pulls the eye to the middle of the frame. Kept faint so the pitch
// never loses its read.
function drawLightPools(ctx) {
  for (const px of [150, 480, 810]) {
    const pool = ctx.createRadialGradient(px, 360, 20, px, 360, 340);
    pool.addColorStop(0, 'rgba(255,244,200,0.06)');
    pool.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(px - 340, 60, 680, 540);
  }
  const vig = ctx.createRadialGradient(VIEW.width / 2, 330, 240, VIEW.width / 2, 330, 560);
  vig.addColorStop(0, 'rgba(5,10,20,0)');
  vig.addColorStop(1, 'rgba(5,10,20,0.16)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawMatchScene(ctx, world, now, dt, replayFrame, hideTags) {
  const players = replayFrame ? replayFrame.players : world.players;
  const ball = replayFrame ? replayFrame.ball : world.ball;
  const score = replayFrame ? replayFrame.score : world.score;
  drawStands(ctx, now, world.crowdExcite, world.crowdWave || 0, world.goalFlash || 0);
  drawPitch(ctx, world.netRipple || null);
  // Floodlight pools on the turf and a soft vignette: the frame reads
  // as a night match under the lights instead of flat daylight.
  drawLightPools(ctx);
  // Y-sort: players lower on the screen (nearer the camera) draw over
  // players higher up, so bodies overlap like a broadcast frame.
  const order = players.map((p, i) => i).sort((a, b) => players[a].y - players[b].y);
  for (const i of order) {
    const p = players[i];
    const team = p.team === 'home' ? world.homeTeam : world.awayTeam;
    const isControlled = !hideTags && !replayFrame && i === world.controlledIndex;
    const full = replayFrame ? p : world.players[i];
    // During a goal the scoring team jumps and throws its arms up.
    const celebrate = !replayFrame && world.phase === 'goal' && !!world.lastScorer && p.team === world.lastScorer.team;
    drawPlayer(ctx, full, team, isControlled, now, celebrate);
  }
  // Ball drawn last so it reads on top of the players.
  if (!replayFrame) {
    drawBall(ctx, world.ball, now);
  } else {
    drawBall(ctx, { ...ball, trail: [] }, now);
  }
  // Charged shot: a dashed aim line to the target, a ring on the spot,
  // and a power bar over the shooter.
  const aim = world.charging || world.stagedAim;
  if (aim && !replayFrame) {
    const controlled = world.players[world.controlledIndex];
    if (controlled && controlled.hasBall) {
      const from = projectPoint(controlled.x, controlled.y - 20);
      const to = projectPoint(aim.aimX, aim.aimY);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(to.x, to.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      const w = 56 * from.s;
      const barY = from.y - 34;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(ctx, from.x - w / 2, barY, w, 8, 4);
      ctx.fill();
      ctx.fillStyle = aim.power > 0.8 ? '#ff5a3c' : aim.power > 0.6 ? '#ffd23e' : '#37d67a';
      if (aim.power > 0.03) {
        roundRect(ctx, from.x - w / 2, barY, Math.max(8, w * aim.power), 8, 4);
        ctx.fill();
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      roundRect(ctx, from.x - w / 2, barY, w, 8, 4);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('POWER', from.x, barY - 8);
    }
  }
  drawTvBug(ctx, { ...world, score });
  drawTicker(ctx, world, now);
  void dt;
}

function drawSetPieceBanner(ctx, world) {
  const sp = world.setPiece;
  if (!sp) return;
  const label = sp.type === 'corner' ? 'CORNER!' : sp.type === 'freekick' ? 'FREE KICK!' : 'GOAL KICK';
  const team = sp.team === 'home' ? world.homeTeam : world.awayTeam;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(label, VIEW.width / 2, 210);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(label, VIEW.width / 2, 210);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${team.name} to take it`, VIEW.width / 2, 252);
}

function drawTitle(ctx, world, now) {
  drawStands(ctx, now, 0.25, 0, 0);
  drawPitch(ctx);
  ctx.fillStyle = 'rgba(5,10,20,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('MAKE.FUN  •  STADION NUSANTARA', VIEW.width / 2, 84);
  // Gold rules framing the title.
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(VIEW.width / 2 - 210, 106, 420, 2);
  ctx.fillRect(VIEW.width / 2 - 210, 162, 420, 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 60px sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.strokeText('GARUDA SOCCER', VIEW.width / 2, 134);
  ctx.fillText('GARUDA SOCCER', VIEW.width / 2, 134);
  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#dfe8ff';
  ctx.fillText(`${world.homeTeam.name}  vs  ${world.awayTeam.name}`, VIEW.width / 2, 176);
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(`DIFFICULTY: ${world.difficulty.label}  •  2 HALVES OF 60 SECONDS`, VIEW.width / 2, 202);
  // Starting lineups, both sides, in shirt-number order.
  drawLineup(ctx, world, 'home', 130, 232);
  drawLineup(ctx, world, 'away', 570, 232);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText('Move: WASD or Arrow Keys  •  Sprint: Shift (uses stamina)', VIEW.width / 2, 424);
  ctx.fillText('Hold click to charge a shot  •  Pass: Space  •  Pause: P  •  Restart: R  •  Mute: M', VIEW.width / 2, 448);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Click or press Enter to kick off', VIEW.width / 2, 492);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#9fb2d8';
  ctx.fillText('Goals, replays, corners, free kicks and a roaring crowd', VIEW.width / 2, 524);
}

function drawLineup(ctx, world, side, x, y) {
  const team = side === 'home' ? world.homeTeam : world.awayTeam;
  const players = world.players
    .filter((p) => p.team === side)
    .sort((a, b) => a.number - b.number);
  ctx.textAlign = 'left';
  // Team colour chip with the club code, then the heading.
  ctx.fillStyle = team.shirt;
  roundRect(ctx, x, y - 11, 44, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(team.short, x + 22, y - 0.5);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STARTING XI', x + 52, y - 0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(x, y + 8, 260, 1);
  ctx.font = '13px sans-serif';
  players.forEach((p, i) => {
    const ry = y + 20 + i * 15.5;
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(String(p.number).padStart(2, ' '), x, ry);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${p.name}${p.role === 'goalkeeper' ? ' (GK)' : ''}`, x + 26, ry);
  });
}

function drawTeamSelect(ctx, view, now) {
  drawStands(ctx, now, 0.15, 0, 0);
  ctx.fillStyle = 'rgba(5,10,20,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('SELECT YOUR TEAMS', VIEW.width / 2, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('GARUDA SOCCER', VIEW.width / 2, 100);
  drawTeamRow(ctx, view, 0, 150, 'YOUR TEAM');
  drawTeamRow(ctx, view, 1, 306, 'OPPONENT');
  drawDifficultyRow(ctx, view, 470);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  roundRect(ctx, VIEW.width / 2 - 90, 528, 180, 42, 8);
  ctx.fillStyle = '#d7263d';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('KICK OFF', VIEW.width / 2, 550);
}

function drawDifficultyRow(ctx, view, y) {
  ctx.fillStyle = '#9fb2d8';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('D I F F I C U L T Y', VIEW.width / 2, y);
  const labels = ['AMATEUR', 'PRO', 'LEGEND'];
  const keys = ['amateur', 'pro', 'legend'];
  const bw = 130;
  const bh = 30;
  const gap = 12;
  const startX = VIEW.width / 2 - (bw * 3 + gap * 2) / 2;
  labels.forEach((label, i) => {
    const x = startX + i * (bw + gap);
    const by = y + 10;
    const selected = view.difficulty === keys[i];
    ctx.fillStyle = selected ? '#ffd23e' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, by, bw, bh, 15);
    ctx.fill();
    if (!selected) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.stroke();
    }
    ctx.fillStyle = selected ? '#1d211a' : '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(label, x + bw / 2, by + bh / 2 + 0.5);
  });
}

function drawTeamRow(ctx, view, row, y, label) {
  ctx.fillStyle = '#9fb2d8';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, 60, y - 8);
  const cardW = 196;
  const cardH = 140;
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
    // Shirt swatch, with the club's kit pattern clipped inside it.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(x + cardW / 2, y + 30, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + cardW / 2, y + 30, 20, 0, Math.PI * 2);
    ctx.clip();
    drawKitPattern(ctx, x + cardW / 2 - 20, y + 10, 40, 40, team);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(team.short, x + cardW / 2, y + 30.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(team.name, x + cardW / 2, y + 64);
    // Team ratings, as three bars the eye reads in a glance.
    const bars = [
      ['ATK', team.stats.attack, '#ffd23e'],
      ['DEF', team.stats.defense, '#37d67a'],
      ['SPD', team.stats.speed, '#5db9ff'],
    ];
    bars.forEach((bar, bi) => {
      const by = y + 82 + bi * 14;
      ctx.fillStyle = '#9fb2d8';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(bar[0], x + 16, by + 3);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x + 48, by - 3, 110, 7);
      ctx.fillStyle = bar[2];
      ctx.fillRect(x + 48, by - 3, (110 * bar[1]) / 100, 7);
      ctx.fillStyle = '#ffffff';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(bar[1]), x + cardW - 14, by + 3);
    });
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#9fb2d8';
    ctx.textAlign = 'center';
    ctx.fillText(activeRow && selected ? '▼ selected' : '', x + cardW / 2, y + 132);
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
  // A quiet panel behind the stats, and the substitutions moved below
  // it: the header used to collide with the last stats row.
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  roundRect(ctx, VIEW.width / 2 - 230, 262, 460, 158, 12);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();
  drawStatsBlock(ctx, world, 300);
  // Half-time changes, one line per side.
  if (world.subs.length > 0) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('SUBSTITUTIONS', VIEW.width / 2, 440);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#dfe8ff';
    const lines = ['home', 'away'].map((side) => {
      const subs = world.subs.filter((s) => s.team === side);
      if (subs.length === 0) return null;
      const team = side === 'home' ? world.homeTeam : world.awayTeam;
      return `${team.short}: ` + subs.map((s) => `${s.in} ${s.inNumber} on for ${s.out}`).join('  •  ');
    }).filter(Boolean);
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 462 + i * 20));
  }
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('Press Enter for the second half — teams swap ends', VIEW.width / 2, 500);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(5,10,20,0.80)';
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
    268,
  );
  // Man of the Match: the player who did the most, by goals, saves
  // and tackles, with the award line under the result.
  const motm = manOfTheMatch(world);
  // A quiet panel behind the award and the stats, so the ceremony
  // reads as a broadcast card instead of loose text on the pitch.
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  roundRect(ctx, VIEW.width / 2 - 230, 282, 460, 158, 12);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();
  if (motm) {
    const team = motm.team === 'home' ? world.homeTeam : world.awayTeam;
    const detail = motm.role === 'goalkeeper'
      ? `${motm.saves} save${motm.saves === 1 ? '' : 's'}`
      : `${motm.goals} goal${motm.goals === 1 ? '' : 's'}`;
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(`MAN OF THE MATCH  •  ${motm.name} (${team.short})  •  ${detail}`, VIEW.width / 2, 300);
  }
  // Stats start a touch lower than half-time's, so the winner line and
  // the GRD/KMD header never crowd each other.
  drawStatsBlock(ctx, world, 348);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('Press R to play again', VIEW.width / 2, 470);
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
  ctx.fillStyle = 'rgba(255,210,62,0.5)';
  ctx.fillRect(VIEW.width / 2 - 100, y - 14, 200, 1);
}

export function drawWorld(ctx, world, view, now, dt) {
  ctx.save();
  updateCamera(world.ball ? world.ball.x : VIEW.width / 2, dt);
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
    // Confetti rains on a win for as long as the ceremony screen shows.
    if (world.score.home !== world.score.away && confetti.length < 60) {
      spawnGoalConfetti(120 + Math.random() * 720, 60);
    }
    drawConfetti(ctx, dt);
  } else if (view.screen === 'paused') {
    drawMatchScene(ctx, world, now, dt, null, true);
    ctx.fillStyle = 'rgba(5,10,20,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // A proper pause card: score, and every control at a glance.
    const pw = 380;
    const ph = 236;
    const px = VIEW.width / 2 - pw / 2;
    const py = VIEW.height / 2 - ph / 2;
    ctx.fillStyle = 'rgba(8,16,32,0.95)';
    roundRect(ctx, px, py, pw, ph, 14);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(px + 24, py, pw - 48, 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, py + 44);
    drawScoreLine(ctx, world, py + 92);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#dfe8ff';
    const pauseLines = [
      'P — Resume',
      `M — Sound: ${view.muted ? 'OFF' : 'ON'}`,
      'R — Restart match',
      'Hold click — Charge a shot  •  Space — Pass',
    ];
    pauseLines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, py + 132 + i * 24));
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
    if (world.phase === 'setpiece') {
      drawSetPieceBanner(ctx, world);
    }
  }
  ctx.restore();
}
