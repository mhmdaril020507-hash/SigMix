@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Manrope:wght@400;500;600;700;800&display=swap');

:root {
  color-scheme: dark;
  --bg: transparent;
  --panel-dark: #44444b;
  --panel-mid: #32363b;
  --panel-light: #4a4f56;
  --line: #888888;
  --line-dark: #444;
  --text: #f3f5f7;
  --muted: #fff;
  --lime: #c7fa54;
  --cyan: #5bd6cf;
  --mono: 'DM Mono', monospace;
  --sans: 'Manrope', sans-serif;

  /* Warna border horizontal memanjang & garis pemisah kolom channel (mudah disesuaikan) */
  --strip-divider: rgba(255, 255, 255, 0.28);
  --channel-col-divider: rgba(255, 255, 255, 0.22);

  /* Tinggi seragam bagian INSERT agar garis SENDS sejajar lurus antar-channel */
  --insert-row-height: 162px;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  width: 100%;
  min-height: 100dvh;
  overflow-x: hidden;
  background: transparent;
  color: var(--text);
  font-family: var(--sans);
}

:where(button, [role="button"], input, select, .knob-control, .fader-cap):focus-visible {
  outline: 2px solid var(--lime);
  outline-offset: 2px;
}

/* ========================================================================== */
/* APP SHELL & TOPBAR                                                         */
/* ========================================================================== */
.app-shell {
  width: 100%;
  max-width: 100%;
  min-height: 100dvh;
  padding: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 0;
  background: transparent;
  overflow-x: clip;
}

.topbar {
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--panel-dark);
  border-bottom: 1px solid var(--line);
  padding: 0 12px;
  flex-shrink: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  color: inherit;
  text-decoration: none;
}

.brand-mark {
  height: 20px;
  display: flex;
  gap: 3px;
  align-items: center;
}

.brand-mark span {
  width: 3.5px;
  border-radius: 4px;
  background: var(--lime);
  display: block;
}

.brand-mark span:nth-child(1),
.brand-mark span:nth-child(4) {
  height: 7px;
}

.brand-mark span:nth-child(2) {
  height: 1px;
}

.brand-mark span:nth-child(3) {
  height: 13px;
}

.brand-name {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: -0.8px;
}

.brand-dot {
  color: var(--lime);
}

.brand-divider {
  height: 15px;
  width: 1px;
  background: var(--line);
  margin: 0 4px;
}

.brand-product {
  font: 8.5px var(--mono);
  letter-spacing: 1.1px;
  color: var(--muted);
}

.topbar-right,
.engine-status {
  display: flex;
  align-items: center;
}

.topbar-right {
  gap: 30px;
}

.engine-status {
  font: 8.5px var(--mono);
  letter-spacing: 0.7px;
  color: #d0d6de;
  gap: 6px;
}

.status-light,
.live-dot {
  display: inline-block;
  border-radius: 50%;
}

.status-light {
  width: 6px;
  height: 6px;
  background: #69707a;
}

.status-light.active {
  background: var(--lime);
  box-shadow: 0 0 8px rgba(199, 250, 84, 0.7);
}

.icon-button,
.icon-btn {
  border: 1px solid var(--line);
  color: #e4e8ec;
  cursor: pointer;
}

.icon-button {
  height: 24px;
  width: 24px;
  border-radius: 50%;
  background: var(--panel-mid);
  font: 500 11.5px var(--mono);
}

.icon-button:hover {
  background: var(--panel-light);
}

.top-tab-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: #44444b;
  border-bottom: 1px solid var(--line);
  overflow-x: auto;
  flex-shrink: 0;
}

.top-tab {
  height: 32px;
  padding: 0 14px;
  background: var(--panel-dark);
  border: 1px solid var(--line);
  border-radius: 1px;
  color: #dce2e8;
  font: 500 9px var(--mono);
  letter-spacing: 0.4px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}

.top-tab:hover {
  background: var(--panel-light);
  color: #ffffff;
}

.top-tab.active {
  background: var(--lime);
  border-color: var(--lime);
  color: #44444b;
  font-weight: 700;
}

.top-tab-bar .reset-button {
  height: 32px;
  margin-left: auto;
  padding: 0 11px;
  display: inline-flex;
  align-items: center;
}

/* ========================================================================== */
/* INTRO & MASTER CARD                                                        */
/* ========================================================================== */
.intro-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  padding: 8px 0;
  background: transparent;
  flex-shrink: 0;
}

.eyebrow {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #d4dae2;
  font: 8.5px var(--mono);
  letter-spacing: 1.2px;
}

.live-dot {
  background: var(--lime);
  box-shadow: 0 0 8px #c7fa5466;
  width: 5px;
  height: 5px;
}

h1 {
  font-size: 22px;
  line-height: 1.15;
  letter-spacing: -1.2px;
  margin: 2px 0;
  font-weight: 700;
}

