// maze-gen.js — seeded maze generation and grid pathfinding.
// A maze is { cols, rows, cells, start, exit } where each cell is
// { x, y, walls: [north, east, south, west] } (true = wall standing).

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];

export function cellKey(x, y) {
  return x + ',' + y;
}

/** Deterministic PRNG (mulberry32) so a seed always builds the same maze. */
export function seededRng(seed) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith(rng, list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function blankCells(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true] });
    }
  }
  return cells;
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

/** Open neighbours of a cell: [{ dir, cell }] for every direction with no wall. */
export function openNeighbours(maze, cell) {
  const out = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    if (next) out.push({ dir, cell: next });
  }
  return out;
}

export function canMove(maze, x, y, dir) {
  const cell = cellAt(maze, x, y);
  if (!cell || cell.walls[dir.wall]) return false;
  return cellAt(maze, x + dir.dx, y + dir.dy) !== null;
}

/**
 * Recursive-backtracker maze, then a light "braid": a few dead-end walls are
 * knocked through so the maze has loops — a wrong turn can loop back instead
 * of always forcing a full backtrack, and wraiths get alternate routes too.
 */
export function generateMaze(cols, rows, seed, braidChance = 0.14) {
  const rng = seededRng(seed);
  const maze = { cols, rows, cells: blankCells(cols, rows), start: null, exit: null };
  const visited = new Set();
  const start = { x: 0, y: rows - 1 };
  const stack = [cellAt(maze, start.x, start.y)];
  visited.add(cellKey(start.x, start.y));

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const next = cellAt(maze, current.x + dir.dx, current.y + dir.dy);
      return next && !visited.has(cellKey(next.x, next.y));
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(rng() * options.length)];
    const next = cellAt(maze, current.x + dir.dx, current.y + dir.dy);
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    visited.add(cellKey(next.x, next.y));
    stack.push(next);
  }

  braidDeadEnds(maze, rng, braidChance);

  maze.start = start;
  maze.exit = farthestCell(maze, start);
  return maze;
}

function braidDeadEnds(maze, rng, braidChance) {
  for (const cell of maze.cells) {
    const open = openNeighbours(maze, cell).length;
    if (open !== 1 || rng() > braidChance) continue;
    const walled = DIRS.filter((dir) => {
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      return cell.walls[dir.wall] && next;
    });
    if (walled.length === 0) continue;
    const dir = walled[Math.floor(rng() * walled.length)];
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
  }
}

/** Breadth-first distances (in steps) from a cell to every reachable cell. */
export function bfsDistances(maze, from) {
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [cellAt(maze, from.x, from.y)];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist.get(cellKey(cell.x, cell.y));
    for (const { cell: next } of openNeighbours(maze, cell)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

/** Shortest path (list of {x,y}, start first) or null when unreachable. */
export function bfsPath(maze, from, to) {
  const parent = new Map([[cellKey(from.x, from.y), null]]);
  const queue = [cellAt(maze, from.x, from.y)];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const { cell: next } of openNeighbours(maze, cell)) {
      const key = cellKey(next.x, next.y);
      if (!parent.has(key)) {
        parent.set(key, cell);
        queue.push(next);
      }
    }
  }
  if (!parent.has(cellKey(to.x, to.y))) return null;
  const path = [];
  let cursor = cellAt(maze, to.x, to.y);
  while (cursor) {
    path.push({ x: cursor.x, y: cursor.y });
    cursor = parent.get(cellKey(cursor.x, cursor.y));
  }
  return path.reverse();
}

export function farthestCell(maze, from) {
  const dist = bfsDistances(maze, from);
  let best = { x: from.x, y: from.y };
  let bestDist = -1;
  for (const [key, d] of dist) {
    if (d > bestDist) {
      bestDist = d;
      const [x, y] = key.split(',').map(Number);
      best = { x, y };
    }
  }
  return best;
}

export function deadEndCells(maze) {
  return maze.cells.filter((cell) => openNeighbours(maze, cell).length === 1);
}

/**
 * Scatter items on reachable cells, spread out and away from start/exit.
 * spec: [{ type, count, minDist }] — returns [{ type, x, y, taken:false }].
 */
export function scatterItems(maze, seed, spec) {
  const rng = seededRng(seed ^ 0x9e3779b9);
  const dist = bfsDistances(maze, maze.start);
  const taken = new Set([cellKey(maze.start.x, maze.start.y), cellKey(maze.exit.x, maze.exit.y)]);
  const items = [];
  for (const entry of spec) {
    let pool = maze.cells.filter((cell) => {
      const key = cellKey(cell.x, cell.y);
      return !taken.has(key) && (dist.get(key) ?? 0) >= (entry.minDist ?? 3);
    });
    if (entry.deadEndsFirst) {
      const ends = new Set(deadEndCells(maze).map((c) => cellKey(c.x, c.y)));
      pool.sort((a, b) => Number(ends.has(cellKey(b.x, b.y))) - Number(ends.has(cellKey(a.x, a.y))));
      pool = pool.slice(0, Math.max(entry.count * 4, 6));
    }
    pool = shuffleWith(rng, pool);
    let placed = 0;
    for (const cell of pool) {
      if (placed >= entry.count) break;
      const tooClose = items.some((it) => Math.abs(it.x - cell.x) + Math.abs(it.y - cell.y) < 3);
      if (tooClose) continue;
      items.push({ type: entry.type, x: cell.x, y: cell.y, taken: false });
      taken.add(cellKey(cell.x, cell.y));
      placed++;
    }
  }
  return items;
}
