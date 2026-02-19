/**
 * routes/policies.js — Policy Management
 *
 * GET    /api/policies              — list all (filterable)
 * GET    /api/policies/:id          — single policy with linked scheme info
 * POST   /api/policies              — create a draft policy
 * PATCH  /api/policies/:id/status   — update policy status
 */

const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database');

/**
 * GET /api/policies
 * Query: ?status=active
 */
router.get('/', (req, res) => {
    const db = getDb();
    const { status } = req.query;

    let sql = 'SELECT * FROM policies WHERE 1=1';
    const params = [];

    if (status) {
        sql += ' AND status = ?';
        params.push(status);
    }

    sql += ' ORDER BY effective_date DESC';
    const rows = db.prepare(sql).all(...params);
    return res.json({ count: rows.length, policies: rows });
});

/**
 * GET /api/policies/:id
 * Returns the policy joined with its linked subsidy scheme details.
 */
router.get('/:id', (req, res) => {
    const db = getDb();
    const policy = db.prepare(`
    SELECT p.*, s.name AS scheme_name, s.target_group AS scheme_target,
           s.status AS scheme_status, s.benefit_percentage AS scheme_benefit_pct,
           s.budget_allocated AS scheme_budget, s.budget_used AS scheme_budget_used
    FROM policies p
    LEFT JOIN subsidy_schemes s ON p.linked_scheme_id = s.id
    WHERE p.id = ?
  `).get(req.params.id);

    if (!policy) return res.status(404).json({ error: 'Policy not found' });
    return res.json(policy);
});

/**
 * POST /api/policies
 * Create a new policy (defaults to 'draft' status).
 */
router.post('/', [
    body('title').notEmpty().withMessage('title is required'),
    body('description').notEmpty().withMessage('description is required'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const db = getDb();
    const id = uuidv4();
    const {
        title,
        description,
        eligibility = '',
        linked_scheme_id = null,
        compliance_rate = 0,
        status = 'draft',
        effective_date = null,
        expiry_date = null,
    } = req.body;

    db.prepare(`
    INSERT INTO policies (id, title, description, eligibility, linked_scheme_id,
      compliance_rate, status, effective_date, expiry_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, title, description, eligibility, linked_scheme_id,
        compliance_rate, status, effective_date, expiry_date);

    const created = db.prepare('SELECT * FROM policies WHERE id = ?').get(id);
    return res.status(201).json({ message: 'Policy created', policy: created });
});

/**
 * PATCH /api/policies/:id/status
 * Body: { status } — 'active' | 'draft' | 'expired'
 */
router.patch('/:id/status', [
    body('status').isIn(['active', 'draft', 'expired']).withMessage('status must be active|draft|expired'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const db = getDb();
    const policy = db.prepare('SELECT * FROM policies WHERE id = ?').get(req.params.id);
    if (!policy) return res.status(404).json({ error: 'Policy not found' });

    const { status } = req.body;
    db.prepare('UPDATE policies SET status = ? WHERE id = ?').run(status, policy.id);

    const updated = db.prepare('SELECT * FROM policies WHERE id = ?').get(policy.id);
    return res.json({ message: `Policy status updated to '${status}'`, policy: updated });
});

module.exports = router;