h1 span {
  color: var(--lime);
}

.intro-copy {
  margin: 0;
  color: #d0d6de;
  font-size: 10.5px;
}

.master-card {
  min-width: 290px;
  height: 52px;
  border: 1px solid var(--line);
  background: linear-gradient(115deg, #2d3136, #212529);
  border-radius: 6px;
  display: flex;
  align-items: center;
  padding: 0 12px 0 14px;
  gap: 12px;
}

.master-card-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 96px;
}

.master-overline {
  font: 7.5px var(--mono);
  letter-spacing: 0.85px;
  color: var(--muted);
}

.master-card-copy strong {
  font: 500 14px var(--mono);
  letter-spacing: -0.5px;
}

.master-card-copy strong small {
  font-size: 8px;
  color: #c2c8d0;
}

.master-caption {
  font-size: 7.5px;
  color: #aeb5be;
}

.master-mini-meter {
  height: 26px;
  display: flex;
  gap: 1px;
  align-items: flex-end;
  margin-left: auto;
}

.mini-meter {
  width: 4px;
  height: 26px;
  background: #181b1f;
  border: 1px solid var(--line);
  border-radius: 2px;
  overflow: hidden;
  display: flex;
  align-items: flex-end;
}

.mini-meter i {
  display: block;
  width: 100%;
  height: 0;
  background: linear-gradient(to top, #68d98b 0 68%, #d6f455 82%, #ff7a52 100%);
  border-radius: 2px;
  transition: height 0.08s;
}

.master-power {
  height: 34px;
  min-width: 84px;
  border: 1px solid #6b8045;
  background: #44444b;
  color: var(--lime);
  border-radius: 4px;
  font: 8.5px var(--mono);
  letter-spacing: 0.5px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  transition: 0.2s;
}

.master-power:hover {
  background: #4d4d55;
}

.master-power.running {
  background: var(--lime);
  color: #18200e;
}

.power-glyph {
  font-size: 11px;
}

/* ========================================================================== */
/* CONSOLE                                                                    */
/* ========================================================================== */
.console {
  border-left: none;
  border-right: none;
  border-bottom: 1px solid var(--strip-divider);
  border-top: 0;
  border-radius: 0;
  background: transparent;
  overflow-x: clip;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
  display: flex;
  flex-direction: column;
  min-height: 0;
  margin: 0;
}

.console-topline {
  height: 30px;
  background: var(--panel-dark);
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0;
  padding: 0 12px;
  flex-shrink: 0;
}

.console-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font: 8.5px var(--mono);
  letter-spacing: 0.9px;
  color: #e2e6eb;
  white-space: nowrap;
}

.section-index {
  color: var(--lime);
}

.channel-count {
  color: #b5bcc4;
  border-left: 1px solid var(--line);
  padding-left: 8px;
  font-size: 8px;
}

.console-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.shortcut-hint {
  font-size: 8.5px;
  color: #c2c8d0;
  white-space: nowrap;
}

.reset-button {
  padding: 3px 7px;
  background: var(--panel-mid);
  border: 1px solid var(--line);
  border-radius: 3px;
  color: #eef1f4;
  font: 8px var(--mono);
  letter-spacing: 0.3px;
  cursor: pointer;
  white-space: nowrap;
}

.reset-button:hover {
  color: var(--lime);
  border-color: #7c9252;
  background: var(--panel-light);
}

.reset-button span {
  font-size: 10.5px;
  margin-right: 2px;
}

.dock-bar-section-hidden {
  display: none !important;
}

.dock-tab-btn.bar-content-hidden {
  opacity: 0.65;
}

/* ========================================================================== */
/* CHANNEL GRID & CONNECTED STRIPS (LEBAR LEBIH LEGA & SEJAJAR)               */
/* ========================================================================== */
.channel-grid {
  display: grid;
  grid-template-columns: repeat(11, minmax(104px, 1fr));
  align-items: stretch;
  gap: 0;
  padding: 0;
  width: 100%;
  max-width: 100%;
  background: #44444b;
  flex: 1 0 auto;
  min-height: 0;
  overflow-x: auto;
  overflow-y: visible;
  -webkit-overflow-scrolling: touch;
  scroll-padding-left: 0;
}

.channel-strip {
  min-width: 104px;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 0;
  padding: 0;
  border-radius: 0;
  background: transparent;
  border: none;
  border-right: 1px solid var(--channel-col-divider);
  box-shadow: none;
}

.channel-strip:last-child {
  border-right: none;
}

.channel-strip.mic-strip {
  --strip-divider: rgba(199, 250, 84, 0.28);
}

.channel-strip.media-strip {
  --strip-divider: rgba(91, 214, 207, 0.28);
}

.channel-strip.aux-strip {
  --strip-divider: rgba(243, 208, 107, 0.28);
}

.channel-strip.master-strip {
  --strip-divider: rgba(255, 255, 255, 0.32);
  border-left: 8px solid rgba(250, 250, 250, 0.08);
  background: #44444b;
}

