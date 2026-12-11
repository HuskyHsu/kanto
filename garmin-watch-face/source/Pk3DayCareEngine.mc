import Toybox.Application;
import Toybox.Lang;
import Toybox.StringUtil;

//! Gen 3 .pk3 Day Care Engine for Garmin Connect IQ.
//! Owns 80-byte .pk3 XOR crypto, PID % 24 substructure layout, uint16 LE checksum,
//! Mini Bundle v2 parsing, 6-group Gen 3 EXP formulas, Base64 codec, and Storage persistence.
class Pk3DayCareEngine {
    // Application.Storage keys
    private const STORAGE_KEY_PK3 = "pk3_raw80";
    private const STORAGE_KEY_BUNDLE = "pk3_bundle";
    private const STORAGE_KEY_HASH = "pk3_last_hash";
    private const STORAGE_KEY_BASELINE = "pk3_baseline_v1";

    // Growth report trailer header
    private const REPORT_MAGIC = 0x52; // 'R'
    private const REPORT_VERSION = 0x01;
    private const REPORT_TRAILER_LENGTH = 14;

    // Mini Bundle v2 header
    private const BUNDLE_MAGIC_0 = 0x44; // 'D'
    private const BUNDLE_VERSION = 0x02;

    // EV stat indices: 0=HP, 1=ATK, 2=DEF, 3=SPA, 4=SPD, 5=SPE
    // Gen 3 .pk3 E substructure byte offsets: HP=0, ATK=1, DEF=2, SPE=3, SPA=4, SPD=5
    private var EV_TO_PK3_OFFSET as Array<Number> = [0, 1, 2, 4, 5, 3];

    // Canonical PID % 24 substructure byte offsets within the 48-byte block (0x20..0x4F)
    private var G_OFFSETS as Array<Number> = [
        0, 0, 0, 0, 0, 0,
        12, 12, 24, 36, 24, 36,
        12, 12, 24, 36, 24, 36,
        12, 12, 24, 36, 24, 36
    ];
    private var E_OFFSETS as Array<Number> = [
        24, 36, 12, 12, 36, 24,
        24, 36, 12, 12, 36, 24,
        0, 0, 0, 0, 0, 0,
        36, 24, 36, 24, 12, 12
    ];

    private const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    // Runtime state
    private var _loaded as Boolean = false;
    private var _raw80 as ByteArray or Null = null;
    private var _decrypted48 as ByteArray or Null = null;
    private var _pid as Long = 0l;
    private var _otid as Long = 0l;
    private var _gOffset as Number = 0;
    private var _eOffset as Number = 24;

    // Mini Bundle v2 metadata
    private var _expGroup as Number = 2; // default Medium Fast
    private var _hasItemEvo as Boolean = false;
    private var _hasPixels as Boolean = false;
    private var _nationalId as Number = 0;
    private var _isShiny as Boolean = false;
    private var _evoMilestones as Array<Dictionary> = [];
    private var _moveThresholds as Array<Number> = [];
    private var _speciesName as String = "";
    private var _pixelPalette as Array<Number> = [];
    private var _pixelIndices as ByteArray or Null = null;

    // Import baseline for on-watch growth summary & export report trailer
    private var _baseExp as Number = 0;
    private var _baseLevel as Number = 1;
    private var _baseFriendship as Number = 0;
    private var _baseEvs as Array<Number> = [0, 0, 0, 0, 0, 0];
    private var _pickupCount as Number = 0;
    private var _activeDays as Number = 1;
    private var _lastActiveDay as String = "";

    function initialize() {
        loadFromStorage();
    }

    //! Load persisted .pk3 and Mini Bundle v2 from Application.Storage.
    public function loadFromStorage() as Boolean {
        var pk3Data = Application.Storage.getValue(STORAGE_KEY_PK3);
        var bundleData = Application.Storage.getValue(STORAGE_KEY_BUNDLE);
        if (pk3Data instanceof ByteArray && bundleData instanceof ByteArray) {
            if (parseAndApply(pk3Data, bundleData)) {
                loadOrInitBaseline();
                return true;
            }
        }
        _loaded = false;
        return false;
    }

