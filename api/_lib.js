// Shared helpers: auth tokens, password hashing, storage (Neon Postgres if configured, else Vercel Blob).
import crypto from 'node:crypto';
import { put as _put, get as _get, del as _del, list as _list } from '@vercel/blob';
import fs from 'node:fs';
import path from 'node:path';
// Local development backend (BUA_LOCAL=1): JSON + files under .data/
const LOCAL = () => process.env.BUA_LOCAL === '1' && !process.env.BLOB_READ_WRITE_TOKEN;
const LD = () => path.join(process.cwd(), '.data');
function lpath(p) { const f = path.join(LD(), p); fs.mkdirSync(path.dirname(f), { recursive: true }); return f; }
async function put(p, data, o = {}) { if (!LOCAL()) return _put(p, data, o); const f = lpath(p); if (!o.allowOverwrite && !o.ifMatch && fs.existsSync(f)) throw new Error('This blob already exists'); if (o.ifMatch && fs.existsSync(f) && String(fs.statSync(f).mtimeMs) !== o.ifMatch) throw new Error('precondition'); fs.writeFileSync(f, data); fs.writeFileSync(f + '.type', o.contentType || ''); return { pathname: p, etag: String(fs.statSync(f).mtimeMs) }; }
async function get(p, o = {}) { if (!LOCAL()) return _get(p, o); const f = lpath(p); if (!fs.existsSync(f)) return null; const b = fs.readFileSync(f); return { stream: new Blob([b]).stream(), blob: { etag: String(fs.statSync(f).mtimeMs), contentType: fs.existsSync(f + '.type') ? fs.readFileSync(f + '.type', 'utf8') : null } }; }
async function del(p) { if (!LOCAL()) return _del(p); for (const x of [].concat(p)) { try { fs.unlinkSync(lpath(x)); fs.rmSync(lpath(x) + '.type', { force: true }); } catch {} } }
async function list(o = {}) { if (!LOCAL()) return _list(o);
  const out = []; const walk = d => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (!f.endsWith('.type')) out.push(path.relative(LD(), f).split(path.sep).join('/')); } };
  walk(LD()); return { blobs: out.filter(x => x.startsWith(o.prefix || '')).sort().map(pathname => ({ pathname })), hasMore: false }; }

export const COLS = ['tasks','requests','messages','notifications','standups','activities','meetings','kpis','accounts','settings','deanReports','letters','evidence','courses','surveys','theses','advising','archive','circulars','cmeetings','presence','mposts','risks','obligations','timesheets','files'];
const SECRET = () => process.env.AUTH_SECRET || process.env.BLOB_READ_WRITE_TOKEN || 'dev-secret';

// ---------- http ----------
export async function body(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8'); try { return JSON.parse(raw || '{}'); } catch { return {}; }
}
export const send = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); };

// ---------- tokens ----------
const b64u = b => Buffer.from(b).toString('base64url');
export function sign(payload, ttlSec = 60 * 60 * 24 * 14) {
  const p = b64u(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const s = crypto.createHmac('sha256', SECRET()).update(p).digest('base64url');
  return p + '.' + s;
}
export function verify(tok) {
  if (!tok || typeof tok !== 'string' || !tok.includes('.')) return null;
  const [p, s] = tok.split('.');
  const e = crypto.createHmac('sha256', SECRET()).update(p).digest('base64url');
  if (s.length !== e.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(e))) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.exp > Date.now() / 1000 ? o : null; } catch { return null; }
}
export function cookie(req, name) { const m = (req.headers.cookie || '').match(new RegExp('(?:^|; )' + name + '=([^;]+)')); return m ? decodeURIComponent(m[1]) : null; }
export function session(req) {
  const h = req.headers.authorization || ''; const t = h.startsWith('Bearer ') ? h.slice(7) : cookie(req, 'bua_t');
  const s = verify(t); return s && s.id ? s : null;
}
export function hashPw(pw, salt = crypto.randomBytes(16).toString('hex')) { return { salt, hash: crypto.scryptSync(String(pw), salt, 64).toString('hex') }; }
export function checkPw(pw, rec) { if (!rec) return false; const h = crypto.scryptSync(String(pw), rec.salt, 64); const e = Buffer.from(rec.hash, 'hex'); return h.length === e.length && crypto.timingSafeEqual(h, e); }

// ---------- storage ----------
const PG_URL = () => process.env.DATABASE_URL || process.env.POSTGRES_URL;
let _sql = null, _ready = false;
async function pg() {
  if (!_sql) { const { neon } = await import('@neondatabase/serverless'); _sql = neon(PG_URL()); }
  if (!_ready) { await _sql`create table if not exists docs (col text not null, id text not null, data jsonb, updated bigint not null, deleted boolean default false, primary key (col, id))`; _ready = true; }
  return _sql;
}
export const backend = () => PG_URL() ? 'postgres' : (process.env.BLOB_READ_WRITE_TOKEN || LOCAL()) ? 'blob' : null;

