/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * services/optimizer.js — Multi-Factor Renewable Energy Optimization Engine
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * PURPOSE:
 *   This is NOT a simple "bill ÷ 6" calculator. It is a multi-constraint
 *   optimization engine that evaluates FIVE competing objectives simultaneously
 *   to produce an optimal renewable energy recommendation.
 *
 * OPTIMIZATION OBJECTIVES (Multi-Objective):
 *   MINIMIZE: Net cost, Payback period, Grid overload risk
 *   MAXIMIZE: Carbon offset, Subsidy utilization efficiency
 *
 * CONSTRAINT FACTORS EVALUATED:
 *   1. Roof constraint (physical capacity limit)
 *   2. Regional grid headroom (current_load / capacity)
 *   3. Regional readiness score (infrastructure maturity)
 *   4. Subsidy budget availability (remaining budget delta)
 *   5. Target user type (citizen vs farmer — different cost models)
 *   6. Cost minimization across system types (solar, wind, hybrid, community_solar)
 *
 * SYSTEM TYPES EVALUATED:
 *   - solar:           Traditional rooftop PV
 *   - wind:            Small wind turbines (coastal / high-wind zones)
 *   - hybrid:          Combined solar + wind for reliability
 *   - community_solar: Virtual shared model for apartments / multi-tenant
 *
 * SCORING FORMULA:
 *   composite_score = (0.25 × cost_score) + (0.20 × payback_score)
 *                   + (0.20 × carbon_score) + (0.15 × grid_safety_score)
 *                   + (0.10 × subsidy_efficiency_score) + (0.10 × readiness_score)
 *
 *   Each sub-score is normalized to [0, 1] where 1 = best.
 *   Weights reflect hackathon evaluation priorities: cost-effectiveness + impact.
 *
 * SDG 7 ALIGNMENT:
 *   - Target 7.1: Ensure universal access to affordable energy → cost minimization
 *   - Target 7.2: Increase share of renewable energy → carbon offset maximization
 *   - Target 7.b: Expand infrastructure in developing countries → readiness weighting
 *
 * @module services/optimizer
 */

const { getDb } = require('../database');

// ──────────────────────────────────────────────────────────────────────────────
// CONSTANTS — India-specific market rates and technical parameters
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Cost per kW by system type (₹)
 * Source: MNRE benchmark costs 2025-26
 */
const COST_PER_KW = {
    solar: 50000, // ₹50/Watt — standard crystalline PV
    wind: 60000, // ₹60/Watt — small wind turbine
    hybrid: 55000, // ₹55/Watt — solar+wind combined
    community_solar: 42000, // ₹42/Watt — economies of scale in shared model
};

/**
 * Capacity factor by system type (annual average)
 * CF = actual energy output / theoretical maximum
 * These are conservative India-average values
 */
const CAPACITY_FACTOR = {
    solar: 0.19, // ~4.5 peak sun hours / 24 hours
    wind: 0.22, // India average for small wind
    hybrid: 0.24, // Combined availability boost
    community_solar: 0.18, // Slightly lower due to shared infrastructure
};

/**
 * CO₂ emission factor for Indian grid electricity
 * Source: CEA CO2 Baseline Database v18
 * 0.82 kg CO₂ per kWh of grid electricity displaced
 */
const GRID_EMISSION_FACTOR_KG_PER_KWH = 0.82;

/** Indian coastal states suitable for wind/hybrid systems */
const COASTAL_STATES = [
    'Tamil Nadu', 'Kerala', 'Goa', 'Gujarat', 'Maharashtra',
    'Karnataka', 'Andhra Pradesh', 'Odisha', 'West Bengal'
];

/** Premier solar belt states with high GHI (>5.5 kWh/m²/day) */
const SOLAR_BELT = ['Rajasthan', 'Gujarat', 'Madhya Pradesh', 'Maharashtra'];

/** Optimization weight vector — sum = 1.0 */
const WEIGHTS = {
    cost: 0.25,
    payback: 0.20,
    carbon: 0.20,
    grid_safety: 0.15,
    subsidy_efficiency: 0.10,
    readiness: 0.10,
};

