const SUPABASE_URL = 'https://odrcgxwgbltinaudplao.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_omwz5S3thHuN2-fzry4QSg_3d0KcpIS';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Memoria efímera únicamente para la sesión activa (nunca se persiste)
let ephemeralRawRows = [];
let activeKpiSection = 'att_adh';
let currentUserIdentity = {
  email: '',
  username: '',
  fullName: '',
  role: 'agent'
};

const KPI_CONFIG = {
  att_adh: {
    label: 'ATT & ADH',
    description: 'Attendance & Adherence daily breakdown (1 = compliant, 0 = variance).',
    aliases: ['att_adh', 'att & adh', 'att', 'adh', 'adherence', 'attendance', 'asistencia', 'adherencia']
  },
  snps: {
    label: 'sNPS',
    description: 'Survey Net Promoter Score daily breakdown (1 = promoter, 0 = detractor).',
    aliases: ['snps', 'nps', 'encuesta', 'survey']
  },
  aht: {
    label: 'AHT',
    description: 'Average Handle Time daily breakdown (1 = within target, 0 = over target).',
    aliases: ['aht', 'handle time', 'tiempo', 'tmo']
  },
  fcr: {
    label: 'FCR',
    description: 'First Contact Resolution daily breakdown (1 = resolved, 0 = repeat contact).',
    aliases: ['fcr', 'first contact resolution', 'resolucion', 'resolución']
  },
  qa: {
    label: 'QA',
    description: 'Quality Assurance daily breakdown (1 = passed, 0 = failed/audit alert).',
    aliases: ['qa', 'quality', 'calidad']
  }
};

function normalizeStr(value) {
  return String(value ?? '').trim().toLowerCase();
}

function setStatus(message, isError = false) {
  const el = document.getElementById('byodStatusMsg');
  if (!el) return;
  el.textContent = message;
  el.style.color = isError ? '#DC2626' : '#E0562D';
}

/* ==========================================================================
   CONTROL DEL MENÚ LATERAL IZQUIERDO
   ========================================================================== */
window.openSidebar = function() {
  const sidebar = document.getElementById('leftSidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (sidebar) {
    sidebar.classList.add('open');
    sidebar.setAttribute('aria-hidden', 'false');
  }
  if (overlay) overlay.classList.add('open');
};

window.closeSidebar = function() {
  const sidebar = document.getElementById('leftSidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (sidebar) {
    sidebar.classList.remove('open');
    sidebar.setAttribute('aria-hidden', 'true');
  }
  if (overlay) overlay.classList.remove('open');
};

window.toggleSidebar = function() {
  const sidebar = document.getElementById('leftSidebar');
  if (sidebar?.classList.contains('open')) {
    window.closeSidebar();
  } else {
    window.openSidebar();
  }
};

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.closeSidebar();
});

window.selectMetricSection = function(sectionKey) {
  activeKpiSection = sectionKey;

  document.querySelectorAll('.sidebar-nav-item[data-kpi]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.kpi === sectionKey);
  });

  const metricsWorkspace = document.getElementById('metricsWorkspace');
  const settingsWorkspace = document.getElementById('settingsWorkspace');

  if (sectionKey === 'settings') {
    if (metricsWorkspace) metricsWorkspace.style.display = 'none';
    if (settingsWorkspace) settingsWorkspace.style.display = 'block';
    window.closeSidebar();
    return;
  }

  if (metricsWorkspace) metricsWorkspace.style.display = 'block';
  if (settingsWorkspace) settingsWorkspace.style.display = 'none';

  const cfg = KPI_CONFIG[sectionKey] || KPI_CONFIG.att_adh;
  const headingEl = document.getElementById('activeKpiHeading');
  const subheadingEl = document.getElementById('activeKpiSubheading');
  const chartLabelEl = document.getElementById('activeChartKpiLabel');

  if (headingEl) headingEl.textContent = cfg.label;
  if (subheadingEl) subheadingEl.textContent = cfg.description;
  if (chartLabelEl) chartLabelEl.textContent = cfg.label;

  renderUserDashboard(ephemeralRawRows);
  window.closeSidebar();
};

