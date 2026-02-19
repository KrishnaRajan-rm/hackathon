/**
 * routes/admin.js — Admin Dashboard & Alerts
 *
 * GET /api/admin/dashboard  — all KPIs in one call
 * GET /api/admin/alerts     — active warnings (grid stress, budget overuse, stale apps)
 */

const express = require('express');
const router = express.Router();
const { getDb } = require('../database');
const { predictGridStress, forecastSubsidyExhaustion } = require('../services/forecast');
const { calculateEquityIndex } = require('../services/equity');
const { generateRecommendedActions } = require('../services/riskAnalyzer');

/**
 * GET /api/admin/dashboard
 *
 * Returns a comprehensive KPI snapshot:
 *   - total_installations_this_month
 *   - active_subsidies_count
 *   - total_subsidy_allocated / used
 *   - grid_stress_index (average load %)
 *   - renewable_penetration_percent
 *   - priority_regions_count
 *   - pending_approvals (applications in 'submitted' status)
 *   - recent_activity (last 10 installation + application events)
 */
router.get('/dashboard', (req, res) => {
    const db = getDb();

    // --- Installations this month ---
    // We consider created_at in the current calendar month
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const installationsThisMonth = db.prepare(
        `SELECT COUNT(*) AS cnt FROM installations WHERE created_at >= ?`
    ).get(monthStart).cnt;

    // --- Active subsidy schemes ---
    const activeSubsidies = db.prepare(
        `SELECT COUNT(*) AS cnt FROM subsidy_schemes WHERE status = 'active'`
    ).get().cnt;

    // --- Total budget allocated & used ---
    const budgetRow = db.prepare(
        `SELECT COALESCE(SUM(budget_allocated),0) AS allocated, COALESCE(SUM(budget_used),0) AS used
     FROM subsidy_schemes`
    ).get();

    // --- Grid stress index (avg load %) ---
    const stressRow = db.prepare(`
    SELECT ROUND(AVG(current_load_kw * 100.0 / grid_capacity_kw), 1) AS stress
    FROM regions WHERE grid_capacity_kw > 0
  `).get();

    // --- Renewable penetration ---
    // Formula: (completed_installations × avg_5kW × 8760hrs × 0.2 CF) / (total_grid_capacity × 8760) × 100
    const completedCount = db.prepare(
        `SELECT COUNT(*) AS cnt FROM installations WHERE status = 'completed'`
    ).get().cnt;
    const totalGridCapacity = db.prepare(
        `SELECT COALESCE(SUM(grid_capacity_kw), 1) AS total FROM regions`
    ).get().total;
    const renewableEnergy = completedCount * 5 * 8760 * 0.2; // kWh
    const gridEnergy = totalGridCapacity * 8760; // kWh
    const renewablePenetration = Math.round((renewableEnergy / gridEnergy) * 1000) / 10;

    // --- Priority regions ---
    const priorityRegions = db.prepare(
        `SELECT COUNT(*) AS cnt FROM regions WHERE is_priority_flagged = 1`
    ).get().cnt;

    // --- Pending approvals (applications in 'submitted' status) ---
    const pendingApprovals = db.prepare(
        `SELECT COUNT(*) AS cnt FROM applications WHERE status = 'submitted'`
    ).get().cnt;

    // --- Recent activity: last 10 events (installations + applications, merged) ---
    const recentInstallations = db.prepare(`
    SELECT id, applicant_name AS title, status, 'installation' AS type, created_at AS event_time
    FROM installations ORDER BY created_at DESC LIMIT 10
  `).all();

    const recentApplications = db.prepare(`
    SELECT a.id, u.name AS title, a.status, 'application' AS type, a.submitted_at AS event_time
    FROM applications a
    LEFT JOIN users u ON a.user_id = u.id
    ORDER BY a.submitted_at DESC LIMIT 10
  `).all();

    const recentActivity = [...recentInstallations, ...recentApplications]
        .sort((a, b) => (b.event_time || '').localeCompare(a.event_time || ''))
        .slice(0, 10);

    return res.json({
        total_installations_this_month: installationsThisMonth,
        active_subsidies_count: activeSubsidies,
        total_subsidy_allocated: budgetRow.allocated,
        total_subsidy_used: budgetRow.used,
        grid_stress_index: stressRow.stress || 0,
        renewable_penetration_percent: renewablePenetration,
        priority_regions_count: priorityRegions,
        pending_approvals: pendingApprovals,
        recent_activity: recentActivity,

        // ══════════════════════════════════════════════════════════════════════
        // ENHANCED AI-DRIVEN KPIs (Phase 2 Intelligence Layer)
        // ══════════════════════════════════════════════════════════════════════
        ...(() => {
            try {
                // Forecasted renewable penetration (12-month projection)
                // Assume current monthly installation rate continues
                const monthlyRate = installationsThisMonth || 1;
                const projectedNewInstallations12m = monthlyRate * 12;
                const projectedRenewableEnergy = (completedCount + projectedNewInstallations12m) * 5 * 8760 * 0.2;
                const forecastedPenetration12m = Math.round((projectedRenewableEnergy / gridEnergy) * 1000) / 10;

                // Grid overload probability: % of regions predicted CRITICAL in next 6h
                const gridPrediction = predictGridStress();
                const criticalRegions = gridPrediction.predictions.filter(p => p.aggregate_risk_level === 'CRITICAL').length;
                const totalPredicted = gridPrediction.predictions.length;
                const gridOverloadProbability = totalPredicted > 0 ?
                    Math.round((criticalRegions / totalPredicted) * 1000) / 10 :
                    0;

                // Subsidy exhaustion projections
                const subsidyForecast = forecastSubsidyExhaustion();
                const projectedExhaustionDates = subsidyForecast.forecasts.map(f => ({
                    scheme: f.scheme_name,
                    days_remaining: f.days_to_exhaustion,
                    risk_level: f.risk_level,
                }));

                // Equity gap score
                const equityData = calculateEquityIndex();
                const equityGapScore = equityData.national_summary.gini_coefficient;

                return {
                    forecasted_renewable_penetration_12m: forecastedPenetration12m,
                    grid_overload_probability_6h: gridOverloadProbability,
                    grid_critical_regions_count: criticalRegions,
                    projected_subsidy_exhaustion: projectedExhaustionDates,
                    equity_gap_score: equityGapScore,
                    equity_gap_interpretation: equityData.national_summary.gini_interpretation,
                    underserved_regions_count: equityData.national_summary.underserved_regions_count,
                };
            } catch (err) {
                return {
                    forecasted_renewable_penetration_12m: null,
                    grid_overload_probability_6h: null,
                    projected_subsidy_exhaustion: [],
                    equity_gap_score: null,
                    ai_kpi_error: err.message,
                };
            }
        })(),
    });
});

