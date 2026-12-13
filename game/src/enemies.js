// enemies.js — wraiths: pale patrols that drift the corridors and turn
// hunter when your lantern-light reaches them. They are faster in the dark,
// so letting the oil die is a real risk, not just a smaller view.

import { bfsDistances, cellAt, cellKey, openNeighbours, seededRng } from './maze-gen.js';

export function createWraiths(maze, count, speed, seed) {
  const rng = seededRng(seed ^ 0x51ab);
  const dist = bfsDistances(maze, maze.start);
  const far = maze.cells
    .filter((cell) => (dist.get(cellKey(cell.x, cell.y)) ?? 0) >= 10)
    .filter((cell) => !(cell.x === maze.exit.x && cell.y === maze.exit.y));
  const wraiths = [];
  for (let i = 0; i < count && far.length; i++) {
    const cell = far[Math.floor(rng() * far.length)];
    wraiths.push({
      cellX: cell.x, cellY: cell.y,
      x: cell.x, y: cell.y,
      targetX: cell.x, targetY: cell.y,
      moving: false,
      speed: speed * (0.9 + rng() * 0.25),
      lastDir: null,
      wobble: rng() * Math.PI * 2,
      hunting: false,
    });
  }
  return wraiths;
}

function chooseWraithStep(wraith, maze, playerCell, rng) {
  const here = cellAt(maze, wraith.cellX, wraith.cellY);
  const options = openNeighbours(maze, here);
  if (options.length === 0) return null;
  const distToPlayer = bfsDistances(maze, playerCell);
  const myDist = distToPlayer.get(cellKey(here.x, here.y)) ?? Infinity;
  wraith.hunting = myDist <= 6;
  if (wraith.hunting) {
    // Greedy descent on the BFS field: a true shortest-path hunter.
    let best = null;
    let bestDist = Infinity;
    for (const option of options) {
      const d = distToPlayer.get(cellKey(option.cell.x, option.cell.y)) ?? Infinity;
      if (d < bestDist) { bestDist = d; best = option; }
    }
    return best;
  }
  const forward = options.filter((o) => !wraith.lastDir || o.dir.name !== oppositeName(wraith.lastDir));
  const pool = forward.length ? forward : options;
  return pool[Math.floor(rng() * pool.length)];
}

function oppositeName(name) {
  return { north: 'south', south: 'north', east: 'west', west: 'east' }[name];
}

export function updateWraiths(wraiths, maze, dt, playerCell, { darkBoost, rng }) {
  for (const wraith of wraiths) {
    wraith.wobble += dt * 3;
    if (!wraith.moving) {
      const step = chooseWraithStep(wraith, maze, playerCell, rng);
      if (!step) continue;
      wraith.targetX = step.cell.x;
      wraith.targetY = step.cell.y;
      wraith.lastDir = step.dir.name;
      wraith.moving = true;
    }
    const dx = wraith.targetX - wraith.x;
    const dy = wraith.targetY - wraith.y;
    const distance = Math.hypot(dx, dy);
    const stepSize = wraith.speed * darkBoost * dt;
    if (stepSize >= distance) {
      wraith.x = wraith.targetX;
      wraith.y = wraith.targetY;
      wraith.cellX = wraith.targetX;
      wraith.cellY = wraith.targetY;
      wraith.moving = false;
    } else if (distance > 0) {
      wraith.x += (dx / distance) * stepSize;
      wraith.y += (dy / distance) * stepSize;
    }
  }
}

export function wraithTouchesPlayer(wraiths, player) {
  return wraiths.some((w) => Math.hypot(w.x - player.x, w.y - player.y) < 0.55);
}
