// Keyboard + mouse input for the human player.
// WASD/arrows move, mouse aims, left click shoots toward the cursor,
// Space passes to a teammate, Shift sprints (stamina), P pauses, R restarts.

import { KEYS } from './config.js';

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    aimX: 0,
    aimY: 0,
    shootPressed: false,
    passPressed: false,
    pausePressed: false,
    restartPressed: false,
    startPressed: false,
    mutePressed: false,
    mouseDown: false,
    hasMouse: false,
    diffPressed: 0,
  };

  function keyIn(list) {
    for (const k of list) if (keys.has(k)) return true;
    return false;
  }

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (KEYS.pass.includes(event.code)) {
      input.passPressed = true;
      event.preventDefault();
    }
    if (KEYS.pause.includes(event.code)) input.pausePressed = true;
    if (KEYS.restart.includes(event.code)) input.restartPressed = true;
    if (KEYS.start.includes(event.code)) input.startPressed = true;
    if (KEYS.mute.includes(event.code)) input.mutePressed = true;
    if (KEYS.diff1.includes(event.code)) input.diffPressed = 1;
    if (KEYS.diff2.includes(event.code)) input.diffPressed = 2;
    if (KEYS.diff3.includes(event.code)) input.diffPressed = 3;
    if (KEYS.up.includes(event.code) || KEYS.down.includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event.clientX, event.clientY);
    input.aimX = p.x;
    input.aimY = p.y;
    input.hasMouse = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const p = canvasPoint(event.clientX, event.clientY);
    input.aimX = p.x;
    input.aimY = p.y;
    input.mouseDown = true;
    input.shootPressed = true;
    input.hasMouse = true;
  });
  canvas.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  // Read the held state into move/sprint each frame. Edge presses are
  // consumed by the world with consumePress().
  input.poll = function poll() {
    let mx = 0;
    let my = 0;
    if (keyIn(KEYS.left)) mx -= 1;
    if (keyIn(KEYS.right)) mx += 1;
    if (keyIn(KEYS.up)) my -= 1;
    if (keyIn(KEYS.down)) my += 1;
    if (mx !== 0 && my !== 0) {
      const len = Math.sqrt(mx * mx + my * my);
      mx /= len;
      my /= len;
    }
    input.moveX = mx;
    input.moveY = my;
    input.sprint = keyIn(KEYS.sprint);
  };

  input.consumePress = function consumePress(name) {
    if (input[name]) {
      input[name] = false;
      return true;
    }
    return false;
  };

  input.clearPresses = function clearPresses() {
    input.shootPressed = false;
    input.passPressed = false;
    input.pausePressed = false;
    input.restartPressed = false;
    input.startPressed = false;
    input.mutePressed = false;
    input.diffPressed = 0;
  };

  return input;
}
