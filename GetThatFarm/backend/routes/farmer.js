/**
 * routes/farmer.js — Farmer-Specific Endpoints
 *
 * GET  /api/farmer/vendors           — empaneled vendors in a state
 * GET  /api/farmer/schemes           — all active farmer-targeted schemes
 * POST /api/farmer/needs-assessment  — same as /api/recommendation/farmer (PM-KUSUM reco)
 */

const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { getDb } = require('../database');

// Cost per kW (₹)
const COST_PER_KW = { solar: 50000 };

/**
 * GET /api/farmer/vendors
 * Query: ?state=Rajasthan
 * Returns empaneled vendors in the given state, sorted by distance.
 */
router.get('/vendors', (req, res) => {
    const db = getDb();
    const { state } = req.query;

    let sql = 'SELECT * FROM vendors WHERE empaneled = 1';
    const params = [];

    if (state) {
        sql += ' AND state = ?';
        params.push(state);
    }

    sql += ' ORDER BY distance_km ASC';
    const rows = db.prepare(sql).all(...params);
    return res.json({ count: rows.length, vendors: rows });
});

/**
 * GET /api/farmer/schemes
 * Returns all active subsidy schemes targeting farmers (or 'all').
 */
router.get('/schemes', (req, res) => {
    const db = getDb();
    const rows = db.prepare(`
    SELECT * FROM subsidy_schemes
    WHERE status = 'active'
      AND (target_group = 'farmer' OR target_group = 'all')
    ORDER BY benefit_percentage DESC
  `).all();

    return res.json({ count: rows.length, schemes: rows });
});

/**
 * POST /api/farmer/needs-assessment
 * Identical logic to /api/recommendation/farmer — PM-KUSUM focused.
 * Kept as a separate endpoint for the farmer-facing frontend module.
 */
router.post('/needs-assessment', [
    body('state').notEmpty().withMessage('state is required'),
    body('acreage').isFloat({ gt: 0 }).withMessage('acreage must be a positive number'),
    body('energy_needs').isArray({ min: 1 }).withMessage('energy_needs must be a non-empty array'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const { state, acreage, energy_needs } = req.body;
    const db = getDb();

    // Pump capacity: 0.5 kW per acre
    let pump_kw = acreage * 0.5;
    let extra_kw = 0;
    if (energy_needs.includes('storage')) extra_kw += 1.5;
    if (energy_needs.includes('lighting')) extra_kw += 1.0;
    const total_kw = Math.round((pump_kw + extra_kw) * 10) / 10;

    // Cost calculation
    const cost_per_kw = COST_PER_KW.solar;
    const total_cost = total_kw * cost_per_kw;
    const central_subsidy_pct = 60;

    // Check for state-level add-on
    const stateScheme = db.prepare(`
    SELECT * FROM subsidy_schemes
    WHERE status = 'active'
      AND target_group = 'farmer'
      AND name LIKE '%State%'
      AND (state_specific = 'all' OR state_specific LIKE ?)
  `).get(`%${state}%`);

    const state_subsidy_pct = stateScheme ? 10 : 0;
    const total_subsidy_pct = central_subsidy_pct + state_subsidy_pct;
    const subsidy_amount = Math.round(total_cost * (total_subsidy_pct / 100));
    const farmer_contribution = total_cost - subsidy_amount;

    // PM-KUSUM scheme info
    const kusumScheme = db.prepare(`SELECT * FROM subsidy_schemes WHERE id = 'SCH-KUSUM-B'`).get();

    // Vendors
    const vendors = db.prepare(`
    SELECT * FROM vendors WHERE state = ? AND empaneled = 1 ORDER BY distance_km ASC
  `).all(state);

    return res.json({
        recommendation: {
            state,
            acreage,
            energy_needs,
            pump_capacity_kw: pump_kw,
            additional_kw: extra_kw,
            total_system_kw: total_kw,
            system_type: 'solar',
            total_cost,
            central_subsidy_pct,
            state_subsidy_pct,
            total_subsidy_pct,
            subsidy_amount,
            farmer_contribution,
            scheme: kusumScheme ? {
                id: kusumScheme.id,
                name: kusumScheme.name,
                description: kusumScheme.description,
                deadline: kusumScheme.deadline,
            } : null,
            state_addon_scheme: stateScheme ? {
                id: stateScheme.id,
                name: stateScheme.name,
            } : null,
            nearest_vendors: vendors,
            notes: `For ${acreage} acres in ${state}: ${total_kw} kW solar system recommended. ` +
                `PM-KUSUM covers ${central_subsidy_pct}% centrally` +
                (state_subsidy_pct ? ` + ${state_subsidy_pct}% state add-on` : '') + '.',
        },
    });
});

module.exports = router;