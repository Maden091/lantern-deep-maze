// main.js — Lantern Deep game flow: run/level lifecycle, the update loop,
// pickups, wraith hits, scoring, best times, and wiring input to render.
// The maze, actors, map, sound and drawing live in their own modules.

import { bfsDistances, cellKey, generateMaze, scatterItems, seededRng } from './maze-gen.js';
import { LEVELS, SCORE_VALUES, itemScatterSpec, levelConfig } from './levels.js';
import { PLAYER_SPEED, PLAYER_SPEED_DARK, createPlayer, lanternRadius, playerCell, revealAround, updatePlayer } from './player.js';
import { createWraiths, updateWraiths, wraithTouchesPlayer } from './enemies.js';
import { OVERLAY_BUTTON, TITLE_PLAY_BUTTON, boardGeometry, drawScene } from './render.js';
import { SoundBank } from './audio.js';
import { attachInput, steerDirection } from './input.js';
import { applyShotPreset, parseShotRequest } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();
const shotRequest = parseShotRequest(window.location.search);

const state = createInitialState();
startLevel(0);
if (shotRequest.shot) {
  applyShotPreset(state, shotRequest.shot, { startLevel, refreshExitDistance });
}
attachInput(canvas, {
  onDirectionHeld: handleDirectionHeld,
  onAction: handleAction,
  onCanvasTap: handleCanvasTap,
  onAnyGesture: () => sound.unlockAudio(),
});
requestAnimationFrame(gameLoop);

function createInitialState() {
  const rng = seededRng(1234567);
  const motes = Array.from({ length: 70 }, () => ({
    x: rng() * 1280, y: rng() * 800, r: 0.8 + rng() * 1.8,
    speed: 0.6 + rng() * 1.6, phase: rng() * Math.PI * 2,
    drift: 4 + rng() * 10,
  }));
  return {
    mode: 'title',
    frozen: false,
    seedBase: shotRequest.seed ?? (Date.now() % 100000) + 7,
    levelIndex: 0,
    config: levelConfig(0),
    maze: null, items: [], wraiths: [], player: null,
    explored: new Set(),
    keysHeld: 0, keysNeeded: 0,
    oil: 100, time: 0, totalTime: 0, steps: 0, totalSteps: 0,
    score: 0, scoreAtLevelStart: 0, hearts: 3,
    gemsCollected: 0, coinsCollected: 0,
    levelStats: [], lastBonus: 0, nextLevelName: '', nextHint: '',
    message: '', messageT: 0, bumpCell: null,
    particles: [], floaters: [], motes,
    animT: 0, exitDistance: 0, compassAngle: 0,
    bestTime: null, muted: false, tapHoldT: 0,
    statusLine: '',
  };
}

function startRun() {
  state.score = 0;
  state.hearts = 3;
  state.totalTime = 0;
  state.totalSteps = 0;
  state.gemsCollected = 0;
  state.coinsCollected = 0;
  state.levelStats = [];
  state.oil = 100;
  state.seedBase = shotRequest.seed ?? (Date.now() % 100000) + 7;
  startLevel(0);
  state.mode = 'playing';
  showMessage(state.config.hint);
  announce('Depth 1, ' + state.config.name + '. ' + state.config.hint);
}

function startLevel(index) {
  state.levelIndex = index;
  state.config = levelConfig(index);
  const seed = state.seedBase + index * 1013;
  state.maze = generateMaze(state.config.cols, state.config.rows, seed, state.config.braidChance);
  state.items = scatterItems(state.maze, seed, itemScatterSpec(state.config));
  state.player = createPlayer(state.maze.start);
  state.wraiths = createWraiths(state.maze, state.config.wraiths, state.config.wraithSpeed, seed);
  state.explored = new Set();
  revealAround(state.explored, state.maze, state.maze.start.x, state.maze.start.y, lanternRadius(state.oil));
  state.keysHeld = 0;
  state.keysNeeded = state.config.keysNeeded;
  state.time = 0;
  state.steps = 0;
  state.scoreAtLevelStart = state.score;
  state.particles = [];
  state.floaters = [];
  state.bumpCell = null;
  state.bestTime = loadBestTime(index);
  refreshExitDistance();
}

function descendToNextLevel() {
  state.oil = Math.min(100, state.oil + 35); // a breather, not a refill
  startLevel(state.levelIndex + 1);
  state.mode = 'playing';
  showMessage(state.config.hint);
  announce('Depth ' + (state.levelIndex + 1) + ', ' + state.config.name + '. ' + state.config.hint);
}

function restartLevel() {
  state.score = state.scoreAtLevelStart;
  state.oil = Math.max(state.oil, 70);
  startLevel(state.levelIndex);
  state.mode = 'playing';
  showMessage('Depth restarted. The maze is the same; be smarter.');
}

