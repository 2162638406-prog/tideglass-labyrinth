// Maze generation and pathfinding. A maze is a grid of cells carved by a
// recursive backtracker, then braided (some dead ends opened into loops) so a
// wrong turn costs time rather than ending the run. Tiles expand each cell to
// a 2x2 block plus walls, which is what collision and rendering walk on.

export const DIRS = [
  { x: 0, y: -1, wall: 1, opposite: 4 },
  { x: 1, y: 0, wall: 2, opposite: 8 },
  { x: 0, y: 1, wall: 4, opposite: 1 },
  { x: -1, y: 0, wall: 8, opposite: 2 },
];

export function generateMaze(cols, rows, rng, braid = 0.14) {
  const cells = Array.from({ length: cols * rows }, () => ({ walls: 15, seen: false }));
  const at = (x, y) => cells[y * cols + x];
  const stack = [{ x: 0, y: 0 }];
  at(0, 0).seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.x, ny = cur.y + d.y;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !at(nx, ny).seen;
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = rng.pick(options);
    at(cur.x, cur.y).walls &= ~dir.wall;
    at(cur.x + dir.x, cur.y + dir.y).walls &= ~dir.opposite;
    at(cur.x + dir.x, cur.y + dir.y).seen = true;
    stack.push({ x: cur.x + dir.x, y: cur.y + dir.y });
  }
  // Braid: knock through a share of dead-end walls to make loops and escapes.
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const cell = at(x, y);
    const open = DIRS.filter((d) => !(cell.walls & d.wall)).length;
    if (open === 1 && rng.chance(braid)) {
      const closed = DIRS.filter((d) => {
        const nx = x + d.x, ny = y + d.y;
        return (cell.walls & d.wall) && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
      });
      if (closed.length) {
        const dir = rng.pick(closed);
        cell.walls &= ~dir.wall;
        at(x + dir.x, y + dir.y).walls &= ~dir.opposite;
      }
    }
  }
  return { cols, rows, cells };
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

export function neighbours(maze, x, y) {
  const cell = cellAt(maze, x, y);
  if (!cell) return [];
  return DIRS.filter((d) => !(cell.walls & d.wall))
    .map((d) => ({ x: x + d.x, y: y + d.y }))
    .filter((p) => cellAt(maze, p.x, p.y));
}

// Breadth-first distances from one cell; -1 where unreachable (never, in a
// carved maze, but callers stay honest).
export function distanceField(maze, from) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[from.y * maze.cols + from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of neighbours(maze, cur.x, cur.y)) {
      const i = next.y * maze.cols + next.x;
      if (dist[i] === -1) { dist[i] = dist[cur.y * maze.cols + cur.x] + 1; queue.push(next); }
    }
  }
  return dist;
}

export function findPath(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [from];
  const prev = new Map([[`${from.x},${from.y}`, null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of neighbours(maze, cur.x, cur.y)) {
      const key = `${next.x},${next.y}`;
      if (prev.has(key)) continue;
      prev.set(key, cur);
      if (next.x === to.x && next.y === to.y) {
        const path = [next];
        let step = cur;
        while (step) { path.unshift(step); step = prev.get(`${step.x},${step.y}`); }
        return path;
      }
      queue.push(next);
    }
  }
  return [];
}

export function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (neighbours(maze, x, y).length === 1) ends.push({ x, y });
  }
  return ends;
}

export function farthestCell(maze, from, rng, avoid = []) {
  const dist = distanceField(maze, from);
  let best = from, bestDist = -1;
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (avoid.some((a) => a.x === x && a.y === y)) continue;
    const d = dist[y * maze.cols + x] + rng.next() * 3;
    if (d > bestDist) { bestDist = d; best = { x, y }; }
  }
  return best;
}

// Tile view: (2*cols+1) x (2*rows+1); 1 is wall, 0 is floor. Cell centres sit
// on odd coordinates, which keeps movement and collision in one space.
export function tileGrid(maze) {
  const w = maze.cols * 2 + 1, h = maze.rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(1);
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    tiles[(2 * y + 1) * w + (2 * x + 1)] = 0;
    const cell = cellAt(maze, x, y);
    if (!(cell.walls & 2)) tiles[(2 * y + 1) * w + (2 * x + 2)] = 0;
    if (!(cell.walls & 4)) tiles[(2 * y + 2) * w + (2 * x + 1)] = 0;
  }
  return { w, h, tiles };
}

export const cellCentre = (cell) => ({ x: cell.x * 2 + 1.5, y: cell.y * 2 + 1.5 });
export const cellOf = (pos) => ({
  x: Math.max(0, Math.floor((pos.x - 0.5) / 2)),
  y: Math.max(0, Math.floor((pos.y - 0.5) / 2)),
});
