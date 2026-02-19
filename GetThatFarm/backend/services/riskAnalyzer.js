/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * services/riskAnalyzer.js — Admin Recommended Actions & Risk Analysis Engine
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * PURPOSE:
 *   Aggregates risk signals from grid, subsidies, equity, and applications
 *   to produce a PRIORITIZED list of recommended admin actions. This transforms
 *   the admin dashboard from a passive data viewer into an active decision
 *   support system.
 *
 * RISK SIGNAL SOURCES:
 *   1. Grid stress (>80% load → recommend deferring installations)
 *   2. Subsidy utilization (>90% → recommend budget reallocation)
 *   3. Equity index (underserved regions → recommend awareness campaigns)
 *   4. Application backlog (pending >7 days → recommend expedited processing)
 *   5. Installation pipeline (stalled projects → recommend intervention)
 *   6. Renewable penetration (low % → recommend policy incentives)
 *
 * OUTPUT:
 *   Array of structured recommendations, each with:
 *     { category, severity, title, recommendation, data_context, affected_entities[] }
 *
 *   Severity levels: CRITICAL > HIGH > MEDIUM > LOW > INFORMATIONAL
 *   Sorted by severity (CRITICAL first), then by affected entity count.
 *
 * SDG 7 ALIGNMENT:
 *   Proactive risk management ensures:
 *   - Grid stability during renewable energy transition (SDG 7.1)
 *   - Continuous subsidy availability for citizens (SDG 7.2)
 *   - Equitable distribution of clean energy benefits (SDG 7.b)
 *
 * @module services/riskAnalyzer
 */

const { getDb } = require('../database');
const { predictGridStress, forecastSubsidyExhaustion } = require('./forecast');
const { calculateEquityIndex } = require('./equity');

// ──────────────────────────────────────────────────────────────────────────────
// SEVERITY ORDERING
// ──────────────────────────────────────────────────────────────────────────────

const SEVERITY_ORDER = {
    CRITICAL: 5,
    HIGH: 4,
    MEDIUM: 3,
    LOW: 2,
    INFORMATIONAL: 1,
};

// ──────────────────────────────────────────────────────────────────────────────
// MAIN RECOMMENDED ACTIONS ENGINE
// ──────────────────────────────────────────────────────────────────────────────

/**
 * generateRecommendedActions()
 *
 * The main entry point. Runs all risk analyzers in parallel and
 * produces a unified, prioritized list of recommended actions.
 *
 * @returns {Object} {
 *   recommended_actions[],
 *   risk_score_overall,
 *   summary,
 *   action_count_by_severity,
 *   generated_at
 * }
 */
function generateRecommendedActions() {
    const actions = [];

    // Run each analyzer and collect actions
    actions.push(...analyzeGridRisks());
    actions.push(...analyzeSubsidyRisks());
    actions.push(...analyzeEquityGaps());
    actions.push(...analyzeApplicationBacklog());
    actions.push(...analyzeInstallationPipeline());
    actions.push(...analyzeRenewablePenetration());

    // Sort by severity (CRITICAL first), then by affected count
    actions.sort((a, b) => {
        const severityDiff = (SEVERITY_ORDER[b.severity] || 0) - (SEVERITY_ORDER[a.severity] || 0);
        if (severityDiff !== 0) return severityDiff;
        return (b.affected_count || 0) - (a.affected_count || 0);
    });

    // Compute overall risk score (0-100)
    // Weighted sum of severity counts
    const severityCounts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFORMATIONAL: 0 };
    actions.forEach(a => severityCounts[a.severity]++);

    const overallRisk = Math.min(100, Math.round(
        severityCounts.CRITICAL * 25 +
        severityCounts.HIGH * 15 +
        severityCounts.MEDIUM * 8 +
        severityCounts.LOW * 3 +
        severityCounts.INFORMATIONAL * 1
    ));

    const riskLabel = overallRisk >= 75 ? 'CRITICAL' :
        overallRisk >= 50 ? 'HIGH' :
        overallRisk >= 25 ? 'MODERATE' :
        'LOW';

    return {
        recommended_actions: actions,
        risk_score_overall: overallRisk,
        risk_label: riskLabel,
        summary: {
            total_actions: actions.length,
            critical: severityCounts.CRITICAL,
            high: severityCounts.HIGH,
            medium: severityCounts.MEDIUM,
            low: severityCounts.LOW,
            informational: severityCounts.INFORMATIONAL,
        },
        action_count_by_severity: severityCounts,
        generated_at: new Date().toISOString(),
        methodology: {
            risk_sources: [
                'Grid stress analysis (6h prediction)',
                'Subsidy utilization forecast',
                'Energy equity index',
                'Application backlog analysis',
                'Installation pipeline analysis',
                'Renewable penetration assessment',
            ],
            scoring: 'overall_risk = CRITICAL×25 + HIGH×15 + MEDIUM×8 + LOW×3 + INFO×1 (capped at 100)',
            sdg_alignment: 'All recommendations aligned with SDG 7 targets for clean, accessible energy',
        },
    };
}

