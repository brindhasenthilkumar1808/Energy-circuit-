// ENERGY CIRCUIT — Core Simulation Engine, Physics, Risk-Reward Energy Routes & AI

import { GAME_CONFIG, PHYSICS, ENERGY_RESERVOIR, RISK_REWARD, CRAFT_PRESETS, RIVAL_SPECS } from './constants.js';
import { buildHeliosLoop, findSegment } from './track.js';

export class RaceEngine {
  constructor(sound) {
    this.sound = sound;
    this.track = buildHeliosLoop();
    this.craft = CRAFT_PRESETS[0];
    this.cosmetics = { livery: 'stock', chamber: 'dual_tube', trail: 'cyan_arc' };

    this.mode = 'attract'; // 'attract' | 'countdown' | 'racing' | 'paused' | 'finished'
    this.time = 0;
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.bestLapTime = Infinity;
    this.countdownTimer = 0;
    this.lastBeep = 4;

    // Player physics state
    this.position = 0;
    this.playerZ = GAME_CONFIG.cameraHeight * GAME_CONFIG.cameraDepth;
    this.playerX = 0;
    this.lateralVel = 0;
    this.forwardAccelCurrent = 0;
    this.currentSlope = 0;
    this.progressiveSpeedBonus = 0;
    this.screenOffsetX = 0;
    this.wheelPhase = 0;
    this.chassisPitch = 0;
    this.braking = false;
    this.accelerating = false;
    this.speed = 0;
    this.steerAngle = 0;
    this.drifting = false;
    this.skyOffset = 0;
    this.roadPulsePhase = 0;
    this.speedParticles = [];
    this.cameraPitchOffset = 0;

    // Energy & risk-reward state (Phase 7: 100 EU Strategic Reservoir)
    this.arc = 35; // start with a crisp charge ready to taste boost
    this.arcCharging = false;
    this.depleteLockTimer = 0;
    this.overflowWasted = 0;
    this.arcPop = null; // { text, tone, timer }
    this.hull = 100;
    this.boosting = false;
    this.inConduit = false;
    this.activeRoute = null;
    this.conduitStreakTime = 0;
    this.sideChainCount = 0;
    this.chain = 1.0;
    this.peakChain = 1.0;
    this.padBoostTimer = 0;
    this.burstTimer = 0;
    this.burstIntensity = 0;
    this.burstsTriggered = 0;
    this.shockTimer = 0;
    this.shake = 0;
    this.drafting = false;
    this.checkpointFlash = 0;
    this.checkpointFlashColor = '#2ae8ff';
    this.lastCheckpointId = 0;

    // Telemetry / Stats
    this.lap = 1;
    this.totalDistance = 0;
    this.maxSpeedKmh = 0;
    this.energyRouteTime = 0;
    this.cellsCollected = 0;
    this.superCellsCollected = 0;
    this.sideChainCount = 0;
    this.score = 0;
    this.scoreBoostTimer = 0;
    this.achievement = null; // { title, sub, timer }
    this.shockCount = 0;
    this.nearMissCount = 0;
    this.nearMissCooldown = 0;
    this.recoveryTimer = 0;
    this.inDangerLaneClean = false;
    this.dangerLaneEntryShockCount = 0;
    this.collisionWarning = null; // null | 'HAZARD AHEAD' | 'COLLAPSE AHEAD' | 'OVERHEAT AHEAD' | 'TRAFFIC AHEAD'
    this.callout = null; // { text, tone, timer }
    this.lastSection = '';
    this.rank = 1;
    this.standings = [];

    // FX
    this.particles = [];
    this.exhaustRings = [];
    this.ringSpawnTimer = 0;
    this.rivals = [];
    this.input = { left: false, right: false, up: false, down: false, drift: false, boost: false };

    this.spawnRivals();
  }

  setCraft(craftId) {
    const found = CRAFT_PRESETS.find((c) => c.id === craftId);
    if (found) this.craft = found;
  }

  setCosmetics(cos) {
    this.cosmetics = { ...this.cosmetics, ...cos };
  }

  setTrack(trackObj) {
    this.track = trackObj;
    this.position = 0;
    this.playerX = 0;
    this.spawnRivals();
  }

  resetPickups() {
    for (const seg of this.track.segments) {
      if (seg.pickups) {
        for (const pk of seg.pickups) pk.collected = false;
      }
    }
  }

  spawnRivals() {
    this.rivals = RIVAL_SPECS.map((spec, i) => ({
      ...spec,
      z: (i + 1) * 1450 + 600,
      offset: i % 2 === 0 ? -0.42 : 0.42,
      targetOffset: i % 2 === 0 ? -0.42 : 0.42,
      speed: GAME_CONFIG.maxSpeed * (0.74 + spec.skill * 0.2),
      totalDistance: (i + 1) * 1450 + 600,
      lap: 1,
      finishTime: null,
      boosting: false,
      steerVisual: 0,
      bobPhase: i * 1.4,
      aiTimer: 0.8 + i * 0.3,
    }));
  }

  startRace() {
    this.mode = 'countdown';
    this.countdownTimer = 3.1;
    this.lastBeep = 4;
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.bestLapTime = Infinity;
    this.position = 0;
    this.playerX = 0;
    this.lateralVel = 0;
    this.forwardAccelCurrent = 0;
    this.currentSlope = 0;
    this.progressiveSpeedBonus = 0;
    this.screenOffsetX = 0;
    this.wheelPhase = 0;
    this.chassisPitch = 0;
    this.braking = false;
    this.accelerating = false;
    this.speed = 0;
    this.steerAngle = 0;
    this.arc = 35;
    this.arcCharging = false;
    this.depleteLockTimer = 0;
    this.overflowWasted = 0;
    this.arcPop = null;
    this.hull = 100;
    this.boosting = false;
    this.inConduit = false;
    this.activeRoute = null;
    this.conduitStreakTime = 0;
    this.sideChainCount = 0;
    this.chain = 1.0;
    this.peakChain = 1.0;
    this.padBoostTimer = 0;
    this.burstTimer = 0;
    this.burstIntensity = 0;
    this.burstsTriggered = 0;
    this.shockTimer = 0;
    this.shake = 0;
    this.checkpointFlash = 0;
    this.lastCheckpointId = 0;
    this.lastTrainingCue = '';
    this.lap = 1;
    this.totalDistance = 0;
    this.maxSpeedKmh = 0;
    this.energyRouteTime = 0;
    this.cellsCollected = 0;
    this.superCellsCollected = 0;
    this.sideChainCount = 0;
    this.score = 0;
    this.scoreBoostTimer = 0;
    this.achievement = null; // { title, sub, timer }
    this.shockCount = 0;
    this.nearMissCount = 0;
    this.nearMissCooldown = 0;
    this.recoveryTimer = 0;
    this.inDangerLaneClean = false;
    this.dangerLaneEntryShockCount = 0;
    this.collisionWarning = null; // null | 'HAZARD AHEAD' | 'COLLAPSE AHEAD' | 'OVERHEAT AHEAD' | 'TRAFFIC AHEAD'
    this.callout = null;
    this.particles = [];
    this.exhaustRings = [];
    this.ringSpawnTimer = 0;
    this.standings = [];
    this.resetPickups();
    this.spawnRivals();
    this.triggerCallout('GRID LOCKED', 'amber', 1.4);
  }

