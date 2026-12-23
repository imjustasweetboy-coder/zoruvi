// ==========================================================================
// 2. FLEXIBLE TIMER
// ==========================================================================
(() => {
  if (document.body?.dataset.page !== 'hold-timer') return;

  const STORAGE_KEY = 'zoruvi_hold_timer_last_sec';
  const UNIT_STORAGE_KEY = 'zoruvi_hold_timer_last_unit';
  const DEFAULT_SECONDS = 120; // 2m predeterminado
  const UNIT_MULTIPLIERS = {
    seconds: 1,
    minutes: 60,
    hours: 3600
  };

  let baseSeconds = Math.max(5, Math.min(86400, parseInt(localStorage.getItem(STORAGE_KEY), 10) || DEFAULT_SECONDS));
  const savedUnit = localStorage.getItem(UNIT_STORAGE_KEY);
  let currentUnit = UNIT_MULTIPLIERS[savedUnit] ? savedUnit : 'minutes';
  let remainingMs = baseSeconds * 1000;
  let endTime = null;
  let intervalId = null;
  let isRunning = false;
  let hasAlertedOvertime = false;
  let pipWindow = null;

  const slot = document.getElementById('hold-slot');
  const widget = document.getElementById('hold-widget');
  const portableBanner = document.getElementById('holdPortableBanner');
  const bringBackBtn = document.getElementById('bringBackHoldBtn');
  const display = document.getElementById('holdDisplay');
  const input = document.getElementById('customSecondsInput');
  const unitSelect = document.getElementById('unitSelect');
  const applyBtn = document.getElementById('applyCustomBtn');
  const toggleBtn = document.getElementById('toggleHoldBtn');
  const resetBtn = document.getElementById('resetHoldBtn');
  const pipBtn = document.getElementById('pipHoldBtn');
  const presetButtons = [...document.querySelectorAll('.preset-chip')];

  if (!widget || !display || !pipBtn) return;

  function formatSignedMs(ms) {
    const isNegative = ms < 0;
    const total = isNegative ? Math.ceil(Math.abs(ms) / 1000) : Math.ceil(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    const prefix = isNegative ? '-' : '';
    return `${prefix}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function syncCustomInputFromBase() {
    if (!input) return;
    const mult = UNIT_MULTIPLIERS[currentUnit] || 60;
    const valueInUnit = baseSeconds / mult;
    input.value = Number.isInteger(valueInUnit) ? valueInUnit : Number(valueInUnit.toFixed(2));
  }

  function syncPresetHighlight() {
    presetButtons.forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.sec) === baseSeconds);
    });
  }

  function syncPortableBanner() {
    const isFloating = Boolean(pipWindow && !pipWindow.closed);
    portableBanner?.classList.toggle('hidden', !isFloating);
  }

  function render() {
    const isOvertime = remainingMs < 0;
    const txt = formatSignedMs(remainingMs);
    display.textContent = txt;
    display.classList.toggle('overtime', isOvertime);
    display.classList.toggle('warning', !isOvertime && isRunning && remainingMs <= 15000);
    document.title = isRunning ? `${txt} — Hold | ZORUVI` : 'ZORUVI | Flexible Timer';
    if (pipWindow && !pipWindow.closed) {
      pipWindow.document.title = `${txt} — Hold`;
    }
  }

  function playAlert() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.setValueAtTime(987.77, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch (_) {}
  }

  function pause() {
    isRunning = false;
    toggleBtn.textContent = 'Start';
    clearInterval(intervalId);
    intervalId = null;
    render();
  }

  function setDuration(sec) {
    const valid = Math.max(5, Math.min(86400, parseInt(sec, 10) || DEFAULT_SECONDS));
    baseSeconds = valid;
    localStorage.setItem(STORAGE_KEY, String(valid));
    syncCustomInputFromBase();
    pause();
    hasAlertedOvertime = false;
    remainingMs = valid * 1000;
    syncPresetHighlight();
    render();
  }

  function applyCustomDuration() {
    const raw = parseFloat(input?.value);
    const unit = UNIT_MULTIPLIERS[unitSelect?.value] ? unitSelect.value : 'minutes';
    currentUnit = unit;
    localStorage.setItem(UNIT_STORAGE_KEY, currentUnit);

    if (Number.isNaN(raw) || raw <= 0) return;
    const totalSeconds = Math.round(raw * UNIT_MULTIPLIERS[currentUnit]);
    setDuration(totalSeconds);
  }

  function start() {
    if (isRunning) return;
    isRunning = true;
    toggleBtn.textContent = 'Stop';
    endTime = Date.now() + remainingMs;

    intervalId = setInterval(() => {
      remainingMs = endTime - Date.now();
      if (remainingMs < 0 && !hasAlertedOvertime) {
        hasAlertedOvertime = true;
        playAlert();
      }
      render();
    }, 150);
    render();
  }

  function restoreWidgetFromPip() {
    if (slot && widget.parentElement !== slot) {
      slot.prepend(widget);
    }
    pipWindow = null;
    syncPortableBanner();
    render();
  }

  function copyStylesToPip(targetDoc) {
    [...document.styleSheets].forEach(sheet => {
      try {
        const css = [...sheet.cssRules].map(r => r.cssText).join('\n');
        const style = targetDoc.createElement('style');
        style.textContent = css;
        targetDoc.head.appendChild(style);
      } catch (_) {
        if (sheet.href) {
          const link = targetDoc.createElement('link');
          link.rel = 'stylesheet';
          link.href = sheet.href;
          targetDoc.head.appendChild(link);
        }
      }
    });
  }

  presetButtons.forEach(btn => {
    btn.addEventListener('click', () => setDuration(btn.dataset.sec));
  });

  applyBtn?.addEventListener('click', applyCustomDuration);
  input?.addEventListener('keydown', e => {
    if (e.key === 'Enter') applyCustomDuration();
  });
  unitSelect?.addEventListener('change', () => {
    currentUnit = UNIT_MULTIPLIERS[unitSelect.value] ? unitSelect.value : 'minutes';
    localStorage.setItem(UNIT_STORAGE_KEY, currentUnit);
    syncCustomInputFromBase();
  });

  toggleBtn?.addEventListener('click', () => (isRunning ? pause() : start()));
  resetBtn?.addEventListener('click', () => {
    pause();
    hasAlertedOvertime = false;
    remainingMs = baseSeconds * 1000;
    render();
  });

  bringBackBtn?.addEventListener('click', () => {
    if (pipWindow && !pipWindow.closed) {
      try { pipWindow.focus(); } catch (_) {}
      pipWindow.close();
    } else {
      restoreWidgetFromPip();
    }
  });

  pipBtn.addEventListener('click', async () => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
      return;
    }

    if (!('documentPictureInPicture' in window)) {
      window.open(window.location.href, 'ZoruviHoldPopup', 'width=320,height=240,popup=yes');
      return;
    }

    try {
      pipWindow = await window.documentPictureInPicture.requestWindow({
        width: 280,
        height: 165
      });

      copyStylesToPip(pipWindow.document);

      const sprite = document.querySelector('svg[aria-hidden="true"]');
      if (sprite) {
        pipWindow.document.body.prepend(sprite.cloneNode(true));
      }

      pipWindow.document.body.classList.add('pip-mode');
      pipWindow.document.body.append(widget);
      syncPortableBanner();
      render();

      pipWindow.addEventListener('pagehide', restoreWidgetFromPip, { once: true });
    } catch (_) {
      window.open(window.location.href, 'ZoruviHoldPopup', 'width=320,height=240,popup=yes');
    }
  });

  if (unitSelect) unitSelect.value = currentUnit;
  syncCustomInputFromBase();
  syncPresetHighlight();
  syncPortableBanner();
  render();
})();