// ──────────────────────────────────────────────────────────────────────────────
// INDIVIDUAL RISK ANALYZERS
// ──────────────────────────────────────────────────────────────────────────────

/**
 * analyzeGridRisks()
 * Checks grid stress predictions and generates actions for high-risk regions
 */
function analyzeGridRisks() {
    const actions = [];

    try {
        const gridData = predictGridStress();

        for (const pred of gridData.predictions) {
            if (pred.error) continue;

            if (pred.aggregate_risk_level === 'CRITICAL') {
                actions.push({
                    category: 'GRID_STRESS',
                    severity: 'CRITICAL',
                    title: `Grid Overload Risk: ${pred.region_name}`,
                    recommendation: `${pred.region_name} is predicted to reach ${pred.peak_predicted_load_pct}% load ` +
                        `at ${pred.peak_predicted_hour}. Immediately defer new installation approvals and ` +
                        'activate demand response protocols. Consider load shedding schedule.',
                    data_context: {
                        current_load_pct: pred.current_load_pct,
                        peak_predicted_pct: pred.peak_predicted_load_pct,
                        peak_hour: pred.peak_predicted_hour,
                        trend: pred.trend_kw_per_hour > 0 ? 'INCREASING' : 'STABLE',
                    },
                    affected_entities: [pred.region_id],
                    affected_count: 1,
                });
            } else if (pred.aggregate_risk_level === 'HIGH') {
                actions.push({
                    category: 'GRID_STRESS',
                    severity: 'HIGH',
                    title: `Grid Stress Warning: ${pred.region_name}`,
                    recommendation: `${pred.region_name} predicted to reach ${pred.peak_predicted_load_pct}% load. ` +
                        'Schedule new installations during off-peak hours only. Monitor closely.',
                    data_context: {
                        current_load_pct: pred.current_load_pct,
                        peak_predicted_pct: pred.peak_predicted_load_pct,
                        peak_hour: pred.peak_predicted_hour,
                    },
                    affected_entities: [pred.region_id],
                    affected_count: 1,
                });
            }
        }
    } catch (err) {
        actions.push({
            category: 'SYSTEM',
            severity: 'LOW',
            title: 'Grid Analysis Unavailable',
            recommendation: 'Grid stress prediction module returned an error. Check grid_readings data.',
            data_context: { error: err.message },
            affected_entities: [],
            affected_count: 0,
        });
    }

    return actions;
}

/**
 * analyzeSubsidyRisks()
 * Checks subsidy budget forecasts and generates actions for at-risk schemes
 */
