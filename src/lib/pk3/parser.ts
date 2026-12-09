import { gen3InternalToNational, getExpGroupByNationalId } from '../../data/gen3/speciesMap.ts';
import type { Pk3Document, Pk3MoveSlot } from '../../types/pk3.ts';
import { SPECIES } from '../ldn/trade/pk3-data.js';
import { decodeGen3String } from './charset.ts';
import { computeChecksum, getSubstructureOffsets, xorSubstructures } from './crypto.ts';
import { getLevelFromExp } from './exp.ts';

export class Pk3ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'Pk3ParseError';
  }
}

/**
 * Parse an 80-byte (PC Box) or 100-byte (Party) .pk3 file into a Pk3Document.
 * Validates file size, Bad Egg / Species flags, Checksum, and Species ID.
 */
export function parsePk3(buffer: ArrayBuffer | Uint8Array): Pk3Document {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);

  if (bytes.length !== 80 && bytes.length !== 100) {
    throw new Pk3ParseError(
      `檔案大小不正確（收到 ${bytes.length} bytes，必須為 80 bytes 電腦盒格式或 100 bytes 隊伍格式）。`,
    );
  }

  const raw80 = bytes.slice(0, 80);
  const view = new DataView(raw80.buffer, raw80.byteOffset, 80);

  const pid = view.getUint32(0x00, true);
  const otid = view.getUint32(0x04, true);
  const tid = otid & 0xffff;
  const sid = (otid >>> 16) & 0xffff;

  const language = view.getUint8(0x12);
  const nickname = decodeGen3String(raw80.subarray(0x08, 0x12), language);
  const flags = view.getUint8(0x13);
  const isBadEgg = (flags & 0x01) !== 0;
  const hasSpecies = (flags & 0x02) !== 0;

  if (isBadEgg) {
    throw new Pk3ParseError('此檔案已被標記為壞蛋（Bad Egg flag = 1），無法編輯。');
  }
  if (!hasSpecies) {
    throw new Pk3ParseError('此檔案缺少有效的寶可夢物種標記（hasSpecies = 0）。');
  }

  const otName = decodeGen3String(raw80.subarray(0x14, 0x1b), language);
  const checksum = view.getUint16(0x1c, true);

  const raw48 = raw80.subarray(0x20, 0x50);
  const unencryptedChecksum = computeChecksum(raw48);

  let isEncrypted = false;
  let decrypted48: Uint8Array;
  let computedChecksum: number;

  if (checksum === unencryptedChecksum) {
    // PKHeX / standard decrypted .pk3 interchange format (unencrypted, GAEM order)
    isEncrypted = false;
    decrypted48 = raw48.slice();
    computedChecksum = unencryptedChecksum;
  } else {
    // Raw GBA save / RAM format (XOR encrypted, PID % 24 shuffled)
    isEncrypted = true;
    decrypted48 = xorSubstructures(raw48, pid, otid);
    computedChecksum = computeChecksum(decrypted48);
  }

  if (checksum !== computedChecksum) {
    throw new Pk3ParseError(
      `校驗和（Checksum）驗證失敗：檔案記錄為 0x${checksum.toString(16).padStart(4, '0')}，實際計算為 0x${computedChecksum.toString(16).padStart(4, '0')}。請勿使用已損壞或壞蛋檔案。`,
    );
  }

  const subView = new DataView(decrypted48.buffer, decrypted48.byteOffset, 48);
  const offsets = isEncrypted
    ? getSubstructureOffsets(pid)
    : { G: 0, A: 12, E: 24, M: 36 };

  // G: Growth
  const internalSpeciesId = subView.getUint16(offsets.G + 0x00, true);
  const nationalId = gen3InternalToNational(internalSpeciesId);
  if (nationalId === null) {
    throw new Pk3ParseError(`無效的第三世代內部物種編號：${internalSpeciesId}。`);
  }

  const heldItemId = subView.getUint16(offsets.G + 0x02, true);
  const exp = subView.getUint32(offsets.G + 0x04, true);
  const ppBonuses = subView.getUint8(offsets.G + 0x08);
  const friendship = subView.getUint8(offsets.G + 0x09);

  const expGroup = getExpGroupByNationalId(nationalId);
  const level = getLevelFromExp(exp, expGroup);

  // A: Attacks
  const moves: [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot] = [0, 1, 2, 3].map((i) => ({
    moveId: subView.getUint16(offsets.A + i * 2, true),
    pp: subView.getUint8(offsets.A + 0x08 + i),
    ppUps: (ppBonuses >>> (i * 2)) & 0x03,
  })) as [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot];

  // E: EVs (Note Gen 3 order: HP, Atk, Def, Spe, SpA, SpD)
  const evs = {
    hp: subView.getUint8(offsets.E + 0x00),
    atk: subView.getUint8(offsets.E + 0x01),
    def: subView.getUint8(offsets.E + 0x02),
    spe: subView.getUint8(offsets.E + 0x03),
    spa: subView.getUint8(offsets.E + 0x04),
    spd: subView.getUint8(offsets.E + 0x05),
  };

  // M: Misc
  const metLocation = subView.getUint8(offsets.M + 0x01);
  const originsInfo = subView.getUint16(offsets.M + 0x02, true);
  const metLevel = originsInfo & 0x7f;
  const gameOfOrigin = (originsInfo >>> 7) & 0x0f;
  const ballId = (originsInfo >>> 11) & 0x0f;
  const otGender = (originsInfo >>> 15) & 0x01;

  const ivEggAbility = subView.getUint32(offsets.M + 0x04, true);
  const ivs = {
    hp: ivEggAbility & 0x1f,
    atk: (ivEggAbility >>> 5) & 0x1f,
    def: (ivEggAbility >>> 10) & 0x1f,
    spe: (ivEggAbility >>> 15) & 0x1f,
    spa: (ivEggAbility >>> 20) & 0x1f,
    spd: (ivEggAbility >>> 25) & 0x1f,
  };
  const isEgg = ((ivEggAbility >>> 30) & 0x01) === 1;
  const abilityBit = (ivEggAbility >>> 31) & 0x01;

  const shinyVal = tid ^ sid ^ (pid & 0xffff) ^ ((pid >>> 16) & 0xffff);
  const isShiny = shinyVal < 8;
  const natureIndex = (pid >>> 0) % 25;
  const genderRatio = SPECIES[nationalId]?.[7] ?? 255;
  const gender: 0 | 1 | 2 =
    genderRatio === 255
      ? 2
      : genderRatio === 254
        ? 1
        : genderRatio === 0
          ? 0
          : (pid & 0xff) < genderRatio
            ? 1
            : 0;

  return {
    readOnly: {
      pid,
      otid,
      tid,
      sid,
      nickname,
      otName,
      language,
      flags,
      isBadEgg,
      hasSpecies,
      isEgg,
      isShiny,
      gender,
      natureIndex,
      internalSpeciesId,
      nationalId,
      exp,
      level,
      friendship,
      ivs,
      abilityBit,
      metLocation,
      metLevel,
      ballId,
      gameOfOrigin,
      otGender,
      checksum,
      computedChecksum,
      isEncrypted,
      originalByteLength: bytes.length,
    },
    editable: {
      evs,
      moves,
      heldItemId,
    },
    raw80,
    decrypted48,
  };
}
