using Toybox.Application;
using Toybox.Background;
using Toybox.Communications;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.System;
using Toybox.WatchUi;

(:background)
class DayCareBgService extends System.ServiceDelegate {
    private var _pendingKey as Lang.String = "";

    function initialize() {
        ServiceDelegate.initialize();
    }

    function onTemporalEvent() as Void {
        var desiredKey = Application.Storage.getValue("desiredSpriteKey");
        var desiredUrl = Application.Storage.getValue("desiredSpriteUrl");
        var cachedKey = Application.Storage.getValue("cachedSpriteKey");

        if (!(desiredKey instanceof Lang.String) || desiredKey.length() == 0) {
            Background.exit(null);
            return;
        }
        if (!(desiredUrl instanceof Lang.String) || desiredUrl.length() == 0) {
            Background.exit(null);
            return;
        }
        if (cachedKey instanceof Lang.String && cachedKey.equals(desiredKey)) {
            Background.exit(null);
            return;
        }

        _pendingKey = desiredKey;
        var options = {
            :maxWidth => 192,
            :maxHeight => 192,
            :dithering => Communications.IMAGE_DITHERING_NONE
        };
        Communications.makeImageRequest(desiredUrl, null, options, method(:onImageReceived));
    }

    function onImageReceived(
        responseCode as Lang.Number,
        data as WatchUi.BitmapResource or Graphics.BitmapReference or Null
    ) as Void {
        if (responseCode == 200 && data != null) {
            try {
                Application.Storage.setValue("cachedSpriteKey", _pendingKey);
                Application.Storage.setValue("cachedSpriteBmp", data as Application.PropertyValueType);
                Background.exit(_pendingKey);
                return;
            } catch (ex) {
                System.println("DayCareBgService storage error: " + ex.getErrorMessage());
                Background.exit(null);
                return;
            }
        }
        System.println("DayCareBgService image failed: code=" + responseCode.toString());
        Background.exit(null);
    }
}
