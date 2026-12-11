import assert from 'node:assert/strict';
import test from 'node:test';

import { gen3InternalToNational, getExpGroupByNationalId } from '../src/data/gen3/speciesMap.ts';
import type { DetailedPokemon } from '../src/types/pokemon.ts';
import { computeChecksum, getSubstructureOffsets, xorSubstructures } from '../src/lib/pk3/crypto.ts';
import { getLevelFromExp, getMinExpForLevel } from '../src/lib/pk3/exp.ts';
import { validatePk3Edits } from '../src/lib/pk3/legality.ts';
import { parsePk3, Pk3ParseError } from '../src/lib/pk3/parser.ts';
import { buildPresetPk3, GEN1_PRESETS } from '../src/lib/pk3/presets.ts';
import { calculateMaxPp, serializePk3 } from '../src/lib/pk3/serializer.ts';
import {
  base64ToBytes,
  bytesToBase64,
  computeDayCareReport,
  decodeNibbleRle,
  decodeReportTrailer,
  encodeNibbleRle,
  encodeReportTrailer,
  packDayCarePayload,
  quantizeSpriteTo16Colors,
  REPORT_TRAILER_LENGTH,
  unpackWatchExport,
} from '../src/lib/pk3/speciesBundle.ts';

function buildValidPk3(options?: {
  pid?: number;
  otid?: number;
  internalSpeciesId?: number;
  exp?: number;
  heldItemId?: number;
  evs?: [number, number, number, number, number, number]; // HP, Atk, Def, Spe, SpA, SpD
  moves?: [number, number, number, number];
  pps?: [number, number, number, number];
  ppBonuses?: number;
  length?: 80 | 100;
  flags?: number;
}): Uint8Array {
  const pid = (options?.pid ?? 0xf1234567) >>> 0;
  const otid = (options?.otid ?? 0x00011234) >>> 0;
  const length = options?.length ?? 80;
  const buf = new Uint8Array(length);
  const view = new DataView(buf.buffer);

  view.setUint32(0x00, pid, true);
  view.setUint32(0x04, otid, true);
  // Nickname "TREECKO" in Gen 3 EN encoding + 0xFF terminator
  buf.set([0xce, 0xcc, 0xbf, 0xbf, 0xbd, 0xc5, 0xc9, 0xff, 0xff, 0xff], 0x08);
  view.setUint8(0x12, 2); // Language: EN
  view.setUint8(0x13, options?.flags ?? 0x02); // hasSpecies = 1, isBadEgg = 0
  // OT Name "ASH"
  buf.set([0xbb, 0xcd, 0xc2, 0xff, 0xff, 0xff, 0xff], 0x14);
  view.setUint8(0x1b, 0x00);

  const decrypted48 = new Uint8Array(48);
  const subView = new DataView(decrypted48.buffer);
  const offsets = getSubstructureOffsets(pid);

  // G
  subView.setUint16(offsets.G + 0x00, options?.internalSpeciesId ?? 277, true); // Treecko
  subView.setUint16(offsets.G + 0x02, options?.heldItemId ?? 0, true);
  subView.setUint32(offsets.G + 0x04, options?.exp ?? 117360, true); // Lv.50 Medium Slow
  subView.setUint8(offsets.G + 0x08, options?.ppBonuses ?? 0);
  subView.setUint8(offsets.G + 0x09, 70);

  // A
  const moves = options?.moves ?? [1, 98, 0, 0];
  const pps = options?.pps ?? [35, 30, 0, 0];
  for (let i = 0; i < 4; i++) {
    subView.setUint16(offsets.A + i * 2, moves[i]!, true);
    subView.setUint8(offsets.A + 0x08 + i, pps[i]!);
  }

  // E (HP, Atk, Def, Spe, SpA, SpD + 6 Contest bytes)
  const evs = options?.evs ?? [10, 20, 30, 40, 50, 60];
  for (let i = 0; i < 6; i++) {
    subView.setUint8(offsets.E + i, evs[i]!);
  }
  subView.setUint8(offsets.E + 0x06, 12); // Coolness contest stat (must remain untouched)

  // M
  subView.setUint8(offsets.M + 0x01, 16); // Met Location
  subView.setUint16(offsets.M + 0x02, (5 << 0) | (3 << 7) | (4 << 11), true); // Met Lv5, Emerald, Poke Ball
  // IVs: 31 each, isEgg=0, abilityBit=1
  const ivWord =
    31 | (31 << 5) | (31 << 10) | (31 << 15) | (31 << 20) | (31 << 25) | (1 << 31);
  subView.setUint32(offsets.M + 0x04, ivWord >>> 0, true);
  subView.setUint32(offsets.M + 0x08, 0x00000001, true); // Ribbon bit

  const checksum = computeChecksum(decrypted48);
  view.setUint16(0x1c, checksum, true);
  buf.set(xorSubstructures(decrypted48, pid, otid), 0x20);

  return buf;
}

