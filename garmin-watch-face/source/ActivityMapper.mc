using Toybox.Activity;
using Toybox.ActivityMonitor;
using Toybox.Application;
using Toybox.Application.Storage;
using Toybox.Lang;
using Toybox.Math;
using Toybox.SensorHistory;
using Toybox.Time;
using Toybox.Time.Gregorian;
using Toybox.UserProfile;

//! Maps Garmin activity, Body Battery, and heart rate metrics to Gen 3 .pk3
//! progression (EXP, 6 EVs, Friendship), 3-stage stepGoal pickups, and
//! evolution/move milestone checks.
class ActivityMapper {
    // Base conversion rates (Section E.2)
    private const BASE_EXP_PER_STEP = 0.1f;
    private const BASE_EXP_PER_KCAL = 2.0f;
    private const BASE_EV_HP_GOAL = 8;
    private const BASE_EV_ATK_PER_5_VIG = 2;
    private const BASE_EV_DEF_PER_3_FLOORS = 1;
    private const BASE_EV_SPA_PER_10_MOD = 2;
    private const BASE_EV_SPD_BB80 = 6;
    private const BASE_EV_SPD_BB95 = 8;
    private const BASE_EV_SPE_PER_10_SPORT = 2;
    private const BASE_EV_SPE_PER_2000_STEPS = 1;
    private const DAILY_SPE_STEP_EV_CAP = 4;
    private const BASE_FR_PER_2000_STEPS = 1;
    private const DAILY_FR_STEP_CAP = 5;
    private const DAILY_FR_INTERACTION = 2;

    private const DEFAULT_STEP_GOAL = 10000;
    private const HEAL_RETENTION_SECONDS = 1500; // 25 minutes (15-30 min window)
    private const HEAL_WINDOW_SECONDS = 1800;    // 30 minutes
    private const STRESS_WINDOW_SECONDS = 900;   // 15 minutes
    private const STEP_HAPPY_SECONDS = 900;      // 15 minutes
    private const STEP_HAPPY_MIN_STEPS = 250;    // 250 steps within 15 minutes
    private const MILESTONE_HAPPY_SECONDS = 3600;// 60 minutes

    // Storage keys
    private const KEY_STATE = "am_state_v1";
    private const KEY_PICKUP_QUEUE = "am_pickup_queue_v1";

    // Persistent cross-day state
    private var _lastDayKey as Lang.String = "";
    private var _lastSteps as Lang.Number = 0;
    private var _lastStep2k as Lang.Number = 0;
    private var _lastCalories as Lang.Number = 0;
    private var _lastFloors as Lang.Number = 0;
    private var _lastModMin as Lang.Number = 0;
    private var _lastVigMin as Lang.Number = 0;
    private var _lastActivityTimestamp as Lang.Number = 0;

    private var _picked80 as Lang.Boolean = false;
    private var _picked100 as Lang.Boolean = false;
    private var _picked120 as Lang.Boolean = false;
    private var _goal50Today as Lang.Boolean = false;
    private var _hpDoneToday as Lang.Boolean = false;
    private var _spdDoneToday as Lang.Boolean = false;
    private var _frInteractedToday as Lang.Boolean = false;
    private var _speStepEvToday as Lang.Number = 0;
    private var _frStepsToday as Lang.Number = 0;
    private var _dailyEvMap as Lang.Array<Lang.Number> = [0, 0, 0, 0, 0, 0];

    private var _lastHealTimestamp as Lang.Number = 0;
    private var _stepWindowStartTs as Lang.Number = 0;
    private var _stepWindowStartSteps as Lang.Number = -1;
    private var _lastStepProgressTs as Lang.Number = 0;
    private var _lastMilestoneHappyTs as Lang.Number = 0;

    function initialize() {
        loadState();
    }

