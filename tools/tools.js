// ==========================================================================
// GESTIÓN DE IDIOMAS Y NAVEGACIÓN PARA /tools/
// ==========================================================================
let currentLang = localStorage.getItem('zoruvi_lang') || 'en';

const dictionaries = {
  en: window.i18n_en || {},
  es: window.i18n_es || {},
  pt: window.i18n_pt || {},
  fr: window.i18n_fr || {},
  hi: window.i18n_hi || {},
  pa: window.i18n_pa || {}
};

window.setLanguage = function(lang) {
  currentLang = lang;
  localStorage.setItem('zoruvi_lang', lang);
  document.documentElement.setAttribute('lang', lang);

  const translations = dictionaries[lang] || dictionaries['en'];

  document.querySelectorAll('[data-i18n]').forEach(element => {
    const key = element.getAttribute('data-i18n');
    if (translations[key]) {
      element.innerHTML = translations[key];
    }
  });

  ['en', 'es', 'pt', 'fr', 'hi', 'pa'].forEach(code => {
    const btn = document.getElementById(`opt-${code}`);
    if (btn) btn.classList.toggle('active', lang === code);
  });

  const menu = document.getElementById('langMenu');
  if (menu) menu.classList.remove('active');
};

window.toggleLangMenu = function(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('langMenu');
  if (menu) menu.classList.toggle('active');
};

document.addEventListener('DOMContentLoaded', () => {
  window.setLanguage(currentLang);

  // Cerrar menú de idiomas al hacer clic fuera
  document.addEventListener('click', (e) => {
    const langMenu = document.getElementById('langMenu');
    const langBtn = document.getElementById('langTriggerBtn');
    if (langMenu && langBtn && !langMenu.contains(e.target) && !langBtn.contains(e.target)) {
      langMenu.classList.remove('active');
    }
  });

  // Cerrar menú de idiomas con Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const langMenu = document.getElementById('langMenu');
      if (langMenu) langMenu.classList.remove('active');
    }
  });
});

// ==========================================================================
// LÓGICA DE CALCULADORA sNPS & CSAT
// ==========================================================================
window.calculateSNPS = function() {
  const prom = Math.max(0, parseInt(document.getElementById('snpsProm')?.value) || 0);
  const pass = Math.max(0, parseInt(document.getElementById('snpsPass')?.value) || 0);
  const det = Math.max(0, parseInt(document.getElementById('snpsDet')?.value) || 0);
  const goal = Math.min(100, Math.max(-100, parseFloat(document.getElementById('snpsGoal')?.value) || 0));

  const total = prom + pass + det;
  const scoreEl = document.getElementById('resScore');
  const countEl = document.getElementById('resCount');
  const msgEl = document.getElementById('resMessage');
  if (!scoreEl) return;

  countEl.textContent = `Total: ${total.toLocaleString('en-US')} surveys`;

  if (total === 0) {
    scoreEl.textContent = '0.00';
    scoreEl.classList.remove('met');
    msgEl.innerHTML = 'Enter your survey counts above to see how many consecutive positive surveys you need.';
    return;
  }

  const currentSnps = ((prom - det) / total) * 100;
  scoreEl.textContent = currentSnps.toFixed(2);

  if (currentSnps >= goal) {
    scoreEl.classList.add('met');
    msgEl.innerHTML = `<strong class="text-success">Target achieved!</strong> Your current sNPS meets or exceeds your goal of <strong>${goal}</strong>.`;
  } else {
    scoreEl.classList.remove('met');
    if (goal >= 100) {
      msgEl.innerHTML = 'An sNPS of <strong>100</strong> requires 100% promoters with zero passives or detractors.';
      return;
    }
    const m = goal / 100;
    const needed = Math.ceil((m * total - prom + det) / (1 - m));
    msgEl.innerHTML = `You need <strong>${needed.toLocaleString('en-US')} consecutive promoter(s)</strong> to reach an sNPS of <strong>${goal}</strong>.`;
  }
};

