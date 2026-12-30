import Toybox.Graphics;
import Toybox.Lang;

//! Lazy-initialized staged QR Code encoder & renderer (Version 6-L, 41x41).
//! Supports up to 134 bytes in Byte mode (tailored for 108/128-char Base64 .pk3 export).
class QrCodeRenderer {
    private const QR_SIZE = 41;
    private const MATRIX_BYTES = 1681;
    private const DATA_CODEWORDS = 136; // V6-L: 2 blocks * 68 data
    private const EC_CODEWORDS = 18;    // V6-L: 2 blocks * 18 EC
    private const BLOCK_DATA = 68;

    private const STAGE_IDLE = 0;
    private const STAGE_EC0 = 1;
    private const STAGE_EC1 = 2;
    private const STAGE_PLACE_A = 3;
    private const STAGE_PLACE_B = 4;
    private const STAGE_READY = 5;

    private var _cachedText as String or Null = null;
    private var _modules as ByteArray or Null = null;
    private var _stage as Number = 0;

    // Immutable V6-L lookup tables & function-pattern template (cached across clears)
    private var _gfExp as ByteArray or Null = null;
    private var _gfLog as ByteArray or Null = null;
    private var _genLog as ByteArray or Null = null;
    private var _baseMods as ByteArray or Null = null;
    private var _baseFunc as ByteArray or Null = null;

    // Incremental encoding working state
    private var _workData as ByteArray or Null = null;
    private var _workEc0 as ByteArray or Null = null;
    private var _workCodewords as ByteArray or Null = null;
    private var _workMods as ByteArray or Null = null;
    private var _workRight as Number = 0;
    private var _workByteIdx as Number = 0;
    private var _workCurByte as Number = 0;
    private var _workBitMask as Number = 0x80;
    private var _workUp as Boolean = true;

    private var _labelKey as String = "";
    private var _labelBmps as Array<Graphics.BufferedBitmapReference or Null> = [null, null, null, null];
    private var _labelWidths as Array<Number> = [0, 0, 0, 0];
    private var _labelHeights as Array<Number> = [0, 0, 0, 0];

    public function initialize() {
    }

    //! Free cached QR matrix and working buffers when export mode is turned off.
    public function clearCache() as Void {
        _cachedText = null;
        _modules = null;
        _stage = STAGE_IDLE;
        _workData = null;
        _workEc0 = null;
        _workCodewords = null;
        _workMods = null;
        invalidateLabels();
    }

    //! Invalidate cached BufferedBitmap labels (e.g. after background sprite cache update).
    public function invalidateLabels() as Void {
        _labelKey = "";
        _labelBmps = [null, null, null, null];
        _labelWidths = [0, 0, 0, 0];
        _labelHeights = [0, 0, 0, 0];
    }

    //! Synchronously run all encoding stages (intended for unit tests).
    public function prepare(text as String) as Void {
        if (text.length() == 0) {
            return;
        }
        if (_cachedText == null || !_cachedText.equals(text)) {
            resetWork(text);
        }
        while (_stage < STAGE_READY) {
            stepEncode(text);
        }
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
                height / 2 - 10,
                Graphics.FONT_SMALL,
                "No Pokemon Data",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER
            );
            drawExitHint(dc, width / 2, height / 2 + 34);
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
        var labelObjs = ensureLabelBitmaps(dc, labelKey, [topLine1, topLine2, botLine1, botLine2]);

        stepEncode(text);

        drawScaledLabel(dc, width / 2, topLine2.length() > 0 ? 52 : 64, labelObjs[0], 78, 220);
        if (topLine2.length() > 0) {
            drawScaledLabel(dc, width / 2, 78, labelObjs[1], 72, 240);
        }

