// ENERGY CIRCUIT — Phase 5: Configurable Procedural Track Generator
// Generates reproducible closed circuits with variable lane widths, curves,
// branching energy routes, obstacle placements, and collectible ARC energy cells.

import { GAME_CONFIG, PALETTE, ENERGY_ROUTE_TYPES } from './constants.js';
import { buildMinimapPoints } from './track.js';

// Deterministic Mulberry32 PRNG
function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeIn(a, b, percent) {
  return a + (b - a) * Math.pow(percent, 2);
}

function easeInOut(a, b, percent) {
  return a + (b - a) * (-Math.cos(percent * Math.PI) / 2 + 0.5);
}

export const GENERATOR_PRESETS = {
  volt_canyon: {
    id: 'volt_canyon',
    name: 'SECTOR 02 · VOLT CANYON',
    shortName: 'VOLT CANYON',
    seed: 20487,
    blockCount: 11,
    branchChance: 0.32,
    obstacleDensity: 0.65,
    energyDensity: 0.85,
  },
  apex_sector: {
    id: 'apex_sector',
    name: 'SECTOR 03 · RANDOM GEN',
    shortName: 'RANDOM GEN',
    seed: null, // fresh random seed every race!
    blockCount: 12,
    branchChance: 0.36,
    obstacleDensity: 0.72,
    energyDensity: 0.9,
  },
};