function analyzeSubsidyRisks() {
    const actions = [];

    try {
        const subsidyData = forecastSubsidyExhaustion();

        for (const forecast of subsidyData.forecasts) {
            if (forecast.risk_level === 'CRITICAL') {
                actions.push({
                    category: 'SUBSIDY_BUDGET',
                    severity: 'CRITICAL',
                    title: `Budget Exhaustion: ${forecast.scheme_name}`,
                    recommendation: `${forecast.scheme_name} has only ₹${(forecast.budget_remaining / 100000).toFixed(1)}L ` +
                        `remaining (${forecast.utilization_pct}% used). At current burn rate of ` +
                        `₹${(forecast.avg_daily_burn_rate / 1000).toFixed(0)}K/day, budget exhausts in ` +
                        `${forecast.days_to_exhaustion} days. Request supplementary budget allocation NOW.`,
                    data_context: {
                        budget_allocated: forecast.budget_allocated,
                        budget_remaining: forecast.budget_remaining,
                        utilization_pct: forecast.utilization_pct,
                        daily_burn_rate: forecast.avg_daily_burn_rate,
                        days_to_exhaustion: forecast.days_to_exhaustion,
                    },
                    affected_entities: [forecast.scheme_id],
                    affected_count: forecast.approved_applications,
                });
            } else if (forecast.risk_level === 'NEARING_EXHAUSTION') {
                actions.push({
                    category: 'SUBSIDY_BUDGET',
                    severity: 'HIGH',
                    title: `Budget Warning: ${forecast.scheme_name}`,
                    recommendation: `${forecast.scheme_name} projected to exhaust within ` +
                        `${forecast.days_to_exhaustion} days (${forecast.utilization_pct}% used). ` +
                        'Begin budget augmentation planning.',
                    data_context: {
                        utilization_pct: forecast.utilization_pct,
                        days_to_exhaustion: forecast.days_to_exhaustion,
                        projected_exhaustion: forecast.projected_exhaustion_date,
                    },
                    affected_entities: [forecast.scheme_id],
                    affected_count: forecast.approved_applications,
                });
            }
        }
    } catch (err) {
        // Silently handle — subsidy analysis is non-critical
    }

    return actions;
}

/**
 * analyzeEquityGaps()
 * Identifies underserved regions and generates policy intervention actions
 */
function analyzeEquityGaps() {
    const actions = [];

    try {
        const equityData = calculateEquityIndex();

        // Overall equity alert
        if (equityData.gini_coefficient >= 0.5) {
            actions.push({
                category: 'EQUITY',
                severity: 'HIGH',
                title: 'High Energy Inequality Detected',
                recommendation: `Energy Gini coefficient is ${equityData.gini_coefficient} (high inequality). ` +
                    `${equityData.national_summary.underserved_regions_count} of ${equityData.national_summary.total_regions} ` +
                    'regions are underserved. Implement differentiated subsidy rates for underserved regions.',
                data_context: {
                    gini_coefficient: equityData.gini_coefficient,
                    underserved_count: equityData.national_summary.underserved_regions_count,
                    equity_gap: equityData.national_summary.equity_gap,
                },
                affected_entities: equityData.underserved_regions.map(r => r.region_id),
                affected_count: equityData.underserved_regions.length,
            });
        } else if (equityData.gini_coefficient >= 0.3) {
            actions.push({
                category: 'EQUITY',
                severity: 'MEDIUM',
                title: 'Moderate Energy Inequality',
                recommendation: `Energy Gini coefficient is ${equityData.gini_coefficient}. ` +
                    'Consider targeted awareness campaigns in underserved regions.',
                data_context: {
                    gini_coefficient: equityData.gini_coefficient,
                    underserved_count: equityData.national_summary.underserved_regions_count,
                },
                affected_entities: equityData.underserved_regions.map(r => r.region_id),
                affected_count: equityData.underserved_regions.length,
            });
        }

        // Zero-installation regions are always critical
        const zeroRegions = equityData.regions_equity.filter(r => r.total_installations === 0);
        if (zeroRegions.length > 0) {
            actions.push({
                category: 'EQUITY',
                severity: 'CRITICAL',
                title: `${zeroRegions.length} Region(s) with Zero Renewable Installations`,
                recommendation: 'These regions have absolutely no renewable energy infrastructure. ' +
                    'Launch immediate mobile enrollment drives and fast-track any pending applications: ' +
                    zeroRegions.map(r => r.region_name).join(', '),
                data_context: {
                    zero_regions: zeroRegions.map(r => ({ id: r.region_id, name: r.region_name, state: r.state })),
                },
                affected_entities: zeroRegions.map(r => r.region_id),
                affected_count: zeroRegions.length,
            });
        }
    } catch (err) {
        // Silently handle
    }

    return actions;
}

/**
 * analyzeApplicationBacklog()
 * Checks for stale pending applications and generates processing alerts
 */
