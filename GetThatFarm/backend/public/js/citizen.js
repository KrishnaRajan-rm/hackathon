/* ============================================================
   PowerPath AI — Citizen Portal Logic
   ============================================================ */

// ── Sidebar navigation ────────────────────────────────────
document.querySelectorAll('.nav-item[data-section]').forEach(item => {
    item.addEventListener('click', () => {
        const section = item.dataset.section;
        document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
        item.classList.add('active');
        document.querySelectorAll('.page-content > section').forEach(s => s.classList.add('hidden'));
        const sec = document.getElementById(`sec-${section}`);
        if (sec) sec.classList.remove('hidden');
        document.getElementById('page-title').textContent = item.textContent.trim();
        if (sectionLoaders[section]) sectionLoaders[section]();
    });
});

const sectionLoaders = {
    recommend: loadRegionDropdown,
    schemes: loadCitizenSchemes,
    pathway: loadPathway,
    applications: loadMyApplications
};

// Demo user ID (from seed data — citizen user)
const CITIZEN_USER_ID = 'u2';

// ── Load region dropdown ──────────────────────────────────
async function loadRegionDropdown() {
    const sel = document.getElementById('reco-region');
    if (sel.children.length > 1) return; // already loaded
    try {
        const regions = await api.getRegions();
        const arr = Array.isArray(regions) ? regions : (regions.regions || []);
        sel.innerHTML = '<option value="">Select your region</option>' +
            arr.map(r => `<option value="${r.id}">${r.name}, ${r.state}</option>`).join('');
    } catch (e) {
        sel.innerHTML = '<option value="">Failed to load regions</option>';
    }
}

