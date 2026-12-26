(function () {
  const padPanel = document.getElementById("padDetailPanel");
  const padGrid = document.getElementById("padGrid");
  const padCloseBtn = document.getElementById("padCloseBtn");
  const padEditModeBtn = document.getElementById("padEditModeBtn");
  const padStopAllBtn = document.getElementById("padStopAllBtn");
  const padHintText = document.getElementById("padHintText");
  const padMasterVol = document.getElementById("padMasterVolume");
  const padMasterVolVal = document.getElementById("padMasterVolVal");

  if (!padPanel || !padGrid) return;

  function ensurePadDockActiveStyle() {
    if (document.getElementById("sigitalllPadDockStyle")) return;
    const style = document.createElement("style");
    style.id = "sigitalllPadDockStyle";
    style.textContent = `
      [data-dock-tab="pad"].pad-dock-active,
      [data-dock-tab="pad"].pad-dock-active * {
        color: #ffffff !important;
      }
      [data-dock-tab="pad"].pad-dock-active {
        background: #3a86ff !important;
        border-color: #5ea0ff !important;
        box-shadow: 0 0 12px rgba(58, 134, 255, 0.55) !important;
      }
      [data-dock-tab="pad"]:not(.pad-dock-active) {
        background: transparent;
      }
    `;
    document.head.appendChild(style);
  }

  ensurePadDockActiveStyle();

  const padSlotFileInput = document.createElement("input");
  padSlotFileInput.type = "file";
  padSlotFileInput.accept = "audio/*";
  padSlotFileInput.hidden = true;
  document.body.appendChild(padSlotFileInput);

  const LONG_PRESS_MS = 600;
  const DRAG_THRESHOLD_PX = 10;

  const BANK_DATA = {
    A: [
      { id: "A1", name: "Tepuk Tangan", sub: "Apresiasi / Intro", mode: "ONE", color: "#c7fa54", synth: "applause" },
      { id: "A2", name: "Ketawa Ngakak", sub: "Reaksi Lucu", mode: "ONE", color: "#3a86ff", synth: "laugh" },
      { id: "A3", name: "Ba-Dum-Tss", sub: "Punchline / Jokes", mode: "ONE", color: "#f59e0b", synth: "rimshot" },
      { id: "A4", name: "Gift / Cha-Ching", sub: "Saweran Masuk", mode: "ONE", color: "#10b981", synth: "chaching" },
      { id: "A5", name: "Kaget / Gasp!", sub: "Plot Twist", mode: "ONE", color: "#ef4444", synth: "gasp" },
      { id: "A6", name: "Womp Womp", sub: "Gagal / Zonk", mode: "ONE", color: "#a855f7", synth: "sad_trombone" },
      { id: "A7", name: "Jangkrik...", sub: "Hening / Garing", mode: "LOOP", color: "#06b6d4", synth: "cricket" },
      { id: "A8", name: "Airhorn Hype", sub: "Semangat / PK", mode: "ONE", color: "#f97316", synth: "airhorn" },
      { id: "A9", name: "Ting! Notif", sub: "Sapa Penonton", mode: "ONE", color: "#ec4899", synth: "ding" },
      { id: "A10", name: "Whoosh!", sub: "Pindah Topik", mode: "ONE", color: "#8b5cf6", synth: "whoosh" },
      { id: "A11", name: "Vine Boom", sub: "Tatapan Serius", mode: "ONE", color: "#e11d48", synth: "boom" },
      { id: "A12", name: "Tambah Audio", sub: "Dari file HP", mode: "ONE", color: "#c7fa54", empty: true }
    ],
    B: [
      { id: "B1", name: "PK Battle Horn", sub: "Mulai Duel PK", mode: "ONE", color: "#ef4444", synth: "airhorn" },
      { id: "B2", name: "Sorak Ramai", sub: "Penonton Hype", mode: "ONE", color: "#c7fa54", synth: "applause" },
      { id: "B3", name: "Coin Drop", sub: "Tap-Tap Layar", mode: "ONE", color: "#10b981", synth: "chaching" },
      { id: "B4", name: "DJ Siren", sub: "Transisi Lagu", mode: "LOOP", color: "#3a86ff", synth: "siren" },
      { id: "B5", name: "Laser Pew", sub: "Efek Cepat", mode: "ONE", color: "#06b6d4", synth: "laser" },
      { id: "B6", name: "Dramatic Hit", sub: "Pengumuman", mode: "ONE", color: "#f59e0b", synth: "boom" },
      { id: "B7", name: "Cek Sound", sub: "Nada Kalibrasi", mode: "ONE", color: "#a855f7", synth: "ding" },
      { id: "B8", name: "Swoosh Cepat", sub: "Ganti Layar", mode: "ONE", color: "#ec4899", synth: "whoosh" },
      { id: "B9", name: "Zonk Buzzer", sub: "Kalah Tantangan", mode: "ONE", color: "#64748b", synth: "buzzer" },
      { id: "B10", name: "Laugh Track", sub: "Komedi Live", mode: "ONE", color: "#8b5cf6", synth: "laugh" },
      { id: "B11", name: "Tambah Audio", sub: "Dari file HP", mode: "ONE", color: "#c7fa54", empty: true },
      { id: "B12", name: "Tambah Audio", sub: "Dari file HP", mode: "ONE", color: "#c7fa54", empty: true }
    ],
    C: Array.from({ length: 12 }, (_, idx) => ({
      id: `C${idx + 1}`,
      name: "Tambah Audio",
      sub: "Dari file HP",
      mode: "ONE",
      color: "#c7fa54",
      empty: true
    }))
  };

  let currentBank = "A";
  let isEditMode = false;
  let pendingEditSlot = null;
  let contextMenuSlot = null;

  let audioCtx = null;
  let padTrimGain = null;
  let masterBusGain = null;
  let channelPanner = null;
  let meterAnalyser = null;
  let meterDataArray = null;
  let meterRafId = null;
  let routedToCoreCh6 = false;
  let peakHoldPct = 0;
  let lastMeterTick = 0;

  let faderPercent = 78;
  let isSyncingLevel = false;
  const activeVoices = new Map();

  let contextMenuEl = null;
  let dragGhostEl = null;
  let activeDragState = null;

  function getMixerCore() {
    return window.__sigitalllPadCore || window.__sigitalllCore || null;
  }

  function getCoreChannel6Input() {
    const core = getMixerCore();
    if (!core) return null;
    const ctx = typeof core.getContext === "function" ? core.getContext() : (core.context || null);
    const ch6 = core.channels && typeof core.channels.get === "function" ? core.channels.get(6) : null;
    if (ctx && ch6 && ch6.input) {
      return { ctx, input: ch6.input, ch6 };
    }
    return null;
  }

  function ensureContextMenu() {
    if (contextMenuEl) return contextMenuEl;
    contextMenuEl = document.createElement("div");
    contextMenuEl.className = "pad-context-menu";
    contextMenuEl.style.cssText = [
      "display:none",
      "position:fixed",
      "left:50%",
      "bottom:20px",
      "transform:translateX(-50%)",
      "z-index:1400",
      "width:calc(100% - 32px)",
      "max-width:380px",
      "padding:12px",
      "border-radius:10px",
      "background:#1b2028",
      "border:1px solid #495261",
      "box-shadow:0 14px 36px rgba(0,0,0,0.82)",
      "color:#f0f4f8",
      "font-family:system-ui,-apple-system,sans-serif"
    ].join(";");

    contextMenuEl.innerHTML = `
      <div id="padCtxTitle" style="font-size:12px;font-weight:700;margin-bottom:8px;color:#c7fa54;">ATUR PAD</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button type="button" id="padCtxReplaceBtn" style="height:34px;border-radius:6px;border:1px solid #3a86ff;background:#223047;color:#fff;font:700 11px monospace;cursor:pointer;">GANTI / PILIH FILE</button>
        <button type="button" id="padCtxModeBtn" style="height:34px;border-radius:6px;border:1px solid #4b5563;background:#262c36;color:#f0f4f8;font:700 11px monospace;cursor:pointer;">MODE: ONE</button>
        <button type="button" id="padCtxDeleteBtn" style="height:34px;border-radius:6px;border:1px solid #8b3a3a;background:#3a1d20;color:#ff9c9c;font:700 11px monospace;cursor:pointer;">HAPUS SUARA</button>
        <button type="button" id="padCtxCancelBtn" style="height:34px;border-radius:6px;border:1px solid #3b424d;background:#181c22;color:#b8c1cc;font:700 11px monospace;cursor:pointer;">TUTUP</button>
      </div>
    `;

    document.body.appendChild(contextMenuEl);

    contextMenuEl.querySelector("#padCtxReplaceBtn").addEventListener("click", () => {
      if (!contextMenuSlot) return;
      pendingEditSlot = contextMenuSlot;
      hideContextMenu();
      padSlotFileInput.value = "";
      padSlotFileInput.click();
    });

    contextMenuEl.querySelector("#padCtxModeBtn").addEventListener("click", () => {
      if (!contextMenuSlot) return;
      contextMenuSlot.mode = contextMenuSlot.mode === "LOOP" ? "ONE" : "LOOP";
      if (contextMenuSlot.mode !== "LOOP" && activeVoices.has(contextMenuSlot.id)) {
        stopSlot(contextMenuSlot.id);
      }
      const slotRef = contextMenuSlot;
      hideContextMenu();
      renderPads();
      openContextMenu(slotRef);
    });

    contextMenuEl.querySelector("#padCtxDeleteBtn").addEventListener("click", () => {
      if (!contextMenuSlot) return;
      stopSlot(contextMenuSlot.id);
      delete contextMenuSlot.audioBuffer;
      delete contextMenuSlot.synth;
      contextMenuSlot.empty = true;
      contextMenuSlot.mode = "ONE";
      contextMenuSlot.name = "Tambah Audio";
      contextMenuSlot.sub = "Dari file HP";
      contextMenuSlot.color = "#c7fa54";
      hideContextMenu();
      renderPads();
    });

    contextMenuEl.querySelector("#padCtxCancelBtn").addEventListener("click", hideContextMenu);
    return contextMenuEl;
  }

  function openContextMenu(slot) {
    contextMenuSlot = slot;
    const menu = ensureContextMenu();
    const title = menu.querySelector("#padCtxTitle");
    const modeBtn = menu.querySelector("#padCtxModeBtn");
    const delBtn = menu.querySelector("#padCtxDeleteBtn");

    if (title) title.textContent = `PAD ${slot.id} — ${slot.name.toUpperCase()}`;
    if (modeBtn) modeBtn.textContent = `MODE: ${slot.mode}`;
    if (delBtn) {
      delBtn.disabled = Boolean(slot.empty);
      delBtn.style.opacity = slot.empty ? "0.45" : "1";
    }
    menu.style.display = "block";
  }

  function hideContextMenu() {
    contextMenuSlot = null;
    if (contextMenuEl) {
      contextMenuEl.style.display = "none";
    }
  }

  function ensureDragGhost() {
    if (dragGhostEl) return dragGhostEl;
    dragGhostEl = document.createElement("div");
    dragGhostEl.style.cssText = [
      "display:none",
      "position:fixed",
      "top:0",
      "left:0",
      "z-index:1500",
      "pointer-events:none",
      "padding:8px 12px",
      "border-radius:8px",
      "background:#27303f",
      "border:1.5px solid #c7fa54",
      "box-shadow:0 12px 28px rgba(0,0,0,0.65)",
      "color:#f0f4f8",
      "font:700 11px/1.2 system-ui,-apple-system,sans-serif",
      "transform:translate(-50%,-50%) scale(1.06)"
    ].join(";");
    document.body.appendChild(dragGhostEl);
    return dragGhostEl;
  }

  function wireMeterAndBus(ctx, destinationNode, isCore) {
    audioCtx = ctx;
    routedToCoreCh6 = isCore;
    padTrimGain = audioCtx.createGain();
    masterBusGain = audioCtx.createGain();
    channelPanner = typeof audioCtx.createStereoPanner === "function"
      ? audioCtx.createStereoPanner()
      : null;

    meterAnalyser = audioCtx.createAnalyser();
    meterAnalyser.fftSize = 256;
    meterAnalyser.smoothingTimeConstant = 0.55;
    meterDataArray = new Uint8Array(meterAnalyser.frequencyBinCount);

    padTrimGain.connect(meterAnalyser);
    padTrimGain.connect(masterBusGain);
    if (channelPanner) {
      masterBusGain.connect(channelPanner);
      channelPanner.connect(destinationNode);
    } else {
      masterBusGain.connect(destinationNode);
    }
    updateOutputBusGain();
    updateChannel6Pan();
  }

  function ensureAudioGraph() {
    const coreTarget = getCoreChannel6Input();
    if (coreTarget) {
      const { ctx, input } = coreTarget;
      if (!audioCtx || audioCtx !== ctx || !routedToCoreCh6) {
        wireMeterAndBus(ctx, input, true);
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      updateOutputBusGain();
      updateChannel6Pan();
      return audioCtx;
    }

    if (!audioCtx || routedToCoreCh6 || audioCtx.state === "closed") {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      const localCtx = new Ctx();
      wireMeterAndBus(localCtx, localCtx.destination, false);
    }

    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function isChannel6Audible() {
    const core = getMixerCore();
    const ch6Graph = core && core.channels && typeof core.channels.get === "function"
      ? core.channels.get(6)
      : null;

    if (ch6Graph && ch6Graph.mute) return false;

    const muteBtn6 = document.querySelector('.mute-toggle[data-channel="6"], .mix-toggle[data-channel="6"][data-toggle="mute"]');
    const isMuted6 = muteBtn6 && (
      muteBtn6.classList.contains("active") ||
      muteBtn6.classList.contains("is-active") ||
      muteBtn6.getAttribute("aria-pressed") === "true"
    );
    if (isMuted6) return false;

    const allSoloBtns = Array.from(document.querySelectorAll(".solo-toggle[data-channel], .mix-toggle[data-toggle='solo'][data-channel]"));
    const activeSolos = allSoloBtns.filter(btn =>
      btn.classList.contains("active") ||
      btn.classList.contains("is-active") ||
      btn.getAttribute("aria-pressed") === "true"
    );
    if (activeSolos.length > 0) {
      return activeSolos.some(btn => btn.dataset.channel === "6");
    }
    return true;
  }

  function faderToLinearGain(pct) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    if (p <= 0.1) return 0;
    if (p <= 78) {
      const norm = p / 78;
      return Math.pow(norm, 1.85);
    }
    const over = (p - 78) / 22;
    return Math.pow(10, (over * 10) / 20);
  }

  function updateOutputBusGain() {
    if (!masterBusGain || !audioCtx) return;
    const targetGain = routedToCoreCh6
      ? 1
      : (isChannel6Audible() ? faderToLinearGain(faderPercent) : 0);
    masterBusGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.015);
  }

  function updateChannel6Pan() {
    if (!channelPanner || !audioCtx) return;
    if (routedToCoreCh6) {
      channelPanner.pan.setTargetAtTime(0, audioCtx.currentTime, 0.015);
      return;
    }
    const panInput = document.querySelector('input[data-pan="6"]');
    if (!panInput) return;
    const panVal = Math.max(-1, Math.min(1, (parseFloat(panInput.value) || 0) / 100));
    channelPanner.pan.setTargetAtTime(panVal, audioCtx.currentTime, 0.015);
  }

  function startMeterLoop() {
    if (meterRafId) return;
    lastMeterTick = performance.now();

    function tick(now) {
      const meterL = document.getElementById("meter6L");
      const meterR = document.getElementById("meter6R");
      const dtSec = Math.max(0.001, Math.min(0.05, (now - lastMeterTick) / 1000));
      lastMeterTick = now;
      if (routedToCoreCh6) {
        meterRafId = requestAnimationFrame(tick);
        return;
      }

      let targetPct = 0;

      if (meterAnalyser && meterDataArray && activeVoices.size > 0) {
        meterAnalyser.getByteTimeDomainData(meterDataArray);
        let sumSq = 0;
        let peakAbs = 0;
        for (let i = 0; i < meterDataArray.length; i++) {
          const v = (meterDataArray[i] - 128) / 128;
          sumSq += v * v;
          const absV = Math.abs(v);
          if (absV > peakAbs) peakAbs = absV;
        }
        const rms = Math.sqrt(sumSq / meterDataArray.length);
        const signalMetric = Math.max(rms * 1.45, peakAbs * 0.72);
        const db = 20 * Math.log10(Math.max(signalMetric, 1e-5));
        const rawPct = Math.max(0, Math.min(100, ((db + 58) / 58) * 100));
        const gainScale = isChannel6Audible() ? Math.min(1.25, faderToLinearGain(faderPercent)) : 0;
        targetPct = Math.min(100, rawPct * Math.max(0.15, gainScale));
      }

      if (targetPct >= peakHoldPct) {
        peakHoldPct = targetPct;
      } else {
        const decay = 1 - Math.exp(-dtSec / 0.22);
        peakHoldPct = Math.max(targetPct, peakHoldPct - (peakHoldPct - targetPct) * decay);
        if (peakHoldPct < 0.2) peakHoldPct = 0;
      }

      if (meterL) meterL.style.height = `${peakHoldPct.toFixed(1)}%`;
      if (meterR) meterR.style.height = `${(peakHoldPct * 0.96).toFixed(1)}%`;

      meterRafId = requestAnimationFrame(tick);
    }

    meterRafId = requestAnimationFrame(tick);
  }

  function createNoiseBuffer(ctx, durationSec) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function stopSlot(slotId) {
    const voice = activeVoices.get(slotId);
    if (!voice) return;
    try {
      if (voice.stopFn) voice.stopFn();
    } catch (_) {}
    activeVoices.delete(slotId);
    const btn = padGrid.querySelector(`[data-pad-id="${slotId}"]`);
    if (btn) btn.classList.remove("is-playing");
  }

  function stopAllPads() {
    Array.from(activeVoices.keys()).forEach(stopSlot);
  }

  function playSynthPreset(slot) {
    const ctx = ensureAudioGraph();
    if (!ctx || !padTrimGain) return;

    stopSlot(slot.id);
    const now = ctx.currentTime;
    const nodesToClean = [];
    const timers = [];
    let autoStopTimer = null;

    const cleanup = () => {
      timers.forEach(t => clearTimeout(t));
      if (autoStopTimer) clearTimeout(autoStopTimer);
      nodesToClean.forEach(n => {
        try { if (n.stop) n.stop(); } catch (_) {}
        try { if (n.disconnect) n.disconnect(); } catch (_) {}
      });
    };

    const registerStop = (durationMs) => {
      activeVoices.set(slot.id, { stopFn: cleanup });
      const btn = padGrid.querySelector(`[data-pad-id="${slot.id}"]`);
      if (btn) btn.classList.add("is-playing");

      if (slot.mode !== "LOOP") {
        autoStopTimer = setTimeout(() => stopSlot(slot.id), durationMs);
      }
    };

    switch (slot.synth) {
      case "applause": {
        const dur = 2.2;
        const noise = ctx.createBufferSource();
        noise.buffer = createNoiseBuffer(ctx, dur);
        const bandpass = ctx.createBiquadFilter();
        bandpass.type = "bandpass";
        bandpass.frequency.setValueAtTime(1450, now);
        bandpass.Q.value = 0.85;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.85, now + 0.12);
        for (let t = 0.15; t < dur - 0.3; t += 0.045) {
          env.gain.setTargetAtTime(0.45 + Math.random() * 0.5, now + t, 0.015);
        }
        env.gain.exponentialRampToValueAtTime(0.001, now + dur);
        noise.connect(bandpass);
        bandpass.connect(env);
        env.connect(padTrimGain);
        noise.start(now);
        noise.stop(now + dur);
        nodesToClean.push(noise, bandpass, env);
        registerStop(dur * 1000);
        break;
      }

      case "laugh": {
        const bursts = [0, 0.17, 0.34, 0.52, 0.72, 0.94];
        bursts.forEach((offset, i) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = "sawtooth";
          const baseFreq = 260 - i * 16;
          osc.frequency.setValueAtTime(baseFreq, now + offset);
          osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + offset + 0.13);
          filter.type = "bandpass";
          filter.frequency.value = 1100;
          filter.Q.value = 2.2;
          g.gain.setValueAtTime(0.001, now + offset);
          g.gain.linearRampToValueAtTime(0.55 - i * 0.05, now + offset + 0.025);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
          osc.connect(filter);
          filter.connect(g);
          g.connect(padTrimGain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.15);
          nodesToClean.push(osc, filter, g);
        });
        registerStop(1150);
        break;
      }

      case "rimshot": {
        const hitDrum = (t, fStart, fEnd) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(fStart, now + t);
          osc.frequency.exponentialRampToValueAtTime(fEnd, now + t + 0.12);
          g.gain.setValueAtTime(0.7, now + t);
          g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.14);
          osc.connect(g);
          g.connect(padTrimGain);
          osc.start(now + t);
          osc.stop(now + t + 0.15);
          nodesToClean.push(osc, g);
        };
        hitDrum(0, 190, 85);
        hitDrum(0.18, 155, 70);

        const crash = ctx.createBufferSource();
        crash.buffer = createNoiseBuffer(ctx, 0.95);
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 5200;
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0.001, now + 0.36);
        cg.gain.linearRampToValueAtTime(0.75, now + 0.37);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
        crash.connect(hp);
        hp.connect(cg);
        cg.connect(padTrimGain);
        crash.start(now + 0.36);
        crash.stop(now + 1.26);
        nodesToClean.push(crash, hp, cg);
        registerStop(1280);
        break;
      }

      case "chaching": {
        [1318.5, 1975.5, 2637].forEach((freq, idx) => {
          const t = idx * 0.065;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + t);
          g.gain.setValueAtTime(0.001, now + t);
          g.gain.linearRampToValueAtTime(0.65, now + t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.65);
          osc.connect(g);
          g.connect(padTrimGain);
          osc.start(now + t);
          osc.stop(now + t + 0.66);
          nodesToClean.push(osc, g);
        });
        registerStop(820);
        break;
      }

      case "gasp": {
        const noise = ctx.createBufferSource();
        noise.buffer = createNoiseBuffer(ctx, 0.55);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(700, now);
        bp.frequency.exponentialRampToValueAtTime(2200, now + 0.35);
        bp.Q.value = 3.0;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.85, now + 0.25);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        noise.connect(bp);
        bp.connect(g);
        g.connect(padTrimGain);
        noise.start(now);
        noise.stop(now + 0.55);
        nodesToClean.push(noise, bp, g);
        registerStop(580);
        break;
      }

      case "sad_trombone": {
        const steps = [
          { t: 0.0, f: 293.66, d: 0.26 },
          { t: 0.28, f: 277.18, d: 0.26 },
          { t: 0.56, f: 261.63, d: 0.26 },
          { t: 0.84, f: 246.94, d: 0.75, slide: 185 }
        ];
        steps.forEach(s => {
          const osc = ctx.createOscillator();
          const lp = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(s.f, now + s.t);
          if (s.slide) osc.frequency.linearRampToValueAtTime(s.slide, now + s.t + s.d);
          lp.type = "lowpass";
          lp.frequency.value = 950;
          g.gain.setValueAtTime(0.001, now + s.t);
          g.gain.linearRampToValueAtTime(0.55, now + s.t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.d);
          osc.connect(lp);
          lp.connect(g);
          g.connect(padTrimGain);
          osc.start(now + s.t);
          osc.stop(now + s.t + s.d + 0.02);
          nodesToClean.push(osc, lp, g);
        });
        registerStop(1650);
        break;
      }

      case "cricket": {
        let running = true;
        const chirp = () => {
          if (!running || !audioCtx) return;
          const t0 = audioCtx.currentTime;
          for (let p = 0; p < 3; p++) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(4350, t0 + p * 0.055);
            g.gain.setValueAtTime(0.001, t0 + p * 0.055);
            g.gain.linearRampToValueAtTime(0.45, t0 + p * 0.055 + 0.012);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + p * 0.055 + 0.042);
            osc.connect(g);
            g.connect(padTrimGain);
            osc.start(t0 + p * 0.055);
            osc.stop(t0 + p * 0.055 + 0.045);
          }
          timers.push(setTimeout(chirp, 780));
        };
        chirp();
        activeVoices.set(slot.id, {
          stopFn: () => {
            running = false;
            cleanup();
          }
        });
        const btn = padGrid.querySelector(`[data-pad-id="${slot.id}"]`);
        if (btn) btn.classList.add("is-playing");
        break;
      }

      case "airhorn": {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.32, now + 0.02);
        g.gain.setValueAtTime(0.32, now + 0.55);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
        g.connect(padTrimGain);
        nodesToClean.push(g);
        [466.16, 587.33, 698.46].forEach(f => {
          const osc = ctx.createOscillator();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(f, now);
          osc.frequency.linearRampToValueAtTime(f * 0.97, now + 0.85);
          osc.connect(g);
          osc.start(now);
          osc.stop(now + 0.86);
          nodesToClean.push(osc);
        });
        registerStop(880);
        break;
      }

      case "whoosh": {
        const noise = ctx.createBufferSource();
        noise.buffer = createNoiseBuffer(ctx, 0.45);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(280, now);
        bp.frequency.exponentialRampToValueAtTime(2600, now + 0.22);
        bp.frequency.exponentialRampToValueAtTime(420, now + 0.45);
        bp.Q.value = 1.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.85, now + 0.18);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        noise.connect(bp);
        bp.connect(g);
        g.connect(padTrimGain);
        noise.start(now);
        noise.stop(now + 0.46);
        nodesToClean.push(noise, bp, g);
        registerStop(480);
        break;
      }

      case "boom": {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.85);
        g.gain.setValueAtTime(0.95, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
        osc.connect(g);
        g.connect(padTrimGain);
        osc.start(now);
        osc.stop(now + 1.06);
        nodesToClean.push(osc, g);
        registerStop(1080);
        break;
      }

      case "buzzer": {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(110, now);
        g.gain.setValueAtTime(0.6, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(g);
        g.connect(padTrimGain);
        osc.start(now);
        osc.stop(now + 0.56);
        nodesToClean.push(osc, g);
        registerStop(580);
        break;
      }

      case "siren": {
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = 780;
        lfo.frequency.value = 3.2;
        lfoGain.gain.value = 280;
        g.gain.value = 0.42;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        osc.connect(g);
        g.connect(padTrimGain);
        osc.start(now);
        lfo.start(now);
        nodesToClean.push(osc, lfo, lfoGain, g);
        registerStop(2000);
        break;
      }

      case "laser": {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(1800, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.28);
        g.gain.setValueAtTime(0.55, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
        osc.connect(g);
        g.connect(padTrimGain);
        osc.start(now);
        osc.stop(now + 0.3);
        nodesToClean.push(osc, g);
        registerStop(320);
        break;
      }

      default: {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(1046.5, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.65, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.connect(g);
        g.connect(padTrimGain);
        osc.start(now);
        osc.stop(now + 0.51);
        nodesToClean.push(osc, g);
        registerStop(520);
      }
    }
  }

  function playCustomBuffer(slot) {
    const ctx = ensureAudioGraph();
    if (!ctx || !padTrimGain || !slot.audioBuffer) return;

    stopSlot(slot.id);
    const source = ctx.createBufferSource();
    source.buffer = slot.audioBuffer;
    source.loop = slot.mode === "LOOP";
    source.connect(padTrimGain);

    source.onended = () => {
      if (slot.mode !== "LOOP") {
        stopSlot(slot.id);
      }
    };

    source.start(0);
    activeVoices.set(slot.id, {
      stopFn: () => {
        try { source.stop(); } catch (_) {}
        try { source.disconnect(); } catch (_) {}
      }
    });

    const btn = padGrid.querySelector(`[data-pad-id="${slot.id}"]`);
    if (btn) btn.classList.add("is-playing");
  }

  function pickFileForSlot(slot) {
    pendingEditSlot = slot;
    padSlotFileInput.value = "";
    padSlotFileInput.click();
  }

  function onTapSlot(slot) {
    if (slot.empty || isEditMode) {
      pickFileForSlot(slot);
      return;
    }

    if (slot.mode === "LOOP" && activeVoices.has(slot.id)) {
      stopSlot(slot.id);
      return;
    }

    if (slot.audioBuffer) {
      playCustomBuffer(slot);
    } else if (slot.synth) {
      playSynthPreset(slot);
    }
  }

  function swapSlotsByIndex(fromIndex, toIndex) {
    const list = BANK_DATA[currentBank];
    if (!Array.isArray(list)) return;
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) {
      return;
    }
    const temp = list[fromIndex];
    list[fromIndex] = list[toIndex];
    list[toIndex] = temp;
    renderPads();
  }

  function attachPadGestures(btn, slot, index) {
    let pressTimer = null;
    let startX = 0;
    let startY = 0;
    let longPressed = false;
    let dragging = false;

    const clearTimer = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    };

    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      startX = e.clientX;
      startY = e.clientY;
      longPressed = false;
      dragging = false;

      clearTimer();
      pressTimer = setTimeout(() => {
        longPressed = true;
        if (!slot.empty) {
          openContextMenu(slot);
        }
      }, LONG_PRESS_MS);
    });

    btn.addEventListener("pointermove", (e) => {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const dist = Math.hypot(dx, dy);

      if (!dragging && dist >= DRAG_THRESHOLD_PX) {
        clearTimer();
        dragging = true;
        hideContextMenu();
        const ghost = ensureDragGhost();
        ghost.textContent = slot.empty ? `+ ${slot.id}` : `${slot.id} · ${slot.name}`;
        ghost.style.display = "block";
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;
        btn.style.opacity = "0.4";
        activeDragState = { fromIndex: index };
      }

      if (dragging && activeDragState) {
        const ghost = ensureDragGhost();
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;

        const targetEl = document.elementFromPoint(e.clientX, e.clientY);
        const targetBtn = targetEl ? targetEl.closest(".sound-pad-btn[data-pad-index]") : null;
        padGrid.querySelectorAll(".sound-pad-btn").forEach(el => {
          el.style.outline = el === targetBtn && el !== btn ? "2px dashed #c7fa54" : "";
        });
      }
    });

    const finishPointer = (e, allowTap) => {
      clearTimer();
      padGrid.querySelectorAll(".sound-pad-btn").forEach(el => {
        el.style.outline = "";
      });

      if (dragging && activeDragState) {
        if (dragGhostEl) dragGhostEl.style.display = "none";
        btn.style.opacity = "";

        const endX = e && typeof e.clientX === "number" ? e.clientX : startX;
        const endY = e && typeof e.clientY === "number" ? e.clientY : startY;
        const targetEl = document.elementFromPoint(endX, endY);
        const targetBtn = targetEl ? targetEl.closest(".sound-pad-btn[data-pad-index]") : null;

        if (targetBtn) {
          const toIndex = parseInt(targetBtn.dataset.padIndex, 10);
          if (!Number.isNaN(toIndex) && toIndex !== activeDragState.fromIndex) {
            swapSlotsByIndex(activeDragState.fromIndex, toIndex);
          }
        }
        activeDragState = null;
        dragging = false;
        return;
      }

      if (dragGhostEl) dragGhostEl.style.display = "none";
      btn.style.opacity = "";
      activeDragState = null;

      if (allowTap && !longPressed) {
        onTapSlot(slot);
      }
    };

    btn.addEventListener("pointerup", (e) => finishPointer(e, true));
    btn.addEventListener("pointercancel", (e) => finishPointer(e, false));
  }

  function renderPads() {
    const slots = BANK_DATA[currentBank] || [];
    padGrid.innerHTML = "";

    slots.forEach((slot, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sound-pad-btn";
      if (activeVoices.has(slot.id)) btn.classList.add("is-playing");
      if (isEditMode) btn.classList.add("is-edit-target");
      btn.dataset.padId = slot.id;
      btn.dataset.padIndex = String(idx);
      btn.style.setProperty("--pad-accent", slot.empty ? "#c7fa54" : (slot.color || "#3a86ff"));

      if (slot.empty) {
        btn.style.borderStyle = "dashed";
        btn.innerHTML = `
          <span class="pad-top-meta">
            <span>${slot.id}</span>
            <span class="pad-mode-tag">+</span>
          </span>
          <span class="pad-name" style="font-size:18px;line-height:1;color:#c7fa54;">+</span>
          <span class="pad-sub">${slot.sub}</span>
        `;
      } else {
        btn.innerHTML = `
          <span class="pad-top-meta">
            <span>${slot.id}</span>
            <span class="pad-mode-tag">${slot.mode}</span>
          </span>
          <span class="pad-name">${slot.name}</span>
          <span class="pad-sub">${slot.sub}</span>
        `;
      }

      attachPadGestures(btn, slot, idx);
      padGrid.appendChild(btn);
    });
  }

  function applyLevelToMixerCore(pct) {
    const core = getMixerCore();
    if (!core) return;
    if (typeof core.applyLevel === "function") {
      core.applyLevel(6, pct);
    } else if (typeof core.setFader === "function") {
      core.setFader(6, pct);
    }
    if (typeof core.refreshChannelGains === "function") {
      core.refreshChannelGains();
    }
  }

  function setPadLevelPercent(pct, source) {
    if (isSyncingLevel) return;
    isSyncingLevel = true;
    try {
      const clamped = Math.max(0, Math.min(100, parseFloat(pct) || 0));
      faderPercent = clamped;
      if (audioCtx) ensureAudioGraph();
      updateOutputBusGain();

      if (padMasterVol && source !== "panel") {
        padMasterVol.value = String(clamped);
      }
      if (padMasterVolVal) {
        padMasterVolVal.textContent = `${Math.round(clamped)}%`;
      }

      const ch6Fader = document.querySelector('.channel-fader[data-channel="6"]');
      if (ch6Fader && source !== "fader") {
        ch6Fader.value = String(clamped);
      }

      if (source === "panel" || source === "fader") {
        applyLevelToMixerCore(clamped);
      }
    } finally {
      isSyncingLevel = false;
    }
  }

  function bindChannel6Controls() {
    const ch6Fader = document.querySelector('.channel-fader[data-channel="6"]');
    if (ch6Fader) {
      setPadLevelPercent(ch6Fader.value, "fader");
      ch6Fader.addEventListener("input", () => {
        setPadLevelPercent(ch6Fader.value, "fader");
      });
      ch6Fader.addEventListener("change", () => {
        setPadLevelPercent(ch6Fader.value, "fader");
      });
    }

    const ch6Pan = document.querySelector('input[data-pan="6"]');
    if (ch6Pan) {
      ch6Pan.addEventListener("input", updateChannel6Pan);
    }

    document.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest(".mute-toggle, .solo-toggle, .mix-toggle[data-channel='6']");
      if (toggleBtn) {
        requestAnimationFrame(updateOutputBusGain);
      }
    });
  }

  function isPadPanelOpen() {
    return (
      !padPanel.hidden &&
      padPanel.classList.contains("is-open") &&
      padPanel.getAttribute("aria-hidden") === "false"
    );
  }

  function syncPadBarState(isOpen) {
    document.querySelectorAll('[data-dock-tab="pad"]').forEach((btn) => {
      btn.classList.toggle("pad-dock-active", isOpen);
      btn.classList.toggle("active", isOpen);
      btn.setAttribute("aria-pressed", String(isOpen));
    });
  }

  function openPadPanel() {
    const echoPanel = document.getElementById("echoDetailPanel");
    if (echoPanel && echoPanel.classList.contains("is-open")) {
      echoPanel.classList.remove("is-open");
      echoPanel.setAttribute("aria-hidden", "true");
      echoPanel.hidden = true;
    }
    padPanel.hidden = false;
    padPanel.classList.add("is-open");
    padPanel.setAttribute("aria-hidden", "false");
    syncPadBarState(true);
    ensureAudioGraph();
    renderPads();
  }

  function closePadPanel() {
    hideContextMenu();
    padPanel.classList.remove("is-open");
    padPanel.setAttribute("aria-hidden", "true");
    padPanel.hidden = true;
    syncPadBarState(false);
  }

  function togglePadPanel(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
    if (isPadPanelOpen()) {
      closePadPanel();
    } else {
      openPadPanel();
    }
  }

  document.querySelectorAll('[data-dock-tab="pad"]').forEach((btn) => {
    btn.addEventListener("click", togglePadPanel, true);
  });

  document.querySelectorAll("[data-dock-tab]:not([data-dock-tab='pad'])").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (isPadPanelOpen()) {
        closePadPanel();
      } else {
        syncPadBarState(false);
      }
    });
  });

  const ch6TitleCard = document.querySelector('.channel-strip[data-channel="6"] .card-title-only');
  if (ch6TitleCard) {
    ch6TitleCard.style.cursor = "pointer";
    ch6TitleCard.addEventListener("click", togglePadPanel);
  }

  if (padCloseBtn) padCloseBtn.addEventListener("click", closePadPanel);
  if (padStopAllBtn) padStopAllBtn.addEventListener("click", stopAllPads);

  if (padEditModeBtn) {
    padEditModeBtn.addEventListener("click", () => {
      isEditMode = !isEditMode;
      padEditModeBtn.classList.toggle("active", isEditMode);
      if (padHintText) {
        padHintText.textContent = isEditMode
          ? "Mode EDIT aktif · Ketuk pad untuk pilih file · Tahan & geser untuk pindah"
          : "Ketuk pad · Tahan sebentar untuk ganti/hapus · Tahan & geser untuk pindah";
      }
      renderPads();
    });
  }

  document.querySelectorAll(".pad-bank-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      hideContextMenu();
      currentBank = btn.dataset.bank || "A";
      document.querySelectorAll(".pad-bank-btn").forEach(b => b.classList.toggle("active", b === btn));
      renderPads();
    });
  });

  if (padMasterVol) {
    padMasterVol.addEventListener("input", () => {
      setPadLevelPercent(padMasterVol.value, "panel");
    });
  }

  padSlotFileInput.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !pendingEditSlot) return;

    const ctx = ensureAudioGraph();
    if (!ctx) return;

    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      stopSlot(pendingEditSlot.id);
      pendingEditSlot.audioBuffer = decoded;
      pendingEditSlot.empty = false;
      delete pendingEditSlot.synth;
      pendingEditSlot.name = file.name.replace(/\.[^/.]+$/, "").slice(0, 18) || "Audio File";
      pendingEditSlot.sub = `${decoded.duration.toFixed(1)}s · File HP`;
      pendingEditSlot.color = "#3a86ff";
      isEditMode = false;
      if (padEditModeBtn) padEditModeBtn.classList.remove("active");
      if (padHintText) {
        padHintText.textContent = "Ketuk pad · Tahan sebentar untuk ganti/hapus · Tahan & geser untuk pindah";
      }
      renderPads();
    } catch (_) {
      if (padHintText) {
        padHintText.textContent = "Gagal memuat file audio. Gunakan format MP3, WAV, atau OGG.";
      }
    } finally {
      pendingEditSlot = null;
    }
  });

  if (padHintText) {
    padHintText.textContent = "Ketuk pad · Tahan sebentar untuk ganti/hapus · Tahan & geser untuk pindah";
  }

  syncPadBarState(false);
  bindChannel6Controls();
  renderPads();
  startMeterLoop();
})();
