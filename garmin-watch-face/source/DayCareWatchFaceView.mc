import Toybox.ActivityMonitor;
import Toybox.Application;
import Toybox.Background;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

//! Garmin Venu 2 Plus (416x416 AMOLED) Day Care Watch Face View.
//! - AOD Sleep Mode: pure COLOR_BLACK (0% lit pixels).
//! - Export QR Mode: centered high-contrast 108-char Base64 QR Code.
//! - Active Mode: Gen 3 Battle HUD, 24x24->192x192 direct pixel sprite,
//!   EV micro-badges, Evolution Sparkle & TM Disc, zZ/note, and 3-stage pickup animation.
class DayCareWatchFaceView extends WatchUi.WatchFace {
    private const CENTER_X = 208;

    private const COL_BG = 0x000000;
    private const COL_WHITE = 0xFFFFFF;
    private const COL_DIM = 0x9AA4B2;
    private const COL_DOT = 0x4F5866;
    private const COL_MINT = 0x3EE0B0;
    private const COL_SKY = 0x38BDF8;
    private const COL_YELLOW = 0xFACC15;
    private const COL_YELLOW_DIM = 0x524510;
    private const COL_RED = 0xFF453A;
    private const COL_PINK = 0xFF6B8B;
    private const COL_ORANGE = 0xFF6B35;
    private const COL_BATT_BAR = 0xD0D7DE;
    private const COL_HUD_TEXT = 0xC9D1D9;
    private const COL_TAG_BG = 0x1C222B;
    private const COL_TAG_BORDER = 0x353F4D;
    private const COL_TRACK_BG = 0x12171E;
    private const COL_TRACK_BORDER = 0x525D6D;
    private const COL_PILL_BG = 0x0D1015;
    private const COL_PILL_BORDER = 0x4F5866;

    private var _engine as Pk3DayCareEngine;
    private var _mapper as ActivityMapper;
    private var _qrRenderer as QrCodeRenderer;

    private var _eggBmp as WatchUi.BitmapResource or Graphics.BitmapReference or Null;
    private var _pokeballBmp as WatchUi.BitmapResource or Graphics.BitmapReference or Null;

    private var _isAwake as Boolean = true;
    private var _frozenQrPayload as String = "";
    private var _pickupTick as Number = 0;
    private var _syncTick as Number = 0;
    private var _activePickup as Dictionary or Null = null;
    private var _cachedSpriteKey as String = "";
    private var _cachedSpriteBmp as WatchUi.BitmapResource or Graphics.BitmapReference or Null = null;
    private var _cachedTimeStr as String = "";
    private var _clockBmp as Graphics.BufferedBitmapReference or Null = null;
    private var _clockBmpW as Number = 0;
    private var _clockBmpH as Number = 0;

    // 28x28 Evolution Sparkle pixel art (M=mint, G=gold, W=white)
    private const EVO_SPARKLE = [
        "............................",
        "......................G.....",
        "......................G.....",
        "............M.........G.....",
        "............M........GWG....",
        "............M.......GGWGG...",
        "............M....GGGWWWWWGGG",
        "............M.......GGWGG...",
        "...........MMM.......GWG....",
        "..........MMWMM.......G.....",
        "..........MMWMM.......G.....",
        ".........MMMWMMM......G.....",
        ".......MMMMWWWMMMM..........",
        "......MMMMWWWWWMMMM.........",
        ".MMMMMMWWWWWWWWWWWMMMMMM....",
        "......MMMMWWWWWMMMM.........",
        ".......MMMMWWWMMMM..........",
        ".........MMMWMMM............",
        "..........MMWMM.............",
        ".....G....MMWMM.............",
        ".....G.....MMM..............",
        "....GWG.....M...............",
        "..GGWWWGG...M...............",
        "....GWG.....M...............",
        ".....G......M...............",
        ".....G......M...............",
        "............................",
        "............................"
    ];

    // 18x16 chunky zZ
    private const ICON_ZZZ = [
        ".........########.",
        "..............##..",
        ".............##...",
        "............##....",
        "...........##.....",
        "..........##......",
        ".........##.......",
        ".........########.",
        "..................",
        ".######...........",
        ".######...........",
        "....##............",
        "...##.............",
        "..##..............",
        ".######...........",
        ".######..........."
    ];

    // 18x16 chunky musical note
    private const ICON_NOTE = [
        ".........#######..",
        ".........#######..",
        ".....######.......",
        ".....######...##..",
        ".....##.......##..",
        ".....##.......##..",
        ".....##.......##..",
        ".....##....####...",
        ".....##...######..",
        "..####....######..",
        ".######...######..",
        ".######....####...",
        ".######...........",
        "..####............",
        "..................",
        ".................."
    ];

    // 4x16 chunky exclamation mark for moveBarLevel (1..5)
    private const ICON_EXCL = [
        "....",
        ".##.",
        ".##.",
        ".##.",
        ".##.",
        ".##.",
        ".##.",
        ".##.",
        ".##.",
        ".##.",
        "....",
        "....",
        ".##.",
        ".##.",
        "....",
        "...."
    ];

