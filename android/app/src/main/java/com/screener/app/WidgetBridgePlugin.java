package com.screener.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Pushes portfolio P&L data from the web app into SharedPreferences and refreshes
 * the home-screen widget(s).
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences.Editor e = ctx.getSharedPreferences(PnlWidgetProvider.PREFS, Context.MODE_PRIVATE).edit();
        putDouble(e, PnlWidgetProvider.K_VALUE, call.getDouble("value", 0.0));
        putDouble(e, PnlWidgetProvider.K_TODAY_PL, call.getDouble("todayPl", 0.0));
        putDouble(e, PnlWidgetProvider.K_TODAY_PCT, call.getDouble("todayPct", 0.0));
        putDouble(e, PnlWidgetProvider.K_TOTAL_PL, call.getDouble("totalPl", 0.0));
        putDouble(e, PnlWidgetProvider.K_TOTAL_PCT, call.getDouble("totalPct", 0.0));
        e.putString(PnlWidgetProvider.K_PORTFOLIO, call.getString("portfolio", ""));
        Double updatedAt = call.getDouble("updatedAt");
        e.putLong(PnlWidgetProvider.K_UPDATED_AT, updatedAt != null ? updatedAt.longValue() : System.currentTimeMillis());
        e.putBoolean(PnlWidgetProvider.K_HAS_DATA, true);
        e.apply();

        PnlWidgetProvider.updateAll(ctx);
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        Context ctx = getContext();
        ctx.getSharedPreferences(PnlWidgetProvider.PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        PnlWidgetProvider.updateAll(ctx);
        call.resolve();
    }

    private static void putDouble(SharedPreferences.Editor e, String key, Double v) {
        double d = v != null ? v : 0.0;
        e.putLong(key, Double.doubleToRawLongBits(d));
    }
}
