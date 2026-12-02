// Ember Ridge GP — tuning, palette, circuit shape and the rival roster.
// Everything the other modules need to agree on lives here, in one place.

export const WORLD = {
  width: 2200,
  height: 1600,
  roadWidth: 116,
  kerbWidth: 14,
};

// Canvas playfield the browser shows the game in.
export const VIEW = { width: 1280, height: 800 };

// Race shape: 3 laps, 4 cars on the grid, countdown start.
export const RACE = {
  laps: 3,
  cars: 4,
  countdownMs: 3000,
  // A lap only counts when the car crosses the line moving forward
  // and has passed the mid-track checkpoint first.
  checkpointFraction: 0.5,
};

// Player car tuning. Speeds are px/s; the speedometer shows km/h
// by multiplying the px/s speed by this factor.
export const PLAYER = {
  accel: 340,
  brake: 560,
  reverseAccel: 220,
  maxSpeed: 560,
  maxReverse: 140,
  // Steering authority falls off as speed rises so the car stays
  // controllable on the straight and nimble in the slow corners.
  steerRate: 2.9,
  grip: 6.5,
  offTrackGrip: 2.2,
  offTrackMax: 230,
  drag: 0.35,
  boostAccel: 620,
  boostMax: 760,
};

// Sunset mountain palette: dusk grass, warm asphalt, red/white kerbs.
export const PALETTE = {
  grassA: '#3d6b35',
  grassB: '#35602f',
  runOff: '#4a7a3e',
  asphalt: '#3a3d46',
  asphaltEdge: '#2b2e36',
  line: '#e8e4d8',
  kerbRed: '#c93a3a',
  kerbWhite: '#f2efe6',
  startLine: '#f5f5f5',
  dirt: '#8a6b45',
  tree: '#2c5426',
  treeLight: '#3a6b31',
  grandstand: '#5a4a68',
  grandstandRoof: '#7a5a8a',
  tire: '#1c1e24',
  hudBg: 'rgba(12, 14, 20, 0.72)',
  hudText: '#f5f2e8',
  hudAccent: '#ffb347',
  hudDim: '#b8b2a4',
};

// The Ember Ridge circuit: a closed loop with a long main straight,
// a fast right-hander, a hairpin, an S-curve section and a slow
// infield kink, so corners genuinely reward braking early.
export const TRACK_POINTS = [
  [520, 1240], // main straight, start/finish sits here
  [1080, 1280],
  [1620, 1210],
  [1880, 980], // fast right-hander onto the back straight
  [1860, 620],
  [1620, 380], // hairpin approach
  [1260, 300], // hairpin apex
  [980, 390], // S-curve, left
  [820, 640], // S-curve, right
  [660, 590], // infield kink
  [470, 720],
  [300, 960], // slow left onto the straight
  [330, 1150],
];

// Boost pads: flat-out rewards on the main straight and out of the hairpin.
export const BOOST_PADS = [
  { s: 0.06, length: 0.012 },
  { s: 0.09, length: 0.012 },
  { s: 0.44, length: 0.012 },
];

// The four cars on the grid. The player is Ember (orange); the rivals
// each drive differently — one brave on the brakes, one quick on the
// straight, one steady everywhere — so the field stays close.
export const ROSTER = [
  { name: 'YOU', short: 'YOU', color: '#ff7a1a', dark: '#b34d00', number: 7, skill: 1.0, bravery: 1.0, topSpeed: 560, isPlayer: true },
  { name: 'MARA VOSS', short: 'VOSS', color: '#2ec4ff', dark: '#0d6e96', number: 12, skill: 0.97, bravery: 1.08, topSpeed: 552, isPlayer: false },
  { name: 'JUNO PARK', short: 'PARK', color: '#ffd23e', dark: '#a88400', number: 23, skill: 0.95, bravery: 0.96, topSpeed: 566, isPlayer: false },
  { name: 'IVAN KROSS', short: 'KROSS', color: '#c95cff', dark: '#6e1fa8', number: 44, skill: 0.93, bravery: 0.9, topSpeed: 548, isPlayer: false },
];

// How far ahead an AI driver looks down the centreline, and how much
// rubber-banding keeps the pack together over a whole race.
export const AI = {
  lookaheadBase: 150,
  lookaheadPerSpeed: 0.35,
  cornerSlowdown: 1.9,
  rubberBand: 0.06,
  wobble: 0.05,
};
