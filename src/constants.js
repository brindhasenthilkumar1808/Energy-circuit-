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

// AI Rival Liveries
export const RIVAL_SPECS = [
  { name: 'VALKYRIE', primary: '#e8eef5', secondary: '#ff4f5e', accent: '#1e2736', exhaust: '#ff7d57', skill: 0.96 },
  { name: 'KESTREL', primary: '#f5b833', secondary: '#1c2330', accent: '#2ae8ff', exhaust: '#ffd45e', skill: 0.92 },
  { name: 'VOLT-9', primary: '#2dd4bf', secondary: '#e2e8f0', accent: '#0f172a', exhaust: '#5eead4', skill: 0.89 },
  { name: 'APEX-7', primary: '#f8fafc', secondary: '#ff8a1f', accent: '#273447', exhaust: '#ffb35c', skill: 0.85 },
  { name: 'TORQUE', primary: '#94a3b8', secondary: '#38bdf8', accent: '#0c1522', exhaust: '#38bdf8', skill: 0.82 },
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
};
