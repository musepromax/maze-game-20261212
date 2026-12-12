// Tidebound Atlas — game state, movement, wardens and the rising tide.
// You are the last cartographer of a drowned archive: five seeded charts,
// brass keys, tide valves, ink, chalk and clockwork wardens, all against
// a clock that floods the page if you dawdle.

import { generateMaze, findPath, distanceField, isFloor, keyOf, DIRS, CHAPTERS } from "./maze.js";
import { render, mazeRect } from "./render.js";
import { sound, setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const SEED = params.get("seed") || "low-tide";
const SHOT = params.get("shot");

const s = {
  screen: "title", seedText: SEED, chapterIndex: 0, maze: null,
  player: { x: 1, y: 1, px: 1, py: 1 }, sentinels: [],
  explored: new Set(), visible: new Set(), trail: [], chalk: new Set(),
  queue: [], keysHeld: 0, ink: 3, oil: 100, hearts: 3,
  steps: 0, score: 0, totalScore: 0, elapsed: 0, timeLeft: 0,
  now: 0, moving: false, pulse: 0, invuln: 0, wardenClock: 0,
  message: "", messageUntil: 0, levelStats: null, frozen: false,
};

function say(message, seconds = 2.6) {
  s.message = message;
  s.messageUntil = s.now + seconds * 1000;
}

export function startChapter(index, keepScore = true) {
  s.chapterIndex = index;
  s.maze = generateMaze(s.seedText, index);
  const [sx, sy] = s.maze.start;
  s.player = { x: sx, y: sy, px: sx, py: sy };
  s.sentinels = s.maze.sentinelSpawns.map(([x, y]) => ({ x, y, px: x, py: y }));
  s.explored = new Set(); s.trail = [[sx, sy]]; s.chalk = new Set(); s.queue = [];
  s.keysHeld = 0; s.ink = 3; s.oil = 100; s.hearts = 3;
  s.steps = 0; s.score = 0; s.elapsed = 0;
  s.timeLeft = s.maze.chapter.seconds;
  s.invuln = 0; s.pulse = 0; s.levelStats = null;
  if (!keepScore) s.totalScore = 0;
  refreshSight();
}

function sightRadius() { return 3.2 + s.oil / 28; }

function revealAround(x, y, radius, into) {
  const r = Math.ceil(radius);
  for (let ty = y - r; ty <= y + r; ty++)
    for (let tx = x - r; tx <= x + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= s.maze.cols || ty >= s.maze.rows) continue;
      if (Math.hypot(tx - x, ty - y) <= radius) into.add(keyOf(tx, ty));
    }
}

function refreshSight() {
  s.visible = new Set();
  revealAround(s.player.x, s.player.y, sightRadius(), s.visible);
  for (const k of s.visible) s.explored.add(k);
  s.explored.add(keyOf(...s.maze.exit)); // the gate bell is always audible
}

function inkedPercent() {
  return Math.round(100 * s.explored.size / (s.maze.cols * s.maze.rows));
}

function finishChart() {
  const bonus = Math.round(s.timeLeft) * 10
    + Math.max(0, s.maze.parSteps * 2 - s.steps) * 2
    + inkedPercent() * 5 + s.hearts * 150;
  s.score += bonus;
  s.levelStats = {
    elapsed: s.elapsed, spare: s.timeLeft, steps: s.steps,
    inked: inkedPercent(), score: s.score,
  };
  s.totalScore += s.score;
  s.score = 0;
  if (s.chapterIndex >= CHAPTERS.length - 1) { s.screen = "win"; sound.fanfare(); }
  else { s.screen = "clear"; sound.gate(); }
}

function loseChart(reason) {
  s.levelStats = {
    elapsed: s.elapsed, spare: Math.max(0, s.timeLeft), steps: s.steps,
    inked: inkedPercent(), score: s.score,
  };
  s.screen = "lose";
  say(reason, 4);
  sound.drowned();
}

function onEnterTile() {
  const { x, y } = s.player;
  s.steps++;
  const last = s.trail[s.trail.length - 1];
  if (!last || last[0] !== x || last[1] !== y) s.trail.push([x, y]);
  refreshSight();
  for (const k of s.maze.keys) {
    if (!k.taken && k.x === x && k.y === y) {
      k.taken = true; s.keysHeld++; s.score += 250; sound.key();
      say(s.keysHeld >= s.maze.keys.length
        ? "✦  The gate bell answers — the way out is open!"
        : `●  Brass key ${s.keysHeld} of ${s.maze.keys.length}`);
    }
  }
  for (const v of s.maze.valves) {
    if (!v.used && v.x === x && v.y === y) {
      v.used = true; s.timeLeft += 25; s.score += 100; sound.valve();
      say("◎  Tide valve turned — the water falls back 25 seconds");
    }
  }
  for (const v of s.maze.inkwells) {
    if (!v.used && v.x === x && v.y === y) {
      v.used = true; s.ink = Math.min(5, s.ink + 2); s.score += 50; sound.ink();
      say("Inkwell — two more compass pulses");
    }
  }
  for (const v of s.maze.oil) {
    if (!v.used && v.x === x && v.y === y) {
      v.used = true; s.oil = 100; s.score += 50; sound.ink();
      say("Lantern oil — the light reaches further");
      refreshSight();
    }
  }
  const [ex, ey] = s.maze.exit;
  if (x === ex && y === ey) {
    if (s.keysHeld >= s.maze.keys.length) finishChart();
    else { say(`🔒  Locked. ${s.maze.keys.length - s.keysHeld} brass key(s) still in the stacks.`); sound.bump(); }
  }
}