  returnToAttract() {
    this.mode = 'attract';
    this.speed = GAME_CONFIG.maxSpeed * 0.72;
    this.boosting = false;
    this.shockTimer = 0;
    this.particles = [];
    this.sound.updateContinuous({ active: false });
  }

  togglePause() {
    if (this.mode === 'racing') {
      this.mode = 'paused';
      this.sound.updateContinuous({ active: false });
    } else if (this.mode === 'paused') {
      this.mode = 'racing';
    }
  }

  triggerCallout(text, tone = 'amber', duration = 1.1) {
    this.callout = { text, tone, timer: duration };
  }

  triggerArcPop(text, tone = 'amber', duration = 0.72) {
    this.arcPop = { text, tone, timer: duration };
  }

  triggerAchievement(title, sub, duration = 2.1) {
    this.achievement = { title, sub, timer: duration };
    this.sound.playAchievement();
  }

  awardScore(basePts) {
    const mult = this.chain * (this.scoreBoostTimer > 0 ? 2.0 : 1.0);
    this.score += Math.round(basePts * mult);
  }

  addEnergy(amount, sourceLabel = null) {
    const cap = ENERGY_RESERVOIR.maxCapacity;
    const before = this.arc;
    const next = Math.min(cap, this.arc + amount);
    const gained = next - before;
    const wasted = Math.max(0, amount - gained);
    this.arc = next;
    if (wasted > 0.5) {
      this.overflowWasted += wasted;
    }
    if (gained > 0.2) this.arcCharging = true;
    if (sourceLabel) {
      if (wasted > 0.5 && gained < 1) {
        this.triggerArcPop('RESERVOIR FULL', 'crimson', 0.65);
      } else {
        this.triggerArcPop(`+${Math.round(amount)} EU`, sourceLabel === 'super' ? 'gold' : 'cyan', 0.7);
      }
    }
    return { gained, wasted };
  }