/* ==========================================================================
   AUTENTICACIÓN Y PERFIL DE SUPABASE
   ========================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session }, error } = await supabase.auth.getSession();

  if (!session || error) {
    window.location.href = 'index.html';
    return;
  }

  const user = session.user;
  currentUserIdentity.email = normalizeStr(user.email);
  currentUserIdentity.username = normalizeStr(user.email?.split('@')[0]);

  document.getElementById('userEmailDisplay').innerText = user.email;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  const resolvedDisplayName = profile?.full_name || user.email.split('@')[0];
  const resolvedRole = profile?.role || 'agent';

  if (profile) {
    currentUserIdentity.fullName = normalizeStr(profile.full_name);
    currentUserIdentity.role = normalizeStr(profile.role) || 'agent';
  }

  document.getElementById('userNameDisplay').innerText = resolvedDisplayName;
  document.getElementById('userRoleDisplay').innerText = resolvedRole;

  // Poblar datos del menú lateral izquierdo y vista de Settings
  const sidebarNameEl = document.getElementById('sidebarUserName');
  const sidebarEmailEl = document.getElementById('sidebarUserEmail');
  const sidebarAvatarEl = document.getElementById('sidebarAvatarInitial');
  const settingsEmailEl = document.getElementById('settingsIdentityEmail');

  if (sidebarNameEl) sidebarNameEl.innerText = resolvedDisplayName;
  if (sidebarEmailEl) sidebarEmailEl.innerText = user.email;
  if (sidebarAvatarEl) sidebarAvatarEl.innerText = resolvedDisplayName.charAt(0).toUpperCase() || 'Z';
  if (settingsEmailEl) settingsEmailEl.innerText = user.email;

  const filterLabel = currentUserIdentity.fullName || currentUserIdentity.email;
  document.getElementById('activeUserFilterDisplay').innerText = filterLabel;
});

/* ==========================================================================
   LECTURA EFÍMERA DEL EXCEL / CSV EN MEMORIA
   ========================================================================== */
window.handleLoadFromLink = async function(event) {
  event.preventDefault();
  const inputEl = document.getElementById('vizLinkInput');
  const url = inputEl?.value.trim();
  if (!url) return;

  setStatus('Reading visualization link in memory...');

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      throw new Error('Link returned an HTML login/preview page instead of raw sheet data.');
    }

    const buffer = await response.arrayBuffer();
    parseWorkbookBuffer(buffer);
    setStatus('Loaded in memory from link (zero persistence).');
  } catch (err) {
    setStatus(
      `Direct link blocked or requires SharePoint auth (${err.message}). Use the file picker below to load in memory.`,
      true
    );
  }
};

window.handleLocalFile = function(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  setStatus(`Reading "${file.name}" in memory...`);

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const buffer = e.target.result;
      parseWorkbookBuffer(buffer);
      setStatus(`"${file.name}" processed in memory (zero persistence).`);
    } catch (err) {
      setStatus(`Could not parse file: ${err.message}`, true);
    }
  };
  reader.readAsArrayBuffer(file);
};

function parseWorkbookBuffer(arrayBuffer) {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const matchedSheetName =
    workbook.SheetNames.find(name => ['raw data', 'raw_data', 'rawdata'].includes(normalizeStr(name))) ||
    workbook.SheetNames[0];

  const sheet = workbook.Sheets[matchedSheetName];
  const allRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  ephemeralRawRows = filterRowsForCurrentUser(allRows);
  renderUserDashboard(ephemeralRawRows);
}

function filterRowsForCurrentUser(rows) {
  const candidates = new Set(
    [currentUserIdentity.email, currentUserIdentity.username, currentUserIdentity.fullName].filter(Boolean)
  );

  return rows.filter(row => {
    const ownerRaw =
      row.usuario ?? row.Usuario ?? row.user ?? row.User ??
      row.nombre ?? row.Nombre ?? row.name ?? row.Name ??
      row.correo ?? row.Correo ?? row.email ?? row.Email ??
      row.agente ?? row.Agente ?? row.agent ?? row.Agent ?? '';

    const normalizedOwner = normalizeStr(ownerRaw);
    if (!normalizedOwner) return false;

    return candidates.has(normalizedOwner) ||
      Array.from(candidates).some(id => id.length > 2 && normalizedOwner.includes(id));
  });
}

// Filtra por el KPI activo si el Excel tiene columna de métrica/tipo; si no, usa todas las filas del usuario
function filterRowsForActiveKpi(userRows) {
  if (!userRows.length || activeKpiSection === 'settings') return userRows;

  const hasMetricCol = userRows.some(r =>
    Boolean(r.metrica ?? r.Metrica ?? r.métrica ?? r.Métrica ?? r.metric ?? r.Metric ?? r.kpi ?? r.KPI ?? r.tipo ?? r.Tipo)
  );
  if (!hasMetricCol) return userRows;

  const aliases = KPI_CONFIG[activeKpiSection]?.aliases || [];
  const matched = userRows.filter(r => {
    const val = normalizeStr(
      r.metrica ?? r.Metrica ?? r.métrica ?? r.Métrica ?? r.metric ?? r.Metric ?? r.kpi ?? r.KPI ?? r.tipo ?? r.Tipo
    );
    return aliases.some(alias => val === alias || val.includes(alias));
  });

  return matched.length > 0 ? matched : userRows;
}

