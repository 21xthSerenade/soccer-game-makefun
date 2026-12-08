// Garuda Soccer: game loop, screens and wiring.
// Screens: team select -> title -> match (play, goal, replay, half-time,
// full-time) -> restart. The match itself lives in world.js.

import { DIFFICULTY_ORDER, PITCH, TEAMS, VIEW } from './config.js';
import { createInput } from './input.js';
import { difficultyButtonAt, drawWorld, projectPoint, spawnGoalConfetti, unprojectPoint } from './render.js';
import { playSound, setMuted, unlockSound } from './sound.js';
import { autopilot, stageScene } from './shots.js';
import { createWorld, resetKickoff, startMatch, startSecondHalf, updateWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const demoMode = params.get('demo') === '1';
const seed = shotName ? 7 : (Date.now() % 2147483647);

const input = createInput(canvas);

const view = {
  screen: 'select',
  selectedHome: 0,
  selectedAway: 1,
  selectRow: 0,
  difficulty: 'pro',
  shake: 0,
  muted: false,
};

let world = createWorld(seed, view.selectedHome, view.selectedAway, view.difficulty);
let prevPhase = world.phase;
let now = 0;
let lastTime = performance.now();
let muted = false;

// Debug handle for the screenshot/play-test tool (read-only state).
window.__garuda = {
  get world() {
    return world;
  },
  get view() {
    return view;
  },
};

function teamCardAt(x, y) {
  const cardW = 196;
  const cardH = 140;
  const gap = 12;
  for (let row = 0; row < 2; row++) {
    const top = row === 0 ? 150 : 306;
    if (y < top || y > top + cardH) continue;
    for (let i = 0; i < TEAMS.length; i++) {
      const left = 60 + i * (cardW + gap);
      if (x >= left && x <= left + cardW) return { row, index: i };
    }
  }
  return null;
}

function kickOffButtonAt(x, y) {
  return x >= VIEW.width / 2 - 90 && x <= VIEW.width / 2 + 90 && y >= 528 && y <= 570;
}

function rebuildWorld() {
  world = createWorld(seed, view.selectedHome, view.selectedAway, view.difficulty);
  prevPhase = world.phase;
}

function beginMatch() {
  rebuildWorld();
  startMatch(world);
  view.screen = 'play';
  input.clearPresses();
  unlockSound();
}

function handleSelectInput() {
  if (input.diffPressed) {
    view.difficulty = DIFFICULTY_ORDER[input.diffPressed - 1];
    input.diffPressed = 0;
    rebuildWorld();
    playSound('click');
  }
  if (input.consumePress('shootPressed')) {
    if (kickOffButtonAt(input.aimX, input.aimY)) {
      playSound('click');
      beginMatch();
      return;
    }
    const diffHit = difficultyButtonAt(input.aimX, input.aimY);
    if (diffHit >= 0) {
      view.difficulty = DIFFICULTY_ORDER[diffHit];
      rebuildWorld();
      playSound('click');
      return;
    }
    const hit = teamCardAt(input.aimX, input.aimY);
    if (hit) {
      view.selectRow = hit.row;
      if (hit.row === 0) {
        view.selectedHome = hit.index;
        if (view.selectedHome === view.selectedAway) {
          view.selectedAway = (view.selectedAway + 1) % TEAMS.length;
        }
      } else {
        view.selectedAway = hit.index;
        if (view.selectedAway === view.selectedHome) {
          view.selectedHome = (view.selectedHome + 1) % TEAMS.length;
        }
      }
      rebuildWorld();
      playSound('click');
    }
  }
  if (input.consumePress('startPressed')) {
    playSound('click');
    beginMatch();
  }
}

function handleTitleInput() {
  if (input.consumePress('shootPressed') || input.consumePress('startPressed')) {
    playSound('click');
    beginMatch();
  }
}

function handleHalftimeInput() {
  if (input.consumePress('shootPressed') || input.consumePress('startPressed')) {
    startSecondHalf(world);
    view.screen = 'play';
    input.clearPresses();
    playSound('whistle');
  }
}

function handleFulltimeInput() {
  if (input.consumePress('restartPressed') || input.consumePress('shootPressed')) {
    view.screen = 'select';
    rebuildWorld();
    input.clearPresses();
  }
}

function update(dt) {
  input.poll();
  if (input.consumePress('mutePressed')) {
    muted = !muted;
    setMuted(muted);
    view.muted = muted;
  }
  if (view.screen === 'select') {
    handleSelectInput();
    return;
  }
  if (view.screen === 'title') {
    handleTitleInput();
    return;
  }
  if (view.screen === 'halftime') {
    handleHalftimeInput();
    return;
  }
  if (view.screen === 'fulltime') {
    handleFulltimeInput();
    return;
  }
  // In-match screens. Check paused first: the pause key must not be
  // consumed by the pause-to-pause branch while we are already paused.
  if (view.screen === 'paused') {
    if (input.consumePress('pausePressed')) {
      world.phase = 'play';
      view.screen = 'play';
    }
    return;
  }
  if (input.consumePress('pausePressed') && world.phase === 'play') {
    world.phase = 'paused';
    view.screen = 'paused';
    return;
  }
  if (input.consumePress('restartPressed')) {
    beginMatch();
    return;
  }
  if (demoMode) autopilot(world, input, dt);
  // The mouse aim is in screen pixels; the broadcast camera projects
  // world ground to the screen, so convert the aim back to world
  // coordinates before the world reads it, then restore it.
  const aimSX = input.aimX;
  const aimSY = input.aimY;
  const aimW = unprojectPoint(aimSX, aimSY);
  input.aimX = aimW.x;
  input.aimY = aimW.y;
  updateWorld(world, input, dt);
  input.aimX = aimSX;
  input.aimY = aimSY;
  if (world.phase === 'goal' && prevPhase !== 'goal') {
    // Confetti bursts just inside the goal that was scored in.
    const goalX = world.lastScorer && world.lastScorer.team === 'home' ? PITCH.right - 8 : PITCH.left + 8;
    const goalScreen = projectPoint(goalX, 300);
    spawnGoalConfetti(goalScreen.x, goalScreen.y);
    view.shake = 12;
  }
  if (world.phase === 'halftime' && prevPhase !== 'halftime') {
    view.screen = 'halftime';
  }
  if (world.phase === 'fulltime' && prevPhase !== 'fulltime') {
    view.screen = 'fulltime';
    // A win rains confetti over the full-time ceremony.
    if (world.score.home !== world.score.away) {
      for (const fx of [240, 480, 720]) spawnGoalConfetti(fx, 80);
    }
  }
  prevPhase = world.phase;
  view.shake = Math.max(0, view.shake - dt * 22);
  while (world.soundEvents.length > 0) {
    const name = world.soundEvents.shift();
    playSound(name);
    // A big save shakes the frame, like a goal does.
    if (name === 'save') view.shake = Math.max(view.shake, 5);
  }
}

function frame(time) {
  const dt = Math.min(0.05, Math.max(0, (time - lastTime) / 1000));
  lastTime = time;
  now += dt;
  update(dt);
  drawWorld(ctx, world, view, now, dt);
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot staging: fixed scenes, no team select.
  const sceneWorld = world;
  stageScene(sceneWorld, shotName);
  world = sceneWorld;
  view.screen = shotName === 'title' ? 'title' : 'play';
  if (shotName === 'goal') view.shake = 6;
  if (shotName === 'end') view.screen = 'fulltime';
} else {
  view.screen = 'select';
}

requestAnimationFrame(frame);
