// ENERGY CIRCUIT — Main Entry, Input, HUD Telemetry & Minimap

import { CRAFT_PRESETS, GAME_CONFIG, COSMETIC_LIVERIES, COSMETIC_CHAMBERS, COSMETIC_TRAILS } from './constants.js';
import { buildHeliosLoop, buildTrainingCircuit, buildSplitStreamHighway, buildVoltageOverview, buildReactorRun, buildBreakerFinale } from './track.js';
import { generateTrack, GENERATOR_PRESETS } from './generator.js';
import { ProgressStore, CRAFT_UNLOCK_REQUIREMENTS, ACHIEVEMENT_DEFS } from './progress.js';
import { SoundEngine } from './audio.js';
import { RaceEngine } from './engine.js';
import { RaceRenderer } from './renderer.js';

const $ = (id) => document.getElementById(id);

const els = {
  canvas: $('game-canvas'),
  minimap: $('minimap-canvas'),
  hud: $('hud'),
  titleScreen: $('title-screen'),
  pauseScreen: $('pause-screen'),
  finishScreen: $('finish-screen'),
  countdownOverlay: $('countdown-overlay'),
  countdownText: $('countdown-text'),
  craftCards: $('craft-cards'),
  cosmeticsBar: $('cosmetics-bar'),
  trackPills: $('track-pills'),
  // Vignettes
  vigBoost: $('vignette-boost'),
  vigConduit: $('vignette-conduit'),
  vigShock: $('vignette-shock'),
  // HUD fields
  pos: $('hud-pos'),
  lap: $('hud-lap'),
  time: $('hud-time'),
  score: $('hud-score'),
  scoreLabel: $('hud-score-label'),
  dist: $('hud-dist'),
  obj: $('hud-obj'),
  collisionWarn: $('collision-warning'),
  boostReady: $('hud-boost-ready'),
  section: $('hud-section'),
  callout: $('hud-callout'),
  achToast: $('achievement-toast'),
  achTitle: $('ach-title'),
  achSub: $('ach-sub'),
  hullVal: $('hud-hull-val'),
  hullFill: $('hud-hull-fill'),
  chainBadge: $('chain-badge'),
  chain: $('hud-chain'),
  arcCore: $('arc-core'),
  arcPop: $('hud-arc-pop'),
  arcStatus: $('hud-arc-status'),
  arcPct: $('hud-arc-pct'),
  arcFill: $('hud-arc-fill'),
  conduitState: $('hud-conduit-state'),
  speed: $('hud-speed'),
  boostTag: $('hud-boost-tag'),
  speedFill: $('hud-speed-fill'),
  // Results
  resPos: $('res-pos'),
  resTime: $('res-time'),
  resBest: $('res-best'),
  resMaxSpeed: $('res-maxspeed'),
  resRoute: $('res-route'),
  resChain: $('res-chain'),
  resShocks: $('res-shocks'),
  resCells: $('res-cells'),
  resNearMiss: $('res-nearmiss'),
  resOverflow: $('res-overflow'),
  resStandings: $('res-standings'),
  // Buttons
  btnStart: $('btn-start'),
  btnMute: $('btn-mute'),
  btnPause: $('btn-pause'),
  btnResume: $('btn-resume'),
  btnRestartPause: $('btn-restart-pause'),
  btnQuit: $('btn-quit'),
  btnNextLevel: $('btn-next-level'),
  btnRaceAgain: $('btn-race-again'),
  btnBackTitle: $('btn-back-title'),
};

const minimapCtx = els.minimap.getContext('2d');
const sound = new SoundEngine();
const progress = new ProgressStore();
const engine = new RaceEngine(sound);
const renderer = new RaceRenderer(els.canvas);

let selectedCraftId = CRAFT_PRESETS[0].id;
let selectedTrackId = 'helios_loop';
let prevMode = engine.mode;
let lastCountdownShown = '';

