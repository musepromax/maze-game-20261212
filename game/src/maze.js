// Maze generation and route-finding for Tidebound Atlas.
// A chart is carved by a depth-first walk, then braided: a few walls are
// knocked through so wrong turns loop back instead of always dead-ending,
// and so the sentinels have more than one way to reach you.

import { makeRandom, hashSeed } from "./random.js";

export const CHAPTERS = [
  { name: "I · The Sunken Reading Room", cols: 23, rows: 15, keys: 1, sentinels: 1, seconds: 150, braid: 0.06 },
  { name: "II · Stacks of the Low Tide", cols: 27, rows: 17, keys: 2, sentinels: 2, seconds: 180, braid: 0.08 },
  { name: "III · The Clockwork Cistern", cols: 31, rows: 19, keys: 2, sentinels: 3, seconds: 210, braid: 0.10 },
  { name: "IV · Gallery of False Exits", cols: 35, rows: 21, keys: 3, sentinels: 4, seconds: 240, braid: 0.12 },
  { name: "V · The Atlas Vault", cols: 39, rows: 23, keys: 3, sentinels: 5, seconds: 280, braid: 0.14 },
];

export const keyOf = (x, y) => x + "," + y;
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function isFloor(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows && !maze.walls[y][x];
}

function carvePassages(rng, cols, rows, walls) {
  const seen = new Set([keyOf(1, 1)]);
  const stack = [[1, 1]];
  walls[1][1] = false;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS
      .map(([dx, dy]) => [x + dx * 2, y + dy * 2, x + dx, y + dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && !seen.has(keyOf(nx, ny)));
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = rng.pick(options);
    walls[wy][wx] = false;
    walls[ny][nx] = false;
    seen.add(keyOf(nx, ny));
    stack.push([nx, ny]);
  }
}

function braidLoops(rng, cols, rows, walls, amount) {
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (!walls[y][x]) continue;
      const horizontal = !walls[y][x - 1] && !walls[y][x + 1];
      const vertical = !walls[y - 1][x] && !walls[y + 1][x];
      if ((horizontal || vertical) && rng.chance(amount)) walls[y][x] = false;
    }
  }
}

export function distanceField(maze, sx, sy) {
  const dist = new Map([[keyOf(sx, sy), 0]]);
  const queue = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    const d = dist.get(keyOf(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (isFloor(maze, nx, ny) && !dist.has(keyOf(nx, ny))) {
        dist.set(keyOf(nx, ny), d + 1);
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

export function findPath(maze, sx, sy, tx, ty) {
  if (!isFloor(maze, tx, ty)) return [];
  const came = new Map([[keyOf(sx, sy), null]]);
  const queue = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    if (x === tx && y === ty) break;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (isFloor(maze, nx, ny) && !came.has(keyOf(nx, ny))) {
        came.set(keyOf(nx, ny), [x, y]);
        queue.push([nx, ny]);
      }
    }
  }
  if (!came.has(keyOf(tx, ty))) return [];
  const path = [];
  let at = [tx, ty];
  while (at) { path.push(at); at = came.get(keyOf(at[0], at[1])); }
  return path.reverse();
}

function floorTiles(maze) {
  const tiles = [];
  for (let y = 0; y < maze.rows; y++)
    for (let x = 0; x < maze.cols; x++)
      if (!maze.walls[y][x]) tiles.push([x, y]);
  return tiles;
}

function deadEnds(maze) {
  return floorTiles(maze).filter(([x, y]) =>
    DIRS.filter(([dx, dy]) => isFloor(maze, x + dx, y + dy)).length === 1);
}

// Spread picks out: each new point must keep its distance from the rest,
// so keys pull the route across the whole chart instead of clustering.
function spreadPicks(rng, candidates, count, taken, minGap) {
  const picks = [];
  for (const [x, y] of rng.shuffle(candidates)) {
    if (picks.length >= count) break;
    if (taken.has(keyOf(x, y))) continue;
    if (picks.some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) < minGap)) continue;
    picks.push([x, y]);
    taken.add(keyOf(x, y));
  }
  for (const [x, y] of candidates) {
    if (picks.length >= count) break;
    if (!taken.has(keyOf(x, y))) { picks.push([x, y]); taken.add(keyOf(x, y)); }
  }
  return picks;
}

export function generateMaze(seedText, chapterIndex) {
  const chapter = CHAPTERS[chapterIndex];
  const seed = hashSeed(seedText + "::" + chapterIndex);
  const rng = makeRandom(seed);
  const { cols, rows } = chapter;
  const walls = Array.from({ length: rows }, () => Array(cols).fill(true));
  carvePassages(rng, cols, rows, walls);
  braidLoops(rng, cols, rows, walls, chapter.braid);
  const maze = { cols, rows, walls, seed, chapter, chapterIndex };

  const start = [1, 1];
  const fromStart = distanceField(maze, start[0], start[1]);
  let exit = start, farthest = -1;
  for (const [k, d] of fromStart) {
    if (d > farthest) { farthest = d; exit = k.split(",").map(Number); }
  }
  maze.start = start;
  maze.exit = exit;
  maze.parSteps = farthest;

  const taken = new Set([keyOf(...start), keyOf(...exit)]);
  const ends = deadEnds(maze).filter(([x, y]) => (fromStart.get(keyOf(x, y)) || 0) > 6);
  const open = floorTiles(maze).filter(([x, y]) => (fromStart.get(keyOf(x, y)) || 0) > 8);
  maze.keys = spreadPicks(rng, ends.length ? ends : open, chapter.keys, taken, 9)
    .map(([x, y]) => ({ x, y, taken: false }));
  maze.valves = spreadPicks(rng, open, 2, taken, 12).map(([x, y]) => ({ x, y, used: false }));
  maze.inkwells = spreadPicks(rng, open, 3, taken, 8).map(([x, y]) => ({ x, y, used: false }));
  maze.oil = spreadPicks(rng, open, 2, taken, 10).map(([x, y]) => ({ x, y, used: false }));
  maze.sentinelSpawns = spreadPicks(rng,
    open.filter(([x, y]) => (fromStart.get(keyOf(x, y)) || 0) > 14),
    chapter.sentinels, taken, 8);
  maze.solution = findPath(maze, start[0], start[1], exit[0], exit[1]);
  return maze;
}
