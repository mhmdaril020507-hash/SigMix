(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  let mediaRecorder = null;
  let recordedChunks = [];
  let recordTimerId = null;
  let recordElapsedSec = 0;
  let downloadObjectUrl = '';
  let playerObjectUrl = '';
  let lastActiveTab = 'scene';

  function formatTime(totalSec) {
    const safeSec = Math.max(0, Math.floor(Number(totalSec) || 0));
    const minutes = String(Math.floor(safeSec / 60)).padStart(2, '0');
    const seconds = String(safeSec % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  function notify(message) {
    if (!message) return;
    if (typeof window.showToast === 'function') {
      window.showToast(message);
      return;
    }
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  function setPanelVisible(panelEl, isVisible) {
    if (!panelEl) return;
    panelEl.hidden = !isVisible;
    panelEl.setAttribute('aria-hidden', String(!isVisible));
    panelEl.classList.toggle('is-open', isVisible);
    panelEl.style.display = isVisible ? 'block' : 'none';
  }

  function closeAllPanels() {
    setPanelVisible($('#recordPanel'), false);
    setPanelVisible($('#playerPanel'), false);
  }

  function setTabActive(tabName) {
    $$('.top-tab-bar .top-tab').forEach(tab => {
      const matched = tab.dataset.tab === tabName;
      tab.classList.toggle('active', matched);
      tab.setAttribute('aria-pressed', String(matched));
    });
  }

  function openTabPanel(tabName) {
    const currentTab = $('.top-tab-bar .top-tab.active')?.dataset.tab || 'scene';
    if (currentTab !== 'record' && currentTab !== 'player') {
      lastActiveTab = currentTab;
    }

    closeAllPanels();

    if (tabName === 'record') {
      setTabActive('record');
      setPanelVisible($('#recordPanel'), true);
      return;
    }

    if (tabName === 'player') {
      setTabActive('player');
      setPanelVisible($('#playerPanel'), true);
      return;
    }

    setTabActive('scene');
  }

  function resolveRecordingStream() {
    const core = window.__sigitalllPadCore;
    if (core && typeof core.getRecordStream === 'function') {
      const stream = core.getRecordStream();
      if (stream) return stream;
    }

    const ctx = core?.getContext?.() || window.__sigitalllAudioCtx || null;
    if (ctx && typeof ctx.createMediaStreamDestination === 'function') {
      const dest = ctx.createMediaStreamDestination();
      const masterNode =
        core?.masterGain ||
        core?.masterBus ||
        core?.channels?.get?.(5)?.input ||
        null;

      if (masterNode && typeof masterNode.connect === 'function') {
        try {
          masterNode.connect(dest);
        } catch (_) {}
      }
      return dest.stream;
    }

    return null;
  }

  function updateRecordControls({ recording }) {
    const startBtn = $('#startRecordBtn');
    const stopBtn = $('#stopRecordBtn');
    const badge = $('#recordStatusBadge');

    if (startBtn) startBtn.disabled = recording;
    if (stopBtn) stopBtn.disabled = !recording;
    if (badge) {
      badge.textContent = recording ? '● Merekam…' : 'Siap merekam';
    }
  }

  function startRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') return;

    const stream = resolveRecordingStream();
    if (!stream || typeof MediaRecorder === 'undefined') {
      notify('Stream audio mixer belum aktif atau tidak didukung');
      return;
    }

    recordedChunks = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : '';

    try {
      mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch (err) {
      console.error('Gagal membuat MediaRecorder:', err);
      notify('Perekaman gagal dimulai');
      return;
    }

    mediaRecorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      clearInterval(recordTimerId);
      recordTimerId = null;

      const blob = new Blob(recordedChunks, {
        type: mediaRecorder?.mimeType || 'audio/webm'
      });

      if (downloadObjectUrl) {
        URL.revokeObjectURL(downloadObjectUrl);
        downloadObjectUrl = '';
      }
      downloadObjectUrl = URL.createObjectURL(blob);

      const dlLink = $('#downloadRecordLink');
      if (dlLink) {
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        dlLink.href = downloadObjectUrl;
        dlLink.download = `sigitalll-mix-${stamp}.webm`;
        dlLink.style.display = 'inline-flex';
      }

      updateRecordControls({ recording: false });
      const badge = $('#recordStatusBadge');
      if (badge) badge.textContent = 'Selesai direkam';
      notify('Rekaman selesai dan siap diunduh');
    };

    recordElapsedSec = 0;
    const timerEl = $('#recordTimer');
    if (timerEl) timerEl.textContent = '00:00';

    mediaRecorder.start(250);
    updateRecordControls({ recording: true });

    recordTimerId = setInterval(() => {
      recordElapsedSec += 1;
      if (timerEl) timerEl.textContent = formatTime(recordElapsedSec);
    }, 1000);

    notify('Perekaman dimulai');
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
  }

  function toggleRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      stopRecording();
    } else {
      startRecording();
    }
  }

  async function attachAudioToChannel4(audioEl) {
    const core = window.__sigitalllPadCore;
    if (!core || !audioEl) return;

    if (typeof core.attachPlayerSource === 'function') {
      await core.attachPlayerSource(audioEl);
    } else if (typeof core.setPlayerElement === 'function') {
      await core.setPlayerElement(audioEl);
    }
  }

  async function togglePlayerPlayback() {
    const audioPlayer = $('#audioPlayer');
    const playPauseBtn = $('#togglePlayAudioBtn');

    if (!audioPlayer || !audioPlayer.src) {
      notify('Pilih file audio terlebih dahulu pada tab Player');
      return;
    }

    if (audioPlayer.paused) {
      try {
        await attachAudioToChannel4(audioPlayer);
        await audioPlayer.play();
        if (playPauseBtn) playPauseBtn.textContent = '❚❚ Pause';
        notify('Player diputar');
      } catch (_) {}
    } else {
      audioPlayer.pause();
      if (playPauseBtn) playPauseBtn.textContent = '▶ Play';
      notify('Player dijeda');
    }
  }

  function isEditableTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    return false;
  }

  function bindKeyboardShortcuts() {
    window.addEventListener('keydown', event => {
      if (event.repeat) return;
      if (isEditableTarget(event.target)) return;

      const key = String(event.key || '').toLowerCase();

      if (event.altKey && !event.ctrlKey && !event.metaKey && key === 'r') {
        event.preventDefault();
        toggleRecording();
        return;
      }

      if (event.altKey && !event.ctrlKey && !event.metaKey && key === 'p') {
        event.preventDefault();
        togglePlayerPlayback();
      }
    });
  }

  function init() {
    closeAllPanels();

    $$('.top-tab-bar .top-tab').forEach(tabBtn => {
      const tabName = tabBtn.dataset.tab;
      if (tabName === 'record' || tabName === 'player') {
        tabBtn.addEventListener('click', () => {
          const panel = tabName === 'record' ? $('#recordPanel') : $('#playerPanel');
          const isOpen = Boolean(panel && !panel.hidden);
          if (isOpen) {
            closeAllPanels();
            setTabActive(lastActiveTab || 'scene');
          } else {
            openTabPanel(tabName);
          }
        });
      } else if (tabName === 'scene') {
        tabBtn.addEventListener('click', () => {
          lastActiveTab = 'scene';
          closeAllPanels();
          setTabActive('scene');
        });
      }
    });

    $('#closeRecordPanelBtn')?.addEventListener('click', () => {
      closeAllPanels();
      setTabActive(lastActiveTab || 'scene');
    });

    $('#closePlayerPanelBtn')?.addEventListener('click', () => {
      closeAllPanels();
      setTabActive(lastActiveTab || 'scene');
    });

    $('#startRecordBtn')?.addEventListener('click', startRecording);
    $('#stopRecordBtn')?.addEventListener('click', stopRecording);

    const fileInput = $('#audioFile');
    const audioPlayer = $('#audioPlayer');
    const chooseBtn = $('#choosePlayerFileBtn');
    const playPauseBtn = $('#togglePlayAudioBtn');
    const stopBtn = $('#stopPlayAudioBtn');
    const trackNameEl = $('#playerTrackName');

    chooseBtn?.addEventListener('click', () => {
      fileInput?.click();
    });

    fileInput?.addEventListener('change', async event => {
      const file = event.target.files?.[0];
      if (!file || !audioPlayer) return;

      if (playerObjectUrl) {
        URL.revokeObjectURL(playerObjectUrl);
        playerObjectUrl = '';
      }
      playerObjectUrl = URL.createObjectURL(file);
      audioPlayer.src = playerObjectUrl;

      if (trackNameEl) trackNameEl.textContent = file.name;
      if (playPauseBtn) {
        playPauseBtn.disabled = false;
        playPauseBtn.textContent = '▶ Play';
      }
      if (stopBtn) stopBtn.disabled = false;

      try {
        await attachAudioToChannel4(audioPlayer);
      } catch (_) {}

      try {
        await audioPlayer.play();
        if (playPauseBtn) playPauseBtn.textContent = '❚❚ Pause';
      } catch (_) {}
    });

    playPauseBtn?.addEventListener('click', togglePlayerPlayback);

    stopBtn?.addEventListener('click', () => {
      if (!audioPlayer) return;
      audioPlayer.pause();
      audioPlayer.currentTime = 0;
      if (playPauseBtn) playPauseBtn.textContent = '▶ Play';
    });

    audioPlayer?.addEventListener('ended', () => {
      if (playPauseBtn) playPauseBtn.textContent = '▶ Play';
    });

    bindKeyboardShortcuts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