export function generateTrack(options = {}) {
  const seed = options.seed ?? Math.floor(Math.random() * 999999) + 1;
  const rng = createRng(seed);
  const segLen = GAME_CONFIG.segmentLength;
  const blockCount = options.blockCount ?? 11;
  const branchChance = options.branchChance ?? 0.3;
  const obstacleDensity = options.obstacleDensity ?? 0.6;
  const energyDensity = options.energyDensity ?? 0.8;
  const trackName = options.name || `SECTOR GEN · #${String(seed % 1000).padStart(3, '0')}`;

  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  }

  function lastWidth() {
    return segments.length === 0 ? 1.0 : segments[segments.length - 1].widthScale;
  }

  function addSegment(curve, y, widthScale, laneCount, section) {
    const n = segments.length;
    const isLight = Math.floor(n / GAME_CONFIG.rumbleLength) % 2 === 0;
    segments.push({
      index: n,
      p1: { world: { y: lastY(), z: n * segLen }, camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * segLen }, camera: {}, screen: {} },
      curve,
      widthScale,
      laneCount,
      section,
      route: null,
      splitWarning: false,
      boostPad: null,
      boostPad2: null,
      checkpoint: null,
      gantry: null,
      sprites: [],
      pickups: [], // collectible floating energy cells { offset, collected, color, value }
      isLight,
      isStartFinish: false,
      color: {
        road: isLight ? PALETTE.roadLight : PALETTE.roadDark,
        rumble: isLight ? PALETTE.rumbleLight : PALETTE.rumbleDark,
        lane: isLight ? PALETTE.laneLight : PALETTE.laneDark,
        ground: isLight ? PALETTE.groundLight : PALETTE.groundDark,
      },
      clip: 0,
      fog: 1,
    });
  }

  function addRoad(enter, hold, leave, curve, yDelta, targetWidth, laneCount, section) {
    const startY = lastY();
    const endY = startY + yDelta * segLen;
    const startW = lastWidth();
    const total = enter + hold + leave;
    for (let n = 0; n < total; n++) {
      const t = n / total;
      const w = easeInOut(startW, targetWidth, t);
      let c = curve;
      if (n < enter) c = easeIn(0, curve, n / Math.max(1, enter));
      else if (n >= enter + hold) c = easeInOut(curve, 0, (n - enter - hold) / Math.max(1, leave));
      addSegment(c, easeInOut(startY, endY, t), w, laneCount, section);
    }
  }

  function sprinkleEnergyOrbs(startIdx, endIdx, laneOffset, count, color = PALETTE.amber) {
    const span = endIdx - startIdx;
    if (span <= 4 || count <= 0) return;
    const step = Math.max(2, Math.floor(span / count));
    for (let i = startIdx + 2; i < endIdx - 2; i += step) {
      if (segments[i]) {
        segments[i].pickups.push({
          offset: laneOffset,
          collected: false,
          color,
          value: color === PALETTE.cyan ? 11 : 9,
        });
      }
    }
  }

  function placeBarriers(startIdx, endIdx, density, laneCount) {
    const safeLanes = laneCount === 3 ? [-0.55, 0, 0.55] : laneCount === 4 ? [-0.66, -0.22, 0.22, 0.66] : [-0.72, -0.36, 0, 0.36, 0.72];
    const spacing = Math.max(12, Math.floor(24 - density * 10));
    for (let i = startIdx + 6; i < endIdx - 6; i += spacing) {
      if (rng() > density) continue;
      const seg = segments[i];
      if (!seg || (seg.route && seg.route.isBranch)) continue;
      const chosen = safeLanes[Math.floor(rng() * safeLanes.length)];
      seg.sprites.push({
        type: 'barrier_block',
        offset: chosen,
        width: 320,
        height: 190,
        hazard: true,
        halfHit: 0.16,
      });
    }
  }

  // Opening 5-lane neon start straight
  addRoad(0, 56, 0, 0, 0, 1.0, 5, 'LAUNCH DECK');
  for (let i = 0; i < 4; i++) segments[i].isStartFinish = true;
  segments[2].gantry = { type: 'start', label: trackName, color: PALETTE.amber };
  for (let i = 28; i < 32; i++) {
    segments[i].boostPad = { xMin: -0.24, xMax: 0.24, color: PALETTE.cyan };
  }
  sprinkleEnergyOrbs(12, 46, 0, 5, PALETTE.cyan);

  // Assemble procedural blocks
  let prevType = 'straight';
  for (let b = 0; b < blockCount; b++) {
    const r = rng();
    const startIdx = segments.length;
    let type = 'straight';

    if (r < branchChance && prevType !== 'branch') {
      type = 'branch';
    } else if (r < branchChance + 0.26) {
      type = rng() < 0.5 ? 'curve_left' : 'curve_right';
    } else if (r < branchChance + 0.44) {
      type = 'plasma_chute';
    } else if (r < branchChance + 0.68) {
      type = 's_curve';
    } else {
      type = 'energy_gauntlet';
    }
    prevType = type;

    const yDelta = Math.round((rng() - 0.48) * 32);

    if (type === 'branch') {
      const curve = (rng() - 0.5) * 1.4;
      addRoad(12, 62, 12, curve, yDelta, 1.06, 5, `BRANCH FORK ${b + 1}`);
      const endIdx = segments.length;
      for (let i = Math.max(0, startIdx - 12); i < startIdx; i++) {
        segments[i].splitWarning = true;
      }
      if (startIdx >= 2) {
        segments[startIdx - 2].gantry = {
          type: 'branch',
          label: '◀ OVERCHARGE  |  EXPRESS ▶',
          color: PALETTE.amber,
        };
      }
      for (let i = startIdx + 8; i < endIdx - 6; i++) {
        const seg = segments[i];
        seg.route = ENERGY_ROUTE_TYPES.DUAL_BRANCH;
        const local = i - (startIdx + 8);
        if (local > 2 && local < endIdx - startIdx - 16 && local % 5 === 0) {
          seg.sprites.push({
            type: 'median_pylon',
            offset: 0,
            width: 140,
            height: 390,
            hazard: true,
            halfHit: 0.13,
          });
        }
        if (i >= endIdx - 11 && i <= endIdx - 7) {
          seg.boostPad = { xMin: -0.78, xMax: -0.34, color: PALETTE.amber };
          seg.boostPad2 = { xMin: 0.34, xMax: 0.78, color: PALETTE.cyan };
        }
      }
      if (rng() < energyDensity) {
        sprinkleEnergyOrbs(startIdx + 12, endIdx - 12, -0.56, 6, PALETTE.amber);
        sprinkleEnergyOrbs(startIdx + 12, endIdx - 12, 0.56, 5, PALETTE.cyan);
      }
    } else if (type === 'curve_left' || type === 'curve_right') {
      const sign = type === 'curve_left' ? -1 : 1;
      const curve = sign * (2.2 + rng() * 1.45);
      const widthScale = rng() < 0.45 ? 0.9 : 1.04;
      const lanes = widthScale < 0.94 ? 4 : 5;
      addRoad(18, 56, 18, curve, yDelta, widthScale, lanes, type === 'curve_left' ? 'VOLT ARC · DANGER LANE' : 'SOLAR ARC · DANGER LANE');
      const endIdx = segments.length;
      // Narrow dangerous side energy lane packed with Super Cells + hazardous barrier gates!
      const rt = sign > 0 ? ENERGY_ROUTE_TYPES.DANGER_LANE_LEFT : ENERGY_ROUTE_TYPES.DANGER_LANE_RIGHT;
      const laneCenter = (rt.xMin + rt.xMax) * 0.5;
      for (let i = startIdx + 8; i < endIdx - 6; i++) {
        const local = i - (startIdx + 8);
        segments[i].route = rt;
        if (local % 4 === 0) {
          segments[i].sprites.push({
            type: 'plasma_post',
            offset: rt.hazardSide * 1.05,
            width: 92,
            height: 430,
            hazard: true,
          });
        }
        if (local % 14 === 4) {
          segments[i].pickups.push({
            offset: laneCenter,
            collected: false,
            color: '#ffe066',
            value: 16,
            super: true,
          });
        } else if (local % 14 === 11 && i < endIdx - 12) {
          segments[i].sprites.push({
            type: 'lane_hazard',
            offset: laneCenter,
            width: 290,
            height: 220,
            hazard: true,
            halfHit: 0.16,
          });
        }
        if (i >= endIdx - 10 && i <= endIdx - 7) {
          segments[i].boostPad = { xMin: rt.xMin, xMax: rt.xMax, color: PALETTE.amber };
        }
      }
      if (startIdx + 6 < segments.length) {
        segments[startIdx + 6].gantry = {
          type: 'danger',
          label: sign > 0 ? '◀ DANGER LANE · SUPER CELLS' : 'DANGER LANE · SUPER CELLS ▶',
          color: PALETTE.crimson,
        };
      }
    } else if (type === 'plasma_chute') {
      addRoad(10, 58, 10, (rng() - 0.5) * 0.6, yDelta, 0.82, 3, 'PLASMA CHUTE');
      const endIdx = segments.length;
      for (let i = startIdx + 6; i < endIdx - 6; i++) {
        segments[i].route = ENERGY_ROUTE_TYPES.CENTER_CHUTE;
        if ((i - startIdx) % 10 === 4) {
          segments[i].sprites.push({ type: 'arc_pylon', offset: -0.34, width: 105, height: 360, hazard: true });
          segments[i].sprites.push({ type: 'arc_pylon', offset: 0.34, width: 105, height: 360, hazard: true });
        }
        if (i >= endIdx - 10 && i <= endIdx - 7) {
          segments[i].boostPad = { xMin: -0.22, xMax: 0.22, color: PALETTE.cyan };
        }
      }
      segments[startIdx + 6].gantry = { type: 'surge', label: 'NARROW CHUTE', color: PALETTE.cyan };
      sprinkleEnergyOrbs(startIdx + 8, endIdx - 10, 0, 7, PALETTE.cyan);
    } else if (type === 's_curve') {
      addRoad(12, 28, 12, 2.5, yDelta * 0.5, 0.96, 4, 'ION CHICANE');
      addRoad(12, 28, 12, -2.6, -yDelta * 0.3, 0.96, 4, 'ION CHICANE');
      const endIdx = segments.length;
      placeBarriers(startIdx, endIdx, obstacleDensity * 0.6, 4);
      sprinkleEnergyOrbs(startIdx + 6, endIdx - 6, rng() < 0.5 ? -0.35 : 0.35, 5, PALETTE.amber);
    } else {
      // Wide Energy Gauntlet Straight with barrier weave, dynamic hazards & dense orb lines
      addRoad(8, 52, 8, 0, yDelta, 1.14, 5, 'ENERGY GAUNTLET');
      const endIdx = segments.length;
      placeBarriers(startIdx, endIdx, obstacleDensity, 5);
      // Add dynamic Phase 10 obstacles into generated gauntlets
      const midIdx = Math.floor((startIdx + endIdx) * 0.5);
      if (segments[midIdx]) {
        segments[midIdx].sprites.push({
          type: 'moving_barrier',
          baseOffset: 0,
          offset: 0,
          amp: 0.62,
          speed: 2.1,
          phase: rng() * Math.PI * 2,
          width: 330,
          height: 220,
          hazard: true,
          dynamic: true,
          halfHit: 0.17,
        });
      }
      if (rng() < 0.65 && segments[startIdx + 18]) {
        segments[startIdx + 18].sprites.push({
          type: 'crossing_drone',
          baseOffset: -0.9,
          offset: -0.9,
          dir: rng() < 0.5 ? 1 : -1,
          speed: 0.9,
          width: 280,
          height: 165,
          hazard: true,
          dynamic: true,
          halfHit: 0.15,
        });
      }
      if (rng() < 0.55) {
        for (let ci = startIdx + 24; ci < Math.min(endIdx - 12, startIdx + 36); ci++) {
          segments[ci].collapsing = {
            active: true,
            xMin: -0.32,
            xMax: 0.32,
            cycleSpeed: 1.45,
            phase: b * 0.8,
            collapsed: false,
          };
        }
      }
      sprinkleEnergyOrbs(startIdx + 6, endIdx - 6, -0.42, 4, PALETTE.amber);
      sprinkleEnergyOrbs(startIdx + 9, endIdx - 6, 0.42, 4, PALETTE.cyan);
    }
  }

  // Final sprint closing loop elevation cleanly back to 0
  const remainingY = -lastY() / segLen;
  addRoad(10, 46, 10, -0.3, remainingY, 1.0, 5, 'FINISH APPROACH');

  // 4 evenly-spaced illuminated checkpoints
  const cpFracs = [0.22, 0.47, 0.71, 0.9];
  const cpLabels = ['CHECKPOINT 01', 'CHECKPOINT 02', 'CHECKPOINT 03', 'FINAL SECTOR'];
  const checkpoints = cpFracs.map((frac, i) => {
    const idx = Math.floor(segments.length * frac);
    const color = i % 2 === 0 ? PALETTE.cyan : PALETTE.amber;
    segments[idx].checkpoint = { id: i + 1, label: cpLabels[i], color };
    segments[idx].gantry = { type: 'checkpoint', label: cpLabels[i], color };
    return { id: i + 1, index: idx, label: cpLabels[i], color, frac };
  });

  // Industrial scenery lining the circuit
  for (let i = 8; i < segments.length - 6; i++) {
    const seg = segments[i];
    if (i % 46 === 0 && !seg.gantry) {
      seg.gantry = { type: 'arc', color: i % 92 === 0 ? PALETTE.cyan : PALETTE.amber };
    }
    if (i % 10 === 0) {
      seg.sprites.push({ type: 'side_tower', offset: -1.42, width: 220, height: 860, hazard: false });
      seg.sprites.push({ type: 'side_tower', offset: 1.42, width: 220, height: 860, hazard: false });
    }
    if (i % 16 === 4) {
      const leftType = i % 48 === 4 ? 'cooling_tower' : i % 32 === 4 ? 'gantry_crane' : 'reactor_silo';
      const rightType = i % 48 === 20 ? 'cooling_tower' : i % 32 === 20 ? 'reactor_silo' : 'gantry_crane';
      seg.sprites.push({
        type: leftType,
        offset: -2.28 - (i % 3) * 0.35,
        width: leftType === 'cooling_tower' ? 920 : leftType === 'gantry_crane' ? 680 : 540,
        height: leftType === 'cooling_tower' ? 1680 : leftType === 'gantry_crane' ? 1950 : 1280,
        hazard: false,
      });
      seg.sprites.push({
        type: rightType,
        offset: 2.28 + ((i + 1) % 3) * 0.35,
        width: rightType === 'cooling_tower' ? 920 : rightType === 'gantry_crane' ? 680 : 540,
        height: rightType === 'cooling_tower' ? 1680 : rightType === 'gantry_crane' ? 1950 : 1280,
        hazard: false,
      });
    }
  }

  return {
    name: trackName,
    seed,
    segments,
    segmentLength: segLen,
    totalLength: segments.length * segLen,
    minimapPoints: buildMinimapPoints(segments),
    checkpoints,
  };
}