test('gen3InternalToNational maps Kanto, Johto, Hoenn, Chimecho, and invalid slots', () => {
  assert.equal(gen3InternalToNational(1), 1);
  assert.equal(gen3InternalToNational(251), 251);
  assert.equal(gen3InternalToNational(252), null);
  assert.equal(gen3InternalToNational(276), null);
  assert.equal(gen3InternalToNational(277), 252); // Treecko
  assert.equal(gen3InternalToNational(382), 304); // Aron
  assert.equal(gen3InternalToNational(410), 386); // Deoxys
  assert.equal(gen3InternalToNational(411), 358); // Chimecho
  assert.equal(gen3InternalToNational(412), null);
});

test('getLevelFromExp computes accurate levels for all 6 EXP groups', () => {
  const groups = ['erratic', 'fast', 'medium_fast', 'medium_slow', 'slow', 'fluctuating'] as const;
  for (const g of groups) {
    assert.equal(getLevelFromExp(0, g), 1);
    assert.equal(getLevelFromExp(getMinExpForLevel(50, g), g), 50);
    assert.equal(getLevelFromExp(getMinExpForLevel(100, g), g), 100);
  }
  assert.equal(getExpGroupByNationalId(252), 'medium_slow');
});

test('parsePk3 and serializePk3 preserve read-only bytes and update checksum cleanly (100-byte party input)', () => {
  const raw100 = buildValidPk3({ length: 100, pid: 0xf1234567, internalSpeciesId: 277 });
  const doc = parsePk3(raw100);

  assert.equal(doc.readOnly.nationalId, 252);
  assert.equal(doc.readOnly.level, 50);
  assert.equal(doc.readOnly.nickname, 'TREECKO');
  assert.equal(doc.readOnly.otName, 'ASH');
  assert.equal(doc.readOnly.ivs.hp, 31);
  assert.equal(doc.readOnly.abilityBit, 1);
  assert.equal(doc.editable.evs.spe, 40);
  assert.equal(doc.editable.evs.spa, 50);

  // Edit EVs, Moves (with a gap to test compaction), and Held Item
  const editedBytes = serializePk3(doc, {
    evs: { hp: 255, atk: 255, def: 0, spa: 0, spd: 0, spe: 0 },
    moves: [
      { moveId: 0, pp: 0, ppUps: 0 },
      { moveId: 202, pp: calculateMaxPp(10, 3), ppUps: 3 }, // Giga Drain
      { moveId: 0, pp: 0, ppUps: 0 },
      { moveId: 98, pp: calculateMaxPp(30, 0), ppUps: 0 },
    ],
    heldItemId: 200, // Leftovers
  });

  assert.equal(editedBytes.length, 80);

  const reparsed = parsePk3(editedBytes);
  assert.equal(reparsed.readOnly.checksum, reparsed.readOnly.computedChecksum);
  assert.equal(reparsed.readOnly.isBadEgg, false);
  assert.equal(reparsed.readOnly.hasSpecies, true);
  assert.deepEqual(reparsed.editable.evs, { hp: 255, atk: 255, def: 0, spa: 0, spd: 0, spe: 0 });
  assert.equal(reparsed.editable.heldItemId, 200);
  assert.equal(reparsed.editable.moves[0].moveId, 202);
  assert.equal(reparsed.editable.moves[0].ppUps, 3);
  assert.equal(reparsed.editable.moves[0].pp, 16);
  assert.equal(reparsed.editable.moves[1].moveId, 98);
  assert.equal(reparsed.editable.moves[2].moveId, 0);

  // Read-only untouched bytes (e.g. contest stat at E+0x06, ribbon at M+0x08)
  const offsets = getSubstructureOffsets(reparsed.readOnly.pid);
  assert.equal(reparsed.decrypted48[offsets.E + 0x06], 12);
  const subView = new DataView(reparsed.decrypted48.buffer, reparsed.decrypted48.byteOffset, 48);
  assert.equal(subView.getUint32(offsets.M + 0x08, true), 1);
});

