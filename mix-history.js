(() => {
  'use strict';

  const undoBtn = document.getElementById('dockUndoBtn');
  const redoBtn = document.getElementById('dockRedoBtn');
  if (!undoBtn || !redoBtn) return;

  const MAX_HISTORY = 30;
  const CONTROL_SELECTOR = [
    '.channel-fader',
    '[data-pan]',
    '[data-fx]',
    '.input-target-select',
    '.insert-slot',
    '.mix-toggle',
    '.guest-power-btn'
  ].join(',');

  const undoStack = [];
  const redoStack = [];
  let currentSnapshot = null;
  let isApplying = false;
  let pendingClickTimer = null;

  function getControlKey(el, idx) {
    if (el.id) return `id:${el.id}`;
    const channel = el.getAttribute('data-channel') || '';
    const pan = el.getAttribute('data-pan') || '';
    const fx = el.getAttribute('data-fx') || '';
    const insert = el.getAttribute('data-insert') || '';
    const toggle = el.getAttribute('data-toggle') || '';
    const action = el.getAttribute('data-action') || '';
    const cls = Array.from(el.classList || []).sort().join('.');
    const sig = `${el.tagName}|c:${channel}|p:${pan}|f:${fx}|i:${insert}|t:${toggle}|a:${action}|${cls}`;
    return `${sig}#${idx}`;
  }

  function captureSnapshot() {
    const controls = Array.from(document.querySelectorAll(CONTROL_SELECTOR));
    return controls.map((el, idx) => {
      const key = getControlKey(el, idx);
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT') {
        return {
          idx,
          key,
          type: el.type || el.tagName.toLowerCase(),
          value: el.value,
          checked: Boolean(el.checked)
        };
      }
      return {
        idx,
        key,
        type: 'button',
        active: el.classList.contains('active'),
        pressed: el.getAttribute('aria-pressed')
      };
    });
  }

  function isSameSnapshot(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (
        a[i].key !== b[i].key ||
        a[i].value !== b[i].value ||
        a[i].checked !== b[i].checked ||
        a[i].active !== b[i].active ||
        a[i].pressed !== b[i].pressed
      ) {
        return false;
      }
    }
    return true;
  }

  function dispatchControlUpdate(el) {
    if (el.tagName === 'INPUT' || el.tagName === 'SELECT') {
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function findTargetElement(controls, keyMap, item) {
    if (item.key && keyMap.has(item.key)) {
      return keyMap.get(item.key);
    }
    return controls[item.idx] || null;
  }

  function applySnapshot(snap) {
    if (!Array.isArray(snap) || snap.length === 0) return;
    isApplying = true;
    try {
      const controls = Array.from(document.querySelectorAll(CONTROL_SELECTOR));
      const keyMap = new Map();
      controls.forEach((el, idx) => {
        keyMap.set(getControlKey(el, idx), el);
      });

      snap.forEach((item) => {
        const el = findTargetElement(controls, keyMap, item);
        if (!el) return;

        if (el.tagName === 'INPUT' || el.tagName === 'SELECT') {
          if (el.type === 'checkbox') {
            el.checked = Boolean(item.checked);
          } else if (el.value !== item.value) {
            el.value = item.value;
          }
          dispatchControlUpdate(el);
        } else {
          const isActive = Boolean(item.active);
          el.classList.toggle('active', isActive);
          if (item.pressed !== null && item.pressed !== undefined) {
            el.setAttribute('aria-pressed', String(item.pressed));
          } else if (el.hasAttribute('aria-pressed')) {
            el.setAttribute('aria-pressed', String(isActive));
          }
        }
      });

      window.__sigitalllCore?.hooks?.syncShortcutPanelState?.();
      currentSnapshot = captureSnapshot();
    } finally {
      isApplying = false;
      updateButtons();
    }
  }

  function recordChange() {
    if (isApplying) return;
    const latest = captureSnapshot();
    if (!currentSnapshot) {
      currentSnapshot = latest;
      updateButtons();
      return;
    }
    if (!isSameSnapshot(currentSnapshot, latest)) {
      undoStack.push(currentSnapshot);
      if (undoStack.length > MAX_HISTORY) {
        undoStack.shift();
      }
      currentSnapshot = latest;
      redoStack.length = 0;
      updateButtons();
    }
  }

  function updateButtons() {
    const canUndo = undoStack.length > 0;
    const canRedo = redoStack.length > 0;

    undoBtn.disabled = !canUndo;
    redoBtn.disabled = !canRedo;
    undoBtn.classList.toggle('dock-history-disabled', !canUndo);
    redoBtn.classList.toggle('dock-history-disabled', !canRedo);
  }

  undoBtn.addEventListener('click', () => {
    if (isApplying || undoStack.length === 0) return;
    const activeSnap = currentSnapshot || captureSnapshot();
    const target = undoStack.pop();
    redoStack.push(activeSnap);
    if (redoStack.length > MAX_HISTORY) {
      redoStack.shift();
    }
    applySnapshot(target);
  });

  redoBtn.addEventListener('click', () => {
    if (isApplying || redoStack.length === 0) return;
    const activeSnap = currentSnapshot || captureSnapshot();
    const target = redoStack.pop();
    undoStack.push(activeSnap);
    if (undoStack.length > MAX_HISTORY) {
      undoStack.shift();
    }
    applySnapshot(target);
  });

  document.addEventListener('input', (e) => {
    if (!isApplying && e.target && e.target.matches(CONTROL_SELECTOR)) {
      recordChange();
    }
  });

  document.addEventListener('change', (e) => {
    if (!isApplying && e.target && e.target.matches(CONTROL_SELECTOR)) {
      recordChange();
    }
  });

  document.addEventListener('click', (e) => {
    if (isApplying) return;
    const target = e.target && e.target.closest('.insert-slot, .mix-toggle, .guest-power-btn');
    if (target) {
      if (pendingClickTimer) clearTimeout(pendingClickTimer);
      pendingClickTimer = setTimeout(() => {
        pendingClickTimer = null;
        recordChange();
      }, 0);
    }
  });

  const initBaseline = () => {
    currentSnapshot = captureSnapshot();
    updateButtons();
  };

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initBaseline, { once: true });
  } else {
    initBaseline();
  }
})();