function analyzeApplicationBacklog() {
    const actions = [];
    const db = getDb();

    try {
        // Find pending applications older than 7 days
        const staleApps = db.prepare(`
      SELECT a.*, u.name as applicant_name
      FROM applications a
      LEFT JOIN users u ON a.user_id = u.id
      WHERE a.status = 'submitted'
        AND a.submitted_at <= datetime('now', '-7 days')
    `).all();

        if (staleApps.length > 5) {
            actions.push({
                category: 'APPLICATION_BACKLOG',
                severity: 'HIGH',
                title: `${staleApps.length} Applications Pending Over 7 Days`,
                recommendation: `${staleApps.length} applications have been pending for more than 7 days. ` +
                    'This delays renewable energy adoption and impacts citizen satisfaction. ' +
                    'Expedite review process or delegate to regional officers.',
                data_context: {
                    total_stale: staleApps.length,
                    by_state: groupBy(staleApps, 'state'),
                },
                affected_entities: staleApps.map(a => a.id),
                affected_count: staleApps.length,
            });
        } else if (staleApps.length > 0) {
            actions.push({
                category: 'APPLICATION_BACKLOG',
                severity: 'MEDIUM',
                title: `${staleApps.length} Stale Application(s)`,
                recommendation: 'Some applications have been pending for over 7 days. Review and process.',
                data_context: {
                    total_stale: staleApps.length,
                    application_ids: staleApps.map(a => a.id),
                },
                affected_entities: staleApps.map(a => a.id),
                affected_count: staleApps.length,
            });
        }

        // Total pending count for informational alert
        const totalPending = db.prepare("SELECT COUNT(*) as count FROM applications WHERE status = 'submitted'").get();
        if (totalPending.count > 10) {
            actions.push({
                category: 'APPLICATION_BACKLOG',
                severity: 'MEDIUM',
                title: 'High Pending Application Volume',
                recommendation: `${totalPending.count} applications are currently pending. ` +
                    'Consider batch processing or additional review capacity.',
                data_context: { total_pending: totalPending.count },
                affected_entities: [],
                affected_count: totalPending.count,
            });
        }
    } catch (err) {
        // Silently handle
    }

    return actions;
}

/**
 * analyzeInstallationPipeline()
 * Checks for stalled installations and generates intervention alerts
 */
function analyzeInstallationPipeline() {
    const actions = [];
    const db = getDb();

    try {
        // Installations in 'approved' status but not started (no 'in_progress' transition)
        const stalledInstallations = db.prepare(`
      SELECT i.*, r.name as region_name
      FROM installations i
      LEFT JOIN regions r ON i.region_id = r.id
      WHERE i.status = 'approved'
        AND i.created_at <= datetime('now', '-14 days')
    `).all();

        if (stalledInstallations.length > 0) {
            actions.push({
                category: 'INSTALLATION_PIPELINE',
                severity: 'MEDIUM',
                title: `${stalledInstallations.length} Approved Installation(s) Not Started`,
                recommendation: 'These installations were approved over 14 days ago but haven\'t progressed ' +
                    'to in_progress status. Contact vendors and installation teams to begin work.',
                data_context: {
                    stalled_count: stalledInstallations.length,
                    installations: stalledInstallations.map(i => ({
                        id: i.id,
                        region: i.region_name,
                        capacity_kw: i.capacity_kw,
                    })),
                },
                affected_entities: stalledInstallations.map(i => i.id),
                affected_count: stalledInstallations.length,
            });
        }

        // In-progress installations (could be stalled too)
        const inProgress = db.prepare(`
      SELECT i.*, r.name as region_name
      FROM installations i
      LEFT JOIN regions r ON i.region_id = r.id
      WHERE i.status = 'in_progress'
        AND i.created_at <= datetime('now', '-30 days')
    `).all();

        if (inProgress.length > 0) {
            actions.push({
                category: 'INSTALLATION_PIPELINE',
                severity: 'LOW',
                title: `${inProgress.length} Installation(s) In Progress Over 30 Days`,
                recommendation: 'These installations have been in_progress for over 30 days. ' +
                    'Typical installation completes in 2-3 weeks. Check for site issues or vendor delays.',
                data_context: {
                    count: inProgress.length,
                    installations: inProgress.map(i => ({ id: i.id, region: i.region_name })),
                },
                affected_entities: inProgress.map(i => i.id),
                affected_count: inProgress.length,
            });
        }
    } catch (err) {
        // Silently handle
    }

    return actions;
}