    //! Sync Garmin activity metrics into the loaded Pk3DayCareEngine.
    public function syncActivity(engine as Pk3DayCareEngine or Null) as Void {
        var nowSec = Time.now().value();
        var todayKey = getTodayKey();

        var info = ActivityMonitor.getInfo();
        var curSteps = 0;
        var stepGoal = DEFAULT_STEP_GOAL;
        var curCalories = 0;
        var curFloors = 0;
        var curModMin = 0;
        var curVigMin = 0;

        if (info != null) {
            if (info has :steps && info.steps != null) {
                curSteps = info.steps as Lang.Number;
            }
            if (info has :stepGoal && info.stepGoal != null && (info.stepGoal as Lang.Number) > 0) {
                stepGoal = info.stepGoal as Lang.Number;
            }
            if (info has :calories && info.calories != null) {
                curCalories = info.calories as Lang.Number;
            }
            if (info has :floorsClimbed && info.floorsClimbed != null) {
                curFloors = info.floorsClimbed as Lang.Number;
            }
            if (info has :activeMinutesDay && info.activeMinutesDay != null) {
                var am = info.activeMinutesDay;
                if (am has :moderate && am.moderate != null) {
                    curModMin = am.moderate as Lang.Number;
                }
                if (am has :vigorous && am.vigorous != null) {
                    curVigMin = am.vigorous as Lang.Number;
                }
            }
        }

        // First-ever initialization: set baseline to current values to avoid
        // retroactively awarding pre-install steps, while keeping today's flags ready.
        if (_lastDayKey.equals("")) {
            _lastDayKey = todayKey;
            _lastSteps = (curSteps / 10) * 10;
            _lastStep2k = (curSteps / 2000) * 2000;
            _lastCalories = curCalories;
            _lastFloors = (curFloors / 3) * 3;
            _lastModMin = (curModMin / 10) * 10;
            _lastVigMin = (curVigMin / 5) * 5;
            _lastActivityTimestamp = nowSec;
        } else if (!_lastDayKey.equals(todayKey)) {
            // Cross-day reset: zero daily counters and flags so today's new values count cleanly.
            resetForNewDay(todayKey);
        }

        // Guard against intra-day counter resets (e.g. device reboot)
        if (curSteps < _lastSteps) {
            _lastSteps = 0;
            _lastStep2k = 0;
        }
        if (_stepWindowStartTs <= 0 || _stepWindowStartSteps < 0 || curSteps < _stepWindowStartSteps || (nowSec - _stepWindowStartTs) > STEP_HAPPY_SECONDS) {
            _stepWindowStartTs = nowSec;
            _stepWindowStartSteps = curSteps;
        } else if ((curSteps - _stepWindowStartSteps) >= STEP_HAPPY_MIN_STEPS) {
            _lastStepProgressTs = nowSec;
            _stepWindowStartTs = nowSec;
            _stepWindowStartSteps = curSteps;
        }
        if (curCalories < _lastCalories) {
            _lastCalories = 0;
        }
        if (curFloors < _lastFloors) {
            _lastFloors = 0;
        }
        if (curModMin < _lastModMin) {
            _lastModMin = 0;
        }
        if (curVigMin < _lastVigMin) {
            _lastVigMin = 0;
        }

        // Update Body Battery healing state regardless of whether a Pokemon is loaded
        var curBb = getCurrentBodyBattery();
        isBodyBatteryHealing();

        if (engine == null || !engine.hasLoadedPokemon()) {
            saveState();
            return;
        }
        engine.recordActiveDay(todayKey);

        var expMult = RateConfig.getExpMultiplier();
        var evMult = RateConfig.getEvMultiplier();
        var frMult = RateConfig.getFriendshipMultiplier();
        var pickupMult = RateConfig.getPickupMultiplier();

        // 1. Step / Calorie / ActiveMinute / Floor Deltas (preserve sub-bucket remainders)
        var deltaStepsForExp = ((curSteps - _lastSteps) / 10) * 10;
        if (deltaStepsForExp > 0) {
            _lastSteps += deltaStepsForExp;
        }

        var deltaCalories = curCalories - _lastCalories;
        if (deltaCalories > 0) {
            _lastCalories += deltaCalories;
        }

        var step2kBuckets = (curSteps - _lastStep2k) / 2000;
        if (step2kBuckets > 0) {
            _lastStep2k += step2kBuckets * 2000;
        }

        var floorBuckets = (curFloors - _lastFloors) / 3;
        if (floorBuckets > 0) {
            _lastFloors += floorBuckets * 3;
        }

        var modBuckets = (curModMin - _lastModMin) / 10;
        if (modBuckets > 0) {
            _lastModMin += modBuckets * 10;
        }

        var vigBuckets = (curVigMin - _lastVigMin) / 5;
        if (vigBuckets > 0) {
            _lastVigMin += vigBuckets * 5;
        }

        // 2. EXP gain: (steps * 0.1 + calories * 2.0) * expMult
        var rawExp = (deltaStepsForExp.toFloat() * BASE_EXP_PER_STEP) +
                     (deltaCalories.toFloat() * BASE_EXP_PER_KCAL);
        var expGain = Math.round(rawExp * expMult).toNumber();
        if (expGain > 0) {
            engine.addExp(expGain);
        }

        // 3. Sport activities from UserProfile.getUserActivityHistory()
        var sportEvs = processSportActivities(); // [atkFromSport, defFromSport, speFromSport]

        // 4. Six EVs
        // HP (idx 0): +8 when steps >= stepGoal once/day
        if (!_hpDoneToday && curSteps >= stepGoal) {
            _hpDoneToday = true;
            applyEvWithDailyLog(engine, 0, Math.round(BASE_EV_HP_GOAL.toFloat() * evMult).toNumber());
        }

        // ATK (idx 1): +2 per 5 vig min + TRAINING/HIIT sport
        var rawAtk = vigBuckets * BASE_EV_ATK_PER_5_VIG + sportEvs[0];
        if (rawAtk > 0) {
            applyEvWithDailyLog(engine, 1, Math.round(rawAtk.toFloat() * evMult).toNumber());
        }

        // DEF (idx 2): +1 per 3 floors + HIKING sport
        var rawDef = floorBuckets * BASE_EV_DEF_PER_3_FLOORS + sportEvs[1];
        if (rawDef > 0) {
            applyEvWithDailyLog(engine, 2, Math.round(rawDef.toFloat() * evMult).toNumber());
        }

        // SPA (idx 3): +2 per 10 mod min
        var rawSpa = modBuckets * BASE_EV_SPA_PER_10_MOD;
        if (rawSpa > 0) {
            applyEvWithDailyLog(engine, 3, Math.round(rawSpa.toFloat() * evMult).toNumber());
        }

        // SPD (idx 4): +6 if BB >= 80, +8 if BB >= 95 once/day
        if (!_spdDoneToday && curBb != null) {
            var rawSpd = 0;
            if (curBb >= 95) {
                rawSpd = BASE_EV_SPD_BB95;
            } else if (curBb >= 80) {
                rawSpd = BASE_EV_SPD_BB80;
            }
            if (rawSpd > 0) {
                _spdDoneToday = true;
                applyEvWithDailyLog(engine, 4, Math.round(rawSpd.toFloat() * evMult).toNumber());
            }
        }

        // SPE (idx 5): +2 per 10min sport + 1 per 2000 steps (step part capped +4/day)
        var stepSpe = 0;
        if (step2kBuckets > 0 && _speStepEvToday < DAILY_SPE_STEP_EV_CAP) {
            var remainingCap = DAILY_SPE_STEP_EV_CAP - _speStepEvToday;
            stepSpe = step2kBuckets * BASE_EV_SPE_PER_2000_STEPS;
            if (stepSpe > remainingCap) {
                stepSpe = remainingCap;
            }
            _speStepEvToday += stepSpe;
        }
        var rawSpe = sportEvs[2] + stepSpe;
        if (rawSpe > 0) {
            applyEvWithDailyLog(engine, 5, Math.round(rawSpe.toFloat() * evMult).toNumber());
        }

        // 5. Friendship: +1 per 2000 steps (cap +5/day) + 2 daily interaction
        var rawFr = 0;
        if (step2kBuckets > 0 && _frStepsToday < DAILY_FR_STEP_CAP) {
            var remFrCap = DAILY_FR_STEP_CAP - _frStepsToday;
            var stepFr = step2kBuckets * BASE_FR_PER_2000_STEPS;
            if (stepFr > remFrCap) {
                stepFr = remFrCap;
            }
            _frStepsToday += stepFr;
            rawFr += stepFr;
        }
        if (!_frInteractedToday) {
            _frInteractedToday = true;
            rawFr += DAILY_FR_INTERACTION;
        }
        if (rawFr > 0) {
            var frGain = Math.round(rawFr.toFloat() * frMult).toNumber();
            if (frGain > 0) {
                engine.setFriendship(engine.getFriendship() + frGain);
            }
        }

        // 6. 3-Stage Dynamic stepGoal Pickups (80%, 100%, 120%) + 50% happy milestone
        var goal50 = (stepGoal * 50) / 100;
        var goal80 = (stepGoal * 80) / 100;
        var goal120 = (stepGoal * 120) / 100;

        if (!_goal50Today && curSteps >= goal50) {
            _goal50Today = true;
            _lastMilestoneHappyTs = nowSec;
        }
        if (!_picked80 && curSteps >= goal80) {
            _picked80 = true;
            _lastMilestoneHappyTs = nowSec;
            triggerPickup(engine, 80, pickupMult);
        }
        if (!_picked100 && curSteps >= stepGoal) {
            _picked100 = true;
            _lastMilestoneHappyTs = nowSec;
            triggerPickup(engine, 100, pickupMult);
        }
        if (!_picked120 && curSteps >= goal120) {
            _picked120 = true;
            _lastMilestoneHappyTs = nowSec;
            triggerPickup(engine, 120, pickupMult);
        }

        saveState();
    }

