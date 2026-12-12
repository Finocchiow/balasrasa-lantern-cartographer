// Boot, input and the frame loop. Keyboard moves cell by cell, a click
// charts a path to that cell, and ?shot=cover|start|gate|win stages the
// deterministic scenes the screenshots are taken from.
import { LEVELS, VIEW } from './config.js';
import { isMuted, playEvent, setMuted } from './audio.js';
import { BUTTONS, boardGeometry, drawGame } from './render.js';
import {
  createWorld,
  queuePathTo,
  solutionPath,
  stepDirection,
} from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seedOverride = seedParam === null ? null : Number(seedParam);
let world = createWorld(0, Number.isFinite(seedOverride) ? seedOverride : null);
let shotTime = null;

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};
const held = new Set();
let heldCooldown = 0;

function announce() {
  status.textContent = world.won
    ? `Chart complete in ${world.steps} steps.`
    : world.gateOpen
      ? 'Gate open. Reach the lighthouse.'
      : 'Find the brass key.';
}

function applyEvents(events) {
  for (const event of events) playEvent(event);
  if (events.length > 0) announce();
}

function restart(levelIndex = world.levelIndex) {
  world = createWorld(levelIndex, Number.isFinite(seedOverride) && levelIndex === 0 ? seedOverride : null);
  held.clear();
  announce();
}

function nextChart() {
  restart(world.levelIndex >= LEVELS.length - 1 ? 0 : world.levelIndex + 1);
}

// Walk the real solution through the real rules to stage a screenshot scene:
// the explored map, key, gate, timer and step count are what a player who
// walked that far would see, with the clock frozen for the frame.
function stageShot(name) {
  world = createWorld(0, Number.isFinite(seedOverride) ? seedOverride : null);
  const path = solutionPath(world);
  let walk = 0;
  if (name === 'cover') walk = Math.floor(path.length * 0.58);
  else if (name === 'gate') walk = Math.max(0, path.length - 3);
  else if (name === 'win') walk = path.length;
  const dirs = { '0,-1': 'north', '1,0': 'east', '0,1': 'south', '-1,0': 'west' };
  for (let i = 0; i < walk; i += 1) {
    const from = { x: world.player.x, y: world.player.y };
    const to = path[i];
    stepDirection(world, dirs[`${to.x - from.x},${to.y - from.y}`]);
  }
  world.player.renderX = world.player.x;
  world.player.renderY = world.player.y;
  world.seconds = name === 'start' ? 0 : Math.max(4, world.steps * 0.92);
  world.toastSeconds = name === 'start' ? 5 : 0;
  world.sparkles = [];
  if (name === 'win') {
    // A settled burst of lantern sparks around the lighthouse.
    for (let i = 0; i < 34; i += 1) {
      const angle = (i / 34) * Math.PI * 2;
      world.sparkles.push({
        x: world.exit.x + 0.5 + Math.cos(angle) * (0.7 + (i % 4) * 0.34),
        y: world.exit.y + 0.5 + Math.sin(angle) * (0.7 + (i % 4) * 0.34),
        vx: 0, vy: 0, life: 1, size: 2 + (i % 3),
      });
    }
  }
  shotTime = 2.4;
  announce();
}

const shot = params.get('shot');
if (shot) stageShot(shot);

window.addEventListener('keydown', (event) => {
  if (shot) return;
  const dir = KEY_DIRS[event.code];
  if (dir) {
    event.preventDefault();
    if (!held.has(dir)) {
      world.queue = [];
      applyEvents(stepDirection(world, dir));
      heldCooldown = 0.22;
    }
    held.add(dir);
    return;
  }
  if (event.code === 'KeyR') restart();
  else if (event.code === 'KeyP') world.paused = !world.paused;
  else if (event.code === 'KeyM') setMuted(!isMuted());
  else if (event.code === 'Enter' && world.won) nextChart();
});

window.addEventListener('keyup', (event) => {
  const dir = KEY_DIRS[event.code];
  if (dir) held.delete(dir);
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  if (shot) return;
  const point = canvasPoint(event);
  for (const button of BUTTONS) {
    if (
      point.x >= button.x && point.x <= button.x + button.width &&
      point.y >= button.y && point.y <= button.y + button.height
    ) {
      if (button.id === 'restart') restart();
      else setMuted(!isMuted());
      return;
    }
  }
  if (world.won) {
    nextChart();
    return;
  }
  const geo = boardGeometry(world);
  const cellX = Math.floor((point.x - geo.x) / geo.cell);
  const cellY = Math.floor((point.y - geo.y) / geo.cell);
  if (cellX >= 0 && cellY >= 0 && cellX < world.maze.cols && cellY < world.maze.rows) {
    queuePathTo(world, { x: cellX, y: cellY });
  }
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    if (world.started && !world.won && !world.paused) world.seconds += dt;
    if (world.toastSeconds > 0) world.toastSeconds -= dt;
    if (world.bump > 0) world.bump -= dt;
    heldCooldown -= dt;
    if (held.size > 0 && heldCooldown <= 0 && !world.won && !world.paused) {
      const dir = [...held].pop();
      applyEvents(stepDirection(world, dir));
      heldCooldown = 0.16;
    }
    world.moveCooldown -= dt;
    if (world.queue.length > 0 && world.moveCooldown <= 0 && !world.paused) {
      const next = world.queue.shift();
      const dirs = { '0,-1': 'north', '1,0': 'east', '0,1': 'south', '-1,0': 'west' };
      const name = dirs[`${next.x - world.player.x},${next.y - world.player.y}`];
      if (name) applyEvents(stepDirection(world, name));
      else world.queue = [];
      world.moveCooldown = 0.13;
    }
    for (const sparkle of world.sparkles) {
      sparkle.x += sparkle.vx * dt;
      sparkle.y += sparkle.vy * dt;
      sparkle.vy += 1.6 * dt;
      sparkle.life -= dt;
    }
    world.sparkles = world.sparkles.filter((sparkle) => sparkle.life > 0);
    const ease = Math.min(1, dt * 14);
    world.player.renderX += (world.player.x - world.player.renderX) * ease;
    world.player.renderY += (world.player.y - world.player.renderY) * ease;
  }
  drawGame(ctx, world, shotTime ?? now / 1000, isMuted());
  window.requestAnimationFrame(frame);
}
announce();
window.requestAnimationFrame(frame);
