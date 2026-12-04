import type { ExpGroup } from '@/data/gen3/speciesMap';

/**
 * Minimum total EXP required to reach level `n` (1..100) for a given Gen 3 EXP group.
 */
export function getMinExpForLevel(level: number, group: ExpGroup): number {
  if (level <= 1) return 0;
  const n = level;
  const n3 = n * n * n;

  switch (group) {
    case 'erratic': {
      if (n < 50) return Math.floor((n3 * (100 - n)) / 50);
      if (n < 68) return Math.floor((n3 * (150 - n)) / 100);
      if (n < 98) return Math.floor((n3 * Math.floor((1911 - 10 * n) / 3)) / 500);
      return Math.floor((n3 * (160 - n)) / 100);
    }
    case 'fast':
      return Math.floor((4 * n3) / 5);
    case 'medium_fast':
      return n3;
    case 'medium_slow':
      return Math.max(0, Math.floor((6 * n3) / 5 - 15 * n * n + 100 * n - 140));
    case 'slow':
      return Math.floor((5 * n3) / 4);
    case 'fluctuating': {
      if (n < 15) return Math.floor((n3 * (Math.floor((n + 1) / 3) + 24)) / 50);
      if (n < 36) return Math.floor((n3 * (n + 14)) / 50);
      return Math.floor((n3 * (Math.floor(n / 2) + 32)) / 50);
    }
  }
}

/**
 * Compute Pokémon level (1..100) from current EXP and species EXP group.
 */
export function getLevelFromExp(exp: number, group: ExpGroup): number {
  let level = 1;
  for (let lv = 2; lv <= 100; lv++) {
    if (exp >= getMinExpForLevel(lv, group)) {
      level = lv;
    } else {
      break;
    }
  }
  return level;
}