    //! Import Base64 payload ("[80B .pk3] + [Mini Bundle v2]") only if it differs from lastImportedHash.
    //! Returns true if a new payload was imported and persisted.
    public function importBundleIfChanged(b64 as String or Null) as Boolean {
        if (b64 == null || b64.length() == 0) {
            return false;
        }

        var newHash = computeStringHash(b64);
        var oldHash = Application.Storage.getValue(STORAGE_KEY_HASH);
        if (oldHash instanceof String && oldHash.equals(newHash)) {
            return false;
        }

        var decoded = decodeBase64(b64);
        if (decoded == null || decoded.size() < 84) {
            return false;
        }

        var pk3Bytes = decoded.slice(0, 80);
        var bundleBytes = decoded.slice(80, decoded.size());

        if (!parseAndApply(pk3Bytes, bundleBytes)) {
            return false;
        }

        Application.Storage.setValue(STORAGE_KEY_PK3, pk3Bytes);
        Application.Storage.setValue(STORAGE_KEY_BUNDLE, bundleBytes);
        Application.Storage.setValue(STORAGE_KEY_HASH, newHash);
        resetBaselineFromCurrent();
        return true;
    }

    //! Persist current encrypted 80B .pk3 to Application.Storage.
    public function saveToStorage() as Void {
        if (_loaded && _raw80 != null) {
            Application.Storage.setValue(STORAGE_KEY_PK3, _raw80);
        }
    }

    public function hasLoadedPokemon() as Boolean {
        return _loaded;
    }

    // -------------------------------------------------------------------------
    // Safe Getters & Setters (Allowed Day Care fields ONLY)
    // -------------------------------------------------------------------------

    public function getExp() as Number {
        if (!_loaded || _decrypted48 == null) {
            return 0;
        }
        return readUInt32LE(_decrypted48, _gOffset + 0x04).toNumber();
    }

    public function setExp(val as Number) as Void {
        if (!_loaded || _decrypted48 == null) {
            return;
        }
        var maxExp = getMinExpForLevel(100, _expGroup);
        var clamped = val;
        if (clamped < 0) {
            clamped = 0;
        } else if (clamped > maxExp) {
            clamped = maxExp;
        }
        writeUInt32LE(_decrypted48, _gOffset + 0x04, clamped.toLong());
        commitAndSave();
    }

    public function addExp(delta as Number) as Number {
        if (!_loaded || delta <= 0) {
            return 0;
        }
        var before = getExp();
        setExp(before + delta);
        return getExp() - before;
    }

    public function getFriendship() as Number {
        if (!_loaded || _decrypted48 == null) {
            return 0;
        }
        return (_decrypted48[_gOffset + 0x09] & 0xFF);
    }

    public function setFriendship(val as Number) as Void {
        if (!_loaded || _decrypted48 == null) {
            return;
        }
        var clamped = val;
        if (clamped < 0) {
            clamped = 0;
        } else if (clamped > 255) {
            clamped = 255;
        }
        _decrypted48[_gOffset + 0x09] = clamped & 0xFF;
        commitAndSave();
    }

    //! Get EV by index: 0=HP, 1=ATK, 2=DEF, 3=SPA, 4=SPD, 5=SPE.
    public function getEv(idx as Number) as Number {
        if (!_loaded || _decrypted48 == null || idx < 0 || idx > 5) {
            return 0;
        }
        var pk3Off = _eOffset + EV_TO_PK3_OFFSET[idx];
        return (_decrypted48[pk3Off] & 0xFF);
    }

    //! Add delta to EV idx (0..5), enforcing <= 252 per stat and <= 510 total.
    //! Returns the actual EV delta applied.
    public function addEv(idx as Number, delta as Number) as Number {
        if (!_loaded || _decrypted48 == null || idx < 0 || idx > 5 || delta <= 0) {
            return 0;
        }
        var current = getEv(idx);
        var total = getTotalEvs();
        var statRoom = 252 - current;
        var totalRoom = 510 - total;
        if (statRoom <= 0 || totalRoom <= 0) {
            return 0;
        }
        var allowed = delta;
        if (allowed > statRoom) {
            allowed = statRoom;
        }
        if (allowed > totalRoom) {
            allowed = totalRoom;
        }
        if (allowed <= 0) {
            return 0;
        }
        var pk3Off = _eOffset + EV_TO_PK3_OFFSET[idx];
        _decrypted48[pk3Off] = (current + allowed) & 0xFF;
        commitAndSave();
        return allowed;
    }

