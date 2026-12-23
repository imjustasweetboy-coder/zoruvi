// ==========================================================================
// DAY CALCULATOR (US BANKING HOLIDAYS)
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

document.addEventListener('DOMContentLoaded', () => {
  const dateInput = document.getElementById('baseDateInput');
  if (dateInput && !dateInput.value) {
    window.resetDayCalculator();
  }
});