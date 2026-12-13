# Sigitalll Mixer — Web & Android Audio Mixer

Aplikasi konsol audio mixer berbasis web (Web Audio API) yang diintegrasikan dengan aplikasi Android (Capacitor + `MainActivity` + `MediaCaptureService`), lengkap dengan kontrol kanal, efek/insert, metering real-time, audio browser ke Channel 3, dan pengaturan latensi/USB.

## Fitur Utama

- **Multi-Channel & Master Routing:** Mendukung kanal input/sumber audio (Mic 1–2, Browser/Stream Ch 3, Player Ch 4, PAD/Soundboard Ch 6, Guest Ch 11) serta Master output (Ch 5).
- **Efek & Insert Real-Time:** Dilengkapi kontrol efek (Echo, Reverb, Chorus, Harmonics), insert kanal, noise gate pada input mic, dan auto-ducking.
- **Metering Responsif:** Indikator level stereo (L/R) dengan *ballistics* cepat saat naik dan turun perlahan, serta indikator *clip*.
- **Integrasi Browser & Android (`MainActivity` + `MediaCaptureService`):**
  - *Split-view* browser tersemat yang meneruskan audio media ke Channel 3 via jembatan PCM.
  - Sinkronisasi volume dua arah antara fader Channel 3 dan kontrol volume browser.
  - Dukungan deteksi perangkat audio/USB dan *foreground service* (`MediaCaptureService`) agar audio tetap berjalan stabil.
- **Dialog Pengaturan Audio:** Konfigurasi buffer, *sample rate*, *transfer length*, mode buffer, prioritas CPU, kalibrasi, dan uji latensi.

## Struktur Proyek

```text
├── index.html                  # Antarmuka utama mixer & dialog audio
├── ...js                     # Logika Web Audio mixer, meter, efek, dan dialog audio
└── android/
    └── app/src/main/java/com/sigitalll/mixer/
        ├── MainActivity.java         # Split-view WebView, audio focus, & JS bridge
        └── MediaCaptureService.java  # Foreground service media playback
