// GET /api/admin/analytics?days=7|28|90                      → Google Analytics summary for the admin page
// GET /api/admin/analytics?start=YYYY-MM-DD&end=YYYY-MM-DD   → the same for a custom date range
import { overLimit } from '../../lib/store.js';
import { getCatalog } from '../../lib/courses.js';
import { gaReady, siteReport, GaError } from '../../lib/ga.js';
import { allow, send, requireAdmin, clientIp } from '../../lib/http.js';

const RANGES = [7, 28, 90];
const cache = new Map(); // range → { at, data }; GA data is only refreshed every few minutes anyway
const MAX_DAYS = 730;

/** ?start=YYYY-MM-DD&end=YYYY-MM-DD → { start, end }; null when not given; an error message when invalid. */
function customRange(q = {}) {
  if (!q.start && !q.end) return null;
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s));
  if (!ok(q.start) || !ok(q.end)) return 'Pick a valid start and end date.';
  const days = (Date.parse(q.end) - Date.parse(q.start)) / 864e5 + 1;
  if (days < 1) return 'The start date must be on or before the end date.';
  if (days > MAX_DAYS) return `Pick a range of at most ${MAX_DAYS} days.`;
  if (Date.parse(q.start) > Date.now()) return 'The start date is in the future.';
  return { start: q.start, end: q.end };
}

export default async function handler(req, res) {
  if (!allow(req, res, ['GET'])) return;
  try {
    if (await overLimit(`adm:${clientIp(req)}`, 300, 900)) return send(res, 429, { error: 'Too many requests' });
    if (!requireAdmin(req, res)) return;
    if (!gaReady()) return send(res, 200, { configured: false });

    const range = customRange(req.query) ?? (RANGES.includes(Number(req.query?.days)) ? Number(req.query.days) : 28);
    if (typeof range === 'string') return send(res, 400, { error: range });
    const key = JSON.stringify(range);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 5 * 60e3 && req.query?.fresh !== '1') return send(res, 200, hit.data);

    const { courses } = await getCatalog();
    const names = Object.fromEntries(courses.map((c) => [c.code, c.name]));
    const data = { configured: true, generatedAt: new Date().toISOString(), ...(await siteReport(range, (code) => names[code] || '')) };
    cache.set(key, { at: Date.now(), data });
    send(res, 200, data);
  } catch (e) {
    if (e instanceof GaError) return send(res, 502, { error: e.message });
    console.error(e); send(res, 500, { error: e.message });
  }
}
