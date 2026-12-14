// Redeem-code storage shared by the API server and the command-line tool.
// Codes are never stored in plain text: only an HMAC of each code, keyed by a secret
// that is created on first use and kept next to the data.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = path.resolve(process.env.REDEEM_DATA || new URL('./data', import.meta.url).pathname);
const DB = path.join(DATA_DIR, 'codes.json');
const SECRET = path.join(DATA_DIR, 'secret.key');
const LOCK = path.join(DATA_DIR, '.lock');

// letters and digits that are hard to mix up when typed by hand (no 0/O, 1/I/L)
export const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const PREFIX = 'XMAS';

function ensureDir() { fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 }); }

function secret() {
  ensureDir();
  if (!fs.existsSync(SECRET)) fs.writeFileSync(SECRET, crypto.randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  return fs.readFileSync(SECRET, 'utf8').trim();
}

export function normalize(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
export function pretty(norm) {
  return norm.replace(/^(.{4})(.{4})(.{4})$/, '$1-$2-$3');
}
export function looksValid(norm) {
  return norm.length === 12 && norm.startsWith(PREFIX) && [...norm.slice(4)].every((c) => ALPHABET.includes(c));
}
export function hashCode(norm) {
  return crypto.createHmac('sha256', secret()).update(norm).digest('hex');
}
export function randomCode() {
  let s = PREFIX;
  const bytes = crypto.randomBytes(8);
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return s;
}

function sleepSync(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }

// read-modify-write under a lock file, so the server and the CLI never overwrite each other
export function withDb(fn) {
  ensureDir();
  let fd = null;
  for (let i = 0; i < 200 && fd === null; i++) {
    try { fd = fs.openSync(LOCK, 'wx'); }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try { if (Date.now() - fs.statSync(LOCK).mtimeMs > 10000) fs.unlinkSync(LOCK); } catch { /* gone already */ }
      sleepSync(10);
    }
  }
  if (fd === null) throw new Error('数据文件被占用，请稍后再试');
  try {
    const db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, 'utf8')) : { codes: {} };
    const before = JSON.stringify(db);
    const out = fn(db);
    const after = JSON.stringify(db);
    if (after !== before) {
      const tmp = DB + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db, null, 1), { mode: 0o600 });
      fs.renameSync(tmp, DB);
    }
    return out;
  } finally {
    fs.closeSync(fd);
    try { fs.unlinkSync(LOCK); } catch { /* ignore */ }
  }
}
