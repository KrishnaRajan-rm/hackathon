/* ============================================================
   PowerPath AI — Admin Dashboard Logic
   ============================================================ */

// ── Sidebar navigation ────────────────────────────────────
document.querySelectorAll('.nav-item[data-section]').forEach(item => {
    item.addEventListener('click', () => {
        const section = item.dataset.section;
        // Toggle active nav
        document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
        item.classList.add('active');
        // Show section
        document.querySelectorAll('.page-content > section').forEach(s => s.classList.add('hidden'));
        const sec = document.getElementById(`sec-${section}`);
        if (sec) sec.classList.remove('hidden');
        // Update title
        document.getElementById('page-title').textContent = item.textContent.trim();
        // Load data
        if (sectionLoaders[section]) sectionLoaders[section]();
    });
});

const sectionLoaders = {
    dashboard: loadDashboard,
    grid: loadGridSection,
    installations: loadKanban,
    subsidies: loadSubsidies,
    applications: loadApplications,
    regions: loadRegions,
    policies: loadPolicies,
    alerts: loadAlerts
};

// ── Charts ────────────────────────────────────────────────
let chartGridStress, chartSubsidy, chart24h, chartSubsidyFull;

// ── Dashboard ─────────────────────────────────────────────
async function loadDashboard() {
    try {
        const [dash, gridLiveData, subsidyStats, alertsData] = await Promise.all([
            api.getDashboard(),
            api.getGridLive(),
            api.getSubsidyStats(),
            api.getAlerts()
        ]);

        // KPIs — map from actual API field names
        const kpis = [
            { icon: '🔧', color: 'teal', label: 'Installations (Month)', value: fmt(dash.total_installations_this_month), sub: `Active monitoring` },
            { icon: '🌱', color: 'green', label: 'Renewable Penetration', value: fmtPct(dash.renewable_penetration_percent), sub: 'Solar + Wind share' },
            { icon: '⏳', color: 'orange', label: 'Pending Approvals', value: fmt(dash.pending_approvals), sub: 'Applications awaiting review' },
            { icon: '⚡', color: 'red', label: 'Grid Stress Index', value: fmtPct(dash.grid_stress_index), sub: stressRating(dash.grid_stress_index) },
            { icon: '💰', color: 'blue', label: 'Subsidy Used', value: fmtCurrency(dash.total_subsidy_used), sub: `of ${fmtCurrency(dash.total_subsidy_allocated)} allocated` },
            { icon: '🚩', color: 'green', label: 'Priority Regions', value: fmt(dash.priority_regions_count), sub: `${fmt(dash.active_subsidies_count)} active schemes` }
        ];
        document.getElementById('kpi-grid').innerHTML = kpis.map(k => `
      <div class="kpi-card">
        <div class="kpi-icon ${k.color}">${k.icon}</div>
        <div class="kpi-info">
          <h4>${k.label}</h4>
          <div class="kpi-value">${k.value}</div>
          <div class="kpi-sub">${k.sub}</div>
        </div>
      </div>
    `).join('');

        // Grid Stress Chart — use live grid data for per-region stress
        const gridRegions = Array.isArray(gridLiveData) ? gridLiveData : (gridLiveData.regions || []);
        renderGridStressChart(gridRegions);

        // Subsidy Chart
        const subArr = Array.isArray(subsidyStats) ? subsidyStats : (subsidyStats.schemes || []);
        renderSubsidyChart(subArr);

        // Alerts preview (top 5)
        const alerts = Array.isArray(alertsData) ? alertsData : (alertsData.alerts || []);
        renderAlertsPreview(alerts.slice(0, 5));
        document.getElementById('alert-count').textContent = alerts.length;

    } catch (e) {
        showToast('Failed to load dashboard', 'error');
        console.error(e);
    }
}

function stressRating(val) {
    const v = Number(val) || 0;
    if (v < 40) return '🟢 Normal load';
    if (v < 60) return '🟡 Moderate load';
    if (v < 80) return '🟠 High load';
    return '🔴 Critical load';
}

function renderGridStressChart(regions) {
    const ctx = document.getElementById('chart-grid-stress');
    if (!ctx) return;
    if (chartGridStress) chartGridStress.destroy();

    const labels = regions.map(r => r.name || r.region_name || 'Unknown');
    const values = regions.map(r => (r.load_percent != null ? r.load_percent : (r.stress_index != null ? r.stress_index : 0)));
    const colors = values.map(v => v > 75 ? '#ef4444' : v > 50 ? '#f97316' : v > 30 ? '#f59e0b' : '#22c55e');

    chartGridStress = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Stress Index',
                data: values,
                backgroundColor: colors,
                borderRadius: 6,
                maxBarThickness: 40
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } },
                x: { ticks: { font: { size: 10 } } }
            }
        }
    });
}