    public function getTotalEvs() as Number {
        if (!_loaded || _decrypted48 == null) {
            return 0;
        }
        var sum = 0;
        for (var i = 0; i < 6; i++) {
            sum += (_decrypted48[_eOffset + i] & 0xFF);
        }
        return sum;
    }

    public function getLevel() as Number {
        if (!_loaded) {
            return 1;
        }
        return getLevelFromExp(getExp(), _expGroup);
    }

    //! Progress (0.0 .. 1.0) within the current level for EXP bar rendering.
    public function getExpProgress() as Float {
        if (!_loaded) {
            return 0.0f;
        }
        var lv = getLevel();
        if (lv >= 100) {
            return 1.0f;
        }
        var curFloor = getMinExpForLevel(lv, _expGroup);
        var nextFloor = getMinExpForLevel(lv + 1, _expGroup);
        var span = nextFloor - curFloor;
        if (span <= 0) {
            return 0.0f;
        }
        var progress = (getExp() - curFloor).toFloat() / span.toFloat();
        if (progress < 0.0f) {
            return 0.0f;
        }
        if (progress > 1.0f) {
            return 1.0f;
        }
        return progress;
    }

    public function getSpeciesName() as String {
        return _speciesName;
    }

    public function getNationalId() as Number {
        return _nationalId;
    }

    public function isShiny() as Boolean {
        return _isShiny;
    }

    public function getSpriteKey() as String {
        if (!_loaded || _nationalId <= 0) {
            return "";
        }
        return _nationalId.toString() + (_isShiny ? "s" : "");
    }

    public function getExpGroup() as Number {
        return _expGroup;
    }

    //! Array of Dictionaries: {:condType => Number (1=level, 2=friendship), :condParam => Number}
    public function getEvolutionMilestones() as Array<Dictionary> {
        return _evoMilestones;
    }

    public function getMoveThresholds() as Array<Number> {
        return _moveThresholds;
    }

    public function hasItemEvolution() as Boolean {
        return _hasItemEvo;
    }

    public function hasPixels() as Boolean {
        return _hasPixels && _pixelPalette.size() == 16 && _pixelIndices != null && _pixelIndices.size() == 576;
    }

    //! 16-entry RGB888 palette (index 0 is transparent).
    public function getPixelPalette() as Array<Number> {
        return _pixelPalette;
    }

    //! 576-byte array (24x24) of 4-bit palette indices (0..15).
    public function getPixelIndices() as ByteArray or Null {
        return _pixelIndices;
    }

    //! Return 108-character Base64 string of the encrypted 80-byte .pk3.
    public function exportPk3Base64() as String {
        if (!_loaded || _raw80 == null) {
            return "";
        }
        return encodeBase64(_raw80);
    }

    //! Record an eaten consumable pickup for the growth report.
    public function incrementPickups() as Void {
        if (!_loaded) {
            return;
        }
        if (_pickupCount < 255) {
            _pickupCount += 1;
            saveBaseline();
        }
    }

    //! Track distinct calendar days active since this Pokemon was imported.
    public function recordActiveDay(todayKey as String) as Void {
        if (!_loaded || todayKey.length() == 0) {
            return;
        }
        if (_lastActiveDay.equals("")) {
            _lastActiveDay = todayKey;
            if (_activeDays < 1) {
                _activeDays = 1;
            }
            saveBaseline();
        } else if (!_lastActiveDay.equals(todayKey)) {
            _lastActiveDay = todayKey;
            if (_activeDays < 255) {
                _activeDays += 1;
            }
            saveBaseline();
        }
    }

