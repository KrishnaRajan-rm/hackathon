/**
 * server.js — PowerPath AI Express Server
 *
 * Responsibilities:
 *   • Load environment variables
 *   • Initialize SQLite database & seed on first run
 *   • Mount all API route modules
 *   • Global error handling middleware
 *   • Log registered routes on startup
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');

const { initializeDatabase, isDatabaseEmpty } = require('./database');
const { seed } = require('./seed');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./swagger');

// ── Route modules ────────────────────────────────────────────
const recommendationRoutes = require('./routes/recommendation');
const regionsRoutes = require('./routes/regions');
const subsidiesRoutes = require('./routes/subsidies');
const installationsRoutes = require('./routes/installations');
const gridRoutes = require('./routes/grid');
const applicationsRoutes = require('./routes/applications');
const policiesRoutes = require('./routes/policies');
const adminRoutes = require('./routes/admin');
const farmerRoutes = require('./routes/farmer');
const citizenRoutes = require('./routes/citizen');

const app = express();
const PORT = process.env.PORT || 5000;

// ── Middleware ────────────────────────────────────────────────
app.use(cors()); // allow all origins (prototype)
app.use(bodyParser.json()); // parse JSON request bodies
app.use(bodyParser.urlencoded({ extended: true }));

// ── Serve Frontend Static Files ──────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// ── Swagger API Documentation ────────────────────────────────
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'PowerPath AI — API Documentation',
    swaggerOptions: {
        docExpansion: 'list',
        filter: true,
        tagsSorter: 'alpha',
        operationsSorter: 'method',
        persistAuthorization: true,
    },
}));

// ── Serve raw OpenAPI JSON spec ──────────────────────────────
app.get('/api-docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
});

// ── API Routes ───────────────────────────────────────────────
app.use('/api/recommendation', recommendationRoutes);
app.use('/api/regions', regionsRoutes);
app.use('/api/subsidies', subsidiesRoutes);
app.use('/api/installations', installationsRoutes);
app.use('/api/grid', gridRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/policies', policiesRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/farmer', farmerRoutes);
app.use('/api/citizen', citizenRoutes);

// ── 404 Handler ──────────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// ── Global Error Handler ─────────────────────────────────────
app.use((err, req, res, _next) => {
    console.error('[ERROR]', err.stack || err.message);
    const status = err.status || 500;
    res.status(status).json({ error: err.message || 'Internal server error' });
});

// ── Helper: Print all registered routes ──────────────────────
function listRoutes(app) {
    const routes = [];
    app._router.stack.forEach((middleware) => {
        if (middleware.route) {
            // Direct routes
            const methods = Object.keys(middleware.route.methods).map(m => m.toUpperCase()).join(',');
            routes.push(`  ${methods.padEnd(8)} ${middleware.route.path}`);
        } else if (middleware.name === 'router' && middleware.handle.stack) {
            // Router-level middleware
            const prefix = middleware.regexp.source
                .replace('\\/?', '')
                .replace('(?=\\/|$)', '')
                .replace(/\\\//g, '/')
                .replace(/\^/g, '')
                .replace(/\?/g, '');

            middleware.handle.stack.forEach((handler) => {
                if (handler.route) {
                    const methods = Object.keys(handler.route.methods).map(m => m.toUpperCase()).join(',');
                    routes.push(`  ${methods.padEnd(8)} ${prefix}${handler.route.path}`);
                }
            });
        }
    });
    return routes;
}

// ── Start Server ─────────────────────────────────────────────
function start() {
    // 1. Initialize database tables
    initializeDatabase();

    // 2. Seed if empty
    if (isDatabaseEmpty()) {
        console.log('[INIT] Empty database detected — running seed...');
        seed();
    } else {
        console.log('[INIT] Database already has data — skipping seed.');
    }

    // 3. Start listening (only when not running on Vercel serverless)
    if (!process.env.VERCEL) {
        app.listen(PORT, () => {
            console.log(`\n🚀 PowerPath AI server running on http://localhost:${PORT}\n`);
            console.log(`📖 API Docs: http://localhost:${PORT}/api-docs\n`);
            const routes = listRoutes(app);
            console.log(`📋 Registered routes (${routes.length}):`);
            routes.forEach(r => console.log(r));
            console.log('');
        });
    }
}

start();

module.exports = app; // export for Vercel serverless & testing