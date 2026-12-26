name: Build SigMix Android APK

on:
  push:
    branches: ["main"]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Setup Java JDK 21
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Install Dependencies & Build Web Assets
        run: |
          npm ci --legacy-peer-deps || npm install --legacy-peer-deps
          npm run build
          rm -rf android
          npx cap add android

      - name: Setup Services, Layout & MainActivity
        run: |
          mkdir -p android/app/src/main/java/com/sigitalll/mixer
          mkdir -p android/app/src/main/res/layout
          mkdir -p android/app/src/main/res/drawable
          mkdir -p android/app/src/main/res/values

          cat << 'EOF' > android/app/src/main/res/drawable/bg_white_split_bar.xml
          <?xml version="1.0" encoding="utf-8"?>
          <shape xmlns:android="http://schemas.android.com/apk/res/android"
              android:shape="rectangle">
              <solid android:color="#e6edf3" />
              <corners android:radius="99dp" />
          </shape>
          EOF

          cat << 'EOF' > android/app/src/main/res/layout/activity_main.xml
          <?xml version="1.0" encoding="utf-8"?>
          <androidx.coordinatorlayout.widget.CoordinatorLayout
              xmlns:android="http://schemas.android.com/apk/res/android"
              xmlns:tools="http://schemas.android.com/tools"
              android:id="@+id/mainRoot"
              android:layout_width="match_parent"
              android:layout_height="match_parent"
              android:background="#0d0f12"
              tools:context=".MainActivity">

              <LinearLayout
                  android:id="@+id/mainContainer"
                  android:layout_width="match_parent"
                  android:layout_height="match_parent"
                  android:orientation="vertical"
                  android:background="#0d0f12">

                  <ProgressBar
                      android:id="@+id/pageProgressBar"
                      style="?android:attr/progressBarStyleHorizontal"
                      android:layout_width="match_parent"
                      android:layout_height="3dp"
                      android:max="100"
                      android:progress="0"
                      android:progressTint="#c7fa54"
                      android:progressBackgroundTint="#262b33"
                      android:visibility="gone" />

                  <!-- Panel browser di bagian atas -->
                  <LinearLayout
                      android:id="@+id/browserSplitContainer"
                      android:layout_width="match_parent"
                      android:layout_height="0dp"
                      android:layout_weight="0.48"
                      android:orientation="vertical"
                      android:background="#181c22"
                      android:visibility="visible">

                      <LinearLayout
                          android:id="@+id/browserToolbar"
                          android:layout_width="match_parent"
                          android:layout_height="44dp"
                          android:orientation="horizontal"
                          android:gravity="center_vertical"
                          android:paddingStart="6dp"
                          android:paddingEnd="6dp"
                          android:background="#1f242c">

                          <ImageButton
                              android:id="@+id/btnBrowserHome"
                              android:layout_width="36dp"
                              android:layout_height="36dp"
                              android:padding="6dp"
                              android:background="?android:attr/selectableItemBackgroundBorderless"
                              android:contentDescription="Beranda browser"
                              android:src="@android:drawable/ic_menu_compass" />

                          <ImageButton
                              android:id="@+id/btnBrowserBack"
                              android:layout_width="36dp"
                              android:layout_height="36dp"
                              android:padding="6dp"
                              android:background="?android:attr/selectableItemBackgroundBorderless"
                              android:contentDescription="Kembali ke halaman sebelumnya"
                              android:src="@android:drawable/ic_media_previous" />

                          <ImageButton
                              android:id="@+id/btnBrowserReload"
                              android:layout_width="36dp"
                              android:layout_height="36dp"
                              android:padding="6dp"
                              android:background="?android:attr/selectableItemBackgroundBorderless"
                              android:contentDescription="Muat ulang halaman"
                              android:src="@android:drawable/ic_popup_sync" />

                          <EditText
                              android:id="@+id/browserUrlInput"
                              android:layout_width="0dp"
                              android:layout_height="34dp"
                              android:layout_weight="1"
                              android:layout_marginStart="6dp"
                              android:layout_marginEnd="6dp"
                              android:paddingStart="10dp"
                              android:paddingEnd="10dp"
                              android:background="#14171c"
                              android:hint="Cari atau ketik URL..."
                              android:textColor="#f3f5f7"
                              android:textColorHint="#7e8794"
                              android:textSize="12sp"
                              android:fontFamily="monospace"
                              android:singleLine="true"
                              android:imeOptions="actionGo"
                              android:inputType="textUri"
                              android:autofillHints="none" />

                          <Button
                              android:id="@+id/btnDesktopMode"
                              android:layout_width="36dp"
                              android:layout_height="36dp"
                              android:background="@android:color/transparent"
                              android:minWidth="0dp"
                              android:minHeight="0dp"
                              android:padding="4dp"
                              android:text="PC"
                              android:textColor="#9aa0a6"
                              android:textSize="10sp" />

                          <Button
                              android:id="@+id/btnToggleSize"
                              android:layout_width="36dp"
                              android:layout_height="36dp"
                              android:background="@android:color/transparent"
                              android:minWidth="0dp"
                              android:minHeight="0dp"
                              android:padding="4dp"
                              android:text="⇅"
                              android:textColor="#c7fa54"
                              android:textSize="14sp" />

                          <ImageButton
                              android:id="@+id/btnBrowserClose"
                              android:layout_width="36dp"
                              android:layout_height="36dp"
                              android:padding="6dp"
                              android:background="?android:attr/selectableItemBackgroundBorderless"
                              android:contentDescription="Tutup panel browser"
                              android:src="@android:drawable/ic_menu_close_clear_cancel" />
                      </LinearLayout>

                      <WebView
                          android:id="@+id/browserWebView"
                          android:layout_width="match_parent"
                          android:layout_height="0dp"
                          android:layout_weight="1"
                          android:background="#0d0f12"
                          android:overScrollMode="never" />

                      <LinearLayout
                          android:id="@+id/browserVolumeRow"
                          android:layout_width="match_parent"
                          android:layout_height="wrap_content"
                          android:orientation="horizontal"
                          android:gravity="center_vertical"
                          android:paddingStart="10dp"
                          android:paddingEnd="10dp"
                          android:paddingTop="4dp"
                          android:paddingBottom="4dp"
                          android:background="#181b20">

                          <TextView
                              android:id="@+id/browserVolumeIcon"
                              android:layout_width="wrap_content"
                              android:layout_height="wrap_content"
                              android:layout_marginEnd="8dp"
                              android:text="♪ CH 3"
                              android:textColor="#c7fa54"
                              android:textSize="11sp" />

                          <SeekBar
                              android:id="@+id/browserVolumeBar"
                              android:layout_width="0dp"
                              android:layout_height="wrap_content"
                              android:layout_weight="1"
                              android:max="100"
                              android:progress="100" />

                          <TextView
                              android:id="@+id/browserVolumeLabel"
                              android:layout_width="wrap_content"
                              android:layout_height="wrap_content"
                              android:layout_marginStart="8dp"
                              android:fontFamily="monospace"
                              android:text="0.0 dB"
                              android:textColor="#d0d7de"
                              android:textSize="11sp" />
                      </LinearLayout>

                      <FrameLayout
                          android:id="@+id/splitDividerContainer"
                          android:layout_width="match_parent"
                          android:layout_height="22dp"
                          android:background="#181c22">

                          <View
                              android:id="@+id/splitDivider"
                              android:layout_width="match_parent"
                              android:layout_height="match_parent"
                              android:clickable="true"
                              android:focusable="true"
                              android:contentDescription="Geser batas tinggi panel browser"
                              android:background="@android:color/transparent" />

                          <View
                              android:id="@+id/splitPillHandle"
                              android:layout_width="96dp"
                              android:layout_height="4dp"
                              android:layout_gravity="center"
                              android:clickable="false"
                              android:focusable="false"
                              android:importantForAccessibility="no"
                              android:background="@drawable/bg_white_split_bar" />
                      </FrameLayout>
                  </LinearLayout>

                  <!-- Kontainer mixer di bagian bawah -->
                  <FrameLayout
                      android:id="@+id/mixerSlotContainer"
                      android:layout_width="match_parent"
                      android:layout_height="0dp"
                      android:layout_weight="0.52"
                      android:background="#0d0f12" />

                  <!-- Bar status paling bawah -->
                  <LinearLayout
                      android:id="@+id/bottomStatusBar"
                      android:layout_width="match_parent"
                      android:layout_height="wrap_content"
                      android:minHeight="28dp"
                      android:orientation="horizontal"
                      android:gravity="center_vertical"
                      android:paddingStart="12dp"
                      android:paddingEnd="12dp"
                      android:paddingTop="4dp"
                      android:paddingBottom="4dp"
                      android:background="#1a1d22">

                      <View
                          android:id="@+id/nativeAudioDot"
                          android:layout_width="8dp"
                          android:layout_height="8dp"
                          android:importantForAccessibility="no"
                          android:background="@drawable/bg_white_split_bar"
                          android:backgroundTint="#c7fa54" />

                      <TextView
                          android:id="@+id/nativeAudioStatusText"
                          android:layout_width="0dp"
                          android:layout_height="wrap_content"
                          android:layout_weight="1"
                          android:layout_marginStart="8dp"
                          android:layout_marginEnd="8dp"
                          android:ellipsize="end"
                          android:maxLines="1"
                          android:fontFamily="monospace"
                          android:text="MIXER SIAP · 48 kHz"
                          android:textColor="#aeb8c4"
                          android:textSize="10sp" />

                      <TextView
                          android:id="@+id/nativeLatencyText"
                          android:layout_width="wrap_content"
                          android:layout_height="wrap_content"
                          android:fontFamily="monospace"
                          android:text="LATENCY: -- ms"
                          android:textColor="#5bd6cf"
                          android:textSize="10sp" />
                  </LinearLayout>

              </LinearLayout>

          </androidx.coordinatorlayout.widget.CoordinatorLayout>
          EOF

          cat << 'EOF' > android/app/src/main/java/com/sigitalll/mixer/MediaCaptureService.java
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
                  if (intent != null && ACTION_STOP.equals(intent.getAction())) {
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
                  stopForegroundService();
                  super.onDestroy();
              }

              @Override
              public IBinder onBind(Intent intent) {
                  return null;
              }
          }
          EOF

          cat << 'EOF' > android/app/src/main/java/com/sigitalll/mixer/MainActivity.java
          package com.sigitalll.mixer;

          import android.Manifest;
          import android.annotation.SuppressLint;
          import android.content.BroadcastReceiver;
          import android.content.Context;
          import android.content.Intent;
          import android.content.IntentFilter;
          import android.content.SharedPreferences;
          import android.content.pm.PackageManager;
          import android.graphics.Color;
          import android.media.AudioAttributes;
          import android.media.AudioDeviceCallback;
          import android.media.AudioDeviceInfo;
          import android.media.AudioFocusRequest;
          import android.media.AudioManager;
          import android.os.Build;
          import android.os.Bundle;
          import android.os.Handler;
          import android.os.Looper;
          import android.util.Log;
          import android.view.MotionEvent;
          import android.view.View;
          import android.view.ViewGroup;
          import android.view.WindowManager;
          import android.view.inputmethod.EditorInfo;
          import android.webkit.JavascriptInterface;
          import android.webkit.PermissionRequest;
          import android.webkit.WebChromeClient;
          import android.webkit.WebResourceRequest;
          import android.webkit.WebSettings;
          import android.webkit.WebView;
          import android.webkit.WebViewClient;
          import android.widget.Button;
          import android.widget.EditText;
          import android.widget.FrameLayout;
          import android.widget.ImageButton;
          import android.widget.LinearLayout;
          import android.widget.ProgressBar;
          import android.widget.SeekBar;
          import android.widget.TextView;

          import androidx.activity.OnBackPressedCallback;
          import androidx.annotation.NonNull;
          import androidx.annotation.Nullable;
          import androidx.core.app.ActivityCompat;
          import androidx.core.content.ContextCompat;
          import androidx.core.graphics.Insets;
          import androidx.core.view.ViewCompat;
          import androidx.core.view.WindowInsetsCompat;

          import com.getcapacitor.Bridge;
          import com.getcapacitor.BridgeActivity;

          import org.json.JSONObject;

          import java.net.URLEncoder;
          import java.util.HashSet;
          import java.util.Locale;
          import java.util.Set;

          public class MainActivity extends BridgeActivity {

              private static final String TAG = "MixerAudio";
              private static final String PREFS_NAME = "sigitalll_native_prefs";
              private static final String KEY_CANCELED_USB = "canceled_usb_devices";
              private static final String DEFAULT_HOME_URL = "https://m.youtube.com";
              private static final int REQ_AUDIO_PERMISSION = 1001;
              private static final int REQ_NOTIF_PERMISSION = 1002;

              private FrameLayout mixerSlotContainer;
              private LinearLayout browserSplitContainer;
              private WebView browserWebView;
              private ProgressBar pageProgressBar;
              private EditText browserUrlInput;
              private Button btnDesktopMode;
              private Button btnToggleSize;
              private SeekBar browserVolumeBar;
              private TextView browserVolumeLabel;
              private View splitDivider;

              private boolean directUsbEnabled = true;
              private boolean mixerVisibleInWeb = true;
              private boolean browserVisible = true;
              private boolean desktopMode = false;
              private boolean keepBrowserMediaAlive = false;
              private float browserWeight = 0.48f;

              private String lastDetectedUsbKey = "";
              @Nullable
              private PermissionRequest pendingWebPermissionRequest;

              @Nullable
              private AudioManager audioManager;
              @Nullable
              private AudioFocusRequest audioFocusRequest;
              @Nullable
              private AudioDeviceCallback audioDeviceCallback;
              @Nullable
              private BroadcastReceiver mediaStoppedReceiver;
              private boolean mediaStoppedReceiverRegistered = false;

              private final Handler mainHandler = new Handler(Looper.getMainLooper());
              private final MixerBridge mixerBridge = new MixerBridge();

              private static final String BROWSER_PCM_HOOK_JS =
                  "(function(){" +
                  "if(window.__sigmixBrowserHookInstalled)return;window.__sigmixBrowserHookInstalled=true;" +
                  "const hookedMedia=new WeakSet();let tapCtx=null;" +
                  "function ensureTapCtx(){if(tapCtx&&tapCtx.state!=='closed')return tapCtx;" +
                  "const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;" +
                  "tapCtx=new AC();return tapCtx;}" +
                  "function attachMediaElement(el){" +
                  "if(!el||hookedMedia.has(el))return;hookedMedia.add(el);" +
                  "try{" +
                  "const ctx=ensureTapCtx();if(!ctx)return;" +
                  "if(ctx.state==='suspended'){ctx.resume().catch(()=>{});}" +
                  "const src=ctx.createMediaElementSource(el);" +
                  "const proc=ctx.createScriptProcessor(2048,2,2);" +
                  "const muteSink=ctx.createGain();muteSink.gain.value=0;" +
                  "proc.onaudioprocess=function(ev){" +
                  "if(el.paused)return;" +
                  "const ch0=ev.inputBuffer.getChannelData(0);" +
                  "const ch1=ev.inputBuffer.numberOfChannels>1?ev.inputBuffer.getChannelData(1):ch0;" +
                  "const len=ch0.length;const pcm=new Int16Array(len*2);" +
                  "for(let i=0;i<len;i++){" +
                  "const s0=Math.max(-1,Math.min(1,ch0[i]||0));" +
                  "const s1=Math.max(-1,Math.min(1,ch1[i]||0));" +
                  "pcm[i*2]=s0<0?s0*32768:s0*32767;" +
                  "pcm[i*2+1]=s1<0?s1*32768:s1*32767;}" +
                  "const bytes=new Uint8Array(pcm.buffer);let bin='';" +
                  "const step=0x8000;for(let j=0;j<bytes.length;j+=step){" +
                  "bin+=String.fromCharCode.apply(null,bytes.subarray(j,j+step));}" +
                  "if(window.SigMixBrowserBridge&&typeof window.SigMixBrowserBridge.onBrowserPcm==='function'){" +
                  "window.SigMixBrowserBridge.onBrowserPcm(btoa(bin),ctx.sampleRate,2);}" +
                  "};" +
                  "src.connect(proc);proc.connect(muteSink);muteSink.connect(ctx.destination);" +
                  "}catch(_){}" +
                  "}" +
                  "function scanAll(){document.querySelectorAll('audio,video').forEach(attachMediaElement);}" +
                  "const obs=new MutationObserver(()=>scanAll());" +
                  "if(document.documentElement){obs.observe(document.documentElement,{childList:true,subtree:true});}" +
                  "document.addEventListener('play',e=>{if(e.target)attachMediaElement(e.target);},true);" +
                  "setInterval(scanAll,1500);scanAll();" +
                  "})();";

              @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
              @Override
              protected void onCreate(Bundle savedInstanceState) {
                  super.onCreate(savedInstanceState);

                  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

                  setupAudioSystem();
                  setupBackNavigation();
                  registerMediaStoppedReceiver();
                  ensureNotificationPermissionIfNeeded();

                  try {
                      ContextCompat.startForegroundService(this, new Intent(this, MediaCaptureService.class));
                  } catch (Exception e) {
                      Log.e(TAG, "Gagal start MediaCaptureService", e);
                  }

                  try {
                      ViewGroup contentRoot = findViewById(android.R.id.content);
                      if (contentRoot == null || contentRoot.getChildCount() == 0) {
                          return;
                      }

                      View originalCapRoot = contentRoot.getChildAt(0);
                      ViewGroup oldParent = (ViewGroup) originalCapRoot.getParent();
                      if (oldParent != null) {
                          oldParent.removeView(originalCapRoot);
                      }

                      setContentView(R.layout.activity_main);

                      View rootView = findViewById(R.id.mainRoot);
                      if (rootView != null) {
                          ViewCompat.setOnApplyWindowInsetsListener(rootView, (v, insets) -> {
                              Insets systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
                              Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
                              int left = Math.max(systemBars.left, cutout.left);
                              int top = Math.max(systemBars.top, cutout.top);
                              int right = Math.max(systemBars.right, cutout.right);
                              int bottom = Math.max(systemBars.bottom, cutout.bottom);
                              v.setPadding(left, top, right, bottom);
                              return insets;
                          });
                      }

                      mixerSlotContainer = findViewById(R.id.mixerSlotContainer);
                      browserSplitContainer = findViewById(R.id.browserSplitContainer);
                      browserWebView = findViewById(R.id.browserWebView);
                      pageProgressBar = findViewById(R.id.pageProgressBar);
                      browserUrlInput = findViewById(R.id.browserUrlInput);
                      btnDesktopMode = findViewById(R.id.btnDesktopMode);
                      btnToggleSize = findViewById(R.id.btnToggleSize);
                      browserVolumeBar = findViewById(R.id.browserVolumeBar);
                      browserVolumeLabel = findViewById(R.id.browserVolumeLabel);
                      splitDivider = findViewById(R.id.splitDivider);

                      if (mixerSlotContainer != null) {
                          mixerSlotContainer.addView(originalCapRoot, new FrameLayout.LayoutParams(
                              ViewGroup.LayoutParams.MATCH_PARENT,
                              ViewGroup.LayoutParams.MATCH_PARENT
                          ));
                      }

                      setupBrowserViews();
                      applySplitWeights();

                      if (mixerSlotContainer != null) {
                          mixerSlotContainer.post(() -> {
                              if (isFinishing() || isDestroyed()) return;
                              try {
                                  if (browserWebView != null && browserWebView.getUrl() == null) {
                                      browserWebView.loadUrl(DEFAULT_HOME_URL);
                                  }
                                  Bridge capBridge = getBridge();
                                  WebView capWebView = capBridge != null ? capBridge.getWebView() : null;
                                  if (capWebView != null) {
                                      capWebView.setBackgroundColor(Color.TRANSPARENT);
                                      capWebView.addJavascriptInterface(mixerBridge, "AndroidBridge");
                                  }
                                  notifyNativeUsbDevicesChanged();
                              } catch (Exception e) {
                                  Log.e(TAG, "Gagal init WebView tertunda", e);
                              }
                          });
                      }
                  } catch (Exception e) {
                      Log.e(TAG, "Gagal inisialisasi MainActivity", e);
                  }
              }

              private void ensureNotificationPermissionIfNeeded() {
                  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                      if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                              != PackageManager.PERMISSION_GRANTED) {
                          ActivityCompat.requestPermissions(
                              this,
                              new String[]{Manifest.permission.POST_NOTIFICATIONS},
                              REQ_NOTIF_PERMISSION
                          );
                      }
                  }
              }

              private void registerMediaStoppedReceiver() {
                  if (mediaStoppedReceiverRegistered) return;
                  mediaStoppedReceiver = new BroadcastReceiver() {
                      @Override
                      public void onReceive(Context context, Intent intent) {
                          if (intent != null && MediaCaptureService.ACTION_MEDIA_STOPPED.equals(intent.getAction())) {
                              runOnUiThreadSafe(() -> {
                                  keepBrowserMediaAlive = false;
                                  mixerBridge.notifyBrowserMediaStopped();
                              });
                          }
                      }
                  };
                  IntentFilter filter = new IntentFilter(MediaCaptureService.ACTION_MEDIA_STOPPED);
                  ContextCompat.registerReceiver(this, mediaStoppedReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
                  mediaStoppedReceiverRegistered = true;
              }

              private void unregisterMediaStoppedReceiver() {
                  if (!mediaStoppedReceiverRegistered || mediaStoppedReceiver == null) return;
                  try {
                      unregisterReceiver(mediaStoppedReceiver);
                  } catch (IllegalArgumentException ignored) {}
                  mediaStoppedReceiver = null;
                  mediaStoppedReceiverRegistered = false;
              }

              @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
              private void setupBrowserViews() {
                  if (browserWebView != null) {
                      WebSettings ws = browserWebView.getSettings();
                      ws.setJavaScriptEnabled(true);
                      ws.setDomStorageEnabled(true);
                      ws.setMediaPlaybackRequiresUserGesture(false);
                      ws.setLoadWithOverviewMode(true);
                      ws.setUseWideViewPort(true);

                      browserWebView.addJavascriptInterface(new Object() {
                          @JavascriptInterface
                          public void onBrowserPcm(String base64Audio, int sampleRate, int channels) {
                              if (base64Audio == null || base64Audio.isEmpty()) return;
                              mixerBridge.forwardBrowserPcm(base64Audio, sampleRate, channels);
                          }
                      }, "SigMixBrowserBridge");

                      browserWebView.setWebViewClient(new WebViewClient() {
                          @Override
                          public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                              if (request == null || request.getUrl() == null) return false;
                              String scheme = request.getUrl().getScheme();
                              return !("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme));
                          }

                          @Override
                          public void onPageFinished(WebView view, String url) {
                              if (browserUrlInput != null && url != null && !browserUrlInput.hasFocus()) {
                                  browserUrlInput.setText(url);
                              }
                              if (view != null) {
                                  view.evaluateJavascript(BROWSER_PCM_HOOK_JS, null);
                              }
                          }
                      });

                      browserWebView.setWebChromeClient(new WebChromeClient() {
                          @Override
                          public void onProgressChanged(WebView view, int newProgress) {
                              if (pageProgressBar == null) return;
                              if (newProgress < 100) {
                                  pageProgressBar.setVisibility(View.VISIBLE);
                                  pageProgressBar.setProgress(newProgress);
                              } else {
                                  pageProgressBar.setProgress(100);
                                  pageProgressBar.setVisibility(View.GONE);
                              }
                              if (view != null && newProgress >= 35) {
                                  view.evaluateJavascript(BROWSER_PCM_HOOK_JS, null);
                              }
                          }

                          @Override
                          public void onPermissionRequest(final PermissionRequest request) {
                              if (request == null) return;
                              runOnUiThreadSafe(() -> {
                                  String[] requested = request.getResources();
                                  boolean needsAudio = false;
                                  if (requested != null) {
                                      for (String res : requested) {
                                          if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                                              needsAudio = true;
                                              break;
                                          }
                                      }
                                  }

                                  if (!needsAudio) {
                                      try {
                                          request.deny();
                                      } catch (Exception ignored) {}
                                      return;
                                  }

                                  if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                                          == PackageManager.PERMISSION_GRANTED) {
                                      try {
                                          request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                                      } catch (Exception ignored) {}
                                  } else {
                                      pendingWebPermissionRequest = request;
                                      ensureRecordAudioPermission();
                                  }
                              });
                          }
                      });
                  }

                  ImageButton btnHome = findViewById(R.id.btnBrowserHome);
                  ImageButton btnBack = findViewById(R.id.btnBrowserBack);
                  ImageButton btnReload = findViewById(R.id.btnBrowserReload);
                  ImageButton btnClose = findViewById(R.id.btnBrowserClose);

                  if (btnHome != null) {
                      btnHome.setOnClickListener(v -> {
                          if (browserWebView != null) browserWebView.loadUrl(DEFAULT_HOME_URL);
                      });
                  }

                  if (btnBack != null) {
                      btnBack.setOnClickListener(v -> {
                          if (browserWebView != null && browserWebView.canGoBack()) {
                              browserWebView.goBack();
                          }
                      });
                  }

                  if (btnReload != null) {
                      btnReload.setOnClickListener(v -> {
                          if (browserWebView != null) browserWebView.reload();
                      });
                  }

                  if (browserUrlInput != null) {
                      browserUrlInput.setOnEditorActionListener((v, actionId, event) -> {
                          if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                              navigateFromInput(browserUrlInput.getText().toString());
                              return true;
                          }
                          return false;
                      });
                  }

                  if (btnDesktopMode != null) {
                      btnDesktopMode.setOnClickListener(v -> {
                          desktopMode = !desktopMode;
                          if (browserWebView != null) {
                              WebSettings ws = browserWebView.getSettings();
                              String mobileUa = "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
                              String pcUa = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
                              ws.setUserAgentString(desktopMode ? pcUa : mobileUa);
                              ws.setUseWideViewPort(true);
                              browserWebView.reload();
                          }
                          btnDesktopMode.setTextColor(desktopMode ? Color.parseColor("#c7fa54") : Color.parseColor("#9aa0a6"));
                      });
                  }

                  if (btnToggleSize != null) {
                      btnToggleSize.setOnClickListener(v -> {
                          browserWeight = browserWeight < 0.65f ? 0.75f : 0.48f;
                          applySplitWeights();
                      });
                  }

                  if (btnClose != null) {
                      btnClose.setOnClickListener(v -> {
                          browserVisible = false;
                          mixerVisibleInWeb = true;
                          applySplitWeights();
                      });
                  }

                  if (splitDivider != null) {
                      splitDivider.setOnTouchListener(new View.OnTouchListener() {
                          private float lastY = 0f;
                          @Override
                          public boolean onTouch(View v, MotionEvent event) {
                              View parent = findViewById(R.id.mainContainer);
                              if (parent == null || parent.getHeight() <= 0) return false;
                              if (event.getAction() == MotionEvent.ACTION_DOWN) {
                                  lastY = event.getRawY();
                                  return true;
                              } else if (event.getAction() == MotionEvent.ACTION_MOVE) {
                                  float dy = event.getRawY() - lastY;
                                  lastY = event.getRawY();
                                  float deltaWeight = dy / (float) parent.getHeight();
                                  browserWeight = Math.max(0.22f, Math.min(0.85f, browserWeight + deltaWeight));
                                  applySplitWeights();
                                  return true;
                              }
                              return false;
                          }
                      });
                  }

                  if (browserVolumeBar != null) {
                      browserVolumeBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                          @Override
                          public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                              float vol = Math.max(0f, Math.min(1f, progress / 100f));
                              if (browserVolumeLabel != null) {
                                  if (vol <= 0.0001f) {
                                      browserVolumeLabel.setText("-∞ dB");
                                  } else {
                                      double db = 20.0 * Math.log10(vol);
                                      browserVolumeLabel.setText(String.format(Locale.US, "%.1f dB", db));
                                  }
                              }
                              evalMixerJs(
                                  "if(typeof window.syncChannel3FromBrowserVolume==='function'){window.syncChannel3FromBrowserVolume(" + vol + ");}" +
                                  "else if(typeof window.onNativeBrowserVolume==='function'){window.onNativeBrowserVolume(" + vol + ");}"
                              );
                          }

                          @Override
                          public void onStartTrackingTouch(SeekBar seekBar) {}

                          @Override
                          public void onStopTrackingTouch(SeekBar seekBar) {}
                      });
                  }
              }

              private void navigateFromInput(String raw) {
                  if (browserWebView == null || raw == null) return;
                  String trimmed = raw.trim();
                  if (trimmed.isEmpty()) return;
                  String target;
                  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                      target = trimmed;
                  } else if (trimmed.contains(".") && !trimmed.contains(" ")) {
                      target = "https://" + trimmed;
                  } else {
                      try {
                          target = "https://www.google.com/search?q=" + URLEncoder.encode(trimmed, "UTF-8");
                      } catch (Exception e) {
                          target = DEFAULT_HOME_URL;
                      }
                  }
                  browserWebView.loadUrl(target);
              }

              private void applySplitWeights() {
                  if (browserSplitContainer == null || mixerSlotContainer == null) return;

                  browserSplitContainer.setVisibility(browserVisible ? View.VISIBLE : View.GONE);

                  if (!browserVisible) {
                      mixerSlotContainer.setVisibility(View.VISIBLE);
                      LinearLayout.LayoutParams mParams = (LinearLayout.LayoutParams) mixerSlotContainer.getLayoutParams();
                      if (mParams != null) {
                          mParams.height = 0;
                          mParams.weight = 1f;
                          mixerSlotContainer.setLayoutParams(mParams);
                      }
                      return;
                  }

                  if (!mixerVisibleInWeb) {
                      mixerSlotContainer.setVisibility(View.GONE);
                      LinearLayout.LayoutParams bParams = (LinearLayout.LayoutParams) browserSplitContainer.getLayoutParams();
                      if (bParams != null) {
                          bParams.height = 0;
                          bParams.weight = 1f;
                          browserSplitContainer.setLayoutParams(bParams);
                      }
                      return;
                  }

                  mixerSlotContainer.setVisibility(View.VISIBLE);
                  LinearLayout.LayoutParams bParams = (LinearLayout.LayoutParams) browserSplitContainer.getLayoutParams();
                  LinearLayout.LayoutParams mParams = (LinearLayout.LayoutParams) mixerSlotContainer.getLayoutParams();
                  if (bParams != null) {
                      bParams.height = 0;
                      bParams.weight = browserWeight;
                      browserSplitContainer.setLayoutParams(bParams);
                  }
                  if (mParams != null) {
                      mParams.height = 0;
                      mParams.weight = Math.max(0.15f, 1f - browserWeight);
                      mixerSlotContainer.setLayoutParams(mParams);
                  }
              }

              private void runOnUiThreadSafe(@Nullable Runnable action) {
                  if (action == null || isFinishing() || isDestroyed()) return;
                  if (Looper.myLooper() == Looper.getMainLooper()) {
                      action.run();
                  } else {
                      runOnUiThread(() -> {
                          if (!isFinishing() && !isDestroyed()) {
                              action.run();
                          }
                      });
                  }
              }

              @Override
              public void onResume() {
                  super.onResume();
                  if (browserWebView != null) browserWebView.onResume();
                  applySplitWeights();
                  notifyNativeUsbDevicesChanged();
              }

              @Override
              public void onPause() {
                  super.onPause();
                  if (browserWebView != null && !keepBrowserMediaAlive) {
                      browserWebView.onPause();
                  }
                  if (keepBrowserMediaAlive) {
                      evalMixerJs("if(typeof window.refreshAudioOutputRoute==='function'){window.refreshAudioOutputRoute();}");
                  }
              }

              private SharedPreferences getNativePrefs() {
                  return getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
              }

              private Set<String> getCanceledUsbSet() {
                  Set<String> stored = getNativePrefs().getStringSet(KEY_CANCELED_USB, null);
                  return stored != null ? new HashSet<>(stored) : new HashSet<>();
              }

              private void markUsbDeviceCanceled(@Nullable String deviceKey) {
                  if (deviceKey == null || deviceKey.trim().isEmpty()) return;
                  Set<String> updated = getCanceledUsbSet();
                  updated.add(deviceKey.trim().toLowerCase(Locale.US));
                  getNativePrefs().edit().putStringSet(KEY_CANCELED_USB, updated).apply();
              }

              private void clearUsbDeviceCanceled(@Nullable String deviceKey) {
                  if (deviceKey == null || deviceKey.trim().isEmpty()) return;
                  Set<String> updated = getCanceledUsbSet();
                  if (updated.remove(deviceKey.trim().toLowerCase(Locale.US))) {
                      getNativePrefs().edit().putStringSet(KEY_CANCELED_USB, updated).apply();
                  }
              }

              private boolean isUsbDeviceCanceled(@Nullable String deviceKey) {
                  if (deviceKey == null || deviceKey.trim().isEmpty()) return false;
                  return getCanceledUsbSet().contains(deviceKey.trim().toLowerCase(Locale.US));
              }

              @SuppressWarnings("deprecation")
              private void setupAudioSystem() {
                  audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                  if (audioManager == null) return;

                  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                      AudioAttributes attrs = new AudioAttributes.Builder()
                              .setUsage(AudioAttributes.USAGE_MEDIA)
                              .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                              .build();
                      audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                              .setAudioAttributes(attrs)
                              .setAcceptsDelayedFocusGain(true)
                              .setWillPauseWhenDucked(false)
                              .setOnAudioFocusChangeListener(focusChange -> {
                                  if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
                                      evalMixerJs("if(typeof window.refreshAudioOutputRoute==='function'){window.refreshAudioOutputRoute();}");
                                  }
                              })
                              .build();
                      audioManager.requestAudioFocus(audioFocusRequest);
                  } else {
                      audioManager.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
                  }

                  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                      audioDeviceCallback = new AudioDeviceCallback() {
                          @Override
                          public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
                              notifyNativeUsbDevicesChanged();
                          }

                          @Override
                          public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
                              if (removedDevices != null) {
                                  for (AudioDeviceInfo dev : removedDevices) {
                                      int t = dev.getType();
                                      if (t == AudioDeviceInfo.TYPE_USB_DEVICE
                                              || t == AudioDeviceInfo.TYPE_USB_ACCESSORY
                                              || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && t == AudioDeviceInfo.TYPE_USB_HEADSET)) {
                                          clearUsbDeviceCanceled(buildUsbDeviceKey(dev));
                                      }
                                  }
                              }
                              notifyNativeUsbDevicesChanged();
                          }
                      };
                      audioManager.registerAudioDeviceCallback(audioDeviceCallback, mainHandler);
                  }
              }

              private String buildUsbDeviceKey(@Nullable AudioDeviceInfo dev) {
                  if (dev == null) return "";
                  CharSequence prod = dev.getProductName();
                  String name = prod != null ? prod.toString().trim() : "";
                  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                      String addr = dev.getAddress();
                      if (addr != null && !addr.trim().isEmpty()) {
                          return name + "#" + addr.trim();
                      }
                  }
                  return name.isEmpty() ? ("usb_id_" + dev.getId()) : name;
              }

              private int extractSampleRate(@Nullable AudioDeviceInfo dev) {
                  if (dev == null) return 48000;
                  int[] rates = dev.getSampleRates();
                  if (rates != null && rates.length > 0) {
                      return rates[rates.length - 1];
                  }
                  return 48000;
              }

              private void notifyNativeUsbDevicesChanged() {
                  if (audioManager == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;

                  AudioDeviceInfo[] inputs = audioManager.getDevices(AudioManager.GET_DEVICES_INPUTS);
                  AudioDeviceInfo[] outputs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);

                  String usbName = "";
                  String usbKey = "";
                  int sampleRate = 48000;
                  boolean hasUsb = false;
                  boolean hasWired = false;

                  for (AudioDeviceInfo dev : inputs) {
                      int type = dev.getType();
                      if (type == AudioDeviceInfo.TYPE_USB_DEVICE
                              || type == AudioDeviceInfo.TYPE_USB_ACCESSORY
                              || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_USB_HEADSET)) {
                          hasUsb = true;
                          usbName = dev.getProductName() != null ? dev.getProductName().toString() : "USB Audio Interface";
                          usbKey = buildUsbDeviceKey(dev);
                          sampleRate = extractSampleRate(dev);
                          break;
                      } else if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET) {
                          hasWired = true;
                      }
                  }

                  if (!hasUsb) {
                      for (AudioDeviceInfo dev : outputs) {
                          int type = dev.getType();
                          if (type == AudioDeviceInfo.TYPE_USB_DEVICE
                                  || type == AudioDeviceInfo.TYPE_USB_ACCESSORY
                                  || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_USB_HEADSET)) {
                              hasUsb = true;
                              usbName = dev.getProductName() != null ? dev.getProductName().toString() : "USB DAC / Interface";
                              usbKey = buildUsbDeviceKey(dev);
                              sampleRate = extractSampleRate(dev);
                              break;
                          } else if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES) {
                              hasWired = true;
                          }
                      }
                  }

                  if (hasUsb && !usbKey.isEmpty() && !usbKey.equals(lastDetectedUsbKey)) {
                      lastDetectedUsbKey = usbKey;
                  } else if (!hasUsb) {
                      lastDetectedUsbKey = "";
                  }

                  boolean canceledForDevice = hasUsb && isUsbDeviceCanceled(usbKey);

                  try {
                      JSONObject info = new JSONObject();
                      info.put("hasUsb", hasUsb);
                      info.put("hasWired", hasWired);
                      info.put("deviceName", usbName);
                      info.put("deviceKey", usbKey);
                      info.put("canceledByUser", canceledForDevice);
                      info.put("directUsbEnabled", directUsbEnabled);
                      info.put("sampleRate", sampleRate);

                      evalMixerJs(
                          "if(typeof window.refreshAudioOutputRoute==='function'){window.refreshAudioOutputRoute();}" +
                          "if(typeof window.onNativeUsbAudioChanged==='function'){window.onNativeUsbAudioChanged(" + info + ");}"
                      );
                  } catch (Exception e) {
                      Log.e(TAG, "Gagal kirim status perangkat USB", e);
                  }
              }

              private void setupBackNavigation() {
                  getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
                      @Override
                      public void handleOnBackPressed() {
                          if (browserVisible && browserWebView != null && browserWebView.canGoBack()) {
                              browserWebView.goBack();
                              return;
                          }
                          setEnabled(false);
                          getOnBackPressedDispatcher().onBackPressed();
                      }
                  });
              }

              private void ensureRecordAudioPermission() {
                  if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                          != PackageManager.PERMISSION_GRANTED) {
                      ActivityCompat.requestPermissions(
                          this,
                          new String[]{Manifest.permission.RECORD_AUDIO},
                          REQ_AUDIO_PERMISSION
                      );
                  }
              }

              @Override
              public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
                  super.onRequestPermissionsResult(requestCode, permissions, grantResults);
                  if (requestCode == REQ_AUDIO_PERMISSION) {
                      boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
                      if (!granted && !lastDetectedUsbKey.isEmpty()) {
                          markUsbDeviceCanceled(lastDetectedUsbKey);
                      }
                      if (pendingWebPermissionRequest != null) {
                          PermissionRequest req = pendingWebPermissionRequest;
                          pendingWebPermissionRequest = null;
                          try {
                              if (granted) {
                                  req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                              } else {
                                  req.deny();
                              }
                          } catch (Exception ignored) {}
                      }
                      if (granted) {
                          notifyNativeUsbDevicesChanged();
                      }
                  }
              }

              private void evalMixerJs(@Nullable String script) {
                  if (isFinishing() || isDestroyed() || script == null) return;
                  runOnUiThreadSafe(() -> {
                      Bridge capBridge = getBridge();
                      WebView mixerWebView = capBridge != null ? capBridge.getWebView() : null;
                      if (mixerWebView != null) {
                          mixerWebView.evaluateJavascript(script, null);
                      }
                  });
              }

              private final class MixerBridge {
                  @JavascriptInterface
                  public void setMixerVisible(boolean visible) {
                      runOnUiThreadSafe(() -> {
                          mixerVisibleInWeb = visible;
                          if (visible) {
                              browserVisible = true;
                          }
                          applySplitWeights();
                      });
                  }

                  @JavascriptInterface
                  public void openBrowser(String url) {
                      runOnUiThreadSafe(() -> {
                          browserVisible = true;
                          applySplitWeights();
                          if (browserWebView != null && url != null && !url.trim().isEmpty()) {
                              navigateFromInput(url);
                          }
                      });
                  }

                  @JavascriptInterface
                  public void closeBrowser() {
                      runOnUiThreadSafe(() -> {
                          browserVisible = false;
                          mixerVisibleInWeb = true;
                          applySplitWeights();
                      });
                  }

                  @JavascriptInterface
                  public void keepBrowserMediaAlive(boolean alive) {
                      runOnUiThreadSafe(() -> keepBrowserMediaAlive = alive);
                  }

                  @JavascriptInterface
                  public void requestMicPermission() {
                      runOnUiThreadSafe(MainActivity.this::ensureRecordAudioPermission);
                  }

                  @JavascriptInterface
                  public void reportMediaEvent(String type) {
                      final String safe = type == null ? "" : type.replaceAll("[^a-zA-Z0-9 _:-]", "");
                      evalMixerJs(
                          "var n=document.getElementById('youtubeNote');" +
                          "if(n){n.textContent='EVT: '+" + JSONObject.quote(safe) + "+' '+new Date().toLocaleTimeString();n.style.color='#ffb020';}"
                      );
                  }

                  @JavascriptInterface
                  public void recordUsbPermissionCanceled(String deviceKey) {
                      markUsbDeviceCanceled(deviceKey);
                  }

                  @JavascriptInterface
                  public void resetUsbPermissionCycle() {
                      runOnUiThreadSafe(() -> {
                          if (!lastDetectedUsbKey.isEmpty()) {
                              clearUsbDeviceCanceled(lastDetectedUsbKey);
                          }
                          notifyNativeUsbDevicesChanged();
                      });
                  }

                  @JavascriptInterface
                  public void setDirectUsbEnabled(boolean enabled) {
                      runOnUiThreadSafe(() -> {
                          boolean prev = directUsbEnabled;
                          directUsbEnabled = enabled;
                          if (prev && !enabled && !lastDetectedUsbKey.isEmpty()) {
                              markUsbDeviceCanceled(lastDetectedUsbKey);
                          } else if (!prev && enabled && !lastDetectedUsbKey.isEmpty()) {
                              clearUsbDeviceCanceled(lastDetectedUsbKey);
                          }
                          notifyNativeUsbDevicesChanged();
                      });
                  }

                  @JavascriptInterface
                  public void setAudioBufferConfig(String bufferSize, float transferMs, int queueCount, String bufferMode, String cpuPriority) {
                      try {
                          JSONObject cfg = new JSONObject();
                          cfg.put("bufferSize", bufferSize != null ? bufferSize : "auto");
                          cfg.put("transferMs", transferMs);
                          cfg.put("queueCount", queueCount);
                          cfg.put("bufferMode", bufferMode != null ? bufferMode : "fast");
                          cfg.put("cpuPriority", cpuPriority != null ? cpuPriority : "max");
                          evalMixerJs("if(typeof window.onNativeAudioBufferConfig==='function'){window.onNativeAudioBufferConfig(" + cfg + ");}");
                      } catch (Exception e) {
                          Log.e(TAG, "Gagal kirim konfigurasi buffer", e);
                      }
                  }

                  @JavascriptInterface
                  public void setAudioOutputPath(String outputPath) {
                      String safePath = (outputPath != null && !outputPath.trim().isEmpty()) ? outputPath.trim() : "media";
                      evalMixerJs("if(typeof window.onNativeOutputPathChanged==='function'){window.onNativeOutputPathChanged(" + JSONObject.quote(safePath) + ");}");
                  }

                  @JavascriptInterface
                  public void setBrowserVolume(float volume) {
                      final float safeVolume = Math.max(0f, Math.min(1f, volume));
                      runOnUiThreadSafe(() -> {
                          if (browserVolumeBar != null) {
                              int targetProgress = Math.round(safeVolume * 100f);
                              if (browserVolumeBar.getProgress() != targetProgress) {
                                  browserVolumeBar.setProgress(targetProgress);
                              }
                          }
                          evalMixerJs(
                              "if(typeof window.syncChannel3FromBrowserVolume==='function'){window.syncChannel3FromBrowserVolume(" + safeVolume + ");}" +
                              "else if(typeof window.onNativeBrowserVolume==='function'){window.onNativeBrowserVolume(" + safeVolume + ");}"
                          );
                      });
                  }

                  @JavascriptInterface
                  public void notifyBrowserMediaStopped() {
                      evalMixerJs(
                          "if(typeof window.softStopBrowserPcm==='function'){window.softStopBrowserPcm();}"
                      );
                  }

                  @JavascriptInterface
                  public void forwardBrowserPcm(String base64Audio, int sampleRate, int channels) {
                      if (base64Audio == null || base64Audio.isEmpty()) return;
                      final int safeRate = (sampleRate >= 8000 && sampleRate <= 192000) ? sampleRate : 48000;
                      final int safeChannels = (channels == 1) ? 1 : 2;
                      evalMixerJs(
                          "if(typeof window.pushBrowserPcm === 'function') { window.pushBrowserPcm(" +
                          JSONObject.quote(base64Audio) + ", " + safeRate + ", " + safeChannels + "); }"
                      );
                  }
              }

              @Override
              @SuppressWarnings("deprecation")
              public void onDestroy() {
                  unregisterMediaStoppedReceiver();
                  mainHandler.removeCallbacksAndMessages(null);
                  pendingWebPermissionRequest = null;

                  if (browserWebView != null) {
                      ViewGroup parent = (ViewGroup) browserWebView.getParent();
                      if (parent != null) {
                          parent.removeView(browserWebView);
                      }
                      browserWebView.stopLoading();
                      browserWebView.setWebViewClient(null);
                      browserWebView.setWebChromeClient(null);
                      browserWebView.removeJavascriptInterface("SigMixBrowserBridge");
                      browserWebView.destroy();
                      browserWebView = null;
                  }

                  if (audioManager != null) {
                      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && audioDeviceCallback != null) {
                          audioManager.unregisterAudioDeviceCallback(audioDeviceCallback);
                          audioDeviceCallback = null;
                      }
                      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                          audioManager.abandonAudioFocusRequest(audioFocusRequest);
                          audioFocusRequest = null;
                      } else {
                          audioManager.abandonAudioFocus(null);
                      }
                  }

                  if (!isChangingConfigurations() && !keepBrowserMediaAlive) {
                      try {
                          stopService(new Intent(this, MediaCaptureService.class));
                      } catch (Exception ignored) {}
                  }

                  super.onDestroy();
              }
          }
          EOF

          python3 - << 'PYEOF'
          import pathlib
          import re
          import xml.etree.ElementTree as ET

          strings_path = pathlib.Path("android/app/src/main/res/values/strings.xml")
          if strings_path.exists():
              s_txt = strings_path.read_text(encoding="utf-8")
              s_txt = re.sub(r'<string name="app_name">.*?</string>', '<string name="app_name">SigMix</string>', s_txt)
              s_txt = re.sub(r'<string name="title_activity_main">.*?</string>', '<string name="title_activity_main">SigMix</string>', s_txt)
              strings_path.write_text(s_txt, encoding="utf-8")

          manifest_path = pathlib.Path("android/app/src/main/AndroidManifest.xml")
          if not manifest_path.exists():
              raise FileNotFoundError("AndroidManifest.xml tidak ditemukan")

          android_ns = "http://schemas.android.com/apk/res/android"
          ET.register_namespace("android", android_ns)
          tree = ET.parse(manifest_path)
          root = tree.getroot()

          perms = [
              "android.permission.INTERNET",
              "android.permission.ACCESS_NETWORK_STATE",
              "android.permission.RECORD_AUDIO",
              "android.permission.MODIFY_AUDIO_SETTINGS",
              "android.permission.READ_MEDIA_AUDIO",
              "android.permission.WAKE_LOCK",
              "android.permission.FOREGROUND_SERVICE",
              "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
              "android.permission.POST_NOTIFICATIONS",
          ]

          existing_perms = {
              elem.get(f"{{{android_ns}}}name")
              for elem in root.findall("uses-permission")
              if elem.get(f"{{{android_ns}}}name")
          }

          insert_idx = 0
          for i, child in enumerate(list(root)):
              if child.tag == "application":
                  insert_idx = i
                  break

          for perm in perms:
              if perm not in existing_perms:
                  root.insert(insert_idx, ET.Element("uses-permission", {f"{{{android_ns}}}name": perm}))
                  insert_idx += 1

          if "android.permission.READ_EXTERNAL_STORAGE" not in existing_perms:
              root.insert(
                  insert_idx,
                  ET.Element(
                      "uses-permission",
                      {
                          f"{{{android_ns}}}name": "android.permission.READ_EXTERNAL_STORAGE",
                          f"{{{android_ns}}}maxSdkVersion": "32",
                      },
                  ),
              )

          app_elem = root.find("application")
          if app_elem is not None:
              app_attrs = {
                  "enableOnBackInvokedCallback": "true",
                  "usesCleartextTraffic": "true",
                  "hardwareAccelerated": "true",
                  "largeHeap": "true",
              }
              for attr, val in app_attrs.items():
                  q_attr = f"{{{android_ns}}}{attr}"
                  if app_elem.get(q_attr) is None:
                      app_elem.set(q_attr, val)

              has_service = any(
                  svc.get(f"{{{android_ns}}}name") == ".MediaCaptureService"
                  for svc in app_elem.findall("service")
              )
              if not has_service:
                  app_elem.append(
                      ET.Element(
                          "service",
                          {
                              f"{{{android_ns}}}name": ".MediaCaptureService",
                              f"{{{android_ns}}}foregroundServiceType": "mediaPlayback",
                              f"{{{android_ns}}}exported": "false",
                          },
                      )
                  )

          tree.write(manifest_path, encoding="utf-8", xml_declaration=True)
          PYEOF

      - name: Sync Capacitor Assets
        run: npx cap sync android

      - name: Setup Gradle Cache
        uses: actions/cache@v4
        with:
          path: |
            ~/.gradle/caches
            ~/.gradle/wrapper
          key: ${{ runner.os }}-gradle-${{ hashFiles('android/**/*.gradle*', 'android/gradle/wrapper/gradle-wrapper.properties') }}
          restore-keys: |
            ${{ runner.os }}-gradle-

      - name: Configure Maven Central Mirror Init Script
        run: |
          mkdir -p ~/.gradle/init.d
          cat << 'EOF' > ~/.gradle/init.d/maven-mirror.gradle
          allprojects {
              buildscript {
                  repositories {
                      all { ArtifactRepository repo ->
                          if (repo instanceof MavenArtifactRepository && repo.url.toString().startsWith("https://repo.maven.apache.org/maven2")) {
                              remove(repo)
                          }
                      }
                      maven {
                          url = uri("https://maven-central.storage-download.googleapis.com/maven2/")
                      }
                      mavenCentral()
                  }
              }
              repositories {
                  all { ArtifactRepository repo ->
                      if (repo instanceof MavenArtifactRepository && repo.url.toString().startsWith("https://repo.maven.apache.org/maven2")) {
                          remove(repo)
                      }
                  }
                  maven {
                      url = uri("https://maven-central.storage-download.googleapis.com/maven2/")
                  }
                  mavenCentral()
              }
          }
          EOF

      - name: Build Debug APK
        run: |
          cd android
          chmod +x gradlew
          ./gradlew assembleDebug

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: SigMix-Debug-APK
          path: android/app/build/outputs/apk/debug/app-debug.apk
