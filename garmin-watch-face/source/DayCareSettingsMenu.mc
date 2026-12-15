import Toybox.Application;
import Toybox.Application.Properties;
import Toybox.Lang;
import Toybox.WatchUi;

class DayCareSettingsMenu extends WatchUi.Menu2 {
    function initialize() {
        Menu2.initialize({:title => WatchUi.loadResource(Rez.Strings.AppName) as String});
        addItem(new WatchUi.ToggleMenuItem(
            WatchUi.loadResource(Rez.Strings.ShowExportQrTitle) as String,
            {:enabled => "ON", :disabled => "OFF"},
            :showExportQr,
            RateConfig.isExportQrEnabled(),
            null
        ));
    }
}

class DayCareSettingsDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :showExportQr && item instanceof WatchUi.ToggleMenuItem) {
            try {
                Properties.setValue("showExportQr", item.isEnabled());
            } catch (ex) {
            }
            Application.getApp().onSettingsChanged();
        }
    }

    function onBack() as Void {
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
    }
}
