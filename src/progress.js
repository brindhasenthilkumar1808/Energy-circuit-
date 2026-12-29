// ENERGY CIRCUIT — Phase 21: Persistent Championship Progress, Records, Unlocks & Achievements

const STORAGE_KEY = 'energy_circuit_progress_v1';

export const CHAMPIONSHIP_LEVELS = [
  'training',
  'split_stream',
  'voltage_overview',
  'reactor_run',
  'breaker',
];

export const ACHIEVEMENT_DEFS = [
  { id: 'first_finish', label: 'ROOKIE GRADUATE', desc: 'Finish any circuit' },
  { id: 'cell_hoarder', label: 'ENERGY COLLECTOR', desc: 'Collect 30 Energy Cells' },
  { id: 'super_daredevil', label: 'DANGER SEEKER', desc: 'Collect 10 Super Cells' },
  { id: 'speed_demon', label: 'MACH BREAKER', desc: 'Reach 1,200+ KM/H' },
  { id: 'chain_master', label: 'CHAIN MASTER', desc: 'Hit x3.0 Energy Chain' },
  { id: 'champion', label: 'CIRCUIT CHAMPION', desc: 'Clear all 5 championship levels' },
];

export const CRAFT_UNLOCK_REQUIREMENTS = {
  phantom: { label: 'STARTER' },
  lance: { label: 'CLEAR 01 · TRAINING' },
  volt: { label: 'CLEAR 02 · SPLIT STREAM' },
};

function defaultState() {
  return {
    completedLevels: {}, // { [trackId]: true }
    bestRanks: {}, // { [trackId]: number }
    bestTimes: {}, // { [trackId]: number }
    bestScores: {}, // { [trackId]: number }
    unlockedCrafts: ['phantom'],
    equipped: { livery: 'stock', chamber: 'dual_tube', trail: 'cyan_arc' },
    achievements: [],
    totalRaces: 0,
    totalWins: 0,
    totalScore: 0,
    totalEnergyCells: 0,
    totalSuperCells: 0,
    totalNearMisses: 0,
    topSpeedRecord: 0,
    bestChainRecord: 1.0,
  };
}

function safeRead() {
  try {
    if (typeof localStorage === 'undefined') return defaultState();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

function safeWrite(state) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota / sandbox restrictions
  }
}

export class ProgressStore {
  constructor() {
    this.data = safeRead();
  }

  isCraftUnlocked(craftId) {
    return this.data.unlockedCrafts.includes(craftId);
  }

  isCosmeticUnlocked(reqAch) {
    if (!reqAch) return true;
    return this.data.achievements.includes(reqAch);
  }

  equipCosmetic(slot, value) {
    if (!this.data.equipped) {
      this.data.equipped = { livery: 'stock', chamber: 'dual_tube', trail: 'cyan_arc' };
    }
    this.data.equipped[slot] = value;
    safeWrite(this.data);
  }

  getCompletedChampionshipCount() {
    return CHAMPIONSHIP_LEVELS.filter((id) => Boolean(this.data.completedLevels[id])).length;
  }

  getMedal(trackId) {
    const rank = this.data.bestRanks[trackId];
    if (!rank) return null;
    if (rank === 1) return 'GOLD';
    if (rank <= 3) return 'SILVER';
    return 'BRONZE';
  }

  recordRace(trackId, summary) {
    const d = this.data;
    const newlyUnlockedCrafts = [];
    const newlyUnlockedAchievements = [];
    let isNewTimeRecord = false;
    let isNewScoreRecord = false;

    d.totalRaces += 1;
    if (summary.rank === 1) d.totalWins += 1;
    d.totalScore += summary.score || 0;
    d.totalEnergyCells += summary.cellsCollected || 0;
    d.totalSuperCells += summary.superCellsCollected || 0;
    d.totalNearMisses += summary.nearMissCount || 0;
    d.topSpeedRecord = Math.max(d.topSpeedRecord, summary.maxSpeedKmh || 0);
    d.bestChainRecord = Math.max(d.bestChainRecord, summary.peakChain || 1.0);

    // Level completion & personal records
    d.completedLevels[trackId] = true;
    const prevRank = d.bestRanks[trackId];
    if (!prevRank || summary.rank < prevRank) {
      d.bestRanks[trackId] = summary.rank;
    }
    const prevTime = d.bestTimes[trackId];
    if (summary.raceTime > 5 && (!prevTime || summary.raceTime < prevTime)) {
      d.bestTimes[trackId] = summary.raceTime;
      isNewTimeRecord = Boolean(prevTime);
    }
    const prevScore = d.bestScores[trackId];
    if (!prevScore || (summary.score || 0) > prevScore) {
      d.bestScores[trackId] = summary.score || 0;
      isNewScoreRecord = Boolean(prevScore);
    }

    // Unlock vehicles
    if (
      !d.unlockedCrafts.includes('lance') &&
      (d.completedLevels.training || d.totalRaces >= 2)
    ) {
      d.unlockedCrafts.push('lance');
      newlyUnlockedCrafts.push('KR-09 LANCE');
    }
    if (
      !d.unlockedCrafts.includes('volt') &&
      (d.completedLevels.split_stream || d.totalEnergyCells >= 25)
    ) {
      d.unlockedCrafts.push('volt');
      newlyUnlockedCrafts.push('AC-04 VOLT');
    }

    // Cumulative championship achievements
    const grant = (id) => {
      if (!d.achievements.includes(id)) {
        d.achievements.push(id);
        const def = ACHIEVEMENT_DEFS.find((a) => a.id === id);
        if (def) newlyUnlockedAchievements.push(def.label);
      }
    };
    if (d.totalRaces >= 1) grant('first_finish');
    if (d.totalEnergyCells >= 30) grant('cell_hoarder');
    if (d.totalSuperCells >= 10) grant('super_daredevil');
    if (d.topSpeedRecord >= 1200) grant('speed_demon');
    if (d.bestChainRecord >= 3.0) grant('chain_master');
    if (this.getCompletedChampionshipCount() >= CHAMPIONSHIP_LEVELS.length) grant('champion');

    safeWrite(d);
    return {
      isNewTimeRecord,
      isNewScoreRecord,
      newlyUnlockedCrafts,
      newlyUnlockedAchievements,
    };
  }
}
