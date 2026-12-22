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

    // Bus Echo
    echoSendBus = audioCtx.createGain();
    echoSendBus.gain.value = 0.25;
    echoDelay = audioCtx.createDelay(2.0);
    echoDelay.delayTime.value = 0.28;
    echoFeedback = audioCtx.createGain();
    echoFeedback.gain.value = 0.35;

    echoSendBus.connect(echoDelay);
    echoDelay.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoDelay.connect(masterGain);

    // Bus Reverb sederhana
    reverbSendBus = audioCtx.createGain();
    reverbSendBus.gain.value = 0.2;
    const reverbNode = audioCtx.createConvolver();
    reverbNode.buffer = createSimpleImpulse(audioCtx);
    reverbSendBus.connect(reverbNode);
    reverbNode.connect(masterGain);

    // Bus Chorus sederhana
    chorusSendBus = audioCtx.createGain();
    chorusSendBus.gain.value = 0.15;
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

      inputGain.connect(echoGain);
      echoGain.connect(echoSendBus);

      inputGain.connect(reverbGain);
      reverbGain.connect(reverbSendBus);

      inputGain.connect(chorusGain);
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
  }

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
    },
    getState() {
      return {
        contextState: audioCtx ? audioCtx.state : 'uninitialized',
        browserJitterPresetSec
      };
    }
  };
})();