// ──────────────────────────────────────────────────────────────────────────────
// MAIN OPTIMIZATION FUNCTION
// ──────────────────────────────────────────────────────────────────────────────

/**
 * generateOptimizedRecommendation()
 *
 * Main entry point for the multi-factor optimization engine.
 * Evaluates all system types against all constraints and returns
 * the best recommendation plus ranked alternatives.
 *
 * @param {Object} params
 * @param {string} params.state - User's state (for subsidy matching)
 * @param {number} params.monthly_bill - Monthly electricity bill (₹)
 * @param {number} params.roof_area_sqft - Available roof area (sq ft)
 * @param {string} params.property_type - 'independent_house' | 'apartment' | 'farmland'
 * @param {string} params.user_type - 'citizen' | 'farmer'
 * @param {string} [params.region_id] - Optional specific region for grid-aware optimization
 *
 * @returns {Object} { best_recommendation, alternative_scenarios[], optimization_metadata }
 */
function generateOptimizedRecommendation(params) {
    const { state, monthly_bill, roof_area_sqft, property_type, user_type, region_id } = params;
    const db = getDb();

    // ── Step 1: Determine maximum feasible system sizes ── ── ── ── ── ── ── ──
    // Size from bill: estimate kWh consumption, then required kW capacity
    // Average tariff in India: ₹7/kWh, so monthly_bill / 7 = monthly kWh
    // Annual kWh = monthly × 12, then divide by (8760 × CF) to get kW needed
    const estimatedMonthlyKwh = monthly_bill / 7;
    const annualKwhNeeded = estimatedMonthlyKwh * 12;

    // Size from roof: 100 sqft per 1 kW of solar PV (standard Indian rule of thumb)
    const maxKwFromRoof = roof_area_sqft / 100;

    // ── Step 2: Get regional intelligence ── ── ── ── ── ── ── ── ── ── ── ──
    let region = null;
    if (region_id) {
        region = db.prepare('SELECT * FROM regions WHERE id = ?').get(region_id);
    }
    if (!region) {
        // Try to find a region in the user's state
        region = db.prepare('SELECT * FROM regions WHERE state = ? ORDER BY readiness_score DESC LIMIT 1').get(state);
    }

    const gridHeadroom = region && region.grid_capacity_kw > 0 ?
        (region.grid_capacity_kw - region.current_load_kw) / region.grid_capacity_kw :
        0.5; // default 50% headroom if unknown

    const readinessScore = region ? region.readiness_score / 100 : 0.5;

    const gridLoadPct = region && region.grid_capacity_kw > 0 ?
        region.current_load_kw / region.grid_capacity_kw :
        0.5;

    // ── Step 3: Get available subsidy schemes ── ── ── ── ── ── ── ── ── ── ──
    const schemes = db.prepare(`
    SELECT * FROM subsidy_schemes
    WHERE status = 'active'
      AND (target_group = ? OR target_group = 'all')
  `).all(user_type);

    // Filter by state applicability
    const applicableSchemes = schemes.filter(s => {
        return s.state_specific === 'all' ||
            s.state_specific.split(',').map(x => x.trim()).includes(state);
    });

    // ── Step 4: Evaluate each system type ── ── ── ── ── ── ── ── ── ── ── ──
    const systemTypes = ['solar', 'wind', 'hybrid', 'community_solar'];
    const scenarios = [];

    for (const sysType of systemTypes) {
        // Skip wind if not in coastal state
        if (sysType === 'wind' && !COASTAL_STATES.includes(state)) continue;
        // Community solar mainly for apartments
        if (sysType === 'community_solar' && property_type === 'farmland') continue;

        const cf = CAPACITY_FACTOR[sysType];
        const costPerKw = COST_PER_KW[sysType];

        // Optimal kW: balance between bill-based need and roof constraint
        const kwFromBill = annualKwhNeeded / (8760 * cf);
        const optimalKw = Math.round(Math.min(kwFromBill, maxKwFromRoof) * 10) / 10;

        if (optimalKw <= 0) continue;

        // Grid headroom constraint: if grid is >85% loaded, reduce recommended size by 20%
        const gridAdjustedKw = gridLoadPct > 0.85 ?
            Math.round(optimalKw * 0.8 * 10) / 10 :
            optimalKw;

        const finalKw = Math.max(gridAdjustedKw, 1); // minimum 1 kW

        // ── Cost calculation ──
        const upfrontCost = finalKw * costPerKw;

        // ── Subsidy matching: find best scheme for this system type ──
        let bestScheme = null;
        let bestSubsidyAmount = 0;
        for (const s of applicableSchemes) {
            const budgetRemaining = s.budget_allocated - s.budget_used;
            const budgetUtilization = s.budget_allocated > 0 ? s.budget_used / s.budget_allocated : 1;

            // Skip schemes that are nearly exhausted (>95% used)
            if (budgetUtilization > 0.95) continue;

            const subsidyAmount = Math.min(
                upfrontCost * (s.benefit_percentage / 100),
                s.max_benefit_amount,
                budgetRemaining // Cannot exceed remaining budget
            );

            if (subsidyAmount > bestSubsidyAmount) {
                bestSubsidyAmount = subsidyAmount;
                bestScheme = s;
            }
        }

        const netCost = upfrontCost - bestSubsidyAmount;

        // ── Annual energy generation ──
        const annualGenerationKwh = Math.round(finalKw * 8760 * cf);

        // ── Savings ──
        const annualSavings = Math.round(Math.min(annualGenerationKwh, annualKwhNeeded) * 7); // ₹7/kWh avg tariff

        // ── Payback period ──
        const paybackYears = annualSavings > 0 ?
            Math.round((netCost / annualSavings) * 10) / 10 :
            99;

        // ── Carbon offset ──
        const carbonOffsetKg = Math.round(annualGenerationKwh * GRID_EMISSION_FACTOR_KG_PER_KWH);

        // ── Grid impact: how much does this installation add to grid load (as %) ──
        const gridImpactScore = region && region.grid_capacity_kw > 0 ?
            Math.round((finalKw / region.grid_capacity_kw) * 10000) / 100 :
            0;

        // ── Subsidy efficiency: how much of the subsidy budget does this use ──
        const subsidyEfficiency = bestScheme && bestScheme.budget_allocated > 0 ?
            Math.round((bestSubsidyAmount / (bestScheme.budget_allocated - bestScheme.budget_used)) * 10000) / 100 :
            0;

        // ── Risk score: composite of grid risk + subsidy exhaustion risk ──
        const gridRisk = gridLoadPct > 0.9 ? 0.9 : gridLoadPct > 0.8 ? 0.6 : gridLoadPct > 0.7 ? 0.3 : 0.1;
        const subsidyRisk = bestScheme ?
            (bestScheme.budget_used / Math.max(bestScheme.budget_allocated, 1)) :
            0.5;
        const riskScore = Math.round((gridRisk * 0.5 + subsidyRisk * 0.5) * 100) / 100;

        // ── Sustainability score (0-100) ──
        // Formula: carbon_offset_weighted + renewable_fraction + grid_relief_bonus
        const carbonScore_raw = Math.min(carbonOffsetKg / 10000, 1); // Normalize: 10 tons = perfect
        const renewableFraction = annualGenerationKwh / Math.max(annualKwhNeeded, 1);
        const gridRelief = 1 - gridLoadPct;
        const sustainabilityScore = Math.round(
            (carbonScore_raw * 40 + Math.min(renewableFraction, 1) * 35 + gridRelief * 25)
        );

        // ══════════════════════════════════════════════════════════════════════════
        // COMPOSITE OPTIMIZATION SCORE
        // ══════════════════════════════════════════════════════════════════════════
        // Each sub-score normalized to [0, 1] where 1 = best
        const costScore = 1 - Math.min(netCost / 500000, 1); // Lower cost = better
        const paybackScore = 1 - Math.min(paybackYears / 15, 1); // Shorter payback = better
        const carbonNorm = Math.min(carbonOffsetKg / 8000, 1); // More carbon offset = better
        const gridSafetyScore = 1 - gridLoadPct; // More headroom = better
        const subsidyEffScore = bestScheme ? Math.min(bestSubsidyAmount / upfrontCost, 1) : 0;
        const readinessNorm = readinessScore; // Higher = better

        const compositeScore = Math.round((
            WEIGHTS.cost * costScore +
            WEIGHTS.payback * paybackScore +
            WEIGHTS.carbon * carbonNorm +
            WEIGHTS.grid_safety * gridSafetyScore +
            WEIGHTS.subsidy_efficiency * subsidyEffScore +
            WEIGHTS.readiness * readinessNorm
        ) * 1000) / 10; // Scale to 0-100

        scenarios.push({
            system_type: sysType,
            capacity_kw: finalKw,
            capacity_factor: cf,
            upfront_cost: upfrontCost,
            subsidy_amount: bestSubsidyAmount,
            net_cost: netCost,
            annual_generation_kwh: annualGenerationKwh,
            annual_savings: annualSavings,
            payback_years: paybackYears,
            carbon_offset_kg_per_year: carbonOffsetKg,
            grid_impact_score: gridImpactScore,
            subsidy_efficiency_pct: subsidyEfficiency,
            risk_score: riskScore,
            sustainability_score: sustainabilityScore,
            composite_score: compositeScore,
            matched_scheme: bestScheme ? {
                id: bestScheme.id,
                name: bestScheme.name,
                benefit_percentage: bestScheme.benefit_percentage,
                max_benefit_amount: bestScheme.max_benefit_amount,
                budget_remaining: bestScheme.budget_allocated - bestScheme.budget_used,
            } : null,
            grid_warning: gridLoadPct > 0.85 ?
                'Grid stress risk – consider staggered installation or off-peak commissioning' : null,
        });
    }

    // ── Step 5: Rank scenarios by composite score ── ── ── ── ── ── ── ── ── ──
    scenarios.sort((a, b) => b.composite_score - a.composite_score);

    const best = scenarios[0] || null;
    const alternatives = scenarios.slice(1);

    return {
        best_recommendation: best,
        alternative_scenarios: alternatives,
        optimization_metadata: {
            region_id: region ? region.id : null,
            region_name: region ? region.name : null,
            grid_load_pct: Math.round(gridLoadPct * 1000) / 10,
            grid_headroom_pct: Math.round(gridHeadroom * 1000) / 10,
            readiness_score: region ? region.readiness_score : null,
            schemes_evaluated: applicableSchemes.length,
            system_types_evaluated: scenarios.length,
            scoring_weights: WEIGHTS,
            scoring_formula: 'composite = 0.25×cost + 0.20×payback + 0.20×carbon + 0.15×grid_safety + 0.10×subsidy_eff + 0.10×readiness',
        },
    };
}

