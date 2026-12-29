// ENERGY CIRCUIT — Phase 2: Vertical Scrolling Neon Highway Renderer
// Features: 5 luminous lanes, dual-branch energy decks, illuminated checkpoints,
// industrial megastructures, wet deck reflections & multi-layer depth haze.

import { GAME_CONFIG, PALETTE, COSMETIC_LIVERIES, COSMETIC_TRAILS } from './constants.js';
import { findSegment } from './track.js';

function projectPoint(p, cameraX, cameraY, cameraZ, cameraDepth, width, height, roadWidth) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  const safeZ = Math.max(1, p.camera.z);
  p.screen.scale = cameraDepth / safeZ;
  p.screen.x = Math.round(width / 2 + (p.screen.scale * p.camera.x * width) / 2);
  p.screen.y = Math.round(height / 2 - (p.screen.scale * p.camera.y * height) / 2);
  p.screen.w = Math.round((p.screen.scale * roadWidth * width) / 2);
}

function drawQuad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

export class RaceRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  render(state) {
    const ctx = this.ctx;
    const width = this.width;
    const height = this.height;
    const track = state.track;
    const segLen = track.segmentLength;
    const roadWidth = GAME_CONFIG.roadWidth;

    const baseSegment = findSegment(track, state.position);
    const basePercent = (state.position % segLen) / segLen;
    const playerSegment = findSegment(track, state.position + state.playerZ);
    const playerPercent = ((state.position + state.playerZ) % segLen) / segLen;
    const playerY =
      playerSegment.p1.world.y +
      (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

    const speedRatio = Math.min(1.4, state.speed / GAME_CONFIG.maxSpeed);
    const burstAmt = state.burstIntensity || 0;
    const roadPulse = state.roadPulsePhase || state.time * 9.5;
    // Dynamic camera crouch at high speed for visceral ground-rush sensation!
    const dynCamHeight = GAME_CONFIG.cameraHeight - Math.min(140, speedRatio * 95 + burstAmt * 55);
    const fov =
      GAME_CONFIG.fieldOfView +
      speedRatio * 11 +
      burstAmt * 14 +
      (state.padBoostTimer > 0 ? 6 : 0);
    const cameraDepth = 1 / Math.tan(((fov / 2) * Math.PI) / 180);

    const roll = Math.max(-0.048, Math.min(0.048, state.steerAngle * 0.032));
    // Taut velocity micro-vibration above ~900 KM/H + impact shake
    const velVib = speedRatio > 0.92 ? (speedRatio - 0.92) * 0.22 : 0;
    const totalShake = state.shake + velVib;
    const shakeX = (Math.random() - 0.5) * totalShake * 18;
    const shakeY = (Math.random() - 0.5) * totalShake * 14;

    ctx.save();
    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.rotate(roll);
    ctx.translate(-width / 2, -height / 2);

    // 1. Atmospheric Sky, Solar Halo & 3-Layer Industrial Parallax Depth
    const horizonY = height * 0.45 + (state.cameraPitchOffset || 0) * 18;
    this.drawBackdrop(ctx, width, height, horizonY, state.skyOffset, state.time, state.boosting);

    // 2. Project Visible Road Segments (front to back clipping)
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    let maxy = height;
    const drawnSegments = [];

    for (let n = 0; n < GAME_CONFIG.drawDistance; n++) {
      const segIdx = (baseSegment.index + n) % track.segments.length;
      const seg = track.segments[segIdx];
      const looped = segIdx < baseSegment.index;
      const camZ = state.position - (looped ? track.totalLength : 0);

      const segRoadW = roadWidth * (seg.widthScale || 1.0);
      projectPoint(
        seg.p1,
        state.playerX * roadWidth - x,
        playerY + dynCamHeight,
        camZ,
        cameraDepth,
        width,
        height,
        segRoadW
      );
      projectPoint(
        seg.p2,
        state.playerX * roadWidth - x - dx,
        playerY + dynCamHeight,
        camZ,
        cameraDepth,
        width,
        height,
        segRoadW
      );

      x += dx;
      dx += seg.curve;

      seg.clip = maxy;
      if (
        seg.p1.camera.z <= cameraDepth ||
        seg.p2.screen.y >= seg.p1.screen.y ||
        seg.p2.screen.y >= maxy
      ) {
        continue;
      }

      seg.fog = Math.exp(-Math.pow(n / GAME_CONFIG.drawDistance, 2) * GAME_CONFIG.fogDensity);
      drawnSegments.push({ seg, n });
      maxy = seg.p2.screen.y;
    }

    // Draw elevated neon highway segments back-to-front
    for (let i = drawnSegments.length - 1; i >= 0; i--) {
      const { seg, n } = drawnSegments[i];
      this.drawSegment(ctx, width, seg, state.time, n, roadPulse, speedRatio);
    }

    // 3. Collect Rivals on Visible Segments
    const rivalsBySeg = new Map();
    for (const r of state.rivals) {
      const rSeg = findSegment(track, r.z);
      if (!rivalsBySeg.has(rSeg.index)) rivalsBySeg.set(rSeg.index, []);
      rivalsBySeg.get(rSeg.index).push(r);
    }

    // 4. Draw Industrial Scenery, Checkpoints, Arc Gantries & Rivals back-to-front
    for (let i = drawnSegments.length - 1; i >= 0; i--) {
      const { seg } = drawnSegments[i];
      const scale = seg.p1.screen.scale;

      for (const sp of seg.sprites) {
        const spriteX = seg.p1.screen.x + scale * sp.offset * roadWidth * width * 0.5;
        const spriteY = seg.p1.screen.y;
        this.drawTrackSprite(ctx, sp, spriteX, spriteY, scale, seg.clip, state.time, seg.fog);
      }

      // Collectible Floating Energy Cells
      if (seg.pickups && seg.pickups.length > 0) {
        for (const pk of seg.pickups) {
          if (pk.collected) continue;
          const px = seg.p1.screen.x + scale * pk.offset * roadWidth * width * 0.5;
          const py = seg.p1.screen.y;
            const r = Math.max(3, (pk.super ? 84 : 62) * scale * width * 0.5);
            if (py < seg.clip && r >= 3 && r < 110) {
              const bob = Math.sin(state.time * 6 + seg.index * 0.4) * (r * 0.25);
              ctx.save();
              ctx.globalAlpha = Math.max(0.25, Math.min(1, seg.fog * 1.2));
              // Hover glow shadow on deck
              ctx.fillStyle = pk.color;
              ctx.globalAlpha *= 0.38;
              ctx.beginPath();
              ctx.ellipse(px, py - r * 0.1, r * 0.9, r * 0.28, 0, 0, Math.PI * 2);
              ctx.fill();
              // Floating diamond ARC cell (with pulsing halo ring for SUPER cells inside danger lanes!)
              ctx.globalAlpha = 0.98;
              ctx.translate(px, py - r * 1.35 + bob);
              if (pk.super) {
                ctx.save();
                ctx.strokeStyle = '#ff5e2b';
                ctx.lineWidth = Math.max(1.8, r * 0.12);
                ctx.globalAlpha = 0.72 + 0.28 * Math.sin(state.time * 14);
                ctx.beginPath();
                ctx.arc(0, 0, r * 1.22, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
              }
              ctx.shadowColor = pk.color;
              ctx.shadowBlur = pk.super ? 22 : 14;
              ctx.fillStyle = pk.color;
              ctx.beginPath();
              ctx.moveTo(0, -r);
              ctx.lineTo(r * 0.72, 0);
              ctx.lineTo(0, r);
              ctx.lineTo(-r * 0.72, 0);
              ctx.closePath();
              ctx.fill();
              // Hot white core
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.moveTo(0, -r * 0.48);
              ctx.lineTo(r * 0.34, 0);
              ctx.lineTo(0, r * 0.48);
              ctx.lineTo(-r * 0.34, 0);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
        }
      }

      const segRivals = rivalsBySeg.get(seg.index);
      if (segRivals) {
        for (const r of segRivals) {
          const spriteX = seg.p1.screen.x + scale * r.offset * roadWidth * width * 0.5;
          const spriteY = seg.p1.screen.y;
          const rW = Math.max(10, 420 * scale * width * 0.5);
          if (spriteY < seg.clip && rW > 6 && rW < width * 0.65) {
            this.drawHovercraft(ctx, spriteX, spriteY - rW * 0.08, rW, {
              primary: r.primary,
              secondary: r.secondary,
              accent: r.accent,
              exhaust: r.exhaust,
              steer: r.steerVisual || 0,
              boosting: r.boosting,
              bob: Math.sin(state.time * 7 + r.bobPhase) * (rW * 0.02),
              isPlayer: false,
            });
          }
        }
      }

      if (seg.gantry) {
        this.drawGantry(ctx, seg, seg.clip, state.time);
      }
    }

    // 5. Engineered Futuristic Player Hyper-Racer
    const pScreenX = width * 0.5 + (state.screenOffsetX || 0);
    const pScreenY =
      height * 0.842 +
      Math.sin(state.time * 9) * 2.2 +
      (state.chassisPitch || 0) * 6 +
      (state.shockTimer > 0 ? Math.sin(state.time * 65) * 4 : 0);
    const pWidth = Math.min(285, Math.max(175, width * 0.185));

    // Expanding sonic/plasma acceleration rings behind thrusters
    if (state.exhaustRings && state.exhaustRings.length > 0) {
      this.drawExhaustRings(ctx, pScreenX, pScreenY + pWidth * 0.08, pWidth, state.exhaustRings);
    }

    if (state.inConduit && state.activeRoute) {
      this.drawConduitTether(ctx, pScreenX, pScreenY - 12, state.activeRoute, state.time, width);
    }

    // Apply Phase 23 Cosmetic Livery / Chamber / Trail overrides!
    const cos = state.cosmetics || { livery: 'stock', chamber: 'dual_tube', trail: 'cyan_arc' };
    const liv = COSMETIC_LIVERIES.find((l) => l.id === cos.livery);
    const trail = COSMETIC_TRAILS.find((t) => t.id === cos.trail);
    const liveryPrimary = liv && liv.override ? liv.override.primary : state.craft.primary;
    const liverySecondary = liv && liv.override ? liv.override.secondary : state.craft.secondary;
    const liveryAccent = liv && liv.override ? liv.override.accent : state.craft.accent;
    const trailColor = trail ? trail.color : state.craft.exhaust;

    this.drawPlayerVehicle(ctx, pScreenX, pScreenY, pWidth, {
      primary: liveryPrimary,
      secondary: liverySecondary,
      accent: liveryAccent,
      exhaust: state.boosting ? trailColor : state.craft.exhaust,
      trailColor,
      chamberStyle: cos.chamber || 'dual_tube',
      steer: state.steerAngle,
      wheelPhase: state.wheelPhase || 0,
      arc: state.arc || 0,
      pitch: state.chassisPitch || 0,
      accelerating: state.accelerating,
      braking: state.braking,
      drifting: state.drifting,
      boosting: state.boosting || state.padBoostTimer > 0,
      inConduit: state.inConduit,
      shocked: state.shockTimer > 0,
      time: state.time,
      speedRatio,
    });

    // 6. Spark / Conduit / Atmospheric Particles & Velocity-Synced Flank Streaks
    this.drawParticles(ctx, state.particles);
    if (state.speedParticles && state.speedParticles.length > 0) {
      ctx.save();
      for (const sp of state.speedParticles) {
        const a = Math.max(0, sp.life / sp.maxLife) * 0.68;
        ctx.globalAlpha = a;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        const mag = Math.hypot(sp.vx, sp.vy) || 1;
        ctx.lineTo(sp.x - (sp.vx / mag) * sp.len, sp.y - (sp.vy / mag) * sp.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Radial Speed Lines & Motion Distortion Edge Streaks during Acceleration Bursts
    if (speedRatio > 0.72 || burstAmt > 0.08 || state.padBoostTimer > 0) {
      const intensity = Math.max(
        burstAmt,
        state.padBoostTimer > 0 ? 0.72 : Math.max(0, (speedRatio - 0.72) * 1.4)
      );
      this.drawSpeedLines(
        ctx,
        width,
        height,
        state.time,
        intensity,
        burstAmt > 0.18 || state.padBoostTimer > 0
      );
    }

    // 7b. Subtle Chromatic Motion Distortion Edge Split during Peak Surge Burst!
    if (burstAmt > 0.2) {
      const alpha = (burstAmt - 0.2) * 0.26;
      const edgeW = Math.min(110, width * 0.09);
      ctx.save();
      const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
      leftGrad.addColorStop(0, `rgba(255, 62, 118, ${alpha.toFixed(3)})`);
      leftGrad.addColorStop(1, 'rgba(255, 62, 118, 0)');
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, edgeW, height);

      const rightGrad = ctx.createLinearGradient(width - edgeW, 0, width, 0);
      rightGrad.addColorStop(0, 'rgba(42, 232, 255, 0)');
      rightGrad.addColorStop(1, `rgba(42, 232, 255, ${(alpha * 1.15).toFixed(3)})`);
      ctx.fillStyle = rightGrad;
      ctx.fillRect(width - edgeW, 0, edgeW, height);
      ctx.restore();
    }

    // 8. Illuminated Checkpoint Pass Flash
    if (state.checkpointFlash > 0) {
      ctx.save();
      ctx.globalAlpha = state.checkpointFlash * 0.28;
      ctx.fillStyle = state.checkpointFlashColor || PALETTE.cyan;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    ctx.restore();
  }

  drawBackdrop(ctx, width, height, horizonY, skyOffset, time, boosting) {
    // Deep cobalt twilight -> industrial amber horizon band
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 34);
    skyGrad.addColorStop(0, PALETTE.skyTop);
    skyGrad.addColorStop(0.52, PALETTE.skyMid);
    skyGrad.addColorStop(0.84, '#243a4d');
    skyGrad.addColorStop(1, boosting ? '#16708c' : '#854e2e');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY + 34);

    // Subtle vertical light shafts piercing the sky behind the industrial sector
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const beamX = ((i * 0.28 + 0.14 - skyOffset * 0.06) % 1.2 + 1.2) % 1.2 * width - width * 0.1;
      const bGrad = ctx.createLinearGradient(beamX, 0, beamX, horizonY);
      bGrad.addColorStop(0, 'rgba(42,232,255,0)');
      bGrad.addColorStop(0.85, i % 2 === 0 ? 'rgba(42,232,255,0.06)' : 'rgba(255,174,43,0.07)');
      bGrad.addColorStop(1, 'rgba(255,174,43,0.12)');
      ctx.fillStyle = bGrad;
      ctx.fillRect(beamX - 40, 0, 80, horizonY);
    }
    ctx.restore();

    // Solar-arc halo & ring
    const sunX = width * 0.5 - ((skyOffset * 0.25) % width) * 0.15;
    const sunY = horizonY - 12;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, width * 0.3);
    sunGrad.addColorStop(0, boosting ? 'rgba(130,245,255,0.48)' : 'rgba(255,198,108,0.58)');
    sunGrad.addColorStop(0.35, boosting ? 'rgba(42,232,255,0.16)' : 'rgba(235,120,46,0.22)');
    sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, horizonY + 34);

    ctx.save();
    ctx.strokeStyle = boosting ? 'rgba(120,245,255,0.32)' : 'rgba(255,205,125,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sunX, sunY + 20, Math.min(width, height) * 0.17, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Parallax Layer 1: Far Ridge & Megastructure Towers
    ctx.fillStyle = PALETTE.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 6);
    const farShift = ((skyOffset * 160) % 480 + 480) % 480;
    for (let x = -480; x <= width + 480; x += 120) {
      const idx = Math.round((x + farShift) / 120);
      const peak = 42 + Math.abs(Math.sin(idx * 1.73)) * 96;
      ctx.lineTo(x - farShift * 0.5, horizonY - peak * 0.72);
    }
    ctx.lineTo(width, horizonY + 6);
    ctx.closePath();
    ctx.fill();