// Blob layout: db/<col>.json = {docs:{id:doc}}, db/_meta.json = {revs:{col:n}}
// Each blob JSON carries a write counter (_v). Reads right after a write can return an older copy, so every
// instance remembers the newest copy it has seen and keeps whichever of the two has the higher counter.
const seen = {};
async function bget(path) {
  let remote = { data: null, etag: null };
  try { const r = await get(path, { access: 'private', useCache: false });
    if (r) { const txt = await new Response(r.stream).text(); remote = { data: JSON.parse(txt || 'null'), etag: r.blob.etag }; } }
  catch (e) { if (!/not.?found/i.test(String(e?.message || e?.name))) throw e; }
  const mine = seen[path];
  if (mine && (!remote.data || (mine.data?._v || 0) > (remote.data?._v || 0))) return mine;
  if (remote.data) seen[path] = remote;
  return remote;
}
async function bput(path, data, etag) {
  const opts = { access: 'private', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60 };
  if (etag) opts.ifMatch = etag; else opts.allowOverwrite = false;
  const r = await put(path, JSON.stringify(data), opts);
  if (r?.etag) seen[path] = { data, etag: r.etag };
  return r;
}
// Versioned storage: every write creates a NEW immutable file db/v2/<col>/<version>.json (never overwritten, so a cache
// can never serve an old copy of it). The newest version is found through list(), which reads the store's index,
// not the CDN. Two writers racing for the same version number: the second gets "already exists" and retries on top.
// Old single-file data (db/<col>.json) is read once as the starting point.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VPAD = n => String(n).padStart(10, '0');
const vdir = base => base.replace(/^db\//, 'db/v2/') + '/'; // db/s_req -> db/v2/s_req/  (plain path characters only)
const vdata = new Map();          // pathname -> parsed JSON (immutable, safe to cache)
let vindex = { at: 0, map: null }; // base -> [{v, pathname}] sorted, short-lived for reads
function vparse(blobs, into = new Map()) {
  for (const b of blobs) { const m = b.pathname.match(/^db\/v2\/(.+)\/(\d+)\.json$/); if (!m) continue; const key = 'db/' + m[1], a = into.get(key) || []; a.push({ v: +m[2], pathname: b.pathname }); into.set(key, a); }
  for (const a of into.values()) a.sort((x, y) => x.v - y.v); return into;
}
async function vlistAll() {
  if (vindex.map && Date.now() - vindex.at < 700) return vindex.map;
  const blobs = []; let cursor; do { const r = await list({ prefix: 'db/v2/', limit: 1000, cursor }); blobs.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  vindex = { at: Date.now(), map: vparse(blobs) }; return vindex.map;
}
async function vlist(base) { const blobs = []; let cursor; do { const r = await list({ prefix: vdir(base), limit: 1000, cursor }); blobs.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor); return vparse(blobs).get(base) || []; }
async function vfetch(pathname) {
  if (vdata.has(pathname)) return vdata.get(pathname);
  for (let i = 0; i < 6; i++) {
    const r = await get(pathname, { access: 'private', useCache: false }).catch(e => { if (/not.?found/i.test(String(e?.message || e?.name))) return null; throw e; });
    if (r && r.stream) { const d = JSON.parse(await new Response(r.stream).text() || 'null'); vdata.set(pathname, d); if (vdata.size > 300) vdata.delete(vdata.keys().next().value); return d; }
    await sleep(120 * (i + 1)); // a just-written version can take a moment to become readable
  }
  throw new Error('version not readable: ' + pathname);
}
async function vget(path, fresh = false) {
  const base = path.replace(/\.json$/, ''); const vs = fresh ? await vlist(base) : ((await vlistAll()).get(base) || []);
  if (vs.length) { const last = vs.at(-1); return { data: await vfetch(last.pathname), v: last.v, vs }; }
  const { data } = await bget(path); return { data, v: data?._v || 0, vs }; // first use: old single-file data
}
async function bmutate(path, fn, empty) {
  const base = path.replace(/\.json$/, '');
  for (let i = 0; i < 12; i++) {
    const { data, v, vs } = await vget(path, true);
    const next = fn(structuredClone(data || empty)); next._v = v + 1;
    const pathname = `${vdir(base)}${VPAD(v + 1)}.json`;
    try {
      await put(pathname, JSON.stringify(next), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: false, cacheControlMaxAge: 31536000 });
      vdata.set(pathname, next);
      if (vindex.map) { const a = (vindex.map.get(base) || []).concat({ v: v + 1, pathname }); vindex.map.set(base, a); }
      const old = vs.filter(x => x.v < v + 1 - 4).map(x => x.pathname); if (old.length) del(old).catch(() => {}); // keep the last few versions
      return next;
    } catch (e) {
      if (i === 11) throw e;
      await sleep(Math.min(1200, 60 * 2 ** i) * (0.6 + Math.random() * 0.8));
    }
  }
}
let metaCache = { at: 0, v: null };
async function metaRevs() {
  if (Date.now() - metaCache.at < 1500 && metaCache.v) return metaCache.v;
  const { data } = await vget('db/_meta.json'); metaCache = { at: Date.now(), v: data?.revs || {} }; return metaCache.v;
}
const colCache = {};

// Returns {cursor, cols:{col:[docs]}} — only collections changed since cursor
export async function readChanged(cursor) {
  const be = backend();
  if (be === 'postgres') {
    const sql = await pg(); const since = Number(cursor) || 0;
    const rows = await sql`select col, max(updated) as m from docs group by col`;
    const changed = rows.filter(r => Number(r.m) > since).map(r => r.col);
    const out = {}; let max = since;
    rows.forEach(r => { max = Math.max(max, Number(r.m)); });
    if (!since) COLS.forEach(c => out[c] = []);
    for (const c of changed) { if (c.startsWith('_')) continue; const d = await sql`select data from docs where col = ${c} and not deleted`; out[c] = d.map(x => x.data); }
    return { cursor: String(max), cols: out };
  }
  const revs = await metaRevs(); let prev = {}; try { prev = cursor ? JSON.parse(cursor) : {}; } catch {}
  const out = {}; const first = !cursor;
  for (const c of COLS) {
    const r = revs[c] || 0;
    if (first || r !== (prev[c] || 0)) {
      if (!r) { out[c] = []; continue; }
      if (colCache[c]?.rev === r) { out[c] = colCache[c].docs; continue; }
      const { data } = await vget(`db/${c}.json`); const docs = Object.values(data?.docs || {}); colCache[c] = { rev: r, docs }; out[c] = docs;
    }
  }
  return { cursor: JSON.stringify(revs), cols: out };
}
export async function writeDoc(col, id, doc) {
  const be = backend();
  if (be === 'postgres') { const sql = await pg(); const now = Date.now();
    if (doc === null) await sql`update docs set deleted = true, updated = ${now} where col = ${col} and id = ${id}`;
    else await sql`insert into docs (col, id, data, updated, deleted) values (${col}, ${id}, ${JSON.stringify(doc)}, ${now}, false) on conflict (col, id) do update set data = excluded.data, updated = excluded.updated, deleted = false`;
    return; }
  await bmutate(`db/${col}.json`, d => { d.docs = d.docs || {}; if (doc === null) delete d.docs[id]; else d.docs[id] = doc; return d; }, { docs: {} });
  if (!/^_?s_/.test(col)) { await bmutate('db/_meta.json', m => { m.revs = m.revs || {}; m.revs[col] = (m.revs[col] || 0) + 1; return m; }, { revs: {} }); metaCache.at = 0; }
}
// Write several docs of one collection at once (one storage round-trip on Blob). keep(doc) prunes old docs in the same write.
export async function writeMany(col, docs, keep) {
  const be = backend();
  if (be === 'postgres') { for (const d of docs) await writeDoc(col, d.id, d); return; }
  await bmutate(`db/${col}.json`, d => { d.docs = d.docs || {}; if (keep) for (const [k, v] of Object.entries(d.docs)) if (!keep(v)) delete d.docs[k]; for (const x of docs) d.docs[x.id] = x; return d; }, { docs: {} });
  if (!/^_?s_/.test(col)) { await bmutate('db/_meta.json', m => { m.revs = m.revs || {}; m.revs[col] = (m.revs[col] || 0) + 1; return m; }, { revs: {} }); metaCache.at = 0; }
}
export async function readCol(col) {
  const be = backend();
  if (be === 'postgres') { const sql = await pg(); return (await sql`select data from docs where col = ${col} and not deleted`).map(x => x.data); }
  const { data } = await vget(`db/${col}.json`); return Object.values(data?.docs || {});
}
export async function readOne(col, id) {
  const be = backend();
  if (be === 'postgres') { const sql = await pg(); const r = await sql`select data from docs where col = ${col} and id = ${id} and not deleted`; return r[0]?.data || null; }
  const { data } = await vget(`db/${col}.json`); return data?.docs?.[id] || null;
}
export { put as blobPut, get as blobGet, del as blobDel };