    // 14x16 chunky training flame (R=red, O=orange, Y=yellow)
    private const ICON_FLAME = [
        "......RR......",
        ".....RRR......",
        ".....RRRR.....",
        "....RRORRR....",
        "...RROOORRR...",
        "...ROOOORRR...",
        "..ROOYYOORRR..",
        "..ROYYYYOORR..",
        ".ROOYYYYYORR..",
        ".ROYYYYYYYOR..",
        ".ROYYYYYYYOR..",
        "..ROYYYYYORR..",
        "..RROYYYORR...",
        "...RROOORR....",
        "....RRRRR.....",
        ".............."
    ];

    // 7x6 pixel heart
    private const ICON_HEART = [
        ".##.##.",
        "#######",
        "#######",
        ".#####.",
        "..###..",
        "...#..."
    ];

    // 12x12 pixel berry / vitamin / candy pickup icons
    private const ICON_BERRY = [
        "....GGGG....",
        "...G....G...",
        "....BBBB....",
        "..BBBBBBBB..",
        ".BBWWBBBBBB.",
        ".BBWBBBBBBB.",
        ".BBBBBBBBBB.",
        ".BBBBBBBBBB.",
        "..BBBBBBBB..",
        "...BBBBBB...",
        "............",
        "............"
    ];

    private const ICON_VITAMIN = [
        "....WWWW....",
        "....WWWW....",
        "...CCCCCC...",
        "..CCCCCCCC..",
        "..CCWWWWCC..",
        "..CCWWWWCC..",
        "..CCCCCCCC..",
        "..CCCCCCCC..",
        "..CCCCCCCC..",
        "...CCCCCC...",
        "............",
        "............"
    ];

    private const ICON_CANDY = [
        ".........SS.",
        "........SSS.",
        "....SSSSSS..",
        "...SSWWWWSS.",
        "..SSWWWWWWSS",
        "..SSWWWWWWSS",
        "...SSWWWWSS.",
        "..SSSSSS....",
        ".SSS........",
        ".SS.........",
        "............",
        "............"
    ];

    public function initialize() {
        WatchFace.initialize();
        _engine = new Pk3DayCareEngine();
        _mapper = new ActivityMapper();
        _qrRenderer = new QrCodeRenderer();

        var b64 = RateConfig.getBundleBase64();
        if (b64.length() > 0) {
            _engine.importBundleIfChanged(b64);
        }
        loadCachedSprite();
        requestRemoteSpriteIfNeeded();
    }

    public function onLayout(dc as Dc) as Void {
    }

    public function onShow() as Void {
        _isAwake = true;
        if (!RateConfig.isExportQrEnabled()) {
            _frozenQrPayload = "";
            _qrRenderer.clearCache();
        }
        loadCachedSprite();
        _mapper.syncActivity(_engine);
    }

    public function onHide() as Void {
        _activePickup = null;
    }

    public function onSettingsChanged() as Void {
        var b64 = RateConfig.getBundleBase64();
        if (b64.length() > 0) {
            if (_engine.importBundleIfChanged(b64)) {
                _frozenQrPayload = "";
                _qrRenderer.clearCache();
            }
        }
        if (!RateConfig.isExportQrEnabled()) {
            _frozenQrPayload = "";
            _qrRenderer.clearCache();
        }
        loadCachedSprite();
        requestRemoteSpriteIfNeeded();
        WatchUi.requestUpdate();
    }

    public function onSpriteCacheUpdated() as Void {
        invalidateClockBitmap();
        _qrRenderer.invalidateLabels();
        loadCachedSprite();
    }

    private function invalidateClockBitmap() as Void {
        _clockBmp = null;
        _clockBmpW = 0;
        _clockBmpH = 0;
        _cachedTimeStr = "";
    }

    private function getSpriteUrl() as String {
        var rawKey = _engine.getSpriteKey();
        if (rawKey.length() == 0) {
            return "";
        }
        return RateConfig.getSpriteBaseUrl() + rawKey + ".png";
    }

    private function getFullSpriteKey() as String {
        var url = getSpriteUrl();
        if (url.length() == 0) {
            return "";
        }
        return "v3:" + url;
    }

    private function loadCachedSprite() as Void {
        var prevKey = _cachedSpriteKey;
        var hadBmp = (_cachedSpriteBmp != null);
        var desiredKey = getFullSpriteKey();
        var storedKey = Application.Storage.getValue("cachedSpriteKey");
        var storedBmp = Application.Storage.getValue("cachedSpriteBmp");
        if (
            desiredKey.length() > 0 &&
            storedKey instanceof Lang.String &&
            storedKey.equals(desiredKey) &&
            storedBmp != null
        ) {
            _cachedSpriteKey = storedKey;
            _cachedSpriteBmp = storedBmp as WatchUi.BitmapResource or Graphics.BitmapReference;
        } else {
            _cachedSpriteKey = "";
            _cachedSpriteBmp = null;
        }
        if (!prevKey.equals(_cachedSpriteKey) || (!hadBmp && _cachedSpriteBmp != null)) {
            invalidateClockBitmap();
            _qrRenderer.invalidateLabels();
        }
    }