/**
 * analyzeRenewablePenetration()
 * Assesses overall renewable penetration and generates strategic advice
 */
function analyzeRenewablePenetration() {
    const actions = [];
    const db = getDb();

    try {
        const regions = db.prepare('SELECT * FROM regions').all();

        // Calculate national renewable penetration
        const totalCapacity = regions.reduce((s, r) => s + r.grid_capacity_kw, 0);
        const totalRenewable = db.prepare(`
      SELECT COALESCE(SUM(capacity_kw), 0) as total
      FROM installations
      WHERE status IN ('approved', 'in_progress', 'completed')
    `).get().total;

        const nationalPenetration = totalCapacity > 0 ?
            Math.round((totalRenewable / totalCapacity) * 1000) / 10 :
            0;

        // India's target: 50% renewable by 2030 (per INDC commitments)
        if (nationalPenetration < 10) {
            actions.push({
                category: 'RENEWABLE_PENETRATION',
                severity: 'HIGH',
                title: `Low Renewable Penetration: ${nationalPenetration}%`,
                recommendation: `Current renewable penetration is only ${nationalPenetration}% against ` +
                    'India\'s 50% by 2030 target. Accelerate subsidy approvals and simplify application process.',
                data_context: {
                    current_penetration_pct: nationalPenetration,
                    target_pct: 50,
                    gap_pct: 50 - nationalPenetration,
                    total_renewable_kw: totalRenewable,
                    total_grid_capacity_kw: totalCapacity,
                },
                affected_entities: regions.map(r => r.id),
                affected_count: regions.length,
            });
        } else if (nationalPenetration < 30) {
            actions.push({
                category: 'RENEWABLE_PENETRATION',
                severity: 'MEDIUM',
                title: `Renewable Penetration Below Target: ${nationalPenetration}%`,
                recommendation: `Penetration at ${nationalPenetration}% — below the 50% target. ` +
                    'Focus on high-potential regions with available grid headroom.',
                data_context: {
                    current_penetration_pct: nationalPenetration,
                    target_pct: 50,
                },
                affected_entities: [],
                affected_count: 0,
            });
        } else {
            actions.push({
                category: 'RENEWABLE_PENETRATION',
                severity: 'INFORMATIONAL',
                title: `Renewable Penetration: ${nationalPenetration}%`,
                recommendation: 'Good progress toward 50% target. Continue current trajectory.',
                data_context: { current_penetration_pct: nationalPenetration },
                affected_entities: [],
                affected_count: 0,
            });
        }

        // Regions with very low penetration
        const lowPenRegions = [];
        for (const r of regions) {
            const regnRenew = db.prepare(`
        SELECT COALESCE(SUM(capacity_kw), 0) as total
        FROM installations
        WHERE region_id = ? AND status IN ('approved', 'in_progress', 'completed')
      `).get(r.id).total;

            const pen = r.grid_capacity_kw > 0 ? (regnRenew / r.grid_capacity_kw) * 100 : 0;
            if (pen < 5) lowPenRegions.push({ id: r.id, name: r.name, penetration: Math.round(pen * 10) / 10 });
        }

        if (lowPenRegions.length > 0) {
            actions.push({
                category: 'RENEWABLE_PENETRATION',
                severity: 'MEDIUM',
                title: `${lowPenRegions.length} Region(s) Below 5% Renewable Penetration`,
                recommendation: 'These regions are significantly behind the national average. ' +
                    'Consider region-specific incentive programs.',
                data_context: {
                    regions: lowPenRegions,
                },
                affected_entities: lowPenRegions.map(r => r.id),
                affected_count: lowPenRegions.length,
            });
        }
    } catch (err) {
        // Silently handle
    }

    return actions;
}

// ──────────────────────────────────────────────────────────────────────────────
// UTILITY
// ──────────────────────────────────────────────────────────────────────────────

/**
 * groupBy() — Groups array items by a key field
 * @param {Object[]} arr
 * @param {string} key
 * @returns {Object} { key_value: count }
 */
function groupBy(arr, key) {
    return arr.reduce((acc, item) => {
        const val = item[key] || 'Unknown';
        acc[val] = (acc[val] || 0) + 1;
        return acc;
    }, {});
}

module.exports = {
    generateRecommendedActions,
};