function renderSubsidyChart(schemes) {
    const ctx = document.getElementById('chart-subsidy');
    if (!ctx) return;
    if (chartSubsidy) chartSubsidy.destroy();

    const labels = schemes.map(s => s.name || s.scheme_name || 'Unknown');
    const budget = schemes.map(s => ((s.budget_allocated || s.total_budget_cr || 0) / 10000000));
    const used = schemes.map(s => ((s.budget_used || s.utilized_cr || 0) / 10000000));

    chartSubsidy = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                { label: 'Budget (₹ Cr)', data: budget, backgroundColor: '#0d9488', borderRadius: 4 },
                { label: 'Utilized (₹ Cr)', data: used, backgroundColor: '#f59e0b', borderRadius: 4 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top', labels: { font: { size: 11 } } } },
            scales: {
                y: { beginAtZero: true, ticks: { callback: v => '₹' + v + 'Cr' } },
                x: { ticks: { font: { size: 9 }, maxRotation: 45 } }
            }
        }
    });
}

function renderAlertsPreview(alerts) {
    const el = document.getElementById('alerts-preview');
    if (!alerts.length) {
        el.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div><p>No active alerts</p></div>';
        return;
    }
    el.innerHTML = alerts.map(a => `
    <div class="alert-item ${a.severity || 'medium'}">
      <span class="alert-icon">${a.severity === 'critical' ? '🔴' : a.severity === 'high' ? '🟠' : '🟡'}</span>
      <div>
        <strong>${a.type ? a.type.replace(/_/g, ' ').toUpperCase() : 'Alert'}</strong>
        <div class="text-sm text-gray">${a.message || ''}</div>
      </div>
    </div>
  `).join('');
}

// ── Grid Monitoring ───────────────────────────────────────
async function loadGridSection() {
    await loadGridLive();
    loadGridRegionSelect();
}

async function loadGridLive() {
    try {
        const data = await api.getGridLive();
        const readings = Array.isArray(data) ? data : (data.regions || []);

        // KPIs
        const avgStress = readings.length ? (readings.reduce((s, r) => s + (r.load_percent || 0), 0) / readings.length) : 0;
        const totalLoad = readings.reduce((s, r) => s + (r.current_load_kw || 0), 0);
        const totalCapacity = readings.reduce((s, r) => s + (r.grid_capacity_kw || 0), 0);
        const criticalCount = readings.filter(r => (r.load_percent || 0) > 90).length;

        document.getElementById('grid-kpis').innerHTML = `
      <div class="kpi-card"><div class="kpi-icon teal">⚡</div><div class="kpi-info"><h4>Total Load</h4><div class="kpi-value">${fmt(totalLoad)} kW</div></div></div>
      <div class="kpi-card"><div class="kpi-icon green">🔋</div><div class="kpi-info"><h4>Grid Capacity</h4><div class="kpi-value">${fmt(totalCapacity)} kW</div></div></div>
      <div class="kpi-card"><div class="kpi-icon orange">📊</div><div class="kpi-info"><h4>Avg Load</h4><div class="kpi-value">${fmtPct(avgStress)}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon red">🔴</div><div class="kpi-info"><h4>Critical Zones</h4><div class="kpi-value">${criticalCount}</div></div></div>
    `;

        // Table
        const tbody = document.querySelector('#grid-table tbody');
        tbody.innerHTML = readings.map(r => {
            const stress = r.load_percent || 0;
            const risk = r.risk_level || (stress > 90 ? 'critical' : stress > 80 ? 'high' : stress > 60 ? 'medium' : 'low');
            const badgeClass = risk === 'critical' ? 'badge-danger' : risk === 'high' ? 'badge-warning' : risk === 'medium' ? 'badge-info' : 'badge-success';
            return `<tr>
        <td><strong>${r.name || '—'}</strong></td>
        <td>${r.state || '—'}</td>
        <td>${fmt(r.current_load_kw || 0)}</td>
        <td>${fmt(r.grid_capacity_kw || 0)}</td>
        <td>${fmt(r.headroom_kw || 0)}</td>
        <td>${fmtPct(stress)}</td>
        <td><span class="risk-dot ${risk}"></span> <span class="badge ${badgeClass}">${risk.toUpperCase()}</span></td>
      </tr>`;
        }).join('');
    } catch (e) {
        showToast('Failed to load grid data', 'error');
    }
}