/* ========================================================================== */
/* CARD INPUT TARGET (CH 1 & 2) DAN CARD JUDUL CHANNEL STATIS (SISANYA)       */
/* ========================================================================== */
.card-input-target,
.card-title-only {
  background: rgba(24, 27, 31, 0.3);
  border: none;
  border-top: 1px solid var(--strip-divider);
  border-bottom: 1px solid var(--strip-divider);
  border-radius: 0;
  padding: 0 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 0 0 42px;
  height: 42px;
  min-height: 42px;
  max-height: 42px;
}

.card-input-target .input-select-wrap {
  position: relative;
  width: 100%;
  margin: 0;
}

.card-input-target .input-target-select {
  width: 100%;
  height: 28px;
  padding: 0 22px 0 8px;
  background: var(--panel-dark);
  border: 1px solid #596068;
  border-radius: 3px;
  color: var(--text);
  font: 700 8.5px var(--mono);
  letter-spacing: 0;
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  outline: none;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.card-input-target .input-target-select:hover,
.card-input-target .input-target-select:focus {
  border-color: var(--lime);
  background: var(--panel-mid);
}

.card-input-target .input-select-wrap::after {
  content: '▾';
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--lime);
  font-size: 10px;
  pointer-events: none;
}

.channel-title-card {
  width: 100%;
  height: 28px;
  padding: 0 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--panel-mid);
  border: 1px solid #596068;
  border-radius: 3px;
  color: #eef1f4;
  font: 700 8.5px var(--mono);
  letter-spacing: 0.4px;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: default;
  user-select: none;
  -webkit-user-select: none;
  pointer-events: none;
}

/* ========================================================================== */
/* CARD GUEST ON / OFF                                                        */
/* ========================================================================== */
.card-guest-toggle {
  background: rgba(24, 27, 31, 0.34);
  border: none;
  border-top: 1px solid var(--strip-divider);
  border-bottom: 1px solid var(--strip-divider);
  border-radius: 0;
  padding: 6px 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex: 0 0 42px;
  height: 42px;
  min-height: 42px;
  max-height: 42px;
}

.guest-card-title {
  font: 700 8px var(--mono);
  letter-spacing: 0.4px;
  color: #e2e6eb;
  user-select: none;
}

.guest-power-btn {
  height: 26px;
  min-width: 44px;
  padding: 0 8px;
  background: var(--panel-dark);
  border: 1px solid #596068;
  border-radius: 3px;
  color: #aeb5be;
  font: 700 8px var(--mono);
  letter-spacing: 0.4px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.guest-power-btn:hover {
  border-color: #8c959f;
  color: #ffffff;
}

.guest-power-btn.active {
  background: var(--lime);
  border-color: var(--lime);
  color: #18200e;
  box-shadow: 0 0 8px rgba(199, 250, 84, 0.35);
}

/* ========================================================================== */
/* CARD INSERT, SENDS & BOTTOM                                                */
/* ========================================================================== */
.card-insert,
.card-sends {
  background: rgba(24, 27, 31, 0.22);
  border: none;
  border-top: 1px solid var(--strip-divider);
  border-bottom: 1px solid var(--strip-divider);
  border-radius: 0;
  padding: 7px 8px 9px;
  display: flex;
  flex-direction: column;
}

.card-insert {
  flex: 0 0 var(--insert-row-height);
  height: var(--insert-row-height);
  min-height: var(--insert-row-height);
  max-height: var(--insert-row-height);
  overflow: hidden;
}

.card-sends {
  flex: 1 1 auto;
  min-height: 235px;
  gap: 6px;
}

.card-insert + .card-sends {
  border-top: 1px solid var(--strip-divider);
}

.card-bottom {
  background: transparent;
  border: none;
  border-top: 1px solid var(--strip-divider);
  border-radius: 0;
  padding: 0;
  flex: 0 0 auto;
  margin-top: auto;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 0;
}

.empty-send-box {
  flex: 1 1 auto;
  min-height: 185px;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  color: #aeb5be;
  font-size: 8.5px;
  line-height: 1.35;
}

.channel-bottom-label {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 6px;
  text-align: center;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  touch-action: manipulation;
  box-sizing: border-box;
}

.channel-box-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 3px;
  border-radius: 1px;
  background: linear-gradient(180deg, rgba(225, 225, 225, 0.25), rgba(225, 225, 225, 0.08));
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #cfd7e0;
}

/* ========================================================================== */
/* INSERT SLOTS                                                               */
/* ========================================================================== */
.insert-section {
  flex-shrink: 0;
}

.insert-list {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 3px;
  margin-top: 5px;
}

.insert-slot {
  width: 100%;
  min-height: 19px;
  padding: 2px 5px;
  background: #2f3338;
  border: 1px solid #596068;
  border-radius: 3px;
  color: #9aa2aa;
  font: 600 7.5px var(--sans);
  line-height: 1.15;
  text-align: center;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}

