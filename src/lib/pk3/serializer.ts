import type { Pk3Document, Pk3EditableData, Pk3MoveSlot } from '../../types/pk3.ts';
import { computeChecksum, getSubstructureOffsets, xorSubstructures } from './crypto.ts';

/**
 * Compact move slots so non-zero moves come first with no gaps,
 * keeping each move's PP and PP Ups aligned.
 */
export function compactMoveSlots(
  moves: [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot],
): [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot] {
  const active = moves.filter((m) => m.moveId > 0);
  const compacted: Pk3MoveSlot[] = [...active];
  while (compacted.length < 4) {
    compacted.push({ moveId: 0, pp: 0, ppUps: 0 });
  }
  return compacted as [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot];
}

/**
 * Calculate max PP for a move given its base PP and PP Ups (0..3).
 */
export function calculateMaxPp(basePp: number, ppUps: number): number {
  const clampedUps = Math.max(0, Math.min(3, ppUps));
  return Math.floor((basePp * (5 + clampedUps)) / 5);
}

/**
 * Serialize edited EVs, Moves (+ PP & PP Bonuses), and Held Item back into a
 * valid, encrypted, checksum-verified 80-byte PC Box .pk3 Uint8Array.
 *
 * All read-only fields (PID, OTID, Nickname, OT Name, IVs, Origin, Ribbons, EXP, Species, etc.)
 * remain byte-for-byte identical to the original document.
 */
export function serializePk3(doc: Pk3Document, edited: Pk3EditableData): Uint8Array {
  const out80 = doc.raw80.slice();
  const decrypted48 = doc.decrypted48.slice();

  const headerView = new DataView(out80.buffer, out80.byteOffset, 80);
  const subView = new DataView(decrypted48.buffer, decrypted48.byteOffset, 48);
  const offsets = doc.readOnly.isEncrypted
    ? getSubstructureOffsets(doc.readOnly.pid)
    : { G: 0, A: 12, E: 24, M: 36 };

  // 1. Update Growth: Held Item (0x02) & PP Bonuses (0x08)
  subView.setUint16(offsets.G + 0x02, edited.heldItemId & 0xffff, true);

  const compactedMoves = compactMoveSlots(edited.moves);
  let ppBonuses = 0;
  for (let i = 0; i < 4; i++) {
    const slot = compactedMoves[i]!;
    const ups = slot.moveId > 0 ? Math.max(0, Math.min(3, slot.ppUps)) : 0;
    ppBonuses |= (ups & 0x03) << (i * 2);
  }
  subView.setUint8(offsets.G + 0x08, ppBonuses & 0xff);

  // 2. Update Attacks: Move IDs (0x00..0x07) & PPs (0x08..0x0B)
  for (let i = 0; i < 4; i++) {
    const slot = compactedMoves[i]!;
    subView.setUint16(offsets.A + i * 2, slot.moveId & 0xffff, true);
    subView.setUint8(offsets.A + 0x08 + i, slot.moveId > 0 ? slot.pp & 0xff : 0);
  }

  // 3. Update EVs (Gen 3 order: HP, Atk, Def, Spe, SpA, SpD)
  subView.setUint8(offsets.E + 0x00, Math.max(0, Math.min(255, edited.evs.hp)));
  subView.setUint8(offsets.E + 0x01, Math.max(0, Math.min(255, edited.evs.atk)));
  subView.setUint8(offsets.E + 0x02, Math.max(0, Math.min(255, edited.evs.def)));
  subView.setUint8(offsets.E + 0x03, Math.max(0, Math.min(255, edited.evs.spe)));
  subView.setUint8(offsets.E + 0x04, Math.max(0, Math.min(255, edited.evs.spa)));
  subView.setUint8(offsets.E + 0x05, Math.max(0, Math.min(255, edited.evs.spd)));

  // 4. Recompute Checksum & write to 0x1C
  const newChecksum = computeChecksum(decrypted48);
  headerView.setUint16(0x1c, newChecksum, true);

  // 5. Write 48-byte substructure block (encrypt only if source was encrypted)
  const block48 = doc.readOnly.isEncrypted
    ? xorSubstructures(decrypted48, doc.readOnly.pid, doc.readOnly.otid)
    : decrypted48;
  out80.set(block48, 0x20);

  return out80;
}