    // Parallax Layer 2: Distant Cooling Towers & Refinery District
    ctx.fillStyle = '#0d1927';
    const refStep = 148;
    const refShift = ((skyOffset * 290) % refStep + refStep) % refStep;
    for (let i = -2; i < width / refStep + 3; i++) {
      const seed = Math.abs(Math.sin((i + Math.floor(skyOffset * 3.1)) * 7.31));
      const bx = i * refStep - refShift;
      if (seed > 0.55) {
        // Distant hyperbolic cooling tower silhouette
        const tw = 38 + seed * 22;
        const th = 56 + seed * 48;
        ctx.beginPath();
        ctx.moveTo(bx, horizonY + 4);
        ctx.quadraticCurveTo(bx + tw * 0.25, horizonY - th * 0.55, bx + tw * 0.14, horizonY - th);
        ctx.lineTo(bx + tw * 0.86, horizonY - th);
        ctx.quadraticCurveTo(bx + tw * 0.75, horizonY - th * 0.55, bx + tw, horizonY + 4);
        ctx.closePath();
        ctx.fill();
        // Faint warm vent glow at crown
        ctx.fillStyle = 'rgba(255, 174, 43, 0.16)';
        ctx.fillRect(bx + tw * 0.2, horizonY - th - 4, tw * 0.6, 5);
        ctx.fillStyle = '#0d1927';
      } else {
        // Industrial smokestack cluster
        const bw = 18 + seed * 24;
        const bh = 46 + seed * 74;
        ctx.fillRect(bx, horizonY - bh, bw, bh + 4);
        ctx.fillRect(bx + bw + 4, horizonY - bh * 0.72, bw * 0.6, bh * 0.72 + 4);
      }
    }