    //! Returns today's 6-element EV gain array [HP, ATK, DEF, SPA, SPD, SPE].
    public function getDailyEvMap() as Lang.Array<Lang.Number> {
        return _dailyEvMap;
    }

    //! Returns today's quest & pickup progress snapshot for the QUEST sub-page.
    public function getDailyQuestStatus() as Lang.Dictionary {
        var info = ActivityMonitor.getInfo();
        var steps = 0;
        var stepGoal = DEFAULT_STEP_GOAL;
        if (info != null) {
            if (info has :steps && info.steps != null) {
                steps = info.steps as Lang.Number;
            }
            if (info has :stepGoal && info.stepGoal != null && (info.stepGoal as Lang.Number) > 0) {
                stepGoal = info.stepGoal as Lang.Number;
            }
        }
        return {
            :steps => steps,
            :stepGoal => stepGoal,
            :picked80 => _picked80,
            :picked100 => _picked100,
            :picked120 => _picked120,
            :hpDone => _hpDoneToday,
            :spdDone => _spdDoneToday,
            :frInteracted => _frInteractedToday,
            :evMap => _dailyEvMap
        };
    }

    //! Returns true if a pickup event is queued for onExitSleep animation.
    public function hasPendingPickup() as Lang.Boolean {
        var queue = getPickupQueue();
        return queue.size() > 0;
    }

