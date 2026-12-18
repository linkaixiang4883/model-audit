/* model-audit — backend-only package (dashboard page retired in 0.8.0).
 *
 * The Model Audit view now lives in the desktop app (rail page /model-audit,
 * desktop/plugin.js). This inert bundle exists because the dashboard SPA
 * injects every discovered manifest's `entry` script unconditionally; shipping
 * a no-op file keeps the dashboard console clean (no 404) for a plugin whose
 * UI no longer ships a dashboard page.
 */