async function loadGridRegionSelect() {
    try {
        const regions = await api.getRegions();
        const arr = Array.isArray(regions) ? regions : (regions.regions || []);
        const sel = document.getElementById('grid-region-select');
        sel.innerHTML = arr.map(r => `<option value="${r.id}">${r.name}</option>`).join('');
        if (arr.length) loadGrid24h(arr[0].id);
    } catch (e) {}
}

async function loadGrid24h(regionId) {
    try {
        const data = await api.getGrid24h(regionId);
        const readings = Array.isArray(data) ? data : (data.readings || []);
        const ctx = document.getElementById('chart-24h');
        if (!ctx) return;
        if (chart24h) chart24h.destroy();

        const labels = readings.map(r => r.hour !== undefined ? `${r.hour}:00` : (r.timestamp || ''));
        chart24h = new Chart(ctx, {
            type: 'line',
            data: {
                labels,
                datasets: [
                    { label: 'Load (kW)', data: readings.map(r => r.load_kw || 0), borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,.1)', fill: true, tension: .4 },
                    { label: 'Capacity (kW)', data: readings.map(r => r.capacity_kw || 0), borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,.1)', fill: true, tension: .4 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'top' } },
                scales: { y: { beginAtZero: true, ticks: { callback: v => v + ' kW' } } }
            }
        });
    } catch (e) { showToast('Failed to load 24h data', 'error'); }
}

// ── Kanban Board ──────────────────────────────────────────
async function loadKanban() {
    try {
        const data = await api.getKanban();
        const columns = data.columns || data;
        const board = document.getElementById('kanban-board');

        const statusOrder = ['pending', 'approved', 'in_progress', 'completed'];
        const statusLabels = { pending: 'Pending', approved: 'Approved', in_progress: 'In Progress', completed: 'Completed' };

        board.innerHTML = statusOrder.map(status => {
                    const col = columns[status] || [];
                    const items = Array.isArray(col) ? col : [];
                    return `
        <div class="kanban-column ${status}">
          <div class="kanban-column-header">
            ${statusLabels[status]} <span class="count">${items.length}</span>
          </div>
          <div class="kanban-cards">
            ${items.length ? items.map(i => `
              <div class="kanban-card">
                <div class="kc-name">${i.applicant_name || 'Installation'}</div>
                <div class="kc-meta">${i.system_type || ''} · ${i.capacity_kw || 0} kW</div>
                <div class="kc-meta">${i.region_id || ''}</div>
              </div>
            `).join('') : '<div class="empty-state text-sm">No items</div>'}
          </div>
        </div>
      `;
    }).join('');
  } catch (e) {
    showToast('Failed to load kanban', 'error');
    console.error(e);
  }
}

// ── Subsidies ─────────────────────────────────────────────
async function loadSubsidies() {
  try {
    const [schemes, stats] = await Promise.all([
      api.getSubsidies(),
      api.getSubsidyStats()
    ]);
    const arr = Array.isArray(schemes) ? schemes : (schemes.schemes || []);

    // Table
    const tbody = document.querySelector('#subsidy-table tbody');
    tbody.innerHTML = arr.map(s => {
      const statusBadge = s.status === 'active' ? 'badge-success' : 'badge-gray';
      return `<tr>
        <td><strong>${s.name}</strong></td>
        <td><span class="badge badge-teal">${s.target_group || 'all'}</span></td>
        <td>${s.state_specific || 'All India'}</td>
        <td>${s.benefit_percentage}%</td>
        <td>${fmtCurrency(s.max_benefit_amount)}</td>
        <td>${fmtCurrency(s.budget_allocated || 0)}</td>
        <td>
          <div class="progress-bar" style="width:120px">
            <div class="progress-fill teal" style="width:${Math.min(s.budget_allocated > 0 ? Math.round(s.budget_used / s.budget_allocated * 100) : 0, 100)}%"></div>
          </div>
          <span class="text-xs text-gray">${fmtPct(s.budget_allocated > 0 ? Math.round(s.budget_used / s.budget_allocated * 100) : 0)}</span>
        </td>
        <td><span class="badge ${statusBadge}">${s.status || 'active'}</span></td>
      </tr>`;
    }).join('');

    // Chart
    const subArr = Array.isArray(stats) ? stats : (stats.schemes || []);
    renderSubsidyFullChart(subArr.length ? subArr : arr);
  } catch (e) { showToast('Failed to load subsidies', 'error'); }
}

function renderSubsidyFullChart(schemes) {
  const ctx = document.getElementById('chart-subsidy-full');
  if (!ctx) return;
  if (chartSubsidyFull) chartSubsidyFull.destroy();

  const colors = ['#0d9488', '#f59e0b', '#3b82f6', '#ef4444', '#8b5cf6', '#ec4899'];
  chartSubsidyFull = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: schemes.map(s => s.scheme_name || s.name || 'Unknown'),
      datasets: [{
        data: schemes.map(s => s.applications_approved || s.budget_used || 1),
        backgroundColor: colors.slice(0, schemes.length),
        borderWidth: 2,
        borderColor: '#fff'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'right', labels: { font: { size: 11 } } } }
    }
  });
}

