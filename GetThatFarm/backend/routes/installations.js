/**
 * routes/installations.js — Installation Tracking
 *
 * GET    /api/installations                — list all (filterable)
 * GET    /api/installations/kanban/board    — grouped by status (Kanban view)
 * GET    /api/installations/:id             — single installation
 * POST   /api/installations                 — create new installation
 * PATCH  /api/installations/:id/advance     — advance to next status stage
 */

const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database');

// Ordered pipeline for installation status
const STATUS_PIPELINE = ['pending', 'approved', 'in_progress', 'completed'];

// Cost per kW for different system types (₹)
const COST_PER_KW = { solar: 50000, wind: 60000, hybrid: 55000, biogas: 40000 };

/**
 * GET /api/installations/kanban/board
 * Returns installations grouped by status for a Kanban board UI.
 * Must be declared before /:id to avoid route collision.
 */
router.get('/kanban/board', (req, res) => {
    const db = getDb();
    const all = db.prepare('SELECT * FROM installations ORDER BY created_at DESC').all();

    const board = {
        pending: all.filter(i => i.status === 'pending'),
        approved: all.filter(i => i.status === 'approved'),
        in_progress: all.filter(i => i.status === 'in_progress'),
        completed: all.filter(i => i.status === 'completed'),
    };

    return res.json(board);
});

/**
 * GET /api/installations
 * Query: ?status=pending&region_id=x&system_type=solar
 */
router.get('/', (req, res) => {
    const db = getDb();
    const { status, region_id, system_type } = req.query;

    let sql = 'SELECT * FROM installations WHERE 1=1';
    const params = [];

    if (status) {
        sql += ' AND status = ?';
        params.push(status);
    }
    if (region_id) {
        sql += ' AND region_id = ?';
        params.push(region_id);
    }
    if (system_type) {
        sql += ' AND system_type = ?';
        params.push(system_type);
    }

    sql += ' ORDER BY created_at DESC';
    const rows = db.prepare(sql).all(...params);
    return res.json({ count: rows.length, installations: rows });
});

/**
 * GET /api/installations/:id
 */
router.get('/:id', (req, res) => {
    const db = getDb();
    const inst = db.prepare('SELECT * FROM installations WHERE id = ?').get(req.params.id);
    if (!inst) return res.status(404).json({ error: 'Installation not found' });
    return res.json(inst);
});

/**
 * POST /api/installations
 * Create a new installation record.
 * Auto-calculates subsidy_amount from the linked scheme.
 */
router.post('/', [
    body('applicant_name').notEmpty().withMessage('applicant_name is required'),
    body('user_id').notEmpty().withMessage('user_id is required'),
    body('region_id').notEmpty().withMessage('region_id is required'),
    body('system_type').isIn(['solar', 'wind', 'biogas', 'hybrid']).withMessage('system_type must be solar|wind|biogas|hybrid'),
    body('capacity_kw').isFloat({ gt: 0 }).withMessage('capacity_kw must be positive'),
    body('subsidy_scheme_id').notEmpty().withMessage('subsidy_scheme_id is required'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const db = getDb();
    const { applicant_name, user_id, region_id, system_type, capacity_kw, subsidy_scheme_id } = req.body;

    // Verify the scheme exists
    const scheme = db.prepare('SELECT * FROM subsidy_schemes WHERE id = ?').get(subsidy_scheme_id);
    if (!scheme) return res.status(404).json({ error: 'Subsidy scheme not found' });

    // Auto-calculate subsidy
    const costPerKw = COST_PER_KW[system_type] || 50000;
    const totalCost = capacity_kw * costPerKw;
    const subsidy_amount = Math.min(
        totalCost * (scheme.benefit_percentage / 100),
        scheme.max_benefit_amount
    );

    const id = uuidv4();
    const now = new Date().toISOString();

    db.prepare(`
    INSERT INTO installations (id, applicant_name, user_id, region_id, system_type,
      capacity_kw, subsidy_scheme_id, subsidy_amount, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
  `).run(id, applicant_name, user_id, region_id, system_type,
        capacity_kw, subsidy_scheme_id, subsidy_amount, now, now);

    const created = db.prepare('SELECT * FROM installations WHERE id = ?').get(id);
    return res.status(201).json({ message: 'Installation created', installation: created });
});

/**
 * PATCH /api/installations/:id/advance
 * Move to the next status in the pipeline:
 *   pending → approved → in_progress → completed
 *
 * On reaching 'completed':
 *   • region.renewable_installations += 1
 *   • subsidy_scheme.budget_used += this installation's subsidy_amount
 */
router.patch('/:id/advance', (req, res) => {
    const db = getDb();
    const inst = db.prepare('SELECT * FROM installations WHERE id = ?').get(req.params.id);
    if (!inst) return res.status(404).json({ error: 'Installation not found' });

    const currentIdx = STATUS_PIPELINE.indexOf(inst.status);
    if (currentIdx === STATUS_PIPELINE.length - 1) {
        return res.status(400).json({ error: 'Installation is already completed' });
    }

    const nextStatus = STATUS_PIPELINE[currentIdx + 1];
    const now = new Date().toISOString();

    db.prepare(
        `UPDATE installations SET status = ?, updated_at = ? WHERE id = ?`
    ).run(nextStatus, now, inst.id);

    // Side-effects when reaching 'completed'
    if (nextStatus === 'completed') {
        // Increment renewable installations for the region
        if (inst.region_id) {
            db.prepare(
                `UPDATE regions SET renewable_installations = renewable_installations + 1 WHERE id = ?`
            ).run(inst.region_id);
        }
        // Add subsidy amount to scheme's budget_used
        if (inst.subsidy_scheme_id) {
            db.prepare(
                `UPDATE subsidy_schemes SET budget_used = budget_used + ? WHERE id = ?`
            ).run(inst.subsidy_amount, inst.subsidy_scheme_id);
        }
    }

    const updated = db.prepare('SELECT * FROM installations WHERE id = ?').get(inst.id);

    // ── Grid stress warning check when advancing ──
    // If region load > 85%, warn about grid stress risk
    let gridWarning = null;
    if (inst.region_id && (nextStatus === 'approved' || nextStatus === 'in_progress')) {
        const region = db.prepare('SELECT * FROM regions WHERE id = ?').get(inst.region_id);
        if (region && region.grid_capacity_kw > 0) {
            const loadPct = region.current_load_kw / region.grid_capacity_kw;
            if (loadPct > 0.85) {
                gridWarning = `Grid stress risk: ${region.name} is at ${Math.round(loadPct * 1000) / 10}% load. ` +
                    'Consider staggered installation or off-peak commissioning schedule.';
            }
        }
    }

    return res.json({
        message: `Installation advanced to '${nextStatus}'`,
        installation: updated,
        grid_warning: gridWarning,
    });
});

module.exports = router;