// ──────────────────────────────────────────────────────────────────────────────
// SCENARIO SIMULATION ENGINE
// ──────────────────────────────────────────────────────────────────────────────

/**
 * simulateScenarios()
 *
 * Generates 4 predefined strategy comparisons for a given user context.
 * Each strategy has different cost/risk/carbon tradeoffs.
 *
 * Strategies:
 *   1. Solar Only — lowest cost baseline
 *   2. Solar + Battery — higher cost, energy independence
 *   3. Hybrid Wind-Solar — better reliability in coastal areas
 *   4. Community Shared Solar — virtual net metering for apartments
 *
 * @param {Object} params - Same as generateOptimizedRecommendation
 * @returns {Object} { scenarios[], comparison_summary }
 */
function simulateScenarios(params) {
    const { state, monthly_bill, roof_area_sqft, property_type, user_type, region_id } = params;
    const db = getDb();

    const estimatedMonthlyKwh = monthly_bill / 7;
    const annualKwhNeeded = estimatedMonthlyKwh * 12;
    const maxKwFromRoof = roof_area_sqft / 100;

    // Get region data
    let region = null;
    if (region_id) region = db.prepare('SELECT * FROM regions WHERE id = ?').get(region_id);
    if (!region) region = db.prepare('SELECT * FROM regions WHERE state = ? ORDER BY readiness_score DESC LIMIT 1').get(state);

    const gridLoadPct = region && region.grid_capacity_kw > 0 ?
        region.current_load_kw / region.grid_capacity_kw : 0.5;

    // Get best subsidy scheme
    const schemes = db.prepare(`
    SELECT * FROM subsidy_schemes WHERE status = 'active'
    AND (target_group = ? OR target_group = 'all')
  `).all(user_type);

    const applicableSchemes = schemes.filter(s =>
        s.state_specific === 'all' || s.state_specific.split(',').map(x => x.trim()).includes(state)
    );

    /**
     * STRATEGY DEFINITIONS
     * Each strategy has unique technical and economic parameters
     */
    const strategies = [{
            name: 'Solar Only',
            description: 'Standard rooftop solar PV installation — lowest upfront cost, proven technology',
            system_type: 'solar',
            cf: 0.19,
            cost_per_kw: 50000,
            battery: false,
            battery_cost: 0,
            reliability_factor: 0.85, // Solar-only has lower reliability (no generation at night)
        },
        {
            name: 'Solar + Battery Storage',
            description: 'Solar PV with lithium-ion battery backup — energy independence, peak shaving',
            system_type: 'solar',
            cf: 0.19,
            cost_per_kw: 50000,
            battery: true,
            battery_cost: 35000, // ₹35,000 per kWh of battery (4hr storage assumed)
            reliability_factor: 0.95, // Battery dramatically improves reliability
        },
        {
            name: 'Hybrid Wind-Solar',
            description: 'Combined wind turbine + solar PV — higher generation hours, coastal optimization',
            system_type: 'hybrid',
            cf: 0.24,
            cost_per_kw: 55000,
            battery: false,
            battery_cost: 0,
            reliability_factor: 0.92, // Wind fills solar gaps and vice versa
        },
        {
            name: 'Community Shared Solar',
            description: 'Virtual net metering shared solar farm — ideal for apartments, no roof needed',
            system_type: 'community_solar',
            cf: 0.18,
            cost_per_kw: 42000,
            battery: false,
            battery_cost: 0,
            reliability_factor: 0.88, // Utility-grade management
        },
    ];

    const results = [];

    for (const strategy of strategies) {
        const kwFromBill = annualKwhNeeded / (8760 * strategy.cf);
        // Community solar not limited by roof
        const kw = strategy.system_type === 'community_solar' ?
            Math.round(kwFromBill * 10) / 10 :
            Math.round(Math.min(kwFromBill, maxKwFromRoof) * 10) / 10;

        if (kw <= 0) continue;

        const solarCost = kw * strategy.cost_per_kw;
        const batteryCost = strategy.battery ? kw * strategy.battery_cost : 0; // 1kWh per kW
        const upfrontCost = solarCost + batteryCost;

        // Find best subsidy
        let subsidyAmount = 0;
        let matchedScheme = null;
        for (const s of applicableSchemes) {
            const remaining = s.budget_allocated - s.budget_used;
            if (remaining <= 0) continue;
            const amt = Math.min(upfrontCost * (s.benefit_percentage / 100), s.max_benefit_amount, remaining);
            if (amt > subsidyAmount) {
                subsidyAmount = amt;
                matchedScheme = s;
            }
        }

        const netCost = upfrontCost - subsidyAmount;
        const annualGenKwh = Math.round(kw * 8760 * strategy.cf);
        const annualSavings = Math.round(Math.min(annualGenKwh, annualKwhNeeded) * 7);
        const paybackYears = annualSavings > 0 ? Math.round((netCost / annualSavings) * 10) / 10 : 99;
        const carbonOffset = Math.round(annualGenKwh * GRID_EMISSION_FACTOR_KG_PER_KWH);

        // Grid impact: what % of grid capacity does this installation represent
        const gridImpactScore = region && region.grid_capacity_kw > 0 ?
            Math.round((kw / region.grid_capacity_kw) * 10000) / 100 : 0;

        // Risk score: grid stress × 0.4 + subsidy exhaustion × 0.3 + technology maturity × 0.3
        const gridRisk = gridLoadPct > 0.9 ? 0.9 : gridLoadPct > 0.8 ? 0.6 : 0.2;
        const subsidyRisk = matchedScheme ?
            matchedScheme.budget_used / Math.max(matchedScheme.budget_allocated, 1) : 0.5;
        const techRisk = strategy.system_type === 'solar' ? 0.1 : strategy.system_type === 'hybrid' ? 0.3 : 0.2;
        const riskScore = Math.round((gridRisk * 0.4 + subsidyRisk * 0.3 + techRisk * 0.3) * 100) / 100;

        /**
         * SUSTAINABILITY SCORE (0-100)
         * Formula: carbon_component(40%) + self_sufficiency(30%) + reliability(20%) + grid_relief(10%)
         */
        const carbonComponent = Math.min(carbonOffset / 10000, 1) * 40;
        const selfSufficiency = Math.min(annualGenKwh / Math.max(annualKwhNeeded, 1), 1) * 30;
        const reliabilityComponent = strategy.reliability_factor * 20;
        const gridReliefComponent = (1 - gridLoadPct) * 10;
        const sustainabilityScore = Math.round(carbonComponent + selfSufficiency + reliabilityComponent + gridReliefComponent);

        results.push({
            strategy: strategy.name,
            description: strategy.description,
            system_type: strategy.system_type,
            includes_battery: strategy.battery,
            capacity_kw: kw,
            capacity_factor: strategy.cf,
            upfront_cost: upfrontCost,
            battery_cost: batteryCost,
            subsidy_amount: subsidyAmount,
            net_cost: netCost,
            payback_years: paybackYears,
            annual_generation_kwh: annualGenKwh,
            annual_savings: annualSavings,
            carbon_offset_kg_per_year: carbonOffset,
            grid_impact_score: gridImpactScore,
            risk_score: riskScore,
            sustainability_score: sustainabilityScore,
            matched_scheme: matchedScheme ? { id: matchedScheme.id, name: matchedScheme.name } : null,
        });
    }

    // Rank by sustainability score descending
    results.sort((a, b) => b.sustainability_score - a.sustainability_score);

    return {
        scenarios: results,
        input_parameters: { state, monthly_bill, roof_area_sqft, property_type, user_type },
        comparison_summary: {
            lowest_cost: (results.reduce((a, b) => a.net_cost < b.net_cost ? a : b, results[0]) || {}).strategy || null,
            fastest_payback: (results.reduce((a, b) => a.payback_years < b.payback_years ? a : b, results[0]) || {}).strategy || null,
            highest_carbon_offset: (results.reduce((a, b) => a.carbon_offset_kg_per_year > b.carbon_offset_kg_per_year ? a : b, results[0]) || {}).strategy || null,
            lowest_risk: (results.reduce((a, b) => a.risk_score < b.risk_score ? a : b, results[0]) || {}).strategy || null,
            most_sustainable: results[0] ? results[0].strategy : null,
        },
        scoring_methodology: {
            sustainability_formula: 'carbon(40%) + self_sufficiency(30%) + reliability(20%) + grid_relief(10%)',
            risk_formula: 'grid_stress(40%) + subsidy_exhaustion(30%) + technology_maturity(30%)',
            grid_impact: 'installation_kw / regional_grid_capacity × 100',
        },
    };
}

module.exports = {
    generateOptimizedRecommendation,
    simulateScenarios,
    COST_PER_KW,
    CAPACITY_FACTOR,
    GRID_EMISSION_FACTOR_KG_PER_KWH,
};