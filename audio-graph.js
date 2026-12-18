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

  function faderToGain(valuePct) {
    const pct = Math.max(0, Math.min(100, Number(valuePct) || 0));
    if (pct <= 0) return 0;
    // Skala logaritmik halus dengan 78% mendekati 1.0 (0 dB)
    return Math.pow(pct / 78, 1.7);
  }

  function ensureContext() {
    if (audioCtx) return audioCtx;

    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return null;

    audioCtx = new AudioContextCtor({ latencyHint: 'interactive' });

    masterGain = audioCtx.createGain();
    masterGain.gain.value = faderToGain(82);
    masterGain.connect(audioCtx.destination);

    // Bus Sends sederhana (Echo & Reverb/Chorus) ke Master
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

    reverbSendBus = audioCtx.createGain();
    reverbSendBus.gain.value = 0.2;
    reverbSendBus.connect(masterGain);

    chorusSendBus = audioCtx.createGain();
    chorusSendBus.gain.value = 0.15;
    chorusSendBus.connect(masterGain);

    CHANNEL_IDS.forEach(id => {
      const inputGain = audioCtx.createGain();
      const faderGain = audioCtx.createGain();
      const panner =
        typeof audioCtx.createStereoPanner === 'function'
          ? audioCtx.createStereoPanner()
          : null;

      const echoGain = audioCtx.createGain();
      echoGain.gain.value = 0;

      const reverbGain = audioCtx.createGain();
      reverbGain.gain.value = 0;

      const chorusGain = audioCtx.createGain();
      chorusGain.gain.value = 0;

      faderGain.gain.value = id === 5 ? faderToGain(82) : faderToGain(78);

      if (panner) {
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
        faderValue: id === 5 ? 82 : 78,
        muted: false,
        solo: false,
        dimmed: false
      });
    });

    return audioCtx;
  }

  function recalcSoloAndMute() {
    if (!audioCtx) return;
    const anySolo = [...channels.values()].some(ch => ch.id !== 5 && ch.solo);

    channels.forEach(ch => {
      if (ch.id === 5) {
        const baseMaster = ch.muted ? 0 : faderToGain(ch.faderValue);
        const dimFactor = ch.dimmed ? 0.25 : 1.0;
        masterGain.gain.setTargetAtTime(baseMaster * dimFactor, audioCtx.currentTime, 0.015);
        return;
      }

      const audibleBySolo = !anySolo || ch.solo;
      const targetGain = ch.muted || !audibleBySolo ? 0 : faderToGain(ch.faderValue);
      ch.faderGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.015);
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

      if (!mediaEl.__sigitalllSourceNode) {
        mediaEl.__sigitalllSourceNode = ctx.createMediaElementSource(mediaEl);
      }
      mediaEl.__sigitalllSourceNode.connect(ch.inputGain);
      return ch;
    },
    async connectStream(channelId, stream) {
      if (!stream) return null;
      const ctx = await window.resumeAudioEngine();
      const ch = channels.get(Number(channelId));
      if (!ctx || !ch) return null;

      const src = ctx.createMediaStreamSource(stream);
      src.connect(ch.inputGain);
      return src;
    },
    setChannelFader(channelId, valuePct) {
      const ch = channels.get(Number(channelId));
      if (!ch) return;
      ch.faderValue = Number(valuePct) || 0;
      recalcSoloAndMute();
    },
    setChannelPan(channelId, panVal) {
      const ch = channels.get(Number(channelId));
      if (!ch || !ch.panner) return;
      const clamped = Math.max(-1, Math.min(1, (Number(panVal) || 0) / 100));
      ch.panner.pan.setTargetAtTime(clamped, audioCtx ? audioCtx.currentTime : 0, 0.015);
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
      if (!ch || !audioCtx) return;
      const amt = Math.max(0, Math.min(1, (Number(pctValue) || 0) / 100));
      if (fxName === 'echo') {
        ch.echoGain.gain.setTargetAtTime(amt, audioCtx.currentTime, 0.015);
      } else if (fxName === 'reverb') {
        ch.reverbGain.gain.setTargetAtTime(amt, audioCtx.currentTime, 0.015);
      } else if (fxName === 'chorus') {
        ch.chorusGain.gain.setTargetAtTime(amt, audioCtx.currentTime, 0.015);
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
