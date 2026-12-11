import Toybox.Graphics;
import Toybox.Lang;

//! Lazy-initialized 1D ByteArray bit-packed QR Code (Version 6-L, 41x41 = 211 bytes)
//! Supports up to 134 bytes in Byte mode (tailored for 108-char Base64 .pk3 export).
class QrCodeRenderer {
    private const QR_SIZE = 41;
    private const MATRIX_BYTES = 1681; // 41 * 41 byte-per-module (avoids bit-unpack Watchdog overhead)
    private const DATA_CODEWORDS = 136; // V6-L: 2 blocks * 68 data
    private const EC_CODEWORDS = 18;    // V6-L: 2 blocks * 18 EC
    private const BLOCK_DATA = 68;

    private var _cachedText as String or Null = null;
    private var _modules as ByteArray or Null = null;
    private var _gfExp as ByteArray or Null = null;
    private var _gfLog as ByteArray or Null = null;
    private var _labelKey as String = "";
    private var _labelBmps as Array<Graphics.BufferedBitmapReference or Null> = [null, null, null, null];

    public function initialize() {
    }

    //! Free cached QR matrix when export mode is turned off.
    public function clearCache() as Void {
        _cachedText = null;
        _modules = null;
        _gfExp = null;
        _gfLog = null;
        _labelKey = "";
        _labelBmps = [null, null, null, null];
    }

    //! Pre-encode QR matrix in a single pass (e.g. from onSettingsChanged).
    public function prepare(text as String) as Void {
        if (text.length() == 0) {
            return;
        }
        encodeAll(text);
    }

    //! Draw centered high-contrast QR code with Pokemon summary on 416x416 screen.
    public function draw(dc as Dc, text as String, engine as Pk3DayCareEngine or Null) as Void {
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

        encodeAll(text);
        if (_modules == null) {
            dc.setColor(0x4B5563, Graphics.COLOR_TRANSPARENT);
            dc.drawText(
                width / 2,
                height / 2,
                Graphics.FONT_SMALL,
                "QR Error",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER
            );
            return;
        }

        // Top summary: #ID Name · Lv.before->after & +EXP/+FR/Days/Pickups
        var topLine1 = "Export .pk3";
        var topLine2 = "";
        var botLine1 = "";
        var botLine2 = "";

        if (engine != null && engine.hasLoadedPokemon()) {
            var spName = engine.getSpeciesName();
            var idPrefix = "#" + engine.getNationalId().toString();
            var summary = engine.getGrowthSummary();
            var beforeLv = summary[:beforeLevel] as Number;
            var afterLv = summary[:afterLevel] as Number;
            var lvText = (afterLv > beforeLv)
                ? ("Lv." + beforeLv.toString() + "->" + afterLv.toString())
                : ("Lv." + afterLv.toString());

            if (spName.length() > 0) {
                topLine1 = idPrefix + " " + spName + " - " + lvText;
            } else {
                topLine1 = idPrefix + " - " + lvText;
            }

            var expDelta = summary[:expDelta] as Number;
            var frDelta = summary[:friendshipDelta] as Number;
            var days = summary[:days] as Number;
            var pickups = summary[:pickups] as Number;
            topLine2 = "EXP +" + expDelta.toString() +
                       "  FR +" + frDelta.toString() +
                       "  " + days.toString() + "d  " +
                       pickups.toString() + "pkt";

            var evDeltas = summary[:evDeltas] as Array<Number>;
            botLine1 = "HP +" + evDeltas[0].toString() + "  ATK +" + evDeltas[1].toString() + "  DEF +" + evDeltas[2].toString();
            botLine2 = "SPA +" + evDeltas[3].toString() + "  SPD +" + evDeltas[4].toString() + "  SPE +" + evDeltas[5].toString();
        }

        var labelKey = topLine1 + "|" + topLine2 + "|" + botLine1 + "|" + botLine2;
        if (!_labelKey.equals(labelKey)) {
            _labelKey = labelKey;
            _labelBmps = [
                makeScaledLabel(dc, topLine1, 0x111827, 78),
                makeScaledLabel(dc, topLine2, 0x4B5563, 72),
                makeScaledLabel(dc, botLine1, 0x374151, 70),
                makeScaledLabel(dc, botLine2, 0x374151, 70)
            ];
        }

        drawScaledLabel(dc, width / 2, topLine2.length() > 0 ? 52 : 64, _labelBmps[0], 78, 220);
        if (topLine2.length() > 0) {
            drawScaledLabel(dc, width / 2, 78, _labelBmps[1], 72, 240);
        }

        // 41x41 modules * 5px = 205x205 px centered (horizontal run-length for speed)
        var modSize = 5;
        var qrPx = QR_SIZE * modSize; // 205
        var x0 = (width - qrPx) / 2;
        var y0 = (height - qrPx) / 2;

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        var mods = _modules as ByteArray;
        for (var y = 0; y < QR_SIZE; y++) {
            var rowOff = y * QR_SIZE;
            var py = y0 + y * modSize;
            var x = 0;
            while (x < QR_SIZE) {
                if (mods[rowOff + x] != 0) {
                    var startX = x;
                    while (x < QR_SIZE && mods[rowOff + x] != 0) {
                        x++;
                    }
                    dc.fillRectangle(x0 + startX * modSize, py, (x - startX) * modSize, modSize);
                } else {
                    x++;
                }
            }
        }

        // Bottom EV stats
        if (botLine1.length() > 0) {
            drawScaledLabel(dc, width / 2, 334, _labelBmps[2], 70, 290);
            drawScaledLabel(dc, width / 2, 360, _labelBmps[3], 70, 250);
        }
    }

