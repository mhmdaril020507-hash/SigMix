package com.sigitalll.mixer;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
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
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.FrameLayout;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "MixerAudio";
    private static final String PREFS_NAME = "sigitalll_native_prefs";
    private static final String KEY_CANCELED_USB = "canceled_usb_devices";
    private static final int REQ_AUDIO_PERMISSION = 1001;

    private FrameLayout mainWebViewContainer;

    private boolean directUsbEnabled = true;
    private boolean mixerVisibleInWeb = true;

    private String lastDetectedUsbKey = "";
    private PermissionRequest pendingWebPermissionRequest;

    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private AudioDeviceCallback audioDeviceCallback;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final MixerBridge mixerBridge = new MixerBridge();

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        setupAudioSystem();
        setupBackNavigation();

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

            ViewGroup.LayoutParams existingParams = contentRoot.getChildAt(0).getLayoutParams();
            android.view.View originalCapRoot = contentRoot.getChildAt(0);
            contentRoot.removeView(originalCapRoot);

            FrameLayout rootContainer = new FrameLayout(this);
            rootContainer.setBackgroundColor(Color.parseColor("#0d0f12"));

            mainWebViewContainer = new FrameLayout(this);
            mainWebViewContainer.setBackgroundColor(Color.TRANSPARENT);
            mainWebViewContainer.addView(originalCapRoot, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ));
            rootContainer.addView(mainWebViewContainer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ));

            if (existingParams != null) {
                contentRoot.addView(rootContainer, existingParams);
            } else {
                contentRoot.addView(rootContainer, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                ));
            }

            rootContainer.post(() -> {
                if (isFinishing() || isDestroyed()) return;
                try {
                    WebView capWebView = this.bridge != null ? this.bridge.getWebView() : null;
                    if (capWebView != null) {
                        capWebView.setBackgroundColor(Color.TRANSPARENT);
                        capWebView.addJavascriptInterface(mixerBridge, "AndroidBridge");
                        capWebView.setWebChromeClient(new WebChromeClient() {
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

    @Override
    public void onResume() {
        super.onResume();
        notifyNativeUsbDevicesChanged();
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
                } catch (Exception ignored) {}
            }
            if (granted) {
                notifyNativeUsbDevicesChanged();
            }
        }
    }

    private void evalMixerJs(String script) {
        if (isFinishing() || isDestroyed()) return;
        WebView mixerWebView = bridge != null ? bridge.getWebView() : null;
        if (mixerWebView == null) return;
        mixerWebView.evaluateJavascript(script, null);
    }

    private final class MixerBridge {
        @JavascriptInterface
        public void setMixerVisible(boolean visible) {
            runOnUiThreadSafe(() -> mixerVisibleInWeb = visible);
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
            runOnUiThreadSafe(() -> evalMixerJs(
                "if(typeof window.onNativeOpenBrowser==='function'){window.onNativeOpenBrowser(" + JSONObject.quote(url != null ? url : "") + ");}"
            ));
        }

        @JavascriptInterface
        public void closeBrowser() {
            runOnUiThreadSafe(() -> evalMixerJs(
                "if(typeof window.onNativeCloseBrowser==='function'){window.onNativeCloseBrowser();}"
            ));
        }

        @JavascriptInterface
        public void setBrowserFullscreen(boolean fullscreen) {
            runOnUiThreadSafe(() -> evalMixerJs(
                "if(typeof window.onNativeBrowserFullscreen==='function'){window.onNativeBrowserFullscreen(" + fullscreen + ");}"
            ));
        }

        @JavascriptInterface
        public void setSplitWeight(float weight) {
            runOnUiThreadSafe(() -> evalMixerJs(
                "if(typeof window.onNativeSplitWeight==='function'){window.onNativeSplitWeight(" + weight + ");}"
            ));
        }

        @JavascriptInterface
        public void setHomeUrl(String url) {
            runOnUiThreadSafe(() -> evalMixerJs(
                "if(typeof window.onNativeHomeUrl==='function'){window.onNativeHomeUrl(" + JSONObject.quote(url != null ? url : "home") + ");}"
            ));
        }

        @JavascriptInterface
        public void setBrowserVolume(float volume) {
            final float safeVolume = Math.max(0f, Math.min(1f, volume));
            runOnUiThreadSafe(() -> evalMixerJs(
                "if(typeof window.onNativeBrowserVolume==='function'){window.onNativeBrowserVolume(" + safeVolume + ");}"
            ));
        }

        @JavascriptInterface
        public void notifyBrowserMediaStopped() {
            runOnUiThreadSafe(() -> evalMixerJs(
                "if(typeof window.softStopBrowserPcm==='function'){window.softStopBrowserPcm();}"
            ));
        }

        @JavascriptInterface
        public void forwardBrowserPcm(String base64Audio, int sampleRate, int channels) {
            if (base64Audio == null || base64Audio.isEmpty()) return;
            runOnUiThreadSafe(() -> {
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
        super.onDestroy();
    }
}