function stepToward(dx, dy) {
  const nx = s.player.x + dx, ny = s.player.y + dy;
  if (!isFloor(s.maze, nx, ny)) { sound.bump(); return false; }
  s.queue = [[nx, ny]];
  return true;
}

function routeTo(tx, ty) {
  const path = findPath(s.maze, s.player.x, s.player.y, tx, ty);
  if (path.length > 1) { s.queue = path.slice(1); return true; }
  return false;
}

function compassPulse() {
  if (s.ink <= 0) { say("The ink is dry — find an inkwell"); sound.bump(); return; }
  s.ink--; s.pulse = 1; sound.pulse();
  revealAround(s.player.x, s.player.y, 9, s.explored);
  // the pulse also sketches the true route's next stretch onto the atlas
  const route = findPath(s.maze, s.player.x, s.player.y, ...s.maze.exit);
  route.slice(0, 16).forEach(([x, y]) => revealAround(x, y, 1.4, s.explored));
  say("✦  Compass pulse — the page remembers more than you saw");
}

function moveWardens() {
  const field = distanceField(s.maze, s.player.x, s.player.y);
  for (const w of s.sentinels) {
    const here = field.get(keyOf(w.x, w.y)) ?? 999;
    const options = DIRS.map(([dx, dy]) => [w.x + dx, w.y + dy])
      .filter(([x, y]) => isFloor(s.maze, x, y));
    if (!options.length) continue;
    let next;
    if (here <= 10) {
      next = options.sort((a, b) =>
        (field.get(keyOf(...a)) ?? 999) - (field.get(keyOf(...b)) ?? 999))[0];
      if ((field.get(keyOf(...next)) ?? 999) >= here && Math.random() < 0.5) continue;
    } else {
      next = options[Math.floor(Math.random() * options.length)];
    }
    [w.x, w.y] = next;
  }
}

function wardenTouch() {
  if (s.invuln > 0) return;
  if (!s.sentinels.some((w) => w.x === s.player.x && w.y === s.player.y)) return;
  s.hearts--; s.invuln = 2.2; s.timeLeft -= 5; s.queue = [];
  sound.hurt();
  if (s.hearts <= 0) { loseChart("The wardens shelved you among the drowned books."); return; }
  say("◉  A warden! A heart and five seconds, gone.");
  const back = s.trail[Math.max(0, s.trail.length - 6)] || s.maze.start;
  [s.player.x, s.player.y] = back;
  s.player.px = back[0]; s.player.py = back[1];
  refreshSight();
}

const held = new Set();
function update(dt) {
  if (s.screen !== "play" || s.frozen) return;
  s.elapsed += dt;
  s.timeLeft -= dt;
  s.oil = Math.max(18, s.oil - dt * 0.55);
  s.invuln = Math.max(0, s.invuln - dt);
  s.pulse = Math.max(0, s.pulse - dt * 0.8);
  if (s.timeLeft <= 0) { s.timeLeft = 0; loseChart("The tide came in over the reading room."); return; }

  if (!s.queue.length) {
    const dir = held.has("left") ? [-1, 0] : held.has("right") ? [1, 0]
      : held.has("up") ? [0, -1] : held.has("down") ? [0, 1] : null;
    if (dir) stepToward(...dir);
  }
  s.moving = s.queue.length > 0;
  if (s.queue.length) {
    const [tx, ty] = s.queue[0];
    const speed = 7.2 * dt;
    const dx = tx - s.player.px, dy = ty - s.player.py;
    const d = Math.hypot(dx, dy);
    if (d <= speed) {
      s.player.px = tx; s.player.py = ty;
      s.player.x = tx; s.player.y = ty;
      s.queue.shift();
      sound.step();
      onEnterTile();
    } else {
      s.player.px += dx / d * speed;
      s.player.py += dy / d * speed;
    }
  }
  s.wardenClock += dt;
  if (s.wardenClock > 0.62) { s.wardenClock = 0; moveWardens(); }
  for (const w of s.sentinels) {
    w.px += (w.x - w.px) * Math.min(1, dt * 7);
    w.py += (w.y - w.py) * Math.min(1, dt * 7);
  }
  wardenTouch();
}

function advance() {
  if (s.screen === "title") { s.screen = "play"; say("Find the brass keys. Mind the wardens. Beat the tide."); }
  else if (s.screen === "clear") { startChapter(s.chapterIndex + 1); s.screen = "play"; }
  else if (s.screen === "lose") { startChapter(s.chapterIndex); s.screen = "play"; }
  else if (s.screen === "win") { startChapter(0, false); s.screen = "play"; }
}

