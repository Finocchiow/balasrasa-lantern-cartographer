// Maze generation and pathfinding. A maze is a grid of cells; each cell keeps
// a wall bitmask (1 north, 2 east, 4 south, 8 west). Generation carves a
// perfect maze with an iterative depth-first walk, then knocks out a few
// extra walls so the chart has loops to argue about, not one forced line.
import { mulberry32, shuffled } from './random.js';

export const WALL = { north: 1, east: 2, south: 4, west: 8 };
export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: WALL.north, opposite: WALL.south },
  { name: 'east', dx: 1, dy: 0, wall: WALL.east, opposite: WALL.west },
  { name: 'south', dx: 0, dy: 1, wall: WALL.south, opposite: WALL.north },
  { name: 'west', dx: -1, dy: 0, wall: WALL.west, opposite: WALL.east },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inside(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function canWalk(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (!inside(maze, nx, ny)) return false;
  return (maze.walls[cellIndex(maze, x, y)] & dir.wall) === 0;
}

export function generateMaze(cols, rows, seed) {
  const random = mulberry32(seed);
  const walls = new Array(cols * rows).fill(15);
  const visited = new Array(cols * rows).fill(false);
  const maze = { cols, rows, walls, seed };
  const stack = [{ x: 0, y: 0 }];
  visited[0] = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      return inside(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    const nx = current.x + dir.dx;
    const ny = current.y + dir.dy;
    walls[cellIndex(maze, current.x, current.y)] &= ~dir.wall;
    walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
    visited[cellIndex(maze, nx, ny)] = true;
    stack.push({ x: nx, y: ny });
  }
  // Knock out roughly one wall in fourteen so routes can loop and shortcuts
  // exist for a cartographer who charts carefully.
  const loops = Math.floor((cols * rows) / 14);
  for (let i = 0; i < loops; i += 1) {
    const x = 1 + Math.floor(random() * (cols - 2));
    const y = 1 + Math.floor(random() * (rows - 2));
    const dir = DIRS[Math.floor(random() * DIRS.length)];
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inside(maze, nx, ny)) continue;
    walls[cellIndex(maze, x, y)] &= ~dir.wall;
    walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
  }
  return maze;
}

// Breadth-first distances from a cell, used for key placement and click paths.
export function distancesFrom(maze, start) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[cellIndex(maze, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    const d = dist[cellIndex(maze, current.x, current.y)];
    for (const dir of DIRS) {
      if (!canWalk(maze, current.x, current.y, dir)) continue;
      const next = { x: current.x + dir.dx, y: current.y + dir.dy };
      const idx = cellIndex(maze, next.x, next.y);
      if (dist[idx] !== -1) continue;
      dist[idx] = d + 1;
      queue.push(next);
    }
  }
  return dist;
}

export function findPath(maze, start, goal, allowed = null) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const cameFrom = new Map();
  const queue = [start];
  cameFrom.set(cellIndex(maze, start.x, start.y), null);
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    for (const dir of DIRS) {
      if (!canWalk(maze, current.x, current.y, dir)) continue;
      const next = { x: current.x + dir.dx, y: current.y + dir.dy };
      const idx = cellIndex(maze, next.x, next.y);
      if (cameFrom.has(idx)) continue;
      if (allowed && !allowed.has(idx)) continue;
      cameFrom.set(idx, current);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [];
        let node = next;
        while (node && !(node.x === start.x && node.y === start.y)) {
          path.push(node);
          node = cameFrom.get(cellIndex(maze, node.x, node.y));
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

// The brass key hides in a dead end far from the start and well off the direct
// line to the lighthouse, so fetching it is a real detour worth charting.
export function placeKey(maze, start, exit) {
  const fromStart = distancesFrom(maze, start);
  const fromExit = distancesFrom(maze, exit);
  const direct = fromStart[cellIndex(maze, exit.x, exit.y)];
  const candidates = [];
  for (let y = 1; y < maze.rows - 1; y += 1) {
    for (let x = 1; x < maze.cols - 1; x += 1) {
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      const idx = cellIndex(maze, x, y);
      const openings = DIRS.filter((dir) => canWalk(maze, x, y, dir)).length;
      const detour = fromStart[idx] + fromExit[idx] - direct;
      candidates.push({ x, y, deadEnd: openings === 1, detour, reach: fromStart[idx] });
    }
  }
  candidates.sort((a, b) => {
    if (a.deadEnd !== b.deadEnd) return a.deadEnd ? -1 : 1;
    return b.detour + b.reach * 0.35 - (a.detour + a.reach * 0.35);
  });
  const random = mulberry32(maze.seed * 7 + 13);
  const pool = candidates.slice(0, 6);
  return pool[Math.floor(random() * pool.length)];
}

export function randomDeadEnds(maze, count) {
  const random = mulberry32(maze.seed * 31 + 7);
  const ends = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const openings = DIRS.filter((dir) => canWalk(maze, x, y, dir)).length;
      if (openings === 1) ends.push({ x, y });
    }
  }
  return shuffled(ends, random).slice(0, count);
}
