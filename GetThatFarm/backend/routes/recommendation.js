/**
 * routes/recommendation.js — Recommendation Engine
 *
 * POST /api/recommendation/generate   — personalised renewable recommendation for citizens
 * POST /api/recommendation/farmer     — PM-KUSUM-focused recommendation for farmers
 *
 * Business logic:
 *   • System sizing based on monthly electricity bill & roof area
 *   • State-based technology selection (solar belts, coastal wind, etc.)
 *   • Cost modelling with Indian per-watt rates
 *   • Auto-matching to best active subsidy scheme
 *   • Payback period, carbon offset, monthly savings calculation
 */

const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { getDb } = require('../database');
const { generateOptimizedRecommendation, simulateScenarios } = require('../services/optimizer');

// Indian coastal states — suitable for wind/hybrid
const COASTAL_STATES = ['Tamil Nadu', 'Kerala', 'Goa', 'Gujarat', 'Maharashtra', 'Karnataka',
    'Andhra Pradesh', 'Odisha', 'West Bengal'
];
// Premier solar-belt states
const SOLAR_BELT = ['Rajasthan', 'Gujarat', 'MP', 'Madhya Pradesh', 'Maharashtra'];

// Cost per kW (in ₹) — approximate Indian market rates
const COST_PER_KW = {
    solar: 50000, // ₹50/W
    wind: 60000, // ₹60/W
    hybrid: 55000, // ₹55/W
    biogas: 40000, // ₹40/W
};

/**
 * POST /api/recommendation/generate
 *
 * Citizen-facing: given monthly bill, roof area, state, property type and user type
 * returns a full recommendation with costs, subsidy, payback, and carbon offset.
 */
router.post('/generate', [
    body('state').notEmpty().withMessage('state is required'),
    body('monthly_bill').isFloat({ gt: 0 }).withMessage('monthly_bill must be a positive number'),
    body('roof_area_sqft').isFloat({ gt: 0 }).withMessage('roof_area_sqft must be a positive number'),
    body('property_type').notEmpty().withMessage('property_type is required'),
    body('user_type').notEmpty().withMessage('user_type is required'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const { state, monthly_bill, roof_area_sqft, property_type, user_type, region_id } = req.body;

    // ══════════════════════════════════════════════════════════════════════════
    // MULTI-FACTOR OPTIMIZATION ENGINE (replaces simple bill/6 formula)
    // ══════════════════════════════════════════════════════════════════════════
    // The optimizer evaluates 5 competing objectives simultaneously:
    //   MINIMIZE: net cost, payback period, grid overload risk
    //   MAXIMIZE: carbon offset, subsidy utilization efficiency
    // See services/optimizer.js for full methodology documentation.
    const result = generateOptimizedRecommendation({
        state,
        monthly_bill,
        roof_area_sqft,
        property_type,
        user_type,
        region_id,
    });

    const best = result.best_recommendation;
    if (!best) {
        return res.status(422).json({
            error: 'Could not generate recommendation — no compatible system types for given parameters',
        });
    }

    return res.json({
        recommendation: {
            state,
            property_type,
            user_type,
            system_type: best.system_type,
            system_kw: best.capacity_kw,
            upfront_cost: best.upfront_cost,
            subsidy_amount: best.subsidy_amount,
            net_cost: best.net_cost,
            annual_generation_kwh: best.annual_generation_kwh,
            annual_savings: best.annual_savings,
            monthly_savings: Math.round(best.annual_savings / 12),
            payback_years: best.payback_years,
            carbon_offset_kg_per_year: best.carbon_offset_kg_per_year,
            sustainability_score: best.sustainability_score,
            composite_optimization_score: best.composite_score,
            risk_score: best.risk_score,
            grid_warning: best.grid_warning,
            best_scheme: best.matched_scheme,
            notes: `Multi-factor optimized: ₹${monthly_bill}/month bill, ${roof_area_sqft} sqft roof in ${state}. ` +
                `Best: ${best.system_type} ${best.capacity_kw} kW (score: ${best.composite_score}/100).`,
        },
        alternative_scenarios: result.alternative_scenarios,
        optimization_metadata: result.optimization_metadata,
    });
});

/**
 * POST /api/recommendation/simulate-scenarios
 *
 * Generates 4 predefined strategy comparisons for a given user context:
 *   1. Solar Only — lowest cost baseline
 *   2. Solar + Battery — energy independence
 *   3. Hybrid Wind-Solar — coastal optimization
 *   4. Community Shared Solar — for apartments
 *
 * Each strategy shows cost/risk/carbon/sustainability tradeoffs.
 */
router.post('/simulate-scenarios', [
    body('state').notEmpty().withMessage('state is required'),
    body('monthly_bill').isFloat({ gt: 0 }).withMessage('monthly_bill must be a positive number'),
    body('roof_area_sqft').isFloat({ gt: 0 }).withMessage('roof_area_sqft must be a positive number'),
    body('property_type').notEmpty().withMessage('property_type is required'),
    body('user_type').notEmpty().withMessage('user_type is required'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const { state, monthly_bill, roof_area_sqft, property_type, user_type, region_id } = req.body;

    const result = simulateScenarios({
        state,
        monthly_bill,
        roof_area_sqft,
        property_type,
        user_type,
        region_id,
    });

    return res.json(result);
});

/**
 * POST /api/recommendation/farmer
 *
 * Farmer-facing: based on acreage and energy needs (pump, storage, lighting)
 * recommends a PM-KUSUM-based solution with cost breakdown and nearest vendors.
 */
router.post('/farmer', [
    body('state').notEmpty().withMessage('state is required'),
    body('acreage').isFloat({ gt: 0 }).withMessage('acreage must be a positive number'),
    body('energy_needs').isArray({ min: 1 }).withMessage('energy_needs must be a non-empty array'),
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, details: errors.array() });

    const { state, acreage, energy_needs } = req.body;
    const db = getDb();

    // ---- Step 1: Determine pump/system capacity ----
    // Rule: 0.5 kW per acre for basic pump; add extra for storage/lighting
    let pump_kw = acreage * 0.5;
    let extra_kw = 0;
    if (energy_needs.includes('storage')) extra_kw += 1.5;
    if (energy_needs.includes('lighting')) extra_kw += 1.0;
    const total_kw = Math.round((pump_kw + extra_kw) * 10) / 10;

    // ---- Step 2: PM-KUSUM subsidy calculation ----
    // Central subsidy: 60% of benchmark cost
    // State add-on: +10% if state has a State Solar Agriculture Scheme
    const cost_per_kw = COST_PER_KW.solar;
    const total_cost = total_kw * cost_per_kw;
    const central_subsidy_pct = 60;

    // Check if state has an active state-level add-on scheme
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

    // ---- Step 3: Get PM-KUSUM scheme info ----
    const kusumScheme = db.prepare(`
    SELECT * FROM subsidy_schemes WHERE id = 'SCH-KUSUM-B'
  `).get();

    // ---- Step 4: Nearest vendors in the farmer's state ----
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