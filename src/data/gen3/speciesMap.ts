/**
 * Gen 3 Internal Species ID <-> National Dex ID mapping and Growth Rate (EXP Group).
 *
 * In Gen 3 (.pk3), Species IDs #1-#251 match National Dex #1-#251.
 * IDs #252-#276 are unused '?' slots.
 * IDs #277-#411 are Hoenn Pokemon in internal development order (with Chimecho at #411).
 */

export type ExpGroup =
  | 'erratic'
  | 'fast'
  | 'medium_fast'
  | 'medium_slow'
  | 'slow'
  | 'fluctuating';

// Internal Gen 3 IDs 277..411 mapped to National Dex IDs
const HOENN_INTERNAL_TO_NATIONAL: readonly number[] = [
  252, 253, 254, // 277-279: Treecko, Grovyle, Sceptile
  255, 256, 257, // 280-282: Torchic, Combusken, Blaziken
  258, 259, 260, // 283-285: Mudkip, Marshtomp, Swampert
  261, 262,      // 286-287: Poochyena, Mightyena
  263, 264,      // 288-289: Zigzagoon, Linoone
  265, 266, 267, 268, 269, // 290-294: Wurmple, Silcoon, Beautifly, Cascoon, Dustox
  270, 271, 272, // 295-297: Lotad, Lombre, Ludicolo
  273, 274, 275, // 298-300: Seedot, Nuzleaf, Shiftry
  290, 291, 292, // 301-303: Nincada, Ninjask, Shedinja
  276, 277,      // 304-305: Taillow, Swellow
  285, 286,      // 306-307: Shroomish, Breloom
  327,           // 308: Spinda
  278, 279,      // 309-310: Wingull, Pelipper
  283, 284,      // 311-312: Surskit, Masquerain
  320, 321,      // 313-314: Wailmer, Wailord
  300, 301,      // 315-316: Skitty, Delcatty
  352,           // 317: Kecleon
  343, 344,      // 318-319: Baltoy, Claydol
  299,           // 320: Nosepass
  324,           // 321: Torkoal
  302,           // 322: Sableye
  339, 340,      // 323-324: Barboach, Whiscash
  370,           // 325: Luvdisc
  341, 342,      // 326-327: Corphish, Crawdaunt
  349, 350,      // 328-329: Feebas, Milotic
  318, 319,      // 330-331: Carvanha, Sharpedo
  328, 329, 330, // 332-334: Trapinch, Vibrava, Flygon
  296, 297,      // 335-336: Makuhita, Hariyama
  309, 310,      // 337-338: Electrike, Manectric
  322, 323,      // 339-340: Numel, Camerupt
  363, 364, 365, // 341-343: Spheal, Sealeo, Walrein
  331, 332,      // 344-345: Cacnea, Cacturne
  361, 362,      // 346-347: Snorunt, Glalie
  337,           // 348: Lunatone
  338,           // 349: Solrock
  298,           // 350: Azurill
  325, 326,      // 351-352: Spoink, Grumpig
  311,           // 353: Plusle
  312,           // 354: Minun
  303,           // 355: Mawile
  307, 308,      // 356-357: Meditite, Medicham
  333, 334,      // 358-359: Swablu, Altaria
  360,           // 360: Wynaut
  355, 356,      // 361-362: Duskull, Dusclops
  315,           // 363: Roselia
  287, 288, 289, // 364-366: Slakoth, Vigoroth, Slaking
  316, 317,      // 367-368: Gulpin, Swalot
  357,           // 369: Tropius
  293, 294, 295, // 370-372: Whismur, Loudred, Exploud
  366, 367, 368, // 373-375: Clamperl, Huntail, Gorebyss
  359,           // 376: Absol
  353, 354,      // 377-378: Shuppet, Banette
  336,           // 379: Seviper
  335,           // 380: Zangoose
  369,           // 381: Relicanth
  304, 305, 306, // 382-384: Aron, Lairon, Aggron
  351,           // 385: Castform
  313,           // 386: Volbeat
  314,           // 387: Illumise
  345, 346,      // 388-389: Lileep, Cradily
  347, 348,      // 390-391: Anorith, Armaldo
  280, 281, 282, // 392-394: Ralts, Kirlia, Gardevoir
  371, 372, 373, // 395-397: Bagon, Shelgon, Salamence
  374, 375, 376, // 398-400: Beldum, Metang, Metagross
  377, 378, 379, // 401-403: Regirock, Regice, Registeel
  382, 383, 384, // 404-406: Kyogre, Groudon, Rayquaza
  380, 381,      // 407-408: Latias, Latios
  385,           // 409: Jirachi
  386,           // 410: Deoxys
  358,           // 411: Chimecho
];

/**
 * Convert Gen 3 internal species ID (from .pk3 Growth 0x00) to National Dex ID (1-386).
 * Returns null for invalid/unused slots (0, 252-276, >411).
 */
export function gen3InternalToNational(internalId: number): number | null {
  if (internalId >= 1 && internalId <= 251) {
    return internalId;
  }
  if (internalId >= 277 && internalId <= 411) {
    return HOENN_INTERNAL_TO_NATIONAL[internalId - 277] ?? null;
  }
  return null;
}

/**
 * Compact EXP Group encoding for National Dex #1..#386:
 * 0 = erratic, 1 = fast, 2 = medium_fast, 3 = medium_slow, 4 = slow, 5 = fluctuating
 */
const EXP_GROUP_CODES: readonly ExpGroup[] = [
  'erratic',
  'fast',
  'medium_fast',
  'medium_slow',
  'slow',
  'fluctuating',
];

// 386 digits, index 0 = #001 Bulbasaur, index 385 = #386 Deoxys
const NATIONAL_EXP_GROUP_DIGITS =
  // 001-050
  '33333333322222233322222222223333331122112233322222' +
  // 051-100
  '22222224433333333333344333222222222222244333222222' +
  // 101-150
  '22222222224412222222222222242242222222222444444444' +
  // 151-200
  '33333333332222222221111112222222221122222112222244' +
  // 201-250
  '22222222112224222222112211244444221122222144444444' +
  // 251-300
  '33333333332222222223332222222222222225555555550002' +
  // 301-350
  '11344422442205355445522211133333000511225522000000' +
  // 351-386
  '222222214422222222424444444444444444';

export function getExpGroupByNationalId(nationalId: number): ExpGroup {
  if (nationalId < 1 || nationalId > 386) {
    return 'medium_fast';
  }
  const digit = Number(NATIONAL_EXP_GROUP_DIGITS[nationalId - 1]);
  return EXP_GROUP_CODES[digit] ?? 'medium_fast';
}