.insert-slot[aria-disabled="true"] {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: default;
}

.insert-slot:hover {
  border-color: #7d96b8;
  color: #dce4ee;
}

.insert-slot.active {
  background: #3a424d;
  border-color: #6b93c9;
  color: #f3f6fa;
  box-shadow: inset 0 0 0 0.5px rgba(107, 147, 201, 0.35);
}

/* ========================================================================== */
/* STRIP HEADER & SOURCE CONTROLS                                             */
/* ========================================================================== */
.strip-header {
  min-height: 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  flex-shrink: 0;
}

.strip-header > div {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.channel-number {
  font: 8px var(--mono);
  color: #d6dce4;
  flex-shrink: 0;
}

.strip-header h2 {
  font-size: 9.5px;
  letter-spacing: 0.35px;
  margin: 0;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.source-tag {
  padding: 1.5px 3.5px;
  border-radius: 2px;
  font: 6.5px var(--mono);
  letter-spacing: 0.3px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  white-space: nowrap;
  flex-shrink: 0;
}

.mic-tag {
  background: #27321d;
  color: #c7ea91;
}

.media-tag {
  background: #1e2c2d;
  color: #8ce0da;
}

.master-tag {
  background: #333c20;
  color: var(--lime);
}

.source-control {
  min-height: 40px;
  flex-shrink: 0;
}

.source-button {
  width: 100%;
  height: 38px;
  border: 1px solid var(--line);
  background: var(--panel-dark);
  border-radius: 4px;
  padding: 0 5px;
  display: flex;
  align-items: center;
  text-align: left;
  gap: 5px;
  color: var(--text);
  cursor: pointer;
}

.source-button:hover {
  border-color: #7c9252;
  background: #3a3a41;
}

.source-icon {
  height: 18px;
  width: 18px;
  flex-shrink: 0;
  border: 1px solid var(--line);
  background: var(--panel-mid);
  border-radius: 3px;
  display: grid;
  place-items: center;
  color: var(--lime);
  font-size: 11px;
}

.source-button > span:nth-child(2) {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.source-button b {
  font-size: 7.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.source-button small {
  font-size: 6.5px;
  color: #c2c8d0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.connect-arrow {
  color: #c6d0b6;
  margin-left: auto;
  font-size: 10px;
  flex-shrink: 0;
}

/* ========================================================================== */
/* VOICE FX KNOBS                                                             */
/* ========================================================================== */
.fx-section {
  flex-shrink: 0;
}

.section-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: #fff;
  font: 7.5px var(--mono);
  letter-spacing: 0.6px;
}

.fx-badge {
  border: 1px solid var(--line);
  background: var(--panel-dark);
  border-radius: 3px;
  padding: 1px 3.5px;
  color: #fff;
  font-size: 6px;
}

.fx-section .knob-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;
}

.knob-control {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.5px;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 2px;
  cursor: ns-resize;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.knob-control input,
.knob-control input[type="range"] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  z-index: 2;
  pointer-events: none;
  touch-action: none;
}

.knob-name {
  font: 7px var(--mono);
  letter-spacing: 0.3px;
  color: #e2e6eb;
  line-height: 1.1;
  text-align: center;
}

.knob {
  --knob-pct: 0;
  --knob-angle: -135deg;
  position: relative;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: transparent;
  pointer-events: none;
  touch-action: none;
  transition: none;
}

.knob::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: conic-gradient(
    from 225deg,
    var(--lime) 0deg calc(var(--knob-pct) * 2.7deg),
    #24282e calc(var(--knob-pct) * 2.7deg) 270deg,
    transparent 270deg 360deg
  );
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px));
  mask: radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px));
}

.knob-control output {
  font: 500 7.5px var(--mono);
  color: #cfd6de;
  line-height: 1.1;
  text-align: center;
}

.knob::after {
  content: '';
  position: absolute;
  inset: 3.5px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #4b5159, #1c2025 75%);
  border: 1px solid #636a73;
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.16), 0 2px 4px rgba(0, 0, 0, 0.55);
}

.knob i {
  position: relative;
  z-index: 2;
  display: block;
  width: 100%;
  height: 100%;
  transform: rotate(var(--knob-angle, -135deg));
  transition: none;
}

.knob i::after {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 1.8px;
  height: 14px;
  border-radius: 2px;
  background: #f2f5f8;
  box-shadow: 0 0 3px rgba(255, 255, 255, 0.5);
}

/* ========================================================================== */
/* MEDIA & MASTER TOP SECTIONS                                                */
/* ========================================================================== */
.media-source {
  height: auto;
  flex-shrink: 0;
}

.input-label {
  display: block;
  color: #dce1e7;
  font: 7px var(--mono);
  letter-spacing: 0.45px;
  margin-bottom: 2px;
}

