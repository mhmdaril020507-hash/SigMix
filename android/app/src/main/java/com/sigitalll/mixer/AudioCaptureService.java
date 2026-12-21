package com.sigitalll.mixer;

import android.app.ForegroundServiceStartNotAllowedException;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class MediaCaptureService extends Service {

    private static final String TAG = "MediaCaptureService";
    public static final String ACTION_START = "com.sigitalll.mixer.action.START_MEDIA_CAPTURE";
    public static final String ACTION_STOP = "com.sigitalll.mixer.action.STOP_MEDIA_CAPTURE";
    public static final String ACTION_MEDIA_STOPPED = "com.sigitalll.mixer.action.MEDIA_CAPTURE_STOPPED";
    private static final String CHANNEL_ID = "MediaCaptureChannel_v2";
    private static final int NOTIFICATION_ID = 1;
    private static final int STOP_REQUEST_CODE = 101;
    private static final int CONTENT_REQUEST_CODE = 102;
    private static final long RETRY_DELAY_MS = 1500L;

    private final Handler retryHandler = new Handler(Looper.getMainLooper());
    private boolean isForegroundStarted = false;
    private boolean isStopping = false;

    private final Runnable retryStartRunnable = () -> {
        if (!isStopping && !isForegroundStarted) {
            startAsForeground(true);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        isStopping = false;
        createNotificationChannel();
        startAsForeground(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;

        if (ACTION_STOP.equals(action)) {
            isStopping = true;
            retryHandler.removeCallbacks(retryStartRunnable);
            stopForegroundService();
            notifyAppStopped();
            stopSelfResult(startId);
            return START_NOT_STICKY;
        }

        isStopping = false;
        createNotificationChannel();
        startAsForeground(true);
        return START_STICKY;
    }

    private Notification buildNotification() {
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent openAppIntent = new Intent(this, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPendingIntent = PendingIntent.getActivity(
            this,
            CONTENT_REQUEST_CODE,
            openAppIntent,
            pendingFlags
        );

        Intent stopIntent = new Intent(this, MediaCaptureService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPendingIntent = PendingIntent.getService(
            this,
            STOP_REQUEST_CODE,
            stopIntent,
            pendingFlags
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("SigMix")
            .setContentText("Audio browser aktif di mixer...")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(contentPendingIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPendingIntent);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE);
        }

        return builder.build();
    }

    private void startAsForeground(boolean allowRetry) {
        if (isStopping) return;

        Notification notification = buildNotification();

        if (isForegroundStarted) {
            NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.notify(NOTIFICATION_ID, notification);
            }
            return;
        }

        try {
            int foregroundType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                : 0;
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                foregroundType
            );
            isForegroundStarted = true;
            retryHandler.removeCallbacks(retryStartRunnable);
        } catch (Exception ex) {
            Log.e(TAG, "Gagal memulai foreground service media playback", ex);
            isForegroundStarted = false;

            boolean isStartNotAllowed = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                && ex instanceof ForegroundServiceStartNotAllowedException;

            if (allowRetry && (isStartNotAllowed || ex instanceof SecurityException)) {
                retryHandler.removeCallbacks(retryStartRunnable);
                retryHandler.postDelayed(retryStartRunnable, RETRY_DELAY_MS);
            } else {
                stopSelf();
            }
        }
    }

    private void notifyAppStopped() {
        try {
            Intent stoppedIntent = new Intent(ACTION_MEDIA_STOPPED);
            stoppedIntent.setPackage(getPackageName());
            sendBroadcast(stoppedIntent);
        } catch (Exception ignored) {}
    }

    private void stopForegroundService() {
        isForegroundStarted = false;
        retryHandler.removeCallbacks(retryStartRunnable);
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        } catch (Exception ignored) {}
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel serviceChannel = new NotificationChannel(
                CHANNEL_ID,
                "SigMix Media Service",
                NotificationManager.IMPORTANCE_LOW
            );
            serviceChannel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(serviceChannel);
            }
        }
    }

    @Override
    public void onDestroy() {
        isStopping = true;
        retryHandler.removeCallbacks(retryStartRunnable);
        stopForegroundService();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