    //! Pops and returns the oldest queued pickup event Dictionary, or null if empty.
    //! Keys (Strings): {"type", "title", "gainText", "itemKind", "evIndex"}
    public function popPendingPickup() as Lang.Dictionary or Null {
        var queue = getPickupQueue();
        if (queue.size() == 0) {
            return null;
        }
        var first = queue[0];
        var nextQueue = [] as Lang.Array<Lang.Dictionary>;
        for (var i = 1; i < queue.size(); i++) {
            nextQueue.add(queue[i]);
        }
        try {
            Storage.setValue(KEY_PICKUP_QUEUE, nextQueue);
        } catch (ex) {
        }
        return first;
    }

    //! Returns current Body Battery (0..100) or null if unavailable.
    public function getCurrentBodyBattery() as Lang.Number or Null {
        if (!(Toybox.SensorHistory has :getBodyBatteryHistory)) {
            return null;
        }
        try {
            var iter = SensorHistory.getBodyBatteryHistory({
                :period => 1,
                :order => SensorHistory.ORDER_NEWEST_FIRST
            });
            if (iter != null) {
                var sample = iter.next();
                if (sample != null && sample.data != null) {
                    return (sample.data as Lang.Numeric).toNumber();
                }
            }
        } catch (ex) {
        }
        return null;
    }