.capture-button {
  width: 100%;
  height: 18px;
  margin-top: 3px;
  border: 1px solid #647c54;
  background: #233024;
  color: #d2f59c;
  border-radius: 3px;
  font: 7px var(--mono);
  letter-spacing: 0.1px;
  cursor: pointer;
}

.capture-button:hover {
  background: #2e4030;
}

.capture-note {
  display: block;
  font-size: 6.5px;
  color: #c2c8d0;
  margin-top: 2px;
  line-height: 1.2;
}

.player-source {
  height: auto;
  flex-shrink: 0;
}

.file-drop {
  height: 30px;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 4px;
  border: 1px dashed var(--line);
  background: var(--panel-dark);
  border-radius: 3px;
  padding: 0 4px;
  cursor: pointer;
}

.file-drop:hover {
  border-color: #7c9252;
}

.file-icon {
  color: var(--cyan);
  font-size: 11px;
  flex-shrink: 0;
}

.file-drop > span:nth-child(2) {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.file-drop b {
  font-size: 7px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-drop small {
  font-size: 6px;
  color: #c2c8d0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-plus {
  margin-left: auto;
  color: #cfd6de;
  font-size: 10px;
  flex-shrink: 0;
}

.player-controls {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-top: 3px;
}

.player-controls button {
  height: 16px;
  width: 17px;
  flex-shrink: 0;
  background: var(--panel-dark);
  border: 1px solid var(--line);
  border-radius: 3px;
  color: #eef1f4;
  font-size: 6.5px;
  cursor: pointer;
  padding: 0;
}

.player-controls button:hover {
  color: var(--lime);
}

.player-progress {
  flex: 1;
  min-width: 0;
}

.progress-track {
  height: 2.5px;
  background: #1c2025;
  border-radius: 3px;
  overflow: hidden;
}

.progress-track i {
  height: 100%;
  width: 0;
  background: var(--lime);
  display: block;
}

.player-time,
.player-extra {
  display: flex;
  justify-content: space-between;
  gap: 2px;
  color: #cfd6de;
  font: 6px var(--mono);
  margin-top: 2px;
}

.player-state {
  color: #c4e490;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.master-strip .insert-list {
  display: flex;
  align-items: stretch;
}

.master-routing {
  width: 100%;
  min-height: 44px;
  margin-top: 4px;
  border: 1px solid var(--line);
  background: var(--panel-dark);
  border-radius: 3px;
  display: flex;
  align-items: center;
  padding: 5px 6px;
  gap: 5px;
  flex-shrink: 0;
  overflow: hidden;
}

.routing-icon {
  display: grid;
  place-items: center;
  height: 18px;
  width: 18px;
  flex-shrink: 0;
  border-radius: 3px;
  color: var(--lime);
  background: #2f3822;
  font-size: 11px;
}

.master-routing > span:nth-child(2) {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.master-routing b {
  font: 700 7px var(--mono);
  color: #eef2ea;
  letter-spacing: 0.25px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.master-routing small {
  font-size: 6px;
  color: #b5beae;
  line-height: 1.2;
  white-space: normal;
  word-break: break-word;
}

.route-light {
  margin-left: auto;
  width: 5px;
  height: 5px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--lime);
  box-shadow: 0 0 6px #a5db4b88;
}

.pad-source {
  height: auto;
  flex-shrink: 0;
}

.pad-source .file-drop {
  height: 28px;
}

.pad-source .player-controls {
  margin-top: 3px;
}

.pad-source .player-time {
  font-size: 6px;
}

/* ========================================================================== */
/* AREA PAN, FADER & METERS                                                 */
/* ========================================================================== */
.media-spacer,
.media-spacer-channel {
  flex: 0 0 4px;
  height: 4px;
  min-height: 2px;
  max-height: 4px;
}

.channel-strip .pan-box {
  margin-top: 0;
  padding: 7px 8px 8px;
  border: none;
  border-top: 1px solid var(--strip-divider);
  border-bottom: 1px solid var(--strip-divider);
  border-radius: 0;
  background: rgba(24, 27, 31, 0.25);
  flex-shrink: 0;
  min-width: 0;
}

.channel-strip .pan-box .pan-header {
  margin-bottom: 4px;
}

.channel-strip .pan-box .pan-slider-wrap {
  width: 100%;
  height: 18px;
}

.channel-strip.master-strip .pan-box-spacer {
  height: 45px;
  border-top: 1px solid var(--strip-divider);
  border-bottom: 1px solid var(--strip-divider);
  flex-shrink: 0;
}

.channel-strip.mic-strip .pan-header output,
.channel-strip.mic-strip .pan-fill {
  color: var(--lime);
  background: var(--lime);
}

.channel-strip.media-strip .pan-header output,
.channel-strip.media-strip .pan-fill {
  color: var(--cyan);
  background: var(--cyan);
}

.channel-strip.aux-strip .pan-header output,
.channel-strip.aux-strip .pan-fill {
  color: #f3d06b;
  background: #f3d06b;
}

.channel-strip .pan-box .pan-header output {
  background: transparent;
}

.master-strip .master-fader-area {
  flex-shrink: 0;
}

.fader-with-meter {
  display: flex;
  align-items: stretch;
  gap: 8px;
  flex: 0 0 auto;
  height: 210px;
  min-height: 190px;
  max-height: 230px;
  padding: 8px 7px;
  border: none;
  border-bottom: 1px solid var(--strip-divider);
  border-radius: 0;
  background: #44444b;
  box-shadow: none;
}

.fader-area {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.fader-readout {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 14px;
  font: 400 6.2px var(--mono);
  color: #c5ccd4;
  letter-spacing: 0.25px;
  flex-shrink: 0;
  margin-bottom: 4px;
}

.fader-readout output {
  font: 400 6.2px var(--mono);
  color: #c5ccd4;
  letter-spacing: 0.25px;
  opacity: 0.9;
  white-space: nowrap;
}

.fader-control {
  flex: 1 1 auto;
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding-left: 26px;
  background-image: repeating-linear-gradient(
    to bottom,
    rgba(255, 255, 255, 0.34) 0,
    rgba(255, 255, 255, 0.34) 1px,
    transparent 1px,
    transparent calc((100% - 1px) / 10)
  );
  background-size: 22px 100%;
  background-position: calc(50% + 9px) top;
  background-repeat: no-repeat;
}

.fader-scale {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 3px;
  right: auto;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  pointer-events: none;
  z-index: 2;
}

.fader-scale span {
  font: 500 6px var(--mono);
  color: #cfd6de;
  line-height: 1;
  letter-spacing: -0.35px;
  padding-right: 3px;
  transform: translateY(-35%);
}

.fader-control::before {
  content: '';
  position: absolute;
  left: calc(50% + 9px);
  transform: translateX(-50%);
  top: 0;
  bottom: 0;
  width: 6px;
  background: linear-gradient(90deg, #111418 0%, #2b3038 50%, #14171b 100%);
  border-radius: 99px;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.85), 0 1px 0 rgba(255, 255, 255, 0.14);
  z-index: 1;
}

.fader-control::after {
  content: '';
  position: absolute;
  left: calc(50% + 9px);
  transform: translateX(-50%);
  top: 12%;
  height: 24%;
  width: 24px;
  pointer-events: none;
  z-index: 0;
  background-image: radial-gradient(rgba(255, 255, 255, 0.35) 1px, transparent 1px);
  background-size: 4px 4px;
  -webkit-mask-image: linear-gradient(90deg, #000 0 34%, transparent 34% 66%, #000 66% 100%);
  mask-image: linear-gradient(90deg, #000 0 34%, transparent 34% 66%, #000 66% 100%);
}

.channel-fader {
  position: absolute;
  z-index: 4;
  appearance: none;
  -webkit-appearance: none;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  background: transparent;
  writing-mode: vertical-lr;
  direction: rtl;
  opacity: 0;
  pointer-events: none;
  touch-action: none;
}

.fader-cap {
  pointer-events: auto;
  cursor: ns-resize;
  position: absolute;
  z-index: 5;
  left: calc(50% + 9px);
  top: calc((100 - var(--fader, 100)) * 1% - 18.5px);
  transform: translateX(-50%);
  width: 24px;
  height: 37px;
  border-radius: 2px;
  background:
    linear-gradient(
      180deg,
      transparent 0%,
      transparent 48%,
      #ffffff 48%,
      #ffffff 52%,
      transparent 52%,
      transparent 100%
    ),
    repeating-linear-gradient(
      180deg,
      #545a62 0px,
      #2d3238 2px,
      #16191d 5px,
      #3b4149 6px
    );
  border-top: 1px solid #2b3036;
  border-bottom: 1px solid #0e1013;
  border-left: 1px solid #5c636c;
  border-right: 1px solid #5c636c;
  box-shadow:
    2px 4px 7px rgba(0, 0, 0, 0.7),
    1px 1px 2px rgba(0, 0, 0, 0.85),
    inset 0 2px 3px rgba(255, 255, 255, 0.24),
    inset 0 -3px 5px rgba(0, 0, 0, 0.8);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.fader-scale span:first-child,
.fader-scale span:last-child {
  transform: translateY(0);
}

.fader-scale span.zero {
  color: var(--lime);
  font-weight: 700;
}

.meter-area {
  width: 18px;
  height: calc(100% - 18px);
  margin-top: 18px;
  margin-right: 2px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-self: flex-start;
}

.stereo-meter,
.master-tall-meter {
  width: 100%;
  height: 100%;
  flex: 1 1 auto;
  display: flex;
  gap: 1px;
  background: #14171b;
  border-radius: 2px;
  overflow: hidden;
}

.meter-track,
.master-meter-track {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: 100%;
  background: #14171b;
  border: 0;
  border-radius: 0;
  overflow: hidden;
}

.meter-fill {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 0;
  overflow: hidden;
  background: transparent;
  transition: height 0.085s linear;
}

.meter-fill::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 100%;
  min-height: 192px;
  background: linear-gradient(
    to top,
    #4dad1d 0%,
    #71cd29 65%,
    #d6f455 72%,
    #ffad48 86%,
    #ff5b52 100%
  );
}

.master-meter-track .meter-fill::before {
  height: 100%;
  min-height: 192px;
  background: linear-gradient(
    to top,
    #4dad1d 0%,
    #71d129 60%,
    #c5e94d 82%,
    #ffab44 94%,
    #ff5750 100%
  );
}

.meter-ticks {
  display: none;
}

.clip-light {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 8px;
  background: #3d362e;
  z-index: 2;
}

.clip-light.clipping {
  background: #ff453e;
  box-shadow: 0 0 6px #ff453e;
}

/* ========================================================================== */
/* PAN SLIDER HORIZONTAL & OUTPUT                                             */
/* ========================================================================== */
.pan-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  color: #e2e6eb;
  font: 700 7px var(--mono);
  letter-spacing: 0.4px;
  min-width: 0;
}

.pan-header span {
  flex-shrink: 0;
}

.pan-header output {
  display: inline-block;
  flex-shrink: 0;
  color: var(--lime);
  font: 700 7.5px var(--mono);
  line-height: 1;
  white-space: nowrap;
}

.pan-slider-wrap {
  position: relative;
  display: block;
  width: 100%;
  height: 18px;
  touch-action: none;
}

.pan-track {
  position: relative;
  width: 100%;
  height: 16px;
  top: 2px;
  border-radius: 5px;
  background: var(--panel-dark);
  border: 1px solid var(--line);
  pointer-events: none;
}

.pan-fill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--pan-fill-left, 50%);
  width: var(--pan-fill-width, 0%);
  background: #fff;
  border-radius: 2px;
}

.pan-center-mark {
  position: absolute;
  left: 50%;
  top: 1px;
  bottom: 1px;
  width: 1.5px;
  transform: translateX(-50%);
  background: rgba(255, 255, 255, 0.6);
}

.pan-slider-wrap input[type="range"],
.channel-strip[data-channel] input[type="range"][data-pan] {
  position: absolute;
  inset: 0;
  z-index: 4;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
  touch-action: none;
}

.channel-strip[data-channel] input[type="range"][data-pan]:focus-visible ~ .pan-track {
  border-color: var(--lime);
  box-shadow: 0 0 0 1px var(--lime);
}

.pan-thumb {
  --pan-pct: 50;
  position: absolute;
  z-index: 3;
  left: calc(6px + (100% - 12px) * (var(--pan-pct) / 100));
  top: 55%;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #ffffff;
  border: 1px solid #5c636c;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.65);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

/* ========================================================================== */
/* STRIP BOTTOM & FOOTER                                                      */
/* ========================================================================== */
.strip-bottom {
  padding: 7px 6px;
  border-top: 1px solid var(--strip-divider);
  border-bottom: 1px solid var(--strip-divider);
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.master-strip .strip-bottom {
  justify-content: space-between;
  gap: 4px;
}

.channel-buttons {
  display: flex;
  gap: 4px;
}

.mix-toggle {
  height: 20px;
  min-width: 30px;
  padding: 0 5px;
  background: var(--panel-dark);
  border: 1px solid var(--line);
  border-radius: 3px;
  color: #e2e6eb;
  font: 6px var(--mono);
  cursor: pointer;
}

.mix-toggle:hover {
  border-color: #9ba3ad;
  background: var(--panel-mid);
}

.mute-toggle.active {
  background: #6a2828;
  border-color: #c25752;
  color: #ffb2aa;
}

.solo-toggle.active {
  background: #3d4b1e;
  border-color: #889e41;
  color: var(--lime);
}

.master-bottom .master-pan-label {
  display: flex;
  flex-direction: column;
  gap: 1px;
  color: #cfd6de;
  font: 6.5px var(--mono);
}

.master-bottom .master-pan-label span:last-child {
  color: #aeb5be;
}

.master-pan-label i {
  font-style: normal;
  color: var(--lime);
}

.footer-dot {
  width: 4px;
  height: 4px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #8c959f;
}

.master-footer-dot {
  background: var(--lime);
  box-shadow: 0 0 5px #c7fa5470;
}

.footer-right {
  margin-left: auto;
  color: #b5bcc4;
}

.page-footer {
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--panel-dark);
  border-top: 1px solid var(--line);
  padding: 0 12px;
  color: #c2c8d0;
  font: 7.5px var(--mono);
  letter-spacing: 0.55px;
  flex-shrink: 0;
}

.page-footer b {
  color: #d7e5be;
  padding: 0 3px;
}

.footer-center {
  color: #c2c8d0;
}

.footer-center i {
  display: inline-block;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--lime);
  margin-right: 5px;
  box-shadow: 0 0 5px #c7fa5470;
}

/* ========================================================================== */
/* TOAST, DIALOG & SETTINGS                                                 */
/* ========================================================================== */
.toast {
  position: fixed;
  bottom: 48px;
  left: 50%;
  transform: translate(-50%, 20px);
  background: var(--panel-dark);
  border: 1px solid var(--line);
  color: #eef1f4;
  padding: 10px 15px;
  border-radius: 4px;
  font-size: 11px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.55);
  opacity: 0;
  pointer-events: none;
  transition: 0.25s;
  z-index: 80;
  max-width: 90vw;
}

.toast.show {
  opacity: 1;
  transform: translate(-50%, 0);
}

dialog {
  width: min(460px, calc(100% - 24px));
  padding: 0;
  background: var(--panel-dark);
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: 6px;
  box-shadow: 0 20px 80px rgba(0, 0, 0, 0.7);
}

dialog::backdrop {
  background: rgba(10, 12, 15, 0.75);
  backdrop-filter: blur(4px);
}

dialog form {
  padding: 24px 26px 22px;
  position: relative;
}

dialog .eyebrow {
  color: var(--lime);
}

dialog h2 {
  font-size: 22px;
  letter-spacing: -0.8px;
  margin: 8px 0 12px;
}

dialog ol {
  padding-left: 18px;
  color: #d6dce4;
  font-size: 11.5px;
  line-height: 1.7;
}

dialog li {
  padding-left: 4px;
  margin-bottom: 4px;
}

dialog b {
  color: #fff;
}

dialog .dialog-note {
  font-size: 10.5px;
  line-height: 1.5;
  color: #c2c8d0;
  padding: 9px;
  background: var(--panel-mid);
  border-left: 2px solid #8ba74d;
}

.dialog-close {
  position: absolute;
  right: 14px;
  top: 10px;
  background: none;
  border: 0;
  color: #e2e6eb;
  font-size: 22px;
  cursor: pointer;
}

.dialog-ok {
  width: 100%;
  margin-top: 6px;
  height: 34px;
  background: var(--lime);
  border: 0;
  border-radius: 3px;
  color: #18200e;
  font: 9.5px var(--mono);
  letter-spacing: 0.7px;
  cursor: pointer;
}

.settings-dialog {
  border: 1px solid #2e343d;
  border-radius: 12px;
  padding: 0;
  background: #14171c;
  color: #e6edf3;
  max-width: 440px;
  width: calc(100% - 24px);
}

.settings-dialog::backdrop {
  background: rgba(0, 0, 0, 0.65);
}

.settings-card {
  display: flex;
  flex-direction: column;
  padding: 0;
}

.settings-header,
.settings-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #262b33;
}

.settings-footer {
  border-top: 1px solid #262b33;
  border-bottom: 0;
  justify-content: flex-end;
}

.settings-header h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.settings-body {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: 70vh;
  overflow-y: auto;
}

.settings-section h3 {
  margin: 0 0 8px;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #c7fa54;
}

.settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0;
  font-size: 13px;
}

