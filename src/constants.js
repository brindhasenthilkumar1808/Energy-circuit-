// ENERGY CIRCUIT — Core Constants, Palette & Chassis Specs

export const GAME_CONFIG = {
  totalLaps: 3,
  segmentLength: 200,
  rumbleLength: 3,
  roadWidth: 2380,
  lanes: 5,
  fieldOfView: 106,
  cameraHeight: 1160,
  cameraDepth: 0, // computed from FOV in engine/renderer
  drawDistance: 225,
  fogDensity: 2.9,
  fixedDt: 1 / 60,
  maxSpeed: 15200, // internal world units/sec (~890 km/h)
  boostBonusSpeed: 4800, // overdrive surge (+280 km/h)
  conduitBonusSpeed: 2300, // continuous high-voltage route speed gain
  maxDisplayKmh: 1220,
  speedToKmh: 0.0585,
  arcBoostMin: 30, // minimum % charge to ignite boost
  arcDrainPerSec: 36,
  arcChargeConduit: 34, // per sec while locked in energy route
  arcChargeCenterChute: 46, // per sec in narrow plasma chute
  arcChargeBranchAmber: 42, // high-risk branching deck charge rate
  arcChargeBranchCyan: 24, // express branching deck charge rate
  arcChargeDraft: 18, // per sec while slipstreaming rival
  arcChargePassive: 3.0, // subtle trickle so player always recovers
  checkpointArcBonus: 12, // bonus ARC surge on illuminated checkpoint pass
};

// Phase 4: Consistent Driving Physics Constants (fixed-timestep dt = 1/60s)
export const PHYSICS = {
  // Longitudinal forces (world units / s^2)
  forwardAccel: 6850,
  boostAccel: 8600,
  padAccel: 5800,
  brakeDecel: 14500,
  rollingFriction: 1150, // constant mag-rail / tire friction
  aeroDragCoeff: 0.0000245, // quadratic drag: F_drag = c * v^2
  shoulderFriction: 3800, // extra scrub when riding outside |x| > 0.94
  slopeGravity: 3200, // hill-climb load & downhill momentum gain

  // Progressive speed escalation (faster each lap + sustained pace)
  lapSpeedStep: 520, // +~30 km/h ceiling unlocked per lap
  paceRampPerSec: 18, // gentle continuous pace escalation during race
  maxPaceBonus: 1350, // cap on time-based pace bonus

  // Steering sensitivity & lateral momentum
  baseSteerSpeed: 2.05,
  highSpeedSteerDamp: 0.34, // keeps 1,000+ km/h steering planted & controllable
  gripStiffness: 13.5, // normal lateral tire response
  driftGripStiffness: 6.8, // drift allows smooth lateral momentum carry
  counterSteerBoost: 1.55, // crisp snap when reversing steer direction
  lateralFriction: 15.0, // lateral damping when steer input released
  driftLateralFriction: 5.2,
  centrifugalForce: 0.0031, // real cornering load scaled by speed^2 * curve

  // Collision response (restitution & friction)
  wallRestitution: 0.42, // damped bounce off barriers
  wallSpeedScrub: 0.22, // tangential velocity lost on wall scrape
  hazardSpeedScrub: 0.36, // stronger speed bleed on crimson plasma hit
  rivalBounceImpulse: 0.85, // momentum exchange on rival bump
  rivalSpeedLoss: 0.08,
  collisionCooldown: 0.38,
};

// Phase 7 & 8: Strategic Energy Reservoir & Acceleration Burst Specs (100 EU limited capacity)
export const ENERGY_RESERVOIR = {
  maxCapacity: 100, // discrete Energy Units (EU)
  boostMinReserve: 25, // EU cost for a surgical acceleration burst!
  burstCost: 25, // instant EU converted into a temporary speed surge
  burstDuration: 1.35, // seconds of surge velocity per burst
  burstSpeedKick: 1450, // instant forward velocity spike on ignition
  burstBonusSpeed: 5200, // elevated speed ceiling during burst
  lowWarningThreshold: 25, // EU threshold for low-energy pulse
  fullThreshold: 99.5, // EU threshold for PEAK / FULL warning
  depleteCooldown: 1.6, // lockout seconds if drained all the way to 0 EU!
  drainPerSec: 36, // EU/sec consumed during sustained hold overdrive
};

// Phase 9: Risk-Reward Balance Constants
export const RISK_REWARD = {
  hazardEnergySpill: 14, // EU leaked on heavy crimson hazard collision
  softWallEnergySpill: 6, // EU leaked on soft outer barrier scrape
  cleanExitBonusEu: 10, // EU reward for clearing a Danger Lane without a shock
  nearMissBonusEu: 8, // EU reward for high-speed close shave past hazard/rival
  nearMissCooldown: 0.75, // prevents spam on single object
  recoveryWindowSec: 2.6, // comeback window after a shock
  recoveryBonusEu: 12, // EU surge when hitting an orb/draft during recovery
  recoveryHullRestore: 12, // % hull restored on successful recovery
};

