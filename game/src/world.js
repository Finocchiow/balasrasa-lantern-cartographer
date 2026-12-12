// World state for one charting run: the maze, the cartographer, the brass
// key, the lighthouse gate, the explored cells that ink the map panel, and
// the timer and step count that score the run.
import { LEVELS } from './config.js';
import { DIRS, canWalk, cellIndex, findPath, generateMaze, placeKey } from './maze.js';

export const LANTERN_RADIUS = 3.4;

export function createWorld(levelIndex = 0, seedOverride = null) {
  const level = LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
  const seed = seedOverride ?? level.seed;
  const maze = generateMaze(level.cols, level.rows, seed);
  const start = { x: 1, y: level.rows - 2 };
  const exit = { x: level.cols - 2, y: 1 };
  const world = {
    levelIndex,
    level,
    maze,
    start,
    exit,
    key: placeKey(maze, start, exit),
    player: { x: start.x, y: start.y, renderX: start.x, renderY: start.y, facing: 'east' },
    explored: new Set(),
    trail: [{ x: start.x, y: start.y }],
    hasKey: false,
    gateOpen: false,
    steps: 0,
    seconds: 0,
    started: false,
    paused: false,
    won: false,
    toast: 'Find the brass key, then reach the lighthouse.',
    toastSeconds: 5,
    queue: [],
    moveCooldown: 0,
    bump: 0,
    sparkles: [],
  };
  revealAround(world, start);
  return world;
}

export function revealAround(world, cell) {
  const radius = Math.ceil(LANTERN_RADIUS);
  for (let y = cell.y - radius; y <= cell.y + radius; y += 1) {
    for (let x = cell.x - radius; x <= cell.x + radius; x += 1) {
      if (x < 0 || y < 0 || x >= world.maze.cols || y >= world.maze.rows) continue;
      const distance = Math.hypot(x - cell.x, y - cell.y);
      if (distance <= LANTERN_RADIUS) world.explored.add(cellIndex(world.maze, x, y));
    }
  }
}

export function exploredPercent(world) {
  return Math.round((world.explored.size / (world.maze.cols * world.maze.rows)) * 100);
}

function arrive(world, events) {
  const { player } = world;
  revealAround(world, player);
  world.trail.push({ x: player.x, y: player.y });
  if (!world.hasKey && player.x === world.key.x && player.y === world.key.y) {
    world.hasKey = true;
    world.gateOpen = true;
    world.toast = 'Brass key found. The lighthouse gate is open.';
    world.toastSeconds = 4;
    events.push('key');
    burst(world, player.x, player.y, 26);
  }
  if (player.x === world.exit.x && player.y === world.exit.y) {
    if (world.gateOpen) {
      world.won = true;
      world.toast = '';
      events.push('win');
      burst(world, player.x, player.y, 60);
    } else {
      world.toast = 'The lighthouse gate is locked. Find the brass key first.';
      world.toastSeconds = 3.5;
      events.push('locked');
    }
  }
}

export function burst(world, cellX, cellY, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.37;
    const speed = 0.8 + ((i * 37) % 10) / 6;
    world.sparkles.push({
      x: cellX + 0.5,
      y: cellY + 0.5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.7,
      life: 0.9 + ((i * 13) % 10) / 18,
      size: 2 + (i % 3),
    });
  }
}

// One cell step in a named direction. Returns the events the step caused so
// the caller can play sounds: step, bump, key, locked or win.
export function stepDirection(world, name) {
  const events = [];
  if (world.won || world.paused) return events;
  const dir = DIRS.find((d) => d.name === name);
  if (!dir) return events;
  world.player.facing = name;
  const { player, maze } = world;
  const next = { x: player.x + dir.dx, y: player.y + dir.dy };
  const intoLockedGate =
    next.x === world.exit.x && next.y === world.exit.y && !world.gateOpen;
  if (!canWalk(maze, player.x, player.y, dir) || intoLockedGate) {
    world.bump = 0.18;
    if (intoLockedGate) {
      world.toast = 'The lighthouse gate is locked. Find the brass key first.';
      world.toastSeconds = 3.5;
      events.push('locked');
    } else {
      events.push('bump');
    }
    return events;
  }
  player.x = next.x;
  player.y = next.y;
  world.steps += 1;
  world.started = true;
  events.push('step');
  arrive(world, events);
  return events;
}

// Click-to-walk: chart a path to the clicked cell and queue it. A click past
// the locked gate stops at the gate instead of walking through it.
export function queuePathTo(world, goal) {
  if (world.won || world.paused) return false;
  let target = goal;
  if (goal.x === world.exit.x && goal.y === world.exit.y && !world.gateOpen) {
    const neighbours = DIRS.map((dir) => ({ x: goal.x + dir.dx, y: goal.y + dir.dy })).filter(
      (cell) =>
        cell.x >= 0 && cell.y >= 0 && cell.x < world.maze.cols && cell.y < world.maze.rows,
    );
    target = neighbours[0] ?? goal;
    world.toast = 'The lighthouse gate is locked. Find the brass key first.';
    world.toastSeconds = 3.5;
  }
  if (!world.explored.has(cellIndex(world.maze, target.x, target.y))) {
    world.toast = 'That cell is not charted yet. Walk closer by lantern light.';
    world.toastSeconds = 3.5;
    return false;
  }
  const path = findPath(world.maze, world.player, target, world.explored);
  if (!path || path.length === 0) return false;
  world.queue = path;
  return true;
}

export function solutionPath(world) {
  const toKey = findPath(world.maze, world.start, world.key) ?? [];
  const toExit = findPath(world.maze, world.key, world.exit) ?? [];
  return [...toKey, ...toExit];
}

export function starsFor(world) {
  let stars = 1;
  if (world.steps <= world.level.parSteps * 1.35) stars += 1;
  if (world.seconds <= world.level.parSeconds && world.steps <= world.level.parSteps) stars += 1;
  return Math.min(3, stars);
}

export function formatTime(seconds) {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const tenths = Math.floor((seconds - whole) * 10);
  return `${minutes}:${String(rest).padStart(2, '0')}.${tenths}`;
}