        if (_stage < STAGE_READY || _modules == null) {
            drawGeneratingProgress(dc, width / 2, height / 2, _stage);
            if (botLine1.length() > 0) {
                drawScaledLabel(dc, width / 2, 334, labelObjs[2], 70, 290);
                drawScaledLabel(dc, width / 2, 360, labelObjs[3], 70, 250);
            }
            drawExitHint(dc, width / 2, 386);
            return;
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

        // Bottom EV stats + hold-to-exit hint
        if (botLine1.length() > 0) {
            drawScaledLabel(dc, width / 2, 334, labelObjs[2], 70, 290);
            drawScaledLabel(dc, width / 2, 360, labelObjs[3], 70, 250);
        }
        drawExitHint(dc, width / 2, 386);
    }

    //! Draws crisp zero-allocation "HOLD TO EXIT" 3x5 pixel hint outside the QR quiet zone.
    private function drawExitHint(dc as Dc, cx as Number, cy as Number) as Void {
        var text = "HOLD TO EXIT";
        var chars = text.toCharArray();
        var scale = 2;
        var totalW = chars.size() * 4 * scale - scale;
        var totalH = 5 * scale;
        var curX = cx - totalW / 2;
        var startY = cy - totalH / 2;
        dc.setColor(0x6B7280, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < chars.size(); i++) {
            var glyph = getHintGlyph(chars[i]);
            if (glyph != null) {
                var rows = glyph as Array<String>;
                for (var ry = 0; ry < 5; ry++) {
                    var rChars = rows[ry].toCharArray();
                    for (var rx = 0; rx < 3; rx++) {
                        if (rChars[rx] == '#') {
                            dc.fillRectangle(curX + rx * scale, startY + ry * scale, scale, scale);
                        }
                    }
                }
            }
            curX += 4 * scale;
        }
    }

    private function getHintGlyph(ch as Lang.Char) as Array<String>? {
        if (ch == 'H') { return ["#.#", "#.#", "###", "#.#", "#.#"]; }
        if (ch == 'O') { return ["###", "#.#", "#.#", "#.#", "###"]; }
        if (ch == 'L') { return ["#..", "#..", "#..", "#..", "###"]; }
        if (ch == 'D') { return ["##.", "#.#", "#.#", "#.#", "##."]; }
        if (ch == 'T') { return ["###", ".#.", ".#.", ".#.", ".#."]; }
        if (ch == 'E') { return ["###", "#..", "##.", "#..", "###"]; }
        if (ch == 'X') { return ["#.#", "#.#", ".#.", "#.#", "#.#"]; }
        if (ch == 'I') { return ["###", ".#.", ".#.", ".#.", "###"]; }
        return null;
    }

