/**
 * routes/citizen.js — Citizen-Facing Endpoints
 *
 * GET /api/citizen/action-pathway/:application_id — step-by-step status pathway
 * GET /api/citizen/my-applications/:user_id       — all applications for a user (with scheme names)
 */

const express = require('express');
const router = express.Router();
const { getDb } = require('../database');

/**
 * GET /api/citizen/action-pathway/:application_id
 *
 * Returns a 6-step pathway showing the citizen's journey for a specific application.
 * Maps the application's current status to which steps are completed / active / upcoming.
 *
 * Steps:
 *   1. Eligibility Check
 *   2. Apply for Subsidy
 *   3. Vendor Selection
 *   4. Installation
 *   5. Grid Connection
 *   6. Savings Begin
 *
 * Status mapping:
 *   submitted             → steps 1-2 completed, step 3 active
 *   under_review          → steps 1-2 completed, step 3 active
 *   approved              → steps 1-3 completed, step 4 active
 *   installation_scheduled → steps 1-4 completed, step 5 active
 */
router.get('/action-pathway/:application_id', (req, res) => {
    const db = getDb();
    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.application_id);
    if (!app) return res.status(404).json({ error: 'Application not found' });

    // Determine how many steps are completed based on application status
    const statusToCompletedSteps = {
        submitted: 2,
        under_review: 2,
        approved: 3,
        installation_scheduled: 4,
    };
    const completedSteps = statusToCompletedSteps[app.status] || 1;

    const stepTitles = [
        'Eligibility Check',
        'Apply for Subsidy',
        'Vendor Selection',
        'Installation',
        'Grid Connection',
        'Savings Begin',
    ];

    const steps = stepTitles.map((title, idx) => {
        const stepNum = idx + 1;
        let status;
        if (stepNum < completedSteps + 1) {
            status = 'completed';
        } else if (stepNum === completedSteps + 1) {
            status = 'active';
        } else {
            status = 'upcoming';
        }
        return { step: stepNum, title, status };
    });

    return res.json({
        application_id: app.id,
        application_status: app.status,
        steps,
    });
});

/**
 * GET /api/citizen/my-applications/:user_id
 * Returns all applications for a user with subsidy scheme names joined.
 */
router.get('/my-applications/:user_id', (req, res) => {
    const db = getDb();

    const apps = db.prepare(`
    SELECT a.*, s.name AS scheme_name, s.benefit_percentage AS scheme_benefit_pct,
           s.max_benefit_amount AS scheme_max_benefit
    FROM applications a
    LEFT JOIN subsidy_schemes s ON a.subsidy_scheme_id = s.id
    WHERE a.user_id = ?
    ORDER BY a.submitted_at DESC
  `).all(req.params.user_id);

    return res.json({ count: apps.length, applications: apps });
});

module.exports = router;