// All drawing for Tidebound Atlas: a drowned archive charted in ink and
// lantern light. The maze is always silhouetted, explored corridors are
// inked in parchment, and the atlas panel fills as the cartographer walks.

import { keyOf, CHAPTERS } from "./maze.js";
import { tileNoise } from "./random.js";

export const VIEW = { w: 1280, h: 720, mazeX: 36, mazeY: 102, mazeW: 884, mazeH: 582, panelX: 944, panelW: 300 };

const INK = "#10222b";
const PARCHMENT = "#e6d3a3";
const GOLD = "#e8b64c";
const TEAL = "#1b5a66";
const CORAL = "#e0664f";

export function mazeRect(maze) {
  const cell = Math.min((VIEW.mazeW - 28) / maze.cols, (VIEW.mazeH - 28) / maze.rows);
  const w = cell * maze.cols, h = cell * maze.rows;
  return { x: VIEW.mazeX + (VIEW.mazeW - w) / 2, y: VIEW.mazeY + (VIEW.mazeH - h) / 2, w, h, cell };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, color = PARCHMENT, align = "left", weight = "") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, serif`.trim();
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(value, x, y);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function drawBackdrop(ctx, now) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, "#0d2b38"); g.addColorStop(0.55, "#081c26"); g.addColorStop(1, "#051219");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.strokeStyle = "rgba(120,190,200,.07)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const y = 24 + i * 29 + Math.sin(now / 1600 + i) * 3;
    ctx.beginPath();
    for (let x = 0; x <= VIEW.w; x += 32) ctx.lineTo(x, y + Math.sin(x / 90 + i * 1.7) * 4);
    ctx.stroke();
  }
}

function chip(ctx, x, y, w, label, value, accent = GOLD) {
  rr(ctx, x, y, w, 52, 12);
  ctx.fillStyle = "rgba(8,28,38,.88)"; ctx.fill();
  ctx.strokeStyle = "rgba(232,182,76,.35)"; ctx.stroke();
  text(ctx, label, x + 14, y + 14, 11, "rgba(230,211,163,.65)");
  text(ctx, value, x + 14, y + 36, 22, accent, "left", "bold");
}

function drawHeader(ctx, s) {
  text(ctx, "TIDEBOUND  ATLAS", 38, 34, 31, PARCHMENT, "left", "bold");
  text(ctx, "chart the drowned archive before the tide takes the page", 40, 66, 15, "rgba(230,211,163,.72)");
  drawCompassRose(ctx, 452, 44, 27, s.now / 9000);
  const danger = s.timeLeft < 30;
  chip(ctx, 512, 18, 118, "TIDE FALLS IN", formatTime(s.timeLeft), danger ? CORAL : "#7fd4c9");
  chip(ctx, 642, 18, 104, "STEPS", String(s.steps));
  chip(ctx, 758, 18, 118, "SCORE", String(s.score + s.totalScore));
  chip(ctx, 888, 18, 150, "BRASS KEYS", "●".repeat(s.keysHeld) + "○".repeat(Math.max(0, s.maze.keys.length - s.keysHeld)) + `  ${s.keysHeld}/${s.maze.keys.length}`);
  chip(ctx, 1050, 18, 194, "LANTERN", "♥".repeat(s.hearts) + "♡".repeat(3 - s.hearts) + `   oil ${Math.round(s.oil)}%`, CORAL);
}

export function drawCompassRose(ctx, x, y, r, turn = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(turn);
  ctx.strokeStyle = "rgba(232,182,76,.75)"; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, len = i % 2 ? r * 0.62 : r * 0.98;
    ctx.fillStyle = i % 2 ? "rgba(127,212,201,.8)" : GOLD;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.lineTo(Math.cos(a + 0.16) * r * 0.2, Math.sin(a + 0.16) * r * 0.2);
    ctx.lineTo(Math.cos(a - 0.16) * r * 0.2, Math.sin(a - 0.16) * r * 0.2);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawWallTile(ctx, s, x, y, px, py, c, known, lit) {
  if (!known) {
    ctx.fillStyle = "#0a202c";
    ctx.fillRect(px, py, c + 0.5, c + 0.5);
    return;
  }
  const n = tileNoise(s.maze.seed, x, y);
  ctx.fillStyle = lit ? (n > 0.5 ? "#1d4a59" : "#1a4352") : "#14333f";
  ctx.fillRect(px, py, c + 0.5, c + 0.5);
  ctx.fillStyle = lit ? "#2a6577" : "#1c4654";
  ctx.fillRect(px + 1.5, py + 1.5, c - 3, Math.max(3, c * 0.2));
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.fillRect(px, py + c - 3, c, 3);
  if (n > 0.78) { // a drowned bookshelf spine or two
    const cols = ["#8a4b3a", "#c19a3f", "#3f6d5a", "#5a4a7a"];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[Math.floor(tileNoise(s.maze.seed, x, y, i + 3) * cols.length)];
      ctx.globalAlpha = lit ? 0.95 : 0.55;
      ctx.fillRect(px + 3 + i * (c / 3.4), py + c * 0.3, c / 5.2, c * 0.55);
    }
    ctx.globalAlpha = 1;
  } else if (n < 0.14) { // barnacles
    ctx.fillStyle = "rgba(220,225,205,.55)";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + c * (0.25 + 0.25 * i), py + c * (0.45 + 0.18 * tileNoise(s.maze.seed, x, y, i + 9)), 2.2, 0, 7);
      ctx.fill();
    }
  }
}

function drawFloorTile(ctx, s, x, y, px, py, c, known, lit) {
  if (!known) {
    ctx.fillStyle = "#0d2733";
    ctx.fillRect(px, py, c + 0.5, c + 0.5);
    return;
  }
  const n = tileNoise(s.maze.seed, x, y, 21);
  ctx.fillStyle = lit ? (n > 0.5 ? "#e2c892" : "#dbc086") : "#a98f63";
  ctx.fillRect(px, py, c + 0.5, c + 0.5);
  ctx.strokeStyle = "rgba(90,66,32,.22)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, c - 1, c - 1);
  if (n > 0.905) { // standing water over the tiles
    ctx.fillStyle = lit ? "rgba(43,120,135,.38)" : "rgba(30,90,105,.34)";
    ctx.beginPath();
    ctx.ellipse(px + c / 2, py + c / 2, c * 0.42, c * 0.3, n * 3, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "rgba(190,240,235,.5)";
    ctx.beginPath();
    ctx.ellipse(px + c / 2, py + c / 2, c * 0.24, c * 0.15, n * 3, 0, 7);
    ctx.stroke();
  }
}

function drawTrail(ctx, s, rect) {
  if (s.trail.length < 2) return;
  ctx.strokeStyle = "rgba(38,70,110,.82)";
  ctx.lineWidth = Math.max(2.4, rect.cell * 0.13);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.setLineDash([1, rect.cell * 0.34]);
  ctx.beginPath();
  s.trail.forEach(([x, y], i) => {
    const px = rect.x + (x + 0.5) * rect.cell, py = rect.y + (y + 0.5) * rect.cell;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawKeyIcon(ctx, x, y, r, bob = 0) {
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(-0.6);
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(2.4, r * 0.22);
  ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.42, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.05, 0); ctx.lineTo(r * 0.85, 0);
  ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.55, r * 0.38);
  ctx.moveTo(r * 0.85, 0); ctx.lineTo(r * 0.85, r * 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawValve(ctx, x, y, r, used) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = used ? "rgba(150,150,140,.6)" : CORAL;
  ctx.lineWidth = Math.max(2.4, r * 0.2);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, 7); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72); ctx.stroke();
  }
  ctx.fillStyle = "#d8c690";
  ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, 7); ctx.fill();
  ctx.restore();
}

function drawBottle(ctx, x, y, r, color, label) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = color;
  rr(ctx, -r * 0.42, -r * 0.25, r * 0.84, r * 0.95, r * 0.22); ctx.fill();
  ctx.fillRect(-r * 0.16, -r * 0.62, r * 0.32, r * 0.4);
  ctx.fillStyle = "#c9a45c"; ctx.fillRect(-r * 0.2, -r * 0.78, r * 0.4, r * 0.18);
  ctx.fillStyle = "rgba(255,244,200,.9)";
  ctx.font = `bold ${Math.max(9, r * 0.55)}px Georgia, serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(label, 0, r * 0.22);
  ctx.restore();
}