GAME_CONFIG.cameraDepth = 1 / Math.tan(((GAME_CONFIG.fieldOfView / 2) * Math.PI) / 180);

// Palette — Industrial Solar-Arc Brutalism (Twilight cobalt-slate + Amber/Cyan conduits + Crimson hazards)
export const PALETTE = {
  skyTop: '#081220',
  skyMid: '#13283d',
  skyHorizon: '#2a3d4d',
  horizonGlow: '#d97d3a',
  mountainFar: '#0f1c2b',
  mountainMid: '#162739',
  citySilhouette: '#0b1420',
  industrialSteel: '#1b2636',
  industrialConcrete: '#263142',
  chasmMist: '#0d1a29',
  roadLight: '#1d2635',
  roadDark: '#141b27',
  roadSheen: 'rgba(42, 232, 255, 0.09)',
  rumbleLight: '#dce6f2',
  rumbleDark: '#263242',
  neonRailLeft: '#ffae2b',
  neonRailRight: '#2ae8ff',
  laneLight: 'rgba(182, 224, 255, 0.42)',
  laneDark: 'rgba(42, 232, 255, 0.08)',
  groundLight: '#0b121c',
  groundDark: '#080e16',
  amber: '#ffae2b',
  amberHot: '#ffe07d',
  cyan: '#2ae8ff',
  cyanHot: '#b7faff',
  crimson: '#ff3855',
  crimsonDark: '#6b1222',
};

// Craft Chassis Presets (visibly distinct hulls + racing identity)
export const CRAFT_PRESETS = [
  {
    id: 'phantom',
    name: 'VX-01 PHANTOM',
    role: 'Balanced Interceptor',
    primary: '#eef5fc',
    secondary: '#2ae8ff',
    accent: '#ffae2b',
    exhaust: '#2ae8ff',
    topSpeedMult: 1.0,
    accelMult: 1.02,
    handlingMult: 1.04,
    chargeMult: 1.0,
    stats: { speed: 82, accel: 84, grip: 86, arc: 82 },
  },
  {
    id: 'lance',
    name: 'KR-09 LANCE',
    role: 'Overdrive Striker',
    primary: '#ff5d38',
    secondary: '#ffd15c',
    accent: '#18212e',
    exhaust: '#ffae2b',
    topSpeedMult: 1.06,
    accelMult: 0.96,
    handlingMult: 0.95,
    chargeMult: 0.96,
    stats: { speed: 95, accel: 78, grip: 74, arc: 80 },
  },
  {
    id: 'volt',
    name: 'AC-04 VOLT',
    role: 'Conduit Specialist',
    primary: '#1cd8f0',
    secondary: '#f5fbff',
    accent: '#ff9b24',
    exhaust: '#90f7ff',
    topSpeedMult: 0.97,
    accelMult: 1.07,
    handlingMult: 1.08,
    chargeMult: 1.24,
    stats: { speed: 78, accel: 90, grip: 92, arc: 96 },
  },
];

// Phase 23: Achievement-Unlocked Cosmetic Vehicle Customization
export const COSMETIC_LIVERIES = [
  { id: 'stock', label: 'FACTORY', reqAch: null, override: null },
  { id: 'gold', label: 'SOLAR APEX', reqAch: 'first_finish', override: { primary: '#ffd25a', secondary: '#18212e', accent: '#ff7b00' } },
  { id: 'crimson', label: 'REDLINE', reqAch: 'super_daredevil', override: { primary: '#ff3855', secondary: '#eef5fc', accent: '#121018' } },
  { id: 'hyper', label: 'VOID CHROME', reqAch: 'champion', override: { primary: '#b388ff', secondary: '#2ae8ff', accent: '#120d22' } },
];

export const COSMETIC_CHAMBERS = [
  { id: 'dual_tube', label: 'DUAL GLASS', reqAch: null },
  { id: 'hex_core', label: 'HEX REACTOR', reqAch: 'cell_hoarder' },
  { id: 'plasma_rail', label: 'ARC COIL', reqAch: 'chain_master' },
];

export const COSMETIC_TRAILS = [
  { id: 'cyan_arc', label: 'ION CYAN', reqAch: null, color: '#2ae8ff' },
  { id: 'solar_gold', label: 'SOLAR GOLD', reqAch: 'first_finish', color: '#ffae2b' },
  { id: 'neon_prism', label: 'NOVA PRISM', reqAch: 'speed_demon', color: '#ff4298' },
];