    private function requestRemoteSpriteIfNeeded() as Void {
        var url = getSpriteUrl();
        var key = getFullSpriteKey();
        if (url.length() == 0) {
            return;
        }
        Application.Storage.setValue("desiredSpriteKey", key);
        Application.Storage.setValue("desiredSpriteUrl", url);

        if (_cachedSpriteKey.equals(key) && _cachedSpriteBmp != null) {
            return;
        }
        try {
            var lastTime = Background.getLastTemporalEventTime();
            if (lastTime == null || Time.now().subtract(lastTime).value() >= 300) {
                Background.registerForTemporalEvent(Time.now());
            } else {
                Background.registerForTemporalEvent(lastTime.add(new Time.Duration(300)));
            }
        } catch (ex) {
        }
    }

    //! Pure black OLED sleep mode (0% lit pixels). Preserves QR cache while export mode is active.
    public function onEnterSleep() as Void {
        _isAwake = false;
        _activePickup = null;
        _pickupTick = 0;
        if (!RateConfig.isExportQrEnabled()) {
            _frozenQrPayload = "";
            _qrRenderer.clearCache();
        }
        WatchUi.requestUpdate();
    }

    //! Wake up: sync activity (unless frozen in QR export mode) and trigger pickup animation if queued.
    public function onExitSleep() as Void {
        _isAwake = true;
        if (!RateConfig.isExportQrEnabled()) {
            _mapper.syncActivity(_engine);
            if (_mapper.hasPendingPickup()) {
                _activePickup = _mapper.popPendingPickup();
                _pickupTick = 0;
            }
        }
        WatchUi.requestUpdate();
    }

    private function isSyncingSprite() as Boolean {
        return _engine.hasLoadedPokemon() &&
            !(_cachedSpriteBmp != null && _cachedSpriteKey.equals(getFullSpriteKey())) &&
            !_engine.hasPixels();
    }

    public function onUpdate(dc as Dc) as Void {
        // 1. AOD Sleep Mode: pure black screen
        if (!_isAwake) {
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
            dc.clear();
            return;
        }

        // Advance frame counters on 1Hz awake updates (Watch Faces cannot use Toybox.Timer)
        if (isSyncingSprite()) {
            _syncTick = (_syncTick + 1) % 6;
        }
        if (_activePickup != null) {
            _pickupTick++;
            if (_pickupTick >= 6) {
                _activePickup = null;
                _pickupTick = 0;
            }
        }

        // 2. Export QR Mode (freeze snapshot on entry, zero wait on subsequent wakes)
        if (RateConfig.isExportQrEnabled()) {
            if (_frozenQrPayload.length() == 0 && _engine.hasLoadedPokemon()) {
                _mapper.syncActivity(_engine);
                _frozenQrPayload = _engine.exportWithReportBase64();
            }
            _qrRenderer.draw(dc, _frozenQrPayload, _engine);
            return;
        }
        _frozenQrPayload = "";
        _qrRenderer.clearCache();

        // 3. Active Mode
        _mapper.syncActivity(_engine);

        dc.setColor(COL_BG, COL_BG);
        dc.clear();

        var bb = _mapper.getCurrentBodyBattery();
        var bbVal = bb != null ? (bb as Number) : 100;
        if (bbVal < 0) {
            bbVal = 0;
        } else if (bbVal > 100) {
            bbVal = 100;
        }

        drawCenterHero(dc, bbVal);
        drawTopStatusAndClock(dc);
        drawBottomHud(dc, bbVal);
        drawBottomMetrics(dc);
    }