    //! Returns true if Body Battery increased by >= RateConfig.BB_HEAL_DELTA_THRESHOLD
    //! over the past ~30 minutes, OR recent 15-min average stress <= RateConfig.STRESS_HEAL_MAX,
    //! retained for 25 minutes after recovery stops.
    public function isBodyBatteryHealing() as Lang.Boolean {
        var nowSec = Time.now().value();
        if (Toybox.SensorHistory has :getBodyBatteryHistory) {
            try {
                var iter = SensorHistory.getBodyBatteryHistory({
                    :period => new Time.Duration(HEAL_WINDOW_SECONDS),
                    :order => SensorHistory.ORDER_NEWEST_FIRST
                });
                if (iter != null) {
                    var latest = null as Lang.Number or Null;
                    var oldest = null as Lang.Number or Null;
                    var sample = iter.next();
                    while (sample != null) {
                        if (sample.data != null) {
                            var val = (sample.data as Lang.Numeric).toNumber();
                            if (latest == null) {
                                latest = val;
                            }
                            oldest = val;
                        }
                        sample = iter.next();
                    }
                    if (latest != null && oldest != null) {
                        if ((latest - oldest) >= RateConfig.BB_HEAL_DELTA_THRESHOLD) {
                            _lastHealTimestamp = nowSec;
                            return true;
                        }
                    }
                }
            } catch (ex) {
            }
        }

        if (Toybox.SensorHistory has :getStressHistory) {
            try {
                var sIter = SensorHistory.getStressHistory({
                    :period => new Time.Duration(STRESS_WINDOW_SECONDS),
                    :order => SensorHistory.ORDER_NEWEST_FIRST
                });
                if (sIter != null) {
                    var sum = 0;
                    var count = 0;
                    var sSample = sIter.next();
                    while (sSample != null) {
                        if (sSample.data != null) {
                            var sVal = (sSample.data as Lang.Numeric).toNumber();
                            if (sVal >= 0 && sVal <= 100) {
                                sum += sVal;
                                count++;
                            }
                        }
                        sSample = sIter.next();
                    }
                    if (count > 0 && (sum / count) <= RateConfig.STRESS_HEAL_MAX) {
                        _lastHealTimestamp = nowSec;
                        return true;
                    }
                }
            } catch (ex) {
            }
        }

        if (_lastHealTimestamp > 0 && (nowSec - _lastHealTimestamp) <= HEAL_RETENTION_SECONDS) {
            return true;
        }
        return false;
    }

    //! Returns Garmin sedentary move bar level (0..5).
    public function getMoveBarLevel() as Lang.Number {
        var info = ActivityMonitor.getInfo();
        if (info != null && info has :moveBarLevel && info.moveBarLevel != null) {
            var level = info.moveBarLevel as Lang.Number;
            if (level < 0) {
                return 0;
            }
            if (level > 5) {
                return 5;
            }
            return level;
        }
        return 0;
    }

    //! Returns true when the Pokemon should display the happy musical note mood.
    public function isHappyMood(bbVal as Lang.Number) as Lang.Boolean {
        if (bbVal >= 65) {
            return true;
        }
        var nowSec = Time.now().value();
        if (_lastStepProgressTs > 0 && (nowSec - _lastStepProgressTs) <= STEP_HAPPY_SECONDS) {
            return true;
        }
        if (_lastMilestoneHappyTs > 0 && (nowSec - _lastMilestoneHappyTs) <= MILESTONE_HAPPY_SECONDS) {
            return true;
        }
        return false;
    }

    //! Returns current heart rate (bpm), preferring ActivityMonitor.getInfo().currentHeartRate
    //! with SensorHistory.getHeartRateHistory() fallback.
    public function getCurrentHeartRate() as Lang.Number or Null {
        var info = ActivityMonitor.getInfo();
        if (info != null && info has :currentHeartRate && info.currentHeartRate != null) {
            var hr = info.currentHeartRate as Lang.Number;
            if (hr != ActivityMonitor.INVALID_HR_SAMPLE && hr > 0 && hr < 255) {
                return hr;
            }
        }
        if (Toybox.SensorHistory has :getHeartRateHistory) {
            try {
                var iter = SensorHistory.getHeartRateHistory({
                    :period => 1,
                    :order => SensorHistory.ORDER_NEWEST_FIRST
                });
                if (iter != null) {
                    var sample = iter.next();
                    if (sample != null && sample.data != null) {
                        var hrHist = (sample.data as Lang.Numeric).toNumber();
                        if (hrHist > 0 && hrHist < 255) {
                            return hrHist;
                        }
                    }
                }
            } catch (ex) {
            }
        }
        return null;
    }

    //! Returns true if the loaded Pokemon meets any Mini Bundle v2 evolution milestone
    //! (level threshold, friendship threshold, or item evolution flag).
    public function canEvolve(engine as Pk3DayCareEngine or Null) as Lang.Boolean {
        if (engine == null || !engine.hasLoadedPokemon()) {
            return false;
        }
        if (engine.hasItemEvolution()) {
            return true;
        }
        var milestones = engine.getEvolutionMilestones();
        var level = engine.getLevel();
        var friendship = engine.getFriendship();
        for (var i = 0; i < milestones.size(); i++) {
            var m = milestones[i];
            var condType = m[:condType] as Lang.Number;
            var condParam = m[:condParam] as Lang.Number;
            if (condType == 1 && level >= condParam) {
                return true;
            } else if (condType == 2 && friendship >= condParam) {
                return true;
            }
        }
        return false;
    }

