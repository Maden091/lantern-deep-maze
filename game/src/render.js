// render.js — every pixel of Lantern Deep is drawn here with canvas paths:
// stone walls with procedural speckle, a warm lantern glow eating into
// fog-of-war, a cyan exit gate whose light shaft pierces the dark, and a
// big readable HUD. No images, no fonts, no network.

import { cellKey } from './maze-gen.js';
import { drawMinimap, roundRect } from './minimap.js';
import { lanternRadius } from './player.js';

export const VIEW = { w: 1280, h: 800 };
export const BOARD = { x: 24, y: 92, w: 864, h: 684 };
export const PANEL = { x: 912, y: 92, w: 344, h: 684 };
export const TITLE_PLAY_BUTTON = { x: 440, y: 566, w: 400, h: 72 };
export const OVERLAY_BUTTON = { x: 465, y: 596, w: 350, h: 64 };

const INK = '#e8f4f8';
const DIM_INK = 'rgba(190,220,232,0.75)';
const GOLD = '#ffd34d';
const EXIT_GREEN = '#3dffc8';

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const tenths = Math.floor((seconds - s) * 10);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + '.' + tenths;
}

export function boardGeometry(maze, area = BOARD) {
  const cell = Math.min(area.w / maze.cols, area.h / maze.rows);
  return {
    cell,
    ox: area.x + (area.w - cell * maze.cols) / 2,
    oy: area.y + (area.h - cell * maze.rows) / 2,
  };
}

function cellCenter(geo, x, y) {
  return { px: geo.ox + (x + 0.5) * geo.cell, py: geo.oy + (y + 0.5) * geo.cell };
}

/** Small deterministic hash so stone speckle never shimmers between frames. */
function stoneHash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function drawScene(ctx, state) {
  drawBackdrop(ctx, state);
  if (state.mode === 'title') {
    drawMazeWorld(ctx, state, { dimmed: true });
    drawTitleScreen(ctx, state);
    return;
  }
  drawMazeWorld(ctx, state, { dimmed: false });
  drawTopHud(ctx, state);
  drawSidePanel(ctx, state);
  drawMessageToast(ctx, state);
  if (state.mode === 'paused') drawOverlayPanel(ctx, state, 'PAUSED', ['The lantern waits. So do the wraiths.'], 'Resume  (P)');
  if (state.mode === 'levelComplete') drawLevelComplete(ctx, state);
  if (state.mode === 'gameOver') drawGameOver(ctx, state);
  if (state.mode === 'victory') drawVictory(ctx, state);
}

