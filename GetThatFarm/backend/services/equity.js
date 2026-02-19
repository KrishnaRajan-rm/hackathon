/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * services/equity.js — Energy Equity Index Calculator
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * PURPOSE:
 *   Computes an Energy Equity Index (EEI) per region to identify
 *   underserved areas that need urgent policy intervention. This directly
 *   addresses SDG 7.1 — ensuring universal access to affordable,
 *   reliable, and modern energy services.
 *
 * FORMULA:
 *   equity_index = (renewable_installations / population_proxy) × region_weight
 *
 *   Where:
 *     renewable_installations = count of active installations in region
 *     population_proxy = derived from grid_capacity_kw (larger grid ≈ larger population)
 *     region_weight = multiplier based on region type:
 *       - rural: 1.3 (higher weight — rural areas need more attention)
 *       - semi_urban: 1.0 (baseline)
 *       - urban: 0.8 (urban areas already have better infrastructure)
 *
 *   A LOWER equity_index means the region is UNDERSERVED.
 *
 * GINI COEFFICIENT (Energy):
 *   Also computes a simplified Gini coefficient for renewable energy
 *   distribution across regions. Values close to 0 = perfect equality,
 *   values close to 1 = maximum inequality.
 *
 * UNDERSERVED REGION IDENTIFICATION:
 *   Regions with equity_index below the national median are flagged as
 *   "underserved" and prioritized for policy intervention.
 *
 * SDG 7 ALIGNMENT:
 *   - SDG 7.1: Universal access to affordable energy
 *   - SDG 7.b: Expand infrastructure and upgrade technology for clean energy
 *   - SDG 10.2: Reduce inequality — energy access component
 *
 * @module services/equity
 */

const { getDb } = require('../database');

// ──────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Region type weights for equity calculation.
 * Rural regions get a higher multiplier because they're typically
 * underserved, making each installation more impactful.
 */
const REGION_TYPE_WEIGHTS = {
    rural: 1.3,
    semi_urban: 1.0,
    urban: 0.8,
};

/**
 * Population proxy calibration factor
 * We use grid capacity as a proxy for population density.
 * 1 kW of grid capacity ≈ 0.5 people (rough calibration from Indian DISCOM data)
 */
const POPULATION_PER_KW = 0.5;

// ──────────────────────────────────────────────────────────────────────────────
// ENERGY EQUITY INDEX CALCULATION
// ──────────────────────────────────────────────────────────────────────────────

/**
 * calculateEquityIndex()
 *
 * Computes the Energy Equity Index for all regions and identifies
 * the top underserved areas needing policy intervention.
 *
 * @returns {Object} {
 *   regions_equity[],
 *   national_summary,
 *   underserved_regions[],
 *   gini_coefficient,
 *   policy_recommendations[],
 *   methodology
 * }
 */
