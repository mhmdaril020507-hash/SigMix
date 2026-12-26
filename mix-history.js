(() => {
  const undoBtn = document.getElementById("dockUndoBtn");
  const redoBtn = document.getElementById("dockRedoBtn");
  if (!undoBtn || !redoBtn) return;

  let prevSnapshot = null;
  let nextSnapshot = null;
  let currentSnapshot = null;
  let isApplying = false;

  const CONTROL_SELECTOR = [
    ".channel-fader",
    "[data-pan]",
    "[data-fx]",
    ".input-target-select",
    ".insert-slot",
    ".mix-toggle",
    ".guest-power-btn"
  ].join(",");

  function captureSnapshot() {
    const controls = Array.from(document.querySelectorAll(CONTROL_SELECTOR));
    return controls.map((el, idx) => {
      const key =
        el.id ||
        el.getAttribute("data-channel") ||
        el.getAttribute("data-pan") ||
        el.getAttribute("data-fx") ||
        el.getAttribute("data-insert") ||
        el.getAttribute("data-toggle") ||
        `ctrl-${idx}`;

      if (el.tagName === "INPUT" || el.tagName === "SELECT") {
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
        type: "button",
        active: el.classList.contains("active"),
        pressed: el.getAttribute("aria-pressed")
      };
    });
  }

  function isSameSnapshot(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (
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
    if (el.tagName === "INPUT" || el.tagName === "SELECT") {
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function applySnapshot(snap) {
    if (!snap) return;
    isApplying = true;
    const controls = Array.from(document.querySelectorAll(CONTROL_SELECTOR));

    snap.forEach((item) => {
      const el = controls[item.idx];
      if (!el) return;

      if (el.tagName === "INPUT" || el.tagName === "SELECT") {
        if (el.type === "checkbox") {
          el.checked = item.checked;
        } else {
          el.value = item.value;
        }
        dispatchControlUpdate(el);
      } else {
        el.classList.toggle("active", Boolean(item.active));
        if (item.pressed !== null && item.pressed !== undefined) {
          el.setAttribute("aria-pressed", item.pressed);
        }
      }
    });

    currentSnapshot = captureSnapshot();
    isApplying = false;
    updateButtons();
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
      prevSnapshot = currentSnapshot;
      currentSnapshot = latest;
      nextSnapshot = null;
      updateButtons();
    }
  }

  function updateButtons() {
    const canUndo = Boolean(prevSnapshot);
    const canRedo = Boolean(nextSnapshot);

    undoBtn.disabled = !canUndo;
    redoBtn.disabled = !canRedo;
    undoBtn.classList.toggle("dock-history-disabled", !canUndo);
    redoBtn.classList.toggle("dock-history-disabled", !canRedo);
  }

  undoBtn.addEventListener("click", () => {
    if (!prevSnapshot) return;
    nextSnapshot = currentSnapshot || captureSnapshot();
    const target = prevSnapshot;
    prevSnapshot = null;
    applySnapshot(target);
  });

  redoBtn.addEventListener("click", () => {
    if (!nextSnapshot) return;
    prevSnapshot = currentSnapshot || captureSnapshot();
    const target = nextSnapshot;
    nextSnapshot = null;
    applySnapshot(target);
  });

  document.addEventListener("input", (e) => {
    if (e.target && e.target.matches(CONTROL_SELECTOR)) {
      recordChange();
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target && e.target.matches(CONTROL_SELECTOR)) {
      recordChange();
    }
  });

  document.addEventListener("click", (e) => {
    const target = e.target && e.target.closest(".insert-slot, .mix-toggle, .guest-power-btn");
    if (target) {
      setTimeout(recordChange, 0);
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    currentSnapshot = captureSnapshot();
    updateButtons();
  });

  currentSnapshot = captureSnapshot();
  updateButtons();
})();
