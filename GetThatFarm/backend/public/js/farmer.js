/* ============================================================
   PowerPath AI — Farmer Portal Logic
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
    assessment: loadFarmerRegionDropdown,
    schemes: loadFarmerSchemes,
    vendors: loadVendorSection,
    checklist: renderChecklist
};

// ── Load region dropdown ──────────────────────────────────
async function loadFarmerRegionDropdown() {
    const sel = document.getElementById('fa-region');
    if (sel.children.length > 1) return;
    try {
        const regions = await api.getRegions();
        const arr = Array.isArray(regions) ? regions : (regions.regions || []);
        sel.innerHTML = '<option value="">Select your region</option>' +
            arr.map(r => `<option value="${r.id}">${r.name}, ${r.state}</option>`).join('');
    } catch (e) {
        sel.innerHTML = '<option value="">Failed to load</option>';
    }
}

// ── Needs Assessment Form ─────────────────────────────────
document.getElementById('assessment-form').addEventListener('submit', async(e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = '⏳ Analyzing…';

    try {
        const interests = [...document.querySelectorAll('input[name="interest"]:checked')].map(c => c.value);
        const regionSelect = document.getElementById('fa-region');
        const selectedOption = regionSelect.options[regionSelect.selectedIndex];
        const optionText = selectedOption ? selectedOption.textContent : '';
        const state = optionText.includes(',') ? optionText.split(',').pop().trim() : optionText.trim();

        // Map UI interests to backend energy_needs format
        const energyNeeds = ['irrigation'];
        if (interests.includes('grid_solar')) energyNeeds.push('lighting');
        if (interests.includes('feeder_solar')) energyNeeds.push('storage');

        const payload = {
            state: state,
            acreage: Number(document.getElementById('fa-farm-size').value),
            energy_needs: energyNeeds,
        };
        const result = await api.needsAssessment(payload);
        renderAssessment(result.recommendation || result);
        showToast('Assessment complete!', 'success');
    } catch (err) {
        showToast('Assessment failed: ' + err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '🌾 Get My Assessment';
    }
});

function renderAssessment(r) {
    const panel = document.getElementById('assessment-result-panel');

    const component = r.recommended_component || r.component || 'B';
    const sysSize = r.total_system_kw || r.recommended_capacity_kw || r.system_size || 0;
    const upfront = r.total_cost || r.estimated_cost || 0;
    const subsidy = r.subsidy_amount || r.estimated_subsidy || 0;
    const netCost = r.farmer_contribution || r.farmer_share || (upfront - subsidy);
    const waterOutput = r.water_output_liters || r.daily_water || 0;
    const schemeName = (r.scheme && r.scheme.name) || r.scheme_name || 'PM-KUSUM';
    const savingsYr = r.annual_savings || r.yearly_savings || 0;
    const co2 = r.co2_offset_kg || 0;
    const subsidyPct = r.total_subsidy_pct || 60;

    const compColor = component === 'A' ? 'var(--accent)' : component === 'B' ? 'var(--info)' : 'var(--success)';
    const compLabel = component === 'A' ? 'Solar Power Plant' : component === 'B' ? 'Standalone Solar Pump' : 'Solarise Existing Pump';

    panel.innerHTML = `
    <div class="reco-result" style="border-color:${compColor}; background:linear-gradient(135deg, rgba(245,158,11,.05), rgba(34,197,94,.05))">
      <div class="flex items-center justify-between mb-2">
        <h3 style="color:${compColor}">🌾 Your Farm Energy Assessment</h3>
        <span class="badge badge-success">AI Recommended</span>
      </div>

      <div class="card mb-2" style="border-top:4px solid ${compColor}">
        <div class="card-body text-center">
          <div class="text-xs text-gray text-uppercase">Recommended PM-KUSUM Component</div>
          <h3 style="color:${compColor}; font-size:1.3rem">Component ${component}: ${compLabel}</h3>
        </div>
      </div>

      <div class="reco-grid">
        <div class="reco-stat">
          <div class="reco-val">${sysSize} ${component === 'A' ? 'kW' : 'HP'}</div>
          <div class="reco-label">${component === 'A' ? 'Plant Capacity' : 'Pump Size'}</div>
        </div>
        <div class="reco-stat">
          <div class="reco-val">${fmtCurrency(upfront)}</div>
          <div class="reco-label">Total Cost</div>
        </div>
        <div class="reco-stat">
          <div class="reco-val" style="color:#22c55e">-${fmtCurrency(subsidy)}</div>
          <div class="reco-label">Govt Subsidy (${subsidyPct}%)</div>
        </div>
        <div class="reco-stat">
          <div class="reco-val">${fmtCurrency(netCost)}</div>
          <div class="reco-label">Your Share (40%)</div>
        </div>
      </div>

      ${waterOutput ? `
      <div class="card mt-2" style="border:none;background:var(--white)">
        <div class="card-body">
          <div class="grid-3" style="gap:.8rem">
            <div><div class="text-xs text-gray">Daily Water Output</div><div class="font-bold text-primary">${fmt(waterOutput)} L/day</div></div>
            <div><div class="text-xs text-gray">Annual Savings</div><div class="font-bold" style="color:var(--accent)">${fmtCurrency(savingsYr)}/yr</div></div>
            <div><div class="text-xs text-gray">CO₂ Offset</div><div class="font-bold text-success">${fmt(co2)} kg/yr</div></div>
          </div>
        </div>
      </div>` : ''}

      <div class="card mt-2" style="border-left:4px solid ${compColor}">
        <div class="card-body">
          <h4 style="color:${compColor}">💰 Matched: ${schemeName}</h4>
          <p class="text-sm text-gray mt-1">Under PM-KUSUM, you get 60% subsidy (30% Central + 30% State). Remaining 40% can be financed through bank loans at subsidized rates.</p>
        </div>
      </div>

      <div class="flex gap-1 mt-2">
        <button class="btn btn-accent" onclick="document.querySelectorAll('.nav-item')[1].click()">💰 View Schemes</button>
        <button class="btn btn-outline" onclick="document.querySelectorAll('.nav-item')[2].click()">🏪 Find Vendors</button>
      </div>
    </div>
  `;
}

// ── Scheme Finder ─────────────────────────────────────────
async function loadFarmerSchemes() {
  const el = document.getElementById('farmer-schemes-list');
  try {
    const data = await api.getFarmerSchemes();
    const arr = Array.isArray(data) ? data : (data.schemes || []);

    if (!arr.length) {
      el.innerHTML = '<div class="empty-state"><div class="empty-icon">💰</div><p>No farmer schemes found</p></div>';
      return;
    }

    el.innerHTML = arr.map(s => `
      <div class="card mb-2" style="border-left:4px solid var(--accent)">
        <div class="card-body">
          <div class="flex justify-between items-start">
            <div>
              <h4>${s.name}</h4>
              <p class="text-sm text-gray mt-1">${s.description || 'Government scheme for agricultural renewable energy'}</p>
              <div class="flex gap-1 mt-1 flex-wrap">
                <span class="badge badge-warning">${s.target_group || 'farmer'}</span>
                <span class="badge badge-info">${s.energy_type || 'solar'}</span>
                <span class="badge badge-teal">${s.benefit_percentage}% benefit</span>
                <span class="badge badge-gray">Max ${fmtCurrency(s.max_benefit_amount)}</span>
              </div>
            </div>
            <span class="badge ${s.status === 'active' ? 'badge-success' : 'badge-gray'}">${s.status || 'active'}</span>
          </div>
        </div>
      </div>
    `).join('');
  } catch (e) {
    el.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><p>Failed to load schemes</p></div>';
  }
}

// ── Vendor Directory ──────────────────────────────────────
async function loadVendorSection() {
  await loadVendorRegionFilter();
  loadVendors();
}

async function loadVendorRegionFilter() {
  const sel = document.getElementById('vendor-region-filter');
  if (sel.children.length > 1) return;
  try {
    const regions = await api.getRegions();
    const arr = Array.isArray(regions) ? regions : (regions.regions || []);
    sel.innerHTML = '<option value="">All Regions</option>' +
      arr.map(r => `<option value="${r.id}">${r.name}</option>`).join('');
  } catch (e) {}
}

async function loadVendors() {
  const grid = document.getElementById('vendor-grid');
  try {
    const regionId = document.getElementById('vendor-region-filter')?.value;
    const params = regionId ? `?region_id=${regionId}` : '';
    const data = await api.getVendors(params);
    const vendors = Array.isArray(data) ? data : (data.vendors || []);

    if (!vendors.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🏪</div><p>No vendors found</p></div>';
      return;
    }

    grid.innerHTML = vendors.map(v => {
      const services = (v.services || v.service_types || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      return `
        <div class="vendor-card">
          <div class="flex justify-between items-start">
            <div class="vc-name">${v.name || v.company_name}</div>
            ${v.verified ? '<span class="badge badge-success">✓ Verified</span>' : '<span class="badge badge-gray">Pending</span>'}
          </div>
          <div class="vc-location">📍 ${v.location || v.region_name || '—'}</div>
          <div class="vc-services">
            ${services.map(s => `<span class="badge badge-teal">${s}</span>`).join('')}
          </div>
          ${v.rating ? `<div class="text-sm mt-1">⭐ ${v.rating}/5.0</div>` : ''}
          <div class="vc-contact">📞 ${v.contact_phone || v.phone || 'Contact via portal'}</div>
          ${v.experience_years ? `<div class="vc-distance">${v.experience_years} years experience</div>` : ''}
        </div>
      `;
    }).join('');
  } catch (e) {
    grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">⚠️</div><p>Failed to load vendors</p></div>';
  }
}

// ── Document Checklist ────────────────────────────────────
function renderChecklist() {
  const docs = [
    { name: 'Aadhaar Card', desc: 'Self-attested copy of Aadhaar card', required: true },
    { name: 'Land Records (7/12 Extract)', desc: 'Latest land ownership proof – khasra/khatauni or 7/12 extract', required: true },
    { name: 'Bank Account Details', desc: 'Cancelled cheque or passbook copy with IFSC code', required: true },
    { name: 'Electricity Bill', desc: 'Latest electricity bill for existing pump connection (if any)', required: true },
    { name: 'Passport Size Photo', desc: 'Recent passport-size photograph', required: true },
    { name: 'Caste Certificate', desc: 'SC/ST/OBC certificate if applicable for additional benefits', required: false },
    { name: 'Income Certificate', desc: 'From Tehsildar/SDM office if applying for BPL category', required: false },
    { name: 'Existing Pump Details', desc: 'Make, model, HP rating of current pump (for Component C)', required: false },
    { name: 'Water Test Report', desc: 'Water table depth and quality report from block office', required: false },
    { name: 'NOC from Gram Panchayat', desc: 'No Objection Certificate for Component A solar plants', required: false }
  ];

  const el = document.getElementById('checklist-content');
  el.innerHTML = `
    <p class="text-sm text-gray mb-2">Gather these documents before applying. Required documents are marked with a red asterisk.</p>
    <div class="flex flex-col gap-1">
      ${docs.map((d, i) => `
        <label class="flex items-start gap-2" style="padding:.6rem;border-radius:var(--radius-sm);border:1px solid var(--gray-lighter);cursor:pointer;transition:var(--transition)"
               onchange="this.style.background = this.querySelector('input').checked ? 'var(--success-light)' : ''">
          <input type="checkbox" style="width:20px;height:20px;accent-color:var(--success);margin-top:.1rem;flex-shrink:0">
          <div>
            <div class="font-medium">${d.name} ${d.required ? '<span style="color:var(--danger)">*</span>' : '<span class="text-xs text-gray">(optional)</span>'}</div>
            <div class="text-xs text-gray">${d.desc}</div>
          </div>
        </label>
      `).join('')}
    </div>
    <div class="flex justify-between items-center mt-3" style="padding:1rem;background:var(--primary-bg);border-radius:var(--radius-sm)">
      <div>
        <strong class="text-primary">Progress:</strong>
        <span id="checklist-progress" class="text-sm">0 of ${docs.length} collected</span>
      </div>
      <div class="progress-bar" style="width:200px">
        <div class="progress-fill teal" style="width:0%" id="checklist-bar"></div>
      </div>
    </div>
  `;

  // Progress tracking
  el.addEventListener('change', () => {
    const total = el.querySelectorAll('input[type="checkbox"]').length;
    const checked = el.querySelectorAll('input[type="checkbox"]:checked').length;
    document.getElementById('checklist-progress').textContent = `${checked} of ${total} collected`;
    document.getElementById('checklist-bar').style.width = `${(checked / total * 100)}%`;
  });
}

// ── Init ──────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', loadFarmerRegionDropdown);