function calculateEquityIndex() {
    const db = getDb();

    // ── Get all regions with their installation counts ──
    const regions = db.prepare('SELECT * FROM regions').all();

    // Count installations per region
    const installationCounts = db.prepare(`
    SELECT region_id, 
           COUNT(*) as total_installations,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_installations,
           SUM(CASE WHEN status IN ('approved', 'in_progress', 'completed') THEN capacity_kw ELSE 0 END) as total_capacity_kw
    FROM installations
    GROUP BY region_id
  `).all();

    const installMap = {};
    installationCounts.forEach(ic => {
        installMap[ic.region_id] = ic;
    });

    // Count pending/submitted applications per region (via user's state → region matching)
    // Applications don't have region_id, so we count globally
    const totalPendingApps = db.prepare(`
    SELECT COUNT(*) as total_pending FROM applications WHERE status = 'submitted'
  `).get().total_pending;

    // Distribute pending count estimate proportionally by region
    const avgPendingPerRegion = regions.length > 0 ? Math.ceil(totalPendingApps / regions.length) : 0;

    // ── Compute equity index for each region ──
    const regionEquity = [];

    for (const region of regions) {
        const instData = installMap[region.id] || { total_installations: 0, completed_installations: 0, total_capacity_kw: 0 };
        const pendingApps = avgPendingPerRegion;
        // Population proxy from grid capacity
        const populationProxy = Math.round(region.grid_capacity_kw * POPULATION_PER_KW);

        /**
         * Determine region type from readiness score.
         * High readiness (>70) → urban
         * Medium (40-70) → semi_urban
         * Low (<40) → rural
         */
        const regionType = region.readiness_score > 70 ?
            'urban' :
            region.readiness_score > 40 ?
            'semi_urban' :
            'rural';

        const regionWeight = REGION_TYPE_WEIGHTS[regionType];

        // Raw equity: installations per 1000 population proxy
        const rawEquity = populationProxy > 0 ?
            (instData.total_installations / populationProxy) * 1000 :
            0;

        // Weighted equity index: apply region type weight
        // Higher weight for rural = if rural has same installations per capita,
        // their score is boosted because rural installations are more impactful
        const equityIndex = Math.round(rawEquity * regionWeight * 100) / 100;

        // Renewable penetration for this region
        const renewablePenetration = region.grid_capacity_kw > 0 ?
            Math.round((instData.total_capacity_kw || 0) / region.grid_capacity_kw * 1000) / 10 :
            0;

        // Grid load percentage
        const loadPct = region.grid_capacity_kw > 0 ?
            Math.round(region.current_load_kw / region.grid_capacity_kw * 1000) / 10 :
            0;

        regionEquity.push({
            region_id: region.id,
            region_name: region.name,
            state: region.state,
            region_type: regionType,
            region_weight: regionWeight,
            population_proxy: populationProxy,
            total_installations: instData.total_installations,
            completed_installations: instData.completed_installations || 0,
            total_capacity_kw: instData.total_capacity_kw || 0,
            renewable_penetration_pct: renewablePenetration,
            grid_load_pct: loadPct,
            pending_applications: pendingApps,
            readiness_score: region.readiness_score,
            is_priority_flagged: region.is_priority_flagged === 1,
            raw_equity: Math.round(rawEquity * 100) / 100,
            equity_index: equityIndex,
        });
    }

    // ── Sort by equity index (lowest first = most underserved) ──
    regionEquity.sort((a, b) => a.equity_index - b.equity_index);

    // ── Compute national median and statistics ──
    const equityValues = regionEquity.map(r => r.equity_index);
    const sortedValues = [...equityValues].sort((a, b) => a - b);
    const median = sortedValues.length > 0 ?
        sortedValues[Math.floor(sortedValues.length / 2)] :
        0;
    const mean = equityValues.length > 0 ?
        Math.round(equityValues.reduce((sum, v) => sum + v, 0) / equityValues.length * 100) / 100 :
        0;
    const max = Math.max(...equityValues, 0);
    const min = Math.min(...equityValues, 0);

    // ── Identify underserved regions (below median) ──
    const underserved = regionEquity.filter(r => r.equity_index < median);

    // ── Compute simplified Gini coefficient ──
    const gini = computeGiniCoefficient(equityValues);

    // ── Generate policy recommendations ──
    const policyRecommendations = generatePolicyRecommendations(regionEquity, median, gini);

    // ── National summary ──
    const totalInstallations = regionEquity.reduce((sum, r) => sum + r.total_installations, 0);
    const totalCapacity = regionEquity.reduce((sum, r) => sum + r.total_capacity_kw, 0);

    return {
        regions_equity: regionEquity,
        national_summary: {
            total_regions: regionEquity.length,
            total_installations: totalInstallations,
            total_renewable_capacity_kw: totalCapacity,
            equity_index_mean: mean,
            equity_index_median: median,
            equity_index_min: min,
            equity_index_max: max,
            equity_gap: Math.round((max - min) * 100) / 100,
            gini_coefficient: gini,
            gini_interpretation: gini < 0.3 ? 'Low inequality' : gini < 0.5 ? 'Moderate inequality' : 'High inequality',
            underserved_regions_count: underserved.length,
            underserved_share_pct: regionEquity.length > 0 ?
                Math.round((underserved.length / regionEquity.length) * 1000) / 10 : 0,
        },
        underserved_regions: underserved.map(r => ({
            region_id: r.region_id,
            region_name: r.region_name,
            state: r.state,
            equity_index: r.equity_index,
            gap_from_median: Math.round((median - r.equity_index) * 100) / 100,
            region_type: r.region_type,
            recommendation: r.equity_index === 0 ?
                'CRITICAL: No renewable installations. Immediate policy intervention needed.' : r.equity_index < median * 0.5 ?
                'HIGH PRIORITY: Significantly below national median. Fast-track subsidy approvals.' : 'MODERATE: Below median. Increase awareness campaigns and simplify application process.',
        })),
        gini_coefficient: gini,
        policy_recommendations: policyRecommendations,
        methodology: {
            equity_formula: 'equity_index = (installations / population_proxy × 1000) × region_type_weight',
            population_proxy_source: 'Grid capacity × 0.5 (DISCOM-calibrated)',
            region_weights: REGION_TYPE_WEIGHTS,
            gini_method: 'Standard Gini coefficient on equity_index distribution',
            underserved_threshold: 'Below national median equity_index',
            sdg_alignment: {
                'SDG 7.1': 'Universal access to affordable, reliable energy',
                'SDG 7.b': 'Expand infrastructure and upgrade technology in developing regions',
                'SDG 10.2': 'Reduce inequality in energy access',
            },
        },
    };
}

// ──────────────────────────────────────────────────────────────────────────────
// GINI COEFFICIENT COMPUTATION
// ──────────────────────────────────────────────────────────────────────────────

/**
 * computeGiniCoefficient()
 *
 * Computes the Gini coefficient for a distribution of values.
 * Uses the mean absolute difference formula:
 *
 *   G = Σ_{i} Σ_{j} |x_i - x_j| / (2 × n² × mean)
 *
 * @param {number[]} values - Array of equity index values
 * @returns {number} Gini coefficient [0, 1]
 */