    //! Return growth deltas since import for QR summary & report trailer.
    public function getGrowthSummary() as Dictionary {
        var curLv = getLevel();
        var expDelta = getExp() - _baseExp;
        if (expDelta < 0) {
            expDelta = 0;
        }
        var frDelta = getFriendship() - _baseFriendship;
        if (frDelta < 0) {
            frDelta = 0;
        }
        var evDeltas = [0, 0, 0, 0, 0, 0] as Array<Number>;
        for (var i = 0; i < 6; i++) {
            var d = getEv(i) - _baseEvs[i];
            evDeltas[i] = d > 0 ? d : 0;
        }
        return {
            :beforeLevel => _baseLevel,
            :afterLevel => curLv,
            :levelDelta => curLv > _baseLevel ? (curLv - _baseLevel) : 0,
            :expDelta => expDelta,
            :friendshipDelta => frDelta,
            :evDeltas => evDeltas,
            :pickups => _pickupCount,
            :days => _activeDays
        };
    }

    //! Return 128-character Base64 string of 80B .pk3 + 14B growth report trailer.
    public function exportWithReportBase64() as String {
        if (!_loaded || _raw80 == null) {
            return "";
        }
        var summary = getGrowthSummary();
        var expDelta = summary[:expDelta] as Number;
        if (expDelta > 0xFFFFFF) {
            expDelta = 0xFFFFFF;
        }
        var frDelta = clampByte(summary[:friendshipDelta] as Number);
        var evDeltas = summary[:evDeltas] as Array<Number>;
        var pickups = clampByte(summary[:pickups] as Number);
        var days = clampByte(summary[:days] as Number);

        var out = new [80 + REPORT_TRAILER_LENGTH]b;
        var raw = _raw80 as ByteArray;
        for (var i = 0; i < 80; i++) {
            out[i] = raw[i];
        }
        out[80] = REPORT_MAGIC;
        out[81] = REPORT_VERSION;
        out[82] = expDelta & 0xFF;
        out[83] = (expDelta >> 8) & 0xFF;
        out[84] = (expDelta >> 16) & 0xFF;
        out[85] = frDelta;
        for (var j = 0; j < 6; j++) {
            out[86 + j] = clampByte(evDeltas[j]);
        }
        out[92] = pickups;
        out[93] = days;
        return encodeBase64(out);
    }

    private function clampByte(val as Number) as Number {
        if (val < 0) {
            return 0;
        }
        if (val > 255) {
            return 255;
        }
        return val;
    }

    private function resetBaselineFromCurrent() as Void {
        _baseExp = getExp();
        _baseLevel = getLevel();
        _baseFriendship = getFriendship();
        _baseEvs = [getEv(0), getEv(1), getEv(2), getEv(3), getEv(4), getEv(5)] as Array<Number>;
        _pickupCount = 0;
        _activeDays = 1;
        _lastActiveDay = "";
        saveBaseline();
    }

    private function loadOrInitBaseline() as Void {
        try {
            var val = Application.Storage.getValue(STORAGE_KEY_BASELINE);
            if (val instanceof Dictionary) {
                var d = val as Dictionary;
                if (d["exp"] instanceof Number) { _baseExp = d["exp"] as Number; }
                if (d["lv"] instanceof Number) { _baseLevel = d["lv"] as Number; }
                if (d["fr"] instanceof Number) { _baseFriendship = d["fr"] as Number; }
                if (d["evs"] instanceof Array && (d["evs"] as Array).size() == 6) {
                    _baseEvs = d["evs"] as Array<Number>;
                }
                if (d["pickups"] instanceof Number) { _pickupCount = d["pickups"] as Number; }
                if (d["days"] instanceof Number) { _activeDays = d["days"] as Number; }
                if (d["lastDay"] instanceof String) { _lastActiveDay = d["lastDay"] as String; }
                return;
            }
        } catch (ex) {
        }
        resetBaselineFromCurrent();
    }

