// shots.js — deterministic screenshot presets (?shot=title|play|level2|win
// &seed=1). Each preset drops the game into a real mid-run state — map half
// charted, HUD live, wraiths placed — so screenshots show actual gameplay
// exactly as a player would meet it, reproducibly.

import { bfsPath, cellKey } from './maze-gen.js';
import { revealAround } from './player.js';

export function parseShotRequest(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed'));
  return {
    shot: ['title', 'play', 'level2', 'win'].includes(shot) ? shot : null,
    seed: Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : null,
  };
}

function placePlayerOnPath(state, fraction) {
  const path = bfsPath(state.maze, state.maze.start, state.maze.exit);
  const index = Math.min(path.length - 2, Math.max(1, Math.floor(path.length * fraction)));
  const here = path[index];
  state.player.cellX = here.x;
  state.player.cellY = here.y;
  state.player.x = here.x;
  state.player.y = here.y;
  state.player.targetX = here.x;
  state.player.targetY = here.y;
  state.player.facing = 'east';
  // Chart the map along the route walked so far, lantern-width.
  for (let i = 0; i <= index; i++) {
    revealAround(state.explored, state.maze, path[i].x, path[i].y, 2.6);
  }
  return { path, index };
}

function scoutExit(state) {
  revealAround(state.explored, state.maze, state.maze.exit.x, state.maze.exit.y, 2.2);
}

function takeNearbyItems(state, maxTaken) {
  let taken = 0;
  for (const item of state.items) {
    if (taken >= maxTaken) break;
    if ((item.type === 'coin' || item.type === 'gem') && state.explored.has(cellKey(item.x, item.y))) {
      item.taken = true;
      taken++;
    }
  }
}

function parkWraithNear(state, path, index, ahead) {
  if (!state.wraiths.length) return;
  const spot = path[Math.min(path.length - 1, index + ahead)];
  const wraith = state.wraiths[0];
  wraith.cellX = spot.x; wraith.cellY = spot.y;
  wraith.x = spot.x; wraith.y = spot.y;
  wraith.targetX = spot.x; wraith.targetY = spot.y;
  wraith.hunting = true;
  revealAround(state.explored, state.maze, spot.x, spot.y, 2.2);
}

/** helpers: { startLevel(index), refreshExitDistance() } from main.js. */
export function applyShotPreset(state, shot, helpers) {
  state.frozen = true;
  if (shot === 'title') {
    helpers.startLevel(0);
    state.mode = 'title';
    // Chart the escape route so the title backdrop shows a real, readable maze.
    for (const cell of bfsPath(state.maze, state.maze.start, state.maze.exit)) {
      revealAround(state.explored, state.maze, cell.x, cell.y, 2.4);
    }
    scoutExit(state);
    return;
  }
  if (shot === 'play') {
    helpers.startLevel(2); // Depth 3, Wraith Hollow: the full game on show.
    const { path, index } = placePlayerOnPath(state, 0.58);
    scoutExit(state);
    parkWraithNear(state, path, index, 5);
    takeNearbyItems(state, 6);
    for (const item of state.items) if (item.type === 'key') item.taken = true;
    state.mode = 'playing';
    state.keysHeld = 1;
    state.oil = 64;
    state.time = 47.3;
    state.totalTime = 171.8;
    state.steps = index + 41;
    state.totalSteps = 214;
    state.score = 640;
    state.hearts = 3;
    state.gemsCollected = 3;
    state.coinsCollected = 6;
    state.message = 'Brass key found — the EXIT gate is open!';
    state.messageT = 3;
    helpers.refreshExitDistance();
    return;
  }
  if (shot === 'level2') {
    helpers.startLevel(1); // Depth 2: locked gate, low oil, first wraith.
    const { path, index } = placePlayerOnPath(state, 0.42);
    scoutExit(state);
    parkWraithNear(state, path, index, 4);
    // Make sure a key is charted on the map so the goal reads at a glance.
    const key = state.items.find((item) => item.type === 'key');
    if (key) revealAround(state.explored, state.maze, key.x, key.y, 2.0);
    takeNearbyItems(state, 4);
    state.mode = 'playing';
    state.keysHeld = 0;
    state.oil = 37;
    state.time = 31.6;
    state.totalTime = 83.2;
    state.steps = index + 27;
    state.totalSteps = 96;
    state.score = 285;
    state.hearts = 2;
    state.gemsCollected = 1;
    state.coinsCollected = 4;
    state.message = 'The gate is locked — find the brass key!';
    state.messageT = 3;
    helpers.refreshExitDistance();
    return;
  }
  if (shot === 'win') {
    helpers.startLevel(4);
    const { path } = placePlayerOnPath(state, 0.97);
    scoutExit(state);
    for (const cell of path) revealAround(state.explored, state.maze, cell.x, cell.y, 3);
    state.player.cellX = state.maze.exit.x;
    state.player.cellY = state.maze.exit.y;
    state.player.x = state.maze.exit.x;
    state.player.y = state.maze.exit.y;
    state.keysHeld = state.keysNeeded;
    for (const item of state.items) if (item.type === 'key') item.taken = true;
    state.time = 155.9;
    state.steps = 116;
    state.oil = 41;
    state.score = 2840;
    state.totalTime = 486.4;
    state.totalSteps = 612;
    state.gemsCollected = 21;
    state.coinsCollected = 38;
    state.hearts = 2;
    state.levelStats = [
      { level: 1, name: 'The Shallows', time: 38.2, steps: 74 },
      { level: 2, name: 'The Locked Gate', time: 69.5, steps: 118 },
      { level: 3, name: 'Wraith Hollow', time: 94.1, steps: 141 },
      { level: 4, name: 'The Thirsty Dark', time: 128.7, steps: 163 },
      { level: 5, name: 'Heart of the Deep', time: 155.9, steps: 116 },
    ];
    state.mode = 'victory';
    helpers.refreshExitDistance();
  }
}
