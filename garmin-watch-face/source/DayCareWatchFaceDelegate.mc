import Toybox.Lang;
import Toybox.WatchUi;

//! Handles long-press (touch-and-hold) gestures on the watch face (API 4.2.0+).
//! Routes coordinates to DayCareWatchFaceView for center petting, X 4-quadrant menu,
//! sub-page dismissal, and QR export toggle.
class DayCareWatchFaceDelegate extends WatchUi.WatchFaceDelegate {
    private var _view as DayCareWatchFaceView;

    public function initialize(view as DayCareWatchFaceView) {
        WatchFaceDelegate.initialize();
        _view = view;
    }

    public function onPress(clickEvent as WatchUi.ClickEvent) as Lang.Boolean {
        var coords = clickEvent.getCoordinates();
        var handled = _view.onLongPress(coords[0], coords[1]);
        if (handled) {
            WatchUi.requestUpdate();
        }
        return handled;
    }
}