    // -------------------------------------------------------------------------
    // Private helpers
    // -------------------------------------------------------------------------

    private function applyEvWithDailyLog(engine as Pk3DayCareEngine, idx as Lang.Number, amount as Lang.Number) as Lang.Number {
        if (amount <= 0) {
            return 0;
        }
        var applied = engine.addEv(idx, amount);
        if (applied > 0 && idx >= 0 && idx < 6) {
            _dailyEvMap[idx] = _dailyEvMap[idx] + applied;
        }
        return applied;
    }

    private function processSportActivities() as Lang.Array<Lang.Number> {
        var atkGain = 0;
        var defGain = 0;
        var speGain = 0;

        if (!(Toybox.UserProfile has :getUserActivityHistory)) {
            return [0, 0, 0];
        }

        try {
            var iter = UserProfile.getUserActivityHistory();
            var maxTs = _lastActivityTimestamp;
            var act = iter.next();
            while (act != null) {
                if (act.startTime != null && act.duration != null) {
                    var startSec = act.startTime.value();
                    if (startSec > _lastActivityTimestamp) {
                        if (startSec > maxTs) {
                            maxTs = startSec;
                        }
                        var durSec = act.duration.value();
                        var blocks10m = durSec / 600;
                        if (blocks10m > 0 && act.type != null) {
                            var sport = act.type;
                            if (sport == Activity.SPORT_RUNNING ||
                                sport == Activity.SPORT_CYCLING ||
                                sport == Activity.SPORT_SWIMMING) {
                                speGain += blocks10m * BASE_EV_SPE_PER_10_SPORT;
                            } else if (sport == Activity.SPORT_TRAINING ||
                                       sport == Activity.SPORT_HIIT) {
                                atkGain += blocks10m * 2;
                            } else if (sport == Activity.SPORT_HIKING) {
                                defGain += blocks10m * 2;
                            }
                        }
                    }
                }
                act = iter.next();
            }
            _lastActivityTimestamp = maxTs;
        } catch (ex) {
        }

        return [atkGain, defGain, speGain];
    }

    private function triggerPickup(engine as Pk3DayCareEngine, stagePercent as Lang.Number, pickupMult as Lang.Float) as Void {
        var roll = Math.rand() % 100;
        var category = :berry;
        if (stagePercent == 80) {
            // 70% Berry, 30% Vitamin, 0% Rare Candy
            category = (roll < 70) ? :berry : :vitamin;
        } else if (stagePercent == 100) {
            // 45% Berry, 45% Vitamin, 10% Rare Candy
            if (roll < 45) {
                category = :berry;
            } else if (roll < 90) {
                category = :vitamin;
            } else {
                category = :rare_candy;
            }
        } else {
            // 120%: 25% Berry, 15% Vitamin, 60% Rare Candy
            if (roll < 25) {
                category = :berry;
            } else if (roll < 40) {
                category = :vitamin;
            } else {
                category = :rare_candy;
            }
        }

        var title = "";
        var gainText = "";
        var itemKind = :oran;
        var evIndex = -1;

        if (category == :berry) {
            var berryRoll = Math.rand() % 100;
            var frBase = 5;
            var expBase = 150;
            var evBase = 0;

            if (stagePercent == 120 && berryRoll < 40) {
                itemKind = :happiness;
                title = "Happiness Berry";
                frBase = 12;
                expBase = 600;
                evBase = 6;
                evIndex = Math.rand() % 6;
            } else if (berryRoll < 45) {
                itemKind = :oran;
                title = "Oran Berry";
                frBase = 5;
                expBase = 150;
            } else if (berryRoll < 75) {
                itemKind = :sitrus;
                title = "Sitrus Berry";
                frBase = 8;
                expBase = 350;
            } else {
                itemKind = :training;
                title = "Training Berry";
                frBase = 5;
                expBase = 150;
                evBase = 4;
                evIndex = Math.rand() % 6;
            }

            var frGain = Math.round(frBase.toFloat() * pickupMult).toNumber();
            var expGain = Math.round(expBase.toFloat() * pickupMult).toNumber();
            if (frGain > 0) {
                engine.setFriendship(engine.getFriendship() + frGain);
            }
            if (expGain > 0) {
                engine.addExp(expGain);
            }
            if (evBase > 0 && evIndex >= 0) {
                var evGain = Math.round(evBase.toFloat() * pickupMult).toNumber();
                var appliedEv = applyEvWithDailyLog(engine, evIndex, evGain);
                gainText = "+" + frGain + " FR +" + expGain + " EXP +" + appliedEv + " " + evLabel(evIndex);
            } else {
                gainText = "+" + frGain + " FR +" + expGain + " EXP";
            }
        } else if (category == :vitamin) {
            itemKind = :vitamin;
            evIndex = Math.rand() % 6;
            var vitNames = ["HP Up", "Protein", "Iron", "Calcium", "Zinc", "Carbos"];
            title = vitNames[evIndex];
            var evAmt = Math.round(10.0f * pickupMult).toNumber();
            var applied = applyEvWithDailyLog(engine, evIndex, evAmt);
            gainText = "+" + applied + " " + evLabel(evIndex) + " EV";
        } else {
            itemKind = :rare_candy;
            title = "Rare Candy";
            var lv = engine.getLevel();
            if (lv < 100) {
                var nextLvExp = engine.getMinExpForLevel(lv + 1, engine.getExpGroup());
                var needed = nextLvExp - engine.getExp();
                if (needed > 0) {
                    engine.addExp(needed);
                }
                gainText = "Lv." + (lv + 1) + "!";
            } else {
                var maxFrGain = Math.round(15.0f * pickupMult).toNumber();
                engine.setFriendship(engine.getFriendship() + maxFrGain);
                gainText = "+" + maxFrGain + " FR";
            }
        }

        engine.incrementPickups();
        // NOTE: Application.Storage cannot serialize Symbols (keys or values), so the
        // persisted pickup event uses String keys and String values only.
        enqueuePickup({
            "type" => symbolName(category),
            "title" => title,
            "gainText" => gainText,
            "itemKind" => symbolName(itemKind),
            "evIndex" => evIndex
        });
    }

