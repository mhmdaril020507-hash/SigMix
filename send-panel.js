(() => {
  'use strict';

  const MAX_SEND = 12;
  const MAX_SLOTS = 6;
  const DRAG_DISTANCE_PX = 120;
  const SMOOTH_FACTOR = 0.28;

  const FX_OPTIONS = [
    { key: 'none', label: 'None' },
    { key: 'chorus', label: 'Chorus' },
    { key: 'echo', label: 'Delay' },
    { key: 'reverb', label: 'Reverb' },
    { key: 'harm', label: 'Harmony' },
  ];

  const EMPTY_PARAMS = Object.freeze({
    delayTime: 0,
    stereoSpread: 0,
    feedback: 0,
    damping: 0,
    highPass: 0,
    wetMix: 0,
  });

  const FX_FEATURE_CONFIGS = {
    none: { ...EMPTY_PARAMS, pingPong: false, maxGain: 0 },
    chorus: {
      delayTime: 24,
      stereoSpread: 35,
      feedback: 15,
      damping: 4800,
      highPass: 160,
      wetMix: 0,
      pingPong: false,
      maxGain: 0.45,
    },
    echo: {
      delayTime: 320,
      stereoSpread: 18,
      feedback: 42,
      damping: 3600,
      highPass: 180,
      wetMix: 0,
      pingPong: false,
      maxGain: 0.42,
    },
    reverb: {
      delayTime: 480,
      stereoSpread: 55,
      feedback: 52,
      damping: 3200,
      highPass: 150,
      wetMix: 0,
      pingPong: false,
      maxGain: 0.45,
    },
    harm: {
      delayTime: 18,
      stereoSpread: 22,
      feedback: 25,
      damping: 5200,
      highPass: 200,
      wetMix: 0,
      pingPong: false,
      maxGain: 0.5,
    },
  };

  const PRESETS = {
    slapback: {
      delayTime: 115,
      stereoSpread: 8,
      feedback: 22,
      damping: 4200,
      highPass: 220,
      wetMix: 3,
      pingPong: false,
    },
    vocal: {
      delayTime: 320,
      stereoSpread: 18,
      feedback: 42,
      damping: 3600,
      highPass: 180,
      wetMix: 4,
      pingPong: false,
    },
    dub: {
      delayTime: 460,
      stereoSpread: 28,
      feedback: 64,
      damping: 2200,
      highPass: 140,
      wetMix: 6,
      pingPong: true,
    },
    ambient: {
      delayTime: 620,
      stereoSpread: 36,
      feedback: 58,
      damping: 5400,
      highPass: 200,
      wetMix: 5,
      pingPong: true,
    },
  };

  const DEFAULT_SLOT_MAP = {
    1: { fx: 'none', label: 'None', wetMix: 0 },
    2: { fx: 'chorus', label: 'Chorus', wetMix: 0 },
    3: { fx: 'echo', label: 'Delay', wetMix: 0 },
    4: { fx: 'reverb', label: 'Reverb', wetMix: 0 },
    5: { fx: 'none', label: 'None', wetMix: 0 },
    6: { fx: 'none', label: 'None', wetMix: 0 },
  };

  const slotStates = Object.create(null);
  const initialDomSnapshots = Object.create(null);

  const state = {
    activeChannel: 1,
    activeSlot: 1,
  };

  let pickerEl = null;
  let pickerTriggerEl = null;
  let floatingFaderEl = null;
  let activeSendDrag = null;
  let lastClickedChannel = 1;
  let lastClickedSlot = 1;
  let isNormalizingBars = false;

  function normalizeFxKey(fxKey) {
    const key = String(fxKey || 'none').trim().toLowerCase();
    return key in FX_FEATURE_CONFIGS ? key : 'none';
  }

  function getFxLabel(fxKey) {
    const clean = normalizeFxKey(fxKey);
    return FX_OPTIONS.find((o) => o.key === clean)?.label || 'None';
  }

  function labelToFxKey(label) {
    const t = String(label || '').trim().toLowerCase();
    if (t === 'none') return 'none';
    if (t === 'delay' || t === 'echo') return 'echo';
    if (t === 'harmony' || t === 'harm') return 'harm';
    if (t === 'chorus') return 'chorus';
    if (t === 'reverb') return 'reverb';
    return t;
  }

  function cloneParams(src) {
    return {
      delayTime: Number(src?.delayTime ?? 0),
      stereoSpread: Number(src?.stereoSpread ?? 0),
      feedback: Number(src?.feedback ?? 0),
      damping: Number(src?.damping ?? 0),
      highPass: Number(src?.highPass ?? 0),
      wetMix: Number(src?.wetMix ?? 0),
    };
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function getSlotKey(channelNum = state.activeChannel, slotNum = state.activeSlot) {
    return `ch${Number(channelNum) || 1}:slot${Number(slotNum) || 1}`;
  }

  function resolveSlotNumber(slotEl) {
    if (!slotEl) return 1;
    if (slotEl.dataset?.sendSlot) {
      return Number(slotEl.dataset.sendSlot) || 1;
    }
    const rowEl = slotEl.closest?.('.knob-row');
    if (rowEl) {
      const idx = [...rowEl.querySelectorAll('.knob-control')].indexOf(slotEl);
      if (idx >= 0) return idx + 1;
    }
    return 1;
  }

  function getChannelIndexForRow(rowEl) {
    if (!rowEl) return 1;
    const directCh =
      rowEl.dataset?.sendsChannel ||
      rowEl.dataset?.channel ||
      rowEl.closest?.('[data-sends-channel]')?.dataset?.sendsChannel ||
      rowEl.closest?.('[data-channel]')?.dataset?.channel;
    if (directCh) return Number(directCh) || 1;

    const allRows = [...document.querySelectorAll('.fx-section .knob-row, .knob-row[data-sends-channel]')];
    const foundIdx = allRows.indexOf(rowEl);
    return foundIdx >= 0 ? foundIdx + 1 : 1;
  }

  function resolveChannelFromSlotEl(slotEl) {
    if (!slotEl) return state.activeChannel || 1;
    const direct =
      slotEl.dataset?.channel ||
      slotEl.closest?.('[data-sends-channel]')?.dataset?.sendsChannel ||
      slotEl.closest?.('[data-channel]')?.dataset?.channel;
    if (direct) return Number(direct) || 1;

    const rowEl = slotEl.closest?.('.knob-row');
    return getChannelIndexForRow(rowEl);
  }

  function findRowElement(channelNum) {
    const ch = Number(channelNum) || 1;
    const explicit =
      document.querySelector(`.knob-row[data-sends-channel="${ch}"]`) ||
      document.querySelector(`.fx-section[data-channel="${ch}"] .knob-row`) ||
      document.querySelector(`[data-channel="${ch}"] .fx-section .knob-row`);
    if (explicit) return explicit;

    const allRows = [...document.querySelectorAll('.fx-section .knob-row, .knob-row')];
    return allRows[ch - 1] || null;
  }

  function findSlotElement(channelNum, slotNum) {
    const ch = Number(channelNum) || 1;
    const sl = Number(slotNum) || 1;
    const direct =
      document.querySelector(`.knob-control[data-channel="${ch}"][data-send-slot="${sl}"]`) ||
      document.querySelector(`[data-channel="${ch}"] .knob-control[data-send-slot="${sl}"]`) ||
      document.querySelector(`.knob-row[data-sends-channel="${ch}"] .knob-control[data-send-slot="${sl}"]`) ||
      document.querySelector(`.channel-send-knob[data-channel="${ch}"][data-send-slot="${sl}"]`);
    if (direct) return direct;

    const rowEl = findRowElement(ch);
    if (!rowEl) return null;
    return (
      rowEl.querySelector(`.knob-control[data-send-slot="${sl}"]`) ||
      rowEl.querySelectorAll('.knob-control')[sl - 1] ||
      null
    );
  }

  function readDomSlotDefaults(channelNum, slotNum) {
    const key = getSlotKey(channelNum, slotNum);
    if (initialDomSnapshots[key]) return initialDomSnapshots[key];

    const slotEl = findSlotElement(channelNum, slotNum);
    const def = DEFAULT_SLOT_MAP[slotNum] || { fx: 'none', label: 'None', wetMix: 0 };
    const inp = slotEl?.querySelector?.('input[type="range"]');

    const rawFx =
      slotEl?.dataset?.fx ||
      slotEl?.dataset?.sendFx ||
      inp?.dataset?.fx ||
      def.fx;
    const fx = normalizeFxKey(rawFx);

    const snap = { fx, wetMix: 0 };
    initialDomSnapshots[key] = snap;
    return snap;
  }

  /* ======================================================================== */
  /* FADER BERDIRI MELAYANG (FLOATING POPUP)                                  */
  /* ======================================================================== */
  function ensureFloatingFader() {
    if (floatingFaderEl) return floatingFaderEl;
    const el = document.createElement('div');
    el.className = 'floating-fader-popup';
    el.hidden = true;
    el.innerHTML = `
      <span class="floating-fader-value" id="floatingFaderValue">0</span>
      <div class="floating-fader-track">
        <div class="floating-fader-fill" id="floatingFaderFill"></div>
        <div class="floating-fader-thumb" id="floatingFaderThumb"></div>
      </div>
      <span class="floating-fader-label" id="floatingFaderLabel">SEND</span>
    `;
    (document.body || document.documentElement).appendChild(el);
    floatingFaderEl = el;
    return el;
  }

  function positionFloatingFader(targetEl, anchorPoint = null) {
    const popup = ensureFloatingFader();
    if (!targetEl && !anchorPoint) return;

    popup.hidden = false;
    const popRect = popup.getBoundingClientRect();
    const pad = 8;
    const gapX = 18;

    let refX;
    let refY;

    if (anchorPoint && Number.isFinite(anchorPoint.x) && Number.isFinite(anchorPoint.y)) {
      refX = anchorPoint.x;
      refY = anchorPoint.y;
    } else if (targetEl && targetEl.isConnected) {
      const rect = targetEl.getBoundingClientRect();
      refX = rect.right;
      refY = rect.top + rect.height / 2;
    } else {
      return;
    }

    let left = refX + gapX;
    if (left + popRect.width > window.innerWidth - pad) {
      left = clamp(
        refX - popRect.width - gapX,
        pad,
        Math.max(pad, window.innerWidth - popRect.width - pad)
      );
    }

    const top = clamp(
      refY - popRect.height / 2,
      pad,
      Math.max(pad, window.innerHeight - popRect.height - pad)
    );

    popup.style.left = `${Math.round(left)}px`;
    popup.style.top = `${Math.round(top)}px`;
  }

  function updateFloatingFader(targetEl, val, min, max, labelText, displayText, anchorPoint = null) {
    const popup = ensureFloatingFader();
    const span = max - min || 1;
    const pct = clamp(((Number(val) - min) / span) * 100, 0, 100);

    const valEl = popup.querySelector('#floatingFaderValue');
    const fillEl = popup.querySelector('#floatingFaderFill');
    const thumbEl = popup.querySelector('#floatingFaderThumb');
    const lblEl = popup.querySelector('#floatingFaderLabel');

    if (valEl) valEl.textContent = displayText ?? String(Math.round(val));
    if (fillEl) fillEl.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    if (thumbEl) thumbEl.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    if (lblEl && labelText) lblEl.textContent = labelText;

    positionFloatingFader(targetEl, anchorPoint);
  }

  function hideFloatingFader() {
    if (floatingFaderEl) {
      floatingFaderEl.hidden = true;
    }
  }

  /* ======================================================================== */
  /* STATE & SLOT MANAGEMENT                                                  */
  /* ======================================================================== */
  function makeSlotEntry(channelNum, slotNum, fxKey = null, wetMixOverride = 0) {
    const ch = Number(channelNum) || 1;
    const sl = Number(slotNum) || 1;
    const domDef = readDomSlotDefaults(ch, sl);
    const cleanFx = normalizeFxKey(fxKey ?? domDef.fx);

    if (cleanFx === 'none') {
      return {
        channel: ch,
        slot: sl,
        fx: 'none',
        label: 'None',
        enabled: false,
        pingPong: false,
        preset: '',
        params: { ...EMPTY_PARAMS },
      };
    }

    const cfg = FX_FEATURE_CONFIGS[cleanFx] || FX_FEATURE_CONFIGS.echo;
    const params = cloneParams(cfg);
    const parsedWet = Number(wetMixOverride);
    params.wetMix = Math.round(clamp(Number.isFinite(parsedWet) ? parsedWet : 0, 0, MAX_SEND));

    return {
      channel: ch,
      slot: sl,
      fx: cleanFx,
      label: getFxLabel(cleanFx),
      enabled: params.wetMix > 0,
      pingPong: false,
      preset: '',
      params,
    };
  }

  function getSlotState(channelNum = state.activeChannel, slotNum = state.activeSlot) {
    const key = getSlotKey(channelNum, slotNum);
    if (!slotStates[key]) {
      slotStates[key] = makeSlotEntry(channelNum, slotNum, null, 0);
    }
    return slotStates[key];
  }

  function clearSlotFeature(channelNum, slotNum) {
    const key = getSlotKey(channelNum, slotNum);
    slotStates[key] = makeSlotEntry(channelNum, slotNum, 'none', 0);
    return slotStates[key];
  }

  function createSlotElement(channelNum, slotNum) {
    const ch = Number(channelNum) || 1;
    const sl = Number(slotNum) || 1;
    const wrap = document.createElement('div');
    wrap.className = 'knob-control';
    wrap.dataset.channel = String(ch);
    wrap.dataset.sendSlot = String(sl);
    wrap.dataset.fx = 'none';
    wrap.innerHTML = `
      <button type="button" class="knob-name" data-send-picker-bound="1">None</button>
      <div class="knob"><i></i></div>
      <output>0</output>
      <input type="range" min="0" max="${MAX_SEND}" value="0" data-fx="none" data-channel="${ch}" />
    `;
    initChannelSendKnobDrag(wrap);
    return wrap;
  }

  function ensureSlotElement(channelNum, slotNum) {
    const ch = Number(channelNum) || 1;
    const sl = Number(slotNum) || 1;
    let el = findSlotElement(ch, sl);
    if (el) {
      setBarVisibility(el, true);
      return el;
    }

    const rowEl = findRowElement(ch);
    if (!rowEl) return null;

    el = createSlotElement(ch, sl);
    rowEl.appendChild(el);
    return el;
  }

  function setBarVisibility(ctrl, visible) {
    if (!ctrl) return;
    ctrl.hidden = !visible;
    if (visible) {
      ctrl.style.removeProperty('display');
      ctrl.removeAttribute('data-send-hidden');
    } else {
      ctrl.style.display = 'none';
      ctrl.setAttribute('data-send-hidden', 'true');
    }
  }

  function getEffectiveSlotFx(ch, ctrl, idx) {
    const sl = Number(ctrl.dataset.sendSlot) || idx + 1;
    const btnText = (ctrl.querySelector('.knob-name')?.textContent || '').trim().toLowerCase();
    if (btnText === 'none') {
      if (slotStates[getSlotKey(ch, sl)] && slotStates[getSlotKey(ch, sl)].fx !== 'none') {
        clearSlotFeature(ch, sl);
      }
      ctrl.dataset.fx = 'none';
      return 'none';
    }
    const rawFx =
      slotStates[getSlotKey(ch, sl)]?.fx ??
      ctrl.dataset.fx ??
      labelToFxKey(btnText);
    return normalizeFxKey(rawFx);
  }

  function normalizeNoneBars(channelNum) {
    const ch = Number(channelNum) || state.activeChannel;
    const rowEl = findRowElement(ch);
    if (!rowEl) return;

    const controls = [...rowEl.querySelectorAll('.knob-control')];
    if (controls.length === 0) return;

    isNormalizingBars = true;
    try {
      const fxList = controls.map((ctrl, idx) => getEffectiveSlotFx(ch, ctrl, idx));
      const allNone = fxList.every((fx) => fx === 'none');

      if (allNone) {
        controls.forEach((ctrl, idx) => {
          setBarVisibility(ctrl, idx === 0);
        });
        return;
      }

      let keptOneNone = false;
      controls.forEach((ctrl, idx) => {
        const sFx = fxList[idx];
        if (sFx === 'none') {
          if (!keptOneNone) {
            keptOneNone = true;
            setBarVisibility(ctrl, true);
          } else {
            setBarVisibility(ctrl, false);
          }
        } else {
          setBarVisibility(ctrl, true);
        }
      });
    } finally {
      isNormalizingBars = false;
    }
  }

  function appendOneNoneBarBelow(channelNum, afterSlotNum) {
    const ch = Number(channelNum) || state.activeChannel;
    const rowEl = findRowElement(ch);
    const controls = rowEl ? [...rowEl.querySelectorAll('.knob-control')] : [];
    const maxExistingSlot = controls.reduce(
      (max, c, idx) => Math.max(max, Number(c.dataset.sendSlot) || idx + 1),
      0
    );
    const nextSlot = Math.min(MAX_SLOTS, Math.max(Number(afterSlotNum) + 1, maxExistingSlot + 1));
    if (nextSlot <= afterSlotNum || nextSlot > MAX_SLOTS) return;

    clearSlotFeature(ch, nextSlot);
    const newEl = ensureSlotElement(ch, nextSlot);
    if (newEl) {
      syncSlotVisual(ch, nextSlot, false);
    }
  }

  function removeSlotFeature(channelNum, slotNum) {
    const ch = Number(channelNum) || state.activeChannel;
    const sl = Number(slotNum) || state.activeSlot;
    clearSlotFeature(ch, sl);
    const slotEl = findSlotElement(ch, sl);
    if (slotEl) {
      slotEl.remove();
    }
    normalizeNoneBars(ch);
    applyChannelAudioGraph(ch);
    window.__sigitalllCore?.hooks?.syncShortcutPanelState?.();
  }

  function pruneSlotBars(channelNum, maxBars = 3) {
    const ch = Number(channelNum) || state.activeChannel;
    const limit = Math.max(1, Number(maxBars) || 1);
    const rowEl = findRowElement(ch);
    if (!rowEl) return;

    const bars = [...rowEl.querySelectorAll('.knob-control')];
    bars.forEach((bar, idx) => {
      if (idx >= limit) {
        const sl = Number(bar.dataset.sendSlot) || idx + 1;
        clearSlotFeature(ch, sl);
        bar.remove();
      }
    });
    normalizeNoneBars(ch);
    applyChannelAudioGraph(ch);
  }

  function getUsedFxInChannel(channelNum, excludeSlotNum) {
    const ch = Number(channelNum) || 1;
    const exSl = Number(excludeSlotNum);
    const used = new Set();

    for (let sl = 1; sl <= MAX_SLOTS; sl += 1) {
      if (sl === exSl) continue;
      const stateFx = normalizeFxKey(slotStates[getSlotKey(ch, sl)]?.fx);
      if (stateFx !== 'none') {
        used.add(stateFx);
      }
      const el = findSlotElement(ch, sl);
      if (el && !el.hidden && el.style.display !== 'none') {
        const domFx = normalizeFxKey(
          el?.dataset?.fx || el?.querySelector?.('input[type="range"]')?.dataset?.fx
        );
        if (domFx !== 'none') {
          used.add(domFx);
        }
      }
    }

    return used;
  }

  /* ======================================================================== */
  /* AUDIO GRAPH                                                              */
  /* ======================================================================== */
  function resetAudioNode(ctx, node) {
    if (!node || !ctx) return;
    if (node.gain) {
      node.gain.cancelScheduledValues(ctx.currentTime);
      node.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
    }
    if (node.feedback?.gain?.setTargetAtTime) {
      node.feedback.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
    }
    if (typeof node.setPingPong === 'function') {
      node.setPingPong(false);
    }
  }

  function applyChannelAudioGraph(channelNum) {
    const ch = Number(channelNum) || state.activeChannel;
    const core = window.__sigitalllCore;
    const ctx = core?.getContext?.();
    const chEffects = core?.channels?.get?.(ch)?.effects;
    if (!chEffects || !ctx || ctx.state === 'closed') return;

    const activeByFx = Object.create(null);
    for (let sl = 1; sl <= MAX_SLOTS; sl += 1) {
      const sState = slotStates[getSlotKey(ch, sl)];
      if (!sState) continue;
      const fxKey = normalizeFxKey(sState.fx);
      const wet = clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND);
      if (fxKey === 'none' || !sState.enabled || wet <= 0) continue;
      if (!activeByFx[fxKey] || wet > activeByFx[fxKey].wet) {
        activeByFx[fxKey] = { wet, sState };
      }
    }

    Object.entries(chEffects).forEach(([fxKey, node]) => {
      if (!node) return;
      const entry = activeByFx[fxKey];

      if (!entry) {
        resetAudioNode(ctx, node);
        return;
      }

      const { wet, sState } = entry;
      const delaySec = clamp(Number(sState.params.delayTime) || 0, 0, 2000) / 1000;
      const fbRatio = clamp(Number(sState.params.feedback) || 0, 0, 95) / 100;
      const hpFreq = clamp(Number(sState.params.highPass) || 20, 20, 20000);
      const dampFreq = clamp(Number(sState.params.damping) || 8000, 200, 20000);

      if (node.delayTime?.setTargetAtTime) {
        node.delayTime.setTargetAtTime(delaySec, ctx.currentTime, 0.01);
      }
      if (node.feedback?.gain?.setTargetAtTime) {
        node.feedback.gain.setTargetAtTime(fbRatio, ctx.currentTime, 0.01);
      }
      if (node.highPass?.frequency?.setTargetAtTime) {
        node.highPass.frequency.setTargetAtTime(hpFreq, ctx.currentTime, 0.01);
      }
      if (node.damping?.frequency?.setTargetAtTime) {
        node.damping.frequency.setTargetAtTime(dampFreq, ctx.currentTime, 0.01);
      }
      if (typeof node.setPingPong === 'function') {
        node.setPingPong(Boolean(sState.pingPong));
      }

      if (node.gain) {
        const maxGain = FX_FEATURE_CONFIGS[fxKey]?.maxGain ?? 0.42;
        const targetGain = (wet / MAX_SEND) * maxGain;
        node.gain.cancelScheduledValues(ctx.currentTime);
        node.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.005);
      }
    });
  }

  function syncAudioNodeWetGain(channelNum, fxKey, wetVal, isEnabled) {
    const cleanFx = normalizeFxKey(fxKey);
    const core = window.__sigitalllCore;
    const ctx = core?.getContext?.();
    const chEffects = core?.channels?.get?.(Number(channelNum))?.effects;
    if (!chEffects || !ctx || ctx.state === 'closed') return;

    if (cleanFx === 'none') {
      applyChannelAudioGraph(channelNum);
      return;
    }

    const effectNode = chEffects[cleanFx];
    if (!effectNode) return;

    const safeWet = clamp(Number(wetVal) || 0, 0, MAX_SEND);
    if (!isEnabled || safeWet <= 0) {
      resetAudioNode(ctx, effectNode);
      return;
    }

    const maxGain = FX_FEATURE_CONFIGS[cleanFx]?.maxGain ?? 0.42;
    const targetGain = (safeWet / MAX_SEND) * maxGain;
    effectNode.gain?.cancelScheduledValues(ctx.currentTime);
    effectNode.gain?.setTargetAtTime(targetGain, ctx.currentTime, 0.003);
  }

  /* ======================================================================== */
  /* VISUAL SYNC                                                              */
  /* ======================================================================== */
  function syncSlotVisual(channelNum, slotNum, decreaseMarker = false, visualFloatVal = null) {
    const sState = getSlotState(channelNum, slotNum);
    const isNone = sState.fx === 'none';
    const slotEl = findSlotElement(channelNum, slotNum);
    const clampedVal = isNone ? 0 : Math.round(clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND));
    const smoothSource = visualFloatVal !== null && Number.isFinite(Number(visualFloatVal))
      ? clamp(Number(visualFloatVal), 0, MAX_SEND)
      : clampedVal;
    const pct = isNone ? 0 : (smoothSource / MAX_SEND) * 100;

    isNormalizingBars = true;
    try {
      if (slotEl) {
        slotEl.dataset.fx = sState.fx;

        if (slotEl.classList.contains('channel-send-knob')) {
          slotEl.dataset.value = String(clampedVal);
          slotEl.setAttribute('aria-valuenow', String(clampedVal));
          slotEl.setAttribute('aria-valuemax', String(MAX_SEND));
          slotEl.style.setProperty('--pct', `${pct.toFixed(1)}%`);
          slotEl.style.setProperty('--angle', `${(-135 + pct * 2.7).toFixed(1)}deg`);
        } else {
          const nameEl = slotEl.querySelector('.knob-name');
          if (nameEl) {
            nameEl.textContent = sState.label;
            nameEl.dataset.sendPickerBound = '1';
          }

          const rangeInput = slotEl.querySelector('input[type="range"]');
          const knobEl = slotEl.querySelector('.knob');
          const outputEl = slotEl.querySelector('output');

          if (rangeInput) {
            rangeInput.dataset.fx = sState.fx;
            rangeInput.min = '0';
            rangeInput.max = String(MAX_SEND);
            rangeInput.value = String(clampedVal);
            rangeInput.dataset.prevFxVal = String(clampedVal);
          }

          if (knobEl) {
            knobEl.style.setProperty('--knob-angle', `${(-135 + pct * 2.7).toFixed(1)}deg`);
            knobEl.style.setProperty('--knob-pct', String(Math.round(pct)));
          }

          const active = !isNone && clampedVal > 0;
          slotEl.classList.toggle('is-active', active);
          nameEl?.classList.toggle('active', active);

          if (outputEl) {
            outputEl.textContent = decreaseMarker && !isNone ? '-' : `${clampedVal}`;
          }
        }
      }
    } finally {
      isNormalizingBars = false;
    }

    applyChannelAudioGraph(channelNum);
  }

  function applyEffect(input, explicitValue = null) {
    if (!input) return;

    const slotEl = input.closest('.knob-control');
    const ch = Number(
      input.dataset.channel ||
        slotEl?.dataset?.channel ||
        slotEl?.closest('[data-sends-channel]')?.dataset?.sendsChannel ||
        slotEl?.closest('[data-channel]')?.dataset?.channel ||
        state.activeChannel ||
        1
    );
    const slotNum = Number(slotEl?.dataset?.sendSlot || resolveSlotNumber(slotEl) || state.activeSlot || 1);
    const fxKey = normalizeFxKey(slotEl?.dataset?.fx || input.dataset.fx);

    if (fxKey === 'none') {
      clearSlotFeature(ch, slotNum);
      syncSlotVisual(ch, slotNum, false);
      normalizeNoneBars(ch);
      window.__sigitalllCore?.hooks?.syncShortcutPanelState?.();
      return;
    }

    let sState = getSlotState(ch, slotNum);
    if (sState.fx !== fxKey) {
      slotStates[getSlotKey(ch, slotNum)] = makeSlotEntry(ch, slotNum, fxKey, 0);
      sState = getSlotState(ch, slotNum);
    }

    const hasPrev = input.dataset.prevFxVal !== undefined && input.dataset.prevFxVal !== '';
    const prevVal = hasPrev ? Number(input.dataset.prevFxVal) : Number(sState.params.wetMix) || 0;

    const raw = explicitValue !== null ? Number(explicitValue) : Number(input.value);
    const clamped = Math.round(clamp(Number.isFinite(raw) ? raw : 0, 0, MAX_SEND));
    const isDecreasing = Number.isFinite(prevVal) && clamped < prevVal;

    sState.params.wetMix = clamped;
    sState.enabled = clamped > 0;

    syncSlotVisual(ch, slotNum, isDecreasing);
    window.__sigitalllCore?.hooks?.syncShortcutPanelState?.();
  }

  function applyFxToRoute(fxName, value, sourceCh = null) {
    const fxKey = normalizeFxKey(fxName);
    const core = window.__sigitalllCore;
    const chNum = Number(sourceCh);
    const validIds = [1, 2];

    const targets = new Set();
    if (validIds.includes(chNum)) targets.add(chNum);

    const routeSelects = [...document.querySelectorAll('.input-target-select')];
    const targetChs = [];
    routeSelects.forEach((sel, idx) => {
      const selCh = Number(
        sel?.dataset?.channel || sel?.closest?.('[data-channel]')?.dataset?.channel || (idx === 1 ? 2 : 1)
      );
      if (!chNum || selCh === chNum) {
        const val = String(sel.value || '1').toLowerCase();
        if (val === '2') targetChs.push(2);
        else if (val === '1+2' || val === 'both' || val === 'stereo') targetChs.push(1, 2);
        else targetChs.push(1);
      }
    });

    if (targetChs.length === 0) targetChs.push(1);
    targetChs.forEach((t) => targets.add(t));

    targets.forEach((targetCh) => {
      const matchingSlots = [
        ...document.querySelectorAll(`.knob-control[data-channel="${targetCh}"][data-fx="${fxKey}"]`),
      ];
      if (matchingSlots.length > 0) {
        matchingSlots.forEach((slotEl) => {
          const inp = slotEl.querySelector('input[type="range"]');
          if (inp) {
            applyEffect(inp, fxKey === 'none' ? 0 : value);
          } else {
            const slNum = resolveSlotNumber(slotEl);
            if (fxKey === 'none') {
              clearSlotFeature(targetCh, slNum);
            } else {
              const s = getSlotState(targetCh, slNum);
              const nextVal = Math.round(clamp(Number(value) || 0, 0, MAX_SEND));
              s.params.wetMix = nextVal;
              s.enabled = nextVal > 0;
            }
            syncSlotVisual(targetCh, slNum, false);
          }
        });
      } else {
        const clampedVal = fxKey === 'none' ? 0 : Math.round(clamp(Number(value) || 0, 0, MAX_SEND));
        syncAudioNodeWetGain(targetCh, fxKey, clampedVal, clampedVal > 0);
      }
      normalizeNoneBars(targetCh);
    });

    if (core?.hooks?.syncShortcutPanelState) {
      core.hooks.syncShortcutPanelState();
    }
  }

  function setSlotFeature(channelNum, slotNum, fxKey) {
    const ch = Number(channelNum) || state.activeChannel;
    const sl = Number(slotNum) || state.activeSlot;
    const cleanFx = normalizeFxKey(fxKey);
    const prevFx = normalizeFxKey(getSlotState(ch, sl).fx);

    slotStates[getSlotKey(ch, sl)] = makeSlotEntry(ch, sl, cleanFx, 0);
    state.activeChannel = ch;
    state.activeSlot = sl;

    syncSlotVisual(ch, sl, false);

    if (prevFx === 'none' && cleanFx !== 'none') {
      appendOneNoneBarBelow(ch, sl);
    }

    normalizeNoneBars(ch);
    applyChannelAudioGraph(ch);
    window.__sigitalllCore?.hooks?.syncShortcutPanelState?.();
  }

  function resetFeatures() {
    Object.keys(slotStates).forEach((k) => {
      delete slotStates[k];
    });
    const channelsToInit = new Set([1, 2, state.activeChannel]);
    document.querySelectorAll('.knob-control[data-channel][data-send-slot]').forEach((el) => {
      const c = Number(el.dataset.channel);
      if (c > 0) channelsToInit.add(c);
    });
    channelsToInit.forEach((ch) => {
      for (let sl = 1; sl <= MAX_SLOTS; sl += 1) {
        slotStates[getSlotKey(ch, sl)] = makeSlotEntry(ch, sl, null, 0);
        syncSlotVisual(ch, sl, false);
      }
      normalizeNoneBars(ch);
      applyChannelAudioGraph(ch);
    });
    state.activeSlot = 1;
  }

  function applyPreset(presetKey, channelNum = state.activeChannel, slotNum = state.activeSlot) {
    const preset = PRESETS[presetKey];
    if (!preset) return;
    const sState = getSlotState(channelNum, slotNum);
    if (sState.fx === 'none') return;

    sState.preset = presetKey;
    sState.pingPong = Boolean(preset.pingPong);
    Object.keys(sState.params).forEach((key) => {
      if (key in preset) sState.params[key] = preset[key];
    });
    sState.enabled = Number(sState.params.wetMix) > 0;

    syncSlotVisual(channelNum, slotNum, false);
  }

  /* ======================================================================== */
  /* FX PICKER (MENU KLIK NAMA KNOB)                                          */
  /* ======================================================================== */
  function closeFxPicker() {
    if (pickerEl) {
      pickerEl.remove();
      pickerEl = null;
    }
    pickerTriggerEl = null;
  }

  function openFxPicker(triggerBtn, slotEl) {
    if (!triggerBtn || !slotEl) return;

    if (pickerEl && pickerTriggerEl === triggerBtn) {
      closeFxPicker();
      return;
    }

    closeFxPicker();

    const chNum = resolveChannelFromSlotEl(slotEl);
    const slotNum = resolveSlotNumber(slotEl);
    const currentFx = normalizeFxKey(getSlotState(chNum, slotNum).fx);
    const usedFx = getUsedFxInChannel(chNum, slotNum);

    const menu = document.createElement('div');
    menu.className = 'send-fx-picker';
    menu.setAttribute('role', 'menu');
    menu.style.position = 'fixed';
    menu.style.zIndex = '99999';

    menu.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    FX_OPTIONS.forEach((opt) => {
      if (opt.key !== 'none' && usedFx.has(opt.key)) return;
      if (opt.key === currentFx && opt.key !== 'none') return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'send-fx-picker-btn';
      btn.textContent = opt.label;

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setSlotFeature(chNum, slotNum, opt.key);
        closeFxPicker();
      });

      menu.appendChild(btn);
    });

    const hostDialog = slotEl.closest('dialog[open]');
    const hostContainer = hostDialog || document.body || document.documentElement;
    hostContainer.appendChild(menu);
    pickerEl = menu;
    pickerTriggerEl = triggerBtn;

    const rect = triggerBtn.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const pad = 8;
    const left = clamp(rect.left, pad, Math.max(pad, window.innerWidth - menuRect.width - pad));
    const fitsBelow = rect.bottom + 4 + menuRect.height <= window.innerHeight - pad;
    const top = fitsBelow
      ? rect.bottom + 4
      : clamp(rect.top - menuRect.height - 4, pad, Math.max(pad, window.innerHeight - menuRect.height - pad));

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  function filterExternalFxPicker(menuEl) {
    if (!menuEl || !menuEl.classList?.contains('send-fx-picker')) return;
    if (menuEl === pickerEl) return;

    const usedFx = getUsedFxInChannel(lastClickedChannel, lastClickedSlot);
    const currentFx = normalizeFxKey(getSlotState(lastClickedChannel, lastClickedSlot).fx);
    const allowedKeys = new Set(FX_OPTIONS.map((o) => o.key));

    menuEl.querySelectorAll('.send-fx-picker-btn').forEach((btn) => {
      const key = labelToFxKey(btn.textContent);
      if (
        (key !== 'none' && !allowedKeys.has(key)) ||
        (key !== 'none' && usedFx.has(key)) ||
        (key !== 'none' && key === currentFx)
      ) {
        btn.remove();
      }
    });
  }

  /* ======================================================================== */
  /* DRAG KNOB SEND + MUNCULKAN FADER BERDIRI                                 */
  /* ======================================================================== */
  function initChannelSendKnobDrag(controlEl) {
    if (!controlEl || controlEl.dataset.sendKnobDragBound === '1') return;
    controlEl.dataset.sendKnobDragBound = '1';

    const nameBtn = controlEl.querySelector('.knob-name');
    if (nameBtn) {
      nameBtn.dataset.sendPickerBound = '1';
    }

    const knobEl = controlEl.classList.contains('channel-send-knob')
      ? controlEl
      : controlEl.querySelector('.knob') || controlEl;
    knobEl.style.touchAction = 'none';

    const chNum = resolveChannelFromSlotEl(controlEl);
    const slotNum = resolveSlotNumber(controlEl);

    if (!controlEl.dataset.channel) {
      controlEl.dataset.channel = String(chNum);
    }

    const key = getSlotKey(chNum, slotNum);
    if (!slotStates[key]) {
      slotStates[key] = makeSlotEntry(chNum, slotNum, null, 0);
    }
    syncSlotVisual(chNum, slotNum, false);

    knobEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.knob-name')) return;
      if (activeSendDrag) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

      const sState = getSlotState(chNum, slotNum);
      if (sState.fx === 'none') return;

      const startWet = clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND);

      e.preventDefault();
      e.stopPropagation();

      try {
        knobEl.setPointerCapture?.(e.pointerId);
      } catch (_) {}

      activeSendDrag = {
        pointerId: e.pointerId,
        captureEl: knobEl,
        chNum,
        slotNum,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        startVal: startWet,
        smoothVal: startWet,
      };

      state.activeChannel = chNum;
      state.activeSlot = slotNum;

      updateFloatingFader(
        knobEl,
        startWet,
        0,
        MAX_SEND,
        sState.label || 'SEND',
        `${Math.round(startWet)}`,
        { x: e.clientX, y: e.clientY }
      );
    });

    knobEl.addEventListener('keydown', (e) => {
      const sState = getSlotState(chNum, slotNum);
      if (sState.fx === 'none') return;

      let delta = 0;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') delta = 1;
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') delta = -1;
      else return;

      e.preventDefault();
      const currentVal = clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND);
      const nextVal = Math.round(clamp(currentVal + delta, 0, MAX_SEND));
      sState.params.wetMix = nextVal;
      sState.enabled = nextVal > 0;
      state.activeChannel = chNum;
      state.activeSlot = slotNum;

      syncSlotVisual(chNum, slotNum, nextVal < currentVal);
      updateFloatingFader(
        knobEl,
        nextVal,
        0,
        MAX_SEND,
        sState.label || 'SEND',
        `${nextVal}`
      );
    });
  }

  document.addEventListener('pointermove', (e) => {
    if (!activeSendDrag || e.pointerId !== activeSendDrag.pointerId) return;

    const sState = getSlotState(activeSendDrag.chNum, activeSendDrag.slotNum);
    if (sState.fx === 'none') {
      hideFloatingFader();
      return;
    }

    if (e.cancelable) {
      e.preventDefault();
    }
    const deltaY = activeSendDrag.startY - e.clientY;
    const rawTarget = clamp(
      activeSendDrag.startVal + (deltaY / DRAG_DISTANCE_PX) * MAX_SEND,
      0,
      MAX_SEND
    );
    activeSendDrag.smoothVal += (rawTarget - activeSendDrag.smoothVal) * SMOOTH_FACTOR;

    const nextVal = Math.round(clamp(activeSendDrag.smoothVal, 0, MAX_SEND));
    sState.params.wetMix = nextVal;
    sState.enabled = nextVal > 0;
    syncSlotVisual(activeSendDrag.chNum, activeSendDrag.slotNum, false, activeSendDrag.smoothVal);

    updateFloatingFader(
      activeSendDrag.captureEl,
      activeSendDrag.smoothVal,
      0,
      MAX_SEND,
      sState.label || 'SEND',
      `${nextVal}`,
      { x: activeSendDrag.startX, y: activeSendDrag.startY }
    );
  });

  const finishActiveKnobDrag = (e) => {
    if (!activeSendDrag || e.pointerId !== activeSendDrag.pointerId) return;
    const session = activeSendDrag;
    activeSendDrag = null;

    const sState = getSlotState(session.chNum, session.slotNum);
    if (sState && sState.fx !== 'none') {
      const finalVal = Math.round(clamp(session.smoothVal, 0, MAX_SEND));
      sState.params.wetMix = finalVal;
      sState.enabled = finalVal > 0;
      syncSlotVisual(session.chNum, session.slotNum, false);
    }

    try {
      session.captureEl?.releasePointerCapture?.(e.pointerId);
    } catch (_) {}
    hideFloatingFader();
  };

  document.addEventListener('pointerup', finishActiveKnobDrag);
  document.addEventListener('pointercancel', finishActiveKnobDrag);

  window.addEventListener('blur', () => {
    if (activeSendDrag) {
      const session = activeSendDrag;
      activeSendDrag = null;
      try {
        session.captureEl?.releasePointerCapture?.(session.pointerId);
      } catch (_) {}
      hideFloatingFader();
    }
  });

  window.addEventListener('scroll', () => {
    if (activeSendDrag?.captureEl && floatingFaderEl && !floatingFaderEl.hidden) {
      const anchor =
        Number.isFinite(activeSendDrag.startX) && Number.isFinite(activeSendDrag.startY)
          ? { x: activeSendDrag.startX, y: activeSendDrag.startY }
          : null;
      positionFloatingFader(activeSendDrag.captureEl, anchor);
    }
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (activeSendDrag?.captureEl && floatingFaderEl && !floatingFaderEl.hidden) {
      const anchor =
        Number.isFinite(activeSendDrag.startX) && Number.isFinite(activeSendDrag.startY)
          ? { x: activeSendDrag.startX, y: activeSendDrag.startY }
          : null;
      positionFloatingFader(activeSendDrag.captureEl, anchor);
    }
    if (pickerEl && pickerTriggerEl) {
      closeFxPicker();
    }
  });

  document.addEventListener(
    'click',
    (e) => {
      const nameBtn = e.target.closest('.fx-section .knob-name');
      if (!nameBtn) return;
      const slotEl = nameBtn.closest('.knob-control');
      if (!slotEl) return;
      lastClickedChannel = resolveChannelFromSlotEl(slotEl);
      lastClickedSlot = resolveSlotNumber(slotEl);
    },
    true
  );

  document.addEventListener('click', (e) => {
    const nameBtn = e.target.closest('.fx-section .knob-name');
    if (nameBtn) {
      e.preventDefault();
      e.stopPropagation();
      const slotEl = nameBtn.closest('.knob-control');
      openFxPicker(nameBtn, slotEl);
      return;
    }

    if (pickerEl && !pickerEl.contains(e.target)) {
      closeFxPicker();
    }
  });

  document
    .querySelectorAll('.channel-send-knob, .fx-section .knob-control[data-send-slot], .knob-control')
    .forEach(initChannelSendKnobDrag);

  const allSendRows = [...document.querySelectorAll('.fx-section .knob-row, .knob-row')];
  allSendRows.forEach((rowEl) => {
    const ch = getChannelIndexForRow(rowEl);
    normalizeNoneBars(ch);
  });

  const rowSyncObserver = new MutationObserver((mutations) => {
    if (isNormalizingBars) return;
    const affectedChannels = new Set();
    mutations.forEach((mut) => {
      const targetEl = mut.target?.nodeType === 1 ? mut.target : mut.target?.parentElement;
      if (!targetEl) return;
      if (targetEl.closest?.('.floating-fader-popup, .send-fx-picker')) return;
      const rowEl = targetEl.closest?.('.knob-row');
      if (rowEl) {
        affectedChannels.add(getChannelIndexForRow(rowEl));
      }
    });
    if (affectedChannels.size > 0) {
      affectedChannels.forEach((ch) => normalizeNoneBars(ch));
    }
  });

  const pickerObserver = new MutationObserver((mutations) => {
    for (const mut of mutations) {
      mut.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.classList?.contains('send-fx-picker')) {
          filterExternalFxPicker(node);
        } else if (node.querySelectorAll) {
          node.querySelectorAll('.send-fx-picker').forEach(filterExternalFxPicker);
        }
      });
    }
  });

  function attachObservers() {
    const root = document.body;
    if (!root) return;
    rowSyncObserver.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-fx'],
    });
    pickerObserver.observe(root, { childList: true, subtree: true });
  }

  if (document.body) {
    attachObservers();
  } else {
    document.addEventListener('DOMContentLoaded', attachObservers, { once: true });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeFxPicker();
      hideFloatingFader();
    }
  });

  window.SigitalllSendPanel = {
    open: () => {},
    close: hideFloatingFader,
    applyPreset,
    applyEffect,
    applyFxToRoute,
    setSlotFeature,
    removeSlotFeature,
    pruneSlotBars,
    normalizeNoneBars,
    resetFeatures,
    clearSlotFeature,
    getSlotState: (channelNum, slotNum) => {
      const s = getSlotState(channelNum, slotNum);
      return { ...s, params: { ...s.params } };
    },
    getState: () => {
      const current = getSlotState(state.activeChannel, state.activeSlot);
      return {
        activeChannel: state.activeChannel,
        activeSlot: state.activeSlot,
        activeFx: current.fx,
        enabled: current.enabled,
        pingPong: current.pingPong,
        preset: current.preset,
        params: { ...current.params },
        slots: Object.fromEntries(
          Object.entries(slotStates).map(([k, v]) => [k, { ...v, params: { ...v.params } }])
        ),
      };
    },
  };

  window.__sigitalllSendPanel = {
    applyEffect,
    applyFxToRoute,
  };
})();