function drawExitGate(ctx, s, rect) {
  const [ex, ey] = s.maze.exit;
  const c = rect.cell, px = rect.x + ex * c, py = rect.y + ey * c;
  const open = s.keysHeld >= s.maze.keys.length;
  const glow = ctx.createRadialGradient(px + c / 2, py + c / 2, 2, px + c / 2, py + c / 2, c * 2.1);
  glow.addColorStop(0, open ? "rgba(140,255,220,.75)" : "rgba(232,182,76,.55)");
  glow.addColorStop(1, "rgba(232,182,76,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(px - c * 2, py - c * 2, c * 5, c * 5);
  ctx.fillStyle = open ? "#123c38" : "#2a2113";
  rr(ctx, px + 1, py - c * 0.28, c - 2, c * 1.28, c * 0.42); ctx.fill();
  ctx.strokeStyle = open ? "#7fd4c9" : GOLD; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = open ? "rgba(127,212,201,.85)" : "rgba(232,182,76,.9)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const bx = px + c * (0.2 + i * 0.2);
    ctx.beginPath(); ctx.moveTo(bx, py - c * 0.05); ctx.lineTo(bx, py + c * 0.92); ctx.stroke();
  }
  if (!open) drawKeyIcon(ctx, px + c / 2, py + c * 0.42, c * 0.3);
  const labelY = py - c * 0.62;
  rr(ctx, px + c / 2 - 30, labelY - 11, 60, 22, 8);
  ctx.fillStyle = open ? "#0f4a44" : "#5a3d10"; ctx.fill();
  text(ctx, open ? "EXIT ▸" : "🔒 EXIT", px + c / 2, labelY, 13, "#ffe9b0", "center", "bold");
}

