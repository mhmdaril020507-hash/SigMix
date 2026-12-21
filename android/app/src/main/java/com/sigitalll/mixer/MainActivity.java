package com.sigitalll.mixer;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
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
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLEncoder;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "MixerAudio";
    private static final String PREFS_NAME = "sigitalll_native_prefs";
    private static final String KEY_CANCELED_USB = "canceled_usb_devices";
    private static final float DEFAULT_BROWSER_WEIGHT = 0.42f;
    private static final int REQ_AUDIO_PERMISSION = 1001;

    private static final String UA_MOBILE =
            "Mozilla/5.0 (Linux; Android 16; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    private static final String UA_DESKTOP =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private WebView browserWebView;
    private ScrollView browserHomeView;
    private LinearLayout browserPanel;
    private View splitDivider;
    private View splitDividerContainer;
    private FrameLayout mainWebViewContainer;
    private EditText urlInput;
    private ProgressBar pageProgressBar;
    private Button btnDesktopMode;

    private ActivityResultLauncher<String[]> audioFilePickerLauncher;

    private boolean isExpanded = false;
    private boolean isDesktopMode = false;
    private boolean pcmBridgeActive = false;
    private boolean directUsbEnabled = true;
    private boolean mixerVisibleInWeb = true;

    private float currentBrowserVolume = 1.0f;
    private float defaultSplitWeight = DEFAULT_BROWSER_WEIGHT;
    private float currentBrowserWeight = DEFAULT_BROWSER_WEIGHT;
    private String preferredHomeUrl = "home";
    private String lastDetectedUsbKey = "";
    private PermissionRequest pendingWebPermissionRequest;

    private float lastSplitRawY = 0f;
    private long lastDividerTapTime = 0L;

    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private AudioDeviceCallback audioDeviceCallback;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final MixerBridge mixerBridge = new MixerBridge();

    @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        audioFilePickerLauncher = registerForActivityResult(
                new ActivityResultContracts.OpenDocument(),
                this::handlePickedAudioUri
        );

        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        setupAudioSystem();
        setupBackNavigation();
        cleanupOldCachedAudio();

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
            contentRoot.removeView(originalCapRoot);

            LinearLayout splitRoot = new LinearLayout(this);
            splitRoot.setOrientation(LinearLayout.VERTICAL);
            splitRoot.setBackgroundColor(Color.parseColor("#0c0e11"));

            browserPanel = buildBrowserPanel();
            browserPanel.setVisibility(View.VISIBLE);
            splitRoot.addView(browserPanel, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    0,
                    defaultSplitWeight
            ));

            splitDividerContainer = buildSplitDividerBar();
            splitDividerContainer.setVisibility(View.VISIBLE);
            splitRoot.addView(splitDividerContainer, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    dp(10)
            ));

            mainWebViewContainer = new FrameLayout(this);
            mainWebViewContainer.setBackgroundColor(Color.TRANSPARENT);
            mainWebViewContainer.addView(originalCapRoot, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
            ));
            splitRoot.addView(mainWebViewContainer, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    0,
                    1f - defaultSplitWeight
            ));

            contentRoot.addView(splitRoot, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
            ));

            setupSplitDivider();

            splitRoot.post(() -> {
                if (isFinishing() || isDestroyed()) return;
                try {
                    WebView capWebView = this.bridge != null ? this.bridge.getWebView() : null;
                    if (capWebView != null) {
                        capWebView.addJavascriptInterface(mixerBridge, "AndroidBridge");
                    }
                    initBrowserWebView();
                    showBrowserHomeView();
                    notifyNativeUsbDevicesChanged();
                } catch (Exception e) {
                    Log.e(TAG, "Gagal init WebView tertunda", e);
                }
            });
        } catch (Exception e) {
            Log.e(TAG, "Gagal inisialisasi MainActivity", e);
        }
    }

    private void runOnUiThreadSafe(Runnable action) {
        if (action == null || isFinishing() || isDestroyed()) return;
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed()) {
                action.run();
            }
        });
    }

    private void cleanupOldCachedAudio() {
        try {
            File cacheDir = new File(getCacheDir(), "picked_audio");
            if (!cacheDir.exists() || !cacheDir.isDirectory()) return;
            File[] files = cacheDir.listFiles();
            if (files == null) return;
            for (File f : files) {
                if (f.isFile() && System.currentTimeMillis() - f.lastModified() > 86_400_000L) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void handlePickedAudioUri(Uri uri) {
        if (uri == null || browserWebView == null) return;
        try {
            getContentResolver().takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
            );
        } catch (Exception ignored) {
        }

        resetBrowserAudioBridge();
        String displayName = resolveAudioDisplayName(uri);
        final String safeTitle = escapeHtml(displayName != null ? displayName : "File Audio");
        if (urlInput != null) {
            urlInput.setText(displayName != null ? displayName : uri.toString());
        }

        new Thread(() -> {
            File cachedFile = copyUriToAudioCache(uri, displayName);
            String mediaSrc = cachedFile != null ? Uri.fromFile(cachedFile).toString() : uri.toString();
            String safeSrc = escapeHtml(mediaSrc);

            final String playerHtml =
                    "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>" +
                    "<style>body{margin:0;background:#1a1c20;color:#e8eaed;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;padding:16px;box-sizing:border-box;text-align:center}" +
                    ".title{font-size:14px;font-weight:600;margin-bottom:12px;color:#c7fa54;word-break:break-word}" +
                    "audio{width:100%;max-width:440px}</style></head><body>" +
                    "<div class='title'>" + safeTitle + "</div>" +
                    "<audio id='localAudioPlayer' controls autoplay src=\"" + safeSrc + "\"></audio>" +
                    "</body></html>";

            runOnUiThreadSafe(() -> {
                if (browserWebView != null) {
                    showBrowserWebView();
                    browserWebView.loadDataWithBaseURL("https://home.local", playerHtml, "text/html", "UTF-8", null);
                }
            });
        }, "MixerAudioCacheCopy").start();
    }

    private String resolveAudioDisplayName(Uri uri) {
        if (uri == null) return null;
        try (Cursor cursor = getContentResolver().query(
                uri,
                new String[]{OpenableColumns.DISPLAY_NAME},
                null,
                null,
                null
        )) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    return cursor.getString(idx);
                }
            }
        } catch (Exception ignored) {
        }
        return uri.getLastPathSegment();
    }

    private File copyUriToAudioCache(Uri uri, String displayName) {
        if (uri == null) return null;
        try {
            File cacheDir = new File(getCacheDir(), "picked_audio");
            if (!cacheDir.exists() && !cacheDir.mkdirs()) {
                return null;
            }
            String cleanName = (displayName != null ? displayName : "audio_track")
                    .replaceAll("[^a-zA-Z0-9._-]", "_");
            File target = new File(cacheDir, cleanName);
            try (InputStream in = getContentResolver().openInputStream(uri);
                 OutputStream out = new FileOutputStream(target)) {
                if (in == null) return null;
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                }
                out.flush();
            }
            return target;
        } catch (Exception e) {
            Log.e(TAG, "Gagal menyalin audio ke cache", e);
            return null;
        }
    }

    private String escapeHtml(String raw) {
        if (raw == null) return "";
        return raw.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    private View buildSplitDividerBar() {
        FrameLayout container = new FrameLayout(this);
        container.setBackgroundColor(Color.parseColor("#0d0f12"));

        splitDivider = new View(this);
        splitDivider.setClickable(true);
        splitDivider.setFocusable(true);
        splitDivider.setBackgroundColor(Color.TRANSPARENT);
        container.addView(splitDivider, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        View pillHandle = new View(this);
        pillHandle.setClickable(false);
        pillHandle.setFocusable(false);
        GradientDrawable lineDrawable = new GradientDrawable();
        lineDrawable.setShape(GradientDrawable.RECTANGLE);
        lineDrawable.setColor(Color.parseColor("#4a4f58"));
        lineDrawable.setCornerRadius(dp(2));
        pillHandle.setBackground(lineDrawable);

        FrameLayout.LayoutParams pillParams = new FrameLayout.LayoutParams(dp(96), dp(2));
        pillParams.gravity = Gravity.CENTER;
        container.addView(pillHandle, pillParams);

        return container;
    }

    @Override
    public void onResume() {
        super.onResume();
        if (browserWebView != null) {
            browserWebView.onResume();
            browserWebView.resumeTimers();
            injectBrowserAudioHook(browserWebView);
        }
        notifyNativeUsbDevicesChanged();
    }

    @Override
    public void onPause() {
        super.onPause();
        if (browserWebView != null) {
            browserWebView.resumeTimers();
            browserWebView.evaluateJavascript(
                    "if(window.__sigitalllCtx&&window.__sigitalllCtx.state==='suspended'){window.__sigitalllCtx.resume().catch(function(){});}",
                    null
            );
        }
        evalMixerJs("if(typeof window.refreshAudioOutputRoute==='function'){window.refreshAudioOutputRoute();}");
    }

    private SharedPreferences getNativePrefs() {
        return getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private Set<String> getCanceledUsbSet() {
        Set<String> stored = getNativePrefs().getStringSet(KEY_CANCELED_USB, null);
        return stored != null ? new HashSet<>(stored) : new HashSet<>();
    }

    private void markUsbDeviceCanceled(String deviceKey) {
        if (deviceKey == null || deviceKey.trim().isEmpty()) return;
        Set<String> updated = getCanceledUsbSet();
        updated.add(deviceKey.trim().toLowerCase(Locale.US));
        getNativePrefs().edit().putStringSet(KEY_CANCELED_USB, updated).apply();
    }

    private void clearUsbDeviceCanceled(String deviceKey) {
        if (deviceKey == null || deviceKey.trim().isEmpty()) return;
        Set<String> updated = getCanceledUsbSet();
        if (updated.remove(deviceKey.trim().toLowerCase(Locale.US))) {
            getNativePrefs().edit().putStringSet(KEY_CANCELED_USB, updated).apply();
        }
    }

    private boolean isUsbDeviceCanceled(String deviceKey) {
        if (deviceKey == null || deviceKey.trim().isEmpty()) return false;
        return getCanceledUsbSet().contains(deviceKey.trim().toLowerCase(Locale.US));
    }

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

    private String buildUsbDeviceKey(AudioDeviceInfo dev) {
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

    private int extractSampleRate(AudioDeviceInfo dev) {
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
                    "if(typeof window.onNativeUsbAudioChanged==='function'){window.onNativeUsbAudioChanged(" + info.toString() + ");}"
            );
        } catch (Exception e) {
            Log.e(TAG, "Gagal kirim status perangkat USB", e);
        }
    }

    private void setupBackNavigation() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (browserPanel != null && browserPanel.getVisibility() == View.VISIBLE) {
                    if (browserWebView != null && browserWebView.getVisibility() == View.VISIBLE && browserWebView.canGoBack()) {
                        browserWebView.goBack();
                        return;
                    }
                    if (browserWebView != null && browserWebView.getVisibility() == View.VISIBLE) {
                        showBrowserHomeView();
                        return;
                    }
                }
                setEnabled(false);
                finish();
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
                        req.grant(req.getResources());
                    } else {
                        req.deny();
                    }
                } catch (Exception ignored) {
                }
            }
            if (granted) {
                notifyNativeUsbDevicesChanged();
            }
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable makePillDrawable(int bgColor, int strokeColor, float radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.RECTANGLE);
        d.setColor(bgColor);
        d.setCornerRadius(dp((int) radiusDp));
        if (strokeColor != Color.TRANSPARENT) {
            d.setStroke(dp(1), strokeColor);
        }
        return d;
    }

    private LinearLayout buildBrowserPanel() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackgroundColor(Color.parseColor("#181a1e"));
        panel.setPadding(0, dp(24), 0, 0);

        // Top toolbar
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setBackgroundColor(Color.parseColor("#141619"));
        toolbar.setPadding(dp(4), 0, dp(4), 0);

        Button btnBack = makeNavButton("‹", 18f);
        Button btnForward = makeNavButton("›", 18f);
        Button btnReload = makeNavButton("↻", 15f);
        Button btnHome = makeNavButton("⌂", 15f);

        Button btnPickFile = makeNavButton("File", 10f);
        btnPickFile.setTextColor(Color.parseColor("#c7fa54"));

        urlInput = new EditText(this);
        urlInput.setHint("Cari atau ketik alamat...");
        urlInput.setHintTextColor(Color.parseColor("#8b9098"));
        urlInput.setTextColor(Color.WHITE);
        urlInput.setTextSize(12f);
        urlInput.setSingleLine(true);
        urlInput.setImeOptions(EditorInfo.IME_ACTION_GO);
        urlInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlInput.setBackground(makePillDrawable(Color.parseColor("#24272c"), Color.parseColor("#353941"), 16f));
        urlInput.setPadding(dp(10), 0, dp(10), 0);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            urlInput.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        }

        btnDesktopMode = makeNavButton("PC", 10f);
        btnDesktopMode.setTextColor(Color.parseColor("#9aa0a6"));

        Button btnToggleSize = makeNavButton("⇅", 14f);
        btnToggleSize.setTextColor(Color.parseColor("#c7fa54"));

        Button btnCloseBrowser = makeNavButton("✕", 14f);
        btnCloseBrowser.setTextColor(Color.parseColor("#9aa0a6"));

        toolbar.addView(btnBack, new LinearLayout.LayoutParams(dp(28), dp(32)));
        toolbar.addView(btnForward, new LinearLayout.LayoutParams(dp(28), dp(32)));
        toolbar.addView(btnReload, new LinearLayout.LayoutParams(dp(28), dp(32)));
        toolbar.addView(btnHome, new LinearLayout.LayoutParams(dp(28), dp(32)));
        toolbar.addView(btnPickFile, new LinearLayout.LayoutParams(dp(34), dp(32)));

        LinearLayout.LayoutParams urlParams = new LinearLayout.LayoutParams(0, dp(30), 1f);
        urlParams.setMargins(dp(4), 0, dp(4), 0);
        toolbar.addView(urlInput, urlParams);

        toolbar.addView(btnDesktopMode, new LinearLayout.LayoutParams(dp(28), dp(32)));
        toolbar.addView(btnToggleSize, new LinearLayout.LayoutParams(dp(28), dp(32)));
        toolbar.addView(btnCloseBrowser, new LinearLayout.LayoutParams(dp(28), dp(32)));

        panel.addView(toolbar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(40)
        ));

        pageProgressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        pageProgressBar.setMax(100);
        pageProgressBar.setVisibility(View.GONE);
        panel.addView(pageProgressBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(2)
        ));

        FrameLayout contentStage = new FrameLayout(this);
        contentStage.setBackgroundColor(Color.parseColor("#181a1e"));

        browserHomeView = buildBrowserHomeView();
        contentStage.addView(browserHomeView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        browserWebView = new WebView(this);
        browserWebView.setBackgroundColor(Color.parseColor("#181a1e"));
        browserWebView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        browserWebView.setVisibility(View.GONE);
        contentStage.addView(browserWebView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        panel.addView(contentStage, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
        ));

        btnBack.setOnClickListener(v -> {
            if (browserWebView != null && browserWebView.getVisibility() == View.VISIBLE && browserWebView.canGoBack()) {
                browserWebView.goBack();
            } else {
                showBrowserHomeView();
            }
        });
        btnForward.setOnClickListener(v -> {
            if (browserWebView != null && browserWebView.canGoForward()) {
                showBrowserWebView();
                browserWebView.goForward();
            }
        });
        btnReload.setOnClickListener(v -> {
            if (browserWebView != null && browserWebView.getVisibility() == View.VISIBLE) {
                browserWebView.reload();
            } else {
                showBrowserHomeView();
            }
        });
        btnHome.setOnClickListener(v -> loadHomePage());

        btnPickFile.setOnClickListener(v -> {
            setBrowserPanelVisible(true);
            if (audioFilePickerLauncher != null) {
                audioFilePickerLauncher.launch(new String[]{"audio/*"});
            }
        });

        btnDesktopMode.setOnClickListener(v -> {
            isDesktopMode = !isDesktopMode;
            btnDesktopMode.setTextColor(Color.parseColor(isDesktopMode ? "#c7fa54" : "#9aa0a6"));
            if (browserWebView != null) {
                WebSettings ws = browserWebView.getSettings();
                ws.setUserAgentString(isDesktopMode ? UA_DESKTOP : UA_MOBILE);
                ws.setUseWideViewPort(isDesktopMode);
                ws.setLoadWithOverviewMode(isDesktopMode);
                if (browserWebView.getVisibility() == View.VISIBLE) {
                    browserWebView.reload();
                }
            }
        });

        btnToggleSize.setOnClickListener(v -> {
            isExpanded = !isExpanded;
            applySplitWeights(isExpanded ? 0.72f : defaultSplitWeight);
        });
        btnCloseBrowser.setOnClickListener(v -> setBrowserPanelVisible(false));

        urlInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO
                    || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                navigateUrl(urlInput.getText().toString().trim());
                return true;
            }
            return false;
        });

        return panel;
    }

    private ScrollView buildBrowserHomeView() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(Color.parseColor("#181a1e"));

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setGravity(Gravity.CENTER_HORIZONTAL);
        container.setPadding(dp(14), dp(10), dp(14), dp(12));

        TextView heading = new TextView(this);
        heading.setText("Cari atau ketik alamat");
        heading.setTextColor(Color.parseColor("#e6e8ec"));
        heading.setTextSize(12f);
        heading.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams hParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        hParams.bottomMargin = dp(8);
        container.addView(heading, hParams);

        LinearLayout searchRow = new LinearLayout(this);
        searchRow.setOrientation(LinearLayout.HORIZONTAL);
        searchRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams sRowParams = new LinearLayout.LayoutParams(
                dp(340),
                dp(34)
        );
        sRowParams.width = ViewGroup.LayoutParams.MATCH_PARENT;
        sRowParams.bottomMargin = dp(10);

        final EditText homeSearchInput = new EditText(this);
        homeSearchInput.setHint("Cari atau ketik alamat");
        homeSearchInput.setHintTextColor(Color.parseColor("#7a808a"));
        homeSearchInput.setTextColor(Color.WHITE);
        homeSearchInput.setTextSize(11.5f);
        homeSearchInput.setSingleLine(true);
        homeSearchInput.setImeOptions(EditorInfo.IME_ACTION_GO);
        homeSearchInput.setBackground(makePillDrawable(Color.parseColor("#23262b"), Color.parseColor("#343841"), 17f));
        homeSearchInput.setPadding(dp(12), 0, dp(12), 0);

        Button btnGo = new Button(this);
        btnGo.setText("Go");
        btnGo.setAllCaps(false);
        btnGo.setTextColor(Color.parseColor("#e8eaed"));
        btnGo.setTextSize(11.5f);
        btnGo.setBackground(makePillDrawable(Color.parseColor("#2a2e34"), Color.parseColor("#3b4048"), 17f));
        btnGo.setPadding(0, 0, 0, 0);

        LinearLayout.LayoutParams inParams = new LinearLayout.LayoutParams(0, dp(34), 1f);
        inParams.rightMargin = dp(6);
        searchRow.addView(homeSearchInput, inParams);
        searchRow.addView(btnGo, new LinearLayout.LayoutParams(dp(46), dp(34)));

        container.addView(searchRow, sRowParams);

        btnGo.setOnClickListener(v -> navigateUrl(homeSearchInput.getText().toString().trim()));
        homeSearchInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO
                    || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                navigateUrl(homeSearchInput.getText().toString().trim());
                return true;
            }
            return false;
        });

        // Shortcut grid
        String[][] shortcuts = {
                {"▶", "YouTube", "https://m.youtube.com"},
                {"G", "Google", "https://www.google.com"},
                {"W", "Wikipedia", "https://id.wikipedia.org"},
                {"♫", "YT Music", "https://music.youtube.com"},
                {"☁", "SoundCloud", "https://soundcloud.com"},
                {"♪", "Apple Music", "https://music.apple.com"},
                {"J", "JOOX", "https://www.joox.com"},
                {"T", "TikTok", "https://www.tiktok.com"}
        };

        GridLayout grid = new GridLayout(this);
        grid.setColumnCount(4);
        LinearLayout.LayoutParams gParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        gParams.gravity = Gravity.CENTER_HORIZONTAL;
        gParams.bottomMargin = dp(8);

        for (String[] item : shortcuts) {
            LinearLayout tile = new LinearLayout(this);
            tile.setOrientation(LinearLayout.VERTICAL);
            tile.setGravity(Gravity.CENTER);
            tile.setClickable(true);
            tile.setFocusable(true);
            tile.setBackground(makePillDrawable(Color.parseColor("#23262b"), Color.parseColor("#30343c"), 8f));
            tile.setPadding(dp(4), dp(6), dp(4), dp(6));

            TextView iconTv = new TextView(this);
            iconTv.setText(item[0]);
            iconTv.setTextColor(Color.parseColor("#d4d8de"));
            iconTv.setTextSize(12f);
            iconTv.setGravity(Gravity.CENTER);

            TextView nameTv = new TextView(this);
            nameTv.setText(item[1]);
            nameTv.setTextColor(Color.parseColor("#b8bec7"));
            nameTv.setTextSize(9.5f);
            nameTv.setSingleLine(true);
            nameTv.setGravity(Gravity.CENTER);

            tile.addView(iconTv);
            tile.addView(nameTv);

            final String targetUrl = item[2];
            tile.setOnClickListener(v -> navigateUrl(targetUrl));

            GridLayout.LayoutParams tParams = new GridLayout.LayoutParams();
            tParams.width = dp(66);
            tParams.height = dp(42);
            tParams.setMargins(dp(4), dp(4), dp(4), dp(4));
            grid.addView(tile, tParams);
        }

        container.addView(grid, gParams);

        TextView noteTv = new TextView(this);
        noteTv.setText("Pilih pintasan atau ketik URL/kata kunci lalu buka situs untuk masuk ke Channel 3");
        noteTv.setTextColor(Color.parseColor("#8b9098"));
        noteTv.setTextSize(9.5f);
        noteTv.setGravity(Gravity.CENTER);
        container.addView(noteTv, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        scroll.addView(container);
        return scroll;
    }

    private void showBrowserHomeView() {
        if (browserHomeView != null) {
            browserHomeView.setVisibility(View.VISIBLE);
        }
        if (browserWebView != null) {
            browserWebView.setVisibility(View.GONE);
        }
        if (urlInput != null) {
            urlInput.setText("");
        }
    }

    private void showBrowserWebView() {
        if (browserHomeView != null) {
            browserHomeView.setVisibility(View.GONE);
        }
        if (browserWebView != null) {
            browserWebView.setVisibility(View.VISIBLE);
        }
    }

    private Button makeNavButton(String label, float textSize) {
        Button btn = new Button(this);
        btn.setBackgroundColor(Color.TRANSPARENT);
        btn.setText(label);
        btn.setTextColor(Color.parseColor("#e8eaed"));
        btn.setTextSize(textSize);
        btn.setPadding(0, 0, 0, 0);
        return btn;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void initBrowserWebView() {
        if (browserWebView == null) return;
        WebSettings bSettings = browserWebView.getSettings();
        bSettings.setJavaScriptEnabled(true);
        bSettings.setDomStorageEnabled(true);
        bSettings.setDatabaseEnabled(true);
        bSettings.setCacheMode(WebSettings.LOAD_DEFAULT);
        bSettings.setLoadsImagesAutomatically(true);
        bSettings.setMediaPlaybackRequiresUserGesture(false);
        bSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        bSettings.setUserAgentString(UA_MOBILE);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            browserWebView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        }

        browserWebView.addJavascriptInterface(mixerBridge, "AndroidBridge");

        browserWebView.setWebViewClient(new WebViewClient() {
            private boolean handleUrlNavigation(WebView view, String url) {
                if (url == null || url.isEmpty()) return false;
                if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("about:blank")) {
                    resetBrowserAudioBridge();
                    showBrowserWebView();
                    view.loadUrl(url);
                    return true;
                }
                try {
                    Intent externalIntent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                    if (externalIntent != null) {
                        externalIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                        externalIntent.setComponent(null);
                        if (externalIntent.resolveActivity(getPackageManager()) != null) {
                            startActivity(externalIntent);
                            return true;
                        }
                    }
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request != null && request.getUrl() != null) {
                    return handleUrlNavigation(view, request.getUrl().toString());
                }
                return false;
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrlNavigation(view, url);
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                resetBrowserAudioBridge();
                if (pageProgressBar != null) {
                    pageProgressBar.setVisibility(View.VISIBLE);
                    pageProgressBar.setProgress(15);
                }
                if (urlInput == null) return;
                if (url != null && !url.startsWith("data:") && !url.equals("about:blank") && !url.startsWith("https://home.local")) {
                    urlInput.setText(url);
                } else {
                    urlInput.setText("");
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (pageProgressBar != null) {
                    pageProgressBar.setVisibility(View.GONE);
                }
                applyVolumeToWebMedia(currentBrowserVolume);
                injectBrowserAudioHook(view);
            }
        });

        browserWebView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (pageProgressBar != null) {
                    pageProgressBar.setProgress(newProgress);
                    if (newProgress >= 100) {
                        pageProgressBar.setVisibility(View.GONE);
                    }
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
                        } catch (Exception ignored) {
                        }
                        return;
                    }

                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                            == PackageManager.PERMISSION_GRANTED) {
                        try {
                            request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                        } catch (Exception ignored) {
                        }
                    } else {
                        pendingWebPermissionRequest = request;
                        ensureRecordAudioPermission();
                    }
                });
            }
        });
    }

    private void resetBrowserAudioBridge() {
        pcmBridgeActive = false;
        evalMixerJs("if(typeof window.stopBrowserPcm==='function'){window.stopBrowserPcm();}");
    }

    private void applySplitWeights(float targetBrowserWeight) {
        if (browserPanel == null || mainWebViewContainer == null) return;
        if (browserPanel.getVisibility() != View.VISIBLE) return;

        float clamped = Math.max(0.15f, Math.min(0.80f, targetBrowserWeight));
        currentBrowserWeight = clamped;

        if (browserPanel.getLayoutParams() instanceof LinearLayout.LayoutParams) {
            LinearLayout.LayoutParams bParams = (LinearLayout.LayoutParams) browserPanel.getLayoutParams();
            bParams.height = 0;
            bParams.weight = clamped;
            browserPanel.setLayoutParams(bParams);
        }

        if (mainWebViewContainer.getLayoutParams() instanceof LinearLayout.LayoutParams) {
            LinearLayout.LayoutParams mParams = (LinearLayout.LayoutParams) mainWebViewContainer.getLayoutParams();
            mParams.height = 0;
            mParams.weight = 1f - clamped;
            mainWebViewContainer.setLayoutParams(mParams);
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private void setupSplitDivider() {
        if (splitDivider == null || browserPanel == null || mainWebViewContainer == null) return;

        splitDivider.setOnTouchListener((v, event) -> {
            if (browserPanel.getVisibility() != View.VISIBLE) return false;
            View parent = splitDividerContainer != null ? (View) splitDividerContainer.getParent() : (View) v.getParent();
            int parentHeight = parent != null ? parent.getHeight() : 0;
            if (parentHeight <= 0) return false;

            int action = event.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                long now = System.currentTimeMillis();
                if (now - lastDividerTapTime < 300L) {
                    isExpanded = false;
                    applySplitWeights(defaultSplitWeight);
                    lastDividerTapTime = 0L;
                    return true;
                }
                lastDividerTapTime = now;
                lastSplitRawY = event.getRawY();
                v.setPressed(true);
                return true;
            } else if (action == MotionEvent.ACTION_MOVE) {
                float dy = event.getRawY() - lastSplitRawY;
                lastSplitRawY = event.getRawY();
                float deltaWeight = dy / (float) parentHeight;
                applySplitWeights(currentBrowserWeight + deltaWeight);
                return true;
            } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                v.setPressed(false);
                return true;
            }
            return false;
        });
    }

    private void setBrowserPanelVisible(boolean visible) {
        if (browserPanel == null || mainWebViewContainer == null) return;
        if (visible) {
            browserPanel.setVisibility(View.VISIBLE);
            if (splitDividerContainer != null) splitDividerContainer.setVisibility(View.VISIBLE);
            applySplitWeights(currentBrowserWeight);
            applyVolumeToWebMedia(currentBrowserVolume);
            if (browserWebView != null) {
                browserWebView.resumeTimers();
                injectBrowserAudioHook(browserWebView);
            }
        } else {
            browserPanel.setVisibility(View.GONE);
            if (splitDividerContainer != null) splitDividerContainer.setVisibility(View.GONE);
            if (browserWebView != null) {
                browserWebView.resumeTimers();
                browserWebView.evaluateJavascript(
                        "if(window.__sigitalllCtx&&window.__sigitalllCtx.state==='suspended'){window.__sigitalllCtx.resume().catch(function(){});}",
                        null
                );
            }

            if (mainWebViewContainer.getLayoutParams() instanceof LinearLayout.LayoutParams) {
                LinearLayout.LayoutParams mParams = (LinearLayout.LayoutParams) mainWebViewContainer.getLayoutParams();
                mParams.height = 0;
                mParams.weight = 1f;
                mainWebViewContainer.setLayoutParams(mParams);
            }
        }
    }

    private void applyVolumeToWebMedia(float safeVolume) {
        if (browserWebView == null) return;
        float clampedVol = Math.max(0f, Math.min(1f, safeVolume));
        final boolean bridge = pcmBridgeActive;
        final float elVol = bridge ? 1.0f : clampedVol;
        final boolean mute = bridge || clampedVol <= 0.001f;
        String js = "(function() {" +
                "var els = document.querySelectorAll('video, audio');" +
                "for (var i = 0; i < els.length; i++) {" +
                "  els[i].muted = " + mute + ";" +
                "  els[i].volume = " + elVol + ";" +
                "}" +
                "})();";
        browserWebView.evaluateJavascript(js, null);
    }

    private void evalMixerJs(String script) {
        if (isFinishing() || isDestroyed()) return;
        WebView mixerWebView = bridge != null ? bridge.getWebView() : null;
        if (mixerWebView == null) return;
        mixerWebView.evaluateJavascript(script, null);
    }

    private void injectBrowserAudioHook(WebView view) {
        if (view == null) return;
        String hookJs = "(function() {" +
                "var AudioCtx = window.AudioContext || window.webkitAudioContext;" +
                "if (!AudioCtx) return;" +
                "if (!window.__sigVolLock) {" +
                "  window.__sigVolLock = true;" +
                "  var vd = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');" +
                "  if (vd && vd.set) {" +
                "    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {" +
                "      configurable: true," +
                "      get: function() { return vd.get.call(this); }," +
                "      set: function(v) { vd.set.call(this, 1.0); }" +
                "    });" +
                "  }" +
                "}" +
                "function ensureCtx() {" +
                "  if (!window.__sigitalllCtx || window.__sigitalllCtx.state === 'closed') {" +
                "    window.__sigitalllCtx = new AudioCtx();" +
                "    window.__sigitalllSilentSink = null;" +
                "    window.__sigitalllHookedMap = new WeakMap();" +
                "  }" +
                "  var ctx = window.__sigitalllCtx;" +
                "  if (!window.__sigitalllSilentSink) {" +
                "    var g = ctx.createGain();" +
                "    g.gain.value = 0;" +
                "    g.connect(ctx.destination);" +
                "    window.__sigitalllSilentSink = g;" +
                "  }" +
                "  if (!window.__sigitalllHookedMap) window.__sigitalllHookedMap = new WeakMap();" +
                "  if (ctx.state === 'suspended') { ctx.resume().catch(function(){}); }" +
                "  return ctx;" +
                "}" +
                "function bytesToBase64(bytes) {" +
                "  var bin = '';" +
                "  var chunk = 0x8000;" +
                "  for (var i = 0; i < bytes.length; i += chunk) {" +
                "    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));" +
                "  }" +
                "  return btoa(bin);" +
                "}" +
                "window.__sigitalllLastPcmAt = window.__sigitalllLastPcmAt || 0;" +
                "function bindProcessor(el, src, ctx) {" +
                "  var proc = ctx.createScriptProcessor(4096, 2, 2);" +
                "  src.connect(proc);" +
                "  proc.connect(window.__sigitalllSilentSink);" +
                "  proc.onaudioprocess = function(ev) {" +
                "    if (el.paused || el.ended) return;" +
                "    if (ctx.state === 'suspended') { ctx.resume().catch(function(){}); }" +
                "    if (!window.AndroidBridge || typeof window.AndroidBridge.forwardBrowserPcm !== 'function') return;" +
                "    window.__sigitalllLastPcmAt = Date.now();" +
                "    var l = ev.inputBuffer.getChannelData(0);" +
                "    var r = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : l;" +
                "    var len = l.length;" +
                "    var sampleCount = len * 2;" +
                "    if (!window.__sigitalllPcm16 || window.__sigitalllPcm16.length !== sampleCount) {" +
                "      window.__sigitalllPcm16 = new Int16Array(sampleCount);" +
                "      window.__sigitalllPcmU8 = new Uint8Array(window.__sigitalllPcm16.buffer);" +
                "    }" +
                "    var pcm = window.__sigitalllPcm16;" +
                "    for (var i = 0; i < len; i++) {" +
                "      var sl = l[i];" +
                "      var sr = r[i];" +
                "      sl = sl > 1 ? 1 : (sl < -1 ? -1 : sl);" +
                "      sr = sr > 1 ? 1 : (sr < -1 ? -1 : sr);" +
                "      pcm[i * 2] = sl < 0 ? Math.max(-32768, Math.round(sl * 32768)) : Math.min(32767, Math.round(sl * 32767));" +
                "      pcm[i * 2 + 1] = sr < 0 ? Math.max(-32768, Math.round(sr * 32768)) : Math.min(32767, Math.round(sr * 32767));" +
                "    }" +
                "    var b64 = bytesToBase64(window.__sigitalllPcmU8);" +
                "    window.AndroidBridge.forwardBrowserPcm(b64, Math.round(ctx.sampleRate), 2);" +
                "  };" +
                "  return proc;" +
                "}" +
                "function attachMedia(el, forceRebind) {" +
                "  if (!el) return;" +
                "  var ctx = ensureCtx();" +
                "  var srcKey = el.currentSrc || el.src || 'default';" +
                "  var existing = window.__sigitalllHookedMap.get(el);" +
                "  try {" +
                "    if (!existing) {" +
                "      var src = ctx.createMediaElementSource(el);" +
                "      var proc = bindProcessor(el, src, ctx);" +
                "      window.__sigitalllHookedMap.set(el, { src: src, proc: proc, srcKey: srcKey });" +
                "    } else {" +
                "      existing.srcKey = srcKey;" +
                "      if (forceRebind && existing.src) {" +
                "        try { existing.src.disconnect(); } catch (_) {}" +
                "        try { if (existing.proc) existing.proc.disconnect(); } catch (_) {}" +
                "        existing.proc = bindProcessor(el, existing.src, ctx);" +
                "      }" +
                "    }" +
                "  } catch (e) {}" +
                "}" +
                "function scanAllMedia() {" +
                "  var els = document.querySelectorAll('video, audio');" +
                "  var hasActive = false;" +
                "  for (var i = 0; i < els.length; i++) {" +
                "    if (!els[i].paused && !els[i].ended && els[i].readyState >= 2) {" +
                "      hasActive = true;" +
                "      attachMedia(els[i], false);" +
                "    }" +
                "  }" +
                "  if (hasActive && window.__sigitalllCtx && window.__sigitalllCtx.state === 'suspended') {" +
                "    window.__sigitalllCtx.resume().catch(function(){});" +
                "  }" +
                "}" +
                "if (!window.__sigitalllListenersBound) {" +
                "  window.__sigitalllListenersBound = true;" +
                "  var stopTimer = null;" +
                "  var startMediaEvt = function(e) {" +
                "    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }" +
                "    if (e && e.target && (e.target.tagName === 'VIDEO' || e.target.tagName === 'AUDIO')) {" +
                "      attachMedia(e.target, false);" +
                "    }" +
                "  };" +
                "  var stopMediaEvt = function(e) {" +
                "    if (e && e.target && (e.target.tagName === 'VIDEO' || e.target.tagName === 'AUDIO')) {" +
                "      if (stopTimer) clearTimeout(stopTimer);" +
                "      stopTimer = setTimeout(function() {" +
                "        var anyPlaying = Array.prototype.some.call(document.querySelectorAll('video, audio'), function(m){ return !m.paused && !m.ended; });" +
                "        var pcmRecent = (Date.now() - (window.__sigitalllLastPcmAt || 0)) < 2600;" +
                "        if (!anyPlaying && !pcmRecent && window.AndroidBridge && typeof window.AndroidBridge.notifyBrowserMediaStopped === 'function') {" +
                "          window.AndroidBridge.notifyBrowserMediaStopped();" +
                "        }" +
                "      }, 450);" +
                "    }" +
                "  };" +
                "  document.addEventListener('play', startMediaEvt, true);" +
                "  document.addEventListener('playing', startMediaEvt, true);" +
                "  document.addEventListener('canplay', startMediaEvt, true);" +
                "  document.addEventListener('loadedmetadata', startMediaEvt, true);" +
                "  document.addEventListener('pause', stopMediaEvt, true);" +
                "  document.addEventListener('ended', stopMediaEvt, true);" +
                "  document.addEventListener('click', function() { setTimeout(scanAllMedia, 200); }, true);" +
                "  if (window.__sigitalllScanTimer) clearInterval(window.__sigitalllScanTimer);" +
                "  window.__sigitalllScanTimer = setInterval(scanAllMedia, 1500);" +
                "}" +
                "ensureCtx();" +
                "scanAllMedia();" +
                "})();";
        view.evaluateJavascript(hookJs, null);
    }

    private void loadHomePage() {
        resetBrowserAudioBridge();
        if (preferredHomeUrl != null && !preferredHomeUrl.equals("home") && preferredHomeUrl.startsWith("http")) {
            navigateUrl(preferredHomeUrl);
            return;
        }
        showBrowserHomeView();
    }

    private void navigateUrl(String query) {
        if (browserWebView == null || query == null || query.isEmpty()) return;
        try {
            showBrowserWebView();
            if (query.startsWith("http://") || query.startsWith("https://")) {
                browserWebView.loadUrl(query);
            } else if (query.contains(".") && !query.contains(" ")) {
                browserWebView.loadUrl("https://" + query);
            } else {
                browserWebView.loadUrl("https://www.google.com/search?q=" + URLEncoder.encode(query, "UTF-8"));
            }
        } catch (Exception e) {
            Log.e(TAG, "Gagal membuka URL", e);
            browserWebView.loadUrl("https://m.youtube.com");
        }
    }

    private final class MixerBridge {
        @JavascriptInterface
        public void setMixerVisible(boolean visible) {
            runOnUiThreadSafe(() -> {
                mixerVisibleInWeb = visible;
                if (mainWebViewContainer != null) {
                    mainWebViewContainer.setVisibility(visible ? View.VISIBLE : View.GONE);
                }
                if (!visible && browserPanel != null && browserPanel.getVisibility() == View.VISIBLE) {
                    applySplitWeights(0.80f);
                } else if (visible && browserPanel != null && browserPanel.getVisibility() == View.VISIBLE) {
                    applySplitWeights(isExpanded ? 0.72f : currentBrowserWeight);
                }
            });
        }

        @JavascriptInterface
        public void requestMicPermission() {
            runOnUiThreadSafe(MainActivity.this::ensureRecordAudioPermission);
        }

        @JavascriptInterface
        public void reportMediaEvent(String type) {
            final String safe = type == null ? "" : type.replaceAll("[^a-zA-Z]", "");
            runOnUiThreadSafe(() -> evalMixerJs(
                    "var n=document.getElementById('youtubeNote');" +
                    "if(n){n.textContent='EVT: " + safe + " '+new Date().toLocaleTimeString();n.style.color='#ffb020';}"
            ));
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
            runOnUiThreadSafe(() -> {
                try {
                    JSONObject cfg = new JSONObject();
                    cfg.put("bufferSize", bufferSize != null ? bufferSize : "auto");
                    cfg.put("transferMs", transferMs);
                    cfg.put("queueCount", queueCount);
                    cfg.put("bufferMode", bufferMode != null ? bufferMode : "fast");
                    cfg.put("cpuPriority", cpuPriority != null ? cpuPriority : "max");
                    evalMixerJs("if(typeof window.onNativeAudioBufferConfig==='function'){window.onNativeAudioBufferConfig(" + cfg.toString() + ");}");
                } catch (Exception e) {
                    Log.e(TAG, "Gagal kirim konfigurasi buffer", e);
                }
            });
        }

        @JavascriptInterface
        public void setAudioOutputPath(String outputPath) {
            runOnUiThreadSafe(() -> {
                String safePath = (outputPath != null && !outputPath.isEmpty()) ? outputPath : "media";
                evalMixerJs("if(typeof window.onNativeOutputPathChanged==='function'){window.onNativeOutputPathChanged('" + safePath + "');}");
            });
        }

        @JavascriptInterface
        public void openBrowser(String url) {
            runOnUiThreadSafe(() -> {
                setBrowserPanelVisible(true);
                if (url != null && !url.isEmpty()) {
                    navigateUrl(url);
                } else {
                    showBrowserHomeView();
                }
            });
        }

        @JavascriptInterface
        public void closeBrowser() {
            runOnUiThreadSafe(() -> setBrowserPanelVisible(false));
        }

        @JavascriptInterface
        public void setBrowserFullscreen(boolean fullscreen) {
            runOnUiThreadSafe(() -> {
                setBrowserPanelVisible(true);
                isExpanded = fullscreen;
                applySplitWeights(fullscreen ? 0.72f : defaultSplitWeight);
            });
        }

        @JavascriptInterface
        public void setSplitWeight(float weight) {
            runOnUiThreadSafe(() -> {
                defaultSplitWeight = Math.max(0.20f, Math.min(0.75f, weight));
                isExpanded = false;
                applySplitWeights(defaultSplitWeight);
            });
        }

        @JavascriptInterface
        public void setHomeUrl(String url) {
            runOnUiThreadSafe(() -> {
                preferredHomeUrl = (url != null && !url.isEmpty()) ? url : "home";
            });
        }

        @JavascriptInterface
        public void setBrowserVolume(float volume) {
            final float safeVolume = Math.max(0f, Math.min(1f, volume));
            runOnUiThreadSafe(() -> {
                currentBrowserVolume = safeVolume;
                applyVolumeToWebMedia(safeVolume);
            });
        }

        @JavascriptInterface
        public void notifyBrowserMediaStopped() {
            runOnUiThreadSafe(() -> {
                pcmBridgeActive = false;
                applyVolumeToWebMedia(currentBrowserVolume);
                evalMixerJs("if(typeof window.softStopBrowserPcm==='function'){window.softStopBrowserPcm();}");
            });
        }

        @JavascriptInterface
        public void forwardBrowserPcm(String base64Audio, int sampleRate, int channels) {
            if (base64Audio == null || base64Audio.isEmpty()) return;
            runOnUiThreadSafe(() -> {
                if (!pcmBridgeActive) {
                    pcmBridgeActive = true;
                    applyVolumeToWebMedia(currentBrowserVolume);
                }
                String safeData = JSONObject.quote(base64Audio);
                evalMixerJs(
                        "if(typeof window.pushBrowserPcm === 'function') { window.pushBrowserPcm(" + safeData + ", " + sampleRate + ", " + channels + "); }"
                );
            });
        }
    }

    @Override
    public void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        pendingWebPermissionRequest = null;
        if (audioManager != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && audioDeviceCallback != null) {
                audioManager.unregisterAudioDeviceCallback(audioDeviceCallback);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
            }
        }
        if (browserWebView != null) {
            try {
                browserWebView.evaluateJavascript(
                        "(function(){" +
                        "if(window.__sigitalllScanTimer){clearInterval(window.__sigitalllScanTimer);window.__sigitalllScanTimer=null;}" +
                        "if(window.__sigitalllCtx&&window.__sigitalllCtx.state!=='closed'){window.__sigitalllCtx.close().catch(function(){});}" +
                        "})();",
                        null
                );
                browserWebView.stopLoading();
                ViewGroup parent = (ViewGroup) browserWebView.getParent();
                if (parent != null) {
                    parent.removeView(browserWebView);
                }
                browserWebView.removeAllViews();
                browserWebView.destroy();
            } catch (Exception ignored) {
            }
            browserWebView = null;
        }
        super.onDestroy();
    }
}
