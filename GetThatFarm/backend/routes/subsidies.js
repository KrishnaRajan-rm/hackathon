/**
 * routes/subsidies.js — Subsidy Scheme Management
 *
 * GET    /api/subsidies                    — list all schemes (filterable)
 * GET    /api/subsidies/stats/utilization  — utilization % & risk per scheme
 * GET    /api/subsidies/:id                — single scheme detail
 * POST   /api/subsidies                    — create new scheme (admin)
 * POST   /api/subsidies/:id/approve-batch  — batch-approve pending applications
 */

const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database');
const { forecastSubsidyExhaustion } = require('../services/forecast');

/**
 * GET /api/subsidies/stats/utilization
 * Returns every scheme with budget utilization % and a risk classification:
 *   >90% → over-utilized, <30% → under-utilized, else → healthy
 */
router.get('/stats/utilization', (req, res) => {
    const db = getDb();
    const schemes = db.prepare('SELECT * FROM subsidy_schemes').all();

    const result = schemes.map(s => {
        const utilization_pct = s.budget_allocated > 0 ?
            Math.round((s.budget_used / s.budget_allocated) * 1000) / 10 :
            0;
        let risk_level;
        if (utilization_pct > 90) risk_level = 'over-utilized';
        else if (utilization_pct < 30) risk_level = 'under-utilized';
        else risk_level = 'healthy';

        return {
            id: s.id,
            name: s.name,
            budget_allocated: s.budget_allocated,
            budget_used: s.budget_used,
            utilization_pct,
            risk_level,
            status: s.status,
        };
    });

    return res.json({ schemes: result });
});

/**
 * GET /api/subsidies/risk-forecast
 * Projects budget exhaustion dates for all active subsidy schemes.
 * Uses burn rate calculation from recent approvals.
 *
 * See services/forecast.js for methodology:
 *   days_to_exhaustion = remaining_budget / avg_daily_burn_rate
 *   Risk: HEALTHY (>180d), MODERATE (90-180d), NEARING_EXHAUSTION (30-90d), CRITICAL (<30d)
 */
router.get('/risk-forecast', (req, res) => {
    const result = forecastSubsidyExhaustion();
    return res.json(result);
});

/**
 * GET /api/subsidies/:id/risk-forecast
 * Risk forecast for a single subsidy scheme.
 */
router.get('/:id/risk-forecast', (req, res) => {
    const result = forecastSubsidyExhaustion(req.params.id);
    if (result.forecasts.length === 0) {
        return res.status(404).json({ error: 'Subsidy scheme not found' });
    }
    return res.json(result.forecasts[0]);
});

/**
 * GET /api/subsidies
 * Query params: ?target=farmer&status=active&state=Gujarat
 */
router.get('/', (req, res) => {
    const db = getDb();
    const { target, status, state } = req.query;

    let sql = 'SELECT * FROM subsidy_schemes WHERE 1=1';
    const params = [];

    if (target) {
        sql += ' AND (target_group = ? OR target_group = \'all\')';
        params.push(target);
    }
    if (status) {
        sql += ' AND status = ?';
        params.push(status);
    }

    let rows = db.prepare(sql).all(...params);

    // Filter by state in JS (comma-separated field)
    if (state) {
        rows = rows.filter(s =>
            s.state_specific === 'all' ||
            s.state_specific.split(',').map(x => x.trim()).includes(state)
        );
    }

    return res.json({ count: rows.length, schemes: rows });
});

/**
 * GET /api/subsidies/:id
 */
router.get('/:id', (req, res) => {
    const db = getDb();
    const scheme = db.prepare('SELECT * FROM subsidy_schemes WHERE id = ?').get(req.params.id);
    if (!scheme) return res.status(404).json({ error: 'Subsidy scheme not found' });
    return res.json(scheme);
});

/**
 * POST /api/subsidies
 * Create a new subsidy scheme (admin use)
 */
router.post('/', [
    body('name').notEmpty().withMessage('name is required'),
    body('target_group').isIn(['citizen', 'farmer', 'commercial', 'all']).withMessage('target_group must be citizen|farmer|commercial|all'),
    body('budget_allocated').isFloat({ gt: 0 }).withMessage('budget_allocated must be positive'),
    body('benefit_percentage').isInt({ min: 0, max: 100 }).withMessage('benefit_percentage must be 0-100'),
    body('max_benefit_amount').isFloat({ min: 0 }).withMessage('max_benefit_amount must be >= 0'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const db = getDb();
    const id = uuidv4();
    const {
        name,
        target_group,
        budget_allocated,
        budget_used = 0,
        applications_pending = 0,
        applications_approved = 0,
        approval_rate = 0,
        deadline = null,
        state_specific = 'all',
        description = '',
        eligibility_criteria = '',
        benefit_percentage,
        max_benefit_amount,
        status = 'draft',
    } = req.body;

    db.prepare(`
    INSERT INTO subsidy_schemes (id, name, target_group, budget_allocated, budget_used,
      applications_pending, applications_approved, approval_rate, deadline, state_specific,
      description, eligibility_criteria, benefit_percentage, max_benefit_amount, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, name, target_group, budget_allocated, budget_used,
        applications_pending, applications_approved, approval_rate, deadline, state_specific,
        description, eligibility_criteria, benefit_percentage, max_benefit_amount, status);

    const created = db.prepare('SELECT * FROM subsidy_schemes WHERE id = ?').get(id);
    return res.status(201).json({ message: 'Scheme created', scheme: created });
});

/**
 * POST /api/subsidies/:id/approve-batch
 * Body: { count } — move `count` applications from pending → approved,
 * update budget_used proportionally, recalculate approval_rate.
 */
router.post('/:id/approve-batch', [
    body('count').isInt({ gt: 0 }).withMessage('count must be a positive integer'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const db = getDb();
    const scheme = db.prepare('SELECT * FROM subsidy_schemes WHERE id = ?').get(req.params.id);
    if (!scheme) return res.status(404).json({ error: 'Subsidy scheme not found' });

    let { count } = req.body;
    // Cannot approve more than pending
    count = Math.min(count, scheme.applications_pending);
    if (count === 0) return res.status(400).json({ error: 'No pending applications to approve' });

    // Estimate per-application subsidy: max_benefit_amount (simplified)
    const avgSubsidy = scheme.max_benefit_amount;
    const additionalBudget = count * avgSubsidy;

    const newPending = scheme.applications_pending - count;
    const newApproved = scheme.applications_approved + count;
    const totalApps = newPending + newApproved;
    const newApprovalRate = totalApps > 0 ? Math.round((newApproved / totalApps) * 1000) / 10 : 0;
    const newBudgetUsed = scheme.budget_used + additionalBudget;

    db.prepare(`
    UPDATE subsidy_schemes
    SET applications_pending = ?, applications_approved = ?, approval_rate = ?, budget_used = ?
    WHERE id = ?
  `).run(newPending, newApproved, newApprovalRate, newBudgetUsed, scheme.id);

    const updated = db.prepare('SELECT * FROM subsidy_schemes WHERE id = ?').get(scheme.id);
    return res.json({ message: `${count} applications approved`, scheme: updated });
});

module.exports = router;