function refreshExitDistance() {
  const here = playerCell(state.player);
  const dist = bfsDistances(state.maze, here);
  state.exitDistance = dist.get(cellKey(state.maze.exit.x, state.maze.exit.y)) ?? 0;
  state.compassAngle = Math.atan2(state.maze.exit.y - state.player.y, state.maze.exit.x - state.player.x);
}

function loadBestTime(index) {
  try {
    const value = Number(window.localStorage.getItem('lantern-deep-best-' + index));
    return value > 0 ? value : null;
  } catch { return null; }
}

function saveBestTime(index, seconds) {
  try {
    const previous = loadBestTime(index);
    if (!previous || seconds < previous) {
      window.localStorage.setItem('lantern-deep-best-' + index, String(seconds));
      state.bestTime = seconds;
    }
  } catch { /* private mode: best times simply do not persist */ }
}

function showMessage(text) {
  state.message = text;
  state.messageT = 3.2;
}

function announce(text) {
  const el = document.getElementById('status');
  if (el) el.textContent = text;
}

// ------------------------------------------------------------------- input

function handleDirectionHeld(dir) {
  if (!state.player) return;
  state.player.heldDir = dir;
  if (dir) state.player.queuedDir = dir;
  state.tapHoldT = 0;
}

function handleAction(action) {
  if (action === 'mute') {
    state.muted = sound.toggleMute();
    showMessage(state.muted ? 'Sound off' : 'Sound on');
    return;
  }
  if (action === 'pause') {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
    return;
  }
  if (action === 'restart') {
    if (['playing', 'paused', 'gameOver'].includes(state.mode)) restartLevel();
    return;
  }
  if (action === 'confirm') {
    if (state.mode === 'title' || state.mode === 'gameOver' || state.mode === 'victory') startRun();
    else if (state.mode === 'levelComplete') descendToNextLevel();
    else if (state.mode === 'paused') state.mode = 'playing';
  }
}

