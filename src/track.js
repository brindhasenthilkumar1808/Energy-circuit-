// ENERGY CIRCUIT — Phase 2: Multi-Lane Neon Highway Generator
// Features: 5 lanes, branching dual-deck energy routes, illuminated checkpoints,
// and industrial brutalist scenery with deep atmospheric layering.

import { GAME_CONFIG, PALETTE, ENERGY_ROUTE_TYPES } from './constants.js';

function easeIn(a, b, percent) {
  return a + (b - a) * Math.pow(percent, 2);
}

function easeInOut(a, b, percent) {
  return a + (b - a) * (-Math.cos(percent * Math.PI) / 2 + 0.5);
}

export function buildHeliosLoop() {
  const segLen = GAME_CONFIG.segmentLength;
  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  }

  function addSegment(curve, y, meta = {}) {
    const n = segments.length;
    const isLight = Math.floor(n / GAME_CONFIG.rumbleLength) % 2 === 0;
    segments.push({
      index: n,
      p1: { world: { y: lastY(), z: n * segLen }, camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * segLen }, camera: {}, screen: {} },
      curve,
      widthScale: meta.widthScale ?? 1.0,
      laneCount: meta.laneCount ?? GAME_CONFIG.lanes,
      section: meta.section || 'HELIOS HIGHWAY',
      route: meta.route || null,
      splitWarning: false, // painted approach arrows ahead of branching forks
      boostPad: meta.boostPad || null,
      boostPad2: meta.boostPad2 || null,
      checkpoint: null, // { id, label, color }
      gantry: meta.gantry || null, // { type: 'start' | 'arc' | 'surge' | 'danger' | 'checkpoint' | 'branch', label, color }
      sprites: [],
      pickups: [], // floating collectible ARC energy cells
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

  function addRoad(enter, hold, leave, curve, yDelta, meta = {}) {
    const startY = lastY();
    const endY = startY + yDelta * segLen;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) {
      addSegment(easeIn(0, curve, n / Math.max(1, enter)), easeInOut(startY, endY, n / total), meta);
    }
    for (let n = 0; n < hold; n++) {
      addSegment(curve, easeInOut(startY, endY, (enter + n) / total), meta);
    }
    for (let n = 0; n < leave; n++) {
      addSegment(
        easeInOut(curve, 0, n / Math.max(1, leave)),
        easeInOut(startY, endY, (enter + hold + n) / total),
        meta
      );
    }
  }

  // Side Conduit & Plasma Chute marker
  function markEnergyRoute(startIdx, endIdx, routeType, options = {}) {
    const len = endIdx - startIdx;
    for (let i = startIdx; i < endIdx && i < segments.length; i++) {
      const seg = segments[i];
      seg.route = routeType;
      const local = i - startIdx;

      if (routeType.id === 'CENTER_CHUTE') {
        if (local % 11 === 4 && local > 4 && local < len - 4) {
          seg.sprites.push({
            type: 'arc_pylon',
            offset: -0.32,
            width: 105,
            height: 360,
            hazard: true,
          });
          seg.sprites.push({
            type: 'arc_pylon',
            offset: 0.32,
            width: 105,
            height: 360,
            hazard: true,
          });
        }
        if (local === 0 || local === Math.floor(len / 2)) {
          seg.gantry = { type: 'surge', label: 'PLASMA CHUTE', color: PALETTE.cyan };
        }
      } else {
        const side = routeType.hazardSide;
        if (local % 4 === 0) {
          seg.sprites.push({
            type: 'plasma_post',
            offset: side * 1.07,
            width: 90,
            height: 410,
            hazard: true,
          });
        }
        if (local === 0) {
          seg.gantry = { type: 'danger', label: 'ENERGY ROUTE', color: PALETTE.amber };
        }
      }

      if (options.exitBoost && local >= len - 4 && local <= len - 1) {
        const padCenter = (routeType.xMin + routeType.xMax) * 0.5;
        const padHalf = Math.max(0.18, (routeType.xMax - routeType.xMin) * 0.42);
        seg.boostPad = {
          xMin: padCenter - padHalf,
          xMax: padCenter + padHalf,
          color: routeType.id === 'CENTER_CHUTE' ? PALETTE.cyan : PALETTE.amber,
        };
      }
    }
  }

  // True branching dual-deck highway split marker
  function markBranchSplit(startIdx, endIdx, label = 'BRANCH SPLIT') {
    const len = endIdx - startIdx;
    // Paint approach warning chevrons ahead of the fork
    for (let i = Math.max(0, startIdx - 14); i < startIdx; i++) {
      segments[i].splitWarning = true;
    }
    if (startIdx >= 2) {
      segments[startIdx - 2].gantry = {
        type: 'branch',
        label: `◀ ${label} ▶`,
        color: PALETTE.amber,
      };
    }

    for (let i = startIdx; i < endIdx && i < segments.length; i++) {
      const seg = segments[i];
      const local = i - startIdx;
      seg.route = ENERGY_ROUTE_TYPES.DUAL_BRANCH;

      // Center median crimson arc pylons separating the two parallel branches
      if (local > 2 && local < len - 2 && local % 5 === 0) {
        seg.sprites.push({
          type: 'median_pylon',
          offset: 0,
          width: 140,
          height: 390,
          hazard: true,
          halfHit: 0.13,
        });
      }

      // Payoff surge pads at exit of both branches (Left Amber bigger bonus!)
      if (local >= len - 5 && local <= len - 1) {
        seg.boostPad = { xMin: -0.78, xMax: -0.34, color: PALETTE.amber };
        seg.boostPad2 = { xMin: 0.34, xMax: 0.78, color: PALETTE.cyan };
      }
    }
  }

  // Phase 6: Narrow Dangerous Side Energy Lane helper (Super Cells + alternating hazardous barriers)
  function markDangerLane(startIdx, endIdx, side) {
    const rt = side < 0 ? ENERGY_ROUTE_TYPES.DANGER_LANE_LEFT : ENERGY_ROUTE_TYPES.DANGER_LANE_RIGHT;
    const laneCenter = (rt.xMin + rt.xMax) * 0.5;
    if (startIdx >= 2) {
      segments[startIdx - 2].gantry = {
        type: 'danger',
        label: side < 0 ? '◀ DANGER LANE · SUPER CELLS' : 'DANGER LANE · SUPER CELLS ▶',
        color: PALETTE.crimson,
      };
    }
    for (let i = startIdx; i < endIdx && i < segments.length; i++) {
      const seg = segments[i];
      const local = i - startIdx;
      seg.route = rt;

      // Outer crimson plasma fence posts along the narrow corridor
      if (local % 4 === 0) {
        seg.sprites.push({
          type: 'plasma_post',
          offset: side * 1.05,
          width: 92,
          height: 430,
          hazard: true,
        });
      }

      // Alternating rhythm: valuable SUPER CELL followed by a hazardous barrier gate inside the lane!
      // Drivers must dive in, snag the cell, and deliberately steer clear of the barrier!
      if (local % 14 === 4) {
        seg.pickups.push({
          offset: laneCenter,
          collected: false,
          color: '#ffe066',
          value: 16,
          super: true,
        });
      } else if (local % 14 === 11 && local < endIdx - startIdx - 5) {
        seg.sprites.push({
          type: 'lane_hazard',
          offset: laneCenter,
          width: 290,
          height: 220,
          hazard: true,
          halfHit: 0.16,
        });
      }
    }
    // Exit payoff surge pad if player survives the lane!
    const exitStart = Math.max(startIdx, endIdx - 4);
    for (let i = exitStart; i < endIdx && i < segments.length; i++) {
      segments[i].boostPad = {
        xMin: rt.xMin,
        xMax: rt.xMax,
        color: PALETTE.amber,
      };
    }
  }

  function addCheckpoint(idx, id, label, color = PALETTE.cyan) {
    if (idx < 0 || idx >= segments.length) return;
    segments[idx].checkpoint = { id, label, color };
    segments[idx].gantry = {
      type: 'checkpoint',
      label,
      color,
    };
  }

  // --- CIRCUIT LAYOUT: SECTOR 01 · HELIOS LOOP (Phase 2 Neon Highway) ---
  // 1. Start / Finish 5-Lane Neon Highway Straight
  addRoad(0, 62, 0, 0, 0, { section: 'HELIOS HIGHWAY' });
  const s1End = segments.length;

  // 2. Right Sweeping Bank with DANGEROUS LEFT SIDE ENERGY LANE (Super Cells + barriers!)
  const r2Start = segments.length;
  addRoad(18, 66, 18, 2.7, 16, { section: 'SOLAR BANK · DANGER LANE' });
  const r2End = segments.length;
  markDangerLane(r2Start + 8, r2End - 6, -1);

  // 3. Crest & Drop -> Branching Fork Alpha (DUAL-DECK SPLIT!)
  addRoad(12, 26, 12, -1.0, -24, { section: 'APEX DROP' });
  const b1Start = segments.length;
  addRoad(10, 68, 10, 0.85, -8, { section: 'FORK ALPHA · SPLIT' });
  const b1End = segments.length;
  markBranchSplit(b1Start + 10, b1End - 6, 'OVERCHARGE  |  EXPRESS');

  // 4. Hard Left Curve with DANGEROUS RIGHT SIDE ENERGY LANE (Super Cells + barriers!)
  const r4Start = segments.length;
  addRoad(20, 72, 18, -3.3, 22, { section: 'TURBINE SWEEP · DANGER LANE' });
  const r4End = segments.length;
  markDangerLane(r4Start + 10, r4End - 6, 1);

  // 5. Rolling Industrial S-Curves + Narrow Plasma Chute
  const c1Start = segments.length;
  addRoad(10, 64, 10, 0.35, -10, { section: 'PLASMA GAUNTLET' });
  const c1End = segments.length;
  markEnergyRoute(c1Start + 8, c1End - 8, ENERGY_ROUTE_TYPES.CENTER_CHUTE, { exitBoost: true });

  addRoad(14, 34, 14, 2.4, 12, { section: 'ION CHICANE' });
  addRoad(14, 34, 14, -2.7, -14, { section: 'ION CHICANE' });

  // 6. Reactor Rise -> Branching Fork Beta (Dual-Deck Energy Split!)
  const b2Start = segments.length;
  addRoad(12, 64, 12, -0.55, 22, { section: 'REACTOR FORK · SPLIT' });
  const b2End = segments.length;
  markBranchSplit(b2Start + 10, b2End - 6, 'AMBER SURGE  |  CYAN LINE');

  // 7. Final Overcharge Arc leading into Finish Straight
  const r7Start = segments.length;
  addRoad(18, 66, 18, 3.0, -18, { section: 'OVERCHARGE ARC' });
  const r7End = segments.length;
  markEnergyRoute(r7Start + 8, r7End - 8, ENERGY_ROUTE_TYPES.LEFT_CONDUIT, { exitBoost: true });

  // 8. Final Sprint back to start/finish (exact zero elevation closure!)
  const remainingY = -lastY() / segLen;
  addRoad(10, 48, 10, -0.35, remainingY, { section: 'HELIOS HIGHWAY' });

  // Start / Finish checkered grid & gantry
  for (let i = 0; i < 4; i++) {
    segments[i].isStartFinish = true;
  }
  segments[2].gantry = { type: 'start', label: 'HELIOS LOOP · START', color: PALETTE.amber };

  // Twin launch boost pads on opening straight
  for (let i = 34; i < 38 && i < s1End; i++) {
    segments[i].boostPad = { xMin: -0.22, xMax: 0.22, color: PALETTE.cyan };
  }

  // Place 4 Illuminated Checkpoints around the circuit
  const cpPositions = [
    { idx: Math.floor(segments.length * 0.21), label: 'CHECKPOINT 01', color: PALETTE.cyan },
    { idx: Math.floor(segments.length * 0.46), label: 'CHECKPOINT 02', color: PALETTE.amber },
    { idx: Math.floor(segments.length * 0.70), label: 'CHECKPOINT 03', color: PALETTE.cyan },
    { idx: Math.floor(segments.length * 0.89), label: 'FINAL SECTOR', color: PALETTE.amber },
  ];
  const checkpoints = cpPositions.map((cp, i) => {
    addCheckpoint(cp.idx, i + 1, cp.label, cp.color);
    return { id: i + 1, index: cp.idx, label: cp.label, color: cp.color, frac: cp.idx / segments.length };
  });

  // Rich Industrial Scenery & Architectural Depth lining the neon highway
  for (let i = 8; i < segments.length - 6; i++) {
    const seg = segments[i];

    // Overhead illuminated neon highway arches / plasma pipes
    if (i % 44 === 0 && !seg.gantry) {
      seg.gantry = { type: 'arc', color: i % 88 === 0 ? PALETTE.cyan : PALETTE.amber };
    }

    // Near highway truss light towers on alternating intervals
    if (i % 10 === 0) {
      seg.sprites.push({
        type: 'side_tower',
        offset: -1.42,
        width: 220,
        height: 860,
        hazard: false,
      });
      seg.sprites.push({
        type: 'side_tower',
        offset: 1.42,
        width: 220,
        height: 860,
        hazard: false,
      });
    }

    // Mid-distance industrial landmarks (cooling towers, reactor silos, cranes)
    if (i % 16 === 4) {
      const leftType = i % 48 === 4 ? 'cooling_tower' : i % 32 === 4 ? 'gantry_crane' : 'reactor_silo';
      const rightType = i % 48 === 20 ? 'cooling_tower' : i % 32 === 20 ? 'reactor_silo' : 'gantry_crane';
      seg.sprites.push({
        type: leftType,
        offset: -2.25 - (i % 3) * 0.35,
        width: leftType === 'cooling_tower' ? 920 : leftType === 'gantry_crane' ? 680 : 540,
        height: leftType === 'cooling_tower' ? 1680 : leftType === 'gantry_crane' ? 1950 : 1280,
        hazard: false,
      });
      seg.sprites.push({
        type: rightType,
        offset: 2.25 + ((i + 1) % 3) * 0.35,
        width: rightType === 'cooling_tower' ? 920 : rightType === 'gantry_crane' ? 680 : 540,
        height: rightType === 'cooling_tower' ? 1680 : rightType === 'gantry_crane' ? 1950 : 1280,
        hazard: false,
      });
    }

    // Elevated plasma pipeline pylons further back for depth parallax
    if (i % 24 === 12) {
      seg.sprites.push({
        type: 'monolith',
        offset: i % 48 === 12 ? -3.2 : 3.2,
        width: 780,
        height: 2100,
        hazard: false,
      });
    }
  }

  // Sprinkle collectible energy cells, static lane barriers & Phase 10 DYNAMIC obstacles along HELIOS LOOP
  for (let i = 16; i < segments.length - 10; i++) {
    const seg = segments[i];
    if (seg.route && !seg.route.isBranch && i % 6 === 0) {
      const mid = (seg.route.xMin + seg.route.xMax) * 0.5;
      seg.pickups.push({
        offset: mid,
        collected: false,
        color: seg.route.color,
        value: 9,
      });
    } else if (seg.route && seg.route.isBranch && i % 7 === 0) {
      seg.pickups.push({ offset: -0.56, collected: false, color: PALETTE.amber, value: 10 });
      seg.pickups.push({ offset: 0.56, collected: false, color: PALETTE.cyan, value: 8 });
    } else if (!seg.route && i % 26 === 10 && i > 64) {
      const lanes = [-0.62, 0, 0.62];
      const chosen = lanes[Math.floor((i / 26) % lanes.length)];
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

  // Phase 10: Signature Dynamic Obstacles placed around HELIOS LOOP
  // 1. Moving sweeping barriers
  for (const idx of [46, 290, 560, 740]) {
    if (segments[idx]) {
      segments[idx].sprites.push({
        type: 'moving_barrier',
        baseOffset: 0,
        offset: 0,
        amp: 0.58,
        speed: 1.9 + (idx % 3) * 0.35,
        phase: idx * 0.17,
        width: 330,
        height: 220,
        hazard: true,
        dynamic: true,
        halfHit: 0.17,
      });
    }
  }
  // 2. Crossing perpendicular drone traffic
  for (const idx of [210, 440, 660]) {
    if (segments[idx]) {
      segments[idx].sprites.push({
        type: 'crossing_drone',
        baseOffset: -0.9,
        offset: -0.9,
        dir: idx % 2 === 0 ? 1 : -1,
        speed: 0.85,
        width: 280,
        height: 165,
        hazard: true,
        dynamic: true,
        halfHit: 0.15,
      });
    }
  }
  // 3. Rotating plasma turbine hazards
  for (const idx of [165, 395, 795]) {
    if (segments[idx]) {
      segments[idx].sprites.push({
        type: 'rotating_hazard',
        offset: 0,
        baseOffset: 0,
        angle: idx * 0.5,
        spinSpeed: 2.6,
        width: 560,
        height: 440,
        hazard: true,
        dynamic: true,
        halfHit: 0.24,
      });
    }
  }
  // 4. Collapsing road deck sections (safe outer lanes remain solid!)
  for (const rangeStart of [320, 690]) {
    for (let i = rangeStart; i < rangeStart + 14 && i < segments.length; i++) {
      segments[i].collapsing = {
        active: true,
        xMin: -0.34,
        xMax: 0.34,
        cycleSpeed: 1.4,
        phase: rangeStart * 0.05,
        collapsed: false,
      };
    }
  }
  // 5. Unpredictable hovering arc mines
  for (const idx of [118, 252, 508, 612, 822]) {
    if (segments[idx]) {
      segments[idx].sprites.push({
        type: 'unstable_mine',
        baseOffset: (idx % 2 === 0 ? 0.36 : -0.36),
        offset: (idx % 2 === 0 ? 0.36 : -0.36),
        phase: idx * 0.31,
        width: 210,
        height: 210,
        hazard: true,
        dynamic: true,
        halfHit: 0.14,
      });
    }
  }

  const totalLength = segments.length * segLen;
  const minimapPoints = buildMinimapPoints(segments);

  return {
    name: 'SECTOR 01 · HELIOS LOOP',
    segments,
    segmentLength: segLen,
    totalLength,
    minimapPoints,
    checkpoints,
  };
}

// Phase 11: Level One — Accessible Industrial Training Circuit
// Teaches: (1) Central road navigation, (2) Risky side-lane collection,
// (3) Static obstacle avoidance, (4) Basic energy-powered acceleration.
export function buildTrainingCircuit() {
  const segLen = GAME_CONFIG.segmentLength;
  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  }

  function addSegment(curve, y, widthScale, laneCount, section, cue = null) {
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
      trainingCue: cue, // optional contextual micro-lesson text
      route: null,
      splitWarning: false,
      boostPad: null,
      boostPad2: null,
      checkpoint: null,
      gantry: null,
      sprites: [],
      pickups: [],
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

  function addRoad(enter, hold, leave, curve, yDelta, widthScale, laneCount, section, cue = null) {
    const startY = lastY();
    const endY = startY + yDelta * segLen;
    const total = enter + hold + leave;
    for (let n = 0; n < total; n++) {
      let c = curve;
      if (n < enter) c = easeIn(0, curve, n / Math.max(1, enter));
      else if (n >= enter + hold) c = easeInOut(curve, 0, (n - enter - hold) / Math.max(1, leave));
      addSegment(
        c,
        easeInOut(startY, endY, n / total),
        widthScale,
        laneCount,
        section,
        n === 2 ? cue : null
      );
    }
  }

  // ZONE 1: Central Road Navigation (wide flat 5-lane industrial deck)
  const z1Start = 0;
  addRoad(0, 74, 0, 0, 0, 1.08, 5, '01 · CENTER LINE', 'HOLD W · STEER A / D');
  segments[2].gantry = { type: 'start', label: 'TRAINING CIRCUIT', color: PALETTE.cyan };
  for (let i = 0; i < 4; i++) segments[i].isStartFinish = true;
  for (let i = 16; i < 66; i += 8) {
    segments[i].pickups.push({ offset: 0, collected: false, color: PALETTE.cyan, value: 9 });
  }
  // Gentle right bend to practice staying centered through curves
  addRoad(16, 42, 16, 1.35, 6, 1.04, 5, '01 · GENTLE CURVE', 'FOLLOW CENTER LINE');

  // ZONE 2: Risky Side-Lane Collection (accessible left energy lane + Super Cells!)
  const z2Start = segments.length;
  addRoad(10, 68, 10, 0.55, 4, 1.04, 5, '02 · SIDE ENERGY LANE', 'STEER LEFT FOR SUPER CELLS');
  const z2End = segments.length;
  segments[z2Start + 4].gantry = { type: 'danger', label: '◀ SIDE ENERGY LANE', color: PALETTE.amber };
  for (let i = z2Start + 8; i < z2End - 6; i++) {
    const local = i - (z2Start + 8);
    segments[i].route = ENERGY_ROUTE_TYPES.DANGER_LANE_LEFT;
    if (local % 5 === 0) {
      segments[i].sprites.push({ type: 'plasma_post', offset: -1.06, width: 88, height: 390, hazard: true });
    }
    if (local % 12 === 4) {
      segments[i].pickups.push({ offset: -0.77, collected: false, color: '#ffe066', value: 16, super: true });
    }
  }
  // Small checkpoint celebrating Zone 2
  const cp1Idx = z2End + 2;

  // ZONE 3: Static Obstacle Avoidance (well-spaced static barriers, NO moving traps!)
  const z3Start = segments.length;
  addRoad(6, 78, 6, -0.45, -6, 1.06, 5, '03 · OBSTACLE WEAVE', 'DODGE STATIC BARRIERS');
  const z3End = segments.length;
  if (segments[cp1Idx]) {
    segments[cp1Idx].checkpoint = { id: 1, label: 'CHECKPOINT 01', color: PALETTE.cyan };
    segments[cp1Idx].gantry = { type: 'checkpoint', label: 'CHECKPOINT 01', color: PALETTE.cyan };
  }
  const barrierPlan = [
    { off: 0, idx: z3Start + 18 },
    { off: -0.52, idx: z3Start + 36 },
    { off: 0.52, idx: z3Start + 54 },
    { off: 0, idx: z3Start + 72 },
  ];
  for (const bp of barrierPlan) {
    if (segments[bp.idx]) {
      segments[bp.idx].sprites.push({
        type: 'barrier_block',
        offset: bp.off,
        width: 320,
        height: 190,
        hazard: true,
        halfHit: 0.16,
      });
    }
  }

  // ZONE 4: Basic Energy-Powered Acceleration (boost payoff straight!)
  const z4Start = segments.length;
  addRoad(6, 76, 6, 0, -4, 1.08, 5, '04 · BOOST STRAIGHT', 'PRESS SPACE · SURGE BURST!');
  const z4End = segments.length;
  segments[z4Start + 4].gantry = { type: 'surge', label: 'PRESS SPACE · BURST', color: PALETTE.cyan };
  for (let i = z4Start + 10; i < z4Start + 26; i += 4) {
    segments[i].pickups.push({ offset: 0, collected: false, color: PALETTE.cyan, value: 12 });
  }
  for (let i = z4Start + 28; i < z4Start + 33; i++) {
    segments[i].boostPad = { xMin: -0.32, xMax: 0.32, color: PALETTE.cyan };
  }

  // Gentle closing curve back to Finish
  const remainingY = -lastY() / segLen;
  addRoad(14, 48, 14, -1.1, remainingY, 1.08, 5, 'FINISH STRAIGHT', 'CROSS THE LINE!');
  const cp2Idx = Math.min(segments.length - 20, z4End + 6);
  segments[cp2Idx].checkpoint = { id: 2, label: 'FINAL SECTOR', color: PALETTE.amber };
  segments[cp2Idx].gantry = { type: 'checkpoint', label: 'FINAL SECTOR', color: PALETTE.amber };

  // Accessible Industrial Training Scenery (clean sightlines!)
  for (let i = 10; i < segments.length - 6; i++) {
    const seg = segments[i];
    if (i % 48 === 0 && !seg.gantry) {
      seg.gantry = { type: 'arc', color: PALETTE.cyan };
    }
    if (i % 12 === 0) {
      seg.sprites.push({ type: 'side_tower', offset: -1.46, width: 210, height: 820, hazard: false });
      seg.sprites.push({ type: 'side_tower', offset: 1.46, width: 210, height: 820, hazard: false });
    }
    if (i % 20 === 6) {
      const t = i % 40 === 6 ? 'cooling_tower' : 'reactor_silo';
      seg.sprites.push({ type: t, offset: -2.4, width: t === 'cooling_tower' ? 860 : 520, height: t === 'cooling_tower' ? 1580 : 1200, hazard: false });
      seg.sprites.push({ type: t, offset: 2.4, width: t === 'cooling_tower' ? 860 : 520, height: t === 'cooling_tower' ? 1580 : 1200, hazard: false });
    }
  }

  return {
    name: 'LEVEL 01 · TRAINING CIRCUIT',
    isTraining: true,
    segments,
    segmentLength: segLen,
    totalLength: segments.length * segLen,
    minimapPoints: buildMinimapPoints(segments),
    checkpoints: [
      { id: 1, index: cp1Idx, label: 'CHECKPOINT 01', color: PALETTE.cyan, frac: cp1Idx / segments.length },
      { id: 2, index: cp2Idx, label: 'FINAL SECTOR', color: PALETTE.amber, frac: cp2Idx / segments.length },
    ],
  };
}

// Phase 12: Level Two — Split Stream Highway
// Features: 3 dual-deck branching routes with simultaneous energy targets,
// crossing traffic drones, moving barriers, narrow plasma chute collection,
// static obstacle avoidance, and payoff acceleration surge pads.
export function buildSplitStreamHighway() {
  const segLen = GAME_CONFIG.segmentLength;
  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  }

  function addSegment(curve, y, widthScale, laneCount, section, cue = null) {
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
      trainingCue: cue,
      route: null,
      splitWarning: false,
      boostPad: null,
      boostPad2: null,
      checkpoint: null,
      gantry: null,
      sprites: [],
      pickups: [],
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

  function addRoad(enter, hold, leave, curve, yDelta, widthScale, laneCount, section, cue = null) {
    const startY = lastY();
    const endY = startY + yDelta * segLen;
    const total = enter + hold + leave;
    for (let n = 0; n < total; n++) {
      let c = curve;
      if (n < enter) c = easeIn(0, curve, n / Math.max(1, enter));
      else if (n >= enter + hold) c = easeInOut(curve, 0, (n - enter - hold) / Math.max(1, leave));
      addSegment(c, easeInOut(startY, endY, n / total), widthScale, laneCount, section, n === 2 ? cue : null);
    }
  }

  function addDualSplit(startIdx, endIdx, label) {
    for (let i = Math.max(0, startIdx - 12); i < startIdx; i++) {
      segments[i].splitWarning = true;
    }
    if (startIdx >= 2) {
      segments[startIdx - 2].gantry = {
        type: 'branch',
        label: `◀ ${label} ▶`,
        color: PALETTE.amber,
      };
    }
    for (let i = startIdx; i < endIdx && i < segments.length; i++) {
      const seg = segments[i];
      const local = i - startIdx;
      seg.route = ENERGY_ROUTE_TYPES.DUAL_BRANCH;
      if (local > 2 && local < endIdx - startIdx - 3 && local % 5 === 0) {
        seg.sprites.push({
          type: 'median_pylon',
          offset: 0,
          width: 140,
          height: 390,
          hazard: true,
          halfHit: 0.13,
        });
      }
      // Simultaneous energy targets on BOTH branches!
      if (local % 9 === 4) {
        seg.pickups.push({ offset: -0.56, collected: false, color: '#ffe066', value: 16, super: true });
        seg.pickups.push({ offset: 0.56, collected: false, color: PALETTE.cyan, value: 10, super: false });
      }
      // Payoff surge pads at exit of both decks
      if (i >= endIdx - 5 && i <= endIdx - 1) {
        seg.boostPad = { xMin: -0.78, xMax: -0.34, color: PALETTE.amber };
        seg.boostPad2 = { xMin: 0.34, xMax: 0.78, color: PALETTE.cyan };
      }
    }
  }

  // 1. Opening 5-Lane Neon Straight with crossing traffic preview
  addRoad(0, 60, 0, 0, 0, 1.04, 5, 'SPLIT STREAM START', 'LEVEL 02 · SPLIT STREAM');
  segments[2].gantry = { type: 'start', label: 'SPLIT STREAM HIGHWAY', color: PALETTE.amber };
  for (let i = 0; i < 4; i++) segments[i].isStartFinish = true;
  for (let i = 22; i < 26; i++) {
    segments[i].boostPad = { xMin: -0.24, xMax: 0.24, color: PALETTE.cyan };
  }

  // 2. Branching Split 01 (Dual Simultaneous Targets!)
  const b1Start = segments.length;
  addRoad(12, 64, 12, 0.8, 12, 1.06, 5, 'STREAM FORK 01', 'CHOOSE A BRANCH!');
  addDualSplit(b1Start + 10, segments.length - 6, 'SUPER AMBER  |  EXPRESS CYAN');

  // 3. Moving Traffic + Static Obstacle Connector
  const m1Start = segments.length;
  addRoad(10, 56, 10, -1.6, -8, 1.02, 5, 'TRAFFIC CORRIDOR', 'WATCH CROSSING TRAFFIC');
  if (segments[m1Start + 20]) {
    segments[m1Start + 20].sprites.push({
      type: 'crossing_drone',
      baseOffset: -0.9,
      offset: -0.9,
      dir: 1,
      speed: 0.9,
      width: 280,
      height: 165,
      hazard: true,
      dynamic: true,
      halfHit: 0.15,
    });
  }
  if (segments[m1Start + 38]) {
    segments[m1Start + 38].sprites.push({
      type: 'barrier_block',
      offset: 0.45,
      width: 320,
      height: 190,
      hazard: true,
      halfHit: 0.16,
    });
  }
  if (segments[m1Start + 54]) {
    segments[m1Start + 54].sprites.push({
      type: 'moving_barrier',
      baseOffset: 0,
      offset: 0,
      amp: 0.56,
      speed: 2.0,
      phase: 0.6,
      width: 330,
      height: 220,
      hazard: true,
      dynamic: true,
      halfHit: 0.17,
    });
  }
  const cp1Idx = segments.length - 2;
  segments[cp1Idx].checkpoint = { id: 1, label: 'CHECKPOINT 01', color: PALETTE.cyan };
  segments[cp1Idx].gantry = { type: 'checkpoint', label: 'CHECKPOINT 01', color: PALETTE.cyan };

  // 4. Narrow Collection Corridor (Plasma Chute!)
  const chStart = segments.length;
  addRoad(10, 58, 10, 0.25, -10, 0.84, 3, 'NARROW CHUTE', 'THREAD THE PLASMA CHUTE');
  const chEnd = segments.length;
  segments[chStart + 6].gantry = { type: 'surge', label: 'NARROW COLLECTION', color: PALETTE.cyan };
  for (let i = chStart + 6; i < chEnd - 6; i++) {
    segments[i].route = ENERGY_ROUTE_TYPES.CENTER_CHUTE;
    const local = i - (chStart + 6);
    if (local % 10 === 4) {
      segments[i].sprites.push({ type: 'arc_pylon', offset: -0.34, width: 105, height: 360, hazard: true });
      segments[i].sprites.push({ type: 'arc_pylon', offset: 0.34, width: 105, height: 360, hazard: true });
    }
    if (local % 7 === 2) {
      segments[i].pickups.push({ offset: 0, collected: false, color: PALETTE.cyan, value: 11 });
    }
    if (i >= chEnd - 10 && i <= chEnd - 7) {
      segments[i].boostPad = { xMin: -0.22, xMax: 0.22, color: PALETTE.cyan };
    }
  }

  // 5. Branching Split 02 (Curved Dual Split!)
  const b2Start = segments.length;
  addRoad(14, 66, 14, -2.2, 16, 1.06, 5, 'STREAM FORK 02', 'LEFT: SUPER · RIGHT: EXPRESS');
  addDualSplit(b2Start + 10, segments.length - 6, 'OVERCHARGE  |  SLIPSTREAM');
  const cp2Idx = segments.length - 2;
  segments[cp2Idx].checkpoint = { id: 2, label: 'CHECKPOINT 02', color: PALETTE.amber };
  segments[cp2Idx].gantry = { type: 'checkpoint', label: 'CHECKPOINT 02', color: PALETTE.amber };

  // 6. Static Obstacle + Crossing Drone Approach
  const s2Start = segments.length;
  addRoad(10, 54, 10, 1.4, -6, 1.02, 5, 'INTERCHANGE', null);
  if (segments[s2Start + 18]) {
    segments[s2Start + 18].sprites.push({ type: 'barrier_block', offset: -0.46, width: 320, height: 190, hazard: true, halfHit: 0.16 });
  }
  if (segments[s2Start + 36]) {
    segments[s2Start + 36].sprites.push({
      type: 'crossing_drone',
      baseOffset: 0.9,
      offset: 0.9,
      dir: -1,
      speed: 0.95,
      width: 280,
      height: 165,
      hazard: true,
      dynamic: true,
      halfHit: 0.15,
    });
  }

  // 7. Branching Split 03 (Final Twin Sprint!)
  const b3Start = segments.length;
  addRoad(12, 62, 12, 1.1, 10, 1.06, 5, 'FINAL SPLIT', 'FINAL FORK · BURST EXIT!');
  addDualSplit(b3Start + 10, segments.length - 6, 'FINAL AMBER  |  FINAL CYAN');

  // 8. Finish Sprint (exact loop elevation closure)
  const remainingY = -lastY() / segLen;
  addRoad(10, 48, 10, -0.5, remainingY, 1.04, 5, 'FINISH STRAIGHT', null);

  // Industrial scenery lining the highway
  for (let i = 10; i < segments.length - 6; i++) {
    const seg = segments[i];
    if (i % 46 === 0 && !seg.gantry) {
      seg.gantry = { type: 'arc', color: i % 92 === 0 ? PALETTE.cyan : PALETTE.amber };
    }
    if (i % 10 === 0) {
      seg.sprites.push({ type: 'side_tower', offset: -1.44, width: 220, height: 860, hazard: false });
      seg.sprites.push({ type: 'side_tower', offset: 1.44, width: 220, height: 860, hazard: false });
    }
    if (i % 18 === 6) {
      const t = i % 36 === 6 ? 'cooling_tower' : 'gantry_crane';
      seg.sprites.push({ type: t, offset: -2.35, width: t === 'cooling_tower' ? 900 : 680, height: t === 'cooling_tower' ? 1660 : 1920, hazard: false });
      seg.sprites.push({ type: t, offset: 2.35, width: t === 'cooling_tower' ? 900 : 680, height: t === 'cooling_tower' ? 1660 : 1920, hazard: false });
    }
  }

  return {
    name: 'LEVEL 02 · SPLIT STREAM HIGHWAY',
    segments,
    segmentLength: segLen,
    totalLength: segments.length * segLen,
    minimapPoints: buildMinimapPoints(segments),
    checkpoints: [
      { id: 1, index: cp1Idx, label: 'CHECKPOINT 01', color: PALETTE.cyan, frac: cp1Idx / segments.length },
      { id: 2, index: cp2Idx, label: 'CHECKPOINT 02', color: PALETTE.amber, frac: cp2Idx / segments.length },
    ],
  };
}

// Phase 13: Level Three — Voltage Overview
// High-altitude mastery circuit: branching dual-deck routes with simultaneous targets,
// coordinated moving traffic & rotating/collapsing hazards, razor-narrow collection
// corridors, and a steep Reactor Climb rewarding strategically timed burst management.
export function buildVoltageOverview() {
  const segLen = GAME_CONFIG.segmentLength;
  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  }

  function addSegment(curve, y, widthScale, laneCount, section, cue = null) {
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
      trainingCue: cue,
      route: null,
      splitWarning: false,
      boostPad: null,
      boostPad2: null,
      checkpoint: null,
      gantry: null,
      sprites: [],
      pickups: [],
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

  function addRoad(enter, hold, leave, curve, yDelta, widthScale, laneCount, section, cue = null) {
    const startY = lastY();
    const endY = startY + yDelta * segLen;
    const total = enter + hold + leave;
    for (let n = 0; n < total; n++) {
      let c = curve;
      if (n < enter) c = easeIn(0, curve, n / Math.max(1, enter));
      else if (n >= enter + hold) c = easeInOut(curve, 0, (n - enter - hold) / Math.max(1, leave));
      addSegment(c, easeInOut(startY, endY, n / total), widthScale, laneCount, section, n === 2 ? cue : null);
    }
  }

  function addDualSplit(startIdx, endIdx, label) {
    for (let i = Math.max(0, startIdx - 12); i < startIdx; i++) {
      segments[i].splitWarning = true;
    }
    if (startIdx >= 2) {
      segments[startIdx - 2].gantry = {
        type: 'branch',
        label: `◀ ${label} ▶`,
        color: PALETTE.amber,
      };
    }
    for (let i = startIdx; i < endIdx && i < segments.length; i++) {
      const seg = segments[i];
      const local = i - startIdx;
      seg.route = ENERGY_ROUTE_TYPES.DUAL_BRANCH;
      if (local > 2 && local < endIdx - startIdx - 3 && local % 5 === 0) {
        seg.sprites.push({ type: 'median_pylon', offset: 0, width: 140, height: 390, hazard: true, halfHit: 0.13 });
      }
      if (local % 8 === 4) {
        seg.pickups.push({ offset: -0.56, collected: false, color: '#ffe066', value: 16, super: true });
        seg.pickups.push({ offset: 0.56, collected: false, color: PALETTE.cyan, value: 10, super: false });
      }
      if (i >= endIdx - 5 && i <= endIdx - 1) {
        seg.boostPad = { xMin: -0.78, xMax: -0.34, color: PALETTE.amber };
        seg.boostPad2 = { xMin: 0.34, xMax: 0.78, color: PALETTE.cyan };
      }
    }
  }

  // 1. High-Altitude Launch Deck
  addRoad(0, 58, 0, 0, 0, 1.04, 5, 'VOLTAGE OVERVIEW', 'LEVEL 03 · VOLTAGE OVERVIEW');
  segments[2].gantry = { type: 'start', label: 'VOLTAGE OVERVIEW', color: PALETTE.cyan };
  for (let i = 0; i < 4; i++) segments[i].isStartFinish = true;
  for (let i = 20; i < 24; i++) {
    segments[i].boostPad = { xMin: -0.24, xMax: 0.24, color: PALETTE.cyan };
  }

  // 2. Branching Split 01 + Crossing Traffic Guard
  const b1Start = segments.length;
  addRoad(12, 66, 12, 1.6, 14, 1.05, 5, 'HIGH-VOLT FORK 01', 'SIMULTANEOUS TARGETS!');
  addDualSplit(b1Start + 10, segments.length - 6, 'SUPER AMBER  |  EXPRESS CYAN');

  // 3. Coordinated Moving Traffic & Collapsing Deck Section
  const t1Start = segments.length;
  addRoad(10, 62, 10, -1.8, -10, 1.02, 5, 'OVERPASS TRAFFIC', 'TIME TRAFFIC & DECK GAPS');
  if (segments[t1Start + 14]) {
    segments[t1Start + 14].sprites.push({
      type: 'crossing_drone', baseOffset: -0.9, offset: -0.9, dir: 1, speed: 1.05,
      width: 280, height: 165, hazard: true, dynamic: true, halfHit: 0.15,
    });
  }
  for (let ci = t1Start + 26; ci < t1Start + 40; ci++) {
    segments[ci].collapsing = { active: true, xMin: -0.34, xMax: 0.34, cycleSpeed: 1.55, phase: 0.4, collapsed: false };
  }
  if (segments[t1Start + 52]) {
    segments[t1Start + 52].sprites.push({
      type: 'moving_barrier', baseOffset: 0, offset: 0, amp: 0.6, speed: 2.25, phase: 0.2,
      width: 330, height: 220, hazard: true, dynamic: true, halfHit: 0.17,
    });
  }
  const cp1Idx = segments.length - 2;
  segments[cp1Idx].checkpoint = { id: 1, label: 'CHECKPOINT 01', color: PALETTE.cyan };
  segments[cp1Idx].gantry = { type: 'checkpoint', label: 'CHECKPOINT 01', color: PALETTE.cyan };

  // 4. Razor-Narrow Collection Corridor 01 (3-Lane Plasma Chute!)
  const chStart = segments.length;
  addRoad(10, 60, 10, 0.4, -12, 0.78, 3, 'NARROW CHUTE', 'RAZOR COLLECTION CORRIDOR');
  const chEnd = segments.length;
  segments[chStart + 6].gantry = { type: 'surge', label: 'RAZOR CHUTE · 3-LANE', color: PALETTE.cyan };
  for (let i = chStart + 6; i < chEnd - 6; i++) {
    segments[i].route = ENERGY_ROUTE_TYPES.CENTER_CHUTE;
    const local = i - (chStart + 6);
    if (local % 10 === 4) {
      segments[i].sprites.push({ type: 'arc_pylon', offset: -0.34, width: 105, height: 360, hazard: true });
      segments[i].sprites.push({ type: 'arc_pylon', offset: 0.34, width: 105, height: 360, hazard: true });
    }
    if (local % 6 === 2) {
      segments[i].pickups.push({ offset: 0, collected: false, color: PALETTE.cyan, value: 11 });
    }
  }

  // 5. Steep Reactor Climb — Strategically Timed Acceleration Management!
  const clStart = segments.length;
  addRoad(12, 60, 12, -1.2, 34, 1.0, 5, 'REACTOR CLIMB', 'SAVE & TIME YOUR BURST!');
  segments[clStart + 4].gantry = { type: 'danger', label: 'MANAGE RESERVE · CLIMB', color: PALETTE.amber };
  if (segments[clStart + 32]) {
    segments[clStart + 32].sprites.push({
      type: 'rotating_hazard', offset: 0, baseOffset: 0, angle: 0, spinSpeed: 2.8,
      width: 560, height: 440, hazard: true, dynamic: true, halfHit: 0.24,
    });
  }
  const cp2Idx = segments.length - 2;
  segments[cp2Idx].checkpoint = { id: 2, label: 'CHECKPOINT 02', color: PALETTE.amber };
  segments[cp2Idx].gantry = { type: 'checkpoint', label: 'CHECKPOINT 02', color: PALETTE.amber };

  // 6. Branching Split 02 (Downhill Banked Split!)
  const b2Start = segments.length;
  addRoad(14, 66, 14, 2.5, -24, 1.06, 5, 'VOLTAGE FORK 02', 'BURN SURGE ON EXIT!');
  addDualSplit(b2Start + 10, segments.length - 6, 'OVERCHARGE  |  EXPRESS');

  // 7. Narrow Side Danger Lane Collection Corridor 02 (Super Cells + Barriers!)
  const dlStart = segments.length;
  addRoad(12, 64, 12, -2.4, 8, 1.0, 5, 'HIGH-RISK SIDE LANE', 'DIVE RIGHT FOR SUPER CELLS');
  const dlEnd = segments.length;
  segments[dlStart + 4].gantry = { type: 'danger', label: 'DANGER LANE · SUPER CELLS ▶', color: PALETTE.crimson };
  for (let i = dlStart + 8; i < dlEnd - 6; i++) {
    const local = i - (dlStart + 8);
    segments[i].route = ENERGY_ROUTE_TYPES.DANGER_LANE_RIGHT;
    if (local % 4 === 0) {
      segments[i].sprites.push({ type: 'plasma_post', offset: 1.05, width: 92, height: 430, hazard: true });
    }
    if (local % 12 === 4) {
      segments[i].pickups.push({ offset: 0.77, collected: false, color: '#ffe066', value: 16, super: true });
    } else if (local % 12 === 10 && i < dlEnd - 12) {
      segments[i].sprites.push({ type: 'lane_hazard', offset: 0.77, width: 290, height: 220, hazard: true, halfHit: 0.16 });
    }
  }
  const cp3Idx = segments.length - 2;
  segments[cp3Idx].checkpoint = { id: 3, label: 'FINAL OVERDRIVE', color: PALETTE.cyan };
  segments[cp3Idx].gantry = { type: 'checkpoint', label: 'FINAL OVERDRIVE', color: PALETTE.cyan };

  // 8. Final Branching Split 03 -> Finish Sprint (exact loop elevation closure)
  const b3Start = segments.length;
  addRoad(12, 58, 12, -0.8, 6, 1.06, 5, 'FINAL SPLIT', 'ALL-OUT SURGE FINISH!');
  addDualSplit(b3Start + 10, segments.length - 6, 'FINAL AMBER  |  FINAL CYAN');
  const remainingY = -lastY() / segLen;
  addRoad(10, 48, 10, 0.25, remainingY, 1.04, 5, 'VOLTAGE OVERVIEW', null);

  // Towering industrial horizon scenery
  for (let i = 10; i < segments.length - 6; i++) {
    const seg = segments[i];
    if (i % 44 === 0 && !seg.gantry) {
      seg.gantry = { type: 'arc', color: i % 88 === 0 ? PALETTE.cyan : PALETTE.amber };
    }
    if (i % 10 === 0) {
      seg.sprites.push({ type: 'side_tower', offset: -1.44, width: 220, height: 880, hazard: false });
      seg.sprites.push({ type: 'side_tower', offset: 1.44, width: 220, height: 880, hazard: false });
    }
    if (i % 16 === 4) {
      const t = i % 48 === 4 ? 'cooling_tower' : i % 32 === 4 ? 'gantry_crane' : 'reactor_silo';
      seg.sprites.push({
        type: t, offset: -2.35, width: t === 'cooling_tower' ? 920 : t === 'gantry_crane' ? 680 : 540,
        height: t === 'cooling_tower' ? 1680 : t === 'gantry_crane' ? 1950 : 1280, hazard: false,
      });
      seg.sprites.push({
        type: t, offset: 2.35, width: t === 'cooling_tower' ? 920 : t === 'gantry_crane' ? 680 : 540,
        height: t === 'cooling_tower' ? 1680 : t === 'gantry_crane' ? 1950 : 1280, hazard: false,
      });
    }
  }

  return {
    name: 'LEVEL 03 · VOLTAGE OVERVIEW',
    segments,
    segmentLength: segLen,
    totalLength: segments.length * segLen,
    minimapPoints: buildMinimapPoints(segments),
    checkpoints: [
      { id: 1, index: cp1Idx, label: 'CHECKPOINT 01', color: PALETTE.cyan, frac: cp1Idx / segments.length },
      { id: 2, index: cp2Idx, label: 'CHECKPOINT 02', color: PALETTE.amber, frac: cp2Idx / segments.length },
      { id: 3, index: cp3Idx, label: 'FINAL OVERDRIVE', color: PALETTE.cyan, frac: cp3Idx / segments.length },
    ],
  };
}

// Phase 14: Level Four — Reactor Run
// Multi-section reactor highway featuring overheating molten road surfaces,
// coordinated shifting barriers, collapsing reactor grates, and scarce energy supplies.
export function buildReactorRun() {
  const segLen = GAME_CONFIG.segmentLength;
  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  }

  function addSegment(curve, y, widthScale, laneCount, section, cue = null) {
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
      trainingCue: cue,
      route: null,
      overheat: null, // { xMin, xMax } molten road surface penalty zone
      collapsing: null,
      splitWarning: false,
      boostPad: null,
      boostPad2: null,
      checkpoint: null,
      gantry: null,
      sprites: [],
      pickups: [],
      isLight,
      isStartFinish: false,
      color: {
        road: isLight ? '#211c24' : '#18141c', // darker volcanic reactor composite
        rumble: isLight ? '#ff9d3b' : '#3a221c',
        lane: isLight ? 'rgba(255, 194, 120, 0.36)' : 'rgba(255, 92, 48, 0.1)',
        ground: isLight ? '#140c10' : '#0d070a',
      },
      clip: 0,
      fog: 1,
    });
  }

  function addRoad(enter, hold, leave, curve, yDelta, widthScale, laneCount, section, cue = null) {
    const startY = lastY();
    const endY = startY + yDelta * segLen;
    const total = enter + hold + leave;
    for (let n = 0; n < total; n++) {
      let c = curve;
      if (n < enter) c = easeIn(0, curve, n / Math.max(1, enter));
      else if (n >= enter + hold) c = easeInOut(curve, 0, (n - enter - hold) / Math.max(1, leave));
      addSegment(c, easeInOut(startY, endY, n / total), widthScale, laneCount, section, n === 2 ? cue : null);
    }
  }

  // SECTION 1: Core Intake (scarce launch cells, fast entry)
  addRoad(0, 56, 0, 0, 0, 1.04, 5, 'CORE INTAKE', 'LEVEL 04 · REACTOR RUN');
  segments[2].gantry = { type: 'start', label: 'REACTOR RUN', color: PALETTE.crimson };
  for (let i = 0; i < 4; i++) segments[i].isStartFinish = true;
  // Scarce cells — conserve every EU!
  for (const idx of [24, 42]) {
    segments[idx].pickups.push({ offset: 0, collected: false, color: PALETTE.amber, value: 12 });
  }

  // SECTION 2: Thermal Trench (molten overheating road surfaces on alternating sides!)
  const t1Start = segments.length;
  addRoad(12, 74, 12, 1.5, 10, 1.04, 5, 'THERMAL TRENCH', 'AVOID MOLTEN DECK ZONES!');
  segments[t1Start + 4].gantry = { type: 'danger', label: 'CAUTION · OVERHEAT DECK', color: PALETTE.crimson };
  for (let i = t1Start + 8; i < t1Start + 44; i++) {
    segments[i].overheat = { xMin: -0.96, xMax: 0.14 }; // stay RIGHT to stay cool!
  }
  for (let i = t1Start + 48; i < t1Start + 86; i++) {
    segments[i].overheat = { xMin: -0.14, xMax: 0.96 }; // switch LEFT to stay cool!
  }
  // High-value Super Cell tucked right beside the molten edge!
  segments[t1Start + 26].pickups.push({ offset: 0.36, collected: false, color: '#ffe066', value: 16, super: true });
  segments[t1Start + 66].pickups.push({ offset: -0.36, collected: false, color: '#ffe066', value: 16, super: true });
  const cp1Idx = segments.length - 2;
  segments[cp1Idx].checkpoint = { id: 1, label: 'COOLING GATE 01', color: PALETTE.cyan };
  segments[cp1Idx].gantry = { type: 'checkpoint', label: 'COOLING GATE 01', color: PALETTE.cyan };

  // SECTION 3: Cooling Split (branching fork: hot Amber Super Deck vs cooled Cyan Bypass!)
  const bStart = segments.length;
  addRoad(12, 66, 12, -1.8, -14, 1.06, 5, 'COOLING SPLIT', 'AMBER: HOT  |  CYAN: COOL');
  const bEnd = segments.length;
  for (let i = Math.max(0, bStart - 12); i < bStart; i++) segments[i].splitWarning = true;
  segments[bStart + 4].gantry = { type: 'branch', label: '◀ SUPER HOT  |  COOL LANE ▶', color: PALETTE.amber };
  for (let i = bStart + 10; i < bEnd - 6; i++) {
    const local = i - (bStart + 10);
    segments[i].route = ENERGY_ROUTE_TYPES.DUAL_BRANCH;
    if (local > 2 && local < bEnd - bStart - 19 && local % 5 === 0) {
      segments[i].sprites.push({ type: 'median_pylon', offset: 0, width: 140, height: 390, hazard: true, halfHit: 0.13 });
    }
    // Scarce risky super cells on hot left side
    if (local % 18 === 6) {
      segments[i].pickups.push({ offset: -0.56, collected: false, color: '#ffe066', value: 16, super: true });
    }
    if (i >= bEnd - 11 && i <= bEnd - 7) {
      segments[i].boostPad = { xMin: -0.78, xMax: -0.34, color: PALETTE.amber };
      segments[i].boostPad2 = { xMin: 0.34, xMax: 0.78, color: PALETTE.cyan };
    }
  }

  // SECTION 4: Piston Gauntlet (rapid shifting barriers + collapsing reactor grate!)
  const pStart = segments.length;
  addRoad(10, 80, 10, 0.9, 18, 1.02, 5, 'PISTON GAUNTLET', 'SHIFTING BARRIERS AHEAD');
  const pEnd = segments.length;
  segments[pStart + 18].sprites.push({
    type: 'moving_barrier', baseOffset: 0, offset: 0, amp: 0.62, speed: 2.35, phase: 0,
    width: 330, height: 220, hazard: true, dynamic: true, halfHit: 0.17,
  });
  segments[pStart + 42].sprites.push({
    type: 'moving_barrier', baseOffset: 0, offset: 0, amp: 0.62, speed: 2.6, phase: 1.9,
    width: 330, height: 220, hazard: true, dynamic: true, halfHit: 0.17,
  });
  for (let ci = pStart + 56; ci < pStart + 70; ci++) {
    segments[ci].collapsing = { active: true, xMin: -0.36, xMax: 0.36, cycleSpeed: 1.6, phase: 0.5, collapsed: false };
  }
  segments[pStart + 76].sprites.push({
    type: 'rotating_hazard', offset: 0, baseOffset: 0, angle: 0, spinSpeed: 2.9,
    width: 560, height: 440, hazard: true, dynamic: true, halfHit: 0.24,
  });
  const cp2Idx = pEnd - 2;
  segments[cp2Idx].checkpoint = { id: 2, label: 'REACTOR CORE EXIT', color: PALETTE.amber };
  segments[cp2Idx].gantry = { type: 'checkpoint', label: 'REACTOR CORE EXIT', color: PALETTE.amber };

  // SECTION 5: Meltdown Sprint (scarce energy + molten center strip -> Finish!)
  const mStart = segments.length;
  addRoad(12, 62, 12, -1.2, -14, 1.04, 5, 'MELTDOWN SPRINT', 'SKIRT HEAT · BURST FINISH!');
  for (let i = mStart + 10; i < mStart + 58; i++) {
    segments[i].overheat = { xMin: -0.3, xMax: 0.3 };
  }
  segments[mStart + 28].pickups.push({ offset: -0.6, collected: false, color: PALETTE.cyan, value: 12 });
  segments[mStart + 42].pickups.push({ offset: 0.6, collected: false, color: PALETTE.cyan, value: 12 });
  const remainingY = -lastY() / segLen;
  addRoad(10, 46, 10, 0.35, remainingY, 1.04, 5, 'CORE INTAKE', null);

  // Heavy industrial reactor scenery
  for (let i = 10; i < segments.length - 6; i++) {
    const seg = segments[i];
    if (i % 44 === 0 && !seg.gantry) {
      seg.gantry = { type: 'arc', color: i % 88 === 0 ? PALETTE.crimson : PALETTE.amber };
    }
    if (i % 10 === 0) {
      seg.sprites.push({ type: 'side_tower', offset: -1.44, width: 220, height: 880, hazard: false });
      seg.sprites.push({ type: 'side_tower', offset: 1.44, width: 220, height: 880, hazard: false });
    }
    if (i % 16 === 4) {
      const t = i % 32 === 4 ? 'cooling_tower' : 'reactor_silo';
      seg.sprites.push({
        type: t, offset: -2.3, width: t === 'cooling_tower' ? 960 : 560,
        height: t === 'cooling_tower' ? 1740 : 1320, hazard: false,
      });
      seg.sprites.push({
        type: t, offset: 2.3, width: t === 'cooling_tower' ? 960 : 560,
        height: t === 'cooling_tower' ? 1740 : 1320, hazard: false,
      });
    }
  }

  return {
    name: 'LEVEL 04 · REACTOR RUN',
    segments,
    segmentLength: segLen,
    totalLength: segments.length * segLen,
    minimapPoints: buildMinimapPoints(segments),
    checkpoints: [
      { id: 1, index: cp1Idx, label: 'COOLING GATE 01', color: PALETTE.cyan, frac: cp1Idx / segments.length },
      { id: 2, index: cp2Idx, label: 'REACTOR CORE EXIT', color: PALETTE.amber, frac: cp2Idx / segments.length },
    ],
  };
}