    private function saveBaseline() as Void {
        try {
            var data = {
                "exp" => _baseExp,
                "lv" => _baseLevel,
                "fr" => _baseFriendship,
                "evs" => _baseEvs,
                "pickups" => _pickupCount,
                "days" => _activeDays,
                "lastDay" => _lastActiveDay
            } as Application.PropertyValueType;
            Application.Storage.setValue(STORAGE_KEY_BASELINE, data);
        } catch (ex) {
        }
    }

    // -------------------------------------------------------------------------
    // Gen 3 6-Group EXP Formulas (matching src/lib/pk3/exp.ts)
    // -------------------------------------------------------------------------

    //! Minimum total EXP required to reach `level` (1..100) for `expGroup` (0..5).
    public function getMinExpForLevel(level as Number, expGroup as Number) as Number {
        if (level <= 1) {
            return 0;
        }
        var n = level.toLong();
        var n3 = n * n * n;

        if (expGroup == 0) {
            // Erratic
            if (n < 50l) {
                return ((n3 * (100l - n)) / 50l).toNumber();
            } else if (n < 68l) {
                return ((n3 * (150l - n)) / 100l).toNumber();
            } else if (n < 98l) {
                return ((n3 * ((1911l - 10l * n) / 3l)) / 500l).toNumber();
            } else {
                return ((n3 * (160l - n)) / 100l).toNumber();
            }
        } else if (expGroup == 1) {
            // Fast
            return ((4l * n3) / 5l).toNumber();
        } else if (expGroup == 2) {
            // Medium Fast
            return n3.toNumber();
        } else if (expGroup == 3) {
            // Medium Slow
            var val = (6l * n3) / 5l - 15l * n * n + 100l * n - 140l;
            return (val < 0l) ? 0 : val.toNumber();
        } else if (expGroup == 4) {
            // Slow
            return ((5l * n3) / 4l).toNumber();
        } else {
            // Fluctuating (5)
            if (n < 15l) {
                return ((n3 * (((n + 1l) / 3l) + 24l)) / 50l).toNumber();
            } else if (n < 36l) {
                return ((n3 * (n + 14l)) / 50l).toNumber();
            } else {
                return ((n3 * ((n / 2l) + 32l)) / 50l).toNumber();
            }
        }
    }

    //! Compute Pokemon level (1..100) from current EXP and species EXP group (0..5).
    public function getLevelFromExp(exp as Number, expGroup as Number) as Number {
        var level = 1;
        for (var lv = 2; lv <= 100; lv++) {
            if (exp >= getMinExpForLevel(lv, expGroup)) {
                level = lv;
            } else {
                break;
            }
        }
        return level;
    }

    // -------------------------------------------------------------------------
    // Base64 Codec
    // -------------------------------------------------------------------------

    public function encodeBase64(data as ByteArray) as String {
        var len = data.size();
        if (len == 0) {
            return "";
        }
        var chars = BASE64_CHARS.toCharArray();
        var out = [] as Array<Char>;
        var i = 0;

        while (i < len) {
            var b0 = data[i] & 0xFF;
            var hasB1 = (i + 1) < len;
            var hasB2 = (i + 2) < len;
            var b1 = hasB1 ? (data[i + 1] & 0xFF) : 0;
            var b2 = hasB2 ? (data[i + 2] & 0xFF) : 0;

            var triple = (b0 << 16) | (b1 << 8) | b2;

            out.add(chars[(triple >> 18) & 0x3F]);
            out.add(chars[(triple >> 12) & 0x3F]);
            out.add(hasB1 ? chars[(triple >> 6) & 0x3F] : '=');
            out.add(hasB2 ? chars[triple & 0x3F] : '=');

            i += 3;
        }

        return StringUtil.charArrayToString(out);
    }

