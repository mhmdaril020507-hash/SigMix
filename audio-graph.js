(() => {
  'use strict';

  const CHANNEL_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  let audioCtx = null;
  let masterGain = null;
  let echoDelay = null;
  let echoFeedback = null;
  let echoSendBus = null;
  let reverbSendBus = null;
  let chorusSendBus = null;
  let browserJitterPresetSec = 0.25;

  let browserPcmQueue = [];
  let browserPcmTimer = null;
  let browserNextPlayTime = 0;

  const channels = new Map();
  const streamSourcesByChannel = new Map();

  function faderToGain(valuePct) {
    const pct = Math.max(0, Math.min(100, Number(valuePct) || 0));
    if (pct <= 0) return 0;
    // Skala eksponensial halus dengan 78% mendekati 1.0 (0 dB)
    return Math.pow(pct / 78, 1.7);
  }

  function createSimpleImpulse(ctx, durationSec = 1.2, decay = 2.2) {
    const rate = ctx.sampleRate || 48000;
    const length = Math.max(1, Math.floor(rate * durationSec));
    const buffer = ctx.createBuffer(2, length, rate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  function ensureContext() {
    if (audioCtx && audioCtx.state !== 'closed') return audioCtx;

    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return null;

    audioCtx = new AudioContextCtor({ latencyHint: 'interactive' });

    masterGain = audioCtx.createGain();
    masterGain.gain.value = faderToGain(82);
    masterGain.connect(audioCtx.destination);

    // Bus Echo (default 0 agar tidak ada efek tersembunyi saat awal)
    echoSendBus = audioCtx.createGain();
    echoSendBus.gain.value = 0;
    echoDelay = audioCtx.createDelay(2.0);
    echoDelay.delayTime.value = 0.28;
    echoFeedback = audioCtx.createGain();
    echoFeedback.gain.value = 0.35;

    echoSendBus.connect(echoDelay);
    echoDelay.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoDelay.connect(masterGain);

    // Bus Reverb sederhana (default 0)
    reverbSendBus = audioCtx.createGain();
    reverbSendBus.gain.value = 0;
    const reverbNode = audioCtx.createConvolver();
    reverbNode.buffer = createSimpleImpulse(audioCtx);
    reverbSendBus.connect(reverbNode);
    reverbNode.connect(masterGain);

    // Bus Chorus sederhana (default 0)
    chorusSendBus = audioCtx.createGain();
    chorusSendBus.gain.value = 0;
    const chorusDelay = audioCtx.createDelay(0.1);
    chorusDelay.delayTime.value = 0.022;
    const chorusLfo = audioCtx.createOscillator();
    const chorusDepth = audioCtx.createGain();
    chorusLfo.frequency.value = 0.8;
    chorusDepth.gain.value = 0.005;
    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorusDelay.delayTime);
    chorusLfo.start();
    chorusSendBus.connect(chorusDelay);
    chorusDelay.connect(masterGain);

    CHANNEL_IDS.forEach(id => {
      const prev = channels.get(id);
      const initialFader = prev ? prev.faderValue : (id === 5 ? 82 : 78);
      const initialPan = prev ? prev.panValue : 0;
      const initialMuted = prev ? prev.muted : false;
      const initialSolo = prev ? prev.solo : false;
      const initialDimmed = prev ? prev.dimmed : false;
      const initialSends = prev
        ? { ...prev.sends }
        : { echo: 0, reverb: 0, chorus: 0 };

      const inputGain = audioCtx.createGain();
      const faderGain = audioCtx.createGain();
      const panner =
        typeof audioCtx.createStereoPanner === 'function'
          ? audioCtx.createStereoPanner()
          : null;

      const echoGain = audioCtx.createGain();
      echoGain.gain.value = initialSends.echo;

      const reverbGain = audioCtx.createGain();
      reverbGain.gain.value = initialSends.reverb;

      const chorusGain = audioCtx.createGain();
      chorusGain.gain.value = initialSends.chorus;

      faderGain.gain.value = faderToGain(initialFader);

      if (panner) {
        panner.pan.value = Math.max(-1, Math.min(1, initialPan / 100));
        inputGain.connect(faderGain);
        faderGain.connect(panner);
        panner.connect(masterGain);
      } else {
        inputGain.connect(faderGain);
        faderGain.connect(masterGain);
      }

      // Send efek dipasang SETELAH faderGain agar ikut ter-mute saat channel di-mute
      faderGain.connect(echoGain);
      echoGain.connect(echoSendBus);

      faderGain.connect(reverbGain);
      reverbGain.connect(reverbSendBus);

      faderGain.connect(chorusGain);
      chorusGain.connect(chorusSendBus);

      channels.set(id, {
        id,
        inputGain,
        faderGain,
        panner,
        echoGain,
        reverbGain,
        chorusGain,
        faderValue: initialFader,
        panValue: initialPan,
        muted: initialMuted,
        solo: initialSolo,
        dimmed: initialDimmed,
        sends: initialSends
      });
    });

    recalcSoloAndMute();
    return audioCtx;
  }

  function recalcSoloAndMute() {
    if (!audioCtx || !masterGain) return;
    const anySolo = [...channels.values()].some(ch => ch.id !== 5 && ch.solo);
    const now = audioCtx.currentTime;

    channels.forEach(ch => {
      if (ch.id === 5) {
        const baseMaster = ch.muted ? 0 : faderToGain(ch.faderValue);
        const dimFactor = ch.dimmed ? 0.25 : 1.0;
        masterGain.gain.setTargetAtTime(baseMaster * dimFactor, now, 0.015);
        return;
      }

      const audibleBySolo = !anySolo || ch.solo;
      const targetGain = ch.muted || !audibleBySolo ? 0 : faderToGain(ch.faderValue);
      ch.faderGain.gain.setTargetAtTime(targetGain, now, 0.015);
    });

    const ch3 = channels.get(3);
    if (ch3 && (ch3.muted || ch3.faderValue <= 0)) {
      window.softStopBrowserPcm();
    }
  }

  function drainBrowserPcmQueue() {
    const ch3 = channels.get(3);
    if (!audioCtx || !ch3 || ch3.muted || ch3.faderValue <= 0) {
      browserPcmQueue = [];
      browserNextPlayTime = 0;
      return;
    }

    const now = audioCtx.currentTime;
    if (browserNextPlayTime < now || browserNextPlayTime - now > 0.6) {
      browserNextPlayTime = now + 0.02;
    }

    let drained = 0;
    while (browserPcmQueue.length > 0 && drained < 3) {
      const item = browserPcmQueue.shift();
      if (!item) break;

      let raw = '';
      try {
        raw = atob(item.base64);
      } catch (_) {
        continue;
      }

      const lenSamples = Math.floor(raw.length / 2);
      if (lenSamples <= 0) continue;

      const int16 = new Int16Array(lenSamples);
      const view = new DataView(int16.buffer);
      for (let i = 0; i < lenSamples; i++) {
        view.setInt16(i * 2, (raw.charCodeAt(i * 2 + 1) << 8) | raw.charCodeAt(i * 2), true);
      }

      const numCh = item.channels === 2 ? 2 : 1;
      const frames = Math.floor(lenSamples / numCh);
      if (frames <= 0) continue;

      const rate = item.sampleRate || 48000;
      const audioBuf = audioCtx.createBuffer(numCh, frames, rate);
      for (let c = 0; c < numCh; c++) {
        const outData = audioBuf.getChannelData(c);
        for (let f = 0; f < frames; f++) {
          outData[f] = int16[f * numCh + c] / 32768;
        }
      }

      const src = audioCtx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(ch3.inputGain);
      src.start(browserNextPlayTime);

      browserNextPlayTime += audioBuf.duration;
      drained += 1;
    }
  }

  window.pushBrowserPcm = function pushBrowserPcm(base64Audio, sampleRate = 48000, channelsCount = 1) {
    if (!base64Audio) return;
    window.resumeAudioEngine().then(() => {
      const ch3 = channels.get(3);
      if (!ch3 || ch3.muted || ch3.faderValue <= 0) return;

      browserPcmQueue.push({
        base64: base64Audio,
        sampleRate,
        channels: channelsCount
      });

      if (browserPcmQueue.length > 24) {
        browserPcmQueue.splice(0, browserPcmQueue.length - 12);
      }

      if (!browserPcmTimer) {
        const intervalMs = Math.max(15, Math.min(80, Math.round(browserJitterPresetSec * 120)));
        browserPcmTimer = setInterval(() => {
          if (browserPcmQueue.length === 0) {
            clearInterval(browserPcmTimer);
            browserPcmTimer = null;
            return;
          }
          drainBrowserPcmQueue();
        }, intervalMs);
      }
    });
  };

  window.softStopBrowserPcm = function softStopBrowserPcm() {
    browserPcmQueue = [];
    browserNextPlayTime = 0;
    if (browserPcmTimer) {
      clearInterval(browserPcmTimer);
      browserPcmTimer = null;
    }
  };

  window.stopBrowserPcm = window.softStopBrowserPcm;

  window.resumeAudioEngine = async function resumeAudioEngine() {
    const ctx = ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (_) {}
    }
    return ctx;
  };

  window.setBrowserJitterPreset = function setBrowserJitterPreset(seconds) {
    const parsed = Number(seconds);
    if (Number.isFinite(parsed) && parsed > 0) {
      browserJitterPresetSec = parsed;
    }
    return browserJitterPresetSec;
  };

  window.refreshAudioOutputRoute = async function refreshAudioOutputRoute() {
    await window.resumeAudioEngine();
    recalcSoloAndMute();
    return {
      ok: true,
      browserJitterPresetSec
    };
  };

  window.MixerAudioGraph = {
    async connectMediaElement(channelId, mediaEl) {
      if (!mediaEl) return null;
      const ctx = await window.resumeAudioEngine();
      const ch = channels.get(Number(channelId));
      if (!ctx || !ch) return null;

      if (!mediaEl.__sigitalllSourceNode || mediaEl.__sigitalllSourceCtx !== ctx) {
        try {
          mediaEl.__sigitalllSourceNode = ctx.createMediaElementSource(mediaEl);
          mediaEl.__sigitalllSourceCtx = ctx;
        } catch (_) {
          return ch;
        }
      }

      try {
        mediaEl.__sigitalllSourceNode.disconnect();
      } catch (_) {}

      mediaEl.__sigitalllSourceNode.connect(ch.inputGain);
      return ch;
    },
    async connectStream(channelId, stream) {
      if (!stream) return null;
      const ctx = await window.resumeAudioEngine();
      const chId = Number(channelId);
      const ch = channels.get(chId);
      if (!ctx || !ch) return null;

      const prevSrc = streamSourcesByChannel.get(chId);
      if (prevSrc) {
        try {
          prevSrc.disconnect();
        } catch (_) {}
      }

      const src = ctx.createMediaStreamSource(stream);
      src.connect(ch.inputGain);
      streamSourcesByChannel.set(chId, src);
      return src;
    },
    setChannelFader(channelId, valuePct) {
      const ch = channels.get(Number(channelId));
      if (!ch) return;
      ch.faderValue = Math.max(0, Math.min(100, Number(valuePct) || 0));
      recalcSoloAndMute();
    },
    setChannelPan(channelId, panVal) {
      const ch = channels.get(Number(channelId));
      if (!ch) return;
      const clamped = Math.max(-100, Math.min(100, Number(panVal) || 0));
      ch.panValue = clamped;
      if (ch.panner && audioCtx) {
        ch.panner.pan.setTargetAtTime(clamped / 100, audioCtx.currentTime, 0.015);
      }
    },
    setChannelToggle(channelId, toggleType, active) {
      const ch = channels.get(Number(channelId));
      if (!ch) return;
      const isOn = Boolean(active);
      if (toggleType === 'mute') {
        ch.muted = isOn;
      } else if (toggleType === 'solo') {
        if (ch.id === 5) {
          ch.dimmed = isOn;
        } else {
          ch.solo = isOn;
        }
      }
      recalcSoloAndMute();
    },
    setChannelSend(channelId, fxName, pctValue) {
      const ch = channels.get(Number(channelId));
      if (!ch) return;
      const amt = Math.max(0, Math.min(1, (Number(pctValue) || 0) / 100));
      if (!['echo', 'reverb', 'chorus'].includes(fxName)) return;

      ch.sends[fxName] = amt;
      if (!audioCtx) return;

      const targetNode =
        fxName === 'echo' ? ch.echoGain : fxName === 'reverb' ? ch.reverbGain : ch.chorusGain;
      if (targetNode) {
        targetNode.gain.setTargetAtTime(amt, audioCtx.currentTime, 0.015);
      }

      // Aktifkan bus send utama jika ada minimal satu channel yang mengirim sinyal ke efek tersebut
      const anySendActive = [...channels.values()].some(c => (c.sends[fxName] || 0) > 0);
      const busGain =
        fxName === 'echo' ? echoSendBus : fxName === 'reverb' ? reverbSendBus : chorusSendBus;
      const defaultBusAmount = fxName === 'echo' ? 0.25 : fxName === 'reverb' ? 0.2 : 0.15;
      if (busGain) {
        busGain.gain.setTargetAtTime(anySendActive ? defaultBusAmount : 0, audioCtx.currentTime, 0.015);
      }
    },
    getState() {
      return {
        contextState: audioCtx ? audioCtx.state : 'uninitialized',
        browserJitterPresetSec
      };
    }
  };
})();
