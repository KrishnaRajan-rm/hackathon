/**
 * routes/applications.js — Subsidy Application Management
 *
 * GET    /api/applications              — list all (filterable)
 * GET    /api/applications/:id          — single application
 * POST   /api/applications              — submit new application
 * PATCH  /api/applications/:id/status   — update application status
 */

const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database');

// Cost per kW for different system types (₹)
const COST_PER_KW = { solar: 50000, wind: 60000, hybrid: 55000, biogas: 40000 };

/**
 * GET /api/applications
 * Query: ?user_id=x&status=submitted
 */
router.get('/', (req, res) => {
    const db = getDb();
    const { user_id, status } = req.query;

    let sql = 'SELECT * FROM applications WHERE 1=1';
    const params = [];

    if (user_id) {
        sql += ' AND user_id = ?';
        params.push(user_id);
    }
    if (status) {
        sql += ' AND status = ?';
        params.push(status);
    }

    sql += ' ORDER BY submitted_at DESC';
    const rows = db.prepare(sql).all(...params);
    return res.json({ count: rows.length, applications: rows });
});

/**
 * GET /api/applications/:id
 */
router.get('/:id', (req, res) => {
    const db = getDb();
    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
    if (!app) return res.status(404).json({ error: 'Application not found' });
    return res.json(app);
});

/**
 * POST /api/applications
 * Submit a new subsidy application.
 * Auto-calculates estimated_cost, subsidy_eligible, net_cost from the chosen scheme.
 * Also increments the scheme's applications_pending count.
 */
router.post('/', [
    body('user_id').notEmpty().withMessage('user_id is required'),
    body('subsidy_scheme_id').notEmpty().withMessage('subsidy_scheme_id is required'),
    body('state').notEmpty().withMessage('state is required'),
    body('property_type').notEmpty().withMessage('property_type is required'),
    body('income_group').notEmpty().withMessage('income_group is required'),
    body('system_type').isIn(['solar', 'wind', 'biogas', 'hybrid']).withMessage('system_type must be solar|wind|biogas|hybrid'),
    body('capacity_kw').isFloat({ gt: 0 }).withMessage('capacity_kw must be positive'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const db = getDb();
    const { user_id, subsidy_scheme_id, state, property_type, income_group, system_type, capacity_kw } = req.body;

    // Look up the scheme to auto-calculate costs
    const scheme = db.prepare('SELECT * FROM subsidy_schemes WHERE id = ?').get(subsidy_scheme_id);
    if (!scheme) return res.status(404).json({ error: 'Subsidy scheme not found' });

    const costPerKw = COST_PER_KW[system_type] || 50000;
    const estimated_cost = capacity_kw * costPerKw;
    const subsidy_eligible = Math.min(
        estimated_cost * (scheme.benefit_percentage / 100),
        scheme.max_benefit_amount
    );
    const net_cost = estimated_cost - subsidy_eligible;

    const id = uuidv4();
    const now = new Date().toISOString();

    db.prepare(`
    INSERT INTO applications (id, user_id, subsidy_scheme_id, state, property_type,
      income_group, system_type, capacity_kw, estimated_cost, subsidy_eligible, net_cost,
      status, submitted_at, updated_at, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?)
  `).run(id, user_id, subsidy_scheme_id, state, property_type,
        income_group, system_type, capacity_kw, estimated_cost, subsidy_eligible, net_cost,
        now, now, req.body.notes || null);

    // Increment pending count on the scheme
    db.prepare(
        `UPDATE subsidy_schemes SET applications_pending = applications_pending + 1 WHERE id = ?`
    ).run(subsidy_scheme_id);

    const created = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
    return res.status(201).json({ message: 'Application submitted', application: created });
});

/**
 * PATCH /api/applications/:id/status
 * Body: { status } — one of 'submitted','under_review','approved','installation_scheduled'
 * When moving to 'approved': decrement scheme's pending count and increment approved count.
 */
router.patch('/:id/status', [
    body('status').isIn(['submitted', 'under_review', 'approved', 'rejected', 'installation_scheduled'])
    .withMessage('status must be submitted|under_review|approved|rejected|installation_scheduled'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const db = getDb();
    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
    if (!app) return res.status(404).json({ error: 'Application not found' });

    const { status } = req.body;
    const now = new Date().toISOString();

    db.prepare(
        `UPDATE applications SET status = ?, updated_at = ? WHERE id = ?`
    ).run(status, now, app.id);

    // Side-effect: if approving, update scheme counters
    if (status === 'approved' && app.status !== 'approved') {
        db.prepare(`
      UPDATE subsidy_schemes
      SET applications_pending = MAX(applications_pending - 1, 0),
          applications_approved = applications_approved + 1
      WHERE id = ?
    `).run(app.subsidy_scheme_id);

        // Recalculate approval_rate
        const scheme = db.prepare('SELECT * FROM subsidy_schemes WHERE id = ?').get(app.subsidy_scheme_id);
        if (scheme) {
            const total = scheme.applications_pending + scheme.applications_approved;
            const rate = total > 0 ? Math.round((scheme.applications_approved / total) * 1000) / 10 : 0;
            db.prepare('UPDATE subsidy_schemes SET approval_rate = ? WHERE id = ?').run(rate, scheme.id);
        }
    }

    const updated = db.prepare('SELECT * FROM applications WHERE id = ?').get(app.id);
    return res.json({ message: `Application status updated to '${status}'`, application: updated });
});

module.exports = router;