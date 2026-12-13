// input.js — keyboard, mouse and touch. Held directions feed the explorer's
// smooth movement; a click or tap steers toward that side of the lantern;
// the on-screen pad mirrors the arrow keys for mouse-only players.

import { DIRS } from './maze-gen.js';

const KEY_TO_DIR = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export function directionFromKey(code) {
  const index = KEY_TO_DIR[code];
  return index === undefined ? null : DIRS[index];
}

/**
 * Wire all input to game callbacks:
 * { onDirectionHeld(dir|null), onAction(name), onSteer(dx,dy), onAnyGesture() }
 * Actions: 'confirm', 'pause', 'restart', 'mute'.
 */
export function attachInput(canvas, callbacks) {
  const held = [];

  function currentHeldDirection() {
    return held.length ? DIRS[held[held.length - 1]] : null;
  }

  window.addEventListener('keydown', (event) => {
    const dirIndex = KEY_TO_DIR[event.code];
    if (dirIndex !== undefined) {
      event.preventDefault();
      callbacks.onAnyGesture();
      if (!held.includes(dirIndex)) held.push(dirIndex);
      callbacks.onDirectionHeld(currentHeldDirection());
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') { event.preventDefault(); callbacks.onAnyGesture(); callbacks.onAction('confirm'); }
    else if (event.code === 'KeyP' || event.code === 'Escape') callbacks.onAction('pause');
    else if (event.code === 'KeyR') callbacks.onAction('restart');
    else if (event.code === 'KeyM') callbacks.onAction('mute');
  });

  window.addEventListener('keyup', (event) => {
    const dirIndex = KEY_TO_DIR[event.code];
    if (dirIndex === undefined) return;
    const at = held.indexOf(dirIndex);
    if (at >= 0) held.splice(at, 1);
    callbacks.onDirectionHeld(currentHeldDirection());
  });

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    callbacks.onAnyGesture();
    const point = canvasPoint(event);
    callbacks.onCanvasTap(point.x, point.y);
  });

  for (const button of document.querySelectorAll('[data-dir]')) {
    const dir = DIRS[Number(button.dataset.dir)];
    const press = (event) => { event.preventDefault(); callbacks.onAnyGesture(); callbacks.onDirectionHeld(dir); };
    const release = () => callbacks.onDirectionHeld(currentHeldDirection());
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('pointercancel', release);
  }
  for (const button of document.querySelectorAll('[data-action]')) {
    button.addEventListener('click', () => { callbacks.onAnyGesture(); callbacks.onAction(button.dataset.action); });
  }
}

/** Dominant-axis direction from the explorer toward a tapped point. */
export function steerDirection(dx, dy) {
  if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? DIRS[1] : DIRS[3];
  return dy > 0 ? DIRS[2] : DIRS[0];
}