    // =========================================================
    // 1. Top Date (MM/DD) + 5-Segment Battery + Large Clock
    // =========================================================
    private function drawTopStatusAndClock(dc as Dc) as Void {
        var now = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        var dateStr = now.month.format("%02d") + "/" + now.day.format("%02d");

        var stats = System.getSystemStats();
        var battPct = stats.battery.toNumber();
        if (battPct < 0) {
            battPct = 0;
        } else if (battPct > 100) {
            battPct = 100;
        }

        // Date + dot + 37x16 battery icon centered around x=208, y=22
        var dateW = dc.getTextWidthInPixels(dateStr, Graphics.FONT_XTINY);
        var totalTopW = dateW + 8 + 4 + 8 + 37;
        var topStartX = CENTER_X - totalTopW / 2;

        dc.setColor(COL_DIM, Graphics.COLOR_TRANSPARENT);
        dc.drawText(topStartX, 22, Graphics.FONT_XTINY, dateStr, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);

        dc.setColor(COL_DOT, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(topStartX + dateW + 10, 22, 2);

        drawBatteryIcon(dc, topStartX + dateW + 20, 15, battPct);

        // Large bold digital clock HH:MM (0.9x of FONT_NUMBER_HOT, lowered to y=86, layered over hero)
        var clockTime = System.getClockTime();
        var hour = clockTime.hour;
        if (!System.getDeviceSettings().is24Hour) {
            hour = hour % 12;
            if (hour == 0) {
                hour = 12;
            }
        }
        var hourStr = hour.format("%02d");
        var minStr = clockTime.min.format("%02d");
        var timeStr = hourStr + ":" + minStr;
        var bmpObj = null as Graphics.BufferedBitmap or Null;
        if (_cachedTimeStr.equals(timeStr) && _clockBmp != null) {
            var cached = (_clockBmp as Graphics.BufferedBitmapReference).get() as Graphics.BufferedBitmap or Null;
            if (
                cached != null &&
                cached.isCached() &&
                cached.getWidth() == _clockBmpW &&
                cached.getHeight() == _clockBmpH
            ) {
                bmpObj = cached;
            } else {
                invalidateClockBitmap();
            }
        }
        if (bmpObj == null) {
            var hourW = dc.getTextWidthInPixels(hourStr, Graphics.FONT_NUMBER_HOT);
            var minW = dc.getTextWidthInPixels(minStr, Graphics.FONT_NUMBER_HOT);
            var halfW = hourW > minW ? hourW : minW;
            var bw = halfW * 2 + 40;
            var bh = Graphics.getFontHeight(Graphics.FONT_NUMBER_HOT);
            var ref = Graphics.createBufferedBitmap({ :width => bw, :height => bh });
            var bmp = ref.get() as Graphics.BufferedBitmap or Null;
            if (bmp != null) {
                var bdc = bmp.getDc();
                bdc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
                bdc.clear();
                bdc.setColor(COL_WHITE, Graphics.COLOR_TRANSPARENT);
                var cx = bw / 2;
                var cy = bh / 2;
                var hFlags = Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER;
                var mFlags = Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER;
                var hX = cx - 12;
                var mX = minStr.substring(0, 1).equals("1") ? (cx + 6) : (cx + 12);

                // 5-pass bold hours & minutes
                var offsets = [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]];
                for (var oi = 0; oi < offsets.size(); oi++) {
                    var ox = offsets[oi][0];
                    var oy = offsets[oi][1];
                    bdc.drawText(hX + ox, cy + oy, Graphics.FONT_NUMBER_HOT, hourStr, hFlags);
                    bdc.drawText(mX + ox, cy + oy, Graphics.FONT_NUMBER_HOT, minStr, mFlags);
                }

                // Centered, vertically balanced colon dots
                bdc.fillRoundedRectangle(cx - 4, cy - 22, 9, 12, 3);
                bdc.fillRoundedRectangle(cx - 4, cy + 8, 9, 12, 3);
                bmpObj = bmp;
            }
            _clockBmp = ref;
            _clockBmpW = bw;
            _clockBmpH = bh;
            _cachedTimeStr = timeStr;
        }
        if (bmpObj != null) {
            var sw = (bmpObj.getWidth() * 9) / 10;
            var sh = (bmpObj.getHeight() * 9) / 10;
            dc.drawScaledBitmap(CENTER_X - sw / 2, 86 - sh / 2, sw, sh, bmpObj);
        }
    }