function drawSentinel(ctx, x, y, r, now, i) {
  ctx.save(); ctx.translate(x, y + Math.sin(now / 300 + i * 2) * 1.6);
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath(); ctx.ellipse(0, r * 0.85, r * 0.62, r * 0.2, 0, 0, 7); ctx.fill();
  const brass = ctx.createLinearGradient(-r, -r, r, r);
  brass.addColorStop(0, "#e6c476"); brass.addColorStop(0.55, "#a97c33"); brass.addColorStop(1, "#6f4f1c");
  ctx.fillStyle = brass;
  ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.66, 0, 7); ctx.fill();
  ctx.fillStyle = "#20333d";
  rr(ctx, -r * 0.52, r * 0.42, r * 1.04, r * 0.5, r * 0.18); ctx.fill();
  ctx.fillStyle = "#101d24";
  ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.4, 0, 7); ctx.fill();
  ctx.strokeStyle = "#e6c476"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = CORAL;
  ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.15 + Math.sin(now / 220 + i) * 1.2, 0, 7); ctx.fill();
  ctx.fillStyle = "#ffd9c9";
  ctx.beginPath(); ctx.arc(-2, -r * 0.18, 2.4, 0, 7); ctx.fill();
  ctx.restore();
}

function drawCartographer(ctx, s, rect) {
  const c = rect.cell;
  const x = rect.x + (s.player.px + 0.5) * c;
  const y = rect.y + (s.player.py + 0.5) * c;
  const light = ctx.createRadialGradient(x, y, 4, x, y, c * (2.2 + s.oil / 45));
  light.addColorStop(0, "rgba(255,214,120,.5)");
  light.addColorStop(0.55, "rgba(255,190,90,.16)");
  light.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = light;
  ctx.fillRect(x - c * 5, y - c * 5, c * 10, c * 10);
  const r = c * 0.52, bob = s.moving ? Math.abs(Math.sin(s.now / 90)) * 2.4 : 0;
  ctx.save(); ctx.translate(x, y - bob);
  ctx.fillStyle = "rgba(0,0,0,.35)";
  ctx.beginPath(); ctx.ellipse(0, r * 0.92 + bob, r * 0.62, r * 0.2, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#175263"; // oilskin cloak
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.95);
  ctx.quadraticCurveTo(r * 0.78, -r * 0.5, r * 0.66, r * 0.9);
  ctx.quadraticCurveTo(0, r * 1.08, -r * 0.66, r * 0.9);
  ctx.quadraticCurveTo(-r * 0.78, -r * 0.5, 0, -r * 0.95);
  ctx.fill();
  ctx.fillStyle = "#e8b64c"; // scarf
  ctx.beginPath(); ctx.ellipse(0, -r * 0.34, r * 0.42, r * 0.2, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#f0c297"; // face under the hood
  ctx.beginPath(); ctx.arc(0, -r * 0.62, r * 0.34, 0, 7); ctx.fill();
  ctx.fillStyle = "#0f3d4a";
  ctx.beginPath(); ctx.arc(0, -r * 0.74, r * 0.42, Math.PI, 0); ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(-r * 0.12, -r * 0.6, 2, 0, 7); ctx.arc(r * 0.12, -r * 0.6, 2, 0, 7); ctx.fill();
  // the atlas under one arm, the lantern in the other hand
  ctx.save(); ctx.rotate(-0.18);
  ctx.fillStyle = PARCHMENT; rr(ctx, -r * 0.95, -r * 0.05, r * 0.62, r * 0.78, 3); ctx.fill();
  ctx.strokeStyle = "#7a5c2a"; ctx.stroke();
  ctx.strokeStyle = "rgba(38,70,110,.8)"; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-r * 0.86, r * 0.55); ctx.lineTo(-r * 0.66, r * 0.3); ctx.lineTo(-r * 0.5, r * 0.42); ctx.lineTo(-r * 0.4, r * 0.08); ctx.stroke();
  ctx.restore();
  const lx = r * 0.88, ly = r * 0.18 + Math.sin(s.now / 260) * 1.6;
  ctx.strokeStyle = "#3a2c14"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(r * 0.45, -r * 0.05); ctx.lineTo(lx, ly - r * 0.42); ctx.stroke();
  ctx.fillStyle = "#2c2110"; rr(ctx, lx - r * 0.24, ly - r * 0.4, r * 0.48, r * 0.72, 5); ctx.fill();
  ctx.fillStyle = "#ffd977"; rr(ctx, lx - r * 0.16, ly - r * 0.3, r * 0.32, r * 0.52, 4); ctx.fill();
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath(); ctx.ellipse(lx, ly, r * 0.09, r * 0.18, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function drawMaze(ctx, s) {
  rr(ctx, VIEW.mazeX - 6, VIEW.mazeY - 6, VIEW.mazeW + 12, VIEW.mazeH + 12, 18);
  ctx.fillStyle = "#0a222e"; ctx.fill();
  ctx.strokeStyle = "rgba(232,182,76,.45)"; ctx.lineWidth = 1.6; ctx.stroke();
  const rect = mazeRect(s.maze), c = rect.cell;
  ctx.save();
  rr(ctx, rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, 10); ctx.clip();
  for (let y = 0; y < s.maze.rows; y++) {
    for (let x = 0; x < s.maze.cols; x++) {
      const k = keyOf(x, y);
      const known = s.explored.has(k), lit = s.visible.has(k);
      const px = rect.x + x * c, py = rect.y + y * c;
      if (s.maze.walls[y][x]) drawWallTile(ctx, s, x, y, px, py, c, known, lit);
      else drawFloorTile(ctx, s, x, y, px, py, c, known, lit);
    }
  }
  drawTrail(ctx, s, rect);
  for (const k of s.chalk) {
    const [x, y] = k.split(",").map(Number);
    text(ctx, "✕", rect.x + (x + 0.5) * c, rect.y + (y + 0.5) * c, c * 0.7, "rgba(255,255,255,.9)", "center", "bold");
  }
  const seen = (x, y) => s.explored.has(keyOf(x, y));
  for (const v of s.maze.valves) if (seen(v.x, v.y)) drawValve(ctx, rect.x + (v.x + .5) * c, rect.y + (v.y + .5) * c, c * .46, v.used);
  for (const v of s.maze.inkwells) if (!v.used && seen(v.x, v.y)) drawBottle(ctx, rect.x + (v.x + .5) * c, rect.y + (v.y + .5) * c, c * .46, "#26466e", "ink");
  for (const v of s.maze.oil) if (!v.used && seen(v.x, v.y)) drawBottle(ctx, rect.x + (v.x + .5) * c, rect.y + (v.y + .5) * c, c * .46, "#8a5a16", "oil");
  s.maze.keys.forEach((v, i) => {
    if (!v.taken && seen(v.x, v.y))
      drawKeyIcon(ctx, rect.x + (v.x + .5) * c, rect.y + (v.y + .5) * c, c * .5, Math.sin(s.now / 320 + i * 2) * 2.4);
  });
  drawExitGate(ctx, s, rect);
  s.sentinels.forEach((w, i) => {
    if (s.explored.has(keyOf(Math.round(w.px), Math.round(w.py))))
      drawSentinel(ctx, rect.x + (w.px + .5) * c, rect.y + (w.py + .5) * c, c * .5, s.now, i);
  });
  if (s.pulse > 0) {
    const x = rect.x + (s.player.px + .5) * c, y = rect.y + (s.player.py + .5) * c;
    ctx.strokeStyle = `rgba(127,212,201,${s.pulse})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, (1 - s.pulse) * c * 9 + c, 0, 7); ctx.stroke();
  }
  drawCartographer(ctx, s, rect);
  // the tide itself, creeping up the page as the clock runs down
  const tide = 1 - s.timeLeft / s.maze.chapter.seconds;
  if (tide > 0.45) {
    const top = rect.y + rect.h - (tide - 0.45) * rect.h * 0.5;
    ctx.fillStyle = "rgba(24,110,130,.28)";
    ctx.beginPath(); ctx.moveTo(rect.x - 6, rect.y + rect.h + 6);
    for (let x = rect.x - 6; x <= rect.x + rect.w + 6; x += 18)
      ctx.lineTo(x, top + Math.sin(x / 46 + s.now / 420) * 5);
    ctx.lineTo(rect.x + rect.w + 6, rect.y + rect.h + 6);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  return rect;
}

function drawAtlasMap(ctx, s, x, y, w, h) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = "#dcc491"; ctx.fill();
  ctx.strokeStyle = "#8a6c34"; ctx.lineWidth = 1.6; ctx.stroke();
  const c = Math.min((w - 18) / s.maze.cols, (h - 18) / s.maze.rows);
  const ox = x + (w - c * s.maze.cols) / 2, oy = y + (h - c * s.maze.rows) / 2;
  for (let ty = 0; ty < s.maze.rows; ty++) {
    for (let tx = 0; tx < s.maze.cols; tx++) {
      if (!s.explored.has(keyOf(tx, ty))) continue;
      ctx.fillStyle = s.maze.walls[ty][tx] ? "#33505c" : "#f2e2b2";
      ctx.fillRect(ox + tx * c, oy + ty * c, c + .4, c + .4);
    }
  }
  ctx.strokeStyle = "rgba(38,70,110,.9)"; ctx.lineWidth = 1.8; ctx.setLineDash([2, 3]);
  ctx.beginPath();
  s.trail.forEach(([tx, ty], i) => i ? ctx.lineTo(ox + (tx + .5) * c, oy + (ty + .5) * c) : ctx.moveTo(ox + (tx + .5) * c, oy + (ty + .5) * c));
  ctx.stroke(); ctx.setLineDash([]);
  const [ex, ey] = s.maze.exit;
  text(ctx, "✦", ox + (ex + .5) * c, oy + (ey + .5) * c, 17, "#a33d24", "center", "bold");
  for (const v of s.maze.keys) if (!v.taken && s.explored.has(keyOf(v.x, v.y)))
    text(ctx, "●", ox + (v.x + .5) * c, oy + (v.y + .5) * c, 13, "#8a5f08", "center", "bold");
  ctx.fillStyle = "#123c4a";
  ctx.beginPath(); ctx.arc(ox + (s.player.px + .5) * c, oy + (s.player.py + .5) * c, 5.5, 0, 7); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
}

function drawPanel(ctx, s) {
  const x = VIEW.panelX;
  rr(ctx, x, VIEW.mazeY - 6, VIEW.panelW, VIEW.mazeH + 12, 18);
  ctx.fillStyle = "rgba(9,30,40,.94)"; ctx.fill();
  ctx.strokeStyle = "rgba(232,182,76,.4)"; ctx.stroke();
  text(ctx, s.maze.chapter.name, x + 150, VIEW.mazeY + 20, 17, PARCHMENT, "center", "bold");
  text(ctx, `chart ${s.chapterIndex + 1} of ${CHAPTERS.length} · seed “${s.seedText}”`, x + 150, VIEW.mazeY + 44, 13, "rgba(230,211,163,.68)", "center");
  drawAtlasMap(ctx, s, x + 18, VIEW.mazeY + 62, 264, 188);
  const done = Math.round(100 * s.explored.size / (s.maze.cols * s.maze.rows));
  text(ctx, `THE ATLAS — ${done}% inked`, x + 150, VIEW.mazeY + 268, 13, GOLD, "center", "bold");
  rr(ctx, x + 24, VIEW.mazeY + 282, 252, 9, 5); ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fill();
  rr(ctx, x + 24, VIEW.mazeY + 282, 252 * done / 100, 9, 5); ctx.fillStyle = "#7fd4c9"; ctx.fill();

  const need = s.maze.keys.length - s.keysHeld;
  const lines = need > 0
    ? [`Find ${need} more brass key${need > 1 ? "s" : ""},`, "then reach the ✦ gate."]
    : ["The gate is open.", "Run for the ✦ before the tide!"];
  text(ctx, "OBJECTIVE", x + 24, VIEW.mazeY + 318, 12, "rgba(230,211,163,.6)", "left", "bold");
  lines.forEach((l, i) => text(ctx, l, x + 24, VIEW.mazeY + 342 + i * 22, 17, PARCHMENT));

  text(ctx, `ink  ${"●".repeat(s.ink)}${"○".repeat(Math.max(0, 5 - s.ink))}`, x + 24, VIEW.mazeY + 402, 16, "#9fc3e8");
  text(ctx, `par ${s.maze.parSteps} steps · you ${s.steps}`, x + 160, VIEW.mazeY + 402, 14, "rgba(230,211,163,.8)");
  const legend = [
    ["●", GOLD, "brass key — opens the gate"],
    ["◎", CORAL, "tide valve — +25 seconds"],
    ["◉", "#e6c476", "warden — costs a heart"],
    ["✦", "#7fd4c9", "the way out"],
  ];
  legend.forEach(([g, col, label], i) => {
    text(ctx, g, x + 34, VIEW.mazeY + 438 + i * 26, 18, col, "center", "bold");
    text(ctx, label, x + 56, VIEW.mazeY + 438 + i * 26, 14.5, "rgba(230,211,163,.88)");
  });
  text(ctx, "Space pulse · C chalk · click to walk", x + 150, VIEW.mazeY + 556, 13, "rgba(230,211,163,.62)", "center");
}

function veil(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(4,14,20,${alpha})`;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function card(ctx, w, h) {
  const x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2;
  rr(ctx, x, y, w, h, 22);
  ctx.fillStyle = "#e2cd9c"; ctx.fill();
  ctx.strokeStyle = "#8a6c34"; ctx.lineWidth = 2.4; ctx.stroke();
  rr(ctx, x + 12, y + 12, w - 24, h - 24, 16);
  ctx.strokeStyle = "rgba(122,92,42,.55)"; ctx.lineWidth = 1.2; ctx.stroke();
  return { x, y };
}

function drawTitle(ctx, s) {
  veil(ctx, 0.45);
  const { x, y } = card(ctx, 680, 520);
  drawCompassRose(ctx, VIEW.w / 2, y + 86, 52, s.now / 12000);
  text(ctx, "TIDEBOUND ATLAS", VIEW.w / 2, y + 176, 46, INK, "center", "bold");
  text(ctx, "five drowned charts · one lantern · a tide that will not wait", VIEW.w / 2, y + 216, 17, "#5a4a26", "center");
  const how = [
    "Walk the archive and your atlas inks itself in.",
    "Brass keys open the ✦ gate. Valves buy back the tide.",
    "Wardens patrol the stacks — a wrong turn costs a heart.",
    "Space spends ink on a compass pulse. C leaves chalk.",
    "Click any corridor and the cartographer routes there.",
  ];
  how.forEach((l, i) => text(ctx, l, VIEW.w / 2, y + 266 + i * 30, 18, "#2c3a3a", "center"));
  rr(ctx, VIEW.w / 2 - 150, y + 424, 300, 52, 14);
  ctx.fillStyle = TEAL; ctx.fill();
  text(ctx, "▶  BEGIN THE CHART", VIEW.w / 2, y + 451, 20, "#eaf6ef", "center", "bold");
  text(ctx, `seed “${s.seedText}” · WASD / arrows / mouse / touch`, VIEW.w / 2, y + 496, 13, "#7a6538", "center");
  void x;
}

function drawEndCard(ctx, s) {
  veil(ctx, 0.55);
  const { y } = card(ctx, 620, 440);
  const won = s.screen === "win", clear = s.screen === "clear";
  text(ctx, won ? "THE ATLAS IS WHOLE" : clear ? "CHART INKED ✓" : "THE TIDE TOOK THE PAGE",
    VIEW.w / 2, y + 74, 36, INK, "center", "bold");
  text(ctx, s.maze.chapter.name, VIEW.w / 2, y + 116, 17, "#5a4a26", "center");
  const st = s.levelStats || {};
  const rows = [
    ["time on the chart", formatTime(st.elapsed ?? s.elapsed)],
    ["tide to spare", formatTime(st.spare ?? s.timeLeft)],
    ["steps / par", `${st.steps ?? s.steps} / ${s.maze.parSteps}`],
    ["atlas inked", `${st.inked ?? 0}%`],
    ["chart score", String(st.score ?? s.score)],
    ["running score", String(s.totalScore + (clear || won ? 0 : s.score))],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, VIEW.w / 2 - 190, y + 168 + i * 34, 18, "#4a5a58");
    text(ctx, v, VIEW.w / 2 + 190, y + 168 + i * 34, 20, INK, "right", "bold");
  });
  rr(ctx, VIEW.w / 2 - 170, y + 382, 340, 46, 13);
  ctx.fillStyle = TEAL; ctx.fill();
  text(ctx, clear ? "▶  NEXT CHART" : "↻  CHART IT AGAIN", VIEW.w / 2, y + 406, 19, "#eaf6ef", "center", "bold");
}

export function render(ctx, s) {
  drawBackdrop(ctx, s.now);
  drawHeader(ctx, s);
  drawMaze(ctx, s);
  drawPanel(ctx, s);
  if (s.message && s.now < s.messageUntil) {
    const w = Math.max(300, s.message.length * 10.5);
    rr(ctx, VIEW.w / 2 - w / 2, 648, w, 42, 13);
    ctx.fillStyle = "rgba(6,22,30,.92)"; ctx.fill();
    ctx.strokeStyle = "rgba(232,182,76,.6)"; ctx.stroke();
    text(ctx, s.message, VIEW.w / 2, 670, 18, "#ffe9b0", "center", "bold");
  }
  if (s.screen === "title") drawTitle(ctx, s);
  if (s.screen === "pause") {
    veil(ctx, 0.6);
    text(ctx, "⏸  THE TIDE HOLDS ITS BREATH", VIEW.w / 2, 340, 34, PARCHMENT, "center", "bold");
    text(ctx, "P to walk on · R to re-chart · M sound", VIEW.w / 2, 386, 18, "rgba(230,211,163,.8)", "center");
  }
  if (["clear", "win", "lose"].includes(s.screen)) drawEndCard(ctx, s);
}
