// Depth definitions and palettes. Three descents, each larger, darker and
// better guarded than the last; the exit gate always wants three tide shards.

export const VIEW = { width: 1280, height: 800, mazeWidth: 892, panelX: 892 };
export const TILE = 46;

export const DEPTHS = [
  {
    name: "Depth I — The Moss Galleries",
    short: "Moss Galleries",
    cols: 21, rows: 15, wardens: 2, braid: 0.16, pools: 14, par: 95,
    palette: {
      floor: "#2f574a", floorAlt: "#386555", wall: "#4d6b57", wallTop: "#7fae8b",
      wallDark: "#2c4436", accent: "#ffd98a", water: "#3f8ea6", fog: "#04120e",
      glow: "#ffe9b0", name: "#bfe8c9",
    },
  },
  {
    name: "Depth II — The Drowned Archive",
    short: "Drowned Archive",
    cols: 27, rows: 19, wardens: 3, braid: 0.13, pools: 30, par: 150,
    palette: {
      floor: "#27466b", floorAlt: "#2f527a", wall: "#3d5a7d", wallTop: "#6f97bd",
      wallDark: "#22384f", accent: "#8fe8ff", water: "#2f7fa8", fog: "#030d1a",
      glow: "#c8f4ff", name: "#bfe2ff",
    },
  },
  {
    name: "Depth III — The Ember Vault",
    short: "Ember Vault",
    cols: 33, rows: 23, wardens: 4, braid: 0.11, pools: 22, par: 215,
    palette: {
      floor: "#553227", floorAlt: "#633b2c", wall: "#6e4433", wallTop: "#a8734f",
      wallDark: "#3c241b", accent: "#ffb35c", water: "#c95f2e", fog: "#140705",
      glow: "#ffd9a0", name: "#ffd2a8",
    },
  },
];

export const TUNING = {
  playerSpeed: 4.6,          // tiles per second
  sprintSpeed: 6.4,
  dashSpeed: 13,
  dashTime: 0.16,
  dashCooldown: 1.1,
  wardenSpeed: 2.55,
  wardenChaseSpeed: 3.35,
  sightRadius: 4.9,          // tiles of clear vision around the lantern
  flareRadius: 4.6,
  flareTime: 7,
  hitPenaltySeconds: 10,
  hearts: 3,
  shardsNeeded: 3,
};

export const CONTROLS = [
  ["WASD / Arrows", "move"],
  ["Shift", "sprint (stamina)"],
  ["Space", "dash"],
  ["Mouse + Click / F", "throw a flare"],
  ["Right-click / C", "drop a chalk mark"],
  ["Click the map", "set a waypoint pin"],
  ["P pause · M mute · R retry", ""],
];