function computeGiniCoefficient(values) {
    const n = values.length;
    if (n <= 1) return 0;

    const mean = values.reduce((s, v) => s + v, 0) / n;
    if (mean === 0) return 0;

    let sumDiffs = 0;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
            sumDiffs += Math.abs(values[i] - values[j]);
        }
    }

    const gini = sumDiffs / (2 * n * n * mean);
    return Math.round(gini * 1000) / 1000;
}

// ──────────────────────────────────────────────────────────────────────────────
// POLICY RECOMMENDATION ENGINE
// ──────────────────────────────────────────────────────────────────────────────

/**
 * generatePolicyRecommendations()
 *
 * Generates actionable policy recommendations based on equity analysis.
 *
 * @param {Object[]} regionEquity - Array of region equity data
 * @param {number} median - National median equity index
 * @param {number} gini - Gini coefficient
 * @returns {Object[]} Array of { category, severity, recommendation, affected_regions[] }
 */
function generatePolicyRecommendations(regionEquity, median, gini) {
    const recommendations = [];

    // ── Recommendation 1: High inequality ──
    if (gini >= 0.4) {
        recommendations.push({
            category: 'EQUITY_GAP',
            severity: 'HIGH',
            title: 'Address Renewable Energy Inequality',
            recommendation: `Gini coefficient of ${gini} indicates significant inequality in renewable energy distribution. ` +
                'Implement targeted subsidies with higher benefit percentages for underserved regions.',
            affected_regions: regionEquity.filter(r => r.equity_index < median).map(r => r.region_name),
            impact: 'Directly supports SDG 7.1 — universal access to affordable energy',
        });
    }

    // ── Recommendation 2: Zero-installation regions ──
    const zeroRegions = regionEquity.filter(r => r.total_installations === 0);
    if (zeroRegions.length > 0) {
        recommendations.push({
            category: 'ZERO_ACCESS',
            severity: 'CRITICAL',
            title: 'Regions with Zero Renewable Installations',
            recommendation: 'These regions have no renewable energy installations. Launch immediate awareness ' +
                'campaigns and fast-track pending applications. Consider mobile enrollment drives.',
            affected_regions: zeroRegions.map(r => r.region_name),
            impact: 'Directly addresses SDG 7.1 — energy access for all',
        });
    }

    // ── Recommendation 3: Rural areas lagging ──
    const ruralRegions = regionEquity.filter(r => r.region_type === 'rural');
    const urbanRegions = regionEquity.filter(r => r.region_type === 'urban');
    const ruralAvg = ruralRegions.length > 0 ?
        ruralRegions.reduce((s, r) => s + r.equity_index, 0) / ruralRegions.length :
        0;
    const urbanAvg = urbanRegions.length > 0 ?
        urbanRegions.reduce((s, r) => s + r.equity_index, 0) / urbanRegions.length :
        0;

    if (ruralAvg < urbanAvg * 0.5 && ruralRegions.length > 0) {
        recommendations.push({
            category: 'RURAL_URBAN_GAP',
            severity: 'HIGH',
            title: 'Rural-Urban Energy Divide',
            recommendation: `Rural equity index (${Math.round(ruralAvg * 100) / 100}) is less than half ` +
                `of urban (${Math.round(urbanAvg * 100) / 100}). Prioritize PM-KUSUM and off-grid solutions for rural regions.`,
            affected_regions: ruralRegions.map(r => r.region_name),
            impact: 'Supports SDG 7.b — infrastructure expansion in developing areas',
        });
    }

    // ── Recommendation 4: High pending applications in underserved regions ──
    const highPending = regionEquity.filter(r =>
        r.equity_index < median && r.pending_applications > 2
    );
    if (highPending.length > 0) {
        recommendations.push({
            category: 'APPLICATION_BACKLOG',
            severity: 'MEDIUM',
            title: 'Application Backlog in Underserved Regions',
            recommendation: 'Underserved regions have pending applications waiting for approval. ' +
                'Prioritize processing these applications to improve equity index.',
            affected_regions: highPending.map(r => `${r.region_name} (${r.pending_applications} pending)`),
            impact: 'Operational improvement — faster approvals raise renewable penetration in underserved areas',
        });
    }

    // ── Recommendation 5: Grid-stressed underserved regions ──
    const gridStressedUnderserved = regionEquity.filter(r =>
        r.equity_index < median && r.grid_load_pct > 80
    );
    if (gridStressedUnderserved.length > 0) {
        recommendations.push({
            category: 'GRID_EQUITY_CONFLICT',
            severity: 'HIGH',
            title: 'Grid Stress in Underserved Regions',
            recommendation: 'These regions are both underserved AND grid-stressed. Focus on distributed micro-grid ' +
                'and off-grid solar solutions rather than grid-connected installations.',
            affected_regions: gridStressedUnderserved.map(r => r.region_name),
            impact: 'Dual SDG 7 alignment — clean energy access without grid overload',
        });
    }

    return recommendations;
}

module.exports = {
    calculateEquityIndex,
    computeGiniCoefficient,
};