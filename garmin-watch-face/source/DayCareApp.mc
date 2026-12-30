using Toybox.Application;
using Toybox.Lang;
using Toybox.System;
using Toybox.WatchUi;

(:background)
class DayCareApp extends Application.AppBase {
    private var _view as DayCareWatchFaceView?;

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state as Lang.Dictionary?) as Void {
    }

    function onStop(state as Lang.Dictionary?) as Void {
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new DayCareWatchFaceView();
        _view = view;
        return [view, new DayCareWatchFaceDelegate(view)];
    }

    function getSettingsView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] or Null {
        return [new DayCareSettingsMenu(), new DayCareSettingsDelegate()];
    }

    function getServiceDelegate() as [System.ServiceDelegate] {
        return [new DayCareBgService()];
    }

    function onBackgroundData(data as Application.PersistableType) as Void {
        if (data instanceof Lang.String && data.length() > 0) {
            if (_view != null) {
                _view.onSpriteCacheUpdated();
            }
        }
        WatchUi.requestUpdate();
    }

    function onSettingsChanged() as Void {
        if (_view != null) {
            _view.onSettingsChanged();
        }
        WatchUi.requestUpdate();
    }
}