.settings-row select {
  background: #1f242c;
  color: #e6edf3;
  border: 1px solid #343b46;
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 12px;
  max-width: 58%;
}

.settings-row input[type="checkbox"]:not(.switch-toggle input) {
  width: 16px;
  height: 16px;
  accent-color: var(--lime);
  cursor: pointer;
}

.preset-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.preset-btn,
.primary-btn,
.icon-btn {
  background: #222730;
  color: #e6edf3;
  border: 1px solid #343b46;
  border-radius: 6px;
  padding: 7px 12px;
  font-size: 12px;
}

.preset-btn.danger {
  border-color: #6e3232;
  color: #ff9b9b;
}

.primary-btn {
  background: #c7fa54;
  color: #111418;
  border-color: #c7fa54;
  font-weight: 600;
}

.app-shell #mixerConsoleView,
.app-shell .channel-grid {
  transition: transform 0.22s ease;
  transform: translateY(0);
}

.app-shell.mixer-lowered #mixerConsoleView,
.app-shell.mixer-lowered .channel-grid {
  transform: translateY(0);
}

.app-shell.mixer-hidden .channel-grid {
  display: none !important;
}

@media (max-width: 900px) {
  .shortcut-hint {
    display: none;
  }

  .intro-row {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .master-card {
    min-width: 0;
    width: 100%;
  }
}

@media (max-width: 560px) {
  .app-shell {
    padding: 0;
  }

  .channel-grid {
    grid-template-columns: repeat(11, minmax(102px, 1fr));
  }

  .channel-strip {
    min-width: 102px;
    padding: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition-duration: 0.01ms !important;
  }
}