test('parsePk3 rejects Bad Egg, corrupted checksum, and invalid file length', () => {
  assert.throws(() => parsePk3(new Uint8Array(50)), Pk3ParseError);

  const badEgg = buildValidPk3({ flags: 0x03 });
  assert.throws(() => parsePk3(badEgg), Pk3ParseError);

  const badChecksum = buildValidPk3();
  badChecksum[0x1c] ^= 0xff;
  assert.throws(() => parsePk3(badChecksum), Pk3ParseError);
});

test('validatePk3Edits enforces EV cap 255/510, strict current-species level-up moves, and held items', () => {
  const doc = parsePk3(buildValidPk3({ internalSpeciesId: 25, exp: 125000 })); // Pikachu Lv.50
  const mockPikachu = {
    pid: 25,
    levelUpMoves: [
      { id: 45, level: 1, isPreEvo: false },
      { id: 85, level: 26, isPreEvo: false },
      { id: 204, level: -1, isPreEvo: true }, // Charm from Pichu
      { id: 113, level: 50, isPreEvo: false },
      { id: 87, level: 60, isPreEvo: false }, // Above Lv.50
    ],
  } as unknown as DetailedPokemon;

  // Valid: EV 255 + 255 = 510, Lv.26 Thunderbolt, Leftovers
  const ok = validatePk3Edits(
    doc,
    {
      evs: { hp: 255, atk: 0, def: 0, spa: 255, spd: 0, spe: 0 },
      moves: [
        { moveId: 85, pp: 15, ppUps: 0 },
        { moveId: 45, pp: 40, ppUps: 0 },
        { moveId: 0, pp: 0, ppUps: 0 },
        { moveId: 0, pp: 0, ppUps: 0 },
      ],
      heldItemId: 200,
    },
    mockPikachu,
  );
  assert.equal(ok.valid, true);

  // Invalid: EV total > 510 + PreEvo move + above-level move
  const bad = validatePk3Edits(
    doc,
    {
      evs: { hp: 255, atk: 255, def: 1, spa: 0, spd: 0, spe: 0 },
      moves: [
        { moveId: 204, pp: 20, ppUps: 0 },
        { moveId: 87, pp: 10, ppUps: 0 },
        { moveId: 0, pp: 0, ppUps: 0 },
        { moveId: 0, pp: 0, ppUps: 0 },
      ],
      heldItemId: 9999,
    },
    mockPikachu,
  );
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 3);
});

test('parsePk3 and serializePk3 support unencrypted GAEM (PKHeX) .pk3 files', () => {
  const pid = 0x8cf4b4b7;
  const otid = 0x7cfe919e;
  const buf = new Uint8Array(100);
  const view = new DataView(buf.buffer);
  view.setUint32(0x00, pid, true);
  view.setUint32(0x04, otid, true);
  buf.set([0xc7, 0xbb, 0xc8, 0xc5, 0xbf, 0xd3, 0xff, 0, 0, 0], 0x08);
  view.setUint8(0x12, 2);
  view.setUint8(0x13, 0x02);
  buf.set([0xbb, 0xe7, 0xdc, 0xe8, 0xe3, 0xe2, 0xff], 0x14);

  // Unencrypted GAEM order (G=0, A=12, E=24, M=36) even though PID % 24 !== 0
  const subView = new DataView(buf.buffer, 0x20, 48);
  subView.setUint16(0, 56, true); // Mankey
  subView.setUint32(4, 8, true);  // Lv.2 Medium Fast
  subView.setUint16(12, 10, true); // Scratch
  subView.setUint8(20, 35);
  subView.setUint32(40, 31 | (31 << 5), true);

  const cs = computeChecksum(buf.subarray(0x20, 0x50));
  view.setUint16(0x1c, cs, true);

  const doc = parsePk3(buf);
  assert.equal(doc.readOnly.isEncrypted, false);
  assert.equal(doc.readOnly.nationalId, 56);
  assert.equal(doc.readOnly.level, 2);

  const out = serializePk3(doc, {
    ...doc.editable,
    heldItemId: 200,
  });
  const reparsed = parsePk3(out);
  assert.equal(reparsed.readOnly.isEncrypted, false);
  assert.equal(reparsed.editable.heldItemId, 200);
  assert.equal(reparsed.readOnly.checksum, reparsed.readOnly.computedChecksum);
});

