import { isValidGen3HeldItem } from '../../data/gen3/items.ts';
import type { DetailedPokemon } from '../../types/pokemon.ts';
import type { Pk3Document, Pk3EditableData, Pk3ValidationResult } from '../../types/pk3.ts';

export const MAX_EV_PER_STAT = 255;
export const MAX_EV_TOTAL = 510;

export function getEvTotal(evs: Pk3EditableData['evs']): number {
  return evs.hp + evs.atk + evs.def + evs.spa + evs.spd + evs.spe;
}

/**
 * Compute allowed move IDs for the current species at its current level:
 * strictly current species level-up moves where !isPreEvo and level <= currentLevel.
 */
export function getAllowedLevelUpMoveIds(
  pokemonDetail: DetailedPokemon,
  currentLevel: number,
): Set<number> {
  const allowed = new Set<number>();
  for (const move of pokemonDetail.levelUpMoves) {
    if (!move.isPreEvo && move.level > 0 && move.level <= currentLevel) {
      allowed.add(move.id);
    }
  }
  return allowed;
}

/**
 * Validate editable changes before serializing back to .pk3.
 */
export function validatePk3Edits(
  doc: Pk3Document,
  edited: Pk3EditableData,
  pokemonDetail: DetailedPokemon | null,
): Pk3ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Validate EVs (0..255 per stat, total <= 510)
  const statEntries = Object.entries(edited.evs) as [keyof Pk3EditableData['evs'], number][];
  for (const [stat, val] of statEntries) {
    if (!Number.isInteger(val) || val < 0 || val > MAX_EV_PER_STAT) {
      errors.push(`${stat.toUpperCase()} 努力值必須介於 0 至 ${MAX_EV_PER_STAT} 之間（目前為 ${val}）。`);
    }
  }
  const evTotal = getEvTotal(edited.evs);
  if (evTotal > MAX_EV_TOTAL) {
    errors.push(`努力值總和不可超過 ${MAX_EV_TOTAL}（目前為 ${evTotal}）。`);
  }

  // 2. Validate Moves
  const nonZeroMoves = edited.moves.filter((m) => m.moveId > 0);
  if (nonZeroMoves.length === 0) {
    errors.push('寶可夢至少必須保留 1 個招式。');
  }

  const seenMoveIds = new Set<number>();
  for (const slot of nonZeroMoves) {
    if (seenMoveIds.has(slot.moveId)) {
      errors.push(`偵測到重複的招式（ID: ${slot.moveId}），寶可夢不可重複習得相同招式。`);
    }
    seenMoveIds.add(slot.moveId);
  }

  if (pokemonDetail) {
    const allowedIds = getAllowedLevelUpMoveIds(pokemonDetail, doc.readOnly.level);
    const originalMoveIds = new Set(doc.editable.moves.map((m) => m.moveId).filter((id) => id > 0));

    for (const slot of nonZeroMoves) {
      const isOriginalMove = originalMoveIds.has(slot.moveId);
      if (!allowedIds.has(slot.moveId)) {
        if (isOriginalMove) {
          warnings.push(
            `原檔案中的招式（ID: ${slot.moveId}）非當前等級（Lv.${doc.readOnly.level}）之本形態升級/回憶招式（可能為招式學習器、遺傳或進化前招式）；若保留將維持原樣。`,
          );
        } else {
          errors.push(
            `招式（ID: ${slot.moveId}）不在當前物種 Lv.${doc.readOnly.level} 的升級／回憶招式範圍內。`,
          );
        }
      }
    }
  }

  // 3. Validate Held Item
  const originalHeldItemId = doc.editable.heldItemId;
  if (
    edited.heldItemId !== originalHeldItemId &&
    !isValidGen3HeldItem(edited.heldItemId)
  ) {
    errors.push(`不支援或非法的第三世代攜帶道具 ID：${edited.heldItemId}。`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