function extractBinaryCode(row) {
  // Primero busca si existe una columna específica del KPI activo (ej. row.sNPS, row.AHT, row.FCR, row.QA)
  const kpiAliases = KPI_CONFIG[activeKpiSection]?.aliases || [];
  for (const key of Object.keys(row)) {
    if (kpiAliases.includes(normalizeStr(key))) {
      const kpiNum = Number(String(row[key]).trim());
      if (kpiNum === 1) return 'one';
      if (kpiNum === 0) return 'zero';
    }
  }

  // Si no hay columna dedicada por KPI, toma la columna genérica de código 1 / 0
  const rawCode =
    row.codigo ?? row.Codigo ?? row.código ?? row.Código ??
    row.code ?? row.Code ?? row.calificacion ?? row.Calificación ??
    row.score ?? row.Score ?? row.valor ?? row.Valor ?? '';

  const num = Number(String(rawCode).trim());
  if (num === 1) return 'one';
  if (num === 0) return 'zero';
  return 'mid';
}

function extractDayKey(row) {
  const rawDate =
    row.fecha ?? row.Fecha ?? row.date ?? row.Date ??
    row.dia ?? row.Día ?? row.day ?? row.Day ?? 'No Date';

  const str = String(rawDate).trim();
  if (!str) return 'No Date';

  if (/^\d{5}$/.test(str)) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const d = new Date(excelEpoch.getTime() + Number(str) * 86400000);
    return d.toISOString().slice(0, 10);
  }

  return str.slice(0, 10);
}

function renderUserDashboard(allUserRows) {
  const userRows = filterRowsForActiveKpi(allUserRows);
  let totalOnes = 0;
  let totalZeros = 0;
  const byDay = new Map();

  for (const row of userRows) {
    const codeType = extractBinaryCode(row);
    const dayKey = extractDayKey(row);

    if (!byDay.has(dayKey)) {
      byDay.set(dayKey, { day: dayKey, ones: 0, zeros: 0, mid: 0 });
    }
    const dayBucket = byDay.get(dayKey);

    if (codeType === 'one') {
      totalOnes += 1;
      dayBucket.ones += 1;
    } else if (codeType === 'zero') {
      totalZeros += 1;
      dayBucket.zeros += 1;
    } else {
      dayBucket.mid += 1;
    }
  }

  const totalCount = userRows.length;
  const netPercent = totalCount > 0
    ? (((totalOnes - totalZeros) / totalCount) * 100).toFixed(1)
    : '0.0';

  document.getElementById('metricOnes').innerText = totalOnes;
  document.getElementById('metricZeros').innerText = totalZeros;
  document.getElementById('metricNet').innerText = `${Number(netPercent) > 0 ? '+' : ''}${netPercent}%`;
  document.getElementById('metricTotal').innerText = totalCount;

  renderDailyBars(Array.from(byDay.values()));
}

function renderDailyBars(daysData) {
  const container = document.getElementById('dailyBarsContainer');
  if (!container) return;

  if (!daysData.length) {
    container.innerHTML = '<p class="empty-chart-msg">No raw data rows found for your user.</p>';
    return;
  }

  const maxVal = Math.max(
    1,
    ...daysData.flatMap(d => [d.ones, d.zeros])
  );

  container.innerHTML = daysData.map(d => {
    const upHeight = d.ones > 0 ? Math.max(10, Math.round((d.ones / maxVal) * 85)) : 0;
    const downHeight = d.zeros > 0 ? Math.max(10, Math.round((d.zeros / maxVal) * 85)) : 0;

    return `
      <div class="day-column">
        <span class="day-count-up">${d.ones > 0 ? d.ones : ''}</span>
        <div class="day-up-zone">
          ${d.ones > 0 ? `<div class="bar-up" style="height: ${upHeight}px;" title="1s: ${d.ones}"></div>` : ''}
        </div>

        <div class="day-mid-zone">
          ${d.mid > 0 ? `<span class="bar-mid" title="Neutral/Other: ${d.mid}">${d.mid}</span>` : ''}
        </div>

        <div class="day-down-zone">
          ${d.zeros > 0 ? `<div class="bar-down" style="height: ${downHeight}px;" title="0s: ${d.zeros}"></div>` : ''}
        </div>
        <span class="day-count-down">${d.zeros > 0 ? d.zeros : ''}</span>

        <span class="day-date-label">${d.day}</span>
      </div>
    `;
  }).join('');
}

window.clearEphemeralView = function() {
  ephemeralRawRows = [];
  sessionStorage.clear();

  const fileInput = document.getElementById('localSheetInput');
  if (fileInput) fileInput.value = '';

  document.getElementById('metricOnes').innerText = '0';
  document.getElementById('metricZeros').innerText = '0';
  document.getElementById('metricNet').innerText = '0.0%';
  document.getElementById('metricTotal').innerText = '0';

  const barsContainer = document.getElementById('dailyBarsContainer');
  if (barsContainer) {
    barsContainer.innerHTML = '<p class="empty-chart-msg">Memory cleared. Enter a link or load a sheet again.</p>';
  }

  setStatus('Memory purged (zero data left in browser).');
};

window.addEventListener('pagehide', window.clearEphemeralView);
window.addEventListener('beforeunload', window.clearEphemeralView);

async function handleLogout() {
  window.clearEphemeralView();
  await supabase.auth.signOut();
  window.location.href = 'index.html';
}