/**
 * GET /api/admin/alerts
 *
 * Returns active warnings:
 *   1. Regions with grid load > 80%
 *   2. Subsidy schemes with budget utilization > 90%
 *   3. Applications pending (status = 'submitted') for more than 7 days
 */
router.get('/alerts', (req, res) => {
    const db = getDb();
    const alerts = [];

    // 1. Grid stress alerts (load > 80% of capacity)
    const stressedRegions = db.prepare(`
    SELECT id, name, state, current_load_kw, grid_capacity_kw,
           ROUND(current_load_kw * 100.0 / grid_capacity_kw, 1) AS load_pct
    FROM regions
    WHERE grid_capacity_kw > 0
      AND (current_load_kw * 100.0 / grid_capacity_kw) > 80
  `).all();

    for (const r of stressedRegions) {
        alerts.push({
            type: 'grid_stress',
            severity: r.load_pct > 90 ? 'critical' : 'high',
            message: `${r.name} (${r.state}) is at ${r.load_pct}% grid load`,
            region_id: r.id,
        });
    }

    // 2. Over-utilized subsidy schemes (>90%)
    const overUtilized = db.prepare(`
    SELECT id, name, budget_allocated, budget_used,
           ROUND(budget_used * 100.0 / budget_allocated, 1) AS utilization_pct
    FROM subsidy_schemes
    WHERE budget_allocated > 0
      AND (budget_used * 100.0 / budget_allocated) > 90
  `).all();

    for (const s of overUtilized) {
        alerts.push({
            type: 'budget_overuse',
            severity: 'high',
            message: `${s.name} is ${s.utilization_pct}% utilized — may run out of budget`,
            scheme_id: s.id,
        });
    }

    // 3. Stale applications — submitted more than 7 days ago
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const staleApps = db.prepare(`
    SELECT a.id, u.name AS applicant_name, a.submitted_at, a.subsidy_scheme_id
    FROM applications a
    LEFT JOIN users u ON a.user_id = u.id
    WHERE a.status = 'submitted'
      AND a.submitted_at < ?
  `).all(sevenDaysAgo);

    for (const a of staleApps) {
        alerts.push({
            type: 'stale_application',
            severity: 'medium',
            message: `Application by ${a.applicant_name || 'Unknown'} (ID: ${a.id}) pending since ${a.submitted_at}`,
            application_id: a.id,
        });
    }

    return res.json({ total_alerts: alerts.length, alerts });
});

/**
 * GET /api/admin/equity-index
 *
 * Computes the Energy Equity Index (EEI) per region.
 * Identifies underserved areas needing policy intervention.
 *
 * Formula: equity_index = (installations / population_proxy × 1000) × region_type_weight
 * A LOWER equity_index = more underserved.
 * Also computes Gini coefficient for renewable energy distribution.
 *
 * SDG 7.1 alignment: Universal access to affordable, reliable energy.
 */
router.get('/equity-index', (req, res) => {
    const result = calculateEquityIndex();
    return res.json(result);
});

/**
 * GET /api/admin/recommended-actions
 *
 * AI-driven recommended actions engine. Aggregates risk signals from:
 *   1. Grid stress prediction (6h forecast)
 *   2. Subsidy budget utilization forecast
 *   3. Energy equity index analysis
 *   4. Application backlog detection
 *   5. Installation pipeline analysis
 *   6. Renewable penetration assessment
 *
 * Returns a PRIORITIZED list of actions sorted by severity.
 * Transforms the admin dashboard from passive viewer → active decision support.
 */
router.get('/recommended-actions', (req, res) => {
    const result = generateRecommendedActions();
    return res.json(result);
});

module.exports = router;