window.resetCalculator = function() {
  ['snpsProm', 'snpsPass', 'snpsDet'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  window.calculateSNPS();
};

// ==========================================================================
// 1. DAY CALCULATOR (US BANKING HOLIDAYS)
// ==========================================================================
function formatUtcIsoDate(dateObj) {
  const y = dateObj.getUTCFullYear();
  const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDateUtc(isoStr) {
  const parts = String(isoStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

// N-ésimo día de la semana (weekday: 0=Sun..6=Sat, nth: 1..5 o -1 para último)
function nthWeekdayOfMonthUtc(year, monthZeroIndexed, weekday, nth) {
  if (nth > 0) {
    const firstDow = new Date(Date.UTC(year, monthZeroIndexed, 1)).getUTCDay();
    const offset = (weekday - firstDow + 7) % 7;
    return new Date(Date.UTC(year, monthZeroIndexed, 1 + offset + (nth - 1) * 7));
  }
  const lastDay = new Date(Date.UTC(year, monthZeroIndexed + 1, 0));
  const lastDow = lastDay.getUTCDay();
  const offset = (lastDow - weekday + 7) % 7;
  return new Date(Date.UTC(year, monthZeroIndexed + 1, -offset));
}

// Regla observada de feriados fijos de EE. UU. (Sáb -> Vie anterior, Dom -> Lun siguiente)
function observedHolidayDateUtc(fixedDateUtc) {
  const dow = fixedDateUtc.getUTCDay();
  if (dow === 6) {
    return new Date(fixedDateUtc.getTime() - 86400000);
  }
  if (dow === 0) {
    return new Date(fixedDateUtc.getTime() + 86400000);
  }
  return fixedDateUtc;
}

function getUsFederalHolidaysForYear(year) {
  const map = new Map();

  const registerFixed = (monthZero, day, name) => {
    const actual = new Date(Date.UTC(year, monthZero, day));
    const observed = observedHolidayDateUtc(actual);
    const actualKey = formatUtcIsoDate(actual);
    const obsKey = formatUtcIsoDate(observed);

    if (!map.has(actualKey)) map.set(actualKey, name);
    if (obsKey !== actualKey && !map.has(obsKey)) {
      map.set(obsKey, `${name} (Observed)`);
    }
  };

  const registerFloating = (dateUtc, name) => {
    const key = formatUtcIsoDate(dateUtc);
    if (!map.has(key)) map.set(key, name);
  };

  registerFixed(0, 1, "New Year's Day");
  registerFloating(nthWeekdayOfMonthUtc(year, 0, 1, 3), "Martin Luther King Jr. Day");
  registerFloating(nthWeekdayOfMonthUtc(year, 1, 1, 3), "Washington's Birthday (Presidents' Day)");
  registerFloating(nthWeekdayOfMonthUtc(year, 4, 1, -1), "Memorial Day");
  registerFixed(5, 19, "Juneteenth National Independence Day");
  registerFixed(6, 4, "Independence Day");
  registerFloating(nthWeekdayOfMonthUtc(year, 8, 1, 1), "Labor Day");
  registerFloating(nthWeekdayOfMonthUtc(year, 9, 1, 2), "Columbus Day");
  registerFixed(10, 11, "Veterans Day");
  registerFloating(nthWeekdayOfMonthUtc(year, 10, 4, 4), "Thanksgiving Day");
  registerFixed(11, 25, "Christmas Day");

  return map;
}

function getUsHolidayName(dateUtc) {
  const year = dateUtc.getUTCFullYear();
  const holidays = getUsFederalHolidaysForYear(year);
  return holidays.get(formatUtcIsoDate(dateUtc)) || null;
}

window.resetDayCalculator = function() {
  const now = new Date();
  const todayLocalIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const dateInput = document.getElementById('baseDateInput');
  const dirSelect = document.getElementById('dayDirectionSelect');
  const countInput = document.getElementById('dayCountInput');
  const bizRadio = document.querySelector('input[name="dayCountType"][value="business"]');

  if (dateInput) dateInput.value = todayLocalIso;
  if (dirSelect) dirSelect.value = 'ago';
  if (countInput) countInput.value = '0';
  if (bizRadio) bizRadio.checked = true;

  window.calculateDayOffset();
};

window.calculateDayOffset = function() {
  const resultDateEl = document.getElementById('dayCalcResultDate');
  if (!resultDateEl) return;

  const baseIso = document.getElementById('baseDateInput')?.value;
  const startUtc = parseIsoDateUtc(baseIso);
  if (!startUtc) return;

  const direction = document.getElementById('dayDirectionSelect')?.value === 'ahead' ? 1 : -1;
  const targetDays = Math.max(0, Math.min(3650, parseInt(document.getElementById('dayCountInput')?.value, 10) || 0));
  const mode = document.querySelector('input[name="dayCountType"]:checked')?.value || 'business';

  let cursor = new Date(startUtc.getTime());
  let remaining = targetDays;
  const skippedHolidays = [];

  while (remaining > 0) {
    cursor = new Date(cursor.getTime() + direction * 86400000);
    if (mode === 'calendar') {
      remaining -= 1;
    } else {
      const dow = cursor.getUTCDay();
      const holidayName = getUsHolidayName(cursor);
      if (dow === 0 || dow === 6) {
        continue;
      }
      if (holidayName) {
        skippedHolidays.push(`${formatUtcIsoDate(cursor)} (${holidayName})`);
        continue;
      }
      remaining -= 1;
    }
  }

  const weekdayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' });
  const prettyFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });

  const resultIso = formatUtcIsoDate(cursor);
  resultDateEl.textContent = `${prettyFormatter.format(cursor)}`;
  document.getElementById('dayCalcWeekday').textContent = weekdayFormatter.format(cursor);

  const modeLabel = mode === 'business' ? 'business days' : 'calendar days';
  const dirLabel = direction === -1 ? 'ago' : 'ahead';
  document.getElementById('dayCalcSummary').innerHTML =
    `<strong>${targetDays} ${modeLabel}</strong> ${dirLabel} from <strong>${baseIso}</strong> lands on <strong>${resultIso}</strong>.`;

  const skippedEl = document.getElementById('dayCalcHolidaysSkipped');
  if (skippedEl) {
    if (mode === 'business' && skippedHolidays.length > 0) {
      skippedEl.textContent = `US holidays excluded in range: ${skippedHolidays.join(', ')}.`;
    } else if (mode === 'business') {
      skippedEl.textContent = 'No US banking holidays fell inside the counted steps.';
    } else {
      skippedEl.textContent = 'Calendar day mode counts weekends and holidays.';
    }
  }
};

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