function drawBackdrop(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0a1626');
  grad.addColorStop(0.6, '#071120');
  grad.addColorStop(1, '#040a16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Drifting dust motes / fireflies behind everything.
  for (const mote of state.motes) {
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(state.animT * mote.speed + mote.phase));
    ctx.fillStyle = `rgba(255,214,130,${twinkle * 0.5})`;
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- maze world

function drawMazeWorld(ctx, state, { dimmed }) {
  const area = dimmed ? { x: 0, y: 0, w: VIEW.w, h: VIEW.h } : BOARD;
  const geo = boardGeometry(state.maze, area);
  ctx.save();
  if (!dimmed) {
    roundRect(ctx, BOARD.x - 6, BOARD.y - 6, BOARD.w + 12, BOARD.h + 12, 16);
    ctx.fillStyle = '#050d1a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,180,205,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();

  drawMazeFloor(ctx, state, geo);
  drawMazeWalls(ctx, state, geo);
  drawLanternDarkness(ctx, state, geo, dimmed, area);
  if (!dimmed) drawExitGate(ctx, state, geo);
  for (const item of state.items) if (!item.taken) drawItem(ctx, state, geo, item);
  for (const wraith of state.wraiths) drawWraithFigure(ctx, state, geo, wraith);
  drawExplorer(ctx, state, geo);
  drawParticles(ctx, state, geo);
  if (!dimmed) drawExitBeacon(ctx, state, geo);
  drawFloaters(ctx, state, geo);
  ctx.restore();
}

function drawMazeFloor(ctx, state, geo) {
  const { maze } = state;
  for (const cell of maze.cells) {
    const px = geo.ox + cell.x * geo.cell;
    const py = geo.oy + cell.y * geo.cell;
    const seen = state.explored.has(cellKey(cell.x, cell.y));
    if (!seen) {
      ctx.fillStyle = '#0a1a2e';
    } else {
      const shade = (cell.x + cell.y) % 2 === 0 ? '#1f4c61' : '#1b4256';
      ctx.fillStyle = shade;
    }
    ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
    if (seen && geo.cell > 26) {
      // Stone speckle + the odd crack, fixed per cell.
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      for (let i = 0; i < 3; i++) {
        const sx = px + stoneHash(cell.x, cell.y, i) * geo.cell;
        const sy = py + stoneHash(cell.x, cell.y, i + 9) * geo.cell;
        ctx.fillRect(sx, sy, 2.2, 2.2);
      }
      if (stoneHash(cell.x, cell.y, 31) > 0.82) {
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + geo.cell * 0.2, py + geo.cell * 0.8);
        ctx.lineTo(px + geo.cell * 0.5, py + geo.cell * 0.45);
        ctx.lineTo(px + geo.cell * 0.78, py + geo.cell * 0.6);
        ctx.stroke();
      }
    }
  }
  // Start pad: a worn brass ring where you entered.
  const start = cellCenter(geo, maze.start.x, maze.start.y);
  ctx.strokeStyle = 'rgba(255,211,77,0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(start.px, start.py, geo.cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
}

function wallSegments(maze, cell) {
  const segs = [];
  if (cell.walls[0]) segs.push([cell.x, cell.y, cell.x + 1, cell.y]);
  if (cell.walls[3]) segs.push([cell.x, cell.y, cell.x, cell.y + 1]);
  if (cell.y === maze.rows - 1 && cell.walls[2]) segs.push([cell.x, cell.y + 1, cell.x + 1, cell.y + 1]);
  if (cell.x === maze.cols - 1 && cell.walls[1]) segs.push([cell.x + 1, cell.y, cell.x + 1, cell.y + 1]);
  return segs;
}

function drawMazeWalls(ctx, state, geo) {
  const { maze } = state;
  // Pass 1: the whole maze as a faint silhouette — shape readable in fog.
  ctx.strokeStyle = 'rgba(110,170,200,0.32)';
  ctx.lineWidth = Math.max(3, geo.cell * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const cell of maze.cells) {
    for (const [x1, y1, x2, y2] of wallSegments(maze, cell)) {
      ctx.moveTo(geo.ox + x1 * geo.cell, geo.oy + y1 * geo.cell);
      ctx.lineTo(geo.ox + x2 * geo.cell, geo.oy + y2 * geo.cell);
    }
  }
  ctx.stroke();
  // Pass 2: explored walls as solid carved stone with a lit top edge.
  for (const cell of maze.cells) {
    if (!state.explored.has(cellKey(cell.x, cell.y))) continue;
    for (const [x1, y1, x2, y2] of wallSegments(maze, cell)) {
      const ax = geo.ox + x1 * geo.cell, ay = geo.oy + y1 * geo.cell;
      const bx = geo.ox + x2 * geo.cell, by = geo.oy + y2 * geo.cell;
      ctx.strokeStyle = '#3a728e';
      ctx.lineWidth = Math.max(5, geo.cell * 0.26);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = '#8fd0e4';
      ctx.lineWidth = Math.max(2, geo.cell * 0.09);
      ctx.beginPath(); ctx.moveTo(ax, ay - geo.cell * 0.05); ctx.lineTo(bx, by - geo.cell * 0.05); ctx.stroke();
    }
  }
  if (state.player.bumpFlash > 0 && state.bumpCell) {
    const { px, py } = cellCenter(geo, state.bumpCell.x, state.bumpCell.y);
    ctx.strokeStyle = `rgba(255,110,90,${state.player.bumpFlash * 0.8})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, geo.cell * 0.42, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawExitGate(ctx, state, geo) {
  const { maze } = state;
  const { px, py } = cellCenter(geo, maze.exit.x, maze.exit.y);
  const c = geo.cell;
  const locked = state.keysHeld < state.keysNeeded;
  const pulse = 0.75 + 0.25 * Math.sin(state.animT * 3.2);
  const glow = ctx.createRadialGradient(px, py, 0, px, py, c * 1.5);
  glow.addColorStop(0, `rgba(61,255,200,${0.5 * pulse})`);
  glow.addColorStop(1, 'rgba(61,255,200,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py, c * 1.5, 0, Math.PI * 2); ctx.fill();
  // Arch + doorway.
  ctx.fillStyle = '#0d3d33';
  roundRect(ctx, px - c * 0.36, py - c * 0.44, c * 0.72, c * 0.9, c * 0.3);
  ctx.fill();
  const doorGrad = ctx.createLinearGradient(px, py - c * 0.44, px, py + c * 0.46);
  doorGrad.addColorStop(0, locked ? '#1d7a68' : '#7dffdf');
  doorGrad.addColorStop(1, locked ? '#0a3d34' : '#12b886');
  ctx.fillStyle = doorGrad;
  roundRect(ctx, px - c * 0.27, py - c * 0.36, c * 0.54, c * 0.8, c * 0.24);
  ctx.fill();
  ctx.strokeStyle = EXIT_GREEN;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  if (locked) {
    ctx.strokeStyle = '#0b2233';
    ctx.lineWidth = Math.max(3, c * 0.09);
    for (const offset of [-0.16, 0, 0.16]) {
      ctx.beginPath();
      ctx.moveTo(px + c * offset, py - c * 0.36);
      ctx.lineTo(px + c * offset, py + c * 0.44);
      ctx.stroke();
    }
    drawPadlock(ctx, px, py + c * 0.02, c * 0.34);
  } else {
    ctx.fillStyle = '#eafff7';
    ctx.font = `800 ${Math.max(13, c * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', px, py + c * 0.12);
  }
}

function drawPadlock(ctx, px, py, size) {
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = size * 0.18;
  ctx.beginPath();
  ctx.arc(px, py - size * 0.18, size * 0.3, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  roundRect(ctx, px - size * 0.42, py - size * 0.18, size * 0.84, size * 0.72, size * 0.14);
  ctx.fill();
  ctx.fillStyle = '#5a4300';
  ctx.beginPath(); ctx.arc(px, py + size * 0.14, size * 0.13, 0, Math.PI * 2); ctx.fill();
}

/** The exit's light shaft stays visible through fog: always worth finding. */
function drawExitBeacon(ctx, state, geo) {
  const { px, py } = cellCenter(geo, state.maze.exit.x, state.maze.exit.y);
  const seen = state.explored.has(cellKey(state.maze.exit.x, state.maze.exit.y));
  const alpha = seen ? 0.16 : 0.30 + 0.12 * Math.sin(state.animT * 3.2);
  const beam = ctx.createLinearGradient(px, py, px, py - geo.cell * 4.2);
  beam.addColorStop(0, `rgba(61,255,200,${alpha})`);
  beam.addColorStop(1, 'rgba(61,255,200,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(px - geo.cell * 0.16, py);
  ctx.lineTo(px + geo.cell * 0.16, py);
  ctx.lineTo(px + geo.cell * 0.55, py - geo.cell * 4.2);
  ctx.lineTo(px - geo.cell * 0.55, py - geo.cell * 4.2);
  ctx.closePath();
  ctx.fill();
  if (!seen) {
    ctx.fillStyle = 'rgba(61,255,200,0.95)';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', px, py - geo.cell * 0.62);
  }
}

// ------------------------------------------------------------------- items

function drawItem(ctx, state, geo, item) {
  const seen = state.explored.has(cellKey(item.x, item.y));
  if (!seen) return;
  const { px, py } = cellCenter(geo, item.x, item.y);
  const bob = Math.sin(state.animT * 3 + item.x * 1.7 + item.y) * geo.cell * 0.05;
  const c = geo.cell;
  if (item.type === 'key') drawBrassKey(ctx, px, py + bob, c * 0.62);
  else if (item.type === 'oil') drawOilFlask(ctx, px, py + bob, c * 0.6);
  else if (item.type === 'gem') drawGem(ctx, px, py + bob, c * 0.52);
  else drawCoin(ctx, px, py + bob, c * 0.4, state.animT);
}

export function drawBrassKey(ctx, px, py, size) {
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.6);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = size * 0.16;
  ctx.shadowColor = 'rgba(255,211,77,0.9)';
  ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(-size * 0.28, 0, size * 0.24, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.06, 0);
  ctx.lineTo(size * 0.46, 0);
  ctx.moveTo(size * 0.3, 0); ctx.lineTo(size * 0.3, size * 0.22);
  ctx.moveTo(size * 0.46, 0); ctx.lineTo(size * 0.46, size * 0.3);
  ctx.stroke();
  ctx.restore();
}

export function drawOilFlask(ctx, px, py, size) {
  ctx.save();
  ctx.shadowColor = 'rgba(255,154,61,0.9)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ff9a3d';
  roundRect(ctx, px - size * 0.3, py - size * 0.18, size * 0.6, size * 0.62, size * 0.18);
  ctx.fill();
  ctx.fillStyle = '#c65f12';
  ctx.fillRect(px - size * 0.13, py - size * 0.42, size * 0.26, size * 0.26);
  ctx.fillStyle = '#ffe1b0';
  ctx.beginPath();
  ctx.ellipse(px - size * 0.1, py + size * 0.05, size * 0.09, size * 0.2, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGem(ctx, px, py, size) {
  ctx.save();
  ctx.shadowColor = 'rgba(95,242,208,0.95)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#5ff2d0';
  ctx.beginPath();
  ctx.moveTo(px, py - size * 0.5);
  ctx.lineTo(px + size * 0.38, py - size * 0.08);
  ctx.lineTo(px, py + size * 0.52);
  ctx.lineTo(px - size * 0.38, py - size * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(px, py - size * 0.5);
  ctx.lineTo(px + size * 0.38, py - size * 0.08);
  ctx.lineTo(px - size * 0.38, py - size * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCoin(ctx, px, py, size, t) {
  const squash = Math.abs(Math.cos(t * 3.4 + px * 0.05));
  ctx.save();
  ctx.shadowColor = 'rgba(255,211,77,0.8)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.ellipse(px, py, size * 0.5 * (0.25 + 0.75 * squash), size * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ actors

function drawExplorer(ctx, state, geo) {
  const player = state.player;
  if (player.invulnerableFor > 0 && Math.floor(state.animT * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  const { px, py } = cellCenter(geo, player.x, player.y);
  const c = geo.cell;
  const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * c * 0.06 : Math.sin(state.animT * 2) * c * 0.02;
  // Shadow + cloak + hood.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(px, py + c * 0.38, c * 0.3, c * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  const cloak = ctx.createLinearGradient(px, py - c * 0.42, px, py + c * 0.4);
  cloak.addColorStop(0, '#e85d75');
  cloak.addColorStop(1, '#9e2b44');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(px, py - c * 0.44 - bob);
  ctx.quadraticCurveTo(px + c * 0.36, py - c * 0.1 - bob, px + c * 0.3, py + c * 0.38);
  ctx.quadraticCurveTo(px, py + c * 0.26, px - c * 0.3, py + c * 0.38);
  ctx.quadraticCurveTo(px - c * 0.36, py - c * 0.1 - bob, px, py - c * 0.44 - bob);
  ctx.fill();
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath(); ctx.arc(px, py - c * 0.2 - bob, c * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a1f33';
  ctx.beginPath(); ctx.arc(px, py - c * 0.26 - bob, c * 0.2, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(px, py - c * 0.26 - bob); ctx.fill();
  const look = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[player.facing];
  ctx.fillStyle = '#26303a';
  ctx.beginPath();
  ctx.arc(px + look[0] * c * 0.06 - c * 0.06, py - c * 0.19 - bob + look[1] * c * 0.03, c * 0.028, 0, Math.PI * 2);
  ctx.arc(px + look[0] * c * 0.06 + c * 0.06, py - c * 0.19 - bob + look[1] * c * 0.03, c * 0.028, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, held out toward the facing direction.
  const lx = px + look[0] * c * 0.38;
  const ly = py + c * 0.08 - bob + look[1] * c * 0.18;
  drawHeldLantern(ctx, lx, ly, c * 0.42, state);
  ctx.globalAlpha = 1;
}

function drawHeldLantern(ctx, px, py, size, state) {
  const flicker = 0.85 + 0.15 * Math.sin(state.animT * 11) + 0.08 * Math.sin(state.animT * 23);
  const oilFrac = Math.max(0, Math.min(1, state.oil / 100));
  ctx.save();
  ctx.shadowColor = 'rgba(255,190,70,0.95)';
  ctx.shadowBlur = 22 * flicker * (0.35 + oilFrac);
  ctx.fillStyle = '#3a2c14';
  roundRect(ctx, px - size * 0.3, py - size * 0.42, size * 0.6, size * 0.84, size * 0.12);
  ctx.fill();
  const flame = ctx.createRadialGradient(px, py, 0, px, py, size * 0.42);
  flame.addColorStop(0, '#fff6d8');
  flame.addColorStop(0.45, '#ffd34d');
  flame.addColorStop(1, 'rgba(255,120,40,0.15)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.ellipse(px, py, size * 0.2 * flicker, size * 0.32 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a25';
  ctx.lineWidth = 2;
  roundRect(ctx, px - size * 0.3, py - size * 0.42, size * 0.6, size * 0.84, size * 0.12);
  ctx.stroke();
  ctx.restore();
}

function drawWraithFigure(ctx, state, geo, wraith) {
  const seen = state.explored.has(cellKey(Math.round(wraith.x), Math.round(wraith.y)));
  if (!seen) return;
  const { px, py } = cellCenter(geo, wraith.x, wraith.y);
  const c = geo.cell;
  const hover = Math.sin(wraith.wobble) * c * 0.06;
  ctx.save();
  ctx.shadowColor = wraith.hunting ? 'rgba(255,80,120,0.9)' : 'rgba(160,110,255,0.8)';
  ctx.shadowBlur = 18;
  const body = ctx.createLinearGradient(px, py - c * 0.45, px, py + c * 0.42);
  body.addColorStop(0, 'rgba(226,214,255,0.96)');
  body.addColorStop(1, 'rgba(120,90,200,0.25)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(px - c * 0.3, py + c * 0.4 + hover);
  ctx.quadraticCurveTo(px - c * 0.36, py - c * 0.3 + hover, px, py - c * 0.46 + hover);
  ctx.quadraticCurveTo(px + c * 0.36, py - c * 0.3 + hover, px + c * 0.3, py + c * 0.4 + hover);
  for (let i = 0; i < 4; i++) {
    const wx = px + c * 0.3 - (i + 0.5) * c * 0.15;
    ctx.quadraticCurveTo(wx, py + c * (0.24 + 0.1 * Math.sin(wraith.wobble * 2 + i)) + hover, wx - c * 0.075, py + c * 0.4 + hover);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = wraith.hunting ? '#ff2e63' : '#2a1a4a';
  ctx.beginPath();
  ctx.ellipse(px - c * 0.12, py - c * 0.16 + hover, c * 0.055, c * 0.1, 0, 0, Math.PI * 2);
  ctx.ellipse(px + c * 0.12, py - c * 0.16 + hover, c * 0.055, c * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(px, py + c * 0.06 + hover, c * 0.07, c * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLanternDarkness(ctx, state, geo, dimmed, area = BOARD) {
  const { px, py } = cellCenter(geo, state.player.x, state.player.y);
  const radiusPx = lanternRadius(state.oil) * geo.cell;
  const flicker = 1 + 0.03 * Math.sin(state.animT * 9) + 0.02 * Math.sin(state.animT * 17);
  const dark = ctx.createRadialGradient(px, py, radiusPx * 0.35, px, py, radiusPx * 1.55 * flicker);
  dark.addColorStop(0, 'rgba(2,6,14,0)');
  dark.addColorStop(0.55, 'rgba(2,6,14,0.10)');
  dark.addColorStop(1, dimmed ? 'rgba(2,6,14,0.80)' : 'rgba(2,6,14,0.60)');
  ctx.fillStyle = dark;
  ctx.fillRect(area.x, area.y, area.w, area.h);
  // Warm tint inside the light.
  ctx.globalCompositeOperation = 'lighter';
  const warm = ctx.createRadialGradient(px, py, 0, px, py, radiusPx * flicker);
  warm.addColorStop(0, 'rgba(255,176,66,0.20)');
  warm.addColorStop(1, 'rgba(255,176,66,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(area.x, area.y, area.w, area.h);
  ctx.globalCompositeOperation = 'source-over';
}

function drawParticles(ctx, state, geo) {
  for (const p of state.particles) {
    const { px, py } = cellCenter(geo, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state, geo) {
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    const { px, py } = cellCenter(geo, f.x, f.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, px, py - (1.2 - f.life) * 34);
    ctx.fillText(f.text, px, py - (1.2 - f.life) * 34);
  }
  ctx.globalAlpha = 1;
}

// --------------------------------------------------------------------- HUD

function statBlock(ctx, x, label, value, color = INK) {
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM_INK;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(label, x, 34);
  ctx.fillStyle = color;
  ctx.font = '800 27px ui-monospace, Menlo, monospace';
  ctx.fillText(value, x, 64);
}

function drawTopHud(ctx, state) {
  ctx.save();
  roundRect(ctx, 24, 14, 1232, 64, 14);
  ctx.fillStyle = 'rgba(10,24,40,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,180,205,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '900 25px Georgia, serif';
  ctx.fillText('LANTERN DEEP', 44, 54);
  statBlock(ctx, 330, 'LEVEL', (state.levelIndex + 1) + ' / 5');
  statBlock(ctx, 470, 'TIME', formatTime(state.time));
  statBlock(ctx, 620, 'STEPS', String(state.steps));
  statBlock(ctx, 750, 'SCORE', String(state.score), GOLD);
  // Hearts.
  ctx.fillStyle = DIM_INK;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('HEARTS', 900, 34);
  for (let i = 0; i < 3; i++) drawHeart(ctx, 916 + i * 34, 52, 13, i < state.hearts);
  statBlock(ctx, 1030, 'TOTAL TIME', formatTime(state.totalTime));
  ctx.fillStyle = DIM_INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(state.muted ? 'MUTED' : '', 1236, 34);
  ctx.restore();
}

function drawHeart(ctx, px, py, size, filled) {
  ctx.save();
  ctx.translate(px, py);
  ctx.fillStyle = filled ? '#ff4d6d' : 'rgba(255,77,109,0.18)';
  if (filled) { ctx.shadowColor = 'rgba(255,77,109,0.8)'; ctx.shadowBlur = 8; }
  ctx.beginPath();
  ctx.moveTo(0, size * 0.85);
  ctx.bezierCurveTo(-size * 1.25, -size * 0.1, -size * 0.62, -size * 1.05, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.62, -size * 1.05, size * 1.25, -size * 0.1, 0, size * 0.85);
  ctx.fill();
  ctx.restore();
}

function drawSidePanel(ctx, state) {
  ctx.save();
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 16);
  ctx.fillStyle = 'rgba(10,24,40,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,180,205,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const x = PANEL.x + 20;
  let y = PANEL.y + 34;
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '900 22px Georgia, serif';
  ctx.fillText('Depth ' + (state.levelIndex + 1) + ' — ' + state.config.name, x, y);
  y += 30;
  ctx.fillStyle = INK;
  ctx.font = '600 16px system-ui, sans-serif';
  const objective = state.keysHeld < state.keysNeeded
    ? 'Objective: find ' + (state.keysNeeded - state.keysHeld) + ' brass key' + (state.keysNeeded - state.keysHeld > 1 ? 's' : '') + ', then reach the EXIT gate.'
    : 'Objective: reach the glowing EXIT gate!';
  wrapText(ctx, objective, x, y, PANEL.w - 40, 21);
  y += 52;
  // Compass to the exit.
  drawExitCompass(ctx, state, x + 26, y + 6); // state carries the angle
  ctx.fillStyle = DIM_INK;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('EXIT is ' + state.exitDistance + ' steps away', x + 64, y + 2);
  ctx.fillText(state.keysHeld < state.keysNeeded ? 'Gate: LOCKED' : 'Gate: OPEN', x + 64, y + 24);
  y += 58;
  // Oil bar.
  ctx.fillStyle = DIM_INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('LANTERN OIL', x, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = state.oil <= 20 ? '#ff6b5e' : INK;
  ctx.font = '800 16px ui-monospace, monospace';
  ctx.fillText(Math.ceil(state.oil) + '%', PANEL.x + PANEL.w - 20, y);
  ctx.textAlign = 'left';
  y += 10;
  roundRect(ctx, x, y, PANEL.w - 40, 22, 11);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  const oilFrac = Math.max(0, Math.min(1, state.oil / 100));
  if (oilFrac > 0) {
    const oilGrad = ctx.createLinearGradient(x, y, x + PANEL.w - 40, y);
    oilGrad.addColorStop(0, state.oil <= 20 ? '#ff4d3d' : '#ff9a3d');
    oilGrad.addColorStop(1, GOLD);
    ctx.fillStyle = oilGrad;
    roundRect(ctx, x, y, (PANEL.w - 40) * oilFrac, 22, 11);
    ctx.fill();
  }
  y += 48;
  // Keys row.
  ctx.fillStyle = DIM_INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('BRASS KEYS', x, y);
  if (state.keysNeeded === 0) {
    ctx.fillStyle = INK;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('none needed on this depth', x + 110, y);
  } else {
    for (let i = 0; i < state.keysNeeded; i++) {
      ctx.globalAlpha = i < state.keysHeld ? 1 : 0.25;
      drawBrassKey(ctx, x + 130 + i * 44, y - 6, 34);
      ctx.globalAlpha = 1;
    }
  }
  y += 22;
  drawMinimap(ctx, state, { x: PANEL.x + 14, y, w: PANEL.w - 28, h: 226 });
  y += 246;
  ctx.fillStyle = DIM_INK;
  ctx.font = '600 14.5px system-ui, sans-serif';
  const legend = [
    'Move: WASD, click, pad',
    'Pause P · Restart R',
    'Mute M',
    'Oil flask = refill',
    'Wraith: -1 heart, +10s',
    state.bestTime ? 'Best: ' + formatTime(state.bestTime) : 'Best: not set yet',
  ];
  for (const line of legend) {
    ctx.fillText(line, x, y);
    y += 23;
  }
  ctx.restore();
}

function drawExitCompass(ctx, state, px, py) {
  ctx.save();
  ctx.strokeStyle = 'rgba(61,255,200,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, 22, 0, Math.PI * 2); ctx.stroke();
  ctx.translate(px, py);
  ctx.rotate(state.compassAngle ?? 0);
  ctx.fillStyle = EXIT_GREEN;
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(-9, -8);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-9, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cursorY);
  return cursorY;
}

function drawMessageToast(ctx, state) {
  if (!state.message || state.messageT <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.messageT);
  ctx.font = '800 21px system-ui, sans-serif';
  const width = ctx.measureText(state.message).width + 44;
  const x = BOARD.x + (BOARD.w - width) / 2;
  const y = BOARD.y + 14;
  roundRect(ctx, x, y, width, 42, 21);
  ctx.fillStyle = 'rgba(6,18,32,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.fillText(state.message, BOARD.x + BOARD.w / 2, y + 28);
  ctx.restore();
}

// ----------------------------------------------------------------- screens

function drawButton(ctx, box, label, t) {
  const pulse = 0.85 + 0.15 * Math.sin(t * 3);
  ctx.save();
  ctx.shadowColor = `rgba(255,180,60,${0.55 * pulse})`;
  ctx.shadowBlur = 24;
  const grad = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  grad.addColorStop(0, '#ffb03a');
  grad.addColorStop(1, '#e86a17');
  ctx.fillStyle = grad;
  roundRect(ctx, box.x, box.y, box.w, box.h, 18);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#2a1503';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2 + 10);
  ctx.restore();
}

function drawTitleScreen(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,8,18,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(255,180,60,0.65)';
  ctx.shadowBlur = 34;
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '900 96px Georgia, serif';
  ctx.fillText('LANTERN DEEP', VIEW.w / 2, 168);
  ctx.shadowBlur = 0;
  ctx.fillStyle = EXIT_GREEN;
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillText('Five haunted depths. One lantern. Find the key, feed the flame, escape.', VIEW.w / 2, 214);
  // How-to card.
  roundRect(ctx, 215, 252, 850, 282, 20);
  ctx.fillStyle = 'rgba(8,20,36,0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,180,205,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const rows = [
    ['Move', 'WASD / arrow keys / click / on-screen pad'],
    ['Your map', 'fills in wherever your lantern has shone'],
    ['Brass keys', 'unlock the EXIT gate from depth 2 on'],
    ['Lantern oil', 'burns down — grab orange flasks or grope in the dark'],
    ['Wraiths', 'hunt your light; a touch costs a heart and 10 seconds'],
    ['Score', 'coins, gems, keys, and a bonus for beating par time'],
  ];
  let y = 300;
  for (const [label, text] of rows) {
    ctx.textAlign = 'right';
    ctx.fillStyle = GOLD;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(label, 470, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(text, 492, y);
    y += 40;
  }
  drawButton(ctx, TITLE_PLAY_BUTTON, '▶  ENTER THE DEEP', state.animT);
  ctx.fillStyle = DIM_INK;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Enter to start · P pause · R restart · M mute · best times are saved', VIEW.w / 2, 684);
  ctx.restore();
}

function drawOverlayPanel(ctx, state, title, lines, buttonLabel) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,8,18,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  roundRect(ctx, 340, 170, 600, 500, 24);
  ctx.fillStyle = 'rgba(8,22,38,0.97)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  let titleSize = 54;
  ctx.font = '900 ' + titleSize + 'px Georgia, serif';
  while (ctx.measureText(title).width > 560 && titleSize > 30) {
    titleSize -= 2;
    ctx.font = '900 ' + titleSize + 'px Georgia, serif';
  }
  ctx.fillText(title, VIEW.w / 2, 248);
  ctx.fillStyle = INK;
  ctx.font = '600 20px system-ui, sans-serif';
  let y = 298;
  const lineHeight = lines.length > 6 ? 30 : 36;
  for (const line of lines) {
    ctx.fillText(line, VIEW.w / 2, y);
    y += lineHeight;
  }
  drawButton(ctx, OVERLAY_BUTTON, buttonLabel, state.animT);
  ctx.restore();
}

function statLines(state, includeLevels) {
  const lines = [
    'Score: ' + state.score,
    'Time: ' + formatTime(state.totalTime) + '   ·   Steps: ' + state.totalSteps,
    'Gems: ' + state.gemsCollected + '   ·   Coins: ' + state.coinsCollected,
  ];
  if (includeLevels) {
    for (const row of state.levelStats) {
      lines.push('Depth ' + row.level + ' ' + row.name + ' — ' + formatTime(row.time) + ', ' + row.steps + ' steps');
    }
  }
  return lines;
}

function drawLevelComplete(ctx, state) {
  const row = state.levelStats[state.levelStats.length - 1];
  drawOverlayPanel(ctx, state, 'DEPTH ' + (state.levelIndex + 1) + ' CLEARED!', [
    row ? row.name + ' escaped in ' + formatTime(row.time) + ' (' + row.steps + ' steps)' : '',
    'Time bonus: +' + state.lastBonus + '   ·   Score: ' + state.score,
    'Hearts left: ' + state.hearts + '   ·   Next: ' + state.nextLevelName,
    state.nextHint,
  ], 'Descend  (Enter)');
}

function drawGameOver(ctx, state) {
  drawOverlayPanel(ctx, state, 'THE LIGHT WENT OUT', [
    'The wraiths claimed the lantern on depth ' + (state.levelIndex + 1) + '.',
    ...statLines(state, false),
  ], 'Try again  (Enter)');
}

function drawVictory(ctx, state) {
  drawOverlayPanel(ctx, state, 'YOU ESCAPED THE DEEP!', [
    'All five gates behind you, lantern still burning.',
    ...statLines(state, true),
  ], 'Play again  (Enter)');
}
