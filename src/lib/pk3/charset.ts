/**
 * Gen 3 proprietary character encoding decoder (read-only display for Nickname & OT Name).
 * Reference: Bulbapedia "Character encoding (Generation III)"
 */

const GEN3_EN_CHAR_MAP: Record<number, string> = {
  0x00: ' ',
  0xab: '!',
  0xac: '?',
  0xad: '.',
  0xae: '-',
  0xb0: '…',
  0xb1: '“',
  0xb2: '”',
  0xb3: '‘',
  0xb4: '’',
  0xb5: '♂',
  0xb6: '♀',
  0xb8: ',',
  0xba: '/',
};

/**
 * Decode Gen 3 encoded bytes (termination byte 0xFF).
 * Supports English/International ASCII-like range and basic Japanese kana fallback.
 */
export function decodeGen3String(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]!;
    if (b === 0xff) break;

    if (b in GEN3_EN_CHAR_MAP) {
      out += GEN3_EN_CHAR_MAP[b];
    } else if (b >= 0xa1 && b <= 0xaa) {
      // Digits 0-9 (0xA1..0xAA)
      out += String(b - 0xa1);
    } else if (b >= 0xbb && b <= 0xd4) {
      // Uppercase A-Z (0xBB..0xD4)
      out += String.fromCharCode(65 + (b - 0xbb));
    } else if (b >= 0xd5 && b <= 0xee) {
      // Lowercase a-z (0xD5..0xEE)
      out += String.fromCharCode(97 + (b - 0xd5));
    } else if (b >= 0x01 && b <= 0x50) {
      // Japanese Hiragana / Katakana range placeholder if JP save
      out += '?';
    } else {
      out += '?';
    }
  }
  return out.trim() || '(Unknown)';
}
