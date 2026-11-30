import { body, send, sign, verify, cookie, hashPw, checkPw, readOne, readCol, writeDoc, writeMany, backend } from './_lib.js';
import { handle } from './_score.js';
import crypto from 'node:crypto';

const store = { readOne, readCol, writeDoc, writeMany };
// Automatic WhatsApp notifications (WhatsApp Business Cloud API). Active only when WA_TOKEN and WA_PHONE_ID are set.
// Messages to members who have not written to the number in the last 24h must use an approved template:
// set WA_TEMPLATE (a template with one body variable {{1}}) and WA_LANG (default "ar").
async function waPush(user, text) {
  const tpl = process.env.WA_TEMPLATE;
  const payload = tpl
    ? { messaging_product: 'whatsapp', to: user.phone, type: 'template', template: { name: tpl, language: { code: process.env.WA_LANG || 'ar' }, components: [{ type: 'body', parameters: [{ type: 'text', text }] }] } }
    : { messaging_product: 'whatsapp', to: user.phone, type: 'text', text: { body: text + (process.env.SITE_URL ? '\n' + process.env.SITE_URL : '') } };
  const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WA_PHONE_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('WhatsApp ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
const hp = { hash: async pw => hashPw(pw), check: async (pw, rec) => checkPw(pw, rec), adminPw: process.env.S_ADMIN_PASSWORD || '', tag: async v => crypto.createHash('sha256').update('bs:' + v).digest('hex').slice(0, 16),
  push: process.env.WA_TOKEN && process.env.WA_PHONE_ID ? waPush : null };
const attempts = new Map();
const ck = (t, age) => `bs_t=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  if (!backend()) return send(res, 503, { error: 'no_storage' });
  const b = await body(req); const act = String(b.act || '');
  const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0];
  if (act === 'login') { const k = ip + '|' + String(b.user).toLowerCase(); if ((attempts.get(k) || 0) > 6) return send(res, 429, { error: 'too_many' }); }
  const tok = cookie(req, 'bs_t'); const s = tok ? verify(tok) : null;
  try {
    const r = await handle(store, hp, s?.sid || null, act, b);
    if (act === 'login') { const k = ip + '|' + String(b.user).toLowerCase(); if (r.status === 200) attempts.delete(k); else attempts.set(k, (attempts.get(k) || 0) + 1); }
    if ('session' in r) res.setHeader('Set-Cookie', r.session ? ck(sign({ sid: r.session }, 60 * 60 * 12), 60 * 60 * 12) : ck('', 0));
    return send(res, r.status, r.body);
  } catch (e) { console.error('api/s', act, e); return send(res, 500, { error: 'server', detail: String(e.message || e) }); }
}