    // Parallax Layer 3: Near Brutalist Skyline with Lit Beacons
    ctx.fillStyle = PALETTE.citySilhouette;
    const cityStep = 88;
    const cityShift = ((skyOffset * 460) % cityStep + cityStep) % cityStep;
    for (let i = -2; i < width / cityStep + 3; i++) {
      const seed = Math.abs(Math.sin((i + Math.floor(skyOffset * 5.2)) * 12.9898));
      if (seed < 0.36) continue;
      const bw = 20 + seed * 36;
      const bh = 28 + Math.pow(seed, 2) * 112;
      const bx = i * cityStep - cityShift;
      ctx.fillRect(bx, horizonY - bh + 2, bw, bh + 6);
      if (bh > 80) {
        ctx.fillStyle = seed > 0.7 ? PALETTE.amber : PALETTE.cyan;
        ctx.globalAlpha = 0.45 + 0.35 * Math.sin(time * 3 + i);
        ctx.fillRect(bx + bw * 0.45, horizonY - bh - 3, 3, 3);
        ctx.globalAlpha = 1;
        ctx.fillStyle = PALETTE.citySilhouette;
      }
    }

    // Atmospheric lower chasm mist beneath the elevated highway
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    groundGrad.addColorStop(0, '#132438');
    groundGrad.addColorStop(0.28, '#0c1522');
    groundGrad.addColorStop(1, '#060a10');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);
  }

  drawSegment(ctx, width, seg, time, n, roadPulse = 0, speedRatio = 0.6) {
    const x1 = seg.p1.screen.x;
    const y1 = seg.p1.screen.y;
    const w1 = seg.p1.screen.w;
    const x2 = seg.p2.screen.x;
    const y2 = seg.p2.screen.y;
    const w2 = seg.p2.screen.w;

    // Ground canyon band with subtle horizontal grid sheen for vertical speed sensation
    ctx.fillStyle = seg.color.ground;
    ctx.fillRect(0, y2, width, y1 - y2 + 1);
    if (seg.index % 6 === 0 && n < 120) {
      ctx.fillStyle = 'rgba(42, 232, 255, 0.045)';
      ctx.fillRect(0, y2, width, Math.max(1, (y1 - y2) * 0.3));
    }

    // Structural Highway Side Deck Girder / Apron
    const d1 = w1 * 0.14;
    const d2 = w2 * 0.14;
    drawQuad(ctx, x1 - w1 - d1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - d2, y2, '#101824');
    drawQuad(ctx, x1 + w1, y1, x1 + w1 + d1, y1, x2 + w2 + d2, y2, x2 + w2, y2, '#101824');

    // Continuous Illuminated Edge Neon Rails (width & glow synchronized with vehicle velocity!)
    const railBoost = 1 + Math.min(0.65, speedRatio * 0.42);
    const rail1 = Math.max(2, w1 * 0.038 * railBoost);
    const rail2 = Math.max(2, w2 * 0.038 * railBoost);
    const leftRailCol =
      seg.route && seg.route.hazardSide === -1
        ? seg.isLight
          ? PALETTE.crimson
          : '#5a1120'
        : seg.isLight
        ? PALETTE.neonRailLeft
        : '#996414';
    const rightRailCol =
      seg.route && seg.route.hazardSide === 1
        ? seg.isLight
          ? PALETTE.crimson
          : '#5a1120'
        : seg.isLight
        ? PALETTE.neonRailRight
        : '#117488';

    drawQuad(ctx, x1 - w1 - rail1, y1, x1 - w1 + rail1 * 0.3, y1, x2 - w2 + rail2 * 0.3, y2, x2 - w2 - rail2, y2, leftRailCol);
    drawQuad(ctx, x1 + w1 - rail1 * 0.3, y1, x1 + w1 + rail1, y1, x2 + w2 + rail2, y2, x2 + w2 - rail2 * 0.3, y2, rightRailCol);

    // Main Composite Highway Deck Surface
    drawQuad(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, seg.color.road);

    // Subtle Wet/Metallic Asphalt Edge Reflections echoing the neon rails
    ctx.save();
    ctx.globalAlpha = 0.09;
    drawQuad(ctx, x1 - w1, y1, x1 - w1 * 0.68, y1, x2 - w2 * 0.68, y2, x2 - w2, y2, PALETTE.amber);
    drawQuad(ctx, x1 + w1 * 0.68, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 * 0.68, y2, PALETTE.cyan);
    ctx.restore();

    // Animated traveling energy wave synchronized with actual vehicle velocity!
    const wave = Math.sin(seg.index * 0.32 - roadPulse);
    if (wave > 0.78) {
      ctx.save();
      ctx.globalAlpha = (wave - 0.78) * (0.32 + Math.min(0.32, speedRatio * 0.24));
      drawQuad(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, '#2ae8ff');
      ctx.restore();
    }

    // Variable Lane Count Neon Dividers (3, 4, or 5 lanes!)
    if (!seg.route || !seg.route.isBranch) {
      const lanes = seg.laneCount || GAME_CONFIG.lanes;
      const lw1 = Math.max(1.2, w1 * 0.013);
      const lw2 = Math.max(1.2, w2 * 0.013);
      for (let l = 1; l < lanes; l++) {
        const laneNorm = -1 + (2 * l) / lanes;
        const lx1 = x1 + w1 * laneNorm;
        const lx2 = x2 + w2 * laneNorm;
        drawQuad(ctx, lx1 - lw1, y1, lx1 + lw1, y1, lx2 + lw2, y2, lx2 - lw2, y2, seg.color.lane);
      }
    }

    // Painted Approach Arrows ahead of a Branching Split!
    if (seg.splitWarning && seg.index % 4 === 0) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 16 - seg.index);
      ctx.save();
      ctx.globalAlpha = pulse;
      // Left amber divergence arrow
      drawQuad(
        ctx,
        x1 - w1 * 0.26,
        y1,
        x1 - w1 * 0.08,
        y1,
        x2 - w2 * 0.44,
        y2,
        x2 - w2 * 0.62,
        y2,
        PALETTE.amber
      );
      // Right cyan divergence arrow
      drawQuad(
        ctx,
        x1 + w1 * 0.08,
        y1,
        x1 + w1 * 0.26,
        y1,
        x2 + w2 * 0.62,
        y2,
        x2 + w2 * 0.44,
        y2,
        PALETTE.cyan
      );
      ctx.restore();
    }

    // Start / Finish Checkered Line
    if (seg.isStartFinish) {
      const cols = 14;
      for (let c = 0; c < cols; c++) {
        const tA = -1 + (2 * c) / cols;
        const tB = -1 + (2 * (c + 1)) / cols;
        const isWhite = (c + seg.index) % 2 === 0;
        drawQuad(
          ctx,
          x1 + w1 * tA,
          y1,
          x1 + w1 * tB,
          y1,
          x2 + w2 * tB,
          y2,
          x2 + w2 * tA,
          y2,
          isWhite ? '#eef5fc' : '#11161f'
        );
      }
    }

    // Illuminated Checkpoint Deck Strip
    if (seg.checkpoint) {
      drawQuad(
        ctx,
        x1 - w1,
        y1,
        x1 + w1,
        y1,
        x2 + w2,
        y2,
        x2 - w2,
        y2,
        seg.checkpoint.color
      );
    }

    // --- ENERGY ROUTES: Single Side/Center OR Dual-Branch Split! ---
    if (seg.route) {
      const pulse = 0.55 + 0.45 * Math.sin(seg.index * 0.65 - time * 14);
      if (seg.route.isBranch) {
        // Left Branch: High-Risk AMBER OVERCHARGE Deck
        const L = seg.route.left;
        const R = seg.route.right;
        ctx.save();
        ctx.globalAlpha = 0.26 + pulse * 0.22;
        drawQuad(ctx, x1 + w1 * L.xMin, y1, x1 + w1 * L.xMax, y1, x2 + w2 * L.xMax, y2, x2 + w2 * L.xMin, y2, L.color);
        ctx.globalAlpha = 0.24 + pulse * 0.2;
        drawQuad(ctx, x1 + w1 * R.xMin, y1, x1 + w1 * R.xMax, y1, x2 + w2 * R.xMax, y2, x2 + w2 * R.xMin, y2, R.color);

        // Inner energized core chevrons for each branch
        const drawCore = (b) => {
          const mid = (b.xMin + b.xMax) * 0.5;
          const half = (b.xMax - b.xMin) * 0.14;
          ctx.globalAlpha = (seg.index % 3 === 0 ? 0.92 : 0.32) * (0.65 + pulse * 0.35);
          drawQuad(
            ctx,
            x1 + w1 * (mid - half),
            y1,
            x1 + w1 * (mid + half),
            y1,
            x2 + w2 * (mid + half),
            y2,
            x2 + w2 * (mid - half),
            y2,
            b.coreColor
          );
        };
        drawCore(L);
        drawCore(R);
        ctx.restore();

        // Dark Armored Hazard Median Divider separating the two branches!
        const mh = seg.route.medianHalfWidth;
        drawQuad(ctx, x1 - w1 * mh, y1, x1 + w1 * mh, y1, x2 + w2 * mh, y2, x2 - w2 * mh, y2, '#100c14');
        const stripeCol = seg.isLight ? PALETTE.crimson : '#4f0f1e';
        const sw = mh * 0.32;
        drawQuad(ctx, x1 - w1 * sw, y1, x1 + w1 * sw, y1, x2 + w2 * sw, y2, x2 - w2 * sw, y2, stripeCol);
      } else {
        // Side Conduit or Center Plasma Chute
        const rt = seg.route;
        const rx1a = x1 + w1 * rt.xMin;
        const rx1b = x1 + w1 * rt.xMax;
        const rx2a = x2 + w2 * rt.xMin;
        const rx2b = x2 + w2 * rt.xMax;

        ctx.save();
        ctx.globalAlpha = 0.28 + pulse * 0.24;
        drawQuad(ctx, rx1a, y1, rx1b, y1, rx2b, y2, rx2a, y2, rt.color);

        const coreMid = (rt.xMin + rt.xMax) * 0.5;
        const coreHalf = (rt.xMax - rt.xMin) * 0.14;
        ctx.globalAlpha = (seg.index % 3 === 0 ? 0.92 : 0.35) * (0.65 + pulse * 0.35);
        drawQuad(
          ctx,
          x1 + w1 * (coreMid - coreHalf),
          y1,
          x1 + w1 * (coreMid + coreHalf),
          y1,
          x2 + w2 * (coreMid + coreHalf),
          y2,
          x2 + w2 * (coreMid - coreHalf),
          y2,
          rt.coreColor
        );

        const edgeW1 = Math.max(1.5, w1 * 0.02);
        const edgeW2 = Math.max(1.5, w2 * 0.02);
        ctx.globalAlpha = 0.92;
        drawQuad(ctx, rx1a - edgeW1, y1, rx1a + edgeW1, y1, rx2a + edgeW2, y2, rx2a - edgeW2, y2, rt.color);
        drawQuad(ctx, rx1b - edgeW1, y1, rx1b + edgeW1, y1, rx2b + edgeW2, y2, rx2b - edgeW2, y2, rt.color);
        ctx.restore();
      }
    }

    // Phase 14: Overheating Molten Road Surface Hazard Zones
    if (seg.overheat) {
      const oh = seg.overheat;
      const hx1a = x1 + w1 * oh.xMin;
      const hx1b = x1 + w1 * oh.xMax;
      const hx2a = x2 + w2 * oh.xMin;
      const hx2b = x2 + w2 * oh.xMax;
      const shimmer = 0.52 + 0.32 * Math.sin(time * 18 + seg.index * 0.7);
      ctx.save();
      ctx.globalAlpha = shimmer;
      drawQuad(ctx, hx1a, y1, hx1b, y1, hx2b, y2, hx2a, y2, '#ff4d1a');
      // White-hot slag fissures pulsing across molten deck
      if (seg.index % 3 === 0) {
        ctx.globalAlpha = shimmer * 0.85;
        drawQuad(ctx, hx1a, y1, hx1b, y1, hx2b, y2, hx2a, y2, '#ffd052');
      }
      ctx.restore();
    }

    // Phase 10: Collapsing Road Deck Panels (solid -> fracture warning -> open chasm gap!)
    if (seg.collapsing) {
      const c = seg.collapsing;
      const cx1a = x1 + w1 * c.xMin;
      const cx1b = x1 + w1 * c.xMax;
      const cx2a = x2 + w2 * c.xMin;
      const cx2b = x2 + w2 * c.xMax;
      if (c.collapsed) {
        // Dark gaping chasm revealing industrial void below
        drawQuad(ctx, cx1a, y1, cx1b, y1, cx2b, y2, cx2a, y2, '#04060b');
        ctx.save();
        ctx.globalAlpha = 0.65;
        ctx.strokeStyle = PALETTE.crimson;
        ctx.lineWidth = Math.max(1.5, w1 * 0.018);
        ctx.beginPath();
        ctx.moveTo(cx1a, y1);
        ctx.lineTo(cx2a, y2);
        ctx.moveTo(cx1b, y1);
        ctx.lineTo(cx2b, y2);
        ctx.stroke();
        ctx.restore();
      } else if (c.warning) {
        const blink = 0.45 + 0.45 * Math.sin(time * 28);
        ctx.save();
        ctx.globalAlpha = blink;
        drawQuad(ctx, cx1a, y1, cx1b, y1, cx2b, y2, cx2a, y2, PALETTE.crimson);
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = 0.25;
        drawQuad(ctx, cx1a, y1, cx1b, y1, cx2b, y2, cx2a, y2, '#ffae2b');
        ctx.restore();
      }
    }

    // Payoff BOOST PADS
    const drawPad = (pad) => {
      if (!pad) return;
      const flash = 0.72 + 0.28 * Math.sin(time * 24 - seg.index * 1.4);
      const px1a = x1 + w1 * pad.xMin;
      const px1b = x1 + w1 * pad.xMax;
      const px2a = x2 + w2 * pad.xMin;
      const px2b = x2 + w2 * pad.xMax;
      ctx.save();
      ctx.globalAlpha = flash;
      drawQuad(ctx, px1a, y1, px1b, y1, px2b, y2, px2a, y2, pad.color);
      const mid = (pad.xMin + pad.xMax) * 0.5;
      drawQuad(
        ctx,
        x1 + w1 * (mid - 0.05),
        y1,
        x1 + w1 * (mid + 0.05),
        y1,
        x2 + w2 * (pad.xMax - 0.02),
        y2,
        x2 + w2 * (pad.xMin + 0.02),
        y2,
        '#ffffff'
      );
      ctx.restore();
    };
    drawPad(seg.boostPad);
    drawPad(seg.boostPad2);

    // Distance atmospheric fog
    if (n > 75) {
      const fogAlpha = Math.max(0, Math.min(0.86, 1 - seg.fog));
      ctx.fillStyle = `rgba(18, 32, 48, ${fogAlpha.toFixed(3)})`;
      ctx.fillRect(0, y2, width, y1 - y2 + 1);
    }
  }

  drawTrackSprite(ctx, sp, x, y, scale, clipY, time, fog) {
    const w = sp.width * scale * this.width * 0.5;
    const h = sp.height * scale * this.width * 0.5;
    if (w < 2 || y - h >= clipY) return;
    const drawBottom = Math.min(y, clipY);
    const drawTop = y - h;
    const actualH = drawBottom - drawTop;
    if (actualH <= 0) return;

    ctx.save();
    ctx.globalAlpha = Math.max(0.2, Math.min(1, fog * 1.15));

    if (sp.type === 'moving_barrier') {
      // Sweeping drone-mounted crimson/amber barrier wall
      ctx.fillStyle = '#18131d';
      ctx.fillRect(x - w * 0.5, drawTop + actualH * 0.14, w, actualH * 0.72);
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = Math.max(1.5, w * 0.04);
      ctx.strokeRect(x - w * 0.48, drawTop + actualH * 0.14, w * 0.96, actualH * 0.72);
      ctx.fillStyle = PALETTE.crimson;
      ctx.fillRect(x - w * 0.42, drawTop + actualH * 0.36, w * 0.84, Math.max(3, actualH * 0.22));
      // Flashing top warning pods
      ctx.fillStyle = Math.sin(time * 24) > 0 ? PALETTE.amberHot : PALETTE.crimson;
      ctx.fillRect(x - w * 0.46, drawTop + actualH * 0.04, w * 0.22, Math.max(2, actualH * 0.1));
      ctx.fillRect(x + w * 0.24, drawTop + actualH * 0.04, w * 0.22, Math.max(2, actualH * 0.1));
    } else if (sp.type === 'crossing_drone') {
      // Autonomous perpendicular traffic shuttle crossing lanes
      const dir = sp.dir || 1;
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(x - w * 0.5, drawTop + actualH * 0.25, w, actualH * 0.62);
      ctx.fillStyle = '#ff991f';
      ctx.fillRect(x - w * 0.44, drawTop + actualH * 0.34, w * 0.88, Math.max(2, actualH * 0.14));
      // Leading headlights on travel edge
      ctx.fillStyle = '#fff5c2';
      const leadX = dir > 0 ? x + w * 0.42 : x - w * 0.5;
      ctx.fillRect(leadX, drawTop + actualH * 0.52, w * 0.1, Math.max(2, actualH * 0.24));
    } else if (sp.type === 'rotating_hazard') {
      // Spinning twin-blade plasma turbine hazard!
      const cy = drawTop + actualH * 0.5;
      const radius = Math.min(w, h) * 0.56;
      ctx.translate(x, cy);
      ctx.rotate(sp.angle || time * 2.5);
      // Sweeping crimson laser blades
      ctx.fillStyle = PALETTE.crimson;
      ctx.shadowColor = PALETTE.crimson;
      ctx.shadowBlur = 16;
      ctx.fillRect(-radius, -Math.max(3, radius * 0.12), radius * 2, Math.max(6, radius * 0.24));
      ctx.fillRect(-Math.max(3, radius * 0.12), -radius, Math.max(6, radius * 0.24), radius * 2);
      // Central titanium core
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#182230';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, radius * 0.26), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.cyan;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, radius * 0.12), 0, Math.PI * 2);
      ctx.fill();
    } else if (sp.type === 'unstable_mine') {
      // Erratic pulsing hovering arc mine
      const cy = drawTop + actualH * 0.48;
      const r = Math.max(4, Math.min(w, h) * 0.42);
      const pulse = 0.72 + 0.28 * Math.sin(time * 26 + (sp.phase || 0));
      ctx.fillStyle = PALETTE.crimson;
      ctx.globalAlpha *= pulse;
      ctx.shadowColor = PALETTE.crimson;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff0b3';
      ctx.beginPath();
      ctx.arc(x, cy, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else if (sp.type === 'lane_hazard') {
      // Narrow dangerous energy lane barrier gate — pulsing crimson plasma slats!
      const flicker = 0.72 + 0.28 * Math.sin(time * 32 + x * 0.1);
      ctx.fillStyle = '#1b1019';
      ctx.fillRect(x - w * 0.5, drawTop, w * 0.16, actualH);
      ctx.fillRect(x + w * 0.34, drawTop, w * 0.16, actualH);
      ctx.fillStyle = PALETTE.crimson;
      ctx.globalAlpha *= flicker;
      ctx.fillRect(x - w * 0.34, drawTop + actualH * 0.16, w * 0.68, Math.max(3, actualH * 0.16));
      ctx.fillRect(x - w * 0.34, drawTop + actualH * 0.48, w * 0.68, Math.max(3, actualH * 0.16));
      ctx.fillStyle = '#fff0f3';
      ctx.fillRect(x - w * 0.34, drawTop + actualH * 0.21, w * 0.68, Math.max(1.5, actualH * 0.05));
    } else if (sp.type === 'barrier_block') {
      // Armored lane blocker obstacle with glowing crimson hazard chevrons
      ctx.fillStyle = '#18131d';
      ctx.fillRect(x - w * 0.5, drawTop, w, actualH);
      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = Math.max(1.5, w * 0.04);
      ctx.strokeRect(x - w * 0.48, drawTop + 2, w * 0.96, actualH - 4);
      ctx.fillStyle = PALETTE.crimson;
      const stripeCount = 3;
      const sw = w / (stripeCount * 2);
      for (let s = 0; s < stripeCount; s++) {
        ctx.fillRect(x - w * 0.42 + s * sw * 2, drawTop + actualH * 0.28, sw, actualH * 0.42);
      }
      ctx.fillStyle = '#ffd6de';
      ctx.fillRect(x - w * 0.45, drawTop, w * 0.9, Math.max(2, h * 0.14));
    } else if (sp.type === 'plasma_post' || sp.type === 'median_pylon') {
      const flicker = 0.72 + 0.28 * Math.sin(time * 28 + x * 0.1);
      ctx.fillStyle = '#1b222e';
      ctx.fillRect(x - w * 0.38, drawTop, w * 0.76, actualH);
      ctx.fillStyle = PALETTE.crimson;
      ctx.globalAlpha *= flicker;
      ctx.fillRect(x - w * 0.22, drawTop + actualH * 0.08, w * 0.44, actualH * 0.82);
      ctx.fillStyle = '#ffd1d9';
      ctx.fillRect(x - w * 0.5, drawTop, w, Math.max(2, h * 0.11));
    } else if (sp.type === 'arc_pylon') {
      ctx.fillStyle = '#18212e';
      ctx.fillRect(x - w * 0.42, drawTop, w * 0.84, actualH);
      ctx.fillStyle = PALETTE.crimson;
      ctx.fillRect(x - w * 0.18, drawTop + actualH * 0.1, w * 0.36, actualH * 0.78);
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillRect(x - w * 0.55, drawTop, w * 1.1, Math.max(2, h * 0.14));
    } else if (sp.type === 'side_tower') {
      ctx.fillStyle = '#111a26';
      ctx.fillRect(x - w * 0.22, drawTop, w * 0.44, actualH);
      // Angled light bar arm projecting toward highway
      const towardCenter = x < this.width / 2 ? 1 : -1;
      ctx.fillStyle = '#1c2a3c';
      ctx.fillRect(x, drawTop + 2, towardCenter * w * 0.55, Math.max(2, h * 0.06));
      ctx.fillStyle = towardCenter > 0 ? PALETTE.amber : PALETTE.cyan;
      ctx.fillRect(x + towardCenter * w * 0.1, drawTop + 2, towardCenter * w * 0.48, Math.max(2, h * 0.08));
    } else if (sp.type === 'cooling_tower') {
      // Hyperbolic industrial cooling tower with glowing amber thermal crown
      ctx.fillStyle = PALETTE.industrialConcrete;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.5, drawBottom);
      ctx.quadraticCurveTo(x - w * 0.22, drawTop + h * 0.52, x - w * 0.32, drawTop);
      ctx.lineTo(x + w * 0.32, drawTop);
      ctx.quadraticCurveTo(x + w * 0.22, drawTop + h * 0.52, x + w * 0.5, drawBottom);
      ctx.closePath();
      ctx.fill();
      // Amber hazard stripe & crown glow
      ctx.fillStyle = PALETTE.amber;
      ctx.fillRect(x - w * 0.31, drawTop + h * 0.08, w * 0.62, Math.max(2, h * 0.035));
      ctx.fillStyle = 'rgba(255, 174, 43, 0.24)';
      ctx.fillRect(x - w * 0.28, drawTop - h * 0.1, w * 0.56, h * 0.1);
    } else if (sp.type === 'gantry_crane') {
      // Steel lattice industrial crane tower
      ctx.fillStyle = PALETTE.industrialSteel;
      ctx.fillRect(x - w * 0.16, drawTop, w * 0.32, actualH);
      const jibDir = x < this.width / 2 ? 1 : -1;
      ctx.fillRect(x, drawTop + h * 0.06, jibDir * w * 0.72, Math.max(3, h * 0.055));
      // Lit beacon tip
      ctx.fillStyle = Math.sin(time * 5 + x) > 0 ? PALETTE.amber : PALETTE.crimson;
      ctx.fillRect(x + jibDir * w * 0.66, drawTop + h * 0.04, Math.max(2, w * 0.08), Math.max(2, h * 0.045));
    } else if (sp.type === 'reactor_silo') {
      // Cylindrical industrial silo with glowing energy ring bands
      ctx.fillStyle = '#1d2838';
      ctx.fillRect(x - w * 0.42, drawTop + h * 0.12, w * 0.84, actualH - h * 0.12);
      ctx.fillStyle = PALETTE.cyan;
      ctx.globalAlpha *= 0.78;
      ctx.fillRect(x - w * 0.44, drawTop + h * 0.28, w * 0.88, Math.max(2, h * 0.045));
      ctx.fillRect(x - w * 0.44, drawTop + h * 0.54, w * 0.88, Math.max(2, h * 0.045));
    } else if (sp.type === 'monolith') {
      ctx.fillStyle = '#0c1522';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.5, drawBottom);
      ctx.lineTo(x - w * 0.24, drawTop);
      ctx.lineTo(x + w * 0.38, drawTop + h * 0.08);
      ctx.lineTo(x + w * 0.5, drawBottom);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  drawGantry(ctx, seg, clipY, time) {
    const x = seg.p1.screen.x;
    const y = seg.p1.screen.y;
    const w = seg.p1.screen.w;
    if (w < 20 || y >= clipY) return;

    const isCheckpoint = seg.gantry.type === 'checkpoint';
    const isStart = seg.gantry.type === 'start';
    const pillarW = Math.max(4, w * (isCheckpoint ? 0.12 : 0.09));
    const beamH = Math.max(7, w * (isCheckpoint ? 0.16 : 0.11));
    const topY = y - w * (isCheckpoint ? 0.86 : 0.78);
    const accent = seg.gantry.color || PALETTE.cyan;

    ctx.save();
    ctx.globalAlpha = Math.max(0.28, Math.min(1, seg.fog * 1.15));

    // Translucent holographic light curtain on illuminated checkpoints!
    if (isCheckpoint || isStart) {
      const curtainAlpha = (0.14 + 0.08 * Math.sin(time * 12)) * Math.min(1, seg.fog);
      const grad = ctx.createLinearGradient(x, topY + beamH, x, Math.min(y, clipY));
      grad.addColorStop(0, accent);
      grad.addColorStop(1, 'rgba(42, 232, 255, 0)');
      ctx.save();
      ctx.globalAlpha = curtainAlpha;
      ctx.fillStyle = grad;
      ctx.fillRect(x - w, topY + beamH, w * 2, Math.min(y, clipY) - (topY + beamH));
      ctx.restore();
    }

    // Structural pillars
    ctx.fillStyle = '#0f1724';
    ctx.fillRect(x - w - pillarW, topY, pillarW, Math.min(y, clipY) - topY);
    ctx.fillRect(x + w, topY, pillarW, Math.min(y, clipY) - topY);

    // Vertical illuminated strip inside checkpoint pillars
    if (isCheckpoint || isStart) {
      ctx.fillStyle = accent;
      ctx.fillRect(x - w - pillarW * 0.55, topY + beamH, Math.max(2, pillarW * 0.25), Math.min(y, clipY) - topY - beamH);
      ctx.fillRect(x + w + pillarW * 0.3, topY + beamH, Math.max(2, pillarW * 0.25), Math.min(y, clipY) - topY - beamH);
    }

    // Overhead span beam
    ctx.fillStyle = '#111a28';
    ctx.fillRect(x - w - pillarW, topY, (w + pillarW) * 2, beamH);

    // Glowing neon trim strip
    ctx.fillStyle = accent;
    ctx.globalAlpha *= 0.85 + 0.15 * Math.sin(time * 10);
    ctx.fillRect(x - w, topY + beamH - Math.max(2, beamH * 0.24), w * 2, Math.max(2, beamH * 0.24));

    if (seg.gantry.label && w > 95) {
      ctx.font = `900 ${Math.max(9, Math.floor(w * 0.072))}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isCheckpoint ? '#ffffff' : accent;
      ctx.fillText(seg.gantry.label, x, topY + beamH * 0.44);
    }
    ctx.restore();
  }

  drawExhaustRings(ctx, cx, cy, w, rings) {
    for (const r of rings) {
      const t = r.age / r.maxAge;
      const alpha = (1 - t) * (r.strong ? 0.62 : 0.36);
      const rx = w * (0.24 + t * (r.strong ? 0.72 : 0.44));
      const ry = w * (0.07 + t * (r.strong ? 0.22 : 0.14));
      const y = cy + t * (r.strong ? 56 : 32);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.strong ? 3.5 * (1 - t * 0.5) : 2.0 * (1 - t * 0.4);
      ctx.beginPath();
      ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Phase 3: Aggressive Engineered Futuristic Player Vehicle
  // Features: 4 animated mag-wheels (tread spin + front steering articulation),
  // twin exposed glowing energy chambers (diegetic live ARC charge level),
  // active rear aero wing, triple shock-diamond thrusters & underbody glow.
  drawPlayerVehicle(ctx, cx, cy, w, opts) {
    const h = w * 0.4;
    const tilt = opts.steer * 0.22;
    const arcNorm = Math.max(0, Math.min(1, opts.arc / 100));
    const energyCol = opts.boosting
      ? PALETTE.cyanHot
      : opts.inConduit
      ? PALETTE.amberHot
      : opts.arc >= GAME_CONFIG.arcBoostMin
      ? PALETTE.cyan
      : PALETTE.amber;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // 1. Dynamic Underbody Neon Ground Glow & Ground Contact Shadow
    const underGlow = ctx.createRadialGradient(0, h * 0.32, 6, 0, h * 0.36, w * 0.58);
    if (opts.shocked) {
      underGlow.addColorStop(0, 'rgba(255, 56, 85, 0.72)');
      underGlow.addColorStop(1, 'rgba(255, 56, 85, 0)');
    } else if (opts.boosting) {
      underGlow.addColorStop(0, 'rgba(42, 232, 255, 0.72)');
      underGlow.addColorStop(1, 'rgba(42, 232, 255, 0)');
    } else if (opts.inConduit) {
      underGlow.addColorStop(0, 'rgba(255, 174, 43, 0.65)');
      underGlow.addColorStop(1, 'rgba(255, 174, 43, 0)');
    } else {
      underGlow.addColorStop(0, 'rgba(42, 232, 255, 0.28)');
      underGlow.addColorStop(1, 'rgba(42, 232, 255, 0)');
    }
    ctx.fillStyle = underGlow;
    ctx.beginPath();
    ctx.ellipse(0, h * 0.4, w * 0.58, h * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.beginPath();
    ctx.ellipse(0, h * 0.34, w * 0.48, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Wingtip & Tire Slip Energy Trails under hard accel / boost
    if (opts.boosting || (opts.accelerating && opts.speedRatio > 0.65)) {
      ctx.save();
      const trailLen = opts.boosting ? h * 1.45 : h * 0.68;
      const trailCol = opts.trailColor || (opts.boosting ? PALETTE.cyan : opts.inConduit ? PALETTE.amber : opts.secondary);
      for (const sx of [-0.46, 0.46]) {
        const g = ctx.createLinearGradient(w * sx, h * 0.04, w * sx, h * 0.04 + trailLen);
        g.addColorStop(0, trailCol);
        g.addColorStop(1, 'rgba(42, 232, 255, 0)');
        ctx.strokeStyle = g;
        ctx.globalAlpha = opts.boosting ? 0.65 : 0.32;
        ctx.lineWidth = opts.boosting ? 4.5 : 2.2;
        ctx.beginPath();
        ctx.moveTo(w * sx, h * 0.02);
        ctx.lineTo(w * sx * 1.12, h * 0.02 + trailLen);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Articulated Front Steering Wheels (peeking out of forward aero fenders)
    const drawWheel = (wx, wy, ww, wh, steerAmt, isRear) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(steerAmt);
      // Armored tire carcass
      ctx.fillStyle = '#0d1219';
      ctx.strokeStyle = '#2b394d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-ww / 2, -wh / 2, ww, wh, Math.min(ww, wh) * 0.24);
      ctx.fill();
      ctx.stroke();

      // Animated high-speed scrolling tread ribs!
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-ww / 2 + 1, -wh / 2 + 1, ww - 2, wh - 2, Math.min(ww, wh) * 0.2);
      ctx.clip();
      const ribSpacing = Math.max(5, wh * 0.26);
      const scroll = ((opts.wheelPhase * 12) % ribSpacing + ribSpacing) % ribSpacing;
      ctx.fillStyle = 'rgba(130, 165, 200, 0.28)';
      for (let ry = -wh / 2 - ribSpacing + scroll; ry < wh / 2 + ribSpacing; ry += ribSpacing) {
        ctx.fillRect(-ww / 2 + 2, ry, ww - 4, Math.max(2, ribSpacing * 0.36));
      }
      ctx.restore();

      // Glowing magnetic rim energy strip along inner wheel edge
      const rimCol = opts.boosting ? PALETTE.cyanHot : opts.inConduit ? PALETTE.amber : isRear ? opts.secondary : 'rgba(160,210,255,0.45)';
      ctx.fillStyle = rimCol;
      ctx.globalAlpha = opts.boosting || opts.inConduit ? 0.95 : 0.6;
      const sideEdge = wx < 0 ? ww / 2 - 3 : -ww / 2 + 1;
      ctx.fillRect(sideEdge, -wh * 0.38, 2.5, wh * 0.76);
      ctx.restore();
    };

    const frontTurn = opts.steer * 0.26;
    drawWheel(-w * 0.37, -h * 0.25, w * 0.11, h * 0.32, frontTurn, false);
    drawWheel(w * 0.37, -h * 0.25, w * 0.11, h * 0.32, frontTurn, false);

    // 4. Massive Wide Rear Drive Wheels
    drawWheel(-w * 0.44, h * 0.1, w * 0.155, h * 0.42, opts.steer * 0.05, true);
    drawWheel(w * 0.44, h * 0.1, w * 0.155, h * 0.42, opts.steer * 0.05, true);

    // 5. Lower Rear Diffuser & Triple Plasma Exhaust Afterburners
    const accelFactor = opts.boosting ? 1.85 : opts.accelerating ? 1.18 : 0.55;
    const flicker = 0.85 + Math.random() * 0.32;
    const drawPlume = (ex, ey, fw, fh, coreCol) => {
      const grad = ctx.createRadialGradient(ex, ey + fh * 0.12, 2, ex, ey + fh * 0.22, fh);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, coreCol);
      grad.addColorStop(1, 'rgba(42,232,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(ex, ey + fh * 0.25, fw, fh * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Crisp shock-diamond inner cone on hard accel/boost
      if (opts.boosting || opts.accelerating) {
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.beginPath();
        ctx.moveTo(ex - fw * 0.45, ey);
        ctx.lineTo(ex + fw * 0.45, ey);
        ctx.lineTo(ex, ey + fh * (opts.boosting ? 0.62 : 0.38));
        ctx.closePath();
        ctx.fill();
      }
    };
    drawPlume(-w * 0.22, h * 0.18, w * 0.085, h * 0.68 * accelFactor * flicker, opts.exhaust);
    drawPlume(w * 0.22, h * 0.18, w * 0.085, h * 0.68 * accelFactor * flicker, opts.exhaust);
    drawPlume(0, h * 0.2, w * 0.072, h * 0.58 * accelFactor * flicker, energyCol);

    // 6. Sculpted Aggressive Chassis Under-Tray & Side Intake Pods
    ctx.fillStyle = opts.accent;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.82); // razor nose splitter
    ctx.lineTo(w * 0.19, -h * 0.56);
    ctx.lineTo(w * 0.43, -h * 0.22); // sharp front fender blade
    ctx.lineTo(w * 0.38, h * 0.14);
    ctx.lineTo(w * 0.26, h * 0.26);
    ctx.lineTo(-w * 0.26, h * 0.26);
    ctx.lineTo(-w * 0.38, h * 0.14);
    ctx.lineTo(-w * 0.43, -h * 0.22);
    ctx.lineTo(-w * 0.19, -h * 0.56);
    ctx.closePath();
    ctx.fill();

    // 7. Armored Primary Fuselage Panels
    ctx.fillStyle = opts.shocked ? PALETTE.crimson : opts.primary;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.78);
    ctx.lineTo(w * 0.16, -h * 0.44);
    ctx.lineTo(w * 0.34, -h * 0.12);
    ctx.lineTo(w * 0.28, h * 0.18);
    ctx.lineTo(0, h * 0.24);
    ctx.lineTo(-w * 0.28, h * 0.18);
    ctx.lineTo(-w * 0.34, -h * 0.12);
    ctx.lineTo(-w * 0.16, -h * 0.44);
    ctx.closePath();
    ctx.fill();

    // Aggressive secondary aero livery slashes
    ctx.fillStyle = opts.secondary;
    ctx.beginPath();
    ctx.moveTo(-w * 0.32, -h * 0.08);
    ctx.lineTo(-w * 0.14, -h * 0.42);
    ctx.lineTo(-w * 0.09, -h * 0.38);
    ctx.lineTo(-w * 0.24, h * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.32, -h * 0.08);
    ctx.lineTo(w * 0.14, -h * 0.42);
    ctx.lineTo(w * 0.09, -h * 0.38);
    ctx.lineTo(w * 0.24, h * 0.14);
    ctx.closePath();
    ctx.fill();

    // 8. Low-Slung Smoked Cockpit Canopy
    ctx.fillStyle = '#070e18';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.62);
    ctx.lineTo(w * 0.1, -h * 0.18);
    ctx.lineTo(0, -h * 0.02);
    ctx.lineTo(-w * 0.1, -h * 0.18);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = opts.inConduit ? PALETTE.amberHot : opts.secondary;
    ctx.lineWidth = Math.max(1.4, w * 0.01);
    ctx.beginPath();
    ctx.moveTo(-w * 0.085, -h * 0.2);
    ctx.lineTo(0, -h * 0.56);
    ctx.lineTo(w * 0.085, -h * 0.2);
    ctx.stroke();

    // 9. TWIN EXPOSED GLOWING ENERGY CHAMBERS (Diegetic Live ARC Charge Level!)
    const drawEnergyChamber = (side) => {
      const cxTube = side * w * 0.185;
      const topY = -h * 0.14;
      const tubeW = w * 0.072;
      const tubeH = h * 0.31;

      // Recessed dark titanium glass housing
      ctx.fillStyle = '#090f18';
      ctx.strokeStyle = '#33465d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cxTube - tubeW / 2, topY, tubeW, tubeH, 4);
      ctx.fill();
      ctx.stroke();

      // Glowing live plasma fill rising with state.arc (0..100%) — styled by chamberStyle!
      const chamberCol =
        opts.chamberStyle === 'hex_core'
          ? '#ffe066'
          : opts.chamberStyle === 'plasma_rail'
          ? '#ff5ea8'
          : energyCol;
      const fillH = Math.max(tubeH * 0.12, tubeH * arcNorm);
      const fillY = topY + tubeH - fillH;
      ctx.save();
      ctx.shadowColor = chamberCol;
      ctx.shadowBlur = opts.boosting || opts.inConduit ? 18 : 10;
      ctx.fillStyle = chamberCol;
      if (opts.chamberStyle === 'hex_core') {
        // Hexagonal reactor cells stacked vertically
        ctx.beginPath();
        ctx.roundRect(cxTube - tubeW * 0.42, fillY + 1, tubeW * 0.84, fillH - 2, 1);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(cxTube - tubeW * 0.36, fillY + 1, tubeW * 0.72, fillH - 2, 2);
        ctx.fill();
      }

      // Hot inner plasma core pulse
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(opts.time * 24 + side);
      ctx.fillRect(cxTube - tubeW * 0.12, fillY + 2, tubeW * 0.24, Math.max(2, fillH - 4));
      ctx.restore();

      // Containment cage rings across glass chamber
      ctx.fillStyle = '#1b2636';
      ctx.fillRect(cxTube - tubeW * 0.56, topY + tubeH * 0.32, tubeW * 1.12, 2.5);
      ctx.fillRect(cxTube - tubeW * 0.56, topY + tubeH * 0.66, tubeW * 1.12, 2.5);
    };
    drawEnergyChamber(-1);
    drawEnergyChamber(1);

    // Central spine reactor core
    ctx.save();
    ctx.shadowColor = energyCol;
    ctx.shadowBlur = opts.boosting ? 20 : 12;
    ctx.fillStyle = energyCol;
    ctx.beginPath();
    ctx.ellipse(0, h * 0.04, w * 0.04, h * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, h * 0.04, w * 0.018, h * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 10. High-Downforce Active Rear Aero Wing (tilts with steering & flares on brake!)
    const wingY = h * 0.01 - (opts.pitch || 0) * 4;
    ctx.fillStyle = '#111824';
    ctx.beginPath();
    ctx.moveTo(-w * 0.44, wingY - h * 0.12);
    ctx.lineTo(w * 0.44, wingY - h * 0.12);
    ctx.lineTo(w * 0.41, wingY - h * 0.01);
    ctx.lineTo(-w * 0.41, wingY - h * 0.01);
    ctx.closePath();
    ctx.fill();

    // Wing LED brake / overdrive strip
    ctx.fillStyle = opts.braking
      ? PALETTE.crimson
      : opts.boosting
      ? PALETTE.cyanHot
      : opts.inConduit
      ? PALETTE.amberHot
      : opts.secondary;
    ctx.fillRect(-w * 0.41, wingY - h * 0.04, w * 0.82, Math.max(2, h * 0.032));

    // Twin vertical wing endplates
    ctx.fillStyle = opts.accent;
    ctx.fillRect(-w * 0.45, wingY - h * 0.18, w * 0.035, h * 0.24);
    ctx.fillRect(w * 0.415, wingY - h * 0.18, w * 0.035, h * 0.24);

    // 11. Rear Diffuser Thruster Nozzles
    ctx.fillStyle = '#121822';
    ctx.fillRect(-w * 0.29, h * 0.16, w * 0.14, h * 0.12);
    ctx.fillRect(w * 0.15, h * 0.16, w * 0.14, h * 0.12);
    ctx.fillStyle = opts.boosting ? PALETTE.cyanHot : opts.exhaust;
    ctx.fillRect(-w * 0.26, h * 0.19, w * 0.08, h * 0.06);
    ctx.fillRect(w * 0.18, h * 0.19, w * 0.08, h * 0.06);

    ctx.restore();
  }

  drawHovercraft(ctx, cx, cy, w, opts) {
    const h = w * 0.36;
    const tilt = opts.steer * (opts.isPlayer ? 0.24 : 0.14);
    const y = cy + (opts.bob || 0);

    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(tilt);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, h * 0.56, w * 0.44, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    const flameLen = (opts.boosting ? 1.65 : opts.inConduit ? 1.25 : 0.78) * (0.85 + Math.random() * 0.3);
    for (const side of [-0.24, 0.24]) {
      const ex = w * side;
      const ey = h * 0.12;
      const fw = w * (opts.boosting ? 0.13 : 0.09);
      const fh = h * flameLen;
      const grad = ctx.createRadialGradient(ex, ey + fh * 0.15, 2, ex, ey + fh * 0.2, fh);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, opts.exhaust);
      grad.addColorStop(1, 'rgba(42,232,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(ex, ey + fh * 0.22, fw, fh * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = opts.accent;
    ctx.beginPath();
    ctx.moveTo(-w * 0.52, h * 0.16);
    ctx.lineTo(-w * 0.26, -h * 0.36);
    ctx.lineTo(w * 0.26, -h * 0.36);
    ctx.lineTo(w * 0.52, h * 0.16);
    ctx.lineTo(w * 0.34, h * 0.24);
    ctx.lineTo(-w * 0.34, h * 0.24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = opts.shocked ? PALETTE.crimson : opts.primary;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.72);
    ctx.lineTo(w * 0.32, -h * 0.08);
    ctx.lineTo(w * 0.48, h * 0.14);
    ctx.lineTo(w * 0.22, h * 0.2);
    ctx.lineTo(-w * 0.22, h * 0.2);
    ctx.lineTo(-w * 0.48, h * 0.14);
    ctx.lineTo(-w * 0.32, -h * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = opts.secondary;
    ctx.beginPath();
    ctx.moveTo(-w * 0.45, h * 0.1);
    ctx.lineTo(-w * 0.18, -h * 0.32);
    ctx.lineTo(-w * 0.1, -h * 0.28);
    ctx.lineTo(-w * 0.31, h * 0.14);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.45, h * 0.1);
    ctx.lineTo(w * 0.18, -h * 0.32);
    ctx.lineTo(w * 0.1, -h * 0.28);
    ctx.lineTo(w * 0.31, h * 0.14);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#091320';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.56);
    ctx.lineTo(w * 0.11, -h * 0.08);
    ctx.lineTo(0, h * 0.02);
    ctx.lineTo(-w * 0.11, -h * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = opts.inConduit ? PALETTE.amberHot : opts.secondary;
    ctx.lineWidth = Math.max(1.2, w * 0.012);
    ctx.beginPath();
    ctx.moveTo(-w * 0.08, -h * 0.14);
    ctx.lineTo(0, -h * 0.48);
    ctx.lineTo(w * 0.08, -h * 0.14);
    ctx.stroke();

    ctx.fillStyle = '#121822';
    ctx.fillRect(-w * 0.32, h * 0.02, w * 0.16, h * 0.19);
    ctx.fillRect(w * 0.16, h * 0.02, w * 0.16, h * 0.19);
    ctx.fillStyle = opts.boosting ? PALETTE.cyanHot : opts.exhaust;
    ctx.fillRect(-w * 0.29, h * 0.06, w * 0.1, h * 0.11);
    ctx.fillRect(w * 0.19, h * 0.06, w * 0.1, h * 0.11);

    ctx.restore();
  }

  drawConduitTether(ctx, px, py, route, time, width) {
    const color = route.color;
    const targetSide = route.hazardSide !== 0 ? route.hazardSide : Math.sin(time * 30) > 0 ? -1 : 1;
    const tx = px + targetSide * Math.min(260, width * 0.24);
    const ty = py + 38;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(px + targetSide * 46, py);
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const lx = px + targetSide * 46 + (tx - (px + targetSide * 46)) * t;
      const ly = py + (ty - py) * t + (Math.random() - 0.5) * 26;
      ctx.lineTo(lx, ly);
    }
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawSpeedLines(ctx, width, height, time, intensity, boostMode) {
    const cx = width * 0.5;
    const cy = height * 0.48;
    const count = boostMode ? 36 : 20;
    ctx.save();
    ctx.strokeStyle = boostMode ? 'rgba(130, 244, 255, 0.52)' : 'rgba(255, 224, 150, 0.28)';
    ctx.lineWidth = boostMode ? 2.1 : 1.4;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.sin(time * 2 + i) * 0.08;
      const rStart = Math.min(width, height) * (0.28 + ((time * 3 + i * 0.37) % 0.25));
      const rEnd = rStart + (boostMode ? 170 : 95) * intensity;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * rStart, cy + Math.sin(angle) * rStart * 0.72);
      ctx.lineTo(cx + Math.cos(angle) * rEnd, cy + Math.sin(angle) * rEnd * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }
}
