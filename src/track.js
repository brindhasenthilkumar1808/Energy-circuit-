// ENERGY CIRCUIT — Closed Circuit Generator & Spatial Metadata
// Sector 01: HELIOS LOOP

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
      section: meta.section || 'HELIOS LOOP',
      route: meta.route || null,
      boostPad: meta.boostPad || null, // { xMin, xMax, color }
      gantry: meta.gantry || null, // { type: 'start' | 'arc' | 'surge' | 'danger' }
      sprites: [],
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

  // Helper to apply an energy route & optional hazard props over a segment range
  function markEnergyRoute(startIdx, endIdx, routeType, options = {}) {
    const len = endIdx - startIdx;
    for (let i = startIdx; i < endIdx && i < segments.length; i++) {
      const seg = segments[i];
      seg.route = routeType;
      const local = i - startIdx;

      // Danger arc pylons flanking the narrow center chute (real physical hazard!)
      if (routeType.id === 'CENTER_CHUTE') {
        if (local % 11 === 4 && local > 4 && local < len - 4) {
          seg.sprites.push({
            type: 'arc_pylon',
            offset: -0.34,
            width: 110,
            height: 360,
            hazard: true,
          });
          seg.sprites.push({
            type: 'arc_pylon',
            offset: 0.34,
            width: 110,
            height: 360,
            hazard: true,
          });
        }
        if (local === 0 || local === Math.floor(len / 2)) {
          seg.gantry = { type: 'surge', label: 'PLASMA CHUTE' };
        }
      } else {
        // Side Conduit: electrified crimson plasma barrier poles right on the outer edge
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
          seg.gantry = { type: 'danger', label: 'ENERGY ROUTE' };
        }
      }

      // Payoff boost pad at exit of energy route
      if (options.exitBoost && local >= len - 4 && local <= len - 1) {
        const padCenter = (routeType.xMin + routeType.xMax) * 0.5;
        const padHalf = Math.max(0.18, (routeType.xMax - routeType.xMin) * 0.44);
        seg.boostPad = {
          xMin: padCenter - padHalf,
          xMax: padCenter + padHalf,
          color: routeType.id === 'CENTER_CHUTE' ? PALETTE.cyan : PALETTE.amber,
        };
      }
    }
  }

  // --- CIRCUIT LAYOUT: SECTOR 01 · HELIOS LOOP ---
  // 1. Start / Finish Brutalist Straight
  addRoad(0, 62, 0, 0, 0, { section: 'HELIOS STRAIGHT' });
  const s1End = segments.length;

  // 2. Right sweeping curve with OUTER LEFT HIGH-VOLTAGE CONDUIT
  const r2Start = segments.length;
  addRoad(18, 66, 18, 2.8, 18, { section: 'SOLAR BANK' });
  const r2End = segments.length;
  markEnergyRoute(r2Start + 8, r2End - 6, ENERGY_ROUTE_TYPES.LEFT_CONDUIT, { exitBoost: true });

  // 3. Crest & Fast Drop into Plasma Chute Straight
  addRoad(12, 30, 12, -1.2, -26, { section: 'APEX DROP' });
  const r3Start = segments.length;
  addRoad(8, 72, 8, 0.35, -8, { section: 'PLASMA GAUNTLET' });
  const r3End = segments.length;
  markEnergyRoute(r3Start + 6, r3End - 6, ENERGY_ROUTE_TYPES.CENTER_CHUTE, { exitBoost: true });

  // 4. Hard Left Curve with INNER LEFT/RIGHT CONDUIT choice (outer right is blazing fast!)
  const r4Start = segments.length;
  addRoad(20, 74, 18, -3.5, 22, { section: 'TURBINE SWEEP' });
  const r4End = segments.length;
  markEnergyRoute(r4Start + 10, r4End - 6, ENERGY_ROUTE_TYPES.RIGHT_CONDUIT, { exitBoost: true });

  // 5. Rolling S-Curves (fast rhythm section)
  addRoad(14, 34, 14, 2.6, 12, { section: 'ION CHICANE' });
  addRoad(14, 36, 14, -2.9, -16, { section: 'ION CHICANE' });

  // 6. High-speed Hill Climb Straight with twin surge pads
  const r6Start = segments.length;
  addRoad(10, 48, 10, 0, 20, { section: 'REACTOR RISE' });
  for (let i = r6Start + 14; i < r6Start + 18; i++) {
    segments[i].boostPad = { xMin: -0.75, xMax: -0.35, color: PALETTE.cyan };
    segments[i].boostPad2 = { xMin: 0.35, xMax: 0.75, color: PALETTE.cyan };
  }

  // 7. Final Big Right Banked Arc — daring LEFT CONDUIT leads into finish straight!
  const r7Start = segments.length;
  addRoad(18, 66, 18, 3.1, -18, { section: 'OVERCHARGE ARC' });
  const r7End = segments.length;
  markEnergyRoute(r7Start + 8, r7End - 8, ENERGY_ROUTE_TYPES.LEFT_CONDUIT, { exitBoost: true });

  // 8. Final Sprint back to start/finish (smooth elevation closure)
  const remainingY = -lastY() / segLen;
  addRoad(10, 44, 10, -0.4, remainingY, { section: 'HELIOS STRAIGHT' });

  // Mark start/finish line & checkered gantry
  for (let i = 0; i < 4; i++) {
    segments[i].isStartFinish = true;
  }
  segments[2].gantry = { type: 'start', label: 'HELIOS LOOP' };

  // Place ambient trackside architecture & overhead arc gantries
  for (let i = 10; i < segments.length - 6; i++) {
    const seg = segments[i];
    if (i % 48 === 0 && !seg.gantry) {
      seg.gantry = { type: 'arc' };
    }
    if (i % 14 === 0) {
      // Brutalist solar pylons / light towers well outside the track
      seg.sprites.push({
        type: 'side_tower',
        offset: -1.65,
        width: 240,
        height: 920,
        hazard: false,
      });
      seg.sprites.push({
        type: 'side_tower',
        offset: 1.65,
        width: 240,
        height: 920,
        hazard: false,
      });
    } else if (i % 14 === 7) {
      // Distant industrial monoliths
      seg.sprites.push({
        type: 'monolith',
        offset: i % 28 === 7 ? -2.45 : 2.45,
        width: 520,
        height: 1500,
        hazard: false,
      });
    }
  }

  // Mark a boost pad straight out of the start straight
  for (let i = 34; i < 38 && i < s1End; i++) {
    segments[i].boostPad = { xMin: -0.22, xMax: 0.22, color: PALETTE.cyan };
  }

  const totalLength = segments.length * segLen;

  // Build normalized 2D minimap polyline from curvature integration
  const minimapPoints = buildMinimapPoints(segments);

  return {
    name: 'SECTOR 01 · HELIOS LOOP',
    segments,
    segmentLength: segLen,
    totalLength,
    minimapPoints,
  };
}

function buildMinimapPoints(segments) {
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
      routeColor: seg.route ? seg.route.color : null,
      index: i,
    });
    heading += seg.curve * 0.0115 * step;
    x += Math.cos(heading) * 3.2;
    y += Math.sin(heading) * 3.2;
  }

  // Normalize to [-1, 1] bounding box centered at origin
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
