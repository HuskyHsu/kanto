import { encodeGen3Jp } from './charset.ts';
import { computeChecksum } from './crypto.ts';
import { getMinExpForLevel } from './exp.ts';
import { getExpGroupByNationalId } from '../../data/gen3/speciesMap.ts';

export type PresetCategory =
  | 'starter'
  | 'ditto'
  | 'fossil'
  | 'dojo'
  | 'gift'
  | 'firered'
  | 'leafgreen';

export interface Gen1PresetSpec {
  id: string;
  nationalId: number;
  category: PresetCategory;
  nameZh: string;
  nameEn: string;
  nameJa: string;
  level: number;
  nicknameEn: string;
  moves: [number, number, number, number];
  pps: [number, number, number, number];
  metLocation: number;
  gameOfOrigin?: number; // 4=FireRed, 5=LeafGreen
  pid: number;
}

export const GEN1_PRESETS: readonly Gen1PresetSpec[] = [
  {
    id: 'bulbasaur',
    nationalId: 1,
    category: 'starter',
    nameZh: '妙蛙種子',
    nameEn: 'Bulbasaur',
    nameJa: 'フシギダネ',
    level: 5,
    nicknameEn: 'BULBASAUR',
    moves: [33, 45, 0, 0], // Tackle, Growl
    pps: [35, 40, 0, 0],
    metLocation: 88, // Pallet Town
    pid: 0x1a2b3c4d,
  },
  {
    id: 'charmander',
    nationalId: 4,
    category: 'starter',
    nameZh: '小火龍',
    nameEn: 'Charmander',
    nameJa: 'ヒトカゲ',
    level: 5,
    nicknameEn: 'CHARMANDER',
    moves: [10, 45, 0, 0], // Scratch, Growl
    pps: [35, 40, 0, 0],
    metLocation: 88, // Pallet Town
    pid: 0x2b3c4d5e,
  },
  {
    id: 'squirtle',
    nationalId: 7,
    category: 'starter',
    nameZh: '傑尼龜',
    nameEn: 'Squirtle',
    nameJa: 'ゼニガメ',
    level: 5,
    nicknameEn: 'SQUIRTLE',
    moves: [33, 39, 0, 0], // Tackle, Tail Whip
    pps: [35, 30, 0, 0],
    metLocation: 88, // Pallet Town
    pid: 0x3c4d5e6f,
  },
  {
    id: 'ditto',
    nationalId: 132,
    category: 'ditto',
    nameZh: '百變怪',
    nameEn: 'Ditto',
    nameJa: 'メタモン',
    level: 10,
    nicknameEn: 'DITTO',
    moves: [144, 0, 0, 0], // Transform
    pps: [10, 0, 0, 0],
    metLocation: 116, // Route 15
    pid: 0x4d5e6f70,
  },
  {
    id: 'omanyte',
    nationalId: 138,
    category: 'fossil',
    nameZh: '菊石獸',
    nameEn: 'Omanyte',
    nameJa: 'オムナイト',
    level: 5,
    nicknameEn: 'OMANYTE',
    moves: [132, 110, 0, 0], // Constrict, Withdraw
    pps: [35, 40, 0, 0],
    metLocation: 96, // Cinnabar Island
    pid: 0x5e6f7081,
  },
  {
    id: 'kabuto',
    nationalId: 140,
    category: 'fossil',
    nameZh: '化石盔',
    nameEn: 'Kabuto',
    nameJa: 'カブト',
    level: 5,
    nicknameEn: 'KABUTO',
    moves: [10, 106, 0, 0], // Scratch, Harden
    pps: [35, 30, 0, 0],
    metLocation: 96, // Cinnabar Island
    pid: 0x6f708192,
  },
  {
    id: 'hitmonlee',
    nationalId: 106,
    category: 'dojo',
    nameZh: '飛腿郎',
    nameEn: 'Hitmonlee',
    nameJa: 'サワムラー',
    level: 25,
    nicknameEn: 'HITMONLEE',
    moves: [279, 136, 197, 24], // Revenge, High Jump Kick, Detect, Double Kick
    pps: [10, 20, 5, 30],
    metLocation: 93, // Saffron City
    pid: 0x708192a3,
  },
  {
    id: 'hitmonchan',
    nationalId: 107,
    category: 'dojo',
    nameZh: '快拳郎',
    nameEn: 'Hitmonchan',
    nameJa: 'エビワラー',
    level: 25,
    nicknameEn: 'HITMONCHAN',
    moves: [4, 97, 228, 183], // Comet Punch, Agility, Pursuit, Mach Punch
    pps: [15, 30, 20, 30],
    metLocation: 93, // Saffron City
    pid: 0x8192a3b4,
  },
  {
    id: 'eevee',
    nationalId: 133,
    category: 'gift',
    nameZh: '伊布',
    nameEn: 'Eevee',
    nameJa: 'イーブイ',
    level: 25,
    nicknameEn: 'EEVEE',
    moves: [33, 39, 98, 44], // Tackle, Tail Whip, Quick Attack, Bite
    pps: [35, 30, 30, 25],
    metLocation: 94, // Celadon City
    pid: 0x92a3b4c5,
  },
  // FireRed Exclusives (Gen 1)
  {
    id: 'ekans',
    nationalId: 23,
    category: 'firered',
    nameZh: '阿柏蛇',
    nameEn: 'Ekans',
    nameJa: 'アーボ',
    level: 10,
    nicknameEn: 'EKANS',
    moves: [35, 43, 40, 0],
    pps: [20, 30, 35, 0],
    metLocation: 105, // Route 4
    gameOfOrigin: 4,
    pid: 0xa1b2c3d4,
  },
  {
    id: 'oddish',
    nationalId: 43,
    category: 'firered',
    nameZh: '走路草',
    nameEn: 'Oddish',
    nameJa: 'ナゾノクサ',
    level: 12,
    nicknameEn: 'ODDISH',
    moves: [71, 230, 0, 0],
    pps: [25, 20, 0, 0],
    metLocation: 125, // Route 24
    gameOfOrigin: 4,
    pid: 0xa2b3c4d5,
  },
  {
    id: 'psyduck',
    nationalId: 54,
    category: 'firered',
    nameZh: '可達鴨',
    nameEn: 'Psyduck',
    nameJa: 'コダック',
    level: 15,
    nicknameEn: 'PSYDUCK',
    moves: [10, 346, 39, 50],
    pps: [35, 15, 30, 20],
    metLocation: 91, // Cerulean City
    gameOfOrigin: 4,
    pid: 0xa3b4c5d6,
  },
  {
    id: 'growlithe',
    nationalId: 58,
    category: 'firered',
    nameZh: '卡蒂狗',
    nameEn: 'Growlithe',
    nameJa: 'ガーディ',
    level: 18,
    nicknameEn: 'GROWLITHE',
    moves: [44, 46, 52, 43],
    pps: [25, 20, 25, 30],
    metLocation: 109, // Route 8
    gameOfOrigin: 4,
    pid: 0xa4b5c6d7,
  },
  {
    id: 'shellder',
    nationalId: 90,
    category: 'firered',
    nameZh: '大舌貝',
    nameEn: 'Shellder',
    nameJa: 'シェルダー',
    level: 18,
    nicknameEn: 'SHELLDER',
    moves: [33, 110, 333, 48],
    pps: [35, 40, 30, 20],
    metLocation: 92, // Vermilion City
    gameOfOrigin: 4,
    pid: 0xa5b6c7d8,
  },
  {
    id: 'scyther',
    nationalId: 123,
    category: 'firered',
    nameZh: '飛天螳螂',
    nameEn: 'Scyther',
    nameJa: 'ストライク',
    level: 25,
    nicknameEn: 'SCYTHER',
    moves: [116, 228, 206, 97],
    pps: [30, 20, 40, 30],
    metLocation: 136, // Safari Zone
    gameOfOrigin: 4,
    pid: 0xa6b7c8d9,
  },
  {
    id: 'electabuzz',
    nationalId: 125,
    category: 'firered',
    nameZh: '電擊獸',
    nameEn: 'Electabuzz',
    nameJa: 'エレブー',
    level: 32,
    nicknameEn: 'ELECTABUZZ',
    moves: [43, 98, 113, 129],
    pps: [30, 30, 30, 20],
    metLocation: 142, // Power Plant
    gameOfOrigin: 4,
    pid: 0xa7b8c9da,
  },
  // LeafGreen Exclusives (Gen 1)
  {
    id: 'sandshrew',
    nationalId: 27,
    category: 'leafgreen',
    nameZh: '穿山鼠',
    nameEn: 'Sandshrew',
    nameJa: 'サンド',
    level: 10,
    nicknameEn: 'SANDSHREW',
    moves: [10, 111, 0, 0],
    pps: [35, 40, 0, 0],
    metLocation: 105, // Route 4
    gameOfOrigin: 5,
    pid: 0xb1c2d3e4,
  },
  {
    id: 'vulpix',
    nationalId: 37,
    category: 'leafgreen',
    nameZh: '六尾',
    nameEn: 'Vulpix',
    nameJa: 'ロコン',
    level: 18,
    nicknameEn: 'VULPIX',
    moves: [39, 46, 98, 261],
    pps: [30, 20, 30, 15],
    metLocation: 109, // Route 8
    gameOfOrigin: 5,
    pid: 0xb2c3d4e5,
  },
  {
    id: 'bellsprout',
    nationalId: 69,
    category: 'leafgreen',
    nameZh: '喇叭芽',
    nameEn: 'Bellsprout',
    nameJa: 'マダツボミ',
    level: 12,
    nicknameEn: 'BELLSPROUT',
    moves: [22, 74, 35, 0],
    pps: [25, 20, 20, 0],
    metLocation: 125, // Route 24
    gameOfOrigin: 5,
    pid: 0xb3c4d5e6,
  },
  {
    id: 'slowpoke',
    nationalId: 79,
    category: 'leafgreen',
    nameZh: '呆呆獸',
    nameEn: 'Slowpoke',
    nameJa: 'ヤドン',
    level: 15,
    nicknameEn: 'SLOWPOKE',
    moves: [174, 281, 45, 55],
    pps: [10, 10, 40, 25],
    metLocation: 91, // Cerulean City
    gameOfOrigin: 5,
    pid: 0xb4c5d6e7,
  },
  {
    id: 'staryu',
    nationalId: 120,
    category: 'leafgreen',
    nameZh: '海星星',
    nameEn: 'Staryu',
    nameJa: 'ヒトデマン',
    level: 18,
    nicknameEn: 'STARYU',
    moves: [106, 55, 229, 105],
    pps: [30, 25, 40, 5],
    metLocation: 92, // Vermilion City
    gameOfOrigin: 5,
    pid: 0xb5c6d7e8,
  },
  {
    id: 'pinsir',
    nationalId: 127,
    category: 'leafgreen',
    nameZh: '凱羅斯',
    nameEn: 'Pinsir',
    nameJa: 'カイロス',
    level: 25,
    nicknameEn: 'PINSIR',
    moves: [20, 69, 106, 279],
    pps: [20, 20, 30, 10],
    metLocation: 136, // Safari Zone
    gameOfOrigin: 5,
    pid: 0xb6c7d8e9,
  },
  {
    id: 'magmar',
    nationalId: 126,
    category: 'leafgreen',
    nameZh: '鴨嘴火獸',
    nameEn: 'Magmar',
    nameJa: 'ブーバー',
    level: 32,
    nicknameEn: 'MAGMAR',
    moves: [43, 52, 123, 108],
    pps: [30, 25, 20, 20],
    metLocation: 144, // Mt. Ember
    gameOfOrigin: 5,
    pid: 0xb7c8d9ea,
  },
];