function pointInBox(x, y, box) {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

function handleCanvasTap(x, y) {
  if (state.mode === 'title') {
    if (pointInBox(x, y, TITLE_PLAY_BUTTON)) startRun();
    return;
  }
  if (['levelComplete', 'gameOver', 'victory', 'paused'].includes(state.mode)) {
    if (pointInBox(x, y, OVERLAY_BUTTON)) handleAction('confirm');
    return;
  }
  if (state.mode !== 'playing') return;
  const geo = boardGeometry(state.maze);
  const playerPx = geo.ox + (state.player.x + 0.5) * geo.cell;
  const playerPy = geo.oy + (state.player.y + 0.5) * geo.cell;
  const dir = steerDirection(x - playerPx, y - playerPy);
  if (dir) {
    state.player.heldDir = dir;
    state.player.queuedDir = dir;
    state.tapHoldT = 0.5; // a tap walks a few steps that way
  }
}

// ------------------------------------------------------------------ update

let lastTimestamp = null;
function gameLoop(timestamp) {
  const dt = lastTimestamp === null ? 0 : Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  updateGame(dt);
  drawScene(ctx, state);
  if (document.body.dataset.mode !== state.mode) document.body.dataset.mode = state.mode;
  requestAnimationFrame(gameLoop);
}

function updateGame(dt) {
  state.animT += dt;
  for (const mote of state.motes) {
    mote.y -= mote.drift * dt * 0.35;
    mote.x += Math.sin(state.animT * mote.speed + mote.phase) * dt * 6;
    if (mote.y < -4) mote.y = 804;
  }
  updateParticlesAndFloaters(dt);
  if (state.frozen || state.mode !== 'playing') return;

  state.time += dt;
  state.totalTime += dt;
  state.messageT = Math.max(0, state.messageT - dt);
  const wasLit = state.oil > 0;
  state.oil = Math.max(0, state.oil - state.config.oilDrainPerSecond * dt);
  if (wasLit && state.oil <= 0) {
    showMessage('The oil is gone — find a flask, and mind the wraiths!');
    sound.lockedSound();
  }
  if (state.tapHoldT > 0) {
    state.tapHoldT -= dt;
    if (state.tapHoldT <= 0) state.player.heldDir = null;
  }

  const gateLocked = state.keysHeld < state.keysNeeded;
  const events = updatePlayer(state.player, state.maze, dt, {
    speed: state.oil > 0 ? PLAYER_SPEED : PLAYER_SPEED_DARK,
    isBlocked: (x, y) => gateLocked && x === state.maze.exit.x && y === state.maze.exit.y,
  });
  revealAround(state.explored, state.maze, state.player.x, state.player.y, lanternRadius(state.oil));

  if (events.bumped) {
    state.bumpCell = events.bumpCell;
    const hitGate = gateLocked && events.bumpCell.x === state.maze.exit.x && events.bumpCell.y === state.maze.exit.y;
    if (hitGate) {
      sound.lockedSound();
      showMessage('Locked! ' + (state.keysNeeded - state.keysHeld) + ' brass key(s) still missing.');
    } else {
      sound.bumpSound();
      burstParticles(state.player.x, state.player.y, '#9fc6d8', 5, 0.5);
    }
  }
  if (events.enteredCell) onEnteredCell(events.enteredCell);

  updateWraiths(state.wraiths, state.maze, dt, playerCell(state.player), {
    darkBoost: state.oil > 0 ? 1 : 1.35,
    rng: Math.random,
  });
  if (state.player.invulnerableFor <= 0 && wraithTouchesPlayer(state.wraiths, state.player)) {
    onWraithHit();
  }
  refreshExitDistance();
}

function onEnteredCell(cell) {
  state.steps++;
  state.totalSteps++;
  sound.stepSound();
  const item = state.items.find((it) => !it.taken && it.x === cell.x && it.y === cell.y);
  if (item) collectItem(item);
  if (cell.x === state.maze.exit.x && cell.y === state.maze.exit.y && state.keysHeld >= state.keysNeeded) {
    completeLevel();
  }
}

function collectItem(item) {
  item.taken = true;
  const value = SCORE_VALUES[item.type] ?? 0;
  state.score += value;
  const labels = { coin: '+' + value, gem: '+' + value + ' gem!', oil: '+oil', key: 'BRASS KEY!' };
  const colors = { coin: '#ffd34d', gem: '#5ff2d0', oil: '#ff9a3d', key: '#ffe9a8' };
  state.floaters.push({ x: item.x, y: item.y, text: labels[item.type], color: colors[item.type], life: 1.2 });
  burstParticles(item.x, item.y, colors[item.type], 14, 1);
  if (item.type === 'coin') { state.coinsCollected++; sound.coinSound(); }
  if (item.type === 'gem') { state.gemsCollected++; sound.gemSound(); }
  if (item.type === 'oil') {
    state.oil = Math.min(100, state.oil + 38);
    sound.oilSound();
    showMessage('Oil flask! Lantern refilled to ' + Math.ceil(state.oil) + '%.');
  }
  if (item.type === 'key') {
    state.keysHeld++;
    if (state.keysHeld >= state.keysNeeded) {
      sound.gateUnlockSound();
      showMessage('The EXIT gate swings open — run for the cyan light!');
    } else {
      sound.keySound();
      showMessage('Brass key ' + state.keysHeld + ' of ' + state.keysNeeded + '. One more hides below.');
    }
  }
}

function onWraithHit() {
  state.hearts--;
  state.time += 10;
  state.totalTime += 10;
  state.player.invulnerableFor = 2.5;
  sound.wraithHitSound();
  burstParticles(state.player.x, state.player.y, '#c792ff', 22, 1.4);
  // Banish the wraiths to the far side so one touch never chains into two.
  for (const wraith of state.wraiths) {
    wraith.cellX = state.maze.exit.x; wraith.cellY = state.maze.exit.y;
    wraith.x = wraith.cellX; wraith.y = wraith.cellY;
    wraith.targetX = wraith.cellX; wraith.targetY = wraith.cellY;
    wraith.moving = false;
  }
  if (state.hearts <= 0) {
    state.mode = 'gameOver';
    sound.gameOverSound();
    announce('Game over on depth ' + (state.levelIndex + 1) + '. Score ' + state.score + '.');
  } else {
    showMessage('A wraith touched you! -1 heart, +10 seconds.');
  }
}

function completeLevel() {
  const timeBonus = Math.max(0, Math.round((state.config.parSeconds - state.time) * 10));
  state.lastBonus = timeBonus + state.hearts * 50;
  state.score += state.lastBonus;
  state.levelStats.push({
    level: state.levelIndex + 1,
    name: state.config.name,
    time: state.time,
    steps: state.steps,
  });
  saveBestTime(state.levelIndex, state.time);
  burstParticles(state.maze.exit.x, state.maze.exit.y, '#3dffc8', 40, 1.8);
  if (state.levelIndex >= LEVELS.length - 1) {
    state.mode = 'victory';
    sound.victorySound();
    announce('You escaped the deep! Final score ' + state.score + '.');
  } else {
    const next = levelConfig(state.levelIndex + 1);
    state.nextLevelName = 'Depth ' + (state.levelIndex + 2) + ' — ' + next.name;
    state.nextHint = next.hint;
    state.mode = 'levelComplete';
    sound.levelCompleteSound();
    announce('Depth ' + (state.levelIndex + 1) + ' cleared. Bonus ' + state.lastBonus + '.');
  }
}

function burstParticles(cellX, cellY, color, count, power) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.4 + Math.random() * 1.1) * power;
    state.particles.push({
      x: cellX, y: cellY,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.4,
      size: 2 + Math.random() * 3, color,
      life: 0.7, maxLife: 0.7,
    });
  }
}

function updateParticlesAndFloaters(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += dt * 1.6;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) f.life -= dt;
  state.floaters = state.floaters.filter((f) => f.life > 0);
}