test('all Gen 1 presets parse cleanly with valid checksum, level, and species', () => {
  assert.equal(GEN1_PRESETS.length, 23);
  for (const spec of GEN1_PRESETS) {
    const bytes = buildPresetPk3(spec.id);
    assert.equal(bytes.length, 80);
    const doc = parsePk3(bytes);
    assert.equal(doc.readOnly.nationalId, spec.nationalId);
    assert.equal(doc.readOnly.level, spec.level);
    assert.equal(doc.readOnly.checksum, doc.readOnly.computedChecksum);
    assert.equal(doc.readOnly.isBadEgg, false);
  }
  const a = parsePk3(buildPresetPk3('eevee', 'en'));
  const b = parsePk3(buildPresetPk3('eevee', 'ja'));
  assert.notEqual(a.readOnly.pid, b.readOnly.pid);
  assert.equal(a.readOnly.language, 2);
  assert.equal(b.readOnly.language, 1);
  assert.equal(b.readOnly.nickname, 'イーブイ');
  assert.equal(b.readOnly.otName, 'カントー');
});

test('quantizeSpriteTo16Colors produces 16-color RGB565 palette with transparent index 0 and RLE roundtrip', () => {
  const rgba = new Uint8ClampedArray(24 * 24 * 4);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const off = (y * 24 + x) * 4;
      if (x >= 4 && x < 20 && y >= 4 && y < 20) {
        rgba[off] = x < 12 ? 255 : 60;
        rgba[off + 1] = y < 12 ? 210 : 120;
        rgba[off + 2] = 40;
        rgba[off + 3] = 255;
      }
    }
  }
  const sprite = quantizeSpriteTo16Colors(rgba, 24, 24);
  assert.equal(sprite.paletteRgb565.length, 16);
  assert.equal(sprite.paletteRgb565[0], 0);
  assert.equal(sprite.indices.length, 576);
  assert.equal(sprite.indices[0], 0);
  assert.ok(sprite.indices[10 * 24 + 10]! > 0);

  const rle = encodeNibbleRle(sprite.indices);
  assert.ok(rle.length < 288);
  const decoded = decodeNibbleRle(rle, 576);
  assert.deepEqual(decoded, sprite.indices);
});

test('packDayCarePayload and unpackWatchExport roundtrip with Mini Bundle v2 binary layout', () => {
  const raw = buildPresetPk3('charmander');
  const doc = parsePk3(raw);
  const rgba = new Uint8ClampedArray(24 * 24 * 4);
  rgba.fill(255, 0, 24 * 24 * 4);
  const sprite = quantizeSpriteTo16Colors(rgba, 24, 24);

  const b64 = packDayCarePayload({
    doc,
    speciesName: '小火龍',
    sprite,
  });
  const payload = base64ToBytes(b64);
  assert.ok(payload.length > 80);
  assert.equal(payload[80], 0x44);
  assert.equal(payload[81], 0x02);
  assert.equal(payload[82], 3);
  assert.equal((payload[83]! & 0x02) !== 0, true);

  const watchExportB64 = bytesToBase64(raw);
  assert.equal(watchExportB64.length, 108);
  const unpacked = unpackWatchExport(watchExportB64);
  assert.equal(unpacked.doc.readOnly.nationalId, 4);
  assert.equal(unpacked.trailer, null);

  // Legacy export has no trailer: report shows current values only
  const legacyReport = computeDayCareReport(unpacked.trailer, unpacked.doc);
  assert.equal(legacyReport.hasReport, false);
  assert.equal(legacyReport.totalEvDelta, 0);

  // Compact remote-sprite mode (no inline 24x24 pixels -> 2B nationalId)
  const compactB64 = packDayCarePayload({
    doc,
    speciesName: '小火龍',
    sprite: null,
  });
  const compactBytes = base64ToBytes(compactB64);
  assert.equal((compactBytes[83]! & 0x02), 0);
  const tailView = new DataView(compactBytes.buffer, compactBytes.byteOffset);
  assert.equal(tailView.getUint16(compactBytes.length - 2, true), 4);
  assert.ok(compactB64.length < 180);
});