    public function decodeBase64(b64 as String) as ByteArray or Null {
        var inChars = b64.toCharArray();
        var total = inChars.size();
        if (total == 0) {
            return null;
        }

        // Collect valid base64 sextets (ignoring whitespace)
        var vals = [] as Array<Number>;
        var padCount = 0;
        for (var i = 0; i < total; i++) {
            var ch = inChars[i];
            if (ch == ' ' || ch == '\n' || ch == '\r' || ch == '\t') {
                continue;
            }
            if (ch == '=') {
                padCount++;
                vals.add(0);
                continue;
            }
            if (padCount > 0) {
                return null; // non-padding after '='
            }
            var v = base64CharValue(ch);
            if (v < 0) {
                return null;
            }
            vals.add(v);
        }

        var vLen = vals.size();
        if (vLen == 0 || (vLen % 4) != 0) {
            return null;
        }

        var outLen = (vLen / 4) * 3 - padCount;
        if (outLen <= 0) {
            return null;
        }

        var out = new [outLen]b;
        var outIdx = 0;
        var j = 0;
        while (j < vLen) {
            var c0 = vals[j];
            var c1 = vals[j + 1];
            var c2 = vals[j + 2];
            var c3 = vals[j + 3];
            var triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;

            if (outIdx < outLen) {
                out[outIdx] = (triple >> 16) & 0xFF;
                outIdx += 1;
            }
            if (outIdx < outLen) {
                out[outIdx] = (triple >> 8) & 0xFF;
                outIdx += 1;
            }
            if (outIdx < outLen) {
                out[outIdx] = triple & 0xFF;
                outIdx += 1;
            }
            j += 4;
        }

        return out;
    }

    // -------------------------------------------------------------------------
    // Internal .pk3 & Mini Bundle v2 Parsing
    // -------------------------------------------------------------------------

    private function parseAndApply(pk3Bytes as ByteArray, bundleBytes as ByteArray) as Boolean {
        if (pk3Bytes.size() != 80) {
            return false;
        }

        var raw80 = pk3Bytes.slice(0, 80);
        var flags = raw80[0x13] & 0xFF;
        var isBadEgg = (flags & 0x01) != 0;
        var hasSpecies = (flags & 0x02) != 0;
        if (isBadEgg || !hasSpecies) {
            return false;
        }

        var pid = readUInt32LE(raw80, 0x00);
        var otid = readUInt32LE(raw80, 0x04);
        var storedChecksum = readUInt16LE(raw80, 0x1C);

        var encrypted48 = raw80.slice(0x20, 0x50);
        var decrypted48 = xorSubstructures(encrypted48, pid, otid);
        var computedChecksum = computeChecksum(decrypted48);
        if (storedChecksum != computedChecksum) {
            return false;
        }

        // Parse Mini Bundle v2 before committing state
        var parsedBundle = parseMiniBundleV2(bundleBytes);
        if (parsedBundle == null) {
            return false;
        }

        var orderIdx = (pid % 24l).toNumber();
        _raw80 = raw80;
        _decrypted48 = decrypted48;
        _pid = pid;
        _otid = otid;
        _gOffset = G_OFFSETS[orderIdx];
        _eOffset = E_OFFSETS[orderIdx];

        _expGroup = parsedBundle[:expGroup] as Number;
        _hasItemEvo = parsedBundle[:hasItemEvo] as Boolean;
        _hasPixels = parsedBundle[:hasPixels] as Boolean;
        _nationalId = parsedBundle[:nationalId] as Number;
        _isShiny = parsedBundle[:isShiny] as Boolean;
        if (_nationalId <= 0) {
            _nationalId = readUInt16LE(decrypted48, _gOffset);
        }
        _evoMilestones = parsedBundle[:evoMilestones] as Array<Dictionary>;
        _moveThresholds = parsedBundle[:moveThresholds] as Array<Number>;
        _speciesName = parsedBundle[:speciesName] as String;
        _pixelPalette = parsedBundle[:pixelPalette] as Array<Number>;
        _pixelIndices = parsedBundle[:pixelIndices] as ByteArray or Null;

        _loaded = true;
        return true;
    }