const TRACK_OPTIONS = [
  { id: 'training', label: '01 · TRAINING' },
  { id: 'split_stream', label: '02 · SPLIT STREAM' },
  { id: 'voltage_overview', label: '03 · VOLTAGE OVERVIEW' },
  { id: 'reactor_run', label: '04 · REACTOR RUN' },
  { id: 'breaker', label: '05 · BREAKER' },
  { id: 'helios_loop', label: '06 · HELIOS LOOP' },
  { id: 'volt_canyon', label: '07 · VOLT CANYON' },
  { id: 'apex_sector', label: '08 · RANDOM GEN' },
];

function createSelectedTrack(id) {
  if (id === 'training') return buildTrainingCircuit();
  if (id === 'split_stream') return buildSplitStreamHighway();
  if (id === 'voltage_overview') return buildVoltageOverview();
  if (id === 'reactor_run') return buildReactorRun();
  if (id === 'breaker') return buildBreakerFinale();
  if (id === 'volt_canyon') return generateTrack(GENERATOR_PRESETS.volt_canyon);
  if (id === 'apex_sector') return generateTrack({ ...GENERATOR_PRESETS.apex_sector, seed: undefined });
  return buildHeliosLoop();
}

function updateChampBar() {
  const lvlEl = $('cp-levels');
  const cellEl = $('cp-cells');
  const spdEl = $('cp-speed');
  const achEl = $('cp-ach');
  if (lvlEl) lvlEl.textContent = `${progress.getCompletedChampionshipCount()}/5`;
  if (cellEl) cellEl.textContent = `${progress.data.totalEnergyCells}`;
  if (spdEl) spdEl.textContent = `${progress.data.topSpeedRecord} KM/H`;
  if (achEl) achEl.textContent = `${progress.data.achievements.length}/${ACHIEVEMENT_DEFS.length}`;
}

