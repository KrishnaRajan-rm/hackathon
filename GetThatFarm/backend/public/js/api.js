/* ============================================================
   PowerPath AI — API Helper
   Centralized fetch wrapper for all backend endpoints
   ============================================================ */

const API_BASE = 'http://localhost:5000/api';

const api = {
    // ── Generic fetch ────────────────────────────────────────
    async _fetch(path, options = {}) {
        const url = `${API_BASE}${path}`;
        try {
            const res = await fetch(url, {
                headers: { 'Content-Type': 'application/json', ...options.headers },
                ...options
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
            return json.data !== undefined ? json.data : json;
        } catch (err) {
            console.error(`API Error [${path}]:`, err);
            throw err;
        }
    },

    get(path) { return this._fetch(path); },
    post(path, body) { return this._fetch(path, { method: 'POST', body: JSON.stringify(body) }); },
    patch(path, body) { return this._fetch(path, { method: 'PATCH', body: JSON.stringify(body) }); },

    // ── Admin ────────────────────────────────────────────────
    getDashboard() { return this.get('/admin/dashboard'); },
    getAlerts() { return this.get('/admin/alerts'); },

    // ── Regions ──────────────────────────────────────────────
    getRegions(params = '') { return this.get(`/regions${params}`); },
    getRegion(id) { return this.get(`/regions/${id}`); },
    getRegionStats() { return this.get('/regions/stats/summary'); },
    flagRegionPriority(id, flag) { return this.patch(`/regions/${id}/flag-priority`, { priority_flag: flag }); },

    // ── Subsidies ────────────────────────────────────────────
    getSubsidies(params = '') { return this.get(`/subsidies${params}`); },
    getSubsidy(id) { return this.get(`/subsidies/${id}`); },
    getSubsidyStats() { return this.get('/subsidies/stats/utilization'); },
    createSubsidy(data) { return this.post('/subsidies', data); },

    // ── Installations ────────────────────────────────────────
    getInstallations(params = '') { return this.get(`/installations${params}`); },
    getInstallation(id) { return this.get(`/installations/${id}`); },
    getKanban() { return this.get('/installations/kanban/board'); },
    createInstallation(data) { return this.post('/installations', data); },
    advanceInstallation(id, data) { return this.patch(`/installations/${id}/advance`, data); },

    // ── Grid ─────────────────────────────────────────────────
    getGridLive() { return this.get('/grid/live'); },
    getGrid24h(id) { return this.get(`/grid/${id}/24h`); },
    simulateGrid(data) { return this.post('/grid/simulate-update', data); },
    getStressIndex() { return this.get('/grid/stats/stress-index'); },

    // ── Applications ─────────────────────────────────────────
    getApplications(params = '') { return this.get(`/applications${params}`); },
    getApplication(id) { return this.get(`/applications/${id}`); },
    createApplication(data) { return this.post('/applications', data); },
    updateApplicationStatus(id, data) { return this.patch(`/applications/${id}/status`, data); },

    // ── Policies ─────────────────────────────────────────────
    getPolicies() { return this.get('/policies'); },
    getPolicy(id) { return this.get(`/policies/${id}`); },
    createPolicy(data) { return this.post('/policies', data); },
    updatePolicy(id, d) { return this.patch(`/policies/${id}/status`, d); },

    // ── Recommendation ───────────────────────────────────────
    getRecommendation(data) {
        const endpoint = data.user_type === 'farmer' ? '/recommendation/farmer' : '/recommendation/generate';
        return this.post(endpoint, data);
    },
    // ── Citizen ──────────────────────────────────────────────
    getPathway(userId) { return this.get(`/citizen/action-pathway/${userId}`); },
    getMyApplications(userId) { return this.get(`/citizen/my-applications/${userId}`); },

    // ── Farmer ───────────────────────────────────────────────
    getVendors(params = '') { return this.get(`/farmer/vendors${params}`); },
    getFarmerSchemes(params = '') { return this.get(`/farmer/schemes${params}`); },
    needsAssessment(data) { return this.post('/farmer/needs-assessment', data); },
};

/* ── Toast utility ──────────────────────────────────────────── */
function showToast(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = message;
    container.appendChild(t);
    setTimeout(() => { t.remove(); }, 3500);
}

/* ── Number formatting helpers ──────────────────────────────── */
function fmt(n) { return Number(n || 0).toLocaleString('en-IN'); }

function fmtCurrency(n) { return '₹' + Number(n || 0).toLocaleString('en-IN'); }

function fmtPct(n) { return (Number(n) || 0).toFixed(1) + '%'; }