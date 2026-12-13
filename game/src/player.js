// player.js — the lantern-bearer: smooth cell-to-cell movement with input
// buffering, so a turn pressed a hair early still takes the corner.

import { canMove, cellKey } from './maze-gen.js';

export const PLAYER_SPEED = 5.4; // cells per second at full flame
export const PLAYER_SPEED_DARK = 3.6; // groping along when the oil is gone

export function createPlayer(start) {
  return {
    cellX: start.x, cellY: start.y, // logical cell (the one being left / entered)
    x: start.x, y: start.y, // smooth position in cell units
    targetX: start.x, targetY: start.y,
    moving: false,
    facing: 'east',
    heldDir: null, // direction currently held by the player
    queuedDir: null, // last tapped direction, consumed at the next junction
    invulnerableFor: 0,
    bumpFlash: 0,
    walkPhase: 0,
  };
}

export function playerCell(player) {
  return { x: Math.round(player.x), y: Math.round(player.y) };
}

/**
 * Advance the explorer by dt seconds. `isBlocked(x, y)` lets the game veto a
 * cell (the locked exit gate). Returns events: { enteredCell, bumped }.
 */
export function updatePlayer(player, maze, dt, { speed, isBlocked }) {
  const events = { enteredCell: null, bumped: false };
  player.invulnerableFor = Math.max(0, player.invulnerableFor - dt);
  player.bumpFlash = Math.max(0, player.bumpFlash - dt * 4);

  if (!player.moving) {
    const wanted = player.heldDir || player.queuedDir;
    if (wanted) {
      player.facing = wanted.name;
      const nx = player.cellX + wanted.dx;
      const ny = player.cellY + wanted.dy;
      if (canMove(maze, player.cellX, player.cellY, wanted) && !isBlocked(nx, ny)) {
        player.targetX = nx;
        player.targetY = ny;
        player.moving = true;
        player.queuedDir = null;
      } else {
        // A wall (or the locked gate): thud, flash, and drop the queued tap
        // so holding into a wall does not machine-gun the bump sound.
        events.bumped = true;
        events.bumpCell = { x: nx, y: ny };
        player.bumpFlash = 1;
        player.queuedDir = null;
        player.heldDir = null;
      }
    }
  }

  if (player.moving) {
    const dx = player.targetX - player.x;
    const dy = player.targetY - player.y;
    const distance = Math.hypot(dx, dy);
    const step = speed * dt;
    player.walkPhase += dt * speed * 2.4;
    if (step >= distance) {
      player.x = player.targetX;
      player.y = player.targetY;
      player.cellX = player.targetX;
      player.cellY = player.targetY;
      player.moving = false;
      events.enteredCell = { x: player.cellX, y: player.cellY };
    } else {
      player.x += (dx / distance) * step;
      player.y += (dy / distance) * step;
    }
  }
  return events;
}

/** Lantern sight radius in cells: generous with oil, a candle-stub without. */
export function lanternRadius(oil) {
  if (oil <= 0) return 1.15;
  return 1.6 + (Math.min(100, oil) / 100) * 2.1; // 1.6 .. 3.7 cells
}

/** Mark every cell inside the lantern radius as explored (the map fills). */
export function revealAround(explored, maze, cx, cy, radius) {
  const r = Math.ceil(radius);
  for (let y = Math.floor(cy) - r; y <= Math.floor(cy) + r; y++) {
    for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x++) {
      if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= radius + 0.35) explored.add(cellKey(x, y));
    }
  }
}