    private function parseMiniBundleV2(buf as ByteArray) as Dictionary or Null {
        var len = buf.size();
        if (len < 7) {
            return null;
        }
        // Header (2B): [0x44, 0x02]
        if ((buf[0] & 0xFF) != BUNDLE_MAGIC_0 || (buf[1] & 0xFF) != BUNDLE_VERSION) {
            return null;
        }

        // Core Meta (2B): [expGroup, flags] — NO primaryTypeId
        var expGroup = buf[2] & 0xFF;
        if (expGroup > 5) {
            expGroup = 2;
        }
        var metaFlags = buf[3] & 0xFF;
        var hasItemEvo = (metaFlags & 0x01) != 0;
        var hasPixels = (metaFlags & 0x02) != 0;
        var isShinyFlag = (metaFlags & 0x04) != 0;

        var pos = 4;

        // Evolution Milestones: [evoCount (1B)] + evoCount * [condType (1B), condParam (2B LE)]
        if (pos >= len) {
            return null;
        }
        var evoCount = buf[pos] & 0xFF;
        pos += 1;
        if (pos + evoCount * 3 > len) {
            return null;
        }
        var evoList = [] as Array<Dictionary>;
        for (var i = 0; i < evoCount; i++) {
            var condType = buf[pos] & 0xFF;
            pos += 1;
            var condParam = readUInt16LE(buf, pos);
            pos += 2;
            evoList.add({
                :condType => condType,
                :condParam => condParam
            });
        }

        // Move Level Thresholds: [moveCount (1B)] + moveCount * uint8
        if (pos >= len) {
            return null;
        }
        var moveCount = buf[pos] & 0xFF;
        pos += 1;
        if (pos + moveCount > len) {
            return null;
        }
        var moveList = [] as Array<Number>;
        for (var i = 0; i < moveCount; i++) {
            moveList.add(buf[pos] & 0xFF);
            pos += 1;
        }

        // Species Name: [nameLen (1B)] + UTF-8 bytes
        if (pos >= len) {
            return null;
        }
        var nameLen = buf[pos] & 0xFF;
        pos += 1;
        if (pos + nameLen > len) {
            return null;
        }
        var nameChars = [] as Array<Number>;
        for (var i = 0; i < nameLen; i++) {
            nameChars.add(buf[pos] & 0xFF);
            pos += 1;
        }
        var speciesName = (nameLen > 0) ? StringUtil.utf8ArrayToString(nameChars) : "";

        // Optional 24x24 16-color pixel sprite OR 2B nationalId
        var palette = [] as Array<Number>;
        var pixels = null as ByteArray or Null;
        var nationalId = 0;

        if (!hasPixels && pos + 2 <= len) {
            nationalId = readUInt16LE(buf, pos);
            pos += 2;
        } else if (hasPixels) {
            if (pos + 32 > len) {
                return null;
            }
            for (var c = 0; c < 16; c++) {
                var rgb565 = readUInt16LE(buf, pos);
                pos += 2;
                palette.add(rgb565ToRgb888(rgb565));
            }

            var remaining = len - pos;
            pixels = new [576]b;
            if (remaining == 288) {
                // Uncompressed packed 4-bit nibbles (2 pixels per byte, high nibble first)
                var pIdx = 0;
                for (var b = 0; b < 288; b++) {
                    var byteVal = buf[pos + b] & 0xFF;
                    pixels[pIdx] = (byteVal >> 4) & 0x0F;
                    pIdx += 1;
                    pixels[pIdx] = byteVal & 0x0F;
                    pIdx += 1;
                }
            } else {
                // Nibble-RLE: 1 byte per run -> high nibble = (runLen - 1) [0..15], low nibble = colorIdx [0..15]
                var pIdx = 0;
                while (pos < len && pIdx < 576) {
                    var token = buf[pos] & 0xFF;
                    pos += 1;
                    var runLen = ((token >> 4) & 0x0F) + 1;
                    var colorIdx = token & 0x0F;
                    for (var r = 0; r < runLen && pIdx < 576; r++) {
                        pixels[pIdx] = colorIdx;
                        pIdx += 1;
                    }
                }
                if (pIdx < 576) {
                    hasPixels = false;
                    pixels = null;
                }
            }
        }

        return {
            :expGroup => expGroup,
            :hasItemEvo => hasItemEvo,
            :hasPixels => hasPixels,
            :nationalId => nationalId,
            :isShiny => isShinyFlag,
            :evoMilestones => evoList,
            :moveThresholds => moveList,
            :speciesName => speciesName,
            :pixelPalette => palette,
            :pixelIndices => pixels
        };
    }

