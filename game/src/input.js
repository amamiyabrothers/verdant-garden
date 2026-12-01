// Keyboard + mouse for VERDANT, in the playfield's logical 1280x720 coordinates.
// The loop reads actions once per frame (takeActions) so a key press fires exactly once,
// while the pointer state (position, held button, fresh click) is live for watering and
// for clicking beds, packets, aphids and the pond.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;
export const ACTION_RESTART = 1 << 2;
export const ACTION_HARVEST = 1 << 3;
export const ACTION_WATER = 1 << 4;

/** Key names that plant each crop, in CROP_ORDER. */
const PLANT_KEYS = ['1', '2', '3', '4'];

export function createInput(canvas) {
  const pressed = new Set();
  let actions = 0;
  /** Index into CROP_ORDER of a plant key pressed this frame, or -1. */
  let plantRequest = -1;
  /** Selection move requested this frame: { dx, dy }, consumed by takeMove. */
  let moveRequest = { dx: 0, dy: 0 };

  const pointer = {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    down: false,
    /** A fresh press this frame, with its logical coordinates; consumed by takeClick. */
    clicked: false,
    clickX: 0,
    clickY: 0,
  };

  /** Canvas pixels to logical playfield coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * FIELD.width,
      y: ((clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function onKeyDown(event) {
    const key = event.key;
    if (key === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
      return;
    }
    if (key === ' ' || key === 'Spacebar') {
      actions |= ACTION_HARVEST;
      event.preventDefault();
      return;
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      actions |= ACTION_PAUSE;
      event.preventDefault();
      return;
    }
    if (key === 'r' || key === 'R') {
      actions |= ACTION_RESTART;
      return;
    }
    if (key === 'w' || key === 'W') {
      actions |= ACTION_WATER;
      return;
    }
    if (key === 'm' || key === 'M') {
      // Handled by main (mute toggle) through the same keydown stream.
      return;
    }
    const plantIndex = PLANT_KEYS.indexOf(key);
    if (plantIndex !== -1) {
      plantRequest = plantIndex;
      event.preventDefault();
      return;
    }
    const lower = key.toLowerCase();
    // W waters the selected bed (handled above), so it never moves the selection:
    // up is ArrowUp only, the other directions take A / S / D as well as the arrows.
    if (lower === 'arrowleft' || lower === 'a') moveRequest.dx = -1;
    else if (lower === 'arrowright' || lower === 'd') moveRequest.dx = 1;
    else if (lower === 'arrowup') moveRequest.dy = -1;
    else if (lower === 'arrowdown' || lower === 's') moveRequest.dy = 1;
    else return;
    event.preventDefault();
  }

  function onKeyUp(event) {
    pressed.delete(event.key);
  }

  function onPointerDown(event) {
    const point = toLogical(event.clientX, event.clientY);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.down = true;
    pointer.clicked = true;
    pointer.clickX = point.x;
    pointer.clickY = point.y;
    event.preventDefault();
  }

  function onPointerMove(event) {
    const point = toLogical(event.clientX, event.clientY);
    pointer.x = point.x;
    pointer.y = point.y;
  }

  function onPointerUp() {
    pointer.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  return {
    pointer,
    /** The action bitmask pressed since the last call; reading clears it. */
    takeActions() {
      const value = actions;
      actions = 0;
      return value;
    },
    /** The crop index of a plant key pressed since the last call, or -1. */
    takePlant() {
      const value = plantRequest;
      plantRequest = -1;
      return value;
    },
    /** The selection move requested since the last call; reading clears it. */
    takeMove() {
      const value = moveRequest;
      moveRequest = { dx: 0, dy: 0 };
      return value;
    },
    /** The fresh click since the last call, or null; reading clears it. */
    takeClick() {
      if (!pointer.clicked) return null;
      pointer.clicked = false;
      return { x: pointer.clickX, y: pointer.clickY };
    },
  };
}
