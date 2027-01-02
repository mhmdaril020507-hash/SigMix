package com.sigitalll.mixer;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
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
import android.text.TextUtils;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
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

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "MixerAudio";
    private static final String PREFS_NAME = "sigitalll_native_prefs";
    private static final String KEY_CANCELED_USB = "canceled_usb_devices";
    private static final String DEFAULT_BROWSER_URL = "https://m.youtube.com";

    private static final int REQ_AUDIO_PERMISSION = 1001;
    private static final int REQ_NOTIF_PERMISSION = 1002;

    private static final float MIN_MIXER_RATIO = 0.25f;
    private static final float MAX_MIXER_RATIO = 0.75f;
    private static final float DEFAULT_MIXER_RATIO = 0.52f;
    private static final int CONTROL_BAR_HEIGHT_DP = 52;

    private LinearLayout splitVerticalRoot;
    private FrameLayout browserContainer;
    private WebView browserWebView;
    private FrameLayout bottomStageContainer;
    private LinearLayout browserVolumeBar;
    private SeekBar browserVolumeSeekBar;
    private TextView browserVolumePercentText;
    private FrameLayout mainWebViewContainer;
    private View bottomBarSpacer;

    private boolean directUsbEnabled = true;
    private boolean mixerVisibleInWeb = true;
    private boolean browserOpen = true;
    private boolean keepBrowserMediaAlive = false;
    private boolean isUpdatingBrowserSeekBarFromJs = false;
    private float mixerHeightRatio = DEFAULT_MIXER_RATIO;
    private int bottomBarHeightPx = 0;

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
    private final BrowserCaptureBridge browserCaptureBridge = new BrowserCaptureBridge();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        ensureNotificationPermissionIfNeeded();
        setupAudioSystem();
        setupBackNavigation();
        registerMediaStoppedReceiver();
        startCaptureServiceSafe();
        setupSplitLayout();
    }

    private void startCaptureServiceSafe() {
        try {
            Intent serviceIntent = new Intent(this, MediaCaptureService.class);
            serviceIntent.setAction(MediaCaptureService.ACTION_START);
            ContextCompat.startForegroundService(this, serviceIntent);
        } catch (Exception e) {
            Log.e(TAG, "Gagal start MediaCaptureService", e);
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
        } catch (IllegalArgumentException ignored) {
            // Receiver sudah tidak terdaftar
        }
        mediaStoppedReceiver = null;
        mediaStoppedReceiverRegistered = false;
    }

    private int dpToPx(int dp) {
        return Math.round(dp * getResources().getDisplayMetrics().density);
    }

    private LinearLayout createBrowserVolumeBar() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackgroundColor(Color.parseColor("#141820"));
        int padH = dpToPx(12);
        int padV = dpToPx(8);
        row.setPadding(padH, padV, padH, padV);

        TextView title = new TextView(this);
        title.setText("BROWSER");
        title.setTextColor(Color.parseColor("#b8c2cc"));
        title.setTextSize(11f);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        row.addView(title, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        browserVolumeSeekBar = new SeekBar(this);
        browserVolumeSeekBar.setMax(100);
        browserVolumeSeekBar.setProgress(78);
        LinearLayout.LayoutParams seekParams = new LinearLayout.LayoutParams(
                0,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                1f
        );
        seekParams.leftMargin = dpToPx(10);
        seekParams.rightMargin = dpToPx(10);
        row.addView(browserVolumeSeekBar, seekParams);

        browserVolumePercentText = new TextView(this);
        browserVolumePercentText.setText("78%");
        browserVolumePercentText.setTextColor(Color.parseColor("#e6edf3"));
        browserVolumePercentText.setTextSize(11f);
        browserVolumePercentText.setSingleLine(true);
        browserVolumePercentText.setEllipsize(TextUtils.TruncateAt.END);
        row.addView(browserVolumePercentText, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        browserVolumeSeekBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                if (browserVolumePercentText != null) {
                    browserVolumePercentText.setText(progress + "%");
                }
                if (fromUser && !isUpdatingBrowserSeekBarFromJs) {
                    float vol01 = Math.max(0f, Math.min(1f, progress / 100f));
                    mixerBridge.setBrowserVolume(vol01);
                }
            }

            @Override
            public void onStartTrackingTouch(SeekBar seekBar) {}

            @Override
            public void onStopTrackingTouch(SeekBar seekBar) {}
        });

        return row;
    }

    public void updateNativeBrowserVolumeUi(float volume01) {
        int pct = Math.max(0, Math.min(100, Math.round(volume01 * 100f)));
        runOnUiThreadSafe(() -> {
            isUpdatingBrowserSeekBarFromJs = true;
            try {
                if (browserVolumeSeekBar != null && browserVolumeSeekBar.getProgress() != pct) {
                    browserVolumeSeekBar.setProgress(pct);
                }
                if (browserVolumePercentText != null) {
                    browserVolumePercentText.setText(pct + "%");
                }
            } finally {
                isUpdatingBrowserSeekBarFromJs = false;
            }
        });
    }

    private void attachMixerBridgeIfReady() {
        WebView capWebView = this.bridge != null ? this.bridge.getWebView() : null;
        if (capWebView != null) {
            capWebView.setBackgroundColor(Color.TRANSPARENT);
            capWebView.addJavascriptInterface(mixerBridge, "AndroidBridge");
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupSplitLayout() {
        try {
            ViewGroup contentRoot = findViewById(android.R.id.content);
            if (contentRoot == null || contentRoot.getChildCount() == 0) {
                return;
            }

            View originalCapRoot = contentRoot.getChildAt(0);
            ViewGroup.LayoutParams existingParams = originalCapRoot.getLayoutParams();
            ViewGroup oldParent = (ViewGroup) originalCapRoot.getParent();
            if (oldParent != null) {
                oldParent.removeView(originalCapRoot);
            }

            splitVerticalRoot = new LinearLayout(this);
            splitVerticalRoot.setOrientation(LinearLayout.VERTICAL);
            splitVerticalRoot.setBackgroundColor(Color.parseColor("#0d0f12"));

            // 1. AREA BROWSER DI ATAS
            browserContainer = new FrameLayout(this);
            browserContainer.setBackgroundColor(Color.parseColor("#111419"));
            browserWebView = createBrowserWebView();
            browserContainer.addView(
                    browserWebView,
                    new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                    )
            );
            splitVerticalRoot.addView(
                    browserContainer,
                    new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            );

            // 2. AREA BAWAH BERTUMPUK (SEEKBAR VOLUME BROWSER DI BELAKANG, MIXER DI DEPAN)
            bottomStageContainer = new FrameLayout(this);
            bottomStageContainer.setBackgroundColor(Color.parseColor("#0d0f12"));

            browserVolumeBar = createBrowserVolumeBar();
            FrameLayout.LayoutParams volBarParams = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    Gravity.BOTTOM
            );
            volBarParams.bottomMargin = dpToPx(CONTROL_BAR_HEIGHT_DP);
            browserVolumeBar.setElevation(1f);
            bottomStageContainer.addView(browserVolumeBar, volBarParams);

            mainWebViewContainer = new FrameLayout(this);
            mainWebViewContainer.setBackgroundColor(Color.parseColor("#0d0f12"));
            mainWebViewContainer.setElevation(8f);
            mainWebViewContainer.addView(
                    originalCapRoot,
                    new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                    )
            );
            bottomStageContainer.addView(
                    mainWebViewContainer,
                    new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                    )
            );

            splitVerticalRoot.addView(
                    bottomStageContainer,
                    new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 0f)
            );

            // 3. BATAS BAR PALING BAWAH (INSET / BOTTOM BAR)
            bottomBarSpacer = new View(this);
            bottomBarSpacer.setBackgroundColor(Color.parseColor("#0d0f12"));
            splitVerticalRoot.addView(
                    bottomBarSpacer,
                    new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0)
            );

            if (existingParams != null) {
                contentRoot.addView(splitVerticalRoot, existingParams);
            } else {
                contentRoot.addView(
                        splitVerticalRoot,
                        new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                        )
                );
            }

            attachMixerBridgeIfReady();

            ViewCompat.setOnApplyWindowInsetsListener(splitVerticalRoot, (v, insets) -> {
                Insets systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
                Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
                int topInset = Math.max(systemBars.top, cutout.top);
                bottomBarHeightPx = Math.max(0, Math.max(systemBars.bottom, cutout.bottom));
                v.setPadding(0, topInset, 0, 0);
                applyVerticalSplitLayout();
                return insets;
            });

            splitVerticalRoot.addOnLayoutChangeListener((v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
                if ((bottom - top) != (oldBottom - oldTop)) {
                    applyVerticalSplitLayout();
                }
            });

            splitVerticalRoot.post(() -> {
                if (isFinishing() || isDestroyed()) return;
                attachMixerBridgeIfReady();
                if (browserWebView != null && browserWebView.getUrl() == null) {
                    browserWebView.loadUrl(DEFAULT_BROWSER_URL);
                }
                applyVerticalSplitLayout();
                notifyNativeUsbDevicesChanged();
            });
        } catch (Exception e) {
            Log.e(TAG, "Gagal inisialisasi MainActivity", e);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView createBrowserWebView() {
        WebView webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#111419"));

        WebSettings bSettings = webView.getSettings();
        bSettings.setJavaScriptEnabled(true);
        bSettings.setDomStorageEnabled(true);
        bSettings.setMediaPlaybackRequiresUserGesture(false);
        bSettings.setLoadWithOverviewMode(true);
        bSettings.setUseWideViewPort(true);

        webView.addJavascriptInterface(browserCaptureBridge, "BrowserCaptureBridge");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                super.onProgressChanged(view, newProgress);
                if (view != null && newProgress >= 10) {
                    injectMediaHook(view);
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                if (request == null) return;
                runOnUiThreadSafe(() -> handleWebAudioPermissionRequest(request));
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
                if (consoleMessage != null) {
                    Log.d(
                            TAG,
                            "BrowserWebView [" + consoleMessage.messageLevel() + "]: "
                                    + consoleMessage.message() + " (" + consoleMessage.sourceId()
                                    + ":" + consoleMessage.lineNumber() + ")"
                    );
                }
                return super.onConsoleMessage(consoleMessage);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return false;
                String scheme = request.getUrl().getScheme();
                return !("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme));
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (view != null) {
                    view.evaluateJavascript("window.__sigitalllMediaHooked=false;", null);
                    injectMediaHook(view);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                injectMediaHook(view);
            }
        });

        return webView;
    }

    private void handleWebAudioPermissionRequest(@NonNull final PermissionRequest request) {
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
    }

    private void injectMediaHook(@Nullable WebView targetView) {
        if (targetView == null || isFinishing() || isDestroyed()) return;
        targetView.evaluateJavascript(buildMediaHookScript(), null);
    }

    private String buildMediaHookScript() {
        return "(function(){" +
                "if(window.__sigitalllMediaHooked)return;window.__sigitalllMediaHooked=true;" +
                "const AudioCtx=window.AudioContext||window.webkitAudioContext;" +
                "let ctx=null,processor=null,silentGain=null;" +
                "const connected=new WeakSet();" +
                "const observedDocs=new WeakSet();" +
                "const TARGET_FRAMES=4096;" +
                "const ring=new Float32Array(TARGET_FRAMES);" +
                "let ringIdx=0;" +
                "function forceSilenceDirect(el){" +
                "  if(!el)return;" +
                "  try{" +
                "    if(!el.muted)el.muted=true;" +
                "    el.defaultMuted=true;" +
                "    if(el.volume!==0)el.volume=0;" +
                "    if(el.audioTracks&&el.audioTracks.length){" +
                "      for(let t=0;t<el.audioTracks.length;t++){" +
                "        el.audioTracks[t].enabled=false;" +
                "      }" +
                "    }" +
                "  }catch(err){" +
                "    console.warn('forceSilenceDirect error:',err&&err.name?err.name:err);" +
                "  }" +
                "}" +
                "function lockMediaVolumeProps(){" +
                "  try{" +
                "    const proto=window.HTMLMediaElement&&HTMLMediaElement.prototype;" +
                "    if(!proto||proto.__sigPropsLocked)return;proto.__sigPropsLocked=true;" +
                "    const volDesc=Object.getOwnPropertyDescriptor(proto,'volume');" +
                "    if(volDesc&&volDesc.set){" +
                "      Object.defineProperty(proto,'volume',{" +
                "        get:function(){return 0;}," +
                "        set:function(_v){try{volDesc.set.call(this,0);}catch(_){}}," +
                "        configurable:true" +
                "      });" +
                "    }" +
                "    const mutedDesc=Object.getOwnPropertyDescriptor(proto,'muted');" +
                "    if(mutedDesc&&mutedDesc.set){" +
                "      Object.defineProperty(proto,'muted',{" +
                "        get:function(){return true;}," +
                "        set:function(_m){try{mutedDesc.set.call(this,true);}catch(_){}}," +
                "        configurable:true" +
                "      });" +
                "    }" +
                "  }catch(err){" +
                "    console.warn('lockMediaVolumeProps error:',err&&err.name?err.name:err);" +
                "  }" +
                "}" +
                "function collectAllDocuments(rootDoc,out){" +
                "  if(!rootDoc||out.indexOf(rootDoc)!==-1)return;" +
                "  out.push(rootDoc);" +
                "  const frames=rootDoc.querySelectorAll('iframe');" +
                "  for(let i=0;i<frames.length;i++){" +
                "    try{" +
                "      const fDoc=frames[i].contentDocument||(frames[i].contentWindow&&frames[i].contentWindow.document);" +
                "      if(fDoc)collectAllDocuments(fDoc,out);" +
                "    }catch(err){" +
                "      console.warn('collectAllDocuments iframe error:',err&&err.name?err.name:err);" +
                "    }" +
                "  }" +
                "}" +
                "function enforceSilenceAll(){" +
                "  const docs=[];" +
                "  collectAllDocuments(document,docs);" +
                "  for(let d=0;d<docs.length;d++){" +
                "    docs[d].querySelectorAll('audio,video').forEach(forceSilenceDirect);" +
                "  }" +
                "}" +
                "function ensureCtx(){" +
                "  if(!AudioCtx)return null;" +
                "  if(!ctx||ctx.state==='closed')ctx=new AudioCtx();" +
                "  if(ctx.state==='suspended')ctx.resume().catch(err=>console.warn('resume ctx error:',err));" +
                "  return ctx;" +
                "}" +
                "function toBase64Int16(f32){" +
                "  const out=new Int16Array(f32.length);" +
                "  for(let i=0;i<f32.length;i++){" +
                "    const s=Math.max(-1,Math.min(1,f32[i]));" +
                "    out[i]=s<0?s*0x8000:s*0x7fff;" +
                "  }" +
                "  const bytes=new Uint8Array(out.buffer);" +
                "  let bin='';" +
                "  for(let i=0;i<bytes.length;i+=0x8000){" +
                "    bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));" +
                "  }" +
                "  return btoa(bin);" +
                "}" +
                "function ensureProcessor(ac){" +
                "  if(!ac)return null;" +
                "  if(processor)return processor;" +
                "  processor=ac.createScriptProcessor(2048,1,1);" +
                "  silentGain=ac.createGain();" +
                "  silentGain.gain.value=0;" +
                "  processor.onaudioprocess=(ev)=>{" +
                "    try{" +
                "      const ch0=ev.inputBuffer.getChannelData(0);" +
                "      for(let i=0;i<ch0.length;i++){" +
                "        ring[ringIdx++]=ch0[i];" +
                "        if(ringIdx>=TARGET_FRAMES){" +
                "          let peak=0;" +
                "          for(let k=0;k<TARGET_FRAMES;k++){const a=Math.abs(ring[k]);if(a>peak)peak=a;}" +
                "          if(peak>=1e-6&&window.BrowserCaptureBridge){" +
                "            window.BrowserCaptureBridge.onPcmBase64(toBase64Int16(ring),Math.round(ac.sampleRate),1);" +
                "          }" +
                "          ringIdx=0;" +
                "        }" +
                "      }" +
                "    }catch(err){" +
                "      console.warn('onaudioprocess error:',err&&err.name?err.name:err);" +
                "    }" +
                "  };" +
                "  processor.connect(silentGain);" +
                "  silentGain.connect(ac.destination);" +
                "  return processor;" +
                "}" +
                "function bindSilenceEvents(el){" +
                "  if(!el||el.__sigSilenceBound)return;el.__sigSilenceBound=true;" +
                "  const silenceEvt=()=>{forceSilenceDirect(el);};" +
                "  const wakeEvt=()=>{forceSilenceDirect(el);ensureCtx();};" +
                "  ['canplay','timeupdate','volumechange','loadedmetadata'].forEach(evt=>{" +
                "    el.addEventListener(evt,silenceEvt,true);" +
                "  });" +
                "  ['play','playing'].forEach(evt=>{" +
                "    el.addEventListener(evt,wakeEvt,true);" +
                "  });" +
                "  el.addEventListener('pause',()=>{ringIdx=0;if(window.BrowserCaptureBridge)window.BrowserCaptureBridge.onMediaPausedOrEnded();});" +
                "  el.addEventListener('ended',()=>{ringIdx=0;if(window.BrowserCaptureBridge)window.BrowserCaptureBridge.onMediaPausedOrEnded();});" +
                "}" +
                "function attachMedia(el){" +
                "  if(!el)return;" +
                "  bindSilenceEvents(el);" +
                "  forceSilenceDirect(el);" +
                "  if(connected.has(el))return;" +
                "  try{" +
                "    const ac=ensureCtx();" +
                "    const proc=ensureProcessor(ac);" +
                "    if(ac&&proc){" +
                "      const src=ac.createMediaElementSource(el);" +
                "      src.connect(proc);" +
                "      connected.add(el);" +
                "    }" +
                "  }catch(err){" +
                "    console.warn('attachMedia error:',err&&err.name?err.name:err,err&&err.message?err.message:'');" +
                "    forceSilenceDirect(el);" +
                "  }" +
                "}" +
                "function observeDocument(doc){" +
                "  if(!doc||observedDocs.has(doc))return;" +
                "  observedDocs.add(doc);" +
                "  const target=doc.documentElement||doc.body;" +
                "  if(!target)return;" +
                "  new MutationObserver((muts)=>{" +
                "    for(const m of muts){" +
                "      for(const n of m.addedNodes){" +
                "        if(n.tagName==='AUDIO'||n.tagName==='VIDEO')attachMedia(n);" +
                "        else if(n.tagName==='IFRAME')scanMedia();" +
                "        else if(n.querySelectorAll)n.querySelectorAll('audio,video,iframe').forEach(node=>{" +
                "          if(node.tagName==='IFRAME')scanMedia();else attachMedia(node);" +
                "        });" +
                "      }" +
                "    }" +
                "  }).observe(target,{childList:true,subtree:true});" +
                "}" +
                "const origPlay=HTMLMediaElement.prototype.play;" +
                "if(origPlay){" +
                "  HTMLMediaElement.prototype.play=function(){" +
                "    attachMedia(this);" +
                "    forceSilenceDirect(this);" +
                "    ensureCtx();" +
                "    return origPlay.apply(this,arguments);" +
                "  };" +
                "}" +
                "lockMediaVolumeProps();" +
                "['pointerdown','touchstart','click','keydown'].forEach(evt=>{" +
                "  document.addEventListener(evt,()=>{ensureCtx();enforceSilenceAll();},true);" +
                "});" +
                "function scanMedia(){" +
                "  const docs=[];" +
                "  collectAllDocuments(document,docs);" +
                "  for(let d=0;d<docs.length;d++){" +
                "    observeDocument(docs[d]);" +
                "    docs[d].querySelectorAll('audio,video').forEach(attachMedia);" +
                "  }" +
                "}" +
                "scanMedia();" +
                "setInterval(scanMedia,1000);" +
                "setInterval(enforceSilenceAll,400);" +
                "})();";
    }

    private int getCalculatedMixerHeightPx() {
        int totalHeight = splitVerticalRoot != null && splitVerticalRoot.getHeight() > 0
                ? splitVerticalRoot.getHeight()
                : getResources().getDisplayMetrics().heightPixels;
        int paddingTop = splitVerticalRoot != null ? splitVerticalRoot.getPaddingTop() : 0;
        int usable = Math.max(240, totalHeight - paddingTop - bottomBarHeightPx);
        return Math.max(180, Math.round(usable * mixerHeightRatio));
    }

    private void applyVerticalSplitLayout() {
        if (splitVerticalRoot == null || browserContainer == null || bottomStageContainer == null || mainWebViewContainer == null) {
            return;
        }

        if (bottomBarSpacer != null) {
            ViewGroup.LayoutParams spParams = bottomBarSpacer.getLayoutParams();
            if (spParams != null) {
                spParams.height = bottomBarHeightPx;
                bottomBarSpacer.setLayoutParams(spParams);
                bottomBarSpacer.setVisibility(bottomBarHeightPx > 0 ? View.VISIBLE : View.GONE);
            }
        }

        if (browserVolumeBar != null && browserVolumeBar.getLayoutParams() instanceof FrameLayout.LayoutParams) {
            FrameLayout.LayoutParams volParams = (FrameLayout.LayoutParams) browserVolumeBar.getLayoutParams();
            volParams.bottomMargin = dpToPx(CONTROL_BAR_HEIGHT_DP);
            browserVolumeBar.setLayoutParams(volParams);
        }

        LinearLayout.LayoutParams browserParams = (LinearLayout.LayoutParams) browserContainer.getLayoutParams();
        LinearLayout.LayoutParams stageParams = (LinearLayout.LayoutParams) bottomStageContainer.getLayoutParams();

        if (!mixerVisibleInWeb) {
            mainWebViewContainer.setVisibility(View.GONE);
            if (stageParams != null) {
                stageParams.width = ViewGroup.LayoutParams.MATCH_PARENT;
                stageParams.height = ViewGroup.LayoutParams.WRAP_CONTENT;
                stageParams.weight = 0f;
                bottomStageContainer.setLayoutParams(stageParams);
            }
            browserContainer.setVisibility(browserOpen ? View.VISIBLE : View.GONE);
            if (browserParams != null) {
                browserParams.height = 0;
                browserParams.weight = browserOpen ? 1f : 0f;
                browserContainer.setLayoutParams(browserParams);
            }
            return;
        }

        mainWebViewContainer.setVisibility(View.VISIBLE);
        if (!browserOpen) {
            browserContainer.setVisibility(View.GONE);
            if (browserParams != null) {
                browserParams.height = 0;
                browserParams.weight = 0f;
                browserContainer.setLayoutParams(browserParams);
            }
            if (stageParams != null) {
                stageParams.width = ViewGroup.LayoutParams.MATCH_PARENT;
                stageParams.height = 0;
                stageParams.weight = 1f;
                bottomStageContainer.setLayoutParams(stageParams);
            }
            return;
        }

        browserContainer.setVisibility(View.VISIBLE);
        if (browserParams != null) {
            browserParams.width = ViewGroup.LayoutParams.MATCH_PARENT;
            browserParams.height = 0;
            browserParams.weight = 1f;
            browserContainer.setLayoutParams(browserParams);
        }
        if (stageParams != null) {
            stageParams.width = ViewGroup.LayoutParams.MATCH_PARENT;
            stageParams.height = getCalculatedMixerHeightPx();
            stageParams.weight = 0f;
            bottomStageContainer.setLayoutParams(stageParams);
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
        attachMixerBridgeIfReady();
        if (browserWebView != null) {
            browserWebView.onResume();
        }
        applyVerticalSplitLayout();
        notifyNativeUsbDevicesChanged();
    }

    @Override
    public void onPause() {
        super.onPause();
        if (browserWebView != null && !keepBrowserMediaAlive) {
            browserWebView.onPause();
        }
        if (keepBrowserMediaAlive && bridge != null && bridge.getWebView() != null) {
            notifyMixerResumeAudioEngine();
        }
    }

    private void notifyMixerResumeAudioEngine() {
        evalMixerJs(
                "if(typeof window.resumeAudioEngine==='function'){window.resumeAudioEngine();}" +
                        "if(typeof window.refreshAudioOutputRoute==='function'){window.refreshAudioOutputRoute();}"
        );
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
                            notifyMixerResumeAudioEngine();
                        }
                    })
                    .build();
            audioManager.requestAudioFocus(audioFocusRequest);
        } else {
            audioManager.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && audioDeviceCallback == null) {
            audioDeviceCallback = new AudioDeviceCallback() {
                @Override
                public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
                    if (bridge != null && bridge.getWebView() != null) {
                        notifyNativeUsbDevicesChanged();
                    }
                }

                @Override
                public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
                    if (removedDevices != null) {
                        for (AudioDeviceInfo dev : removedDevices) {
                            if (isUsbAudioDevice(dev)) {
                                clearUsbDeviceCanceled(buildUsbDeviceKey(dev));
                            }
                        }
                    }
                    if (bridge != null && bridge.getWebView() != null) {
                        notifyNativeUsbDevicesChanged();
                    }
                }
            };
            audioManager.registerAudioDeviceCallback(audioDeviceCallback, mainHandler);
        }
    }

    private boolean isUsbAudioDevice(@Nullable AudioDeviceInfo dev) {
        if (dev == null) return false;
        int t = dev.getType();
        return t == AudioDeviceInfo.TYPE_USB_DEVICE
                || t == AudioDeviceInfo.TYPE_USB_ACCESSORY
                || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && t == AudioDeviceInfo.TYPE_USB_HEADSET);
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
            if (isUsbAudioDevice(dev)) {
                hasUsb = true;
                usbName = dev.getProductName() != null ? dev.getProductName().toString() : "USB Audio Interface";
                usbKey = buildUsbDeviceKey(dev);
                sampleRate = extractSampleRate(dev);
                break;
            } else if (dev.getType() == AudioDeviceInfo.TYPE_WIRED_HEADSET) {
                hasWired = true;
            }
        }

        if (!hasUsb) {
            for (AudioDeviceInfo dev : outputs) {
                if (isUsbAudioDevice(dev)) {
                    hasUsb = true;
                    usbName = dev.getProductName() != null ? dev.getProductName().toString() : "USB DAC / Interface";
                    usbKey = buildUsbDeviceKey(dev);
                    sampleRate = extractSampleRate(dev);
                    break;
                } else if (dev.getType() == AudioDeviceInfo.TYPE_WIRED_HEADSET
                        || dev.getType() == AudioDeviceInfo.TYPE_WIRED_HEADPHONES) {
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
                if (browserOpen && browserWebView != null && browserWebView.canGoBack()) {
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
            WebView mixerWebView = bridge != null ? bridge.getWebView() : null;
            if (mixerWebView != null) {
                mixerWebView.evaluateJavascript(script, null);
            }
        });
    }

    private final class BrowserCaptureBridge {
        @JavascriptInterface
        public void onPcmBase64(String base64Pcm, int sampleRate, int channels) {
            if (base64Pcm == null || base64Pcm.isEmpty()) return;
            runOnUiThreadSafe(() -> mixerBridge.forwardBrowserPcm(base64Pcm, sampleRate, channels));
        }

        @JavascriptInterface
        public void onMediaPausedOrEnded() {
            runOnUiThreadSafe(mixerBridge::notifyBrowserMediaStopped);
        }
    }

    private final class MixerBridge {
        @JavascriptInterface
        public void setMixerVisible(boolean visible) {
            runOnUiThreadSafe(() -> {
                mixerVisibleInWeb = visible;
                if (visible) {
                    browserOpen = true;
                }
                applyVerticalSplitLayout();
            });
        }

        @JavascriptInterface
        public void setMixerHeightRatio(float ratio) {
            runOnUiThreadSafe(() -> {
                mixerHeightRatio = Math.max(MIN_MIXER_RATIO, Math.min(MAX_MIXER_RATIO, ratio));
                applyVerticalSplitLayout();
            });
        }

        @JavascriptInterface
        public void openBrowser(String url) {
            runOnUiThreadSafe(() -> {
                browserOpen = true;
                applyVerticalSplitLayout();
                if (browserWebView != null && url != null && !url.trim().isEmpty()) {
                    String target = url.trim();
                    if (!target.startsWith("http://") && !target.startsWith("https://")) {
                        target = "https://" + target;
                    }
                    browserWebView.loadUrl(target);
                }
            });
        }

        @JavascriptInterface
        public void closeBrowser() {
            runOnUiThreadSafe(() -> {
                browserOpen = false;
                mixerVisibleInWeb = true;
                applyVerticalSplitLayout();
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
            updateNativeBrowserVolumeUi(safeVolume);
            evalMixerJs(
                    "if(typeof window.syncChannel3FromBrowserVolume==='function'){window.syncChannel3FromBrowserVolume(" + safeVolume + ");}" +
                            "else if(typeof window.onNativeBrowserVolume==='function'){window.onNativeBrowserVolume(" + safeVolume + ");}"
            );
        }

        @JavascriptInterface
        public void notifyBrowserMediaStopped() {
            evalMixerJs(
                    "if(typeof window.stopBrowserPcm==='function'){window.stopBrowserPcm();}" +
                            "else if(typeof window.softStopBrowserPcm==='function'){window.softStopBrowserPcm();}"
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

        WebView capWebView = this.bridge != null ? this.bridge.getWebView() : null;
        if (capWebView != null) {
            try {
                capWebView.removeJavascriptInterface("AndroidBridge");
            } catch (Exception ignored) {}
        }

        if (browserWebView != null) {
            ViewGroup parent = (ViewGroup) browserWebView.getParent();
            if (parent != null) {
                parent.removeView(browserWebView);
            }
            browserWebView.stopLoading();
            browserWebView.setWebViewClient(null);
            browserWebView.setWebChromeClient(null);
            browserWebView.removeJavascriptInterface("BrowserCaptureBridge");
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
                Intent stopIntent = new Intent(this, MediaCaptureService.class);
                stopIntent.setAction(MediaCaptureService.ACTION_STOP);
                startService(stopIntent);
            } catch (Exception ignored) {}
        }

        super.onDestroy();
    }
}
