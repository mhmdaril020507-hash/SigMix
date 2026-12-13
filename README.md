# SigMix

**SigMix** adalah konsol audio mixer berbasis web dan aplikasi Android yang dirancang untuk mencampur audio *real-time*, mengatur efek serta *insert* kanal, memantau level stereo, meneruskan audio dari browser ke kanal mixer, serta mengelola pengaturan latensi dan perangkat audio.

## Fitur Utama

- **Kontrol Kanal & Routing Audio:** Mengelola kanal input dan sumber audio (seperti Mic, Browser/Stream, Player, PAD/Soundboard, hingga kanal tamu/master) beserta fader, efek, dan *insert*.
- **Pemrosesan & Efek Real-Time:** Dilengkapi pengaturan efek audio, *insert* kanal, dan penyesuaian performa/latensi.
- **Metering Stereo:** Indikator level audio *real-time* untuk membantu memantau keseimbangan sinyal dan mencegah *clipping*.
- **Integrasi Browser & Android:**
  - Browser tersemat (*split-view*) dengan jembatan transfer audio PCM ke kanal mixer.
  - Sinkronisasi volume antara kontrol browser dan mixer.
  - Dukungan perangkat audio/USB dan *foreground service* agar pemutaran/pemrosesan media tetap berjalan.
- **Dialog Pengaturan Audio:** Pengaturan *buffer size*, *sample rate*, *transfer length*, mode buffer, prioritas CPU, kalibrasi, dan uji latensi.

## Struktur Proyek

```text
├── index.html                  # Antarmuka utama mixer & dialog pengaturan
├── app.js                      # Logika utama aplikasi & mesin audio
├── audio-dialog.css / .js      # Tampilan & logika dialog pengaturan audio
├── echo-detail.*               # Kontrol & tampilan detail efek Echo
├── pad-panel.*                 # Panel & routing PAD / soundboard
├── labels-dock.*               # Pengaturan label kanal
├── settings.js / mixer-init.js # Inisialisasi & pengaturan mixer
├── styles.css                  # Gaya antarmuka utama
├── capacitor.config.json       # Konfigurasi Capacitor (webDir & appId)
├── package.json                # Dependensi & skrip build web
└── android/                    # Proyek Android & workflow build APK