    private function evLabel(idx as Lang.Number) as Lang.String {
        var labels = ["HP", "ATK", "DEF", "SPA", "SPD", "SPE"];
        if (idx >= 0 && idx < 6) {
            return labels[idx];
        }
        return "EV";
    }

    //! Application.Storage rejects Symbols, so persisted data carries plain Strings.
    private function symbolName(sym as Lang.Symbol) as Lang.String {
        if (sym == :berry) { return "berry"; }
        if (sym == :vitamin) { return "vitamin"; }
        if (sym == :rare_candy) { return "rare_candy"; }
        if (sym == :oran) { return "oran"; }
        if (sym == :sitrus) { return "sitrus"; }
        if (sym == :happiness) { return "happiness"; }
        if (sym == :training) { return "training"; }
        return "oran";
    }

    private function enqueuePickup(evt as Lang.Dictionary) as Void {
        try {
            var queue = getPickupQueue();
            queue.add(evt);
            Storage.setValue(KEY_PICKUP_QUEUE, queue);
        } catch (ex) {
            // Never let a storage failure crash the watch face.
        }
    }

    private function getPickupQueue() as Lang.Array<Lang.Dictionary> {
        try {
            var val = Storage.getValue(KEY_PICKUP_QUEUE);
            if (val instanceof Lang.Array) {
                return val as Lang.Array<Lang.Dictionary>;
            }
        } catch (ex) {
        }
        return [] as Lang.Array<Lang.Dictionary>;
    }

    private function getTodayKey() as Lang.String {
        var info = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        return info.year.format("%04d") + "-" +
               info.month.format("%02d") + "-" +
               info.day.format("%02d");
    }

    private function resetForNewDay(todayKey as Lang.String) as Void {
        _lastDayKey = todayKey;
        _lastSteps = 0;
        _lastStep2k = 0;
        _lastCalories = 0;
        _lastFloors = 0;
        _lastModMin = 0;
        _lastVigMin = 0;
        _picked80 = false;
        _picked100 = false;
        _picked120 = false;
        _goal50Today = false;
        _hpDoneToday = false;
        _spdDoneToday = false;
        _frInteractedToday = false;
        _speStepEvToday = 0;
        _frStepsToday = 0;
        _dailyEvMap = [0, 0, 0, 0, 0, 0];
        _stepWindowStartTs = Time.now().value();
        _stepWindowStartSteps = 0;
    }

