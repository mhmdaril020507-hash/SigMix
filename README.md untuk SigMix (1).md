# SigMix — Web & Android Audio Mixer

**SigMix** adalah konsol mixing audio digital berbasis web (Web Audio API) yang terintegrasi dengan aplikasi Android (Capacitor + `MainActivity` + `MediaCaptureService`). Dirancang untuk kebutuhan *live streaming*, podcast, karaoke, dan kontrol audio harian dengan latensi rendah, routing fleksibel, serta metering real-time.

---

## ✨ Fitur Utama

- **Multi-Channel & Master Routing:** Mendukung kanal Mic 1 & Mic 2, Browser/Stream (Channel 3), Audio Player (Channel 4), PAD/Soundboard (Channel 6), Guest (Channel 11), serta Master Output (Channel 5).
- **Efek & Insert Real-Time:** Kontrol efek vokal/instrumen (Echo, Reverb, Chorus, Harmonics), insert kanal (Strip, Tune, Dist, Mega, Trem, Pan, Trans, EQ, Wide, Duck), noise gate otomatis pada input mic, dan auto-ducking.
- **Metering Dual Stereo Responsif:** Indikator level L/R dengan *ballistics* naik cepat dan turun perlahan, dilengkapi indikator *clip* pada setiap kanal maupun Master.
- **Integrasi Browser & Android (`MainActivity` + `MediaCaptureService`):**
  - *Split-view* browser tersemat yang menangkap dan meneruskan audio media secara langsung ke Channel 3 via jembatan PCM.
  - Sinkronisasi volume dua arah antara fader Channel 3 dan kontrol volume browser.
  - Deteksi perangkat audio & interface USB otomatis, serta dukungan *foreground service* (`MediaCaptureService`) agar pemutaran audio tetap stabil.
- **Pengaturan Audio & Latensi Lanjutan:** Dialog konfigurasi ukuran buffer, *sample rate*, *transfer length*, prioritas CPU, kalibrasi, serta uji latensi *round-trip*.
- **Kustomisasi Label Kanal:** Klik ganda pada label bawah kanal untuk mengganti nama dan warna latar belakang sesuai kebutuhan sesi mixing.

---

## 📁 Struktur Proyek

```text
├── index.html                  # Antarmuka utama konsol SigMix & dialog audio
├── mixer.js                    # Mesin Web Audio API, routing, efek, gate, & meter
├── audio-dialog.js             # Logika dialog pengaturan buffer, USB, & kalibrasi
└── android/
    └── app/src/main/
        ├── AndroidManifest.xml
        └── java/com/sigitalll/mixer/
            ├── MainActivity.java         # Split-view WebView, audio focus, & JS bridge
            └── MediaCaptureService.java  # Foreground service media playback
```

---

## 🚀 Cara Menjalankan

### 1. Mode Web / Browser
1. Jalankan proyek melalui *local server* (atau buka via `https://` / `localhost` agar izin mikrofon dapat digunakan).
2. Klik tombol **Start Audio** untuk mengaktifkan mesin audio.
3. Hubungkan mikrofon, muat file audio ke Player (Channel 4) atau PAD (Channel 6), lalu atur fader, pan, efek, dan insert sesuai kebutuhan.

### 2. Mode Aplikasi Android (Capacitor)
1. Pastikan nama aplikasi di `android/app/src/main/res/values/strings.xml` diatur menjadi **SigMix**:
   ```xml
   <string name="app_name">SigMix</string>
   ```
2. Pastikan izin berikut terdaftar di `AndroidManifest.xml`:
   ```xml
   <uses-permission android:name="android.permission.RECORD_AUDIO" />
   <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
   <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
   <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
   ```
3. Daftarkan `MediaCaptureService` di dalam tag `<application>` pada `AndroidManifest.xml`:
   ```xml
   <service
       android:name=".MediaCaptureService"
       android:foregroundServiceType="mediaPlayback"
       android:exported="false" />
   ```
4. Sinkronkan aset web ke Android (`npx cap sync android`), lalu *build* atau jalankan melalui Android Studio.

---

## 💡 Tips Penggunaan
- **Mencegah Feedback:** Gunakan *headset* atau *earphone* saat memonitor input mikrofon atau USB interface agar suara output tidak masuk kembali ke mikrofon.
- **Optimasi Latensi:** Sesuaikan ukuran buffer dan mode *Fast/Low* pada menu **Audio** sesuai kemampuan perangkat agar respons tetap gesit tanpa *dropout*.