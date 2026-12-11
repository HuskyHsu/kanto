import { getExpGroupByNationalId, type ExpGroup } from '../../data/gen3/speciesMap.ts';
import type { Pk3Document, Pk3Evs } from '../../types/pk3.ts';
import type { DetailedPokemon, EvolutionNode } from '../../types/pokemon.ts';
import { computeChecksum, getSubstructureOffsets, xorSubstructures } from './crypto.ts';
import { getLevelFromExp } from './exp.ts';
import { parsePk3 } from './parser.ts';

export const BUNDLE_MAGIC_0 = 0x44; // 'D'
export const BUNDLE_VERSION = 0x02;

export const EXP_GROUP_TO_ID: Record<ExpGroup, number> = {
  erratic: 0,
  fast: 1,
  medium_fast: 2,
  medium_slow: 3,
  slow: 4,
  fluctuating: 5,
};

export interface EvolutionMilestone {
  condType: 1 | 2; // 1 = level, 2 = friendship
  condParam: number;
}

export interface QuantizedSprite {
  /** 16 RGB565 colors; index 0 is always 0x0000 (transparent). */
  paletteRgb565: Uint16Array;
  /** 24x24 = 576 4-bit color indices (0..15). */
  indices: Uint8Array;
}

export interface DayCareBundleOptions {
  doc: Pk3Document;
  speciesName: string;
  detail?: DetailedPokemon | null;
  sprite?: QuantizedSprite | null;
}

/**
 * Growth report trailer appended by the watch after the 80-byte .pk3 when exporting.
 * The watch records a baseline at import time and ships only the deltas, so the web
 * never has to keep its own snapshot.
 *
 * Layout (14 bytes, little-endian):
 *   [0]      0x52 ('R')
 *   [1]      version (0x01)
 *   [2..4]   EXP delta (uint24)
 *   [5]      friendship delta (uint8)
 *   [6..11]  EV deltas HP, ATK, DEF, SPA, SPD, SPE (uint8 each)
 *   [12]     consumable pickups eaten (uint8, saturating)
 *   [13]     active days since import (uint8, saturating)
 */
export const REPORT_MAGIC = 0x52;
export const REPORT_VERSION = 0x01;
export const REPORT_TRAILER_LENGTH = 14;
export const PK3_STORED_LENGTH = 80;

export interface WatchReportTrailer {
  expDelta: number;
  friendshipDelta: number;
  evDeltas: Pk3Evs;
  pickups: number;
  days: number;
}

export interface DayCareGrowthReport {
  /** True when the export carried a watch-side growth trailer. */
  hasReport: boolean;
  beforeLevel: number;
  afterLevel: number;
  levelDelta: number;
  beforeExp: number;
  afterExp: number;
  expDelta: number;
  beforeFriendship: number;
  afterFriendship: number;
  friendshipDelta: number;
  beforeEvs: Pk3Evs;
  afterEvs: Pk3Evs;
  evDeltas: Pk3Evs;
  totalEvDelta: number;
  pickups: number;
  days: number;
}

// =========================================================
// Base64 Helpers (Browser + Node compatible)
// =========================================================

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  if (!clean || clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) {
    throw new Error('Base64 格式不正確');
  }
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

// =========================================================
// 24x24 16-Color Quantization & Nibble-RLE
// =========================================================

export function rgb888ToRgb565(r: number, g: number, b: number): number {
  const r5 = (r >> 3) & 0x1f;
  const g6 = (g >> 2) & 0x3f;
  const b5 = (b >> 3) & 0x1f;
  return (r5 << 11) | (g6 << 5) | b5;
}

