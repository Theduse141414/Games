package app.behalt.karteikarten;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;

/**
 * Tägliche Erinnerung. Die Seite hinterlegt bei jedem Verlassen, wie viele Karten an den nächsten
 * Tagen anstehen; der Wecker liest nur noch nach und meldet sich, wenn etwas zu tun ist.
 */
public class Reminder extends BroadcastReceiver {
    private static final String ALARM = "app.behalt.karteikarten.ERINNERN", CHANNEL = "erinnerung", STANDARD = "18:00";
    private static final int ID = 1;
    private static final int ROLLOVER = 4;   // Der Lerntag beginnt um 4 Uhr, wie in js/fsrs.js

    @Override
    public void onReceive(Context c, Intent i) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("an", false)) return;
        if (ALARM.equals(i.getAction())) notifyDue(c, due(p.getString("plan", "{}"), ZonedDateTime.now()));
        schedule(c);   // nach dem Wecken, nach einem Neustart und nach dem Umstellen der Uhr
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("erinnerung", Context.MODE_PRIVATE); }

    static String state(Context c) {
        SharedPreferences p = prefs(c);
        try {
            return new JSONObject().put("an", p.getBoolean("an", false) && allowed(c)).put("zeit", p.getString("zeit", STANDARD)).toString();
        } catch (JSONException e) { return "{\"an\":false,\"zeit\":\"" + STANDARD + "\"}"; }
    }

    static boolean allowed(Context c) { return c.getSystemService(NotificationManager.class).areNotificationsEnabled(); }

    static void set(Context c, boolean on, String time) {
        prefs(c).edit().putBoolean("an", on).putString("zeit", parse(time).toString()).apply();
        schedule(c);
    }

    static void plan(Context c, String json) { prefs(c).edit().putString("plan", json).apply(); }

    static void clear(Context c) { c.getSystemService(NotificationManager.class).cancel(ID); }

    private static LocalTime parse(String t) {
        try { return LocalTime.parse(t); } catch (DateTimeParseException | NullPointerException e) { return LocalTime.parse(STANDARD); }
    }

    static int due(String plan, ZonedDateTime now) {
        LocalDate day = now.minusHours(ROLLOVER).toLocalDate();
        try { return new JSONObject(plan).optInt(day.toString(), 0); } catch (JSONException e) { return 0; }
    }

    static ZonedDateTime next(LocalTime time, ZonedDateTime now) {
        ZonedDateTime t = now.toLocalDate().atTime(time).atZone(now.getZone());
        return t.isAfter(now) ? t : now.toLocalDate().plusDays(1).atTime(time).atZone(now.getZone());
    }

    private static void schedule(Context c) {
        SharedPreferences p = prefs(c);
        AlarmManager a = c.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, new Intent(c, Reminder.class).setAction(ALARM), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        a.cancel(pi);
        if (!p.getBoolean("an", false)) return;
        long at = next(parse(p.getString("zeit", STANDARD)), ZonedDateTime.now(ZoneId.systemDefault())).toInstant().toEpochMilli();
        // Ungenau reicht (ein paar Minuten Spielraum) und braucht keine Sonderberechtigung
        a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    private static void notifyDue(Context c, int n) {
        if (n <= 0 || !allowed(c)) return;
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(CHANNEL, c.getString(R.string.reminder), NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        m.notify(ID, new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(c.getColor(R.color.akzent))
            .setContentTitle(c.getResources().getQuantityString(R.plurals.due, n, n))
            .setContentText(c.getString(R.string.due_text))
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
            .build());
    }
}
