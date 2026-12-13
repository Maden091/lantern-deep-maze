// minimap.js — the map that fills as you go. Explored corridors are inked
// onto parchment; the rest stays blank dark. The exit, keys and wraiths
// only appear once your lantern has actually seen them (the exit's light
// shaft is the one exception: it always glimmers, faintly, as a promise).

import { cellKey } from './maze-gen.js';

export function exploredFraction(state) {
  return state.explored.size / (state.maze.cols * state.maze.rows);
}

export function drawMinimap(ctx, state, box) {
  const { maze } = state;
  const pad = 10;
  const cell = Math.min((box.w - pad * 2) / maze.cols, (box.h - pad * 2) / maze.rows);
  const mapW = cell * maze.cols;
  const mapH = cell * maze.rows;
  const ox = box.x + (box.w - mapW) / 2;
  const oy = box.y + (box.h - mapH) / 2;

  ctx.save();
  ctx.fillStyle = '#0a1220';
  roundRect(ctx, box.x, box.y, box.w, box.h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,180,200,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Parchment cells for explored ground.
  for (const cellData of maze.cells) {
    if (!state.explored.has(cellKey(cellData.x, cellData.y))) continue;
    const px = ox + cellData.x * cell;
    const py = oy + cellData.y * cell;
    ctx.fillStyle = '#2b4a5a';
    ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = 'rgba(190,230,240,0.55)';
    ctx.lineWidth = Math.max(1, cell * 0.14);
    ctx.beginPath();
    if (cellData.walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (cellData.walls[1]) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    if (cellData.walls[2]) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (cellData.walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    ctx.stroke();
  }

  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };

  // Items you have seen but not taken.
  for (const item of state.items) {
    if (item.taken || !state.explored.has(cellKey(item.x, item.y))) continue;
    if (item.type === 'key') dot(item.x, item.y, '#ffd34d', Math.max(2.5, cell * 0.3));
    else if (item.type === 'oil') dot(item.x, item.y, '#ff9a3d', Math.max(2, cell * 0.24));
    else if (item.type === 'gem') dot(item.x, item.y, '#5ff2d0', Math.max(1.8, cell * 0.2));
  }

  // The exit always glimmers; bright once truly seen.
  const exitSeen = state.explored.has(cellKey(maze.exit.x, maze.exit.y));
  const pulse = 0.65 + 0.35 * Math.sin(state.animT * 4);
  dot(maze.exit.x, maze.exit.y, exitSeen ? '#3dffc8' : `rgba(61,255,200,${0.45 * pulse})`, Math.max(3, cell * 0.36));

  for (const wraith of state.wraiths) {
    if (state.explored.has(cellKey(Math.round(wraith.x), Math.round(wraith.y)))) {
      dot(wraith.x, wraith.y, '#c792ff', Math.max(2.5, cell * 0.28));
    }
  }

  // You: a warm lantern dot with a halo.
  const px = ox + (state.player.x + 0.5) * cell;
  const py = oy + (state.player.y + 0.5) * cell;
  const halo = ctx.createRadialGradient(px, py, 0, px, py, cell * 1.6);
  halo.addColorStop(0, 'rgba(255,205,90,0.85)');
  halo.addColorStop(1, 'rgba(255,205,90,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(px, py, cell * 1.6, 0, Math.PI * 2);
  ctx.fill();
  dot(state.player.x, state.player.y, '#ffe9a8', Math.max(2.5, cell * 0.3));

  ctx.fillStyle = 'rgba(200,230,240,0.9)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAP — ' + Math.round(exploredFraction(state) * 100) + '% charted', box.x + 12, box.y + 20);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