function encodeGen3En(text: string, maxLen: number): Uint8Array {
  const out = new Uint8Array(maxLen);
  out.fill(0xff);
  for (let i = 0; i < Math.min(text.length, maxLen); i++) {
    const code = text.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      out[i] = 0xbb + (code - 65);
    } else if (code >= 97 && code <= 122) {
      out[i] = 0xd5 + (code - 97);
    } else if (code >= 48 && code <= 57) {
      out[i] = 0xa1 + (code - 48);
    } else {
      out[i] = 0x00;
    }
  }
  return out;
}

function randomUint32(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0]! >>> 0;
  }
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

function randomIv(): number {
  return randomUint32() & 0x1f;
}

/**
 * Generate a legal, unencrypted (GAEM) 80-byte .pk3 for a Gen 1 preset
 * with randomized PID and IVs (0..31 per stat).
 * Language follows UI displayLanguage ('ja' -> JP=1, 'en' -> EN=2).
 */
export function buildPresetPk3(presetId: string, lang: 'ja' | 'en' = 'en'): Uint8Array {
  const spec = GEN1_PRESETS.find((p) => p.id === presetId) ?? GEN1_PRESETS[1]!;
  const buf = new Uint8Array(80);
  const view = new DataView(buf.buffer);

  const pid = randomUint32();
  const tid = 12345;
  const sid = 54321;
  const otid = ((sid << 16) | tid) >>> 0;
  const isJp = lang === 'ja';

  view.setUint32(0x00, pid, true);
  view.setUint32(0x04, otid, true);
  buf.set(isJp ? encodeGen3Jp(spec.nameJa, 10) : encodeGen3En(spec.nicknameEn, 10), 0x08);
  view.setUint8(0x12, isJp ? 1 : 2); // 1=JP, 2=EN
  view.setUint8(0x13, 0x02); // hasSpecies = 1, isBadEgg = 0
  buf.set(isJp ? encodeGen3Jp('カントー', 7) : encodeGen3En('KANTO', 7), 0x14);
  view.setUint8(0x1b, 0x00);

  // GAEM unencrypted order
  const subView = new DataView(buf.buffer, 0x20, 48);

  // G (0..11)
  subView.setUint16(0x00, spec.nationalId, true); // Gen 1 IDs === Gen 3 internal IDs
  subView.setUint16(0x02, 0, true); // Held Item: None
  const expGroup = getExpGroupByNationalId(spec.nationalId);
  subView.setUint32(0x04, getMinExpForLevel(spec.level, expGroup), true);
  subView.setUint8(0x08, 0); // PP Bonuses
  subView.setUint8(0x09, 70); // Friendship

  // A (12..23)
  for (let i = 0; i < 4; i++) {
    subView.setUint16(12 + i * 2, spec.moves[i]!, true);
    subView.setUint8(12 + 0x08 + i, spec.pps[i]!);
  }

  // E (24..35): all 0

  // M (36..47)
  subView.setUint8(36 + 0x01, spec.metLocation);
  // Met Level, Game = 4 (FireRed) or 5 (LeafGreen), Ball = 4 (Poke Ball), OT Gender = 0
  const game = spec.gameOfOrigin ?? 4;
  const origins = (spec.level & 0x7f) | (game << 7) | (4 << 11);
  subView.setUint16(36 + 0x02, origins, true);

  // Randomized legal IVs (0..31 each)
  const ivWord =
    randomIv() |
    (randomIv() << 5) |
    (randomIv() << 10) |
    (randomIv() << 15) |
    (randomIv() << 20) |
    (randomIv() << 25);
  subView.setUint32(36 + 0x04, ivWord >>> 0, true);

  const checksum = computeChecksum(buf.subarray(0x20, 0x50));
  view.setUint16(0x1c, checksum, true);

  return buf;
}
