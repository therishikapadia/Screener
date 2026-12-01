package com.screener.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Home-screen widget showing today's portfolio P&L. Data is pushed from the app via WidgetBridgePlugin. */
public class PnlWidgetProvider extends AppWidgetProvider {

    static final String PREFS = "screener_widget";
    static final String K_HAS_DATA = "hasData";
    static final String K_VALUE = "value";
    static final String K_TODAY_PL = "todayPl";
    static final String K_TODAY_PCT = "todayPct";
    static final String K_TOTAL_PL = "totalPl";
    static final String K_TOTAL_PCT = "totalPct";
    static final String K_PORTFOLIO = "portfolio";
    static final String K_UPDATED_AT = "updatedAt";

    private static final int COLOR_UP = Color.parseColor("#22C55E");
    private static final int COLOR_DOWN = Color.parseColor("#FB7185");
    private static final int COLOR_EMPTY = Color.parseColor("#FAFAFA");
    private static final Locale LOCALE_IN = new Locale("en", "IN");

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        render(context, manager, appWidgetIds);
    }

    /** Re-render every placed instance of this widget. */
    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PnlWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        render(context, manager, ids);
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews views = buildViews(context);
        for (int id : ids) {
            manager.updateAppWidget(id, views);
        }
    }

    private static RemoteViews buildViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_pnl);

        Intent launch = new Intent(context, MainActivity.class);
        launch.setAction(Intent.ACTION_MAIN);
        launch.addCategory(Intent.CATEGORY_LAUNCHER);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            context, 0, launch, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        views.setOnClickPendingIntent(R.id.widget_root, pi);

        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean(K_HAS_DATA, false)) {
            views.setTextViewText(R.id.widget_amount, context.getString(R.string.widget_pnl_empty));
            views.setTextColor(R.id.widget_amount, COLOR_EMPTY);
            views.setFloat(R.id.widget_amount, "setTextSize", 16f);
            views.setViewVisibility(R.id.widget_pct, View.GONE);
            views.setViewVisibility(R.id.widget_value, View.GONE);
            views.setViewVisibility(R.id.widget_updated, View.GONE);
            return views;
        }

        double value = getDouble(p, K_VALUE);
        double todayPl = getDouble(p, K_TODAY_PL);
        double todayPct = getDouble(p, K_TODAY_PCT);
        String portfolio = p.getString(K_PORTFOLIO, "");
        long updatedAt = p.getLong(K_UPDATED_AT, 0L);

        int color = todayPl >= 0 ? COLOR_UP : COLOR_DOWN;
        String sign = todayPl >= 0 ? "+" : "−";

        views.setTextViewText(R.id.widget_amount, sign + "₹" + formatInr(Math.abs(todayPl)));
        views.setTextColor(R.id.widget_amount, color);
        views.setFloat(R.id.widget_amount, "setTextSize", 26f);

        String pctSign = todayPct >= 0 ? "+" : "−";
        views.setTextViewText(R.id.widget_pct, "(" + pctSign + String.format(Locale.US, "%.2f", Math.abs(todayPct)) + "%)");
        views.setTextColor(R.id.widget_pct, color);
        views.setViewVisibility(R.id.widget_pct, View.VISIBLE);

        String valueLine = "Value ₹" + formatInr(value);
        if (portfolio != null && !portfolio.isEmpty()) valueLine += " · " + portfolio;
        views.setTextViewText(R.id.widget_value, valueLine);
        views.setViewVisibility(R.id.widget_value, View.VISIBLE);

        if (updatedAt > 0) {
            String time = new SimpleDateFormat("h:mm a", LOCALE_IN).format(new Date(updatedAt)).toLowerCase(LOCALE_IN);
            views.setTextViewText(R.id.widget_updated, "Updated " + time);
            views.setViewVisibility(R.id.widget_updated, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.widget_updated, View.GONE);
        }
        return views;
    }

    private static String formatInr(double amount) {
        NumberFormat nf = NumberFormat.getNumberInstance(LOCALE_IN);
        nf.setMaximumFractionDigits(0);
        nf.setMinimumFractionDigits(0);
        nf.setGroupingUsed(true);
        return nf.format(Math.round(amount));
    }

    private static double getDouble(SharedPreferences p, String key) {
        return Double.longBitsToDouble(p.getLong(key, Double.doubleToRawLongBits(0.0)));
    }
}
