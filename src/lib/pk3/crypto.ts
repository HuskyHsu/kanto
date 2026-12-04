export type SubstructureKey = 'G' | 'A' | 'E' | 'M';

/**
 * Canonical Gen 3 substructure permutation table indexed by (PID >>> 0) % 24.
 */
export const SUBSTRUCTURE_ORDERS: readonly string[] = [
  'GAEM', 'GAME', 'GEAM', 'GEMA', 'GMAE', 'GMEA',
  'AGEM', 'AGME', 'AEGM', 'AEMG', 'AMGE', 'AMEG',
  'EGAM', 'EGMA', 'EAGM', 'EAMG', 'EMGA', 'EMAG',
  'MGAE', 'MGEA', 'MAGE', 'MAEG', 'MEGA', 'MEAG',
];

/**
 * Return the byte offset (0, 12, 24, 36) within the 48-byte block for a given substructure.
 */
export function getSubstructureOffsets(pid: number): Record<SubstructureKey, number> {
  const orderIndex = (pid >>> 0) % 24;
  const order = SUBSTRUCTURE_ORDERS[orderIndex]!;
  return {
    G: order.indexOf('G') * 12,
    A: order.indexOf('A') * 12,
    E: order.indexOf('E') * 12,
    M: order.indexOf('M') * 12,
  };
}

/**
 * XOR decrypt or encrypt the 48-byte substructure block (0x20..0x4F) using (PID ^ OTID) >>> 0.
 */
export function xorSubstructures(block48: Uint8Array, pid: number, otid: number): Uint8Array {
  if (block48.length !== 48) {
    throw new Error(`Expected 48-byte substructure block, got ${block48.length}`);
  }
  const key = (pid ^ otid) >>> 0;
  const out = new Uint8Array(48);
  const srcView = new DataView(block48.buffer, block48.byteOffset, 48);
  const dstView = new DataView(out.buffer, out.byteOffset, 48);

  for (let offset = 0; offset < 48; offset += 4) {
    const word = srcView.getUint32(offset, true);
    dstView.setUint32(offset, (word ^ key) >>> 0, true);
  }
  return out;
}

/**
 * Compute Gen 3 checksum: sum of 24 little-endian uint16 words in decrypted 48-byte block, mod 0x10000.
 */
export function computeChecksum(decrypted48: Uint8Array): number {
  if (decrypted48.length !== 48) {
    throw new Error(`Expected 48-byte substructure block, got ${decrypted48.length}`);
  }
  const view = new DataView(decrypted48.buffer, decrypted48.byteOffset, 48);
  let sum = 0;
  for (let offset = 0; offset < 48; offset += 2) {
    sum = (sum + view.getUint16(offset, true)) & 0xffff;
  }
  return sum;
}
