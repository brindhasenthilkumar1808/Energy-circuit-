// ENERGY CIRCUIT — Pseudo-3D High-Speed Arcade Renderer
// Industrial Solar-Arc Brutalism visual identity

import { GAME_CONFIG, PALETTE } from './constants.js';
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

    // Dynamic FOV expansion during boost / high speed
    const speedRatio = Math.min(1.4, state.speed / GAME_CONFIG.maxSpeed);
    const fov =
      GAME_CONFIG.fieldOfView +
      speedRatio * 10 +
      (state.boosting ? 11 : 0) +
      (state.padBoostTimer > 0 ? 7 : 0);
    const cameraDepth = 1 / Math.tan(((fov / 2) * Math.PI) / 180);

    // Subtle camera roll into turns & screen shake on shocks
    const roll = Math.max(-0.045, Math.min(0.045, state.steerAngle * 0.032));
    const shakeX = (Math.random() - 0.5) * state.shake * 18;
    const shakeY = (Math.random() - 0.5) * state.shake * 14;

    ctx.save();
    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.rotate(roll);
    ctx.translate(-width / 2, -height / 2);

    // 1. Atmospheric Sky & Solar-Arc Horizon
    const horizonY = height * 0.46 + (state.cameraPitchOffset || 0) * 18;
    this.drawBackdrop(ctx, width, height, horizonY, state.skyOffset, state.time, state.boosting);

    // 2. Project & Draw Road Segments (front to back for clipping, storing list for back-to-front draw)
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    let maxy = height;
    const drawnSegments = [];

    for (let n = 0; n < GAME_CONFIG.drawDistance; n++) {
      const segIdx = (baseSegment.index + n) % track.segments.length;
      const seg = track.segments[segIdx];
      const looped = segIdx < baseSegment.index;
      const camZ = state.position - (looped ? track.totalLength : 0);

      projectPoint(
        seg.p1,
        state.playerX * roadWidth - x,
        playerY + GAME_CONFIG.cameraHeight,
        camZ,
        cameraDepth,
        width,
        height,
        roadWidth
      );
      projectPoint(
        seg.p2,
        state.playerX * roadWidth - x - dx,
        playerY + GAME_CONFIG.cameraHeight,
        camZ,
        cameraDepth,
        width,
        height,
        roadWidth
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

    // Draw road polygons back-to-front
    for (let i = drawnSegments.length - 1; i >= 0; i--) {
      const { seg, n } = drawnSegments[i];
      this.drawSegment(ctx, width, seg, state.time, n);
    }

    // 3. Collect Rivals on Visible Segments
    const rivalsBySeg = new Map();
    for (const r of state.rivals) {
      const rSeg = findSegment(track, r.z);
      if (!rivalsBySeg.has(rSeg.index)) rivalsBySeg.set(rSeg.index, []);
      rivalsBySeg.get(rSeg.index).push(r);
    }

    // 4. Draw Trackside Props, Arc Gantries, Hazard Pylons & Rivals back-to-front
    for (let i = drawnSegments.length - 1; i >= 0; i--) {
      const { seg } = drawnSegments[i];
      const scale = seg.p1.screen.scale;

      // Trackside static sprites
      for (const sp of seg.sprites) {
        const spriteX = seg.p1.screen.x + scale * sp.offset * roadWidth * width * 0.5;
        const spriteY = seg.p1.screen.y;
        this.drawTrackSprite(ctx, sp, spriteX, spriteY, scale, seg.clip, state.time, seg.fog);
      }

      // Rival hovercrafts on this segment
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

      // Overhead Arc Gantry
      if (seg.gantry) {
        this.drawGantry(ctx, seg, seg.clip, state.time);
      }
    }

    // 5. Player Craft (centered low with hover bob, bank, exhaust flare)
    const pScreenX = width * 0.5;
    const pScreenY =
      height * 0.845 +
      Math.sin(state.time * 9) * 2.6 +
      (state.boosting ? -6 : 0) +
      (state.shockTimer > 0 ? Math.sin(state.time * 65) * 4 : 0);
    const pWidth = Math.min(250, Math.max(155, width * 0.165));

    // Active CONDUIT LOCK lightning tether from energized rail to craft!
    if (state.inConduit && state.activeRoute) {
      this.drawConduitTether(ctx, pScreenX, pScreenY - 12, state.activeRoute, state.time, width);
    }

    this.drawHovercraft(ctx, pScreenX, pScreenY, pWidth, {
      primary: state.craft.primary,
      secondary: state.craft.secondary,
      accent: state.craft.accent,
      exhaust: state.boosting ? PALETTE.cyanHot : state.craft.exhaust,
      steer: state.steerAngle,
      drifting: state.drifting,
      boosting: state.boosting || state.padBoostTimer > 0,
      inConduit: state.inConduit,
      shocked: state.shockTimer > 0,
      bob: 0,
      isPlayer: true,
    });

    // 6. Spark / Energy Particles
    this.drawParticles(ctx, state.particles);

    // 7. Radial Speed Lines during Boost / High Velocity
    if (speedRatio > 0.72 || state.boosting || state.padBoostTimer > 0) {
      const intensity = state.boosting
        ? 0.9
        : state.padBoostTimer > 0
        ? 0.72
        : (speedRatio - 0.72) * 1.4;
      this.drawSpeedLines(ctx, width, height, state.time, intensity, state.boosting || state.padBoostTimer > 0);
    }

    ctx.restore();
  }

  drawBackdrop(ctx, width, height, horizonY, skyOffset, time, boosting) {
    // Rich twilight sky gradient (copper-amber glow at horizon)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
    skyGrad.addColorStop(0, PALETTE.skyTop);
    skyGrad.addColorStop(0.55, PALETTE.skyMid);
    skyGrad.addColorStop(0.88, '#2b4052');
    skyGrad.addColorStop(1, boosting ? '#1c6d88' : '#7b4d32');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY + 30);

    // Solar-arc sun disc / industrial horizon halo
    const sunX = width * 0.5 - ((skyOffset * 0.25) % width) * 0.15;
    const sunY = horizonY - 12;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, width * 0.28);
    sunGrad.addColorStop(0, boosting ? 'rgba(130,245,255,0.45)' : 'rgba(255,198,108,0.55)');
    sunGrad.addColorStop(0.35, boosting ? 'rgba(42,232,255,0.16)' : 'rgba(235,120,46,0.22)');
    sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, horizonY + 30);

    // Crisp segmented solar ring (iconic futuristic motorsport motif)
    ctx.save();
    ctx.strokeStyle = boosting ? 'rgba(120,245,255,0.28)' : 'rgba(255,205,125,0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sunX, sunY + 18, Math.min(width, height) * 0.16, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Far parallax ridge
    ctx.fillStyle = PALETTE.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 4);
    const farShift = ((skyOffset * 180) % 480 + 480) % 480;
    for (let x = -480; x <= width + 480; x += 120) {
      const idx = Math.round((x + farShift) / 120);
      const peak = 38 + Math.abs(Math.sin(idx * 1.73)) * 88;
      ctx.lineTo(x - farShift * 0.5, horizonY - peak * 0.65);
    }
    ctx.lineTo(width, horizonY + 4);
    ctx.closePath();
    ctx.fill();

    // Brutalist solar spire skyline silhouettes
    ctx.fillStyle = PALETTE.citySilhouette;
    const cityStep = 92;
    const cityShift = ((skyOffset * 420) % cityStep + cityStep) % cityStep;
    for (let i = -2; i < width / cityStep + 3; i++) {
      const seed = Math.abs(Math.sin((i + Math.floor(skyOffset * 4.6)) * 12.9898));
      if (seed < 0.34) continue;
      const bw = 22 + seed * 38;
      const bh = 28 + Math.pow(seed, 2) * 118;
      const bx = i * cityStep - cityShift;
      ctx.fillRect(bx, horizonY - bh + 2, bw, bh + 6);
      // Tiny lit amber/cyan beacon on tallest spires
      if (bh > 86) {
        ctx.fillStyle = seed > 0.72 ? PALETTE.amber : PALETTE.cyan;
        ctx.globalAlpha = 0.45 + 0.35 * Math.sin(time * 3 + i);
        ctx.fillRect(bx + bw * 0.45, horizonY - bh - 3, 3, 3);
        ctx.globalAlpha = 1;
        ctx.fillStyle = PALETTE.citySilhouette;
      }
    }

    // Ground fill beneath horizon
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    groundGrad.addColorStop(0, '#101b29');
    groundGrad.addColorStop(1, '#070b11');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);
  }

  drawSegment(ctx, width, seg, time, n) {
    const x1 = seg.p1.screen.x;
    const y1 = seg.p1.screen.y;
    const w1 = seg.p1.screen.w;
    const x2 = seg.p2.screen.x;
    const y2 = seg.p2.screen.y;
    const w2 = seg.p2.screen.w;

    // Ground shoulder bands
    ctx.fillStyle = seg.color.ground;
    ctx.fillRect(0, y2, width, y1 - y2 + 1);

    // Rumble kerbs / titanium track shoulders
    const r1 = w1 * 0.11;
    const r2 = w2 * 0.11;
    const kerbColor1 = seg.route && seg.route.hazardSide === -1
      ? (seg.isLight ? PALETTE.crimson : '#38101a')
      : seg.color.rumble;
    const kerbColor2 = seg.route && seg.route.hazardSide === 1
      ? (seg.isLight ? PALETTE.crimson : '#38101a')
      : seg.color.rumble;

    drawQuad(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, kerbColor1);
    drawQuad(ctx, x1 + w1, y1, x1 + w1 + r1, y1, x2 + w2 + r2, y2, x2 + w2, y2, kerbColor2);

    // Main composite slate asphalt
    drawQuad(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, seg.color.road);

    // Subtle crisp lane dividers
    if (seg.color.lane !== 'transparent') {
      const lw1 = Math.max(1, w1 * 0.014);
      const lw2 = Math.max(1, w2 * 0.014);
      for (const laneNorm of [-0.5, 0, 0.5]) {
        const lx1 = x1 + w1 * laneNorm;
        const lx2 = x2 + w2 * laneNorm;
        drawQuad(ctx, lx1 - lw1, y1, lx1 + lw1, y1, lx2 + lw2, y2, lx2 - lw2, y2, seg.color.lane);
      }
    }

    // Start / Finish checkered grid
    if (seg.isStartFinish) {
      const cols = 12;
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

    // Dangerous ENERGIZED ROUTE lane overlay (high-contrast amber / cyan conductor strip!)
    if (seg.route) {
      const rt = seg.route;
      const pulse = 0.55 + 0.45 * Math.sin(seg.index * 0.65 - time * 14);
      const rx1a = x1 + w1 * rt.xMin;
      const rx1b = x1 + w1 * rt.xMax;
      const rx2a = x2 + w2 * rt.xMin;
      const rx2b = x2 + w2 * rt.xMax;

      // Glowing outer conductor wash
      ctx.save();
      ctx.globalAlpha = 0.28 + pulse * 0.24;
      drawQuad(ctx, rx1a, y1, rx1b, y1, rx2b, y2, rx2a, y2, rt.color);

      // Bright energized core rails / chevrons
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

      // Crisp inner warning border stripe separating safe line from danger route
      const edgeW1 = Math.max(1.5, w1 * 0.022);
      const edgeW2 = Math.max(1.5, w2 * 0.022);
      ctx.globalAlpha = 0.92;
      drawQuad(ctx, rx1a - edgeW1, y1, rx1a + edgeW1, y1, rx2a + edgeW2, y2, rx2a - edgeW2, y2, rt.color);
      drawQuad(ctx, rx1b - edgeW1, y1, rx1b + edgeW1, y1, rx2b + edgeW2, y2, rx2b - edgeW2, y2, rt.color);
      ctx.restore();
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
      // Inner chevron arrow hint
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

    // Distance atmospheric fog blend
    if (n > 70) {
      const fogAlpha = Math.max(0, Math.min(0.86, 1 - seg.fog));
      ctx.fillStyle = `rgba(18, 30, 44, ${fogAlpha.toFixed(3)})`;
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
    ctx.globalAlpha = Math.max(0.18, Math.min(1, fog * 1.15));

    if (sp.type === 'plasma_post') {
      // Crimson high-voltage barrier pole right beside side conduits
      const flicker = 0.72 + 0.28 * Math.sin(time * 28 + x * 0.1);
      ctx.fillStyle = '#1b222e';
      ctx.fillRect(x - w * 0.35, drawTop, w * 0.7, actualH);
      ctx.fillStyle = PALETTE.crimson;
      ctx.globalAlpha *= flicker;
      ctx.fillRect(x - w * 0.22, drawTop + actualH * 0.06, w * 0.44, actualH * 0.85);
      // Glowing arc cap
      ctx.fillStyle = '#ffd1d9';
      ctx.fillRect(x - w * 0.45, drawTop, w * 0.9, Math.max(2, h * 0.1));
    } else if (sp.type === 'arc_pylon') {
      // Narrow plasma chute boundary pylon
      ctx.fillStyle = '#18212e';
      ctx.fillRect(x - w * 0.42, drawTop, w * 0.84, actualH);
      ctx.fillStyle = PALETTE.crimson;
      ctx.fillRect(x - w * 0.18, drawTop + actualH * 0.1, w * 0.36, actualH * 0.78);
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillRect(x - w * 0.55, drawTop, w * 1.1, Math.max(2, h * 0.14));
    } else if (sp.type === 'side_tower') {
      // Brutalist trackside light tower
      ctx.fillStyle = '#111a26';
      ctx.fillRect(x - w * 0.26, drawTop, w * 0.52, actualH);
      // Angled light bar
      ctx.fillStyle = x < this.width / 2 ? PALETTE.amber : PALETTE.cyan;
      ctx.fillRect(x - w * 0.18, drawTop + 2, w * 0.36, Math.max(2, h * 0.09));
    } else if (sp.type === 'monolith') {
      ctx.fillStyle = '#0c1522';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.5, drawBottom);
      ctx.lineTo(x - w * 0.25, drawTop);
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
    if (w < 24 || y >= clipY) return;

    const pillarW = Math.max(4, w * 0.09);
    const beamH = Math.max(6, w * 0.12);
    const topY = y - w * 0.78;
    const accent =
      seg.gantry.type === 'start'
        ? '#f2f7fc'
        : seg.gantry.type === 'surge'
        ? PALETTE.cyan
        : seg.gantry.type === 'danger'
        ? PALETTE.amber
        : '#3d546e';

    ctx.save();
    ctx.globalAlpha = Math.max(0.25, Math.min(1, seg.fog * 1.1));
    ctx.fillStyle = '#0f1622';
    // Left & right pillars
    ctx.fillRect(x - w - pillarW, topY, pillarW, Math.min(y, clipY) - topY);
    ctx.fillRect(x + w, topY, pillarW, Math.min(y, clipY) - topY);
    // Overhead span beam
    ctx.fillRect(x - w - pillarW, topY, (w + pillarW) * 2, beamH);
    // Glowing trim bar
    ctx.fillStyle = accent;
    ctx.globalAlpha *= 0.8 + 0.2 * Math.sin(time * 10);
    ctx.fillRect(x - w, topY + beamH - Math.max(2, beamH * 0.25), w * 2, Math.max(2, beamH * 0.25));

    // Crisp gantry signage label when close enough
    if (seg.gantry.label && w > 110) {
      ctx.font = `800 ${Math.max(9, Math.floor(w * 0.075))}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = seg.gantry.type === 'start' ? PALETTE.amber : accent;
      ctx.fillText(seg.gantry.label, x, topY + beamH * 0.45);
    }
    ctx.restore();
  }

  drawHovercraft(ctx, cx, cy, w, opts) {
    const h = w * 0.36;
    const tilt = opts.steer * (opts.isPlayer ? 0.24 : 0.14);
    const y = cy + (opts.bob || 0);

    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(tilt);

    // Ground hover shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, h * 0.56, w * 0.44, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twin plasma engine afterburner plumes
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

    // Outer swept wing pods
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

    // Primary chassis delta body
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

    // Secondary livery stripe & intake trim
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

    // Cockpit canopy
    ctx.fillStyle = '#091320';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.56);
    ctx.lineTo(w * 0.11, -h * 0.08);
    ctx.lineTo(0, h * 0.02);
    ctx.lineTo(-w * 0.11, -h * 0.08);
    ctx.closePath();
    ctx.fill();

    // Crisp rim glint on canopy
    ctx.strokeStyle = opts.inConduit ? PALETTE.amberHot : opts.secondary;
    ctx.lineWidth = Math.max(1.2, w * 0.012);
    ctx.beginPath();
    ctx.moveTo(-w * 0.08, -h * 0.14);
    ctx.lineTo(0, -h * 0.48);
    ctx.lineTo(w * 0.08, -h * 0.14);
    ctx.stroke();

    // Rear thruster housings
    ctx.fillStyle = '#121822';
    ctx.fillRect(-w * 0.32, h * 0.02, w * 0.16, h * 0.19);
    ctx.fillRect(w * 0.16, h * 0.02, w * 0.16, h * 0.19);
    // Glowing engine cores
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

    // Hot white core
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
