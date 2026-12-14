// Redeem-code API for the 星光圣诞树 generator.
//   POST /api/redeem  {"code": "XMAS-K7P3-Q9MD", "device": "<random id from the browser>"}
//   → {"ok": true} | {"ok": false, "error": "format" | "invalid" | "revoked" | "devices" | "rate"}
// A code unlocks exporting on up to MAX_DEVICES browsers; the same browser can check it again any time.
// Run:  node server/redeem-server.mjs      (settings below come from environment variables)
import http from 'node:http';
import { withDb, normalize, looksValid, hashCode } from './store.mjs';

const PORT = +process.env.PORT || 8787;
const HOST = process.env.HOST || '127.0.0.1';          // behind nginx: keep it on localhost
const MAX_DEVICES = +process.env.MAX_DEVICES || 2;      // one purchase works on this many browsers
const ALLOW_ORIGIN = process.env.ALLOW_ORIGIN || '';    // only needed if the page lives on another domain
const TRUST_PROXY = process.env.TRUST_PROXY === '1';    // read the visitor IP from nginx's X-Real-IP

// at most 10 wrong codes per IP per 10 minutes, so codes cannot be guessed by brute force
const FAIL_LIMIT = 10, FAIL_WINDOW = 10 * 60 * 1000;
const fails = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (fails.get(ip) || []).filter((t) => now - t < FAIL_WINDOW);
  fails.set(ip, list);
  return list.length >= FAIL_LIMIT;
}
function noteFail(ip) { const l = fails.get(ip) || []; l.push(Date.now()); fails.set(ip, l); }
setInterval(() => { const now = Date.now(); for (const [ip, l] of fails) if (!l.some((t) => now - t < FAIL_WINDOW)) fails.delete(ip); }, 60000).unref();

function send(res, status, body) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (ALLOW_ORIGIN) Object.assign(headers, { 'Access-Control-Allow-Origin': ALLOW_ORIGIN, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' });
  res.writeHead(status, headers);
  res.end(body === null ? '' : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 4096) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function redeem(codeIn, deviceIn) {
  const code = normalize(codeIn);
  const device = String(deviceIn || '').slice(0, 64);
  if (!looksValid(code) || device.length < 8) return { ok: false, error: 'format' };
  const h = hashCode(code);
  return withDb((db) => {
    const rec = db.codes[h];
    if (!rec) return { ok: false, error: 'invalid' };
    if (rec.revoked) return { ok: false, error: 'revoked' };
    rec.devices = rec.devices || [];
    if (!rec.devices.includes(device)) {
      if (rec.devices.length >= MAX_DEVICES) return { ok: false, error: 'devices' };
      rec.devices.push(device);
      rec.firstUsed = rec.firstUsed || new Date().toISOString();
    }
    rec.lastUsed = new Date().toISOString();
    rec.checks = (rec.checks || 0) + 1;
    return { ok: true };
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (url.pathname === '/api/health') return send(res, 200, { ok: true });
  if (url.pathname !== '/api/redeem' || req.method !== 'POST') return send(res, 404, { ok: false, error: 'not_found' });
  const ip = (TRUST_PROXY && req.headers['x-real-ip']) || req.socket.remoteAddress || '?';
  if (rateLimited(ip)) return send(res, 429, { ok: false, error: 'rate' });
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { ok: false, error: 'format' }); }
  let result;
  try { result = redeem(body.code, body.device); }
  catch (e) { console.error(e); return send(res, 500, { ok: false, error: 'server' }); }
  if (!result.ok && result.error !== 'devices') noteFail(ip);
  send(res, 200, result);
});

if (process.argv[1] && process.argv[1].endsWith('redeem-server.mjs')) {
  server.listen(PORT, HOST, () => console.log(`兑换码服务已启动：http://${HOST}:${PORT}/api/redeem（每个码最多 ${MAX_DEVICES} 台电脑）`));
}
