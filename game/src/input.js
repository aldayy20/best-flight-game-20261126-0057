// Keyboard and mouse: the stick, the throttle, the toggles and the
// free-look. Keys are read as a held set every frame; edge-triggered
// actions (pause, camera, gear, flaps, mute, confirm) are taken once per
// press through takeActions(). The mouse drags the camera and the wheel
// is a throttle lever.
import { CONTROLS } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CAMERA = 4;
export const ACTION_GEAR = 8;
export const ACTION_FLAPS = 16;
export const ACTION_MUTE = 32;

function has(keys, code) {
  return keys.has(code);
}

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let lookDx = 0;
  let lookDy = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let wheelDelta = 0;
  let click = null; // the last mouse press, in canvas pixels, if any

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onMouseDown(e) {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    // A press is also a possible menu click: keep it in canvas pixels,
    // so the title screen can tell which line it landed on.
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  function onMouseMove(e) {
    if (!dragging) return;
    lookDx += e.clientX - lastX;
    lookDy += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
  }
  function onMouseUp() {
    dragging = false;
  }
  function onWheel(e) {
    e.preventDefault();
    wheelDelta += e.deltaY;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // The stick this frame: pitch -1..1 (up positive), roll -1..1.
  function stick() {
    let pitch = 0;
    let roll = 0;
    if (CONTROLS.pitchUp.some((c) => has(keys, c))) pitch += 1;
    if (CONTROLS.pitchDown.some((c) => has(keys, c))) pitch -= 1;
    if (CONTROLS.rollLeft.some((c) => has(keys, c))) roll -= 1;
    if (CONTROLS.rollRight.some((c) => has(keys, c))) roll += 1;
    return { pitch, roll };
  }

  function throttleKeys() {
    return {
      up: CONTROLS.throttleUp.some((c) => has(keys, c)),
      down: CONTROLS.throttleDown.some((c) => has(keys, c)),
    };
  }

  // One-shot actions since the last call, then the look and wheel deltas.
  function takeActions() {
    let actions = 0;
    if (CONTROLS.confirm.some((c) => pressed.has(c))) actions |= ACTION_CONFIRM;
    if (CONTROLS.pause.some((c) => pressed.has(c))) actions |= ACTION_PAUSE;
    if (pressed.has(CONTROLS.camera)) actions |= ACTION_CAMERA;
    if (pressed.has(CONTROLS.gear)) actions |= ACTION_GEAR;
    if (pressed.has(CONTROLS.flaps)) actions |= ACTION_FLAPS;
    if (pressed.has(CONTROLS.mute)) actions |= ACTION_MUTE;
    pressed.clear();
    const look = { dx: lookDx, dy: lookDy };
    lookDx = 0;
    lookDy = 0;
    const wheel = wheelDelta;
    wheelDelta = 0;
    return { actions, look, wheel };
  }

  // Menu keys: 1/2/3 pick a mission, click confirms too.
  function menuKey() {
    for (const code of ['Digit1', 'Digit2', 'Digit3']) {
      if (pressed.has(code)) return code;
    }
    return null;
  }
  // The last mouse press since the last call, then nothing.
  function takeClick() {
    const at = click;
    click = null;
    return at;
  }
  function clearPressed() {
    pressed.clear();
  }

  return { stick, throttleKeys, takeActions, menuKey, takeClick, clearPressed };
}
