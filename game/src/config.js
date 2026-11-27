// MERPATI RIDGE — Island Courier: shared tuning for the whole game.
// One place for every number the other files agree on: the world, the
// aeroplane's flight model, the fuel and damage budgets, the missions,
// the palette and the controls. Nothing here draws or steps anything.
export const VIEW = { width: 1280, height: 720 };
export const FOV_DEGREES = 70;
export const NEAR_PLANE = 0.6;

// The world: one main island in a sea, plus a small beacon islet.
export const WORLD = {
  islandRadius: 2600, // metres from the island centre to the shore
  seaLevel: 0,
  peakHeight: 520, // metres, Mount Layang
  gridHalf: 2800, // terrain mesh spans [-2800, 2800] on x and z
  gridCells: 64, // 64 x 64 cells of heightfield
  runwayElevation: 12,
};

// Arcade flight model. Speeds in m/s, angles in radians, fuel in percent.
export const FLIGHT = {
  gravity: 9.81,
  stallSpeed: 17, // below this the wing stops flying and the nose drops
  cruiseSpeed: 55,
  maxSpeed: 88,
  accelPerThrottle: 24, // m/s^2 at full throttle
  dragK: 0.0042, // quadratic drag coefficient
  baseDrag: 1.6, // m/s^2 of drag at any speed
  pitchRate: 0.85, // rad/s at full stick
  rollRate: 1.9, // rad/s at full stick
  turnFromBank: 0.62, // how much bank turns the nose
  climbFactor: 0.9, // fraction of speed along the nose that becomes climb
  sinkAtStall: 9, // m/s of sink when stalled
  throttleRate: 0.55, // per second while a throttle key is held
  fuelDrainCruise: 0.32, // percent per second at 60% throttle
  fuelDrainFull: 0.85, // percent per second at full throttle
  fuelStart: 100,
  damageHardLanding: 34, // damage from a landing faster than the safe sink rate
  safeSinkRate: 3.2, // m/s vertical speed a landing gear can take
  safeRoll: 0.22, // radians of bank a landing can tolerate
  gearHeight: 1.1, // metres of the wheels below the fuselage datum
};

// Missions: three sorties with different goals. Each one is chosen on the
// title screen; the briefing screen explains it before the flight.
export const MISSIONS = [
  {
    id: 'rings',
    key: '1',
    name: 'Ring Run',
    place: 'Teluk Merpati',
    goal: 'Fly through all 8 rings in order before the fuel runs out.',
    ringCount: 8,
    fuelStart: 100,
    parSeconds: 150,
  },
  {
    id: 'parcels',
    key: '2',
    name: 'Parcel Run',
    place: 'Tiga Landasan',
    goal: 'Land at all three airstrips in order and deliver the parcels.',
    ringCount: 0,
    fuelStart: 100,
    parSeconds: 300,
  },
  {
    id: 'beacon',
    key: '3',
    name: 'Beacon Dash',
    place: 'Badai Senja',
    goal: 'Reach the beacon islet through the storm gusts, then land there.',
    ringCount: 0,
    fuelStart: 100,
    parSeconds: 210,
  },
];

// Airstrips: position, heading and surface. The main strip is paved; the
// other two are grass and beach. Landings only count on a strip.
export const STRIPS = [
  { id: 'merpati', name: 'Lapangan Merpati', x: -350, z: 1150, heading: 0.35, length: 620, width: 34, paved: true },
  { id: 'sawah', name: 'Lapangan Sawah', x: 1250, z: -650, heading: -0.9, length: 480, width: 30, paved: false },
  { id: 'karang', name: 'Lapangan Karang', x: 2350, z: 2050, heading: 1.35, length: 520, width: 30, paved: false },
];

// The beacon islet, far to the south-east: a low rock with a tower.
export const BEACON = { x: 2350, z: 2050, radius: 420, height: 130 };

// One low-poly style for the whole game: flat-shaded tropical island.
export const PALETTE = {
  skyTop: '#2f6fb4',
  skyHorizon: '#bcd9e8',
  sun: '#fff3c4',
  seaDeep: '#14506e',
  seaShallow: '#2e8aa8',
  sand: '#e3cf9a',
  grass: '#5d9b4a',
  jungle: '#2f6b34',
  rock: '#8a8378',
  peak: '#cfc8b8',
  runway: '#3c3f45',
  runwayMark: '#f2f2e8',
  ring: '#ff7a1a',
  ringGlow: '#ffd23e',
  planeCream: '#f2e6c9',
  planeTeal: '#0e7c7b',
  planeDark: '#2b2f33',
  propDisc: 'rgba(40,40,44,0.28)',
};

// Keyboard and mouse. Mouse wheel is throttle, drag is free-look.
export const CONTROLS = {
  pitchUp: ['ArrowUp', 'KeyW'],
  pitchDown: ['ArrowDown', 'KeyS'],
  rollLeft: ['ArrowLeft', 'KeyA'],
  rollRight: ['ArrowRight', 'KeyD'],
  throttleUp: ['ShiftLeft', 'ShiftRight', 'KeyR'],
  throttleDown: ['ControlLeft', 'ControlRight', 'KeyF'],
  flaps: 'KeyX',
  gear: 'KeyG',
  camera: 'KeyC',
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter', 'Space'],
  mute: 'KeyM',
};

export const STEP = 1 / 60;
export const BEST_KEY = 'merpati-ridge-best';