    private function loadState() as Void {
        try {
            var data = Storage.getValue(KEY_STATE);
            if (data instanceof Lang.Dictionary) {
                var d = data as Lang.Dictionary;
                if (d["dayKey"] instanceof Lang.String) { _lastDayKey = d["dayKey"] as Lang.String; }
                if (d["steps"] instanceof Lang.Number) { _lastSteps = d["steps"] as Lang.Number; }
                if (d["step2k"] instanceof Lang.Number) { _lastStep2k = d["step2k"] as Lang.Number; }
                if (d["calories"] instanceof Lang.Number) { _lastCalories = d["calories"] as Lang.Number; }
                if (d["floors"] instanceof Lang.Number) { _lastFloors = d["floors"] as Lang.Number; }
                if (d["modMin"] instanceof Lang.Number) { _lastModMin = d["modMin"] as Lang.Number; }
                if (d["vigMin"] instanceof Lang.Number) { _lastVigMin = d["vigMin"] as Lang.Number; }
                if (d["actTs"] instanceof Lang.Number) { _lastActivityTimestamp = d["actTs"] as Lang.Number; }
                if (d["p80"] instanceof Lang.Boolean) { _picked80 = d["p80"] as Lang.Boolean; }
                if (d["p100"] instanceof Lang.Boolean) { _picked100 = d["p100"] as Lang.Boolean; }
                if (d["p120"] instanceof Lang.Boolean) { _picked120 = d["p120"] as Lang.Boolean; }
                if (d["g50"] instanceof Lang.Boolean) { _goal50Today = d["g50"] as Lang.Boolean; }
                if (d["hpDone"] instanceof Lang.Boolean) { _hpDoneToday = d["hpDone"] as Lang.Boolean; }
                if (d["spdDone"] instanceof Lang.Boolean) { _spdDoneToday = d["spdDone"] as Lang.Boolean; }
                if (d["frInt"] instanceof Lang.Boolean) { _frInteractedToday = d["frInt"] as Lang.Boolean; }
                if (d["speStep"] instanceof Lang.Number) { _speStepEvToday = d["speStep"] as Lang.Number; }
                if (d["frStep"] instanceof Lang.Number) { _frStepsToday = d["frStep"] as Lang.Number; }
                if (d["healTs"] instanceof Lang.Number) { _lastHealTimestamp = d["healTs"] as Lang.Number; }
                if (d["stepTs"] instanceof Lang.Number) { _lastStepProgressTs = d["stepTs"] as Lang.Number; }
                if (d["swTs"] instanceof Lang.Number) { _stepWindowStartTs = d["swTs"] as Lang.Number; }
                if (d["swSteps"] instanceof Lang.Number) { _stepWindowStartSteps = d["swSteps"] as Lang.Number; }
                if (d["mileTs"] instanceof Lang.Number) { _lastMilestoneHappyTs = d["mileTs"] as Lang.Number; }
                if (d["evMap"] instanceof Lang.Array && (d["evMap"] as Lang.Array).size() == 6) {
                    _dailyEvMap = d["evMap"] as Lang.Array<Lang.Number>;
                }
            }
        } catch (ex) {
        }
    }

    private function saveState() as Void {
        try {
            var state = {
                "dayKey" => _lastDayKey,
                "steps" => _lastSteps,
                "step2k" => _lastStep2k,
                "calories" => _lastCalories,
                "floors" => _lastFloors,
                "modMin" => _lastModMin,
                "vigMin" => _lastVigMin,
                "actTs" => _lastActivityTimestamp,
                "p80" => _picked80,
                "p100" => _picked100,
                "p120" => _picked120,
                "g50" => _goal50Today,
                "hpDone" => _hpDoneToday,
                "spdDone" => _spdDoneToday,
                "frInt" => _frInteractedToday,
                "speStep" => _speStepEvToday,
                "frStep" => _frStepsToday,
                "healTs" => _lastHealTimestamp,
                "stepTs" => _lastStepProgressTs,
                "swTs" => _stepWindowStartTs,
                "swSteps" => _stepWindowStartSteps,
                "mileTs" => _lastMilestoneHappyTs,
                "evMap" => _dailyEvMap
            } as Application.PropertyValueType;
            Storage.setValue(KEY_STATE, state);
        } catch (ex) {
        }
    }
}