test('packDayCarePayload permutes unencrypted GAEM .pk3 into PID % 24 encrypted order', () => {
  const pid = 0x716d7fc5; // 0x716d7fc5 % 24 === 21 (MAEG, G at offset 36)
  const otid = 0x1911c5c5;
  const buf = new Uint8Array(80);
  const view = new DataView(buf.buffer);
  view.setUint32(0x00, pid, true);
  view.setUint32(0x04, otid, true);
  view.setUint8(0x12, 1);
  view.setUint8(0x13, 0x02);

  // Unencrypted GAEM layout (G=0, A=12, E=24, M=36)
  const subView = new DataView(buf.buffer, 0x20, 48);
  subView.setUint16(0, 63, true); // Abra
  subView.setUint32(4, 560, true); // Lv.10 Medium Slow
  subView.setUint8(9, 70); // Friendship
  view.setUint16(0x1c, computeChecksum(buf.subarray(0x20, 0x50)), true);

  const doc = parsePk3(buf);
  assert.equal(doc.readOnly.isEncrypted, false);

  const b64 = packDayCarePayload({ doc, speciesName: 'ケーシィ', sprite: null });
  const payload = base64ToBytes(b64);
  const outHeader = new DataView(payload.buffer, payload.byteOffset, 80);
  const decrypted48 = xorSubstructures(payload.subarray(0x20, 0x50), pid, otid);
  assert.equal(outHeader.getUint16(0x1c, true), computeChecksum(decrypted48));

  const offsets = getSubstructureOffsets(pid);
  assert.equal(offsets.G, 36);
  const decView = new DataView(decrypted48.buffer, decrypted48.byteOffset, 48);
  assert.equal(decView.getUint16(offsets.G, true), 63);
  assert.equal(decView.getUint32(offsets.G + 4, true), 560);
  assert.equal(decView.getUint8(offsets.G + 9), 70);

  // parsePk3 also reads the re-encrypted 80B pk3 back cleanly
  const reparsed = parsePk3(payload.subarray(0, 80));
  assert.equal(reparsed.readOnly.isEncrypted, true);
  assert.equal(reparsed.readOnly.nationalId, 63);
  assert.equal(reparsed.readOnly.exp, 560);
  assert.equal(reparsed.readOnly.level, 10);
});

test('watch export growth trailer roundtrips and rebuilds the before/after report', () => {
  const raw = buildPresetPk3('charmander');
  const before = parsePk3(raw);
  const afterBytes = serializePk3(before, {
    ...before.editable,
    evs: { ...before.editable.evs, spe: 24, atk: 12 },
  });

  const trailer = {
    expDelta: 100,
    friendshipDelta: 7,
    evDeltas: { hp: 0, atk: 12, def: 0, spa: 0, spd: 0, spe: 24 },
    pickups: 3,
    days: 5,
  };
  const encoded = encodeReportTrailer(trailer);
  assert.equal(encoded.length, REPORT_TRAILER_LENGTH);
  assert.deepEqual(decodeReportTrailer(encoded), trailer);

  // 80B pk3 + 14B trailer = 94B -> 128-char Base64 (fits QR V6-L byte mode)
  const withTrailer = new Uint8Array(afterBytes.length + encoded.length);
  withTrailer.set(afterBytes, 0);
  withTrailer.set(encoded, afterBytes.length);
  const b64 = bytesToBase64(withTrailer);
  assert.equal(b64.length, 128);

  const unpacked = unpackWatchExport(b64);
  assert.deepEqual(unpacked.trailer, trailer);
  const report = computeDayCareReport(unpacked.trailer, unpacked.doc);
  assert.equal(report.hasReport, true);
  assert.equal(report.expDelta, 100);
  assert.equal(report.beforeExp, unpacked.doc.readOnly.exp - 100);
  assert.equal(report.totalEvDelta, 36);
  assert.equal(report.beforeEvs.spe, unpacked.doc.editable.evs.spe - 24);
  assert.equal(report.pickups, 3);
  assert.equal(report.days, 5);

  // 24-bit EXP delta range survives the little-endian round trip
  const big = encodeReportTrailer({ ...trailer, expDelta: 0xabcdef });
  assert.equal(decodeReportTrailer(big)!.expDelta, 0xabcdef);

  // Saturating byte fields never overflow the fixed layout
  const saturated = encodeReportTrailer({ ...trailer, pickups: 999, days: 400, friendshipDelta: 300 });
  assert.equal(saturated.length, REPORT_TRAILER_LENGTH);
  assert.equal(decodeReportTrailer(saturated)!.pickups, 255);
  assert.equal(decodeReportTrailer(saturated)!.days, 255);
  assert.equal(decodeReportTrailer(saturated)!.friendshipDelta, 255);

  // Corrupt header is rejected rather than silently shown as a report
  const bad = withTrailer.slice();
  bad[80] = 0x00;
  assert.throws(() => unpackWatchExport(bytesToBase64(bad)));
});
