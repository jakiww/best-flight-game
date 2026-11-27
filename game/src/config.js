// Sky Courier: every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. Distances along the route are measured in world pixels; the plane sits at
// a fixed screen x while the world scrolls past it.

export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLANE = {
  /** Screen x of the plane; the world scrolls, the plane stays put. */
  x: 300,
  /** Half extents of the plane's hit box. */
  halfWidth: 30,
  halfHeight: 12,
  /** How fast the plane climbs or sinks at full pitch, pixels a second. */
  climbRate: 300,
  sinkRate: 340,
  /** Throttle changes speed by this many pixels a second, each second. */
  throttleAccel: 95,
  /** Slowest the plane can fly before it starts to stall and sink. */
  speedMin: 130,
  /** Fastest cruise speed; boost adds on top of this. */
  speedMax: 430,
  /** Speed the plane settles at with no throttle input. */
  cruiseSpeed: 250,
  /** Extra speed while boosting. */
  boostAdd: 130,
  /** How hard the brake (Space) slows the plane. */
  brakeDecel: 240,
  /** Seconds of mercy after a hit before the next one can land. */
  invulnerable: 2.0,
  /** Fuel the plane carries at the start of a sortie. */
  startFuel: 100,
};

export const LIVES = 3;

/** Fuel: drains every second, faster at full throttle, fastest on boost. */
export const FUEL = {
  drainCruise: 0.5,
  drainFull: 0.95,
  drainBoost: 2.4,
  canRefill: 35,
  lowWarn: 22,
};

/** Golden rings: fly through one to score and to count it toward the sortie. */
export const RING = {
  radius: 48,
  points: 100,
  /** World pixels between one ring and the next, plus a random stretch. */
  spacing: 720,
  spacingJitter: 380,
};

export const STAR = { radius: 14, points: 25 };
export const FUEL_CAN = { radius: 18, points: 10 };

/** Storm clouds: flying into one costs a life's worth of damage and shoves the plane down. */
export const STORM = { radiusX: 96, radiusY: 58, shove: 170 };

/** A sortie: how far the runway at its end sits, and how much longer the next one runs. */
export const SORTIE = { baseLength: 6500, extraPerMission: 1800, ringsBase: 6 };

export const SCORE = {
  perDistance: 0.02,
  landing: 250,
  mission: 500,
};

/** How many of each thing can exist at once; the pools are allocated once, at boot. */
export const POOL = { rings: 24, stars: 48, fuels: 6, storms: 12, birds: 16, balloons: 8, particles: 96 };

export const PALETTE = {
  backdrop: '#0d1026',
  skyTop: '#1b2350',
  skyMid: '#4a4a86',
  skyLow: '#c96f4a',
  sun: '#ffd9a0',
  sunGlow: '#ff9d5c',
  mountainFar: '#3a3f6e',
  mountainNear: '#2c3157',
  snow: '#e8ecf7',
  cloud: '#f4ede2',
  cloudShade: '#cbb9a8',
  storm: '#3c3a4d',
  stormDark: '#262433',
  terrain: '#4a7a3f',
  terrainDark: '#33582e',
  terrainLight: '#6da055',
  tree: '#22401f',
  house: '#d8c49a',
  roof: '#a34d3d',
  runway: '#3a3f4a',
  runwayMark: '#f2f0e4',
  ring: '#ffc93c',
  ringGlow: '#ffe9a8',
  star: '#ffe066',
  fuelCan: '#37d67a',
  planeBody: '#e8e4da',
  planeRed: '#c93b32',
  planeBlue: '#2b4a7a',
  glass: '#9fd8ef',
  panel: '#171a2e',
  panelEdge: '#3a3f6e',
  text: '#f4f1e6',
  muted: '#a9aec9',
  warn: '#ff5d47',
  good: '#7ee2a0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'sky-courier.best';