// Phase 16: Adaptive AI Rival Archetypes & Distinct Racing Liveries
export const RIVAL_SPECS = [
  { name: 'VALKYRIE', primary: '#e8eef5', secondary: '#ff4f5e', accent: '#1e2736', exhaust: '#ff7d57', skill: 0.96, archetype: 'APEX_HUNTER', aggression: 0.92, laneAgility: 3.1 },
  { name: 'KESTREL', primary: '#f5b833', secondary: '#1c2330', accent: '#2ae8ff', exhaust: '#ffd45e', skill: 0.92, archetype: 'WEAVER', aggression: 0.8, laneAgility: 3.8 },
  { name: 'VOLT-9', primary: '#2dd4bf', secondary: '#e2e8f0', accent: '#0f172a', exhaust: '#5eead4', skill: 0.89, archetype: 'BLOCKER', aggression: 0.86, laneAgility: 2.9 },
  { name: 'APEX-7', primary: '#f8fafc', secondary: '#ff8a1f', accent: '#273447', exhaust: '#ffb35c', skill: 0.86, archetype: 'SLIPSTREAM', aggression: 0.74, laneAgility: 2.6 },
  { name: 'TORQUE', primary: '#94a3b8', secondary: '#38bdf8', accent: '#0c1522', exhaust: '#38bdf8', skill: 0.82, archetype: 'TANK', aggression: 0.68, laneAgility: 2.2 },
];

// Energy route definitions attached to track segments
// xMin and xMax are normalized road X coordinates (-1 = left edge, +1 = right edge)
export const ENERGY_ROUTE_TYPES = {
  NONE: null,
  LEFT_CONDUIT: {
    id: 'LEFT_CONDUIT',
    label: 'LEFT CONDUIT',
    xMin: -0.94,
    xMax: -0.50,
    color: '#ffae2b',
    coreColor: '#fff2b8',
    hazardSide: -1, // dangerous crimson plasma wall right beside left edge
    chargeRate: GAME_CONFIG.arcChargeConduit,
    speedBonus: GAME_CONFIG.conduitBonusSpeed,
  },
  RIGHT_CONDUIT: {
    id: 'RIGHT_CONDUIT',
    label: 'RIGHT CONDUIT',
    xMin: 0.50,
    xMax: 0.94,
    color: '#ffae2b',
    coreColor: '#fff2b8',
    hazardSide: 1, // dangerous crimson plasma wall right beside right edge
    chargeRate: GAME_CONFIG.arcChargeConduit,
    speedBonus: GAME_CONFIG.conduitBonusSpeed,
  },
  CENTER_CHUTE: {
    id: 'CENTER_CHUTE',
    label: 'PLASMA CHUTE',
    xMin: -0.24,
    xMax: 0.24,
    color: '#2ae8ff',
    coreColor: '#e4fdff',
    hazardSide: 0, // flanked by dual narrow arc pylons!
    chargeRate: GAME_CONFIG.arcChargeCenterChute,
    speedBonus: GAME_CONFIG.conduitBonusSpeed * 1.35,
  },
  // Branching Dual-Deck Highway Split: choose Left (Amber Overcharge) or Right (Cyan Express)!
  DUAL_BRANCH: {
    id: 'DUAL_BRANCH',
    label: 'BRANCHING ROUTE',
    isBranch: true,
    hazardSide: 0, // physical crimson median divider down the center
    medianHalfWidth: 0.14,
    left: {
      label: 'OVERCHARGE BRANCH',
      xMin: -0.96,
      xMax: -0.18,
      color: '#ffae2b',
      coreColor: '#fff0b3',
      chargeRate: GAME_CONFIG.arcChargeBranchAmber,
      speedBonus: GAME_CONFIG.conduitBonusSpeed * 1.18,
    },
    right: {
      label: 'EXPRESS BRANCH',
      xMin: 0.18,
      xMax: 0.96,
      color: '#2ae8ff',
      coreColor: '#d9fbff',
      chargeRate: GAME_CONFIG.arcChargeBranchCyan,
      speedBonus: GAME_CONFIG.conduitBonusSpeed * 0.92,
    },
  },
  // Phase 6: Narrow Dangerous Side Energy Lanes packed with Super Cells & hazardous barriers!
  DANGER_LANE_LEFT: {
    id: 'DANGER_LANE_LEFT',
    label: 'DANGER LANE · LEFT',
    isDangerLane: true,
    xMin: -0.96,
    xMax: -0.58, // narrow outer corridor!
    color: '#ff9d1a',
    coreColor: '#fff1a6',
    hazardSide: -1,
    chargeRate: GAME_CONFIG.arcChargeConduit * 1.25,
    speedBonus: GAME_CONFIG.conduitBonusSpeed * 1.25,
  },
  DANGER_LANE_RIGHT: {
    id: 'DANGER_LANE_RIGHT',
    label: 'DANGER LANE · RIGHT',
    isDangerLane: true,
    xMin: 0.58,
    xMax: 0.96, // narrow outer corridor!
    color: '#ff9d1a',
    coreColor: '#fff1a6',
    hazardSide: 1,
    chargeRate: GAME_CONFIG.arcChargeConduit * 1.25,
    speedBonus: GAME_CONFIG.conduitBonusSpeed * 1.25,
  },
};