    private function commitAndSave() as Void {
        if (_raw80 == null || _decrypted48 == null) {
            return;
        }
        var checksum = computeChecksum(_decrypted48);
        writeUInt16LE(_raw80, 0x1C, checksum);

        var encrypted48 = xorSubstructures(_decrypted48, _pid, _otid);
        for (var i = 0; i < 48; i++) {
            _raw80[0x20 + i] = encrypted48[i];
        }
        Application.Storage.setValue(STORAGE_KEY_PK3, _raw80);
    }

    private function xorSubstructures(block48 as ByteArray, pid as Long, otid as Long) as ByteArray {
        var key = (pid ^ otid) & 0xFFFFFFFFl;
        var out = new [48]b;
        for (var offset = 0; offset < 48; offset += 4) {
            var word = readUInt32LE(block48, offset);
            writeUInt32LE(out, offset, (word ^ key) & 0xFFFFFFFFl);
        }
        return out;
    }

    private function computeChecksum(decrypted48 as ByteArray) as Number {
        var sum = 0;
        for (var offset = 0; offset < 48; offset += 2) {
            sum = (sum + readUInt16LE(decrypted48, offset)) & 0xFFFF;
        }
        return sum;
    }

    private function readUInt16LE(buf as ByteArray, offset as Number) as Number {
        return (buf[offset] & 0xFF) | ((buf[offset + 1] & 0xFF) << 8);
    }

    private function writeUInt16LE(buf as ByteArray, offset as Number, val as Number) as Void {
        buf[offset] = val & 0xFF;
        buf[offset + 1] = (val >> 8) & 0xFF;
    }

    private function readUInt32LE(buf as ByteArray, offset as Number) as Long {
        var b0 = (buf[offset] & 0xFF).toLong();
        var b1 = (buf[offset + 1] & 0xFF).toLong();
        var b2 = (buf[offset + 2] & 0xFF).toLong();
        var b3 = (buf[offset + 3] & 0xFF).toLong();
        return b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
    }

    private function writeUInt32LE(buf as ByteArray, offset as Number, val as Long) as Void {
        buf[offset] = (val & 0xFFl).toNumber();
        buf[offset + 1] = ((val >> 8) & 0xFFl).toNumber();
        buf[offset + 2] = ((val >> 16) & 0xFFl).toNumber();
        buf[offset + 3] = ((val >> 24) & 0xFFl).toNumber();
    }

    private function rgb565ToRgb888(c as Number) as Number {
        var r5 = (c >> 11) & 0x1F;
        var g6 = (c >> 5) & 0x3F;
        var b5 = c & 0x1F;
        var r8 = (r5 << 3) | (r5 >> 2);
        var g8 = (g6 << 2) | (g6 >> 4);
        var b8 = (b5 << 3) | (b5 >> 2);
        return (r8 << 16) | (g8 << 8) | b8;
    }

    private function base64CharValue(ch as Char) as Number {
        var code = ch.toNumber();
        if (code >= 65 && code <= 90) { // 'A'..'Z'
            return code - 65;
        }
        if (code >= 97 && code <= 122) { // 'a'..'z'
            return code - 97 + 26;
        }
        if (code >= 48 && code <= 57) { // '0'..'9'
            return code - 48 + 52;
        }
        if (ch == '+' || ch == '-') {
            return 62;
        }
        if (ch == '/' || ch == '_') {
            return 63;
        }
        return -1;
    }

    private function computeStringHash(s as String) as String {
        var chars = s.toCharArray();
        var h1 = 0x811C9DC5l;
        var h2 = 0x01000193l;
        for (var i = 0; i < chars.size(); i++) {
            var c = chars[i].toNumber().toLong();
            h1 = ((h1 ^ c) * 0x01000193l) & 0xFFFFFFFFl;
            h2 = ((h2 * 31l) + c) & 0xFFFFFFFFl;
        }
        return s.length().toString() + ":" + h1.toString() + ":" + h2.toString();
    }
}