    private function drawGeneratingProgress(dc as Dc, cx as Number, cy as Number, stage as Number) as Void {
        dc.setColor(0x4B5563, Graphics.COLOR_TRANSPARENT);
        dc.drawText(
            cx,
            cy - 14,
            Graphics.FONT_XTINY,
            "Generating QR...",
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER
        );
        var barW = 120;
        var barH = 8;
        var bx = cx - barW / 2;
        var by = cy + 8;
        dc.setColor(0xE5E7EB, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(bx, by, barW, barH, 4);
        var fillW = (barW * stage) / STAGE_READY;
        if (fillW > 0) {
            dc.setColor(0x111827, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(bx, by, fillW, barH, 4);
        }
    }

    private function ensureLabelBitmaps(
        dc as Dc,
        labelKey as String,
        lines as Array<String>
    ) as Array<Graphics.BufferedBitmap or Null> {
        var colors = [0x111827, 0x4B5563, 0x374151, 0x374151] as Array<Number>;
        var objs = [null, null, null, null] as Array<Graphics.BufferedBitmap or Null>;
        if (_labelKey.equals(labelKey)) {
            var allValid = true;
            for (var i = 0; i < 4; i++) {
                if (lines[i].length() == 0) {
                    continue;
                }
                var ref = _labelBmps[i];
                if (ref == null) {
                    allValid = false;
                    break;
                }
                var bmp = (ref as Graphics.BufferedBitmapReference).get() as Graphics.BufferedBitmap or Null;
                if (
                    bmp == null ||
                    !bmp.isCached() ||
                    bmp.getWidth() != _labelWidths[i] ||
                    bmp.getHeight() != _labelHeights[i]
                ) {
                    allValid = false;
                    break;
                }
                objs[i] = bmp;
            }
            if (allValid) {
                return objs;
            }
        }

        _labelKey = labelKey;
        for (var i = 0; i < 4; i++) {
            var text = lines[i];
            if (text.length() == 0) {
                _labelBmps[i] = null;
                _labelWidths[i] = 0;
                _labelHeights[i] = 0;
                objs[i] = null;
                continue;
            }
            var tw = dc.getTextWidthInPixels(text, Graphics.FONT_XTINY) + 4;
            var th = Graphics.getFontHeight(Graphics.FONT_XTINY);
            var ref = Graphics.createBufferedBitmap({ :width => tw, :height => th });
            var bmp = ref.get() as Graphics.BufferedBitmap or Null;
            if (bmp != null) {
                var bdc = bmp.getDc();
                bdc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
                bdc.clear();
                bdc.setColor(colors[i], Graphics.COLOR_TRANSPARENT);
                bdc.drawText(tw / 2, th / 2, Graphics.FONT_XTINY, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            }
            _labelBmps[i] = ref;
            _labelWidths[i] = tw;
            _labelHeights[i] = th;
            objs[i] = bmp;
        }
        return objs;
    }

    private function drawScaledLabel(dc as Dc, cx as Number, cy as Number, bmp as Graphics.BufferedBitmap or Null, pct as Number, maxW as Number) as Void {
        if (bmp == null) {
            return;
        }
        var sw = (bmp.getWidth() * pct) / 100;
        var sh = (bmp.getHeight() * pct) / 100;
        if (sw > maxW) {
            sh = (sh * maxW) / sw;
            sw = maxW;
        }
        dc.drawScaledBitmap(cx - sw / 2, cy - sh / 2, sw, sh, bmp);
    }

    private function resetWork(text as String) as Void {
        _cachedText = text;
        _modules = null;
        _stage = STAGE_IDLE;
        _workData = null;
        _workEc0 = null;
        _workCodewords = null;
        _workMods = null;
    }

    private function stepEncode(text as String) as Void {
        if (_cachedText == null || !_cachedText.equals(text)) {
            resetWork(text);
        }
        if (_stage == STAGE_READY && _modules != null) {
            return;
        }
        if (_stage == STAGE_IDLE) {
            ensureStaticTables();
            _workData = buildDataCodewords(text);
            _stage = STAGE_EC0;
            return;
        }
        if (_stage == STAGE_EC0) {
            _workEc0 = computeBlockEc(_workData as ByteArray, 0, BLOCK_DATA);
            _stage = STAGE_EC1;
            return;
        }
        if (_stage == STAGE_EC1) {
            var data = _workData as ByteArray;
            var ec0 = _workEc0 as ByteArray;
            var ec1 = computeBlockEc(data, BLOCK_DATA, BLOCK_DATA);
            _workCodewords = interleaveCodewords(data, ec0, ec1);
            _workData = null;
            _workEc0 = null;
            _workMods = (_baseMods as ByteArray).slice(0, MATRIX_BYTES);
            _workRight = QR_SIZE - 1;
            _workByteIdx = 0;
            var cw = _workCodewords as ByteArray;
            _workCurByte = cw.size() > 0 ? cw[0] : 0;
            _workBitMask = 0x80;
            _workUp = true;
            _stage = STAGE_PLACE_A;
            return;
        }
        if (_stage == STAGE_PLACE_A) {
            placeColumns(10);
            _stage = (_workRight >= 1) ? STAGE_PLACE_B : STAGE_READY;
            if (_stage == STAGE_READY) {
                finalizeModules();
            }
            return;
        }
        if (_stage == STAGE_PLACE_B) {
            placeColumns(10);
            if (_workRight < 1) {
                finalizeModules();
                _stage = STAGE_READY;
            }
        }
    }

    private function finalizeModules() as Void {
        _modules = _workMods;
        _workMods = null;
        _workCodewords = null;
    }

    private function placeColumns(maxPairs as Number) as Void {
        var mods = _workMods as ByteArray;
        var isFunc = _baseFunc as ByteArray;
        var codewords = _workCodewords as ByteArray;
        var totalBytes = codewords.size();
        var right = _workRight;
        var byteIdx = _workByteIdx;
        var curByte = _workCurByte;
        var bitMask = _workBitMask;
        var up = _workUp;
        var pairsDone = 0;

        while (right >= 1 && pairsDone < maxPairs) {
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
                        var dark = (curByte & bitMask) != 0;
                        bitMask >>= 1;
                        if (bitMask == 0) {
                            bitMask = 0x80;
                            byteIdx++;
                            curByte = (byteIdx < totalBytes) ? codewords[byteIdx] : 0;
                        }
                        if (((x + y) & 1) == 0) {
                            dark = !dark;
                        }
                        if (dark) {
                            mods[idx] = 1;
                        }
                    }
                }
            }
            up = !up;
            right -= 2;
            pairsDone++;
        }

        _workRight = right;
        _workByteIdx = byteIdx;
        _workCurByte = curByte;
        _workBitMask = bitMask;
        _workUp = up;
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

    private function ensureStaticTables() as Void {
        if (_gfExp == null || _gfLog == null || _genLog == null) {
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
            // Hardcoded V6-L Reed-Solomon generator polynomial for EC_CODEWORDS = 18
            var gen = [239, 251, 183, 113, 149, 175, 199, 215, 240, 220, 73, 82, 173, 75, 32, 67, 217, 146]b;
            var genLog = new [EC_CODEWORDS]b;
            for (var i = 0; i < EC_CODEWORDS; i++) {
                genLog[i] = logTbl[gen[i]];
            }
            _gfExp = expTbl;
            _gfLog = logTbl;
            _genLog = genLog;
        }
        if (_baseMods == null || _baseFunc == null) {
            var mods = new [MATRIX_BYTES]b;
            var isFunc = new [MATRIX_BYTES]b;
            drawFunctionPatterns(mods, isFunc);
            writeFormatInfo(mods, isFunc, 0);
            _baseMods = mods;
            _baseFunc = isFunc;
        }
    }

    private function computeBlockEc(data as ByteArray, start as Number, len as Number) as ByteArray {
        var logTbl = _gfLog as ByteArray;
        var expTbl = _gfExp as ByteArray;
        var genLog = _genLog as ByteArray;
        var genLast = genLog[EC_CODEWORDS - 1];
        var rem = new [EC_CODEWORDS]b;
        for (var i = 0; i < len; i++) {
            var factor = data[start + i] ^ rem[0];
            if (factor == 0) {
                for (var j = 0; j < EC_CODEWORDS - 1; j++) {
                    rem[j] = rem[j + 1];
                }
                rem[EC_CODEWORDS - 1] = 0;
            } else {
                var logF = logTbl[factor];
                for (var j = 0; j < EC_CODEWORDS - 1; j++) {
                    rem[j] = rem[j + 1] ^ expTbl[logF + genLog[j]];
                }
                rem[EC_CODEWORDS - 1] = expTbl[logF + genLast];
            }
        }
        return rem;
    }

    private function buildDataCodewords(text as String) as ByteArray {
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
            data[1 + i] = data[1 + i] | (b >> 4);
            data[2 + i] = (b & 0x0F) << 4;
        }

        // Pad remaining codewords with 0xEC, 0x11
        var byteIdx = 2 + len;
        var padToggle = true;
        while (byteIdx < DATA_CODEWORDS) {
            data[byteIdx] = padToggle ? 0xEC : 0x11;
            padToggle = !padToggle;
            byteIdx++;
        }
        return data;
    }

    private function interleaveCodewords(data as ByteArray, ec0 as ByteArray, ec1 as ByteArray) as ByteArray {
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