// ── Applications ──────────────────────────────────────────
async function loadApplications() {
  try {
    const status = document.getElementById('app-status-filter')?.value;
    const params = status ? `?status=${status}` : '';
    const data = await api.getApplications(params);
    const apps = Array.isArray(data) ? data : (data.applications || []);

    const tbody = document.querySelector('#apps-table tbody');
    tbody.innerHTML = apps.map(a => {
      const sb = a.status === 'approved' ? 'badge-success' : a.status === 'rejected' ? 'badge-danger' :
                 a.status === 'disbursed' ? 'badge-info' : a.status === 'under_review' ? 'badge-warning' : 'badge-gray';
      return `<tr>
        <td class="text-xs text-gray">${(a.id || '').substring(0, 8)}…</td>
        <td><strong>${a.user_id ? a.user_id.substring(0, 8) + '…' : '—'}</strong></td>
        <td>${a.system_type || '—'}</td>
        <td>${a.state || '—'}</td>
        <td>${a.capacity_kw || '—'}</td>
        <td>${fmtCurrency(a.estimated_cost || 0)}</td>
        <td><span class="badge ${sb}">${(a.status || '').replace(/_/g, ' ')}</span></td>
        <td>
          ${a.status === 'submitted' ? `<button class="btn btn-sm btn-primary" onclick="updateApp('${a.id}','under_review')">Review</button>` : ''}
          ${a.status === 'under_review' ? `
            <button class="btn btn-sm btn-primary" onclick="updateApp('${a.id}','approved')">Approve</button>
            <button class="btn btn-sm btn-danger" onclick="updateApp('${a.id}','rejected')">Reject</button>
          ` : ''}
        </td>
      </tr>`;
    }).join('');
    if (!apps.length) tbody.innerHTML = '<tr><td colspan="8" class="text-center text-gray p-3">No applications found</td></tr>';
  } catch (e) { showToast('Failed to load applications', 'error'); }
}

async function updateApp(id, status) {
  try {
    await api.updateApplicationStatus(id, { status, reviewer_notes: `Status changed to ${status} via admin dashboard` });
    showToast(`Application ${status}`, 'success');
    loadApplications();
  } catch (e) { showToast('Failed to update application', 'error'); }
}

// ── Regions ───────────────────────────────────────────────
async function loadRegions() {
  try {
    const [regions, stats] = await Promise.all([
      api.getRegions(),
      api.getRegionStats()
    ]);
    const arr = Array.isArray(regions) ? regions : (regions.regions || []);
    const st  = stats || {};

    // KPIs
    const avgReadiness = arr.length ? Math.round(arr.reduce((s,r)=>s+(r.readiness_score||0),0)/arr.length) : 0;
    const totalCapKW = arr.reduce((s,r)=>s+(r.grid_capacity_kw||0),0);
    document.getElementById('region-kpis').innerHTML = `
      <div class="kpi-card"><div class="kpi-icon teal">🗺️</div><div class="kpi-info"><h4>Total Regions</h4><div class="kpi-value">${arr.length}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon red">🚩</div><div class="kpi-info"><h4>Priority Flagged</h4><div class="kpi-value">${arr.filter(r => r.is_priority_flagged).length}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon green">📊</div><div class="kpi-info"><h4>Avg Readiness</h4><div class="kpi-value">${avgReadiness}/100</div></div></div>
      <div class="kpi-card"><div class="kpi-icon blue">⚡</div><div class="kpi-info"><h4>Total Grid Capacity</h4><div class="kpi-value">${fmt(totalCapKW)} kW</div></div></div>
    `;

    // Table
    const tbody = document.querySelector('#regions-table tbody');
    tbody.innerHTML = arr.map(r => `
      <tr>
        <td><strong>${r.name}</strong></td>
        <td>${r.state || '—'}</td>
        <td>
          <div class="flex items-center gap-1">
            <div class="progress-bar" style="width:80px"><div class="progress-fill green" style="width:${r.readiness_score || 0}%"></div></div>
            <span class="text-xs">${r.readiness_score || 0}/100</span>
          </div>
        </td>
        <td>${fmt(r.grid_capacity_kw || 0)} kW</td>
        <td>${fmt(r.population)}</td>
        <td>${fmtPct(r.electrification_rate)}</td>
        <td>
          ${r.is_priority_flagged
            ? '<span class="badge badge-danger">🚩 Priority</span>'
            : '<span class="badge badge-success">Normal</span>'}
        </td>
        <td>
          <button class="btn btn-sm ${r.is_priority_flagged ? 'btn-outline' : 'btn-danger'}"
                  onclick="togglePriority('${r.id}', ${!r.is_priority_flagged})">
            ${r.is_priority_flagged ? 'Unflag' : 'Flag'}
          </button>
        </td>
      </tr>
    `).join('');
  } catch (e) { showToast('Failed to load regions', 'error'); }
}