// ── Recommendation Form ───────────────────────────────────
document.getElementById('reco-form').addEventListener('submit', async(e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = '⏳ Analyzing…';

    try {
        const regionSelect = document.getElementById('reco-region');
        const selectedOption = regionSelect.options[regionSelect.selectedIndex];
        const optionText = selectedOption ? selectedOption.textContent : '';
        const state = optionText.includes(',') ? optionText.split(',').pop().trim() : optionText.trim();

        const payload = {
            user_type: 'citizen',
            state: state,
            monthly_bill: Number(document.getElementById('reco-bill').value),
            roof_area_sqft: Number(document.getElementById('reco-roof').value),
            property_type: document.querySelector('input[name="property"]:checked').value
        };
        const result = await api.getRecommendation(payload);
        renderRecommendation(result.recommendation || result);
        showToast('Recommendation generated!', 'success');
    } catch (err) {
        showToast('Failed to get recommendation: ' + err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '⚡ Get My Recommendation';
    }
});

function renderRecommendation(r) {
    const panel = document.getElementById('reco-result-panel');

    // Extract data — handle the backend response shape
    const sysSize = r.system_kw || r.recommended_capacity_kw || 0;
    const sysType = r.system_type || 'Solar Rooftop';
    const upfront = r.upfront_cost || r.estimated_cost || 0;
    const subsidy = r.subsidy_amount || 0;
    const netCost = r.net_cost || (upfront - subsidy);
    const annSavings = r.annual_savings || 0;
    const payback = r.payback_years || 0;
    const co2 = r.carbon_offset_kg_per_year || r.co2_offset_kg || 0;
    const schemeName = (r.best_scheme && r.best_scheme.name) || r.scheme_name || 'Government Scheme';
    const schemePct = (r.best_scheme && r.best_scheme.benefit_percentage) || 0;
    const roi25 = r.lifetime_savings || (annSavings * 25);

    panel.innerHTML = `
    <div class="reco-result">
      <div class="flex items-center justify-between mb-2">
        <h3>⚡ Your Solar Recommendation</h3>
        <span class="badge badge-success">AI Calculated</span>
      </div>

      <div class="reco-grid">
        <div class="reco-stat">
          <div class="reco-val">${sysSize} kW</div>
          <div class="reco-label">System Size</div>
        </div>
        <div class="reco-stat">
          <div class="reco-val">${fmtCurrency(upfront)}</div>
          <div class="reco-label">Total Cost</div>
        </div>
        <div class="reco-stat">
          <div class="reco-val" style="color:#22c55e">-${fmtCurrency(subsidy)}</div>
          <div class="reco-label">Subsidy</div>
        </div>
        <div class="reco-stat">
          <div class="reco-val">${fmtCurrency(netCost)}</div>
          <div class="reco-label">You Pay</div>
        </div>
      </div>

      <div class="card mt-2" style="border:none;background:var(--white)">
        <div class="card-body">
          <div class="grid-3" style="gap:.8rem">
            <div>
              <div class="text-xs text-gray">Annual Savings</div>
              <div class="font-bold text-primary">${fmtCurrency(annSavings)}/yr</div>
            </div>
            <div>
              <div class="text-xs text-gray">Payback Period</div>
              <div class="font-bold" style="color:var(--accent)">${payback} years</div>
            </div>
            <div>
              <div class="text-xs text-gray">CO₂ Offset</div>
              <div class="font-bold text-success">${fmt(co2)} kg/yr</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card mt-2" style="border-left:4px solid var(--primary);border:1px solid var(--gray-lighter);border-left:4px solid var(--primary)">
        <div class="card-body">
          <h4 class="text-primary">💰 Matched Scheme: ${schemeName}</h4>
          <p class="text-sm text-gray mt-1">You qualify for <strong>${schemePct}%</strong> subsidy under this scheme, saving you <strong>${fmtCurrency(subsidy)}</strong> on installation.</p>
          ${roi25 > 0 ? `<p class="text-sm mt-1"><strong>25-Year Lifetime Savings:</strong> <span class="text-success font-bold">${fmtCurrency(roi25)}</span></p>` : ''}
        </div>
      </div>

      <div class="flex gap-1 mt-2">
        <button class="btn btn-primary" onclick="applyFromReco()">📋 Apply Now</button>
        <button class="btn btn-outline" onclick="window.print()">🖨️ Print Report</button>
      </div>
    </div>
  `;
}

function applyFromReco() {
  // Switch to applications section
  document.querySelectorAll('.nav-item').forEach(i => {
    if (i.dataset.section === 'applications') i.click();
  });
  showToast('Navigate to PM Surya Ghar portal to submit your application', 'info');
}

// ── Schemes Browser ───────────────────────────────────────
async function loadCitizenSchemes() {
  const el = document.getElementById('schemes-list');
  try {
    const filter = document.getElementById('scheme-filter')?.value;
    const params = filter ? `?target_group=${filter}` : '';
    const data = await api.getSubsidies(params);
    const arr = Array.isArray(data) ? data : (data.schemes || []);

    if (!arr.length) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">💰</div><p>No schemes found</p></div>';
      return;
    }

    el.innerHTML = arr.map(s => {
      const targetBadge = s.target_group === 'citizen' ? 'badge-success' : s.target_group === 'farmer' ? 'badge-warning' : 'badge-teal';
      return `
        <div class="card mb-2" style="border-left:4px solid var(--primary)">
          <div class="card-body">
            <div class="flex justify-between items-start">
              <div>
                <h4>${s.name}</h4>
                <p class="text-sm text-gray mt-1">${s.description || 'Government subsidy scheme for renewable energy adoption'}</p>
                <div class="flex gap-1 mt-1 flex-wrap">
                  <span class="badge ${targetBadge}">${s.target_group || 'all'}</span>
                  <span class="badge badge-info">${s.energy_type || 'solar'}</span>
                  <span class="badge badge-teal">${s.benefit_percentage}% benefit</span>
                  <span class="badge badge-gray">Max ${fmtCurrency(s.max_benefit_amount)}</span>
                </div>
              </div>
              <div class="text-right">
                <div class="text-xs text-gray">Status</div>
                <span class="badge ${s.status === 'active' ? 'badge-success' : 'badge-gray'}">${s.status || 'active'}</span>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (e) {
    el.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><p>Failed to load schemes</p></div>';
  }
}

// ── Action Pathway ────────────────────────────────────────
async function loadPathway() {
  const el = document.getElementById('pathway-content');
  try {
    // First get user's applications, then load pathway for the first one
    const appsData = await api.getMyApplications(CITIZEN_USER_ID);
    const apps = Array.isArray(appsData) ? appsData : (appsData.applications || []);

    if (!apps.length) {
      renderDefaultPathway(el);
      return;
    }

    // Use the first application's pathway
    const data = await api.getPathway(apps[0].id);
    const steps = Array.isArray(data) ? data : (data.steps || data.pathway || []);

    if (!steps.length) {
      // Default pathway
      renderDefaultPathway(el);
      return;
    }

    el.innerHTML = '<div class="stepper">' + steps.map((step, idx) => {
      const state = step.status === 'completed' ? 'completed' : step.status === 'current' ? 'active' : 'upcoming';
      return `
        <div class="step-item ${state}">
          <div class="step-dot">${state === 'completed' ? '✓' : idx + 1}</div>
          <div class="step-text">
            <h4>${step.title || step.name || `Step ${idx + 1}`}</h4>
            <p class="step-desc">${step.description || ''}</p>
          </div>
        </div>
      `;
    }).join('') + '</div>';
  } catch (e) {
    renderDefaultPathway(el);
  }
}

function renderDefaultPathway(el) {
  const defaultSteps = [
    { title: 'Register on Portal', desc: 'Create your account on the PM Surya Ghar portal with Aadhaar verification', status: 'completed' },
    { title: 'Get Solar Assessment', desc: 'Use our AI-powered Solar Advisor to find the best system size and scheme', status: 'completed' },
    { title: 'Submit Application', desc: 'Apply for subsidy with required documents – electricity bill, roof proof, bank details', status: 'active' },
    { title: 'DISCOM Approval', desc: 'Your local DISCOM reviews and approves the technical feasibility', status: 'upcoming' },
    { title: 'Vendor Selection', desc: 'Choose from empaneled vendors for installation', status: 'upcoming' },
    { title: 'Installation', desc: 'Solar panels installed and connected to the grid', status: 'upcoming' },
    { title: 'Inspection & Net Meter', desc: 'DISCOM inspection followed by net meter installation', status: 'upcoming' },
    { title: 'Subsidy Disbursement', desc: 'Government subsidy credited directly to your bank account', status: 'upcoming' }
  ];

  el.innerHTML = '<div class="stepper">' + defaultSteps.map((s, i) => `
    <div class="step-item ${s.status}">
      <div class="step-dot">${s.status === 'completed' ? '✓' : i + 1}</div>
      <div class="step-text">
        <h4>${s.title}</h4>
        <p class="step-desc">${s.desc}</p>
      </div>
    </div>
  `).join('') + '</div>';
}

// ── My Applications ───────────────────────────────────────
async function loadMyApplications() {
  const el = document.getElementById('my-apps-content');
  try {
    const data = await api.getMyApplications(CITIZEN_USER_ID);
    const apps = Array.isArray(data) ? data : (data.applications || []);

    if (!apps.length) {
      el.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📋</div>
          <p>You haven't submitted any applications yet</p>
          <p class="text-sm text-gray mt-1">Use the Solar Advisor to get a recommendation and apply</p>
        </div>
      `;
      return;
    }

    el.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Application ID</th>
            <th>Scheme</th>
            <th>Capacity</th>
            <th>Est. Cost</th>
            <th>Status</th>
            <th>Applied On</th>
          </tr>
        </thead>
        <tbody>
          ${apps.map(a => {
            const sb = a.status === 'approved' ? 'badge-success' : a.status === 'rejected' ? 'badge-danger' :
                       a.status === 'disbursed' ? 'badge-info' : a.status === 'under_review' ? 'badge-warning' : 'badge-gray';
            return `<tr>
              <td class="text-xs font-medium">${(a.id || '').substring(0, 12)}…</td>
              <td>${a.scheme_name || '—'}</td>
              <td>${a.capacity_kw || '—'} kW</td>
              <td>${fmtCurrency(a.estimated_cost || 0)}</td>
              <td><span class="badge ${sb}">${(a.status || '').replace(/_/g, ' ')}</span></td>
              <td class="text-sm text-gray">${a.created_at ? new Date(a.created_at).toLocaleDateString() : '—'}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    `;
  } catch (e) {
    el.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><p>Failed to load applications</p></div>';
  }
}

// ── Init ──────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', loadRegionDropdown);