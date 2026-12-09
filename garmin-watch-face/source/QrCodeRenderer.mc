import Toybox.Graphics;
import Toybox.Lang;

//! Lazy-initialized 1D ByteArray bit-packed QR Code (Version 6-L, 41x41 = 211 bytes)
//! Supports up to 134 bytes in Byte mode (tailored for 108-char Base64 .pk3 export).
class QrCodeRenderer {
    private const QR_SIZE = 41;
    private const MATRIX_BYTES = 211; // ceil(41 * 41 / 8)
    private const DATA_CODEWORDS = 136; // V6-L: 2 blocks * 68 data
    private const EC_CODEWORDS = 18;    // V6-L: 2 blocks * 18 EC
    private const BLOCK_DATA = 68;

    private var _cachedText as String or Null = null;
    private var _modules as ByteArray or Null = null;

    public function initialize() {
    }

    //! Free cached QR matrix when export mode is off or watch enters sleep.
    public function clearCache() as Void {
        _cachedText = null;
        _modules = null;
    }

    //! Draw centered high-contrast QR code on 416x416 screen.
    public function draw(dc as Dc, text as String) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();

        // High-contrast pure white background
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_WHITE);
        dc.clear();

        if (text.length() == 0) {
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.drawText(
                width / 2,
                height / 2,
                Graphics.FONT_SMALL,
                "No Pokemon Data",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER
            );
            return;
        }

        ensureEncoded(text);
        if (_modules == null) {
            return;
        }

        // Top title
        dc.setColor(0x111827, Graphics.COLOR_TRANSPARENT);
        dc.drawText(
            width / 2,
            64,
            Graphics.FONT_XTINY,
            "Export .pk3 -> /pocket",
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER
        );

        // 41x41 modules * 5px = 205x205 px centered
        var modSize = 5;
        var qrPx = QR_SIZE * modSize; // 205
        var x0 = (width - qrPx) / 2;
        var y0 = (height - qrPx) / 2;

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        var mods = _modules as ByteArray;
        for (var y = 0; y < QR_SIZE; y++) {
            var rowOff = y * QR_SIZE;
            for (var x = 0; x < QR_SIZE; x++) {
                if (getBit(mods, rowOff + x)) {
                    dc.fillRectangle(x0 + x * modSize, y0 + y * modSize, modSize, modSize);
                }
            }
        }

        // Bottom caption
        dc.setColor(0x4B5563, Graphics.COLOR_TRANSPARENT);
        dc.drawText(
            width / 2,
            344,
            Graphics.FONT_XTINY,
            text.length().toString() + " chars Base64",
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER
        );
    }

    private function ensureEncoded(text as String) as Void {
        if (_cachedText != null && _cachedText.equals(text) && _modules != null) {
            return;
        }
        _cachedText = text;
        _modules = encodeV6L(text);
    }

    private function getBit(buf as ByteArray, idx as Number) as Boolean {
        return ((buf[idx >> 3] >> (idx & 7)) & 1) == 1;
    }

    private function setBit(buf as ByteArray, idx as Number, val as Boolean) as Void {
        var byteIdx = idx >> 3;
        var mask = 1 << (idx & 7);
        if (val) {
            buf[byteIdx] = (buf[byteIdx] | mask) & 0xFF;
        } else {
            buf[byteIdx] = (buf[byteIdx] & (~mask)) & 0xFF;
        }
    }

    private function setMod(mods as ByteArray, isFunc as ByteArray, x as Number, y as Number, dark as Boolean, markFunc as Boolean) as Void {
        if (x < 0 || x >= QR_SIZE || y < 0 || y >= QR_SIZE) {
            return;
        }
        var idx = y * QR_SIZE + x;
        setBit(mods, idx, dark);
        if (markFunc) {
            setBit(isFunc, idx, true);
        }
    }

    private function drawFinder(mods as ByteArray, isFunc as ByteArray, fx as Number, fy as Number) as Void {
        for (var dy = -1; dy <= 7; dy++) {
            for (var dx = -1; dx <= 7; dx++) {
                var x = fx + dx;
                var y = fy + dy;
                if (x < 0 || x >= QR_SIZE || y < 0 || y >= QR_SIZE) {
                    continue;
                }
                var dark = false;
                if (dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6) {
                    if (dx == 0 || dx == 6 || dy == 0 || dy == 6) {
                        dark = true;
                    } else if (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) {
                        dark = true;
                    }
                }
                setMod(mods, isFunc, x, y, dark, true);
            }
        }
    }

    private function drawAlignment(mods as ByteArray, isFunc as ByteArray, cx as Number, cy as Number) as Void {
        for (var dy = -2; dy <= 2; dy++) {
            for (var dx = -2; dx <= 2; dx++) {
                var dist = dx < 0 ? -dx : dx;
                var ady = dy < 0 ? -dy : dy;
                if (ady > dist) {
                    dist = ady;
                }
                setMod(mods, isFunc, cx + dx, cy + dy, dist != 1, true);
            }
        }
    }

    private function drawFunctionPatterns(mods as ByteArray, isFunc as ByteArray) as Void {
        // 3 Finder patterns + separators
        drawFinder(mods, isFunc, 0, 0);
        drawFinder(mods, isFunc, QR_SIZE - 7, 0);
        drawFinder(mods, isFunc, 0, QR_SIZE - 7);

        // Timing patterns
        for (var i = 8; i < QR_SIZE - 8; i++) {
            var dark = (i & 1) == 0;
            setMod(mods, isFunc, i, 6, dark, true);
            setMod(mods, isFunc, 6, i, dark, true);
        }

        // Alignment pattern for V6 at (34, 34)
        drawAlignment(mods, isFunc, 34, 34);

        // Dark module
        setMod(mods, isFunc, 8, 4 * 6 + 9, true, true);

        // Reserve format info areas
        for (var i = 0; i <= 8; i++) {
            if (i != 6) {
                setMod(mods, isFunc, 8, i, false, true);
                setMod(mods, isFunc, i, 8, false, true);
            }
        }
        for (var i = QR_SIZE - 8; i < QR_SIZE; i++) {
            setMod(mods, isFunc, 8, i, false, true);
            setMod(mods, isFunc, i, 8, false, true);
        }
    }

    private function writeFormatInfo(mods as ByteArray, isFunc as ByteArray, mask as Number) as Void {
        // EC Level L = 01 (bits 4..3), Mask = 0..7 (bits 2..0)
        var data = (1 << 3) | mask;
        var rem = data;
        for (var i = 0; i < 10; i++) {
            rem = (rem << 1) ^ (((rem >> 9) & 1) * 0x537);
        }
        var bits = ((data << 10) | rem) ^ 0x5412;

        // First copy (around top-left finder)
        for (var i = 0; i <= 5; i++) {
            setMod(mods, isFunc, 8, i, ((bits >> i) & 1) == 1, false);
        }
        setMod(mods, isFunc, 8, 7, ((bits >> 6) & 1) == 1, false);
        setMod(mods, isFunc, 8, 8, ((bits >> 7) & 1) == 1, false);
        setMod(mods, isFunc, 7, 8, ((bits >> 8) & 1) == 1, false);
        for (var i = 9; i < 15; i++) {
            setMod(mods, isFunc, 14 - i, 8, ((bits >> i) & 1) == 1, false);
        }

        // Second copy (top-right and bottom-left)
        for (var i = 0; i < 8; i++) {
            setMod(mods, isFunc, QR_SIZE - 1 - i, 8, ((bits >> i) & 1) == 1, false);
        }
        for (var i = 8; i < 15; i++) {
            setMod(mods, isFunc, 8, QR_SIZE - 15 + i, ((bits >> i) & 1) == 1, false);
        }
    }

    private function gfMul(a as Number, b as Number) as Number {
        var res = 0;
        var aa = a;
        var bb = b;
        while (bb > 0) {
            if ((bb & 1) != 0) {
                res ^= aa;
            }
            aa <<= 1;
            if ((aa & 0x100) != 0) {
                aa ^= 0x11D;
            }
            bb >>= 1;
        }
        return res;
    }

    private function computeEcGenerator() as ByteArray {
        var gen = new [EC_CODEWORDS]b;
        gen[EC_CODEWORDS - 1] = 1;
        var root = 1;
        for (var i = 0; i < EC_CODEWORDS; i++) {
            for (var j = 0; j < EC_CODEWORDS; j++) {
                gen[j] = gfMul(gen[j], root);
                if (j + 1 < EC_CODEWORDS) {
                    gen[j] ^= gen[j + 1];
                }
            }
            root = gfMul(root, 0x02);
        }
        return gen;
    }

    private function computeBlockEc(data as ByteArray, start as Number, len as Number, gen as ByteArray) as ByteArray {
        var rem = new [EC_CODEWORDS]b;
        for (var i = 0; i < len; i++) {
            var factor = data[start + i] ^ rem[0];
            for (var j = 0; j < EC_CODEWORDS - 1; j++) {
                rem[j] = rem[j + 1] ^ gfMul(gen[j], factor);
            }
            rem[EC_CODEWORDS - 1] = gfMul(gen[EC_CODEWORDS - 1], factor);
        }
        return rem;
    }

    private function buildCodewords(text as String) as ByteArray {
        var utf8 = text.toUtf8Array();
        var len = utf8.size();
        if (len > 134) {
            len = 134;
        }

        var data = new [DATA_CODEWORDS]b;
        var bitPos = 0;

        // Mode: Byte (0100), 4 bits
        bitPos = appendBits(data, bitPos, 4, 4);
        // Character count: 8 bits
        bitPos = appendBits(data, bitPos, len, 8);
        // Payload bytes
        for (var i = 0; i < len; i++) {
            bitPos = appendBits(data, bitPos, utf8[i] & 0xFF, 8);
        }
        // Terminator (up to 4 zero bits)
        var remBits = DATA_CODEWORDS * 8 - bitPos;
        var termLen = remBits < 4 ? remBits : 4;
        bitPos = appendBits(data, bitPos, 0, termLen);

        // Pad to byte boundary
        if ((bitPos & 7) != 0) {
            bitPos += 8 - (bitPos & 7);
        }

        // Pad codewords 0xEC, 0x11
        var byteIdx = bitPos >> 3;
        var padToggle = true;
        while (byteIdx < DATA_CODEWORDS) {
            data[byteIdx] = padToggle ? 0xEC : 0x11;
            padToggle = !padToggle;
            byteIdx++;
        }

        // Reed-Solomon EC for 2 blocks of 68 data + 18 EC
        var gen = computeEcGenerator();
        var ec0 = computeBlockEc(data, 0, BLOCK_DATA, gen);
        var ec1 = computeBlockEc(data, BLOCK_DATA, BLOCK_DATA, gen);

        // Interleave into 172 total codewords
        var all = new [DATA_CODEWORDS + EC_CODEWORDS * 2]b;
        var outIdx = 0;
        for (var i = 0; i < BLOCK_DATA; i++) {
            all[outIdx] = data[i];
            outIdx++;
            all[outIdx] = data[BLOCK_DATA + i];
            outIdx++;
        }
        for (var i = 0; i < EC_CODEWORDS; i++) {
            all[outIdx] = ec0[i];
            outIdx++;
            all[outIdx] = ec1[i];
            outIdx++;
        }
        return all;
    }

    private function appendBits(buf as ByteArray, bitPos as Number, val as Number, numBits as Number) as Number {
        var pos = bitPos;
        for (var i = numBits - 1; i >= 0; i--) {
            if (((val >> i) & 1) == 1) {
                var byteIdx = pos >> 3;
                var bitOffset = 7 - (pos & 7);
                buf[byteIdx] = (buf[byteIdx] | (1 << bitOffset)) & 0xFF;
            }
            pos++;
        }
        return pos;
    }

    private function placeDataCodewords(mods as ByteArray, isFunc as ByteArray, codewords as ByteArray) as Void {
        var totalBits = codewords.size() * 8;
        var bitIdx = 0;
        var up = true;

        for (var right = QR_SIZE - 1; right >= 1; right -= 2) {
            if (right == 6) {
                right = 5;
            }
            for (var vert = 0; vert < QR_SIZE; vert++) {
                var y = up ? (QR_SIZE - 1 - vert) : vert;
                for (var j = 0; j < 2; j++) {
                    var x = right - j;
                    var idx = y * QR_SIZE + x;
                    if (!getBit(isFunc, idx)) {
                        var dark = false;
                        if (bitIdx < totalBits) {
                            dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) == 1;
                            bitIdx++;
                        }
                        setBit(mods, idx, dark);
                    }
                }
            }
            up = !up;
        }
    }

    private function applyMask(mods as ByteArray, isFunc as ByteArray, mask as Number) as Void {
        for (var y = 0; y < QR_SIZE; y++) {
            for (var x = 0; x < QR_SIZE; x++) {
                var idx = y * QR_SIZE + x;
                if (getBit(isFunc, idx)) {
                    continue;
                }
                var invert = false;
                if (mask == 0) {
                    invert = ((x + y) & 1) == 0;
                } else if (mask == 1) {
                    invert = (y & 1) == 0;
                } else if (mask == 2) {
                    invert = (x % 3) == 0;
                } else if (mask == 3) {
                    invert = ((x + y) % 3) == 0;
                } else if (mask == 4) {
                    invert = (((y / 2) + (x / 3)) & 1) == 0;
                } else if (mask == 5) {
                    invert = ((x * y) % 2 + (x * y) % 3) == 0;
                } else if (mask == 6) {
                    invert = ((((x * y) % 2) + ((x * y) % 3)) & 1) == 0;
                } else if (mask == 7) {
                    invert = ((((x + y) % 2) + ((x * y) % 3)) & 1) == 0;
                }
                if (invert) {
                    setBit(mods, idx, !getBit(mods, idx));
                }
            }
        }
    }

    private function evaluatePenalty(mods as ByteArray) as Number {
        var penalty = 0;

        // Rule 1: 5+ consecutive same-color modules in rows and cols
        for (var y = 0; y < QR_SIZE; y++) {
            var runColor = false;
            var runLen = 0;
            for (var x = 0; x < QR_SIZE; x++) {
                var c = getBit(mods, y * QR_SIZE + x);
                if (x == 0 || c != runColor) {
                    if (runLen >= 5) {
                        penalty += 3 + (runLen - 5);
                    }
                    runColor = c;
                    runLen = 1;
                } else {
                    runLen++;
                }
            }
            if (runLen >= 5) {
                penalty += 3 + (runLen - 5);
            }
        }
        for (var x = 0; x < QR_SIZE; x++) {
            var runColor = false;
            var runLen = 0;
            for (var y = 0; y < QR_SIZE; y++) {
                var c = getBit(mods, y * QR_SIZE + x);
                if (y == 0 || c != runColor) {
                    if (runLen >= 5) {
                        penalty += 3 + (runLen - 5);
                    }
                    runColor = c;
                    runLen = 1;
                } else {
                    runLen++;
                }
            }
            if (runLen >= 5) {
                penalty += 3 + (runLen - 5);
            }
        }

        // Rule 2: 2x2 blocks of same color
        for (var y = 0; y < QR_SIZE - 1; y++) {
            for (var x = 0; x < QR_SIZE - 1; x++) {
                var c = getBit(mods, y * QR_SIZE + x);
                if (c == getBit(mods, y * QR_SIZE + x + 1) &&
                    c == getBit(mods, (y + 1) * QR_SIZE + x) &&
                    c == getBit(mods, (y + 1) * QR_SIZE + x + 1)) {
                    penalty += 3;
                }
            }
        }

        // Rule 4: dark module ratio deviation from 50%
        var darkCount = 0;
        var total = QR_SIZE * QR_SIZE;
        for (var i = 0; i < total; i++) {
            if (getBit(mods, i)) {
                darkCount++;
            }
        }
        var pct = (darkCount * 100) / total;
        var diff = pct - 50;
        if (diff < 0) {
            diff = -diff;
        }
        penalty += (diff / 5) * 10;

        return penalty;
    }

    private function encodeV6L(text as String) as ByteArray {
        var mods = new [MATRIX_BYTES]b;
        var isFunc = new [MATRIX_BYTES]b;

        drawFunctionPatterns(mods, isFunc);
        var codewords = buildCodewords(text);
        placeDataCodewords(mods, isFunc, codewords);

        // Evaluate masks 0..7 in-place using XOR toggle
        var bestMask = 0;
        var bestPenalty = 0x7FFFFFFF;
        for (var m = 0; m < 8; m++) {
            applyMask(mods, isFunc, m);
            writeFormatInfo(mods, isFunc, m);
            var p = evaluatePenalty(mods);
            if (p < bestPenalty) {
                bestPenalty = p;
                bestMask = m;
            }
            applyMask(mods, isFunc, m);
        }

        applyMask(mods, isFunc, bestMask);
        writeFormatInfo(mods, isFunc, bestMask);
        return mods;
    }
}
