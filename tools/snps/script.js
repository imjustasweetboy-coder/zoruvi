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