async function togglePriority(id, flag) {
  try {
    await api.flagRegionPriority(id, flag);
    showToast(`Region ${flag ? 'flagged as priority' : 'unflagged'}`, 'success');
    loadRegions();
  } catch (e) { showToast('Failed to update priority', 'error'); }
}

// ── Policies ──────────────────────────────────────────────
async function loadPolicies() {
  try {
    const data = await api.getPolicies();
    const arr = Array.isArray(data) ? data : (data.policies || []);
    const el = document.getElementById('policies-list');

    if (!arr.length) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">📜</div><p>No policies registered</p></div>';
      return;
    }
    el.innerHTML = arr.map(p => {
      const sb = p.status === 'active' ? 'badge-success' : p.status === 'draft' ? 'badge-gray' : 'badge-warning';
      return `
        <div class="card mb-2" style="border-left:4px solid var(--primary)">
          <div class="card-body">
            <div class="flex justify-between items-center">
              <div>
                <h4>${p.title || p.name}</h4>
                <p class="text-sm text-gray mt-1">${p.description || ''}</p>
                <div class="flex gap-1 mt-1">
                  <span class="badge ${sb}">${p.status || 'draft'}</span>
                  <span class="badge badge-teal">${p.category || '—'}</span>
                  ${p.effective_date ? `<span class="text-xs text-gray">Effective: ${p.effective_date}</span>` : ''}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (e) { showToast('Failed to load policies', 'error'); }
}

// ── Alerts ────────────────────────────────────────────────
async function loadAlerts() {
  try {
    const data = await api.getAlerts();
    const alerts = Array.isArray(data) ? data : (data.alerts || []);
    const el = document.getElementById('alerts-full');

    if (!alerts.length) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div><p>No active alerts — all systems normal</p></div>';
      return;
    }
    el.innerHTML = alerts.map(a => `
      <div class="alert-item ${a.severity || 'medium'}">
        <span class="alert-icon">${a.severity === 'critical' ? '🔴' : a.severity === 'high' ? '🟠' : '🟡'}</span>
        <div style="flex:1">
          <div class="flex justify-between items-center">
            <strong>${a.type ? a.type.replace(/_/g, ' ').toUpperCase() : 'Alert'}</strong>
            <span class="badge ${a.severity === 'critical' ? 'badge-danger' : a.severity === 'high' ? 'badge-warning' : 'badge-info'}">${(a.severity || 'medium').toUpperCase()}</span>
          </div>
          <div class="text-sm text-gray mt-1">${a.message || ''}</div>
        </div>
      </div>
    `).join('');
  } catch (e) { showToast('Failed to load alerts', 'error'); }
}

// ── Init ──────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', loadDashboard);

// ── Google Map Region Integration ─────────────────────────
const REGION_COORDS = {
  'india':             { lat: 20.5937, lng: 78.9629, zoom: 5 },
  'rajasthan':         { lat: 27.0238, lng: 74.2179, zoom: 7, irradiance: '5.8+ kWh/m²/day', terrain: 'Arid desert — ideal for large solar farms', best: 'Ground-mounted solar farms, solar parks' },
  'gujarat':           { lat: 22.2587, lng: 71.1924, zoom: 7, irradiance: '5.6+ kWh/m²/day', terrain: 'Flat semi-arid plains', best: 'Rooftop solar, canal-top solar, solar parks' },
  'maharashtra':       { lat: 19.7515, lng: 75.7139, zoom: 7, irradiance: '5.0+ kWh/m²/day', terrain: 'Deccan plateau with coastal belt', best: 'Rooftop solar, agri-voltaics' },
  'karnataka':         { lat: 15.3173, lng: 75.7139, zoom: 7, irradiance: '5.2+ kWh/m²/day', terrain: 'Plateau with moderate rainfall', best: 'Rooftop solar, solar-wind hybrid' },
  'tamil nadu':        { lat: 11.1271, lng: 78.6569, zoom: 7, irradiance: '5.3+ kWh/m²/day', terrain: 'Coastal plains with wind corridors', best: 'Wind-solar hybrid, rooftop solar' },
  'madhya pradesh':    { lat: 22.9734, lng: 78.6569, zoom: 7, irradiance: '5.4+ kWh/m²/day', terrain: 'Central plateau, barren land available', best: 'Solar parks, PM-KUSUM Component A' },
  'uttar pradesh':     { lat: 26.8467, lng: 80.9462, zoom: 7, irradiance: '4.5+ kWh/m²/day', terrain: 'Indo-Gangetic plains', best: 'Solar pumps (PM-KUSUM B&C), rooftop solar' },
  'andhra pradesh':    { lat: 15.9129, lng: 79.7400, zoom: 7, irradiance: '5.2+ kWh/m²/day', terrain: 'Coastal and plateau mix', best: 'Floating solar, solar parks' },
  'telangana':         { lat: 18.1124, lng: 79.0193, zoom: 7, irradiance: '5.3+ kWh/m²/day', terrain: 'Deccan plateau', best: 'Rooftop solar, distributed generation' },
  'punjab':            { lat: 31.1471, lng: 75.3412, zoom: 7, irradiance: '5.0+ kWh/m²/day', terrain: 'Flat agricultural plains', best: 'Solar pumps, canal-top solar' },
  'bihar':             { lat: 25.0961, lng: 85.3131, zoom: 7, irradiance: '4.3+ kWh/m²/day', terrain: 'Gangetic flood plains', best: 'Mini-grids, solar pumps for irrigation' },
  'kerala':            { lat: 10.8505, lng: 76.2711, zoom: 7, irradiance: '4.2+ kWh/m²/day', terrain: 'Tropical coast, limited flat land', best: 'Floating solar, rooftop installations' },
  'odisha':            { lat: 20.9517, lng: 85.0985, zoom: 7, irradiance: '4.8+ kWh/m²/day', terrain: 'Coastal and forested hills', best: 'Distributed solar, micro-grids' },
};

function updateRegionMap(regionKey) {
  const coords = REGION_COORDS[regionKey] || REGION_COORDS['india'];
  const mapEl = document.getElementById('region-map');
  const overlayEl = document.getElementById('map-overlay');

  // Build embedded map URL with satellite view (maptype=k)
  const url = `https://www.google.com/maps/embed?pb=!1m14!1m12!1m3!1d${regionKey === 'india' ? '15000000' : '800000'}!2d${coords.lng}!3d${coords.lat}!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e1!3m2!1sen!2sin`;
  mapEl.src = url;

  // Update overlay
  if (coords.irradiance) {
    const name = regionKey.charAt(0).toUpperCase() + regionKey.slice(1);
    overlayEl.innerHTML = `
      <h4>☀️ ${name} — Solar Potential</h4>
      <p style="margin:.3rem 0"><strong>Irradiance:</strong> ${coords.irradiance}</p>
      <p style="margin:.3rem 0"><strong>Terrain:</strong> ${coords.terrain}</p>
      <p style="margin:.3rem 0"><strong>Best for:</strong> ${coords.best}</p>
    `;
  } else {
    overlayEl.innerHTML = '<h4>☀️ Solar Potential</h4><p>Select a specific region to view terrain and solar data.</p>';
  }
}

// Populate region map dropdown when regions load
const origLoadRegions = loadRegions;
loadRegions = async function() {
  await origLoadRegions();
  const sel = document.getElementById('map-region-select');
  if (sel && sel.options.length <= 1) {
    for (const key of Object.keys(REGION_COORDS)) {
      if (key === 'india') continue;
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = key.charAt(0).toUpperCase() + key.slice(1);
      sel.appendChild(opt);
    }
  }
};