export function rgb565ToRgbCss(rgb565: number): string {
  const r = ((rgb565 >> 11) & 0x1f) * 8;
  const g = ((rgb565 >> 5) & 0x3f) * 4;
  const b = (rgb565 & 0x1f) * 8;
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Quantize a 24x24 RGBA pixel buffer into 15 opaque RGB565 colors + index 0 transparent.
 * Uses popularity + greedy color-distance merging so sprites stay crisp within 15 colors.
 */
export function quantizeSpriteTo16Colors(
  rgba: Uint8ClampedArray,
  width = 24,
  height = 24,
): QuantizedSprite {
  const totalPixels = width * height;
  if (rgba.length < totalPixels * 4) {
    throw new Error(`RGBA buffer too small: expected ${totalPixels * 4}, got ${rgba.length}`);
  }

  // Bucket opaque pixels into RGB444 keys to group near-identical shades first
  const buckets = new Map<number, { rSum: number; gSum: number; bSum: number; count: number }>();
  const pixelRgb: ([number, number, number] | null)[] = new Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const off = i * 4;
    const r = rgba[off]!;
    const g = rgba[off + 1]!;
    const b = rgba[off + 2]!;
    const a = rgba[off + 3]!;
    if (a < 128) {
      pixelRgb[i] = null;
      continue;
    }
    pixelRgb[i] = [r, g, b];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = buckets.get(key);
    if (existing) {
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.count += 1;
    } else {
      buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
    }
  }

  // Sort buckets by frequency descending and select up to 15 representative colors
  const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  const chosenRgb: [number, number, number][] = [];

  for (const bucket of sorted) {
    const r = Math.round(bucket.rSum / bucket.count);
    const g = Math.round(bucket.gSum / bucket.count);
    const b = Math.round(bucket.bSum / bucket.count);
    if (chosenRgb.length < 15) {
      chosenRgb.push([r, g, b]);
    }
  }

  const paletteRgb565 = new Uint16Array(16);
  paletteRgb565[0] = 0x0000; // index 0 reserved for transparent
  for (let i = 0; i < chosenRgb.length; i++) {
    const [r, g, b] = chosenRgb[i]!;
    // Avoid 0x0000 collision with transparent index 0
    const c565 = rgb888ToRgb565(r, g, b);
    paletteRgb565[i + 1] = c565 === 0 ? 0x0841 : c565;
  }

  const indices = new Uint8Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const rgb = pixelRgb[i];
    if (!rgb || chosenRgb.length === 0) {
      indices[i] = 0;
      continue;
    }
    const [r, g, b] = rgb;
    let bestIdx = 1;
    let bestDist = Infinity;
    for (let c = 0; c < chosenRgb.length; c++) {
      const [cr, cg, cb] = chosenRgb[c]!;
      const dr = r - cr;
      const dg = g - cg;
      const db = b - cb;
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = c + 1;
      }
    }
    indices[i] = bestIdx;
  }

  return { paletteRgb565, indices };
}

/**
 * Encode 576 4-bit indices into nibble-RLE:
 * 1 byte per run -> high nibble = (runLen - 1) [0..15], low nibble = colorIdx [0..15].
 */
export function encodeNibbleRle(indices: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < indices.length) {
    const color = indices[i]! & 0x0f;
    let run = 1;
    while (i + run < indices.length && run < 16 && (indices[i + run]! & 0x0f) === color) {
      run++;
    }
    out.push((((run - 1) & 0x0f) << 4) | color);
    i += run;
  }
  return new Uint8Array(out);
}

/**
 * Decode nibble-RLE (or 288-byte packed nibbles) back to 576 4-bit indices.
 */
export function decodeNibbleRle(encoded: Uint8Array, totalPixels = 576): Uint8Array {
  const out = new Uint8Array(totalPixels);
  if (encoded.length === 288 && totalPixels === 576) {
    for (let i = 0; i < 288; i++) {
      const b = encoded[i]!;
      out[i * 2] = (b >> 4) & 0x0f;
      out[i * 2 + 1] = b & 0x0f;
    }
    return out;
  }
  let p = 0;
  for (let i = 0; i < encoded.length && p < totalPixels; i++) {
    const token = encoded[i]!;
    const runLen = ((token >> 4) & 0x0f) + 1;
    const color = token & 0x0f;
    for (let r = 0; r < runLen && p < totalPixels; r++) {
      out[p++] = color;
    }
  }
  return out;
}

/**
 * Pack 576 4-bit indices into 288 bytes (high nibble first) when RLE is >= 288 bytes.
 */
export function packUncompressedNibbles(indices: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(indices.length / 2));
  for (let i = 0; i < out.length; i++) {
    const hi = (indices[i * 2] ?? 0) & 0x0f;
    const lo = (indices[i * 2 + 1] ?? 0) & 0x0f;
    out[i] = (hi << 4) | lo;
  }
  return out;
}

/**
 * Browser-only: load `public/images/pmIcon/{id}[s].png`, crop/scale to 24x24, and quantize to 16 colors.
 */