  spawnBurst(x, y, color, count = 12, speed = 260) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.85) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * mag,
        vy: Math.sin(ang) * mag - 40,
        size: 2 + Math.random() * 3.5,
        color,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.55,
      });
    }
  }

  step(dt, viewportW, viewportH) {
    this.time += dt;
    if (this.mode === 'paused') return;

    // Update particles & expanding acceleration exhaust rings
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.exhaustRings.length - 1; i >= 0; i--) {
      const ring = this.exhaustRings[i];
      ring.age += dt;
      if (ring.age >= ring.maxAge) this.exhaustRings.splice(i, 1);
    }

    if (this.callout) {
      this.callout.timer -= dt;
      if (this.callout.timer <= 0) this.callout = null;
    }
    if (this.arcPop) {
      this.arcPop.timer -= dt;
      if (this.arcPop.timer <= 0) this.arcPop = null;
    }
    if (this.achievement) {
      this.achievement.timer -= dt;
      if (this.achievement.timer <= 0) this.achievement = null;
    }
    if (this.scoreBoostTimer > 0) {
      this.scoreBoostTimer = Math.max(0, this.scoreBoostTimer - dt);
    }
    if (this.depleteLockTimer > 0) {
      this.depleteLockTimer = Math.max(0, this.depleteLockTimer - dt);
    }
    if (this.nearMissCooldown > 0) {
      this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
    }
    if (this.recoveryTimer > 0) {
      this.recoveryTimer = Math.max(0, this.recoveryTimer - dt);
    }
    this.arcCharging = false;

    // Phase 10: Update dynamic obstacles (moving barriers, crossing drones, rotating turbines, unstable mines, collapsing decks)
    this.updateDynamicObstacles(this.time);

    // Attract-mode live background flythrough
    if (this.mode === 'attract') {
      const seg = findSegment(this.track, this.position + this.playerZ);
      this.speed = GAME_CONFIG.maxSpeed * 0.78;
      this.position = (this.position + this.speed * dt) % this.track.totalLength;
      this.skyOffset += seg.curve * (this.speed / GAME_CONFIG.maxSpeed) * dt * 0.09;
      // Gently weave toward energy routes for visual showcase
      const targetX = seg.route ? (seg.route.xMin + seg.route.xMax) * 0.5 : Math.sin(this.time * 0.5) * 0.3;
      this.playerX += (targetX - this.playerX) * dt * 2.2;
      this.steerAngle = (targetX - this.playerX) * 1.4 - seg.curve * 0.14;
      this.wheelPhase += this.speed * dt * 0.0048;
      this.accelerating = true;
      this.braking = false;
      this.chassisPitch = 0.28;
      this.screenOffsetX = this.steerAngle * 24;
      this.inConduit = Boolean(seg.route);
      this.activeRoute = seg.route;
      this.updateRivals(dt, true);
      this.sound.updateContinuous({ active: false });
      return;
    }

    // Countdown sequence
    if (this.mode === 'countdown') {
      this.countdownTimer -= dt;
      const sec = Math.ceil(this.countdownTimer);
      if (sec < this.lastBeep && sec >= 1) {
        this.lastBeep = sec;
        this.sound.playBeep(false);
      }
      if (this.countdownTimer <= 0) {
        this.mode = 'racing';
        this.sound.playBeep(true);
        this.triggerCallout('GO!', 'cyan', 0.9);
      }
      this.sound.updateContinuous({ active: true, speedRatio: 0.12, boosting: false, inConduit: false, chain: 1 });
      return;
    }

    if (this.mode === 'finished') {
      // Gentle coast-down + dynamic Victory celebration sparks behind finish card!
      this.speed = Math.max(0, this.speed - 4800 * dt);
      this.position = (this.position + this.speed * dt) % this.track.totalLength;
      this.skyOffset += findSegment(this.track, this.position).curve * (this.speed / GAME_CONFIG.maxSpeed) * dt * 0.08;
      if (this.rank <= 3 && Math.random() < 0.28) {
        const colors = ['#ffe066', '#2ae8ff', '#ffae2b', '#ffffff'];
        const col = colors[Math.floor(Math.random() * colors.length)];
        this.spawnBurst(
          viewportW * (0.15 + Math.random() * 0.7),
          viewportH * (0.18 + Math.random() * 0.42),
          col,
          12,
          290
        );
      }
      this.sound.updateContinuous({ active: false });
      return;
    }

    // --- ACTIVE RACING SIMULATION ---
    this.raceTime += dt;
    const playerSeg = findSegment(this.track, this.position + this.playerZ);
    this.lastSection = playerSeg.section;
    if (playerSeg.trainingCue && playerSeg.trainingCue !== this.lastTrainingCue && this.lap === 1) {
      this.lastTrainingCue = playerSeg.trainingCue;
      this.triggerCallout(playerSeg.trainingCue, 'cyan', 2.0);
    }
    const craft = this.craft;

    // 1. Speed-Sensitive Steering, Tire Lateral Friction & Cornering Momentum
    const speedRatio = this.speed / GAME_CONFIG.maxSpeed;
    const slope = (playerSeg.p2.world.y - playerSeg.p1.world.y) / GAME_CONFIG.segmentLength;
    this.currentSlope = slope;

    this.drifting = this.input.drift && this.speed > 3200;
    const steerInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);

    // Speed-sensitive steering curve: agile low-speed turn-in, planted high-speed stability
    // Active Acceleration Burst grants +18% surge stabilizer authority for crisp dodging!
    const speedSensitivity = 1 / (1 + Math.pow(speedRatio, 1.45) * PHYSICS.highSpeedSteerDamp);
    const driftBonus = this.drifting ? 1.38 : 1.0;
    const surgeStabilizer = this.burstTimer > 0 || this.boosting ? 1.18 : 1.0;
    const targetLatVel =
      steerInput * PHYSICS.baseSteerSpeed * speedSensitivity * craft.handlingMult * driftBonus * surgeStabilizer;

    // Lateral grip stiffness + instant counter-steer bite + momentum carry during drift
    const reversingSteer = steerInput !== 0 && Math.sign(steerInput) !== Math.sign(this.lateralVel);
    let latResponse = this.drifting ? PHYSICS.driftGripStiffness : PHYSICS.gripStiffness;
    if (steerInput === 0) {
      latResponse = this.drifting ? PHYSICS.driftLateralFriction : PHYSICS.lateralFriction;
    } else if (reversingSteer) {
      latResponse *= PHYSICS.counterSteerBoost;
    }
    this.lateralVel += (targetLatVel - this.lateralVel) * Math.min(1, dt * latResponse);

    // Centrifugal cornering force proportional to v^2 * curve (real lateral momentum load!)
    const cornerLoad =
      playerSeg.curve * PHYSICS.centrifugalForce * (speedRatio * speedRatio) * GAME_CONFIG.segmentLength;
    const driftCornerResist = this.drifting ? 0.54 : 1.0;
    this.lateralVel -= cornerLoad * driftCornerResist * dt * 2.2;

    this.playerX += this.lateralVel * dt;

    // Visual craft bank angle & agile horizontal screen throw
    const targetSteer = Math.max(-1.35, Math.min(1.35, this.lateralVel * (this.drifting ? 0.72 : 0.52)));
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 14);
    const targetOffset = this.steerAngle * 34;
    this.screenOffsetX += (targetOffset - this.screenOffsetX) * Math.min(1, dt * 10);

    // Wheel spin phase & velocity-synced environment pulse phase
    this.wheelPhase += this.speed * dt * 0.0052;
    this.roadPulsePhase += this.speed * dt * 0.0011;

    // Velocity-synchronized ambient wind/ember streak particles streaming past camera flanks
    if (this.speedParticles.length < 36 && this.speed > 2600 && Math.random() < Math.min(0.9, speedRatio * 0.85)) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.speedParticles.push({
        x: viewportW * 0.5 + side * (viewportW * (0.08 + Math.random() * 0.36)),
        y: viewportH * (0.42 + Math.random() * 0.12),
        vx: side * (180 + speedRatio * 560),
        vy: 140 + speedRatio * 480,
        len: 10 + speedRatio * 34 + (this.boosting ? 26 : 0),
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        color: this.boosting ? '#2ae8ff' : this.inConduit ? '#ffae2b' : '#b8d7f5',
      });
    }
    for (let i = this.speedParticles.length - 1; i >= 0; i--) {
      const sp = this.speedParticles[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.speedParticles.splice(i, 1);
    }

    // 2. Energy Route & Branching Dual-Deck Detection (Core Risk-Reward Loop)
    const wasInConduit = this.inConduit;
    this.inConduit = false;
    this.activeRoute = null;
    if (playerSeg.route) {
      const rt = playerSeg.route;
      if (rt.isBranch) {
        if (this.playerX >= rt.left.xMin && this.playerX <= rt.left.xMax) {
          this.inConduit = true;
          this.activeRoute = { ...rt.left, hazardSide: -1 };
        } else if (this.playerX >= rt.right.xMin && this.playerX <= rt.right.xMax) {
          this.inConduit = true;
          this.activeRoute = { ...rt.right, hazardSide: 1 };
        }
      } else if (this.playerX >= rt.xMin && this.playerX <= rt.xMax) {
        this.inConduit = true;
        this.activeRoute = rt;
      }
    }

    // Track entering/exiting Dangerous Side Energy Lanes for Clean Exit payoff!
    const nowInDanger = Boolean(this.inConduit && this.activeRoute && this.activeRoute.isDangerLane);
    if (nowInDanger && !this.inDangerLaneClean) {
      this.inDangerLaneClean = true;
      this.dangerLaneEntryShockCount = this.shockCount;
    } else if (!nowInDanger && this.inDangerLaneClean) {
      this.inDangerLaneClean = false;
      if (this.shockCount === this.dangerLaneEntryShockCount && this.shockTimer <= 0) {
        this.addEnergy(RISK_REWARD.cleanExitBonusEu, 'clean');
        this.chain = Math.min(3.0, this.chain + 0.25);
        this.peakChain = Math.max(this.peakChain, this.chain);
        this.speed += 620;
        this.sound.playCollect();
        this.triggerCallout(`CLEAN RISK  +${RISK_REWARD.cleanExitBonusEu} EU`, 'amber', 1.0);
        this.spawnBurst(viewportW * 0.5, viewportH * 0.84, '#ffae2b', 14, 300);
      }
    }

    if (this.inConduit) {
      this.energyRouteTime += dt;
      this.conduitStreakTime += dt;
      this.chain = Math.min(3.0, 1.0 + Math.floor(this.conduitStreakTime / 0.8) * 0.25);
      this.peakChain = Math.max(this.peakChain, this.chain);
      this.addEnergy(this.activeRoute.chargeRate * craft.chargeMult * dt);
      if (!wasInConduit) {
        const tone = this.activeRoute.color === '#2ae8ff' ? 'cyan' : 'amber';
        this.triggerCallout(this.activeRoute.label || 'CONDUIT LOCK', tone, 0.95);
      }
      if (Math.random() < 0.45) {
        this.spawnBurst(
          viewportW * 0.5 + (Math.random() - 0.5) * 90,
          viewportH * 0.85,
          this.activeRoute.color,
          1,
          110
        );
      }
    } else {
      this.conduitStreakTime = Math.max(0, this.conduitStreakTime - dt * 0.5);
      const sideMinChain = Math.min(4.0, 1.0 + Math.min(3.0, this.sideChainCount * 0.25));
      this.chain = Math.max(sideMinChain, 1.0 + Math.floor(this.conduitStreakTime / 0.8) * 0.25);
      this.addEnergy(GAME_CONFIG.arcChargePassive * dt);
    }

    // Illuminated Checkpoint Trigger
    if (this.checkpointFlash > 0) this.checkpointFlash = Math.max(0, this.checkpointFlash - dt * 2.4);
    if (playerSeg.checkpoint && playerSeg.checkpoint.id !== this.lastCheckpointId) {
      this.lastCheckpointId = playerSeg.checkpoint.id;
      this.checkpointFlash = 1.0;
      this.checkpointFlashColor = playerSeg.checkpoint.color;
      this.addEnergy(GAME_CONFIG.checkpointArcBonus, 'checkpoint');
      this.sound.playCheckpoint();
      this.triggerCallout(
        `${playerSeg.checkpoint.label}  +${GAME_CONFIG.checkpointArcBonus} EU`,
        playerSeg.checkpoint.color === '#2ae8ff' ? 'cyan' : 'amber',
        1.15
      );
      this.spawnBurst(viewportW * 0.5, viewportH * 0.4, playerSeg.checkpoint.color, 16, 360);
    }

    // Floating Energy Cell Pickups (Super Cells inside Danger Lanes grant massive rewards!)
    if (playerSeg.pickups && playerSeg.pickups.length > 0) {
      for (const pk of playerSeg.pickups) {
        if (!pk.collected && Math.abs(this.playerX - pk.offset) < (pk.super ? 0.24 : 0.22)) {
          pk.collected = true;
          this.cellsCollected += 1;
          this.addEnergy(pk.value, pk.super ? 'super' : 'std');
          // Phase 17: Consecutive Side-Lane Energy Chain Bonuses!
          const isSideLane = Math.abs(pk.offset) >= 0.45 || pk.super;
          if (isSideLane) {
            this.sideChainCount += 1;
            this.chain = Math.min(4.0, Math.max(this.chain, 1.0 + Math.min(3.0, this.sideChainCount * 0.25)));
            this.peakChain = Math.max(this.peakChain, this.chain);
            if (this.sideChainCount === 3) {
              this.scoreBoostTimer = 6.0;
              this.triggerAchievement('CHAIN x3 UNLOCKED', '2x SCORE BOOST · +0.3s BURST', 2.2);
              this.spawnBurst(viewportW * 0.5, viewportH * 0.36, '#ffe066', 24, 420);
            } else if (this.sideChainCount === 6) {
              this.scoreBoostTimer = 8.0;
              this.triggerAchievement('OVERLOAD STREAK x6!', '2x SCORE BOOST · +0.6s BURST', 2.4);
              this.spawnBurst(viewportW * 0.5, viewportH * 0.36, '#2ae8ff', 28, 460);
            } else if (this.sideChainCount === 10) {
              this.scoreBoostTimer = 10.0;
              this.triggerAchievement('LEGENDARY CHAIN x10!', 'MAX OVERDRIVE · 2x SCORE', 2.8);
              this.spawnBurst(viewportW * 0.5, viewportH * 0.36, '#ffe066', 36, 520);
            }
          }
          this.awardScore(pk.super ? 250 : 100);
          // Active Recovery Opportunity bonus if picking up energy right after a shock!
          if (this.recoveryTimer > 0) {
            this.recoveryTimer = 0;
            this.addEnergy(RISK_REWARD.recoveryBonusEu);
            this.hull = Math.min(100, this.hull + RISK_REWARD.recoveryHullRestore);
            this.speed += 540;
            this.triggerCallout(`RECOVERY!  +${RISK_REWARD.recoveryBonusEu} EU`, 'cyan', 0.95);
          }
          if (pk.super) {
            this.superCellsCollected += 1;
            this.conduitStreakTime += 0.8;
            this.chain = Math.min(3.0, this.chain + 0.25);
            this.peakChain = Math.max(this.peakChain, this.chain);
            this.speed += 760;
            this.sound.playSuperCollect();
            this.triggerCallout(`SUPER CELL  +${pk.value} EU`, 'amber', 0.95);
            this.spawnBurst(viewportW * 0.5, viewportH * 0.82, '#ffe066', 18, 360);
          } else {
            this.speed += 340;
            this.sound.playCollect();
            this.spawnBurst(viewportW * 0.5, viewportH * 0.82, pk.color, 9, 240);
          }
        }
      }
    }

    // 3. Boost Pad Trigger
    const checkPad = (pad) =>
      pad && this.playerX >= pad.xMin && this.playerX <= pad.xMax;
    if (checkPad(playerSeg.boostPad) || checkPad(playerSeg.boostPad2)) {
      if (this.padBoostTimer <= 0.65) {
        this.sound.playPad();
        this.triggerCallout('SURGE PAD!', 'cyan', 0.85);
        this.spawnBurst(viewportW * 0.5, viewportH * 0.88, '#2ae8ff', 14, 340);
      }
      this.padBoostTimer = 1.05;
      this.addEnergy(8);
    }
    if (this.padBoostTimer > 0) this.padBoostTimer -= dt;

    // 4. Phase 8: Acceleration Bursts (tap converts 25 EU -> 1.35s surge; hold chains Overdrive!)
    if (this.burstTimer > 0) this.burstTimer = Math.max(0, this.burstTimer - dt);
    const wantsBoost = this.input.boost;
    if (
      wantsBoost &&
      !this.boosting &&
      this.burstTimer <= 0.25 &&
      this.depleteLockTimer <= 0 &&
      this.arc >= ENERGY_RESERVOIR.boostMinReserve
    ) {
      // Convert discrete EU immediately into an explosive temporary speed surge!
      // Phase 17: Active Energy Chain EXTENDS surge burst duration (+0.18s per tier)!
      const chainBonusSec = Math.min(0.72, Math.max(0, (this.chain - 1.0) * 0.24));
      this.arc = Math.max(0, this.arc - ENERGY_RESERVOIR.burstCost);
      this.burstTimer = ENERGY_RESERVOIR.burstDuration + chainBonusSec;
      this.burstsTriggered += 1;
      this.speed += ENERGY_RESERVOIR.burstSpeedKick;
      this.boosting = true;
      this.shake = Math.max(this.shake, 0.52);
      this.sound.playBoost();
      this.triggerCallout('SURGE BURST!', 'cyan', 0.9);
      this.triggerArcPop(`-${ENERGY_RESERVOIR.burstCost} EU`, 'cyan', 0.65);
      this.spawnBurst(viewportW * 0.5, viewportH * 0.86, '#2ae8ff', 22, 440);
      if (this.arc <= 0) {
        this.depleteLockTimer = ENERGY_RESERVOIR.depleteCooldown;
        this.sound.playDeplete();
      }
    }
    if (this.boosting) {
      if (wantsBoost && this.burstTimer <= ENERGY_RESERVOIR.burstDuration * 0.65) {
        this.arc -= ENERGY_RESERVOIR.drainPerSec * dt;
      }
      if (this.arc <= 0 && this.burstTimer <= 0) {
        this.arc = 0;
        this.boosting = false;
        this.depleteLockTimer = ENERGY_RESERVOIR.depleteCooldown;
        this.sound.playDeplete();
        this.triggerCallout('RESERVOIR DEPLETED', 'crimson', 1.15);
        this.triggerArcPop('COOLDOWN', 'crimson', 1.0);
      } else if (!wantsBoost && this.burstTimer <= 0) {
        // Releasing Space early preserves remaining EU reserve strategically!
        this.boosting = false;
      }
    }

    // Smooth visual burst intensity (0..1) drives motion distortion, FOV punch & edge shake
    const targetBurstVis =
      this.burstTimer > 0
        ? Math.min(1, 0.55 + this.burstTimer * 0.65)
        : this.boosting
        ? 0.82
        : this.padBoostTimer > 0
        ? 0.68
        : 0;
    this.burstIntensity += (targetBurstVis - this.burstIntensity) * Math.min(1, dt * 10);
    if (this.burstTimer > 0.4) {
      // Subtle taut turbine vibration during peak surge
      this.shake = Math.max(this.shake, 0.14);
    }

    // 5. Slipstream Drafting behind Rivals
    this.drafting = false;
    for (const r of this.rivals) {
      const dz = ((r.z - (this.position + this.playerZ)) + this.track.totalLength) % this.track.totalLength;
      if (dz > 200 && dz < 3600 && Math.abs(r.offset - this.playerX) < 0.22 && this.speed > 6000) {
        this.drafting = true;
        this.arc = Math.min(100, this.arc + GAME_CONFIG.arcChargeDraft * dt);
        break;
      }
    }

    // 6. Consistent Longitudinal Physics: Thrust, Friction, Aero Drag, Slope Gravity & Progressive Speed
    const lapBonus = (this.lap - 1) * PHYSICS.lapSpeedStep;
    const paceBonus = Math.min(PHYSICS.maxPaceBonus, this.raceTime * PHYSICS.paceRampPerSec);
    this.progressiveSpeedBonus = lapBonus + paceBonus;

    const baseMax =
      GAME_CONFIG.maxSpeed * craft.topSpeedMult * (this.track.speedMult || 1.0) +
      this.progressiveSpeedBonus;
    const targetTopSpeed =
      baseMax +
      (this.inConduit ? this.activeRoute.speedBonus : 0) +
      (this.burstTimer > 0 ? ENERGY_RESERVOIR.burstBonusSpeed : this.boosting ? GAME_CONFIG.boostBonusSpeed : 0) +
      (this.padBoostTimer > 0 ? 3400 : 0) +
      (this.drafting ? 1200 : 0);

    this.accelerating = this.input.up || this.boosting || this.burstTimer > 0 || this.padBoostTimer > 0;
    this.braking = !this.accelerating && this.input.down && this.speed > 250;

    // Net acceleration force summation (F = F_thrust - F_friction - F_drag - F_slope - F_brake)
    const powerband = 1.12 - Math.min(0.28, (this.speed / Math.max(1, targetTopSpeed)) * 0.28);
    let netAccel = 0;

    if (this.accelerating) {
      netAccel += PHYSICS.forwardAccel * craft.accelMult * powerband;
      if (this.boosting) netAccel += PHYSICS.boostAccel;
      if (this.padBoostTimer > 0) netAccel += PHYSICS.padAccel;
      if (this.inConduit) netAccel += 1900;
      if (this.drafting) netAccel += 1100;
    }

    if (this.braking) {
      netAccel -= PHYSICS.brakeDecel;
    }

    // Constant rolling friction + shoulder scrub outside clean track width
    if (this.speed > 0) {
      netAccel -= PHYSICS.rollingFriction;
      if (Math.abs(this.playerX) > 0.94 && !this.inConduit) {
        netAccel -= PHYSICS.shoulderFriction;
      }
    }

    // Quadratic aerodynamic drag scaled dynamically against current terminal ceiling
    const ceilingScale = Math.pow(GAME_CONFIG.maxSpeed / Math.max(GAME_CONFIG.maxSpeed, targetTopSpeed), 2);
    const aeroDrag = PHYSICS.aeroDragCoeff * ceilingScale * (this.speed * this.speed);
    netAccel -= aeroDrag;

    // Real elevation slope gravity (climbing loads engine; plunging down drops accelerates momentum!)
    netAccel -= this.currentSlope * PHYSICS.slopeGravity;

    this.forwardAccelCurrent = netAccel;
    this.speed += netAccel * dt;

    // Smooth overspeed decay if boost just ended above natural top speed
    if (this.speed > targetTopSpeed + 400) {
      this.speed -= (this.speed - targetTopSpeed) * Math.min(1, dt * 3.8);
    }
    this.speed = Math.max(0, this.speed);

    // Chassis squat/dive pitch feedback driven by real net acceleration!
    const targetPitch = Math.max(
      -0.8,
      Math.min(1.0, this.boosting ? 1.0 : this.padBoostTimer > 0 ? 0.85 : netAccel / 7200)
    );
    this.chassisPitch += (targetPitch - this.chassisPitch) * Math.min(1, dt * 9);

    // Emit distinctive expanding acceleration rings & rear-tire drift sparks!
    this.ringSpawnTimer -= dt;
    const boostActive = this.boosting || this.padBoostTimer > 0;
    if ((boostActive || (this.accelerating && this.speed > 5500)) && this.ringSpawnTimer <= 0) {
      this.ringSpawnTimer = boostActive ? 0.07 : 0.16;
      this.exhaustRings.push({
        age: 0,
        maxAge: boostActive ? 0.34 : 0.24,
        color: boostActive ? '#2ae8ff' : this.inConduit ? '#ffae2b' : this.craft.exhaust,
        strong: boostActive,
      });
    }
    if (this.drifting && Math.abs(this.steerAngle) > 0.22 && Math.random() < 0.85) {
      const wheelSide = this.steerAngle > 0 ? -1 : 1;
      this.spawnBurst(
        viewportW * 0.5 + this.screenOffsetX + wheelSide * 74,
        viewportH * 0.875,
        this.inConduit ? '#ffe07d' : '#ff982b',
        1,
        180
      );
    }

    // Clamp smoothly to current dynamic ceiling
    if (this.speed > targetTopSpeed) {
      this.speed -= (this.speed - targetTopSpeed) * Math.min(1, dt * 4.5);
    }
    this.speed = Math.max(0, this.speed);

    // 7. Elastic-Damped Wall / Barrier / Arc Pylon Collision Response
    if (this.shockTimer > 0) this.shockTimer -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.4);

    // Outer barriers respect dynamic per-segment lane widthScale!
    const roadEdge = (playerSeg.widthScale || 1.0) * 1.02;
    if (Math.abs(this.playerX) > roadEdge) {
      const side = Math.sign(this.playerX);
      const hitHazard = playerSeg.route && playerSeg.route.hazardSide === side;
      const impactNormalVel = Math.abs(this.lateralVel);
      this.playerX = side * (roadEdge - 0.03);
      this.lateralVel = -side * Math.max(0.65, impactNormalVel * PHYSICS.wallRestitution);
      if (this.shockTimer <= 0) {
        this.applyShock(hitHazard ? 1.0 : Math.min(0.8, 0.45 + impactNormalVel * 0.18), viewportW, viewportH);
      }
    }

    // Phase 14: Overheating Molten Road Surface Penalty (steer to cooled lanes!)
    if (
      playerSeg.overheat &&
      this.playerX >= playerSeg.overheat.xMin &&
      this.playerX <= playerSeg.overheat.xMax
    ) {
      this.hull = Math.max(12, this.hull - 11.5 * dt);
      this.speed = Math.max(1800, this.speed - 2800 * dt);
      this.shake = Math.max(this.shake, 0.16);
      if (Math.random() < 0.45) {
        this.spawnBurst(viewportW * 0.5 + (Math.random() - 0.5) * 90, viewportH * 0.87, '#ff5a1f', 1, 150);
      }
      if (!this.callout || this.callout.timer < 0.15) {
        this.triggerCallout('OVERHEAT · STEER CLEAR', 'crimson', 0.45);
      }
    }

    // Collapsing Road Deck Section Check (safe outer lanes stay solid!)
    if (
      playerSeg.collapsing &&
      playerSeg.collapsing.collapsed &&
      this.playerX >= playerSeg.collapsing.xMin &&
      this.playerX <= playerSeg.collapsing.xMax &&
      this.shockTimer <= 0
    ) {
      this.applyShock(1.0, viewportW, viewportH);
      this.triggerCallout('DECK COLLAPSE!', 'crimson', 0.9);
    }

    // Center Chute flanking arc pylons, Branch median barrier pylons & Near-Miss adrenaline!
    if (playerSeg.sprites.length > 0 && this.shockTimer <= 0) {
      for (const sp of playerSeg.sprites) {
        if (!sp.hazard) continue;
        const hitRadius = sp.halfHit || 0.1;
        const distX = Math.abs(this.playerX - sp.offset);
        if (distX < hitRadius) {
          const pushDir = this.playerX < sp.offset ? -1 : 1;
          this.lateralVel = pushDir * Math.max(1.15, Math.abs(this.lateralVel) * PHYSICS.wallRestitution);
          this.playerX = sp.offset + pushDir * (hitRadius + 0.08);
          this.applyShock(1.0, viewportW, viewportH);
          break;
        } else if (
          distX < hitRadius + 0.14 &&
          this.nearMissCooldown <= 0 &&
          this.getDisplaySpeed() >= 600
        ) {
          // Reward deliberate high-speed close shaves!
          this.nearMissCooldown = RISK_REWARD.nearMissCooldown;
          this.nearMissCount += 1;
          this.addEnergy(RISK_REWARD.nearMissBonusEu, 'near');
          this.conduitStreakTime += 0.4;
          this.sound.playCollect();
          this.triggerCallout(`NEAR MISS  +${RISK_REWARD.nearMissBonusEu} EU`, 'cyan', 0.78);
          this.spawnBurst(viewportW * 0.5, viewportH * 0.84, '#2ae8ff', 10, 260);
        }
      }
    }

    // Soft hull regeneration when driving cleanly
    if (this.shockTimer <= 0 && !this.inConduit) {
      this.hull = Math.min(100, this.hull + 3.2 * dt);
    }

    // 8. Advance Position & Detect Lap Completion
    const prevPos = this.position;
    const distDelta = this.speed * dt;
    this.position = (this.position + distDelta) % this.track.totalLength;
    this.totalDistance += distDelta;

    const kmh = Math.round(this.speed * GAME_CONFIG.speedToKmh);
    if (kmh > this.maxSpeedKmh) this.maxSpeedKmh = kmh;

    if (this.position < prevPos) {
      this.lastCheckpointId = 0;
      this.resetPickups();
      const lapDuration = this.raceTime - this.lapStartTime;
      if (lapDuration > 8) {
        this.bestLapTime = Math.min(this.bestLapTime, lapDuration);
      }
      this.lapStartTime = this.raceTime;
      if (this.lap >= GAME_CONFIG.totalLaps) {
        this.finishRace();
      } else {
        this.lap += 1;
        this.sound.playLap(false);
        this.triggerCallout(
          this.lap === GAME_CONFIG.totalLaps ? 'FINAL LAP · MAX PACE' : `LAP ${this.lap} · PACE UP`,
          'amber',
          1.4
        );
      }
    }

    // Sky parallax & elevation pitch hint
    this.skyOffset += playerSeg.curve * (this.speed / GAME_CONFIG.maxSpeed) * dt * 0.14;
    this.cameraPitchOffset += (this.currentSlope * 10 - this.cameraPitchOffset) * Math.min(1, dt * 6);

    // Phase 19: Real-time Cockpit Look-Ahead Collision Warning Sensor (+2..+9 segments)
    this.collisionWarning = null;
    if (this.speed > 2800) {
      const segs = this.track.segments;
      for (let look = 2; look <= 9; look++) {
        const ahead = segs[(playerSeg.index + look) % segs.length];
        if (
          ahead.collapsing &&
          (ahead.collapsing.collapsed || ahead.collapsing.warning) &&
          this.playerX >= ahead.collapsing.xMin - 0.08 &&
          this.playerX <= ahead.collapsing.xMax + 0.08
        ) {
          this.collisionWarning = 'DECK COLLAPSE AHEAD';
          break;
        }
        if (
          ahead.overheat &&
          this.playerX >= ahead.overheat.xMin - 0.06 &&
          this.playerX <= ahead.overheat.xMax + 0.06
        ) {
          this.collisionWarning = 'OVERHEAT ZONE AHEAD';
          break;
        }
        if (ahead.sprites && ahead.sprites.length > 0) {
          for (const sp of ahead.sprites) {
            if (!sp.hazard || sp.type === 'plasma_post') continue;
            if (Math.abs(this.playerX - sp.offset) < (sp.halfHit || 0.14) + 0.09) {
              this.collisionWarning =
                sp.type === 'crossing_drone' ? 'CROSSING TRAFFIC' : 'HAZARD AHEAD';
              break;
            }
          }
        }
        if (this.collisionWarning) break;
      }
      if (!this.collisionWarning) {
        const trackLen = this.track.totalLength;
        for (const r of this.rivals) {
          const dz = ((r.z - (this.position + this.playerZ) + trackLen) % trackLen);
          if (dz > 250 && dz < 1600 && Math.abs(r.offset - this.playerX) < 0.22 && this.speed > r.speed + 900) {
            this.collisionWarning = 'TRAFFIC AHEAD';
            break;
          }
        }
      }
    }

    // 9. Update AI Rivals & Standings
    this.updateRivals(dt, false);
    this.updateRank();

    // 10. Synthesized Audio Feed
    this.sound.updateContinuous({
      active: true,
      speedRatio: Math.min(1.25, this.speed / GAME_CONFIG.maxSpeed),
      boosting: this.boosting || this.padBoostTimer > 0,
      inConduit: this.inConduit,
      chain: this.chain,
    });
  }

  updateDynamicObstacles(time) {
    for (const seg of this.track.segments) {
      if (seg.collapsing) {
        const wave = Math.sin(time * seg.collapsing.cycleSpeed + seg.collapsing.phase);
        seg.collapsing.warning = wave > 0.15 && wave <= 0.55;
        seg.collapsing.collapsed = wave > 0.55;
      }
      if (!seg.sprites) continue;
      for (const sp of seg.sprites) {
        if (!sp.dynamic) continue;
        if (sp.type === 'moving_barrier') {
          sp.offset = sp.baseOffset + Math.sin(time * sp.speed + sp.phase) * sp.amp;
        } else if (sp.type === 'crossing_drone') {
          const cycle = ((time * sp.speed) % 2.4) - 1.2; // sweeps across [-1.2, +1.2]
          sp.offset = cycle * sp.dir;
        } else if (sp.type === 'rotating_hazard') {
          sp.angle = time * sp.spinSpeed + (sp.baseOffset || 0);
        } else if (sp.type === 'unstable_mine') {
          // Erratic multi-harmonic jitter!
          sp.offset =
            sp.baseOffset +
            Math.sin(time * 3.1 + sp.phase) * 0.18 +
            Math.cos(time * 6.7 + sp.phase * 1.4) * 0.08;
        }
      }
    }
  }

  applyShock(severity, viewportW, viewportH) {
    this.shockTimer = PHYSICS.collisionCooldown;
    this.recoveryTimer = RISK_REWARD.recoveryWindowSec;
    this.shake = 0.72 * severity;
    // Consistent tangential friction scrub + balanced Energy Reservoir spill penalty!
    const scrub = severity > 0.8 ? PHYSICS.hazardSpeedScrub : PHYSICS.wallSpeedScrub;
    const spill = severity > 0.8 ? RISK_REWARD.hazardEnergySpill : RISK_REWARD.softWallEnergySpill;
    this.speed *= 1 - scrub;
    this.arc = Math.max(0, this.arc - spill);
    this.hull = Math.max(15, this.hull - 18 * severity);
    this.conduitStreakTime = 0;
    this.sideChainCount = 0;
    this.chain = 1.0;
    this.shockCount += 1;
    this.sound.playShock();
    this.triggerCallout(`ARC SHOCK  -${spill} EU`, 'crimson', 0.9);
    this.triggerArcPop(`-${spill} EU`, 'crimson', 0.72);
    this.spawnBurst(viewportW * 0.5, viewportH * 0.84, '#ff3855', 22, 420);
  }

  updateRivals(dt, isAttract) {
    const trackLen = this.track.totalLength;
    const segLen = this.track.segmentLength;
    const segs = this.track.segments;
    // Escalating aggression across laps (friendly on Training, fierce on Breaker Finale!)
    const trackDifficulty = this.track.isTraining ? 0.76 : this.track.isFinale ? 1.12 : 1.0;
    const lapAggression = 1.0 + (this.lap - 1) * 0.1;

    for (const r of this.rivals) {
      r.aiTimer -= dt;
      const rSeg = findSegment(this.track, r.z);
      const edgeLimit = (rSeg.widthScale || 1.0) * 0.82;

      // 1. Look-Ahead Hazard, Overheat, Collapse & Rival Collision Avoidance (+2..+7 segments)
      let avoidOffset = null;
      for (let look = 2; look <= 7; look++) {
        const ahead = segs[(rSeg.index + look) % segs.length];
        // Dodge open/warning collapsing deck gaps
        if (ahead.collapsing && (ahead.collapsing.collapsed || ahead.collapsing.warning)) {
          if (r.offset >= ahead.collapsing.xMin - 0.1 && r.offset <= ahead.collapsing.xMax + 0.1) {
            avoidOffset = ahead.collapsing.xMax < 0.45 ? 0.62 : -0.62;
            break;
          }
        }
        // Dodge overheating molten panels
        if (ahead.overheat && r.offset >= ahead.overheat.xMin - 0.08 && r.offset <= ahead.overheat.xMax + 0.08) {
          avoidOffset = ahead.overheat.xMax < 0.3 ? 0.58 : -0.58;
          break;
        }
        // Dodge physical hazards ahead
        if (ahead.sprites && ahead.sprites.length > 0) {
          for (const sp of ahead.sprites) {
            if (!sp.hazard || sp.type === 'plasma_post') continue;
            const hitR = (sp.halfHit || 0.14) + 0.14;
            if (Math.abs(r.offset - sp.offset) < hitR) {
              avoidOffset = sp.offset >= 0 ? Math.max(-edgeLimit, sp.offset - 0.48) : Math.min(edgeLimit, sp.offset + 0.48);
              break;
            }
          }
        }
        if (avoidOffset !== null) break;
      }

      // Rival-vs-rival side spacing avoidance
      if (avoidOffset === null) {
        for (const other of this.rivals) {
          if (other === r) continue;
          const dz = ((other.z - r.z + trackLen) % trackLen);
          if (dz > 0 && dz < segLen * 4 && Math.abs(other.offset - r.offset) < 0.24) {
            avoidOffset = other.offset >= 0 ? -0.46 : 0.46;
            break;
          }
        }
      }

      // 2. Archetype-Driven Lane Strategy & Adaptive Aggression
      if (avoidOffset !== null) {
        r.targetOffset = Math.max(-edgeLimit, Math.min(edgeLimit, avoidOffset));
      } else if (r.aiTimer <= 0) {
        const paceWindow = Math.max(0.32, 0.95 - (r.aggression || 0.75) * 0.35);
        r.aiTimer = paceWindow + Math.random() * 0.65;

        const dzToPlayer = ((r.z - (this.position + this.playerZ) + trackLen * 1.5) % trackLen) - trackLen * 0.5;
        if (!isAttract && r.archetype === 'BLOCKER' && dzToPlayer > 350 && dzToPlayer < 2600 && !this.track.isTraining) {
          // Defensively mirror player's lane ahead to force a daring overtake!
          r.targetOffset = Math.max(-edgeLimit, Math.min(edgeLimit, this.playerX));
          r.boosting = Math.random() < 0.35 * lapAggression;
        } else if (rSeg.route && rSeg.route.isBranch) {
          const preferAmber = r.archetype === 'APEX_HUNTER' ? 0.8 : 0.5;
          r.targetOffset = Math.random() < preferAmber ? -0.56 : 0.56;
          r.boosting = Math.random() < 0.45 * lapAggression;
        } else if (rSeg.route && r.archetype === 'APEX_HUNTER') {
          r.targetOffset = (rSeg.route.xMin + rSeg.route.xMax) * 0.5;
          r.boosting = Math.random() < 0.5 * lapAggression;
        } else if (r.archetype === 'WEAVER') {
          const lanes = [-0.62, -0.22, 0.22, 0.62];
          r.targetOffset = lanes[Math.floor(Math.random() * lanes.length)];
          r.boosting = Math.random() < 0.28 * lapAggression;
        } else if (r.archetype === 'SLIPSTREAM') {
          r.targetOffset = (Math.random() - 0.5) * 0.45;
          r.boosting = this.lap >= 2 && Math.random() < 0.42 * lapAggression;
        } else {
          r.targetOffset = (Math.random() - 0.5) * 0.95;
          r.boosting = Math.random() < 0.22 * lapAggression;
        }
      }

      const prevOffset = r.offset;
      const agility = r.laneAgility || 2.4;
      r.offset += (r.targetOffset - r.offset) * Math.min(1, dt * agility);
      r.offset = Math.max(-edgeLimit, Math.min(edgeLimit, r.offset));
      r.steerVisual = Math.max(-1, Math.min(1, (r.offset - prevOffset) * 28));

      const rubberBand = isAttract
        ? 0
        : Math.max(-1400, Math.min(1750, (this.totalDistance - r.totalDistance) * 0.036));
      const targetSpd =
        GAME_CONFIG.maxSpeed *
          (0.75 + r.skill * 0.22) *
          trackDifficulty *
          (1 + (this.lap - 1) * 0.035) +
        (r.boosting ? 2000 * (r.aggression || 0.8) : 0) +
        rubberBand;
      r.speed += (targetSpd - r.speed) * Math.min(1, dt * 2.7);

      const d = r.speed * dt;
      r.z = (r.z + d) % trackLen;
      r.totalDistance += d;

      // Momentum-exchange collision impulse between player & rival
      if (!isAttract && this.mode === 'racing') {
        const dz = Math.abs(
          ((r.z - (this.position + this.playerZ) + trackLen * 1.5) % trackLen) -
            trackLen * 0.5
        );
        if (dz < 220 && Math.abs(r.offset - this.playerX) < 0.24) {
          const push = Math.sign(this.playerX - r.offset) || 1;
          this.lateralVel += push * PHYSICS.rivalBounceImpulse;
          this.playerX += push * 0.14;
          r.offset -= push * 0.14;
          r.speed *= 1 - PHYSICS.rivalSpeedLoss * 0.6;
          this.speed *= 1 - PHYSICS.rivalSpeedLoss;
          this.shake = Math.max(this.shake, 0.34);
        }
      }
    }
  }

  updateRank() {
    let ahead = 0;
    for (const r of this.rivals) {
      if (r.totalDistance > this.totalDistance) ahead++;
    }
    this.rank = ahead + 1;
  }

  finishRace() {
    this.mode = 'finished';
    this.boosting = false;
    this.updateRank();
    if (this.rank <= 3) {
      this.sound.playLap(true);
    } else {
      this.sound.playDeplete();
    }

    const all = [
      { name: `${this.craft.name} (YOU)`, totalDistance: this.totalDistance, time: this.raceTime, isPlayer: true },
      ...this.rivals.map((r) => ({
        name: r.name,
        totalDistance: r.totalDistance,
        time:
          this.raceTime +
          (this.totalDistance - r.totalDistance) / Math.max(4000, r.speed),
        isPlayer: false,
      })),
    ];
    all.sort((a, b) => b.totalDistance - a.totalDistance);
    this.standings = all.map((entry, idx) => ({
      rank: idx + 1,
      name: entry.name,
      isPlayer: entry.isPlayer,
      time: entry.isPlayer ? this.raceTime : Math.max(this.raceTime + 0.35 * idx, entry.time),
    }));
    const playerStanding = this.standings.find((s) => s.isPlayer);
    if (playerStanding) this.rank = playerStanding.rank;
  }

  getDisplaySpeed() {
    return Math.round(this.speed * GAME_CONFIG.speedToKmh);
  }

  getEnergyRoutePercent() {
    if (this.raceTime <= 0.1) return 0;
    return Math.min(100, Math.round((this.energyRouteTime / this.raceTime) * 100));
  }
}
