/**
 * routes/grid.js — Grid Monitoring & Simulation
 *
 * GET  /api/grid/live               — live load/capacity/headroom for all regions
 * GET  /api/grid/stats/stress-index — overall grid stress index
 * GET  /api/grid/:region_id/24h     — 24-hour load profile for one region
 * POST /api/grid/simulate-update    — randomly vary load ±5% (simulate real-time)
 */

const express = require('express');
const router = express.Router();
const { getDb } = require('../database');
const { predictGridStress } = require('../services/forecast');

/**
 * GET /api/grid/live
 * For every region, return current load, capacity, headroom, and risk level.
 * Risk thresholds: <60% low, 60-80% medium, 80-90% high, >90% critical
 */
router.get('/live', (req, res) => {
    const db = getDb();
    const regions = db.prepare('SELECT * FROM regions').all();

    const liveData = regions.map(r => {
        const loadPct = r.grid_capacity_kw > 0 ?
            Math.round((r.current_load_kw / r.grid_capacity_kw) * 1000) / 10 :
            0;

        let risk_level;
        if (loadPct < 60) risk_level = 'low';
        else if (loadPct < 80) risk_level = 'medium';
        else if (loadPct < 90) risk_level = 'high';
        else risk_level = 'critical';

        return {
            region_id: r.id,
            name: r.name,
            state: r.state,
            current_load_kw: r.current_load_kw,
            grid_capacity_kw: r.grid_capacity_kw,
            headroom_kw: r.grid_capacity_kw - r.current_load_kw,
            load_percent: loadPct,
            risk_level,
        };
    });

    return res.json({ regions: liveData });
});

/**
 * GET /api/grid/stats/stress-index
 * Returns the average load % across all regions as a single number.
 */
router.get('/stats/stress-index', (req, res) => {
    const db = getDb();
    const result = db.prepare(`
    SELECT ROUND(AVG(current_load_kw * 100.0 / grid_capacity_kw), 1) AS stress_index
    FROM regions
    WHERE grid_capacity_kw > 0
  `).get();

    return res.json({ stress_index: result.stress_index || 0 });
});

/**
 * GET /api/grid/predict-6h
 * 6-hour predictive grid stress forecast using EWMA + seasonal decomposition.
 * Query: ?region_id=REG-MH-PUNE (optional — defaults to all regions)
 *
 * Model: Exponentially-weighted moving average on last 24h readings,
 * then seasonal multipliers (POSOCO-based Indian demand curve) applied
 * per future hour. Linear regression trend factor for momentum.
 *
 * See services/forecast.js for full methodology.
 */
router.get('/predict-6h', (req, res) => {
    const { region_id } = req.query;
    const result = predictGridStress(region_id || null);
    return res.json(result);
});

/**
 * GET /api/grid/:region_id/24h
 * Returns 24 hourly grid readings for a specific region.
 */
router.get('/:region_id/24h', (req, res) => {
    const db = getDb();

    // Check region exists
    const region = db.prepare('SELECT * FROM regions WHERE id = ?').get(req.params.region_id);
    if (!region) return res.status(404).json({ error: 'Region not found' });

    const readings = db.prepare(`
    SELECT * FROM grid_readings
    WHERE region_id = ?
    ORDER BY hour ASC
  `).all(req.params.region_id);

    return res.json({
        region_id: region.id,
        region_name: region.name,
        readings,
    });
});

/**
 * POST /api/grid/simulate-update
 * Randomly vary each region's current_load_kw by ±5%.
 * Simulates real-time grid fluctuation for frontend polling.
 */
router.post('/simulate-update', (req, res) => {
    const db = getDb();
    const regions = db.prepare('SELECT id, current_load_kw, grid_capacity_kw FROM regions').all();

    const updateStmt = db.prepare('UPDATE regions SET current_load_kw = ? WHERE id = ?');

    const updatedRegions = [];
    const updateTransaction = db.transaction(() => {
        for (const r of regions) {
            // Random variation: ±5%
            const variation = 1 + (Math.random() * 0.1 - 0.05); // 0.95 to 1.05
            let newLoad = Math.round(r.current_load_kw * variation);
            // Ensure load doesn't exceed capacity or go below 0
            newLoad = Math.max(0, Math.min(newLoad, r.grid_capacity_kw));
            updateStmt.run(newLoad, r.id);
            updatedRegions.push({
                region_id: r.id,
                previous_load_kw: r.current_load_kw,
                new_load_kw: newLoad,
                capacity_kw: r.grid_capacity_kw,
            });
        }
    });

    updateTransaction();

    return res.json({
        message: 'Grid load simulated for all regions',
        updated: updatedRegions,
    });
});

module.exports = router;