export async function loadAndQuantizePmIcon(
  nationalId: number,
  isShiny: boolean,
): Promise<QuantizedSprite | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const baseUrl = import.meta.env?.BASE_URL ?? '/';
  const suffix = isShiny ? 's' : '';
  const url = `${baseUrl}images/pmIcon/${nationalId}${suffix}.png`;

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load ${src}`));
      img.src = src;
    });

  let img: HTMLImageElement;
  try {
    img = await loadImage(url);
  } catch {
    if (!isShiny) return null;
    try {
      img = await loadImage(`${baseUrl}images/pmIcon/${nationalId}.png`);
    } catch {
      return null;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 24, 24);
  ctx.drawImage(img, 0, 0, 24, 24);
  const imgData = ctx.getImageData(0, 0, 24, 24);
  return quantizeSpriteTo16Colors(imgData.data, 24, 24);
}

// =========================================================
// Mini Bundle v2 & Day Care Payload Packing
// =========================================================

export function extractBundleMeta(
  doc: Pk3Document,
  detail?: DetailedPokemon | null,
): {
  expGroupId: number;
  hasItemEvolution: boolean;
  evolutionMilestones: EvolutionMilestone[];
  moveThresholds: number[];
} {
  const expGroup = getExpGroupByNationalId(doc.readOnly.nationalId);
  const expGroupId = EXP_GROUP_TO_ID[expGroup] ?? 2;

  const evolutionMilestones: EvolutionMilestone[] = [];
  let hasItemEvolution = false;

  const inspectEvoNode = (node: EvolutionNode) => {
    if (!node.to || node.to.length === 0) return;
    for (const next of node.to) {
      if (next.level && next.level > 0) {
        evolutionMilestones.push({ condType: 1, condParam: next.level });
      }
      const methodLower = (next.method ?? '').toLowerCase();
      if (
        methodLower.includes('friendship') ||
        methodLower.includes('親密') ||
        (next.condition ?? []).some(
          (c) => typeof c === 'string' && (c.toLowerCase().includes('friendship') || c.includes('親密')),
        )
      ) {
        evolutionMilestones.push({ condType: 2, condParam: 220 });
      }
      if (
        methodLower.includes('stone') ||
        methodLower.includes('石') ||
        (next.condition ?? []).some((c) => typeof c === 'object' && c.type === 'item')
      ) {
        hasItemEvolution = true;
      }
    }
  };

  if (detail?.evolution) {
    // Find current species node in evolution tree
    const findNode = (node: EvolutionNode): EvolutionNode | null => {
      if (node.pid === doc.readOnly.nationalId) return node;
      for (const child of node.to ?? []) {
        const found = findNode(child);
        if (found) return found;
      }
      return null;
    };
    const currentNode = findNode(detail.evolution);
    if (currentNode) {
      inspectEvoNode(currentNode);
    }
  }

  const moveLevelSet = new Set<number>();
  for (const m of detail?.levelUpMoves ?? []) {
    if (m.level > 1 && m.level <= 100) {
      moveLevelSet.add(m.level);
    }
  }
  const moveThresholds = Array.from(moveLevelSet).sort((a, b) => a - b);

  return {
    expGroupId,
    hasItemEvolution,
    evolutionMilestones,
    moveThresholds,
  };
}

/**
 * Ensure an 80-byte .pk3 is encrypted with standard XOR (PID ^ OTID) and valid 0x1C checksum.
 */
export function ensureStandardEncryptedPk3(doc: Pk3Document): Uint8Array {
  if (doc.readOnly.isEncrypted) {
    return doc.raw80.slice();
  }
  const offsets = getSubstructureOffsets(doc.readOnly.pid);
  const permuted48 = new Uint8Array(48);
  permuted48.set(doc.decrypted48.subarray(0, 12), offsets.G);
  permuted48.set(doc.decrypted48.subarray(12, 24), offsets.A);
  permuted48.set(doc.decrypted48.subarray(24, 36), offsets.E);
  permuted48.set(doc.decrypted48.subarray(36, 48), offsets.M);

  const out80 = doc.raw80.slice();
  const headerView = new DataView(out80.buffer, out80.byteOffset, 80);
  const checksum = computeChecksum(permuted48);
  headerView.setUint16(0x1c, checksum, true);
  out80.set(xorSubstructures(permuted48, doc.readOnly.pid, doc.readOnly.otid), 0x20);
  return out80;
}

/**
 * Pack `[80B encrypted .pk3] + [Mini Bundle v2]` into a Base64 string (~380–520 chars)
 * compatible with `Pk3DayCareEngine.mc`.
 */
export function packDayCarePayload(options: DayCareBundleOptions): string {
  const { doc, speciesName, detail, sprite } = options;
  const pk3Bytes = ensureStandardEncryptedPk3(doc);
  const meta = extractBundleMeta(doc, detail);

  const nameBytes = new TextEncoder().encode(speciesName.slice(0, 32));
  const evoCount = Math.min(10, meta.evolutionMilestones.length);
  const moveCount = Math.min(40, meta.moveThresholds.length);
  const hasPixels = Boolean(sprite && sprite.indices.length === 576 && sprite.paletteRgb565.length === 16);

  let pixelPayload: Uint8Array = new Uint8Array(0);
  if (hasPixels && sprite) {
    const rle = encodeNibbleRle(sprite.indices);
    // Pk3DayCareEngine.mc treats remaining == 288 as uncompressed nibbles; otherwise nibble-RLE.
    pixelPayload = new Uint8Array(
      rle.length >= 288 ? packUncompressedNibbles(sprite.indices) : rle,
    );
  }

  const bundleSize =
    2 + // Header
    2 + // Core Meta [expGroup, flags]
    1 +
    evoCount * 3 +
    1 +
    moveCount +
    1 +
    nameBytes.length +
    (hasPixels ? 32 + pixelPayload.length : 2);

  const total = new Uint8Array(80 + bundleSize);
  total.set(pk3Bytes, 0);

  const view = new DataView(total.buffer, total.byteOffset + 80, bundleSize);
  let pos = 0;

  // Header (2B)
  view.setUint8(pos++, BUNDLE_MAGIC_0);
  view.setUint8(pos++, BUNDLE_VERSION);

  // Core Meta (2B): [expGroup, flags] (bit0=itemEvo, bit1=hasPixels, bit2=isShiny)
  const flags =
    (meta.hasItemEvolution ? 0x01 : 0x00) |
    (hasPixels ? 0x02 : 0x00) |
    (doc.readOnly.isShiny ? 0x04 : 0x00);
  view.setUint8(pos++, meta.expGroupId & 0xff);
  view.setUint8(pos++, flags & 0xff);

  // Evolution Milestones
  view.setUint8(pos++, evoCount);
  for (let i = 0; i < evoCount; i++) {
    const m = meta.evolutionMilestones[i]!;
    view.setUint8(pos++, m.condType & 0xff);
    view.setUint16(pos, m.condParam & 0xffff, true);
    pos += 2;
  }

  // Move Thresholds
  view.setUint8(pos++, moveCount);
  for (let i = 0; i < moveCount; i++) {
    view.setUint8(pos++, meta.moveThresholds[i]! & 0xff);
  }

  // Species Name
  view.setUint8(pos++, nameBytes.length);
  total.set(nameBytes, 80 + pos);
  pos += nameBytes.length;

  // 24x24 16-color Pixel Sprite OR 2B nationalId for remote HD sprite fetch
  if (hasPixels && sprite) {
    for (let c = 0; c < 16; c++) {
      view.setUint16(pos, sprite.paletteRgb565[c]! & 0xffff, true);
      pos += 2;
    }
    total.set(pixelPayload, 80 + pos);
  } else {
    view.setUint16(pos, doc.readOnly.nationalId & 0xffff, true);
    pos += 2;
  }

  return bytesToBase64(total);
}

// =========================================================
// Watch Export Unpacking & Growth Report
// =========================================================

const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));

export function encodeReportTrailer(report: WatchReportTrailer): Uint8Array {
  const out = new Uint8Array(REPORT_TRAILER_LENGTH);
  const exp = Math.max(0, Math.min(0xffffff, Math.round(report.expDelta)));
  out[0] = REPORT_MAGIC;
  out[1] = REPORT_VERSION;
  out[2] = exp & 0xff;
  out[3] = (exp >>> 8) & 0xff;
  out[4] = (exp >>> 16) & 0xff;
  out[5] = clampByte(report.friendshipDelta);
  out[6] = clampByte(report.evDeltas.hp);
  out[7] = clampByte(report.evDeltas.atk);
  out[8] = clampByte(report.evDeltas.def);
  out[9] = clampByte(report.evDeltas.spa);
  out[10] = clampByte(report.evDeltas.spd);
  out[11] = clampByte(report.evDeltas.spe);
  out[12] = clampByte(report.pickups);
  out[13] = clampByte(report.days);
  return out;
}

export function decodeReportTrailer(bytes: Uint8Array): WatchReportTrailer | null {
  if (bytes.length !== REPORT_TRAILER_LENGTH) return null;
  if (bytes[0] !== REPORT_MAGIC || bytes[1] !== REPORT_VERSION) return null;
  return {
    expDelta: bytes[2]! | (bytes[3]! << 8) | (bytes[4]! << 16),
    friendshipDelta: bytes[5]!,
    evDeltas: {
      hp: bytes[6]!,
      atk: bytes[7]!,
      def: bytes[8]!,
      spa: bytes[9]!,
      spd: bytes[10]!,
      spe: bytes[11]!,
    },
    pickups: bytes[12]!,
    days: bytes[13]!,
  };
}

/**
 * Accepts either a plain 80-byte export (legacy, 108 chars) or 80 bytes plus the 14-byte
 * growth trailer (94 bytes, 128 chars).
 */
export function unpackWatchExport(base64: string): {
  bytes80: Uint8Array;
  doc: Pk3Document;
  trailer: WatchReportTrailer | null;
} {
  const bytes = base64ToBytes(base64);
  if (bytes.length !== PK3_STORED_LENGTH && bytes.length !== PK3_STORED_LENGTH + REPORT_TRAILER_LENGTH) {
    throw new Error(
      `手錶匯出資料長度應為 80 或 ${PK3_STORED_LENGTH + REPORT_TRAILER_LENGTH} bytes（108 或 128 字元 Base64），實際收到 ${bytes.length} bytes`,
    );
  }
  const bytes80 = bytes.slice(0, PK3_STORED_LENGTH);
  let trailer: WatchReportTrailer | null = null;
  if (bytes.length > PK3_STORED_LENGTH) {
    trailer = decodeReportTrailer(bytes.slice(PK3_STORED_LENGTH));
    if (!trailer) {
      throw new Error('手錶匯出的成長結算資料格式不正確（標頭不符）');
    }
  }
  const doc = parsePk3(bytes80);
  return { bytes80, doc, trailer };
}

export function readFriendshipFromDoc(doc: Pk3Document): number {
  const offsets = doc.readOnly.isEncrypted
    ? getSubstructureOffsets(doc.readOnly.pid)
    : { G: 0, A: 12, E: 24, M: 36 };
  return doc.decrypted48[offsets.G + 0x09] ?? 0;
}

/**
 * Rebuilds the before/after growth report from the returned .pk3 and the watch trailer
 * (before = after - delta). Without a trailer the report shows current values only.
 */
export function computeDayCareReport(
  trailer: WatchReportTrailer | null,
  afterDoc: Pk3Document,
): DayCareGrowthReport {
  const afterLevel = afterDoc.readOnly.level;
  const afterExp = afterDoc.readOnly.exp;
  const afterFriendship = readFriendshipFromDoc(afterDoc);
  const afterEvs = { ...afterDoc.editable.evs };

  if (!trailer) {
    const zeroEvs: Pk3Evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    return {
      hasReport: false,
      beforeLevel: afterLevel,
      afterLevel,
      levelDelta: 0,
      beforeExp: afterExp,
      afterExp,
      expDelta: 0,
      beforeFriendship: afterFriendship,
      afterFriendship,
      friendshipDelta: 0,
      beforeEvs: afterEvs,
      afterEvs,
      evDeltas: zeroEvs,
      totalEvDelta: 0,
      pickups: 0,
      days: 0,
    };
  }

  const group = getExpGroupByNationalId(afterDoc.readOnly.nationalId);
  const beforeExp = Math.max(0, afterExp - trailer.expDelta);
  const beforeLevel = getLevelFromExp(beforeExp, group);
  const beforeFriendship = Math.max(0, afterFriendship - trailer.friendshipDelta);
  const beforeEvs: Pk3Evs = {
    hp: Math.max(0, afterEvs.hp - trailer.evDeltas.hp),
    atk: Math.max(0, afterEvs.atk - trailer.evDeltas.atk),
    def: Math.max(0, afterEvs.def - trailer.evDeltas.def),
    spa: Math.max(0, afterEvs.spa - trailer.evDeltas.spa),
    spd: Math.max(0, afterEvs.spd - trailer.evDeltas.spd),
    spe: Math.max(0, afterEvs.spe - trailer.evDeltas.spe),
  };
  const totalEvDelta =
    trailer.evDeltas.hp +
    trailer.evDeltas.atk +
    trailer.evDeltas.def +
    trailer.evDeltas.spa +
    trailer.evDeltas.spd +
    trailer.evDeltas.spe;

  return {
    hasReport: true,
    beforeLevel,
    afterLevel,
    levelDelta: afterLevel - beforeLevel,
    beforeExp,
    afterExp,
    expDelta: afterExp - beforeExp,
    beforeFriendship,
    afterFriendship,
    friendshipDelta: afterFriendship - beforeFriendship,
    beforeEvs,
    afterEvs,
    evDeltas: trailer.evDeltas,
    totalEvDelta,
    pickups: trailer.pickups,
    days: trailer.days,
  };
}