    private function drawBatteryIcon(dc as Dc, x as Number, y as Number, pct as Number) as Void {
        var bars = pct == 0 ? 0 : ((pct + 19) / 20);
        if (bars > 5) {
            bars = 5;
        }
        var isLow = pct < 20;
        var frameColor = isLow ? COL_RED : COL_DIM;
        var barColor = isLow ? COL_RED : COL_BATT_BAR;

        dc.setColor(frameColor, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(x, y, 33, 16, 3);
        dc.drawRoundedRectangle(x + 1, y + 1, 31, 14, 2);
        dc.fillRectangle(x + 34, y + 5, 3, 6);

        dc.setColor(barColor, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < bars; i++) {
            dc.fillRectangle(x + 4 + i * 5, y + 4, 4, 8);
        }
    }

    // =========================================================
    // 2. Center Hero (192x192 Direct Pixel Sprite + Overlays)
    // =========================================================
    private function drawCenterHero(dc as Dc, bbVal as Number) as Void {
        var spriteX = 112; // (416 - 192) / 2
        var spriteY = 102;

        // Pickup animation offsets for sprite
        if (_activePickup != null) {
            if (_pickupTick >= 2 && _pickupTick < 4) {
                // Stage 2: chomp squash
                spriteY += 3;
            } else if (_pickupTick >= 4) {
                // Stage 3: happy bounce
                spriteY -= 6;
            }
        }

        drawPokemonSprite(dc, spriteX, spriteY);

        // Left side EV gain pills (layered above sprite)
        if (RateConfig.shouldShowEvBadges()) {
            drawEvBadges(dc);
        }

        // Right side pure pixel Milestone Icons
        if (RateConfig.shouldShowMilestoneIcons()) {
            drawMilestoneIcons(dc);
        }

        // Top-right corner mood indicator (hidden during pickup animation)
        if (_activePickup == null) {
            var hour = System.getClockTime().hour;
            var moveBar = _mapper.getMoveBarLevel();
            var hr = _mapper.getCurrentHeartRate();
            if (bbVal <= 20 || hour >= 23 || hour < 6) {
                drawGrid15x(dc, 302, 134, ICON_ZZZ, { '#' => COL_ORANGE });
            } else if (moveBar >= 1) {
                for (var m = 0; m < moveBar; m++) {
                    drawGrid15x(dc, 302 + m * 8, 134, ICON_EXCL, { '#' => COL_YELLOW });
                }
            } else if (hr != null && (hr as Number) >= 120) {
                drawGrid15x(dc, 302, 134, ICON_FLAME, { 'R' => COL_RED, 'O' => COL_ORANGE, 'Y' => COL_YELLOW });
            } else if (_mapper.isHappyMood(bbVal)) {
                drawGrid15x(dc, 302, 134, ICON_NOTE, { '#' => COL_MINT });
            }
        } else {
            drawPickupAnimation(dc);
        }
    }

    //! Direct 24x24 -> 192x192 pixel rendering via dc.fillRectangle(x, y, 8, 8).
    //! Avoids 73KB BufferedBitmap allocation.
    private function drawPokemonSprite(dc as Dc, x0 as Number, y0 as Number) as Void {
        if (
            _engine.hasLoadedPokemon() &&
            _cachedSpriteBmp != null &&
            _cachedSpriteKey.equals(getFullSpriteKey())
        ) {
            var bmp = _cachedSpriteBmp as WatchUi.BitmapResource or Graphics.BitmapReference;
            var bw = bmp.getWidth();
            var bh = bmp.getHeight();
            if (bw >= 120 && bw <= 192) {
                dc.drawBitmap(CENTER_X - bw / 2, 196 - bh / 2, bmp);
            } else {
                // Exact 2x integer scale (64x64 -> 128x128) minimizes bilinear blur
                dc.drawScaledBitmap(CENTER_X - 64, 196 - 64, 128, 128, bmp);
            }
            return;
        }
        if (_engine.hasLoadedPokemon() && _engine.hasPixels()) {
            var palette = _engine.getPixelPalette();
            var pixels = _engine.getPixelIndices();
            if (pixels != null && palette.size() >= 16) {
                var pxArr = pixels as ByteArray;
                for (var py = 0; py < 24; py++) {
                    var rowOff = py * 24;
                    var drawY = y0 + py * 8;
                    for (var px = 0; px < 24; px++) {
                        var colorIdx = pxArr[rowOff + px] & 0x0F;
                        if (colorIdx != 0) {
                            dc.setColor(palette[colorIdx], Graphics.COLOR_TRANSPARENT);
                            dc.fillRectangle(x0 + px * 8, drawY, 8, 8);
                        }
                    }
                }
                return;
            }
        }

        // Placeholder: Pokeball + rising transfer lines when syncing, Egg + "No .pk3" when empty
        if (_engine.hasLoadedPokemon()) {
            if (_pokeballBmp == null) {
                _pokeballBmp = WatchUi.loadResource(Rez.Drawables.PokeballSprite);
            }
            var bobY = 0;
            if (_syncTick == 1 || _syncTick == 2) {
                bobY = -2;
            } else if (_syncTick == 4 || _syncTick == 5) {
                bobY = 2;
            }
            drawTransferLines(dc, _syncTick, true);
            if (_pokeballBmp != null) {
                dc.drawBitmap(CENTER_X - 96, 196 - 96 + bobY, _pokeballBmp as WatchUi.BitmapResource);
            }
            drawTransferLines(dc, _syncTick, false);
            return;
        }

        if (_eggBmp == null) {
            _eggBmp = WatchUi.loadResource(Rez.Drawables.EggSprite);
        }
        if (_eggBmp != null) {
            dc.drawBitmap(CENTER_X - 96, 196 - 96 - 10, _eggBmp as WatchUi.BitmapResource);
        }
        dc.setColor(COL_DIM, Graphics.COLOR_TRANSPARENT);
        dc.drawText(CENTER_X, 264, Graphics.FONT_XTINY, "No .pk3", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    //! Draws animated Link-Cable / PC-transfer light streaks around the Pokeball.
    private function drawTransferLines(dc as Dc, tick as Number, backLayer as Boolean) as Void {
        // 6 vertical columns around & across the 192x192 Pokeball
        var xs = [132, 156, 180, 234, 258, 282];
        var phases = [0, 3, 1, 4, 2, 5];
        var heights = [18, 24, 16, 22, 18, 20];
        var colors = [COL_SKY, COL_MINT, COL_WHITE, COL_MINT, COL_SKY, COL_WHITE];

        for (var i = 0; i < 6; i++) {
            var isFront = (i == 1 || i == 4);
            if (isFront == backLayer) {
                continue;
            }
            var step = (tick + phases[i]) % 6;
            var lineY = 250 - step * 24;
            var lineH = heights[i];
            dc.setColor(colors[i], Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(xs[i], lineY, 2, lineH);
            // Bright 2x2 leading pixel tip
            dc.setColor(COL_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(xs[i], lineY, 2, 3);
        }
    }

    private function drawEvBadges(dc as Dc) as Void {
        var evMap = _mapper.getDailyEvMap();
        var names = ["HP", "ATK", "DEF", "SPA", "SPD", "SPE"];
        var labels = [] as Array<String>;
        for (var i = 0; i < 6; i++) {
            if (evMap[i] > 0) {
                labels.add("+" + evMap[i].toString() + " " + names[i]);
            }
        }
        var count = labels.size();
        if (count == 0) {
            return;
        }

        var pillH = 20;
        var gap = 6;
        var totalH = count * pillH + (count - 1) * gap;
        var startY = 196 - totalH / 2;
        var rightX = 98;

        for (var i = 0; i < count; i++) {
            var txt = labels[i];
            var textW = txt.length() * 8 - 2;
            var pillW = textW + 16;
            if (pillW < 62) {
                pillW = 62;
            }
            var px = rightX - pillW;
            var py = startY + i * (pillH + gap);

            dc.setColor(COL_PILL_BG, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(px, py, pillW, pillH, 10);
            dc.setColor(COL_PILL_BORDER, Graphics.COLOR_TRANSPARENT);
            dc.drawRoundedRectangle(px, py, pillW, pillH, 10);
            drawPixelTextCentered(dc, px + pillW / 2, py + pillH / 2, 2, txt, COL_HUD_TEXT);
        }
    }

    private function drawMilestoneIcons(dc as Dc) as Void {
        if (!_mapper.canEvolve(_engine)) {
            return;
        }

        var iconX = 326;
        var curY = 196 - 21;
        var evoPal = {
            'M' => COL_MINT,
            'G' => COL_YELLOW,
            'W' => COL_WHITE
        };
        drawGrid15x(dc, iconX, curY, EVO_SPARKLE, evoPal);
    }

    //! 3-Stage Pickup Frame Animation (0..3s at 200ms/tick = 15 ticks).
    private function drawPickupAnimation(dc as Dc) as Void {
        if (_activePickup == null) {
            return;
        }
        var pickup = _activePickup as Dictionary;
        var itemKind = pickup["itemKind"];
        var title = pickup["title"] as String;
        var gainText = pickup["gainText"] as String;

        var bubbleText = title;
        if (_pickupTick >= 4) {
            bubbleText = gainText;
        } else if (_pickupTick >= 2) {
            bubbleText = "Ate it!";
        }

        // Stage 1 (1): Item pops in at top-right of sprite
        // Stage 2 (2..3): Item moves toward Pokemon center
        if (_pickupTick < 4) {
            var ix = 286;
            var iy = 136;
            if (_pickupTick >= 2) {
                var progress = _pickupTick - 1; // 1..2
                ix -= progress * 18;
                iy += progress * 9;
            }
            drawPickupItemIcon(dc, ix, iy, itemKind);
        }

        // Stage 3 (4..5): Pixel hearts float up
        if (_pickupTick >= 4) {
            var floatUp = (_pickupTick - 3) * 6;
            if (floatUp > 14) {
                floatUp = 14;
            }
            drawPixelGrid(dc, 286, 126 - floatUp, 2, ICON_HEART, { '#' => COL_RED });
            drawPixelGrid(dc, 304, 132 - floatUp, 2, ICON_HEART, { '#' => COL_PINK });
        }

        // Lower-middle toast bubble
        var bubbleW = 196;
        var bubbleH = 24;
        var bx = CENTER_X - bubbleW / 2;
        var by = 266;
        dc.setColor(COL_TRACK_BG, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(bx, by, bubbleW, bubbleH, 10);
        dc.setColor(COL_MINT, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(bx, by, bubbleW, bubbleH, 10);
        dc.setColor(COL_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(CENTER_X, by + bubbleH / 2, Graphics.FONT_XTINY, bubbleText, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    private function drawPickupItemIcon(dc as Dc, x as Number, y as Number, itemKind as Object or Null) as Void {
        var kind = (itemKind instanceof String) ? (itemKind as String) : "oran";
        if (kind.equals("vitamin")) {
            drawPixelGrid(dc, x, y, 2, ICON_VITAMIN, { 'W' => COL_WHITE, 'C' => COL_SKY });
        } else if (kind.equals("rare_candy")) {
            drawPixelGrid(dc, x, y, 2, ICON_CANDY, { 'S' => COL_SKY, 'W' => COL_WHITE });
        } else {
            var berryCol = COL_ORANGE;
            if (kind.equals("sitrus")) {
                berryCol = COL_YELLOW;
            } else if (kind.equals("happiness")) {
                berryCol = COL_PINK;
            } else if (kind.equals("training")) {
                berryCol = COL_MINT;
            }
            drawPixelGrid(dc, x, y, 2, ICON_BERRY, { 'G' => COL_MINT, 'B' => berryCol, 'W' => COL_WHITE });
        }
    }

    // =========================================================
    // 3. Bottom Gen 3 Battle HUD (width 222px, x=97..319)
    // =========================================================
    private function drawBottomHud(dc as Dc, bbVal as Number) as Void {
        var hudX = 97;
        var hudW = 222;
        var tagW = 36;
        var trackX = hudX + tagW + 6; // 139
        var trackW = hudW - tagW - 6; // 180

        var level = _engine.hasLoadedPokemon() ? _engine.getLevel() : 1;
        var lvStr = "Lv." + level.toString();

        // Top row: Lv.XX (+♥ if healing) & BB / 100
        var lvY = 290;
        dc.setColor(COL_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(hudX, lvY, Graphics.FONT_XTINY, lvStr, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);

        if (_mapper.isBodyBatteryHealing()) {
            var lvWidth = dc.getTextWidthInPixels(lvStr, Graphics.FONT_XTINY);
            var plusCx = hudX + lvWidth + 13;
            dc.setColor(COL_RED, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(plusCx - 6, lvY - 2, 12, 4);
            dc.fillRectangle(plusCx - 2, lvY - 6, 4, 12);
            drawPixelGrid(dc, plusCx + 10, lvY - 6, 2, ICON_HEART, { '#' => COL_RED });
        }

        dc.setColor(COL_HUD_TEXT, Graphics.COLOR_TRANSPARENT);
        dc.drawText(hudX + hudW, lvY, Graphics.FONT_XTINY, bbVal.toString() + " / 100", Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);

        // HP Bar Row (y=310..328)
        var hpY = 310;
        drawHudTag(dc, hudX, hpY, tagW, 18, "HP", 0xFB923C);
        drawBarTrack(dc, trackX, hpY + 1, trackW, 16);

        var hpColor = bbVal > 50 ? COL_MINT : (bbVal > 20 ? COL_YELLOW : COL_RED);
        var innerW = trackW - 6; // 174
        var hpFillW = (innerW * bbVal) / 100;
        if (hpFillW > 0) {
            dc.setColor(hpColor, Graphics.COLOR_TRANSPARENT);
            if (hpFillW >= 10) {
                dc.fillRoundedRectangle(trackX + 3, hpY + 4, hpFillW, 10, 5);
            } else {
                dc.fillRectangle(trackX + 3, hpY + 4, hpFillW, 10);
            }
        }

        // EXP Bar Row (y=334..352), snapped to 29 ticks
        var expY = 334;
        drawHudTag(dc, hudX, expY, tagW, 18, "EXP", COL_YELLOW);
        drawBarTrack(dc, trackX, expY + 1, trackW, 16);

        var totalCells = 29;
        var expProg = _engine.hasLoadedPokemon() ? _engine.getExpProgress() : 0.0f;
        if (expProg < 0.0f) {
            expProg = 0.0f;
        } else if (expProg > 1.0f) {
            expProg = 1.0f;
        }
        var filledCells = expProg <= 0.0f ? 0 : Math.round(expProg * totalCells).toNumber();
        if (filledCells > totalCells) {
            filledCells = totalCells;
        }

        // Draw 29 dark-yellow ticks (4px wide, 2px gap = 6px step, 172px total)
        var expInnerX = trackX + 4;
        var expInnerY = expY + 4;
        dc.setColor(COL_YELLOW_DIM, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < totalCells; i++) {
            dc.fillRectangle(expInnerX + i * 6, expInnerY, 4, 10);
        }

        // Draw continuous sky-blue fill snapped to tick edges
        if (filledCells > 0) {
            var expPx = filledCells == totalCells ? 172 : (filledCells * 6 - 2);
            dc.setColor(COL_SKY, Graphics.COLOR_TRANSPARENT);
            if (expPx >= 10) {
                dc.fillRoundedRectangle(expInnerX, expInnerY, expPx, 10, 4);
            } else {
                dc.fillRectangle(expInnerX, expInnerY, expPx, 10);
            }
        }
    }

    private function drawHudTag(dc as Dc, x as Number, y as Number, w as Number, h as Number, label as String, color as Number) as Void {
        dc.setColor(COL_TAG_BG, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x, y, w, h, 5);
        dc.setColor(COL_TAG_BORDER, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(x, y, w, h, 5);
        drawPixelTextCentered(dc, x + w / 2, y + h / 2, 2, label, color);
    }

    private function drawBarTrack(dc as Dc, x as Number, y as Number, w as Number, h as Number) as Void {
        dc.setColor(COL_TRACK_BG, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x, y, w, h, 8);
        dc.setColor(COL_TRACK_BORDER, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(x, y, w, h, 8);
    }

    // =========================================================
    // 4. Bottom Metrics (Mint Footprints + Steps • Red Heart + HR)
    // =========================================================
    private function drawBottomMetrics(dc as Dc) as Void {
        var info = ActivityMonitor.getInfo();
        var steps = (info != null && info.steps != null) ? (info.steps as Number) : 0;
        var stepsStr = formatWithCommas(steps);

        var hr = _mapper.getCurrentHeartRate();
        var hrStr = hr != null ? (hr as Number).toString() : "--";

        var y = 368;
        var stepsW = dc.getTextWidthInPixels(stepsStr, Graphics.FONT_XTINY);
        var hrW = dc.getTextWidthInPixels(hrStr, Graphics.FONT_XTINY);
        // Layout: [14px footprint] + 5 + [stepsW] + 10 + [dot] + 10 + [12px heart] + 5 + [hrW]
        var totalW = 14 + 5 + stepsW + 20 + 12 + 5 + hrW;
        var curX = CENTER_X - totalW / 2;

        // Mint-teal double footprint icon
        dc.setColor(COL_MINT, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(curX, y - 4, 5, 7, 2);
        dc.fillRoundedRectangle(curX + 1, y + 4, 4, 3, 1);
        dc.fillRoundedRectangle(curX + 7, y - 7, 5, 7, 2);
        dc.fillRoundedRectangle(curX + 8, y + 1, 4, 3, 1);
        curX += 19;

        dc.setColor(COL_DIM, Graphics.COLOR_TRANSPARENT);
        dc.drawText(curX, y, Graphics.FONT_XTINY, stepsStr, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        curX += stepsW + 10;

        dc.setColor(COL_DOT, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(curX, y, 2);
        curX += 10;

        // Red heart icon (7x6 scaled 2x = 14x12, or 1x/2x)
        drawPixelGrid(dc, curX, y - 5, 2, ICON_HEART, { '#' => COL_RED });
        curX += 18;

        dc.setColor(COL_DIM, Graphics.COLOR_TRANSPARENT);
        dc.drawText(curX, y, Graphics.FONT_XTINY, hrStr, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    private function formatWithCommas(val as Number) as String {
        var s = val.toString();
        var len = s.length();
        if (len <= 3) {
            return s;
        }
        var out = "";
        var count = 0;
        for (var i = len - 1; i >= 0; i--) {
            if (count > 0 && (count % 3) == 0) {
                out = "," + out;
            }
            out = s.substring(i, i + 1) + out;
            count++;
        }
        return out;
    }

    // =========================================================
    // Pixel Grid Helpers
    // =========================================================
    private function drawPixelGrid(dc as Dc, x0 as Number, y0 as Number, scale as Number, grid as Array<String>, pal as Dictionary) as Void {
        for (var y = 0; y < grid.size(); y++) {
            var row = grid[y];
            var len = row.length();
            for (var x = 0; x < len; x++) {
                var ch = row.toCharArray()[x];
                if (pal.hasKey(ch)) {
                    dc.setColor(pal[ch] as Number, Graphics.COLOR_TRANSPARENT);
                    dc.fillRectangle(x0 + x * scale, y0 + y * scale, scale, scale);
                }
            }
        }
    }

    //! Draw 1.5x scaled crisp pixel grid (28x28 -> 42x42, 18x16 -> 27x24).
    private function drawGrid15x(dc as Dc, x0 as Number, y0 as Number, grid as Array<String>, pal as Dictionary) as Void {
        for (var y = 0; y < grid.size(); y++) {
            var row = grid[y];
            var chars = row.toCharArray();
            var py0 = (y * 3) / 2;
            var py1 = ((y + 1) * 3) / 2;
            var ph = py1 - py0;
            for (var x = 0; x < chars.size(); x++) {
                var ch = chars[x];
                if (pal.hasKey(ch)) {
                    var px0 = (x * 3) / 2;
                    var px1 = ((x + 1) * 3) / 2;
                    dc.setColor(pal[ch] as Number, Graphics.COLOR_TRANSPARENT);
                    dc.fillRectangle(x0 + px0, y0 + py0, px1 - px0, ph);
                }
            }
        }
    }

    //! Crisp 3x5 pixel bitmap font centered at (cx, cy).
    private function drawPixelTextCentered(dc as Dc, cx as Number, cy as Number, scale as Number, text as String, color as Number) as Void {
        var chars = text.toCharArray();
        if (chars.size() == 0) {
            return;
        }
        var totalW = chars.size() * 4 * scale - scale;
        var totalH = 5 * scale;
        var curX = cx - totalW / 2;
        var startY = cy - totalH / 2;
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);

        for (var i = 0; i < chars.size(); i++) {
            var glyph = getPixelGlyph(chars[i]);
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

    private function getPixelGlyph(ch as Lang.Char) as Array<String>? {
        if (ch == '0') { return ["###", "#.#", "#.#", "#.#", "###"]; }
        if (ch == '1') { return [".#.", "##.", ".#.", ".#.", "###"]; }
        if (ch == '2') { return ["###", "..#", "###", "#..", "###"]; }
        if (ch == '3') { return ["###", "..#", "###", "..#", "###"]; }
        if (ch == '4') { return ["#.#", "#.#", "###", "..#", "..#"]; }
        if (ch == '5') { return ["###", "#..", "###", "..#", "###"]; }
        if (ch == '6') { return ["###", "#..", "###", "#.#", "###"]; }
        if (ch == '7') { return ["###", "..#", "..#", ".#.", ".#."]; }
        if (ch == '8') { return ["###", "#.#", "###", "#.#", "###"]; }
        if (ch == '9') { return ["###", "#.#", "###", "..#", "###"]; }
        if (ch == 'A') { return [".#.", "#.#", "###", "#.#", "#.#"]; }
        if (ch == 'D') { return ["##.", "#.#", "#.#", "#.#", "##."]; }
        if (ch == 'E') { return ["###", "#..", "##.", "#..", "###"]; }
        if (ch == 'F') { return ["###", "#..", "##.", "#..", "#.."]; }
        if (ch == 'H') { return ["#.#", "#.#", "###", "#.#", "#.#"]; }
        if (ch == 'K') { return ["#.#", "#.#", "##.", "#.#", "#.#"]; }
        if (ch == 'P') { return ["###", "#.#", "###", "#..", "#.."]; }
        if (ch == 'S') { return ["###", "#..", "###", "..#", "###"]; }
        if (ch == 'X') { return ["#.#", "#.#", ".#.", "#.#", "#.#"]; }
        if (ch == '+') { return ["...", ".#.", "###", ".#.", "..."]; }
        return null;
    }
}