// Phase 15: Level Five — BREAKER (Championship Finale)
// Maximum-speed survival finale combining collapsing lanes, simultaneous dual-branch
// energy objectives, unpredictable mines/rotors/drones, overheating decks, and surge exits.
export function buildBreakerFinale() {
  const segLen = GAME_CONFIG.segmentLength;
  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  }

  function addSegment(curve, y, widthScale, laneCount, section, cue = null) {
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
      trainingCue: cue,
      route: null,
      overheat: null,
      collapsing: null,
      splitWarning: false,
      boostPad: null,
      boostPad2: null,
      checkpoint: null,
      gantry: null,
      sprites: [],
      pickups: [],
      isLight,
      isStartFinish: false,
      color: {
        road: isLight ? '#1e1928' : '#14101d',
        rumble: isLight ? '#ff3855' : '#2a1830',
        lane: isLight ? 'rgba(42, 232, 255, 0.45)' : 'rgba(255, 56, 85, 0.14)',
        ground: isLight ? '#100a18' : '#08050d',
      },
      clip: 0,
      fog: 1,
    });
  }

  function addRoad(enter, hold, leave, curve, yDelta, widthScale, laneCount, section, cue = null) {
    const startY = lastY();
    const endY = startY + yDelta * segLen;
    const total = enter + hold + leave;
    for (let n = 0; n < total; n++) {
      let c = curve;
      if (n < enter) c = easeIn(0, curve, n / Math.max(1, enter));
      else if (n >= enter + hold) c = easeInOut(curve, 0, (n - enter - hold) / Math.max(1, leave));
      addSegment(c, easeInOut(startY, endY, n / total), widthScale, laneCount, section, n === 2 ? cue : null);
    }
  }

  function addDualSplit(startIdx, endIdx, label) {
    for (let i = Math.max(0, startIdx - 12); i < startIdx; i++) {
      segments[i].splitWarning = true;
    }
    if (startIdx >= 2) {
      segments[startIdx - 2].gantry = { type: 'branch', label: `◀ ${label} ▶`, color: PALETTE.crimson };
    }
    for (let i = startIdx; i < endIdx && i < segments.length; i++) {
      const seg = segments[i];
      const local = i - startIdx;
      seg.route = ENERGY_ROUTE_TYPES.DUAL_BRANCH;
      if (local > 2 && local < endIdx - startIdx - 3 && local % 5 === 0) {
        seg.sprites.push({ type: 'median_pylon', offset: 0, width: 140, height: 390, hazard: true, halfHit: 0.13 });
      }
      if (local % 8 === 3) {
        seg.pickups.push({ offset: -0.56, collected: false, color: '#ffe066', value: 16, super: true });
        seg.pickups.push({ offset: 0.56, collected: false, color: PALETTE.cyan, value: 11, super: false });
      }
      if (i >= endIdx - 5 && i <= endIdx - 1) {
        seg.boostPad = { xMin: -0.78, xMax: -0.34, color: PALETTE.amber };
        seg.boostPad2 = { xMin: 0.34, xMax: 0.78, color: PALETTE.cyan };
      }
    }
  }

  // 1. Maximum-Speed Championship Launch Straight
  addRoad(0, 58, 0, 0, 0, 1.04, 5, 'BREAKER FINALE', 'LEVEL 05 · BREAKER FINALE');
  segments[2].gantry = { type: 'start', label: 'CIRCUIT BREAKER · FINALE', color: PALETTE.crimson };
  for (let i = 0; i < 4; i++) segments[i].isStartFinish = true;
  for (let i = 16; i < 21; i++) {
    segments[i].boostPad = { xMin: -0.3, xMax: 0.3, color: PALETTE.cyan };
  }

  // 2. Collapsing Lanes + Simultaneous Split 01
  const c1Start = segments.length;
  addRoad(10, 62, 10, 1.8, -14, 1.02, 5, 'FRACTURE DROP', 'COLLAPSING LANES AHEAD!');
  for (let i = c1Start + 10; i < c1Start + 26; i++) {
    segments[i].collapsing = { active: true, xMin: -0.34, xMax: 0.34, cycleSpeed: 1.65, phase: 0.2, collapsed: false };
  }
  for (let i = c1Start + 34; i < c1Start + 50; i++) {
    segments[i].collapsing = { active: true, xMin: 0.28, xMax: 0.96, cycleSpeed: 1.75, phase: 1.3, collapsed: false };
  }
  if (segments[c1Start + 62]) {
    segments[c1Start + 62].sprites.push({
      type: 'unstable_mine', baseOffset: -0.32, offset: -0.32, phase: 0.5,
      width: 215, height: 215, hazard: true, dynamic: true, halfHit: 0.14,
    });
  }
  const b1Start = segments.length;
  addRoad(12, 62, 12, -1.6, 18, 1.06, 5, 'BREAKER SPLIT 01', 'SIMULTANEOUS OBJECTIVES!');
  addDualSplit(b1Start + 10, segments.length - 6, 'SUPER AMBER  |  EXPRESS CYAN');
  const cp1Idx = segments.length - 2;
  segments[cp1Idx].checkpoint = { id: 1, label: 'BREAKER GATE 01', color: PALETTE.cyan };
  segments[cp1Idx].gantry = { type: 'checkpoint', label: 'BREAKER GATE 01', color: PALETTE.cyan };

  // 3. Unpredictable Hazard Gauntlet (Mines + Turbines + Crossing Drones + Sweeping Barriers!)
  const hStart = segments.length;
  addRoad(10, 82, 10, 2.2, 12, 0.98, 5, 'CHAOS SECTOR', 'UNPREDICTABLE HAZARDS!');
  const hEnd = segments.length;
  segments[hStart + 12].sprites.push({
    type: 'rotating_hazard', offset: 0, baseOffset: 0, angle: 0, spinSpeed: 3.1,
    width: 560, height: 440, hazard: true, dynamic: true, halfHit: 0.24,
  });
  segments[hStart + 28].sprites.push({
    type: 'crossing_drone', baseOffset: -0.9, offset: -0.9, dir: 1, speed: 1.15,
    width: 280, height: 165, hazard: true, dynamic: true, halfHit: 0.15,
  });
  for (const off of [42, 54, 66]) {
    segments[hStart + off].sprites.push({
      type: 'unstable_mine', baseOffset: off % 2 === 0 ? 0.35 : -0.35, offset: 0,
      phase: off * 0.27, width: 215, height: 215, hazard: true, dynamic: true, halfHit: 0.14,
    });
  }
  segments[hStart + 78].sprites.push({
    type: 'moving_barrier', baseOffset: 0, offset: 0, amp: 0.65, speed: 2.7, phase: 1.1,
    width: 330, height: 220, hazard: true, dynamic: true, halfHit: 0.17,
  });
  const cp2Idx = hEnd - 2;
  segments[cp2Idx].checkpoint = { id: 2, label: 'CORE SURVIVAL', color: PALETTE.amber };
  segments[cp2Idx].gantry = { type: 'checkpoint', label: 'CORE SURVIVAL', color: PALETTE.amber };

  // 4. Survival Sequence: Overheating Deck + Narrow Collapsing Lanes!
  const sStart = segments.length;
  addRoad(12, 72, 12, -2.5, -16, 0.92, 4, 'BREAKER CORE', 'SURVIVE THE CORE!');
  for (let i = sStart + 10; i < sStart + 42; i++) {
    segments[i].overheat = { xMin: -0.96, xMax: -0.18 };
  }
  for (let i = sStart + 46; i < sStart + 78; i++) {
    segments[i].collapsing = { active: true, xMin: -0.96, xMax: -0.22, cycleSpeed: 1.8, phase: 0.7, collapsed: false };
    segments[i].overheat = { xMin: 0.35, xMax: 0.96 };
  }
  segments[sStart + 32].pickups.push({ offset: 0.45, collected: false, color: '#ffe066', value: 16, super: true });
  segments[sStart + 62].pickups.push({ offset: 0.08, collected: false, color: '#ffe066', value: 16, super: true });

  // 5. Dual Split 02 -> Final Showdown Sprint!
  const b2Start = segments.length;
  addRoad(12, 64, 12, 1.4, 8, 1.06, 5, 'FINAL BREAKER SPLIT', 'MAXIMUM VELOCITY!');
  addDualSplit(b2Start + 10, segments.length - 6, 'FINAL AMBER  |  FINAL CYAN');
  const cp3Idx = segments.length - 2;
  segments[cp3Idx].checkpoint = { id: 3, label: 'FINAL SHOWDOWN', color: PALETTE.crimson };
  segments[cp3Idx].gantry = { type: 'checkpoint', label: 'FINAL SHOWDOWN', color: PALETTE.crimson };

  // 6. Final Sprint (exact loop closure)
  const remainingY = -lastY() / segLen;
  addRoad(10, 50, 10, -0.45, remainingY, 1.06, 5, 'BREAKER FINALE', null);
  for (let i = segments.length - 24; i < segments.length - 19; i++) {
    segments[i].boostPad = { xMin: -0.42, xMax: 0.42, color: PALETTE.cyan };
  }

  // Intense championship scenery
  for (let i = 10; i < segments.length - 6; i++) {
    const seg = segments[i];
    if (i % 42 === 0 && !seg.gantry) {
      seg.gantry = { type: 'arc', color: i % 84 === 0 ? PALETTE.crimson : PALETTE.cyan };
    }
    if (i % 10 === 0) {
      seg.sprites.push({ type: 'side_tower', offset: -1.44, width: 220, height: 900, hazard: false });
      seg.sprites.push({ type: 'side_tower', offset: 1.44, width: 220, height: 900, hazard: false });
    }
    if (i % 16 === 4) {
      const t = i % 32 === 4 ? 'cooling_tower' : 'gantry_crane';
      seg.sprites.push({
        type: t, offset: -2.32, width: t === 'cooling_tower' ? 960 : 700,
        height: t === 'cooling_tower' ? 1760 : 1980, hazard: false,
      });
      seg.sprites.push({
        type: t, offset: 2.32, width: t === 'cooling_tower' ? 960 : 700,
        height: t === 'cooling_tower' ? 1760 : 1980, hazard: false,
      });
    }
  }

  return {
    name: 'LEVEL 05 · BREAKER FINALE',
    isFinale: true,
    speedMult: 1.12, // Maximum championship speed!
    segments,
    segmentLength: segLen,
    totalLength: segments.length * segLen,
    minimapPoints: buildMinimapPoints(segments),
    checkpoints: [
      { id: 1, index: cp1Idx, label: 'BREAKER GATE 01', color: PALETTE.cyan, frac: cp1Idx / segments.length },
      { id: 2, index: cp2Idx, label: 'CORE SURVIVAL', color: PALETTE.amber, frac: cp2Idx / segments.length },
      { id: 3, index: cp3Idx, label: 'FINAL SHOWDOWN', color: PALETTE.crimson, frac: cp3Idx / segments.length },
    ],
  };
}

export function buildMinimapPoints(segments) {
  const pts = [];
  let x = 0;
  let y = 0;
  let heading = -Math.PI / 2;
  const step = 4;
  for (let i = 0; i < segments.length; i += step) {
    const seg = segments[i];
    pts.push({
      x,
      y,
      hasRoute: Boolean(seg.route),
      isBranch: Boolean(seg.route && seg.route.isBranch),
      routeColor: seg.route ? (seg.route.isBranch ? '#ffae2b' : seg.route.color) : null,
      index: i,
    });
    heading += seg.curve * 0.0112 * step;
    x += Math.cos(heading) * 3.1;
    y += Math.sin(heading) * 3.1;
  }

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scale = Math.max(maxX - minX, maxY - minY) || 1;
  return pts.map((p) => ({
    x: (p.x - cx) / (scale * 0.56),
    y: (p.y - cy) / (scale * 0.56),
    hasRoute: p.hasRoute,
    isBranch: p.isBranch,
    routeColor: p.routeColor,
    frac: p.index / segments.length,
  }));
}

export function findSegment(track, z) {
  const len = track.segments.length;
  const raw = Math.floor(z / track.segmentLength);
  const idx = ((raw % len) + len) % len;
  return track.segments[idx];
}