function buildTrackSelector() {
  if (!els.trackPills) return;
  els.trackPills.innerHTML = '';
  for (const opt of TRACK_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const cleared = Boolean(progress.data.completedLevels[opt.id]);
    const medal = progress.getMedal(opt.id);
    btn.className = `track-pill${opt.id === selectedTrackId ? ' selected' : ''}${cleared ? ' cleared' : ''}`;
    btn.textContent = cleared ? `✓ ${opt.label}${medal === 'GOLD' ? ' ★' : ''}` : opt.label;
    btn.addEventListener('click', () => {
      selectedTrackId = opt.id;
      engine.setTrack(createSelectedTrack(opt.id));
      buildTrackSelector();
    });
    els.trackPills.appendChild(btn);
  }
  updateChampBar();
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec * 100) % 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function ordinal(n) {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

// Render selectable craft chassis cards with persistent unlock gating
function buildCraftSelector() {
  els.craftCards.innerHTML = '';
  for (const craft of CRAFT_PRESETS) {
    const unlocked = progress.isCraftUnlocked(craft.id);
    const req = CRAFT_UNLOCK_REQUIREMENTS[craft.id];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `craft-card${craft.id === selectedCraftId ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
    card.innerHTML = `
      <div class="craft-top">
        <span class="craft-name">${craft.name}</span>
        <span class="craft-swatch" style="background: linear-gradient(90deg, ${craft.primary}, ${craft.secondary})"></span>
      </div>
      <div class="craft-role">${craft.role}</div>
      <div class="craft-stat-row"><span>SPEED</span><div class="mini-bar"><div style="width:${craft.stats.speed}%"></div></div></div>
      <div class="craft-stat-row"><span>ACCEL</span><div class="mini-bar"><div style="width:${craft.stats.accel}%"></div></div></div>
      <div class="craft-stat-row"><span>GRIP</span><div class="mini-bar"><div style="width:${craft.stats.grip}%"></div></div></div>
      <div class="craft-stat-row"><span>ARC</span><div class="mini-bar"><div style="width:${craft.stats.arc}%"></div></div></div>
      ${unlocked ? '' : `<div class="lock-tag">LOCKED · ${req ? req.label : 'EARN IN RACE'}</div>`}
    `;
    card.addEventListener('click', () => {
      if (!unlocked) return;
      selectedCraftId = craft.id;
      engine.setCraft(craft.id);
      buildCraftSelector();
    });
    els.craftCards.appendChild(card);
  }
}

function startNewRace() {
  sound.unlock();
  sound.setEnvironment(selectedTrackId);
  sound.startMusic();
  engine.setCraft(selectedCraftId);
  if (selectedTrackId === 'apex_sector') {
    engine.setTrack(createSelectedTrack('apex_sector'));
  }
  engine.startRace();
  els.titleScreen.classList.add('hidden');
  els.pauseScreen.classList.add('hidden');
  els.finishScreen.classList.add('hidden');
  els.hud.classList.remove('hidden');
  els.hud.setAttribute('aria-hidden', 'false');
}

function showTitle() {
  sound.stopMusic();
  engine.returnToAttract();
  els.titleScreen.classList.remove('hidden');
  els.pauseScreen.classList.add('hidden');
  els.finishScreen.classList.add('hidden');
  els.countdownOverlay.classList.add('hidden');
  els.hud.classList.add('hidden');
  els.hud.setAttribute('aria-hidden', 'true');
  els.vigBoost.style.opacity = '0';
  els.vigConduit.style.opacity = '0';
  els.vigShock.style.opacity = '0';
}

function computePerformanceGrade(eng) {
  let pts = 0;
  if (eng.rank === 1) pts += 45;
  else if (eng.rank <= 3) pts += 30;
  else pts += 12;
  pts += Math.min(25, eng.getEnergyRoutePercent() * 0.6);
  pts += Math.min(20, (eng.peakChain - 1) * 10);
  pts -= Math.min(20, eng.shockCount * 4);
  if (pts >= 74) return 'S';
  if (pts >= 56) return 'A';
  if (pts >= 38) return 'B';
  return 'C';
}

function getFailureFeedback(eng) {
  if (eng.shockCount >= 4) return 'TOO MANY ARC SHOCKS SPILLED YOUR ENERGY · STEER CLEAR OF CRIMSON GATES';
  if (eng.getEnergyRoutePercent() < 18) return 'LOW CONDUIT TIME · HUG AMBER SIDE LANES TO CHARGE FASTER BURSTS';
  if (eng.burstsTriggered < 2) return 'UNUSED RESERVE · TAP SPACE TO CONVERT 25 EU INTO SURGE BURSTS';
  return 'CLOSE FINISH · CHAIN SIDE-LANE SUPER CELLS FOR EXTENDED OVERDRIVE';
}

function showFinishScreen() {
  sound.stopMusic();
  const outcome = progress.recordRace(selectedTrackId, {
    rank: engine.rank,
    raceTime: engine.raceTime,
    score: engine.score,
    cellsCollected: engine.cellsCollected,
    superCellsCollected: engine.superCellsCollected,
    nearMissCount: engine.nearMissCount,
    maxSpeedKmh: engine.maxSpeedKmh,
    peakChain: engine.peakChain,
  });
  buildTrackSelector();
  buildCraftSelector();
  buildCosmeticsBar();
  els.finishScreen.classList.remove('hidden');

  const isVictory = engine.rank <= 3;
  const finishCard = $('finish-card');
  const resBanner = $('res-banner');
  const resRankLabel = $('res-rank-label');
  const resGrade = $('res-grade');
  const resGradeBadge = $('res-grade-badge');
  const resFeedback = $('res-feedback');
  const resUnlocks = $('res-unlocks');

  if (finishCard) {
    finishCard.className = `modal-card finish-card ${isVictory ? 'victory' : 'defeat'}`;
  }
  if (resBanner) {
    resBanner.textContent =
      engine.rank === 1
        ? `CHAMPIONSHIP VICTORY · ${engine.track.name}`
        : isVictory
        ? `PODIUM FINISH · ${engine.track.name}`
        : `SYSTEM OVERRUN · ${engine.track.name}`;
  }
  if (resRankLabel) {
    resRankLabel.textContent = isVictory ? 'VICTORY' : 'FINISHED';
  }
  const grade = computePerformanceGrade(engine);
  if (resGrade && resGradeBadge) {
    resGrade.textContent = grade;
    resGradeBadge.className = `grade-badge grade-${grade.toLowerCase()}`;
  }

  // Contextual failure feedback on non-podium finishes
  if (resFeedback) {
    if (!isVictory) {
      resFeedback.textContent = getFailureFeedback(engine);
      resFeedback.classList.remove('hidden');
    } else {
      resFeedback.classList.add('hidden');
    }
  }

  // Show unlocked vehicles, achievements & new personal records
  if (resUnlocks) {
    const badges = [];
    if (outcome.isNewTimeRecord) badges.push('★ NEW BEST TIME');
    if (outcome.isNewScoreRecord) badges.push('★ NEW BEST SCORE');
    for (const c of outcome.newlyUnlockedCrafts) badges.push(`UNLOCKED: ${c}`);
    for (const a of outcome.newlyUnlockedAchievements) badges.push(`ACHIEVEMENT: ${a}`);
    if (badges.length > 0) {
      resUnlocks.innerHTML = badges.map((b) => `<span class="unlock-pill">${b}</span>`).join('');
      resUnlocks.classList.remove('hidden');
    } else {
      resUnlocks.classList.add('hidden');
    }
  }

  // Offer seamless Next Level button through the 5-level championship ladder!
  const nextOrder = ['training', 'split_stream', 'voltage_overview', 'reactor_run', 'breaker'];
  const curIdx = nextOrder.indexOf(selectedTrackId);
  if (els.btnNextLevel) {
    if (isVictory && curIdx >= 0 && curIdx < nextOrder.length - 1) {
      els.btnNextLevel.classList.remove('hidden');
    } else {
      els.btnNextLevel.classList.add('hidden');
    }
  }

  const suffix = outcome.isNewTimeRecord ? ' ★' : '';
  els.resPos.textContent = ordinal(engine.rank);
  els.resTime.textContent = `${formatTime(engine.raceTime)}${suffix}`;
  els.resBest.textContent = formatTime(engine.bestLapTime);
  els.resMaxSpeed.textContent = `${engine.maxSpeedKmh} KM/H`;
  els.resRoute.textContent = `${engine.getEnergyRoutePercent()}%`;
  els.resChain.textContent = `x${engine.peakChain.toFixed(1)}`;
  els.resShocks.textContent = `${engine.shockCount}`;
  if (els.resCells) els.resCells.textContent = `${engine.cellsCollected} / ${engine.superCellsCollected}`;
  if (els.resNearMiss) els.resNearMiss.textContent = `${engine.nearMissCount}`;
  if (els.resOverflow) els.resOverflow.textContent = `${Math.round(engine.overflowWasted)} EU`;

  els.resStandings.innerHTML = engine.standings
    .map(
      (s) => `
      <div class="standing-row${s.isPlayer ? ' player' : ''}">
        <span class="standing-rank">${s.rank}.</span>
        <span>${s.name}</span>
        <span class="standing-time">${formatTime(s.time)}</span>
      </div>`
    )
    .join('');
}

function drawMinimap() {
  const ctx = minimapCtx;
  const w = els.minimap.width;
  const h = els.minimap.height;
  const pts = engine.track.minimapPoints;
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const sx = w * 0.42;
  const sy = h * 0.4;

  // Base loop track line
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(150, 178, 208, 0.42)';
  ctx.beginPath();
  pts.forEach((p, idx) => {
    const px = cx + p.x * sx;
    const py = cy + p.y * sy;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();

  // Highlight glowing Energy Route sections on minimap
  ctx.lineWidth = 4.2;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!p.hasRoute) continue;
    const next = pts[(i + 1) % pts.length];
    ctx.strokeStyle = p.routeColor || '#ffae2b';
    ctx.beginPath();
    ctx.moveTo(cx + p.x * sx, cy + p.y * sy);
    ctx.lineTo(cx + next.x * sx, cy + next.y * sy);
    ctx.stroke();
  }

  // Helper to get point on minimap for track z
  const pointForZ = (z) => {
    const frac = (((z % engine.track.totalLength) + engine.track.totalLength) % engine.track.totalLength) / engine.track.totalLength;
    const idx = Math.min(pts.length - 1, Math.floor(frac * pts.length));
    return pts[idx];
  };

  // Illuminated checkpoint gates on minimap
  if (engine.track.checkpoints) {
    for (const cp of engine.track.checkpoints) {
      const idx = Math.min(pts.length - 1, Math.floor(cp.frac * pts.length));
      const p = pts[idx];
      ctx.fillStyle = cp.color;
      ctx.beginPath();
      ctx.arc(cx + p.x * sx, cy + p.y * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Rival blips
  ctx.fillStyle = 'rgba(255, 110, 110, 0.85)';
  for (const r of engine.rivals) {
    const p = pointForZ(r.z);
    ctx.beginPath();
    ctx.arc(cx + p.x * sx, cy + p.y * sy, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player blip
  const pp = pointForZ(engine.position);
  ctx.fillStyle = '#2ae8ff';
  ctx.shadowColor = '#2ae8ff';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(cx + pp.x * sx, cy + pp.y * sy, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function updateHud() {
  if (engine.mode === 'attract') return;

  els.pos.textContent = String(engine.rank);
  els.lap.textContent = String(Math.min(engine.lap, GAME_CONFIG.totalLaps));
  els.time.textContent = formatTime(engine.raceTime);
  if (els.score) els.score.textContent = engine.score.toLocaleString();
  if (els.dist) els.dist.textContent = `${(engine.totalDistance / 16000).toFixed(1)} KM`;
  if (els.obj) els.obj.textContent = `${engine.cellsCollected}/15`;
  if (els.collisionWarn) {
    if (engine.collisionWarning) {
      els.collisionWarn.textContent = `▲ ${engine.collisionWarning}`;
      els.collisionWarn.classList.remove('hidden');
    } else {
      els.collisionWarn.classList.add('hidden');
    }
  }
  if (els.boostReady) {
    const canBurst = engine.depleteLockTimer <= 0 && engine.arc >= 25;
    els.boostReady.textContent =
      engine.depleteLockTimer > 0
        ? 'LOCKED'
        : canBurst
        ? 'BOOST READY'
        : 'LOW EU';
    els.boostReady.className = `boost-ready-chip${engine.depleteLockTimer > 0 ? ' locked' : canBurst ? ' ready' : ''}`;
  }
  if (els.scoreLabel) {
    els.scoreLabel.textContent = engine.scoreBoostTimer > 0 ? '2x SCORE' : 'SCORE';
    els.scoreLabel.style.color = engine.scoreBoostTimer > 0 ? '#ffe066' : '';
  }
  if (els.achToast) {
    if (engine.achievement) {
      els.achTitle.textContent = engine.achievement.title;
      els.achSub.textContent = engine.achievement.sub;
      els.achToast.classList.remove('hidden');
    } else {
      els.achToast.classList.add('hidden');
    }
  }
  els.section.textContent = engine.lastSection || 'HELIOS LOOP';

  const kmh = engine.getDisplaySpeed();
  els.speed.textContent = String(kmh);
  const boostingNow = engine.boosting || engine.padBoostTimer > 0;
  els.speed.classList.toggle('boost', boostingNow);
  els.boostTag.textContent = engine.boosting
    ? 'OVERDRIVE'
    : engine.padBoostTimer > 0
    ? 'SURGE'
    : engine.inConduit
    ? 'CONDUIT'
    : 'STD';
  els.speedFill.style.width = `${Math.min(100, (kmh / GAME_CONFIG.maxDisplayKmh) * 100)}%`;

  // Strategic ARC Reservoir (100 EU limited capacity)
  const arcEu = Math.round(engine.arc);
  const isDepleted = engine.depleteLockTimer > 0;
  const isLow = arcEu < 25 && !isDepleted;
  const isCharging = engine.arcCharging || engine.inConduit;

  els.arcPct.textContent = `${arcEu}/100 EU`;
  els.arcFill.style.width = `${arcEu}%`;
  els.arcFill.classList.toggle('boosting', boostingNow);
  els.arcFill.classList.toggle('charging', isCharging && !boostingNow);
  els.arcFill.classList.toggle('low', isLow || isDepleted);

  if (els.arcCore) {
    els.arcCore.classList.toggle('charging', isCharging && !boostingNow);
    els.arcCore.classList.toggle('low-energy', isLow);
    els.arcCore.classList.toggle('depleted', isDepleted);
  }

  if (els.arcPop) {
    if (engine.arcPop) {
      els.arcPop.textContent = engine.arcPop.text;
      els.arcPop.className = `arc-pop${engine.arcPop.tone === 'gold' ? ' gold' : engine.arcPop.tone === 'crimson' ? ' crimson' : ''}`;
    } else {
      els.arcPop.classList.add('hidden');
    }
  }

  els.arcStatus.textContent = isDepleted
    ? `COOLDOWN ${engine.depleteLockTimer.toFixed(1)}S`
    : engine.boosting
    ? 'OVERDRIVE DRAIN'
    : arcEu >= 99
    ? 'RESERVOIR FULL'
    : arcEu >= GAME_CONFIG.arcBoostMin
    ? 'BOOST READY'
    : isLow
    ? 'LOW ENERGY'
    : 'CHARGING ARC';

  if (engine.inConduit && engine.activeRoute) {
    els.conduitState.textContent = engine.activeRoute.label;
    els.conduitState.className = 'state-chip locked';
  } else if (boostingNow) {
    els.conduitState.textContent = 'SURGE VELOCITY';
    els.conduitState.className = 'state-chip overdrive';
  } else if (engine.drafting) {
    els.conduitState.textContent = 'SLIPSTREAM +ARC';
    els.conduitState.className = 'state-chip overdrive';
  } else {
    els.conduitState.textContent = 'SAFE LINE';
    els.conduitState.className = 'state-chip';
  }

  // Hull & Chain
  const hullPct = Math.round(engine.hull);
  els.hullVal.textContent = `${hullPct}%`;
  els.hullFill.style.width = `${hullPct}%`;
  els.hullFill.style.background =
    hullPct < 35
      ? 'linear-gradient(90deg, #b3122b, #ff3855)'
      : 'linear-gradient(90deg, #0b8ba8, #2ae8ff)';

  els.chain.textContent = `x${engine.chain.toFixed(1)}`;
  els.chainBadge.classList.toggle('active', engine.chain > 1.0);

  // Event callout banner
  if (engine.callout) {
    els.callout.textContent = engine.callout.text;
    els.callout.className = `callout-banner ${engine.callout.tone === 'cyan' ? 'cyan' : engine.callout.tone === 'crimson' ? 'crimson' : ''}`;
  } else {
    els.callout.classList.add('hidden');
  }

  // Vignettes
  els.vigBoost.style.opacity = boostingNow ? '0.95' : '0';
  els.vigConduit.style.opacity = engine.inConduit && !boostingNow ? '0.75' : '0';
  els.vigShock.style.opacity = engine.shockTimer > 0 ? String(Math.min(1, engine.shockTimer * 2.8)) : '0';

  // Countdown text
  if (engine.mode === 'countdown') {
    const label = Math.ceil(engine.countdownTimer) > 0 ? String(Math.ceil(engine.countdownTimer)) : 'GO!';
    els.countdownOverlay.classList.remove('hidden');
    if (label !== lastCountdownShown) {
      lastCountdownShown = label;
      els.countdownText.textContent = label;
      els.countdownText.className = `countdown-text${label === 'GO!' ? ' go' : ''}`;
      els.countdownText.style.animation = 'none';
      void els.countdownText.offsetWidth;
      els.countdownText.style.animation = '';
    }
  } else {
    els.countdownOverlay.classList.add('hidden');
    lastCountdownShown = '';
  }

  drawMinimap();
}

// Input listeners
function handleKey(e, down) {
  const code = e.code;
  if (
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
  ) {
    e.preventDefault();
  }

  if (down) sound.unlock();

  if (code === 'ArrowLeft' || code === 'KeyA') engine.input.left = down;
  if (code === 'ArrowRight' || code === 'KeyD') engine.input.right = down;
  if (code === 'ArrowUp' || code === 'KeyW') engine.input.up = down;
  if (code === 'ArrowDown' || code === 'KeyS') engine.input.down = down;
  if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyQ' || code === 'KeyE') {
    engine.input.drift = down;
  }
  if (code === 'Space') engine.input.boost = down;

  if (!down) return;

  if (code === 'KeyM') {
    const muted = sound.toggleMute();
    els.btnMute.textContent = muted ? 'OFF' : 'SFX';
  }
  if (code === 'Escape' || code === 'KeyP') {
    if (engine.mode === 'racing' || engine.mode === 'paused') {
      engine.togglePause();
      els.pauseScreen.classList.toggle('hidden', engine.mode !== 'paused');
    }
  }
  if (code === 'KeyR' && (engine.mode === 'racing' || engine.mode === 'finished' || engine.mode === 'paused')) {
    startNewRace();
  }
  if (code === 'Enter' && engine.mode === 'attract') {
    startNewRace();
  }
}

window.addEventListener('keydown', (e) => handleKey(e, true));
window.addEventListener('keyup', (e) => handleKey(e, false));
window.addEventListener('resize', () => renderer.resize());

// Button bindings
els.btnStart.addEventListener('click', startNewRace);
if (els.btnNextLevel) {
  els.btnNextLevel.addEventListener('click', () => {
    const nextOrder = ['training', 'split_stream', 'voltage_overview', 'reactor_run', 'breaker'];
    const curIdx = nextOrder.indexOf(selectedTrackId);
    if (curIdx >= 0 && curIdx < nextOrder.length - 1) {
      selectedTrackId = nextOrder[curIdx + 1];
      engine.setTrack(createSelectedTrack(selectedTrackId));
      buildTrackSelector();
    }
    startNewRace();
  });
}
els.btnRaceAgain.addEventListener('click', startNewRace);
els.btnRestartPause.addEventListener('click', startNewRace);
els.btnQuit.addEventListener('click', showTitle);
els.btnBackTitle.addEventListener('click', showTitle);
els.btnResume.addEventListener('click', () => {
  engine.togglePause();
  els.pauseScreen.classList.add('hidden');
});
els.btnPause.addEventListener('click', () => {
  engine.togglePause();
  els.pauseScreen.classList.toggle('hidden', engine.mode !== 'paused');
});
els.btnMute.addEventListener('click', () => {
  sound.unlock();
  const muted = sound.toggleMute();
  els.btnMute.textContent = muted ? 'OFF' : 'SFX';
});

// Fixed-timestep simulation loop
let lastFrameTime = performance.now();
let accumulator = 0;

function frame(now) {
  const frameDt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  accumulator += frameDt;

  while (accumulator >= GAME_CONFIG.fixedDt) {
    engine.step(GAME_CONFIG.fixedDt, renderer.width, renderer.height);
    accumulator -= GAME_CONFIG.fixedDt;
  }

  renderer.render(engine);
  updateHud();

  if (prevMode !== engine.mode) {
    if (engine.mode === 'finished') {
      showFinishScreen();
    }
    prevMode = engine.mode;
  }

  requestAnimationFrame(frame);
}

function buildCosmeticsBar() {
  if (!els.cosmeticsBar) return;
  const eq = progress.data.equipped || { livery: 'stock', chamber: 'dual_tube', trail: 'cyan_arc' };
  engine.setCosmetics(eq);
  els.cosmeticsBar.innerHTML = '';

  const groups = [
    { slot: 'livery', prefix: 'LIVERY', items: COSMETIC_LIVERIES },
    { slot: 'chamber', prefix: 'CORE', items: COSMETIC_CHAMBERS },
    { slot: 'trail', prefix: 'TRAIL', items: COSMETIC_TRAILS },
  ];

  for (const g of groups) {
    for (const item of g.items) {
      const unlocked = progress.isCosmeticUnlocked(item.reqAch);
      const selected = eq[g.slot] === item.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cosmetic-pill${selected ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      btn.textContent = unlocked ? `${g.prefix}: ${item.label}` : `🔒 ${item.label}`;
      btn.title = unlocked ? `Equip ${item.label}` : `Unlock via achievement: ${item.reqAch}`;
      btn.addEventListener('click', () => {
        if (!unlocked) return;
        progress.equipCosmetic(g.slot, item.id);
        engine.setCosmetics(progress.data.equipped);
        buildCosmeticsBar();
      });
      els.cosmeticsBar.appendChild(btn);
    }
  }
}

buildTrackSelector();
buildCraftSelector();
buildCosmeticsBar();
requestAnimationFrame(frame);
