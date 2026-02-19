/**
 * routes/regions.js — Region Management
 *
 * GET    /api/regions                  — list all regions (filterable)
 * GET    /api/regions/stats/summary    — aggregate statistics
 * GET    /api/regions/:id              — single region detail + grid status
 * PATCH  /api/regions/:id/flag-priority — toggle priority flag
 */

const express = require('express');
const router = express.Router();
const { getDb } = require('../database');

/**
 * GET /api/regions/stats/summary
 * Aggregate: total count, avg readiness, count by type, count by priority
 * NOTE: this must be defined BEFORE the /:id route to avoid matching "stats" as an id
 */
router.get('/stats/summary', (req, res) => {
    const db = getDb();

    const total = db.prepare('SELECT COUNT(*) AS cnt FROM regions').get().cnt;
    const avgReadiness = db.prepare('SELECT ROUND(AVG(readiness_score), 1) AS avg FROM regions').get().avg;

    const byType = db.prepare(
        `SELECT region_type, COUNT(*) AS count FROM regions GROUP BY region_type`
    ).all();

    const byPriority = db.prepare(
        `SELECT priority_level, COUNT(*) AS count FROM regions GROUP BY priority_level`
    ).all();

    const flaggedCount = db.prepare(
        `SELECT COUNT(*) AS cnt FROM regions WHERE is_priority_flagged = 1`
    ).get().cnt;

    return res.json({
        total_regions: total,
        avg_readiness_score: avgReadiness,
        by_type: byType,
        by_priority: byPriority,
        priority_flagged_count: flaggedCount,
    });
});

/**
 * GET /api/regions
 * Query params: ?type=urban&priority=high&state=Maharashtra
 */
router.get('/', (req, res) => {
    const db = getDb();
    const { type, priority, state } = req.query;

    let sql = 'SELECT * FROM regions WHERE 1=1';
    const params = [];

    if (type) {
        sql += ' AND region_type = ?';
        params.push(type);
    }
    if (priority) {
        sql += ' AND priority_level = ?';
        params.push(priority);
    }
    if (state) {
        sql += ' AND state = ?';
        params.push(state);
    }

    sql += ' ORDER BY readiness_score DESC';
    const rows = db.prepare(sql).all(...params);
    return res.json({ count: rows.length, regions: rows });
});

/**
 * GET /api/regions/:id
 * Returns full region detail plus current grid load status
 */
router.get('/:id', (req, res) => {
    const db = getDb();
    const region = db.prepare('SELECT * FROM regions WHERE id = ?').get(req.params.id);
    if (!region) return res.status(404).json({ error: 'Region not found' });

    // Compute live grid status
    const loadPct = region.grid_capacity_kw > 0 ?
        Math.round((region.current_load_kw / region.grid_capacity_kw) * 1000) / 10 :
        0;
    let risk_level;
    if (loadPct < 60) risk_level = 'low';
    else if (loadPct < 80) risk_level = 'medium';
    else if (loadPct < 90) risk_level = 'high';
    else risk_level = 'critical';

    return res.json({
        ...region,
        grid_status: {
            load_percent: loadPct,
            headroom_kw: region.grid_capacity_kw - region.current_load_kw,
            risk_level,
        },
    });
});

/**
 * PATCH /api/regions/:id/flag-priority
 * Toggle is_priority_flagged; if flagged → set priority_level to 'high'
 */
router.patch('/:id/flag-priority', (req, res) => {
    const db = getDb();
    const region = db.prepare('SELECT * FROM regions WHERE id = ?').get(req.params.id);
    if (!region) return res.status(404).json({ error: 'Region not found' });

    const newFlag = region.is_priority_flagged ? 0 : 1;
    const newPriority = newFlag ? 'high' : region.priority_level; // only elevate when flagging

    db.prepare(
        `UPDATE regions SET is_priority_flagged = ?, priority_level = ? WHERE id = ?`
    ).run(newFlag, newPriority, region.id);

    const updated = db.prepare('SELECT * FROM regions WHERE id = ?').get(region.id);
    return res.json({ message: newFlag ? 'Region flagged as priority' : 'Priority flag removed', region: updated });
});

module.exports = router;