const KEYMAP = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
  a: "left", d: "right", w: "up", s: "down", A: "left", D: "right", W: "up", S: "down",
};
addEventListener("keydown", (e) => {
  if (KEYMAP[e.key]) { held.add(KEYMAP[e.key]); s.queue = s.queue.slice(0, 1); e.preventDefault(); }
  else if (e.key === " ") { e.preventDefault(); if (s.screen === "play") compassPulse(); else advance(); }
  else if (e.key === "Enter") advance();
  else if (e.key === "c" || e.key === "C") {
    const k = keyOf(s.player.x, s.player.y);
    s.chalk.has(k) ? s.chalk.delete(k) : s.chalk.add(k);
    sound.chalk();
  }
  else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    if (s.screen === "play") s.screen = "pause";
    else if (s.screen === "pause") s.screen = "play";
  }
  else if (e.key === "r" || e.key === "R") { startChapter(s.chapterIndex); s.screen = "play"; }
  else if (e.key === "m" || e.key === "M") { setMuted(!isMuted()); say(isMuted() ? "Sound off" : "Sound on"); }
});
addEventListener("keyup", (e) => { if (KEYMAP[e.key]) held.delete(KEYMAP[e.key]); });

function canvasPoint(e) {
  const box = canvas.getBoundingClientRect();
  return [(e.clientX - box.left) * canvas.width / box.width,
          (e.clientY - box.top) * canvas.height / box.height];
}
let pressAt = null;
canvas.addEventListener("pointerdown", (e) => { pressAt = canvasPoint(e); });
canvas.addEventListener("pointerup", (e) => {
  const [x, y] = canvasPoint(e);
  if (s.screen !== "play") { advance(); return; }
  if (pressAt && Math.hypot(x - pressAt[0], y - pressAt[1]) > 42) {
    const dx = x - pressAt[0], dy = y - pressAt[1];
    stepToward(...(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]));
    return;
  }
  const rect = mazeRect(s.maze);
  const tx = Math.floor((x - rect.x) / rect.cell), ty = Math.floor((y - rect.y) / rect.cell);
  if (isFloor(s.maze, tx, ty) && routeTo(tx, ty)) say("Route inked — walking it now", 1.2);
});

// Screenshot staging: real states of the real game, reached by walking the
// true solution, so every picture is a render of this code and nothing else.
function stageShot(which) {
  s.frozen = true;
  s.now = 48210;
  const walkSolution = (fraction) => {
    const path = s.maze.solution;
    const upto = Math.max(2, Math.floor(path.length * fraction));
    s.trail = path.slice(0, upto);
    const [x, y] = s.trail[s.trail.length - 1];
    s.player = { x, y, px: x, py: y };
    s.steps = upto + 17;
    s.trail.forEach(([tx, ty]) => revealAround(tx, ty, 4.4, s.explored));
    refreshSight();
  };
  if (which === "1") {
    startChapter(1); s.screen = "play"; walkSolution(0.52);
    s.maze.keys[0].taken = true; s.keysHeld = 1; s.score = 650; s.ink = 4; s.oil = 78;
    s.elapsed = 74; s.timeLeft = 106;
    s.chalk.add(keyOf(...s.trail[Math.floor(s.trail.length / 2)]));
    const near = s.maze.solution[Math.min(s.maze.solution.length - 1, s.trail.length + 7)];
    if (s.sentinels[0] && near) Object.assign(s.sentinels[0], { x: near[0], y: near[1], px: near[0], py: near[1] });
    revealAround(near[0], near[1], 3, s.explored);
    say("●  Brass key 1 of 2 — a warden patrols the next stack", 99);
  } else if (which === "2") {
    startChapter(0); walkSolution(0.3); s.screen = "title";
    s.elapsed = 0; s.timeLeft = s.maze.chapter.seconds; s.steps = 0;
  } else if (which === "3") {
    startChapter(3); s.screen = "play"; walkSolution(0.86);
    s.maze.keys.forEach((k) => { k.taken = true; });
    s.keysHeld = s.maze.keys.length; s.score = 1450; s.totalScore = 3980;
    s.hearts = 2; s.ink = 2; s.oil = 46; s.elapsed = 196; s.timeLeft = 44; s.pulse = 0.55;
    say("✦  The gate is open — run, the tide is at your ankles!", 99);
  } else if (which === "4") {
    startChapter(2); s.screen = "play"; walkSolution(0.97);
    s.maze.keys.forEach((k) => { k.taken = true; });
    s.keysHeld = s.maze.keys.length; s.score = 900; s.totalScore = 2410;
    s.elapsed = 138; s.timeLeft = 72; s.hearts = 3;
    finishChart();
  }
}

if (SHOT) {
  // a clean 1280x720 frame for the maker's screenshots, same canvas, no chrome
  document.getElementById("hint").remove();
  const stage = document.getElementById("stage");
  stage.style.padding = "0"; stage.style.minHeight = "720px";
  canvas.style.width = "1280px"; canvas.style.borderRadius = "0";
}
startChapter(0, false);
if (SHOT) stageShot(SHOT);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!s.frozen) s.now = now;
  update(dt);
  render(ctx, s);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
