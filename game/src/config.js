// Lantern Cartographer: a cartographer charts three night mazes by lantern light.
// Find the brass key, open the lighthouse gate, and reach the light. Every cell
// you walk is inked onto the map panel, so the map fills in as you explore.
export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 24, y: 24, width: 864, height: 672 };
export const PANEL = { x: 912, y: 24, width: 344, height: 672 };

export const LEVELS = [
  { name: 'Level 1 · The Saltwood Rows', cols: 23, rows: 17, seed: 1207, parSteps: 95, parSeconds: 75 },
  { name: 'Level 2 · The Drowned Archive', cols: 27, rows: 19, seed: 3411, parSteps: 170, parSeconds: 120 },
  { name: 'Level 3 · The Lighthouse Deep', cols: 31, rows: 21, seed: 9021, parSteps: 230, parSeconds: 165 },
];

export const COLORS = {
  night: '#081a1e',
  board: '#0d2b30',
  floorA: '#14505a',
  floorB: '#11464f',
  floorSeenA: '#1d6a72',
  floorSeenB: '#185e66',
  wall: '#e8b15a',
  wallDark: '#9a6a2e',
  parchment: '#f4e7c8',
  parchmentDark: '#e2cf9f',
  ink: '#20303a',
  inkSoft: '#5a6a66',
  lantern: '#ffd97a',
  cloak: '#c94f3d',
  cloakDark: '#9c3627',
  key: '#ffcf4d',
  exit: '#fff3c4',
  teal: '#2a9d8f',
};
