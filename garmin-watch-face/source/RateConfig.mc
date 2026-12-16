using Toybox.Application.Properties;
using Toybox.Lang;

module RateConfig {
    const BB_HEAL_DELTA_THRESHOLD = 1;
    const STRESS_HEAL_MAX = 25;

    const MIN_RATE_PERCENT = 25;
    const MAX_RATE_PERCENT = 500;
    const DEFAULT_RATE_PERCENT = 100;

    function getExpMultiplier() as Lang.Float {
        return getPercentMultiplier("expRatePercent", DEFAULT_RATE_PERCENT);
    }

    function getEvMultiplier() as Lang.Float {
        return getPercentMultiplier("evRatePercent", DEFAULT_RATE_PERCENT);
    }

    function getFriendshipMultiplier() as Lang.Float {
        return getPercentMultiplier("friendshipRatePercent", DEFAULT_RATE_PERCENT);
    }

    function getPickupMultiplier() as Lang.Float {
        return getPercentMultiplier("pickupRewardPercent", DEFAULT_RATE_PERCENT);
    }

    function shouldShowEvBadges() as Lang.Boolean {
        return getBooleanProp("showEvBadges", true);
    }

    function shouldShowMilestoneIcons() as Lang.Boolean {
        return getBooleanProp("showMilestoneIcons", true);
    }

    function getBundleBase64() as Lang.String {
        try {
            var val = Properties.getValue("pk3BundleBase64");
            if (val instanceof Lang.String) {
                return val;
            }
        } catch (ex) {
        }
        return "";
    }

    function isExportQrEnabled() as Lang.Boolean {
        return getBooleanProp("showExportQr", false);
    }

    function getSpriteBaseUrl() as Lang.String {
        try {
            var val = Properties.getValue("spriteBaseUrl");
            if (val instanceof Lang.String && val.length() > 0) {
                return val;
            }
        } catch (ex) {
        }
        return "https://huskyhsu.github.io/kanto/images/pmIcon192/";
    }

    function getPercentMultiplier(key as Lang.String, defaultPercent as Lang.Number) as Lang.Float {
        var percent = defaultPercent;
        try {
            var val = Properties.getValue(key);
            if (val instanceof Lang.Number) {
                percent = val;
            } else if (val instanceof Lang.Float || val instanceof Lang.Double) {
                percent = val.toNumber();
            }
        } catch (ex) {
        }
        if (percent < MIN_RATE_PERCENT) {
            percent = MIN_RATE_PERCENT;
        } else if (percent > MAX_RATE_PERCENT) {
            percent = MAX_RATE_PERCENT;
        }
        return percent.toFloat() / 100.0f;
    }

    function getBooleanProp(key as Lang.String, defaultVal as Lang.Boolean) as Lang.Boolean {
        try {
            var val = Properties.getValue(key);
            if (val instanceof Lang.Boolean) {
                return val;
            }
        } catch (ex) {
        }
        return defaultVal;
    }
}
