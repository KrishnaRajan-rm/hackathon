/**
 * api/index.js — Vercel Serverless Function Entry Point
 *
 * Exports the Express app as a serverless function handler.
 * On Vercel, the filesystem is read-only except /tmp, so
 * the SQLite database is initialized fresh in /tmp on each cold start.
 */

// Set Vercel environment flag before loading anything
process.env.VERCEL = process.env.VERCEL || '';

const app = require('../server');

module.exports = app;