    private function makeScaledLabel(dc as Dc, text as String, color as Number, pct as Number) as Graphics.BufferedBitmapReference or Null {
        if (text.length() == 0) {
            return null;
        }
        var tw = dc.getTextWidthInPixels(text, Graphics.FONT_XTINY) + 4;
        var th = Graphics.getFontHeight(Graphics.FONT_XTINY);
        var ref = Graphics.createBufferedBitmap({ :width => tw, :height => th });
        var bmp = ref.get();
        if (bmp != null) {
            var bdc = bmp.getDc();
            bdc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            bdc.clear();
            bdc.setColor(color, Graphics.COLOR_TRANSPARENT);
            bdc.drawText(tw / 2, th / 2, Graphics.FONT_XTINY, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
        return ref;
    }

    private function drawScaledLabel(dc as Dc, cx as Number, cy as Number, ref as Graphics.BufferedBitmapReference or Null, pct as Number, maxW as Number) as Void {
        if (ref == null) {
            return;
        }
        var bmp = (ref as Graphics.BufferedBitmapReference).get();
        if (bmp == null) {
            return;
        }
        var sw = (bmp.getWidth() * pct) / 100;
        var sh = (bmp.getHeight() * pct) / 100;
        if (sw > maxW) {
            sh = (sh * maxW) / sw;
            sw = maxW;
        }
        dc.drawScaledBitmap(cx - sw / 2, cy - sh / 2, sw, sh, ref as Graphics.BufferedBitmapReference);
    }

    private function encodeAll(text as String) as Void {
        if (_cachedText != null && _cachedText.equals(text) && _modules != null) {
            return;
        }
        _cachedText = text;
        _modules = null;

        var mods = new [MATRIX_BYTES]b;
        var isFunc = new [MATRIX_BYTES]b;
        drawFunctionPatterns(mods, isFunc);
        ensureGfTables();

        var codewords = buildCodewords(text);
        var totalBits = codewords.size() * 8;
        var right = QR_SIZE - 1;
        var bitIdx = 0;
        var up = true;

        while (right >= 1) {
            if (right == 6) {
                right = 5;
            }
            for (var vert = 0; vert < QR_SIZE; vert++) {
                var y = up ? (QR_SIZE - 1 - vert) : vert;
                var rowOff = y * QR_SIZE;
                for (var j = 0; j < 2; j++) {
                    var x = right - j;
                    var idx = rowOff + x;
                    if (isFunc[idx] == 0) {
                        var dark = false;
                        if (bitIdx < totalBits) {
                            dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) == 1;
                            bitIdx++;
                        }
                        if (((x + y) & 1) == 0) {
                            dark = !dark;
                        }
                        mods[idx] = dark ? 1 : 0;
                    }
                }
            }
            up = !up;
            right -= 2;
        }

        writeFormatInfo(mods, isFunc, 0);
        _modules = mods;
    }

    private function setMod(mods as ByteArray, isFunc as ByteArray, x as Number, y as Number, dark as Boolean, markFunc as Boolean) as Void {
        if (x < 0 || x >= QR_SIZE || y < 0 || y >= QR_SIZE) {
            return;
        }
        var idx = y * QR_SIZE + x;
        mods[idx] = dark ? 1 : 0;
        if (markFunc) {
            isFunc[idx] = 1;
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

    private function ensureGfTables() as Void {
        if (_gfExp != null && _gfLog != null) {
            return;
        }
        var expTbl = new [512]b;
        var logTbl = new [256]b;
        var x = 1;
        for (var i = 0; i < 255; i++) {
            expTbl[i] = x & 0xFF;
            expTbl[i + 255] = x & 0xFF;
            logTbl[x & 0xFF] = i & 0xFF;
            x <<= 1;
            if ((x & 0x100) != 0) {
                x ^= 0x11D;
            }
        }
        _gfExp = expTbl;
        _gfLog = logTbl;
    }

    private function computeBlockEc(data as ByteArray, start as Number, len as Number, gen as ByteArray) as ByteArray {
        ensureGfTables();
        var logTbl = _gfLog as ByteArray;
        var expTbl = _gfExp as ByteArray;
        var rem = new [EC_CODEWORDS]b;
        for (var i = 0; i < len; i++) {
            var factor = (data[start + i] ^ rem[0]) & 0xFF;
            var logF = factor != 0 ? logTbl[factor] : 0;
            for (var j = 0; j < EC_CODEWORDS - 1; j++) {
                var g = gen[j];
                var prod = (factor != 0 && g != 0) ? expTbl[logF + logTbl[g]] : 0;
                rem[j] = (rem[j + 1] ^ prod) & 0xFF;
            }
            var gLast = gen[EC_CODEWORDS - 1];
            rem[EC_CODEWORDS - 1] = (factor != 0 && gLast != 0) ? expTbl[logF + logTbl[gLast]] : 0;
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
        // Mode: Byte (0100) + 8-bit length + byte payload (4-bit shifted once)
        data[0] = (0x40 | (len >> 4)) & 0xFF;
        data[1] = ((len & 0x0F) << 4) & 0xFF;
        for (var i = 0; i < len; i++) {
            var b = utf8[i] & 0xFF;
            data[1 + i] = (data[1 + i] | (b >> 4)) & 0xFF;
            data[2 + i] = ((b & 0x0F) << 4) & 0xFF;
        }

        // Pad remaining codewords with 0xEC, 0x11
        var byteIdx = 2 + len;
        var padToggle = true;
        while (byteIdx < DATA_CODEWORDS) {
            data[byteIdx] = padToggle ? 0xEC : 0x11;
            padToggle = !padToggle;
            byteIdx++;
        }

        // Hardcoded V6-L Reed-Solomon generator polynomial for EC_CODEWORDS = 18
        var gen = [239, 251, 183, 113, 149, 175, 199, 215, 240, 220, 73, 82, 173, 75, 32, 67, 217, 146]b;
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

}
