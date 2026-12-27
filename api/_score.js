// Shared core for the simplified system — used by the server (api/s.js) and by the in-browser demo store.
export const MODS = [
  { k: 'req', n: 'الطلبات وخط السير', ap: true, g: 'العمل اليومي' },
  { k: 'task', n: 'المتابعة والمهام', g: 'العمل اليومي' },
  { k: 'meet', n: 'الاجتماعات', g: 'العمل اليومي' },
  { k: 'com', n: 'اللجان', g: 'التنظيم' },
  { k: 'dec', n: 'القرارات والتعاميم', g: 'التنظيم' },
  { k: 'let', n: 'الخطابات', ap: true, g: 'التنظيم' },
  { k: 'pol', n: 'الأدلة والسياسات', g: 'التنظيم' },
  { k: 'kpi', n: 'مؤشرات الأداء', g: 'الأداء' },
  { k: 'rep', n: 'التقارير', viewOnly: true, g: 'الأداء' }
];
export const PRESETS = {
  full: { n: 'صلاحيات كاملة', p: () => Object.fromEntries(MODS.map(m => [m.k, { v: 1, a: m.viewOnly ? 0 : 1, e: m.viewOnly ? 0 : 1, d: m.viewOnly ? 0 : 1, ap: m.ap ? 1 : 0 }])) },
  lead: { n: 'قيادي (رئيس القسم)', p: () => Object.fromEntries(MODS.map(m => [m.k, { v: 1, a: m.viewOnly ? 0 : 1, e: m.viewOnly ? 0 : 1, d: m.k === 'req' ? 1 : 0, ap: m.ap ? 1 : 0 }])) },
  staff: { n: 'موظف / عضو', p: () => ({ req: { v: 1, a: 1, e: 0, d: 0, ap: 0 }, task: { v: 1, a: 0, e: 0, d: 0 }, meet: { v: 1, a: 0, e: 0, d: 0 }, com: { v: 1 }, dec: { v: 1 }, let: { v: 0 }, pol: { v: 1 }, kpi: { v: 1, a: 0, e: 0, d: 0 }, rep: { v: 0 } }) },
  view: { n: 'اطلاع فقط', p: () => Object.fromEntries(MODS.map(m => [m.k, { v: m.k === 'rep' ? 0 : 1, a: 0, e: 0, d: 0, ap: 0 }])) }
};
const COL = { req: 's_req', task: 's_task', kpi: 's_kpi', meet: 's_meet', com: 's_com', dec: 's_dec', let: 's_let', pol: 's_pol', act: 's_act', cdoc: 's_cdoc', crep: 's_crep' };
// ---- committees (Scrum of Scrums): each committee is a team; its chair, rapporteurs (secs) and members hold roles inside it only ----
export const CMODS = ['act', 'cdoc', 'crep']; // activities & evidence, annual plan / regulations, periodic reports
export const TSTAT = ['لم تبدأ', 'جارية', 'قيد المراجعة', 'مكتملة'];
export const EVALW0 = { qty: 25, wt: 25, time: 25, qual: 25 };
export const cIds = v => String(v || '').split(',').filter(Boolean);
// role of user u inside committee c: head (head of department = system administrator) | chair | sec (rapporteur) | member | ''
export const comRole = (u, c) => !u || !c ? '' : u.admin ? 'head' : c.chair === u.id ? 'chair' : cIds(c.secs).includes(u.id) ? 'sec' : cIds(c.members).includes(u.id) ? 'member' : '';
export const isMgr = r => r === 'head' || r === 'chair' || r === 'sec';
export const comMembers = c => c ? [...new Set([c.chair, ...cIds(c.secs), ...cIds(c.members)].filter(Boolean))] : [];
const FILE_OK = /^(application\/pdf|image\/(png|jpe?g|gif|webp)|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|application\/vnd\.ms-(excel|powerpoint)|text\/plain|text\/csv)$/;
const sanFiles = v => (Array.isArray(v) ? v : []).filter(f => f && /^f_[a-z0-9]+$/.test(f.id)).slice(0, 300).map(f => ({ id: f.id, name: clean(f.name, 120), type: clean(f.type, 120), size: +f.size || 0 }));
export const httpsUrl = v => { const u = String(v ?? '').trim().slice(0, 800); return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
const sanLinks = v => (Array.isArray(v) ? v : []).slice(0, 200).map(l => ({ name: clean(l?.name, 160), url: httpsUrl(l?.url) })).filter(l => l.url);
export const FLOW = ['تقديم الطلب', 'عند رئيس القسم', 'معتمد'];
export const PENDING = ['عند رئيس القسم'];
// The dean stage was removed (v10.3): approval ends with the head of department. Records saved before that are shown
// in the new path when read; the original history stays untouched in the database.
const OLD_ST = 'عند العميد';
const noDean = (m, x, view) => {
  if (!x) return x;
  if (m === 'req' && (x.status === OLD_ST || (view && (x.hist || []).some(h => h.s === OLD_ST)))) return { ...x, status: x.status === OLD_ST ? PENDING[0] : x.status, ...(view ? { hist: (x.hist || []).filter(h => h.s !== OLD_ST) } : {}) };
  if (m === 'pol' && String(x.body || '').includes('برئيس القسم ثم العميد')) return { ...x, body: x.body.replace('يمر الطلب برئيس القسم ثم العميد.', POL_PATH) };
  if (m === 'let' && x.status === 'مسودة' && x.to === 'سعادة عميد الكلية' && x.subject === 'طلب تكليف أستاذ متعاون') return { ...x, to: 'سعادة رئيس القسم' };
  if (m === 'notif' && String(x.text || '').includes(OLD_ST)) return { ...x, text: x.text.replace(OLD_ST, PENDING[0]) };
  return x;
};
const POL_PATH = 'يُعتمد الطلب من رئيس القسم.';
const ADMIN_ID = 'khaled';
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clean = (s, n = 400) => String(s ?? '').slice(0, n);
export const can = (u, mod, p) => !!(u && u.active !== false && (u.admin || u.perms?.[mod]?.[p]));
const pub = u => u && ({ id: u.id, name: u.name, title: u.title || '', email: u.email || '', phone: u.phone || '', waOpt: u.waOpt !== false, photo: u.photo || '', admin: !!u.admin, active: u.active !== false, perms: u.perms || {}, preset: u.preset || '' });
// WhatsApp number in international form without "+" (e.g. 9665XXXXXXXX). Saudi local numbers (05…/5…) are converted.
export const normPhone = v => { let d = String(v ?? '').replace(/[^\d]/g, ''); if (d.startsWith('00')) d = d.slice(2); if (/^05\d{8}$/.test(d)) d = '966' + d.slice(1); else if (/^5\d{8}$/.test(d)) d = '966' + d; return /^\d{9,15}$/.test(d) ? d : ''; };

const FIELDS = {
  req: ['title', 'type', 'applicant', 'details', 'status', 'due', 'priority', 'note'],
  task: ['title', 'owner', 'due', 'status', 'priority', 'details', 'progress', 'com', 'meet', 'start', 'w', 'q'],
  meet: ['title', 'date', 'time', 'place', 'com', 'attendees', 'agenda', 'minutes', 'status', 'zoom', 'zoomJoin'],
  com: ['name', 'chair', 'members', 'secs', 'mission', 'color'],
  act: ['com', 'title', 'date', 'kind', 'details', 'report', 'status', 'files'],
  cdoc: ['com', 'kind', 'title', 'year', 'note', 'files', 'drive', 'links'],
  crep: ['com', 'period', 'from', 'to', 'done', 'issues', 'next', 'files', 'status', 'headNote'],
  dec: ['title', 'no', 'date', 'until', 'body', 'audience'],
  let: ['subject', 'to', 'body', 'ref', 'status'],
  pol: ['title', 'cat', 'body'],
  kpi: ['name', 'target', 'actual', 'unit', 'period', 'better', 'owner']
};

let PUSH = null, ZOOM = null; // set per request by handle(): sends a WhatsApp message when the server is configured for it
const KEEP_NOTIF = n => !(n.read && n.at < Date.now() - 45 * 864e5) && n.at > Date.now() - 180 * 864e5; // drop old notifications
async function notify(store, to, text, mod, ref) {
  try {
    const list = [...new Set(to)].filter(Boolean), now = Date.now();
    const docs = list.map(t => ({ id: rid(), to: t, text: clean(text, 200), mod, ref, at: now, read: false }));
    if (!docs.length) return;
    if (store.writeMany) await store.writeMany('s_notif', docs, KEEP_NOTIF); else for (const d of docs) await store.writeDoc('s_notif', d.id, d);
    if (PUSH) await Promise.allSettled(list.map(async t => { const u = await store.readOne('s_users', t); if (u && u.active !== false && u.phone && u.waOpt !== false) await PUSH(u, clean(text, 200)); }))
      .then(rs => rs.filter(r => r.status === 'rejected').forEach(r => console.error('whatsapp push failed', r.reason)));
  } catch (e) { console.error('notify failed', e); }
}
async function log(store, by, act, mod, ref, title, extra) { try { const id = rid(), doc = { id, by, act, mod, ref, title: clean(title, 120), at: Date.now(), ...(extra || {}) };
  if (store.writeMany) await store.writeMany('s_log', [doc], l => l.at > Date.now() - 365 * 864e5); else await store.writeDoc('s_log', id, doc); } catch (e) { console.error('log write failed', e); } }

export async function ensureAdmin(store, hp, adminPw) {
  const u = await store.readOne('s_users', ADMIN_ID);
  if (u) return u;
  if (!adminPw) return null;
  const doc = { id: ADMIN_ID, name: 'د. خالد البلوي', title: 'مدير النظام', email: '', admin: true, active: true, perms: PRESETS.full.p(), preset: 'full', at: Date.now() };
  await store.writeDoc('s_users', ADMIN_ID, doc);
  await store.writeDoc('_s_auth', ADMIN_ID, { id: ADMIN_ID, ...(await hp.hash(adminPw)) });
  return doc;
}

export async function handle(store, hp, sessId, act, b) {
  b = b || {}; PUSH = hp?.push || null; ZOOM = hp?.zoom || null;
  if (act === 'login') {
    const id = clean(b.user, 60).trim().toLowerCase().replace(/^@/, '');
    let u = await store.readOne('s_users', id);
    if (!u) { const all = await store.readCol('s_users'); u = all.find(x => (x.email || '').toLowerCase() === id) || null; }
    if (!u && id === ADMIN_ID) { try { u = await ensureAdmin(store, hp, hp.adminPw); } catch (e) { console.error('ensureAdmin failed', e); if (String(b.pass || '').trim() === hp.adminPw) u = { id: ADMIN_ID, name: 'د. خالد البلوي', admin: true, active: true, perms: PRESETS.full.p() }; } }
    if (!u || u.active === false) return { status: 401, body: { error: 'bad' } };
    const pass = String(b.pass || '').trim();
    let rec = await store.readOne('_s_auth', u.id);
    // the administrator's password follows S_ADMIN_PASSWORD: when that setting changes, the new value takes effect once
    if (u.id === ADMIN_ID && hp.adminPw && hp.tag) {
      const tag = await hp.tag(hp.adminPw);
      if (!rec || rec.envTag !== tag) {
        if (pass !== hp.adminPw) return { status: 401, body: { error: 'bad' } };
        rec = { id: ADMIN_ID, ...(await hp.hash(hp.adminPw)), envTag: tag };
        try { await store.writeDoc('_s_auth', ADMIN_ID, rec); } catch (e) { console.error('admin password sync failed', e); }
      }
    }
    if (!rec || !(await hp.check(pass, rec))) return { status: 401, body: { error: 'bad' } };
    await log(store, u.id, 'login', 'sys', '', 'تسجيل دخول');
    return { status: 200, body: { ok: true, id: u.id, mustChange: !!rec.temp }, session: u.id };
  }
  if (act === 'logout') return { status: 200, body: { ok: true }, session: null };
  const me = sessId ? await store.readOne('s_users', sessId) : null;
  if (!me || me.active === false) return { status: 401, body: { error: 'auth' } };

  if (act === 'boot') {
    // upgrade data from the earlier version and load the demo once when the store is empty
    try {
    const MAP = { 'جديد': 'عند رئيس القسم', 'قيد الدراسة': 'عند رئيس القسم' };
    for (const r of await store.readCol('s_req')) if (MAP[r.status]) {
      const st = MAP[r.status]; const hist = [{ s: 'تقديم الطلب', by: r.by, at: r.at || Date.now() }, { s: 'عند رئيس القسم', by: r.by, at: (r.at || Date.now()) + 3e5 }];
      await store.writeDoc('s_req', r.id, { ...r, status: st, hist });
    }
    if (me.preset === 'lead' && me.perms?.req && me.perms.req.d === 0 && !me.perms.req._d) { me.perms = { ...me.perms, req: { ...me.perms.req, d: 1, _d: 1 } }; await store.writeDoc('s_users', me.id, me); }
    if (me.preset && PRESETS[me.preset]) { const full = PRESETS[me.preset].p(); const miss = Object.keys(full).filter(k => !(me.perms || {})[k]);
      if (miss.length) { me.perms = { ...(me.perms || {}) }; for (const k of miss) me.perms[k] = full[k]; await store.writeDoc('s_users', me.id, me); } }
    if (me.admin && !(await store.readOne('s_meta', 'demo2'))) {
      if (!(await store.readCol('s_com')).length && !(await store.readCol('s_pol')).length && (await store.readCol('s_req')).length) await seedExtras(store, me.id);
      await store.writeDoc('s_meta', 'demo2', { id: 'demo2', at: Date.now() });
    }
    const meta = await store.readOne('s_meta', 'demo');
    if (!meta && me.admin) {
      const [rq, tk] = [await store.readCol('s_req'), await store.readCol('s_task')];
      if (!rq.length && !tk.length) await seed(store, me.id);
      await store.writeDoc('s_meta', 'demo', { id: 'demo', at: Date.now() });
    }
    } catch (e) { console.error('boot upgrade failed', e); }
    const out = { me: pub(me), mods: MODS, presets: Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, v.n])) };
    const coms = await store.readCol('s_com'), comOf = id => coms.find(x => x.id === id);
    const myComs = coms.filter(c => comRole(me, c));
    // central board of committee work: head of department, leaders and every committee chair
    const central = me.admin || can(me, 'com', 'e') || coms.some(c => c.chair === me.id);
    for (const [m, c] of Object.entries(COL)) {
      if (CMODS.includes(m)) { // committee-scoped: only the committee's own people; periodic reports go to the head of department only
        out[m] = (await store.readCol(c)).filter(x => { const r = comRole(me, comOf(x.com)); return r && (m !== 'crep' || r !== 'member'); }); continue; }
      if (!(can(me, m, 'v') || m === 'task' || (m === 'meet' && myComs.length) || (m === 'com' && myComs.length))) continue;
      let docs = (await store.readCol(c)).map(x => noDean(m, x, true));
      if (m === 'task') docs = docs.flatMap(t => {
        const cc = t.com && comOf(t.com);
        if (cc) { // committee task: assignment details stay inside the committee
          if (comRole(me, cc) || t.owner === me.id) return [t];
          return central ? [{ id: t.id, title: t.title, com: t.com, status: t.status, progress: t.progress, due: t.due, start: t.start, priority: t.priority, w: t.w, doneAt: t.doneAt, at: t.at, upd: t.upd, owner: '', _hid: 1 }] : [];
        }
        return can(me, 'task', 'v') || t.owner === me.id ? [t] : []; // tasks assigned to me are always visible
      });
      if (m === 'meet') docs = docs.filter(x => can(me, 'meet', 'v') || (x.com && comRole(me, comOf(x.com))) || cIds(x.attendees).includes(me.id))
        .map(x => (x.zoomStart && !(x.by === me.id || me.admin || isMgr(comRole(me, comOf(x.com))))) ? { ...x, zoomStart: '' } : x);
      if (m === 'com' && !can(me, 'com', 'v')) docs = docs.filter(x => comRole(me, x));
      out[m] = docs;
    }
    out.central = central;
    out.evalw = { ...EVALW0, ...((await store.readOne('s_meta', 'evalw'))?.w || {}) };
    out.zoom = !!ZOOM;
    const users = await store.readCol('s_users');
    if (me.admin) for (const u of users) if (u.id !== me.id && u.preset === 'lead' && u.perms?.req && u.perms.req.d === 0 && !u.perms.req._d) { u.perms = { ...u.perms, req: { ...u.perms.req, d: 1, _d: 1 } }; try { await store.writeDoc('s_users', u.id, u); } catch (e) { console.error('lead upgrade failed', e); } }
    out.people = users.filter(u => u.active !== false).map(u => ({ id: u.id, name: u.name, title: u.title || '', phone: u.phone || '', photo: u.photo || '', ap: can(u, 'req', 'ap') }));
    out.wa = !!hp?.push; // automatic WhatsApp notifications configured on the server
    if (me.admin) out.users = users.map(pub);
    out.org = (await store.readOne('s_meta', 'org')) || { name: 'القسم' };
    out.notif = (await store.readCol('s_notif')).filter(n => n.to === me.id).sort((a, b) => b.at - a.at).slice(0, 60).map(n => noDean('notif', n));
    if (me.admin || can(me, 'rep', 'v')) out.log = (await store.readCol('s_log')).sort((a, b) => b.at - a.at).slice(0, 40);
    return { status: 200, body: out };
  }
  if (act === 'save') {
    const m = b.mod, c = COL[m]; if (!c) return { status: 400, body: { error: 'mod' } };
    const d = b.doc || {}; const old = d.id ? noDean(m, await store.readOne(c, d.id)) : null;
    if (m === 'req' && d.status === OLD_ST) d.status = PENDING[0]; // a page opened before the update
    const isOwnTask = m === 'task' && old && old.owner === me.id;
    const isOwnReturned = m === 'req' && old && old.by === me.id && old.status === 'معاد للاستكمال';
    // committee-scoped permissions: a committee's chair / rapporteur manage its work; members update their own tasks
    const coms = await store.readCol('s_com'), comOf = id => coms.find(x => x.id === id);
    const oldCom = old?.com ? comOf(old.com) || null : null;
    const newCom = comOf(('com' in d ? clean(d.com, 60) : old?.com) || '') || null;
    const rOld = comRole(me, oldCom), rNew = comRole(me, newCom);
    let cmode = null; // null = module permissions apply | full | own | chairEdit | deny
    if (m === 'task' && (oldCom || newCom)) {
      if (oldCom) cmode = isMgr(rOld) && (!newCom || newCom === oldCom || isMgr(rNew)) ? 'full' : isOwnTask ? 'own' : 'deny';
      else cmode = isMgr(rNew) && (!old || can(me, 'task', 'e')) ? 'full' : 'deny';
    } else if (m === 'meet' && (oldCom || newCom)) {
      cmode = (old ? can(me, 'meet', 'e') || isMgr(rOld) : can(me, 'meet', 'a') || isMgr(rNew)) ? 'full' : 'deny';
    } else if (m === 'com' && old && !can(me, 'com', 'e')) {
      cmode = old.chair === me.id ? 'chairEdit' : 'deny';
    } else if (CMODS.includes(m)) {
      if (!newCom || !rNew || (old && old.com !== newCom.id)) cmode = 'deny';
      else if (m === 'act') cmode = !old || isMgr(rNew) || old.by === me.id ? 'full' : 'deny';
      else if (m === 'cdoc') cmode = isMgr(rNew) ? 'full' : 'deny';
      else cmode = !old ? (isMgr(rNew) ? 'full' : 'deny') : rNew === 'head' || ((old.by === me.id || rNew === 'chair') && old.status !== 'تمت المراجعة') ? 'full' : 'deny';
    }
    if (cmode === 'deny') return { status: 403, body: { error: 'forbidden' } };
    if (!cmode && (old ? !(can(me, m, 'e') || isOwnTask || isOwnReturned || (m === 'req' && can(me, m, 'ap'))) : !can(me, m, 'a'))) return { status: 403, body: { error: 'forbidden' } };
    const doc = { ...(old || {}), id: old?.id || rid() };
    for (const f of FIELDS[m]) if (f in d) {
      if (f === 'files') { doc.files = sanFiles(d.files); continue; }
      if (f === 'links') { doc.links = sanLinks(d.links); continue; }
      if (f === 'drive') { doc.drive = httpsUrl(d.drive); continue; }
      doc[f] = clean(d[f], ['body', 'details', 'agenda', 'minutes', 'mission', 'report', 'done', 'issues', 'next', 'note', 'headNote'].includes(f) ? 4000 : 300);
    }
    if (m === 'task') {
      if ('w' in d) doc.w = String(Math.min(5, Math.max(1, Math.round(+d.w) || 3)));
      if ('q' in d) doc.q = d.q === '' ? '' : String(Math.min(5, Math.max(1, Math.round(+d.q) || 0)));
      if (cmode === 'own') { for (const f of FIELDS.task) if (!['status', 'progress'].includes(f)) doc[f] = old[f]; if (doc.status === 'مكتملة' && old.status !== 'مكتملة') doc.status = 'قيد المراجعة'; }
      if (cmode === 'full' && !['head', 'chair'].includes(rNew || rOld)) doc.q = old?.q || ''; // quality rating: head of department or chair
      if (newCom && doc.owner && !comMembers(newCom).includes(doc.owner)) return { status: 400, body: { error: 'owner' } };
      if (doc.status && !TSTAT.includes(doc.status)) doc.status = old?.status || 'لم تبدأ';
      if (doc.status === 'مكتملة') { doc.progress = '100'; if (old?.status !== 'مكتملة' || !doc.doneAt) doc.doneAt = Date.now(); } else delete doc.doneAt;
    }
    if (cmode === 'chairEdit') { for (const f of ['name', 'chair', 'color']) doc[f] = old[f]; }
    if (m === 'com') { doc.members = cIds(doc.members).filter(x => x !== doc.chair).join(','); doc.secs = cIds(doc.secs).filter(x => x !== doc.chair).join(','); }
    if (m === 'crep') {
      if (rNew !== 'head') doc.headNote = old?.headNote || '';
      if (!old) doc.status = d.status === 'مسودة' ? 'مسودة' : 'مرسل';
      else if (rNew !== 'head') { if (!['مسودة', 'مرسل'].includes(doc.status)) doc.status = old.status; }
      else if (doc.status === 'تمت المراجعة' && old.status !== 'تمت المراجعة') { doc.revBy = me.id; doc.revAt = Date.now(); }
      if (doc.status === 'مرسل' && old?.status !== 'مرسل') doc.sentAt = Date.now();
    }
    if (m === 'act' && !old && !doc.status) doc.status = 'منفذ';
    // approval changes need approval permission
    if (m === 'req' && old && d.status && d.status !== old.status && !can(me, 'req', 'ap') && !(isOwnReturned && d.status === 'عند رئيس القسم')) return { status: 403, body: { error: 'forbidden' } };
    if (m === 'req' && isOwnReturned && !can(me, 'req', 'e') && !can(me, 'req', 'ap')) doc.status = 'عند رئيس القسم';
    if (!cmode && isOwnTask && !can(me, m, 'e')) { for (const f of FIELDS.task) if (!['status', 'progress'].includes(f)) doc[f] = old[f]; }
    if (!old) { doc.by = me.id; doc.at = Date.now(); if (m === 'req') doc.status = 'عند رئيس القسم'; if (m === 'task' && !doc.status) doc.status = 'لم تبدأ'; }
    if (m === 'let') {
      if (!old) doc.status = 'مسودة';
      if (old && d.status === 'معتمد' && old.status !== 'معتمد') { if (!can(me, 'let', 'ap')) return { status: 403, body: { error: 'forbidden' } }; doc.status = 'معتمد'; doc.signedBy = me.id; doc.signedAt = Date.now(); doc.no = doc.no || ('خ/' + new Date().getFullYear() + '/' + String(Math.floor(Math.random() * 900) + 100)); }
      else if (old && old.status === 'معتمد') { doc.status = 'معتمد'; for (const f of FIELDS.let) if (f !== 'status') doc[f] = old[f]; }
    }
    if (m === 'meet' && !old && !doc.status) doc.status = 'مجدول';
    doc.upd = Date.now(); doc.updBy = me.id;
    if (m === 'req' && old && doc.status !== old.status) { doc.hist = [...(old.hist || []), { s: doc.status, by: me.id, at: Date.now(), note: clean(d.note, 300) }]; }
    if (m === 'req' && !old) doc.hist = [{ s: 'تقديم الطلب', by: me.id, at: Date.now() }, { s: doc.status, by: me.id, at: Date.now() }];
    let zoomErr = '';
    if (m === 'meet' && doc.zoom === '1' && !doc.zoomJoin) { // virtual meeting on Zoom
      if (!ZOOM) zoomErr = 'zoom_off';
      else try { const z = await ZOOM({ topic: doc.title, date: doc.date, time: doc.time, agenda: doc.agenda });
        doc.zoomJoin = z.join_url; doc.zoomStart = z.start_url; doc.zoomId = String(z.id || ''); doc.zoomPw = z.password || ''; if (!doc.place) doc.place = 'Zoom'; }
      catch (e) { console.error('zoom create failed', e); zoomErr = String(e.message || e).slice(0, 200); }
    }
    await store.writeDoc(c, doc.id, doc);
    // audit trail: what changed, by whom, in which committee
    const cid = doc.com || (m === 'com' ? doc.id : '');
    const det = [];
    if (m === 'task') {
      if (doc.owner && (!old || old.owner !== doc.owner)) det.push('إسناد إلى ' + doc.owner);
      if (old && old.status !== doc.status) det.push(`الحالة: ${old.status || '—'} ← ${doc.status}`);
      if (old && old.progress !== doc.progress && doc.status !== 'مكتملة') det.push(`الإنجاز ${doc.progress || 0}%`);
      if (doc.q && doc.q !== (old?.q || '')) det.push('تقييم الجودة ' + doc.q + '/5');
      if (old && old.due !== doc.due) det.push('الموعد ← ' + (doc.due || '—'));
    }
    if (m === 'com' && old) { const added = comMembers(doc).filter(x => !comMembers(old).includes(x)), gone = comMembers(old).filter(x => !comMembers(doc).includes(x));
      if (added.length) det.push('إضافة أعضاء: ' + added.join('، ')); if (gone.length) det.push('إزالة أعضاء: ' + gone.join('، ')); }
    if (m === 'crep') det.push(`${doc.period || ''} · ${doc.status}`);
    if (['act', 'cdoc', 'crep'].includes(m) && doc.files?.length !== (old?.files?.length || 0)) det.push(`المرفقات: ${doc.files?.length || 0}`);
    const lact = !old ? 'add' : m === 'task' && old.owner !== doc.owner ? 'assign' : (m === 'task' && old.status !== doc.status) ? 'status' : m === 'crep' && old.status !== doc.status ? (doc.status === 'تمت المراجعة' ? 'review' : 'report') : 'edit';
    await log(store, me.id, m === 'crep' && !old ? 'report' : lact, m, doc.id, doc.title || doc.name || doc.subject || (m === 'crep' ? 'تقرير ' + (doc.period || '') : ''), { com: cid, det: det.join(' · ') });
    // notifications
    const users = (await store.readCol('s_users')).filter(u => u.active !== false && u.id !== me.id);
    if (m === 'task' && doc.owner && (!old || old.owner !== doc.owner) && doc.owner !== me.id) await notify(store, [doc.owner], 'أُسندت إليك مهمة: ' + doc.title, 'task', doc.id);
    if (m === 'task' && old && old.status !== doc.status && doc.by && doc.by !== me.id) await notify(store, [doc.by], `تحديث مهمة «${doc.title}»: ${doc.status}`, 'task', doc.id);
    if (m === 'req' && !old) await notify(store, users.filter(u => can(u, 'req', 'ap')).map(u => u.id), 'طلب جديد بانتظار قرارك: ' + doc.title, 'req', doc.id);
    if (m === 'req' && old && old.status !== doc.status && PENDING.includes(doc.status)) await notify(store, users.filter(u => can(u, 'req', 'ap')).map(u => u.id), `طلب «${doc.title}» وصل إلى: ${doc.status}`, 'req', doc.id);
    if (m === 'req' && old && old.status !== doc.status && doc.by !== me.id) await notify(store, [doc.by], `طلبك «${doc.title}» أصبح: ${doc.status}`, 'req', doc.id);
    if (m === 'meet' && !old) await notify(store, String(doc.attendees || '').split(',').filter(x => x && x !== me.id), `دعوة لاجتماع: ${doc.title} — ${doc.date || ''} ${doc.time || ''}`, 'meet', doc.id);
    if (m === 'dec' && !old) await notify(store, users.filter(u => can(u, 'dec', 'v')).map(u => u.id), 'قرار / تعميم جديد: ' + doc.title, 'dec', doc.id);
    if (m === 'let' && !old) await notify(store, users.filter(u => can(u, 'let', 'ap')).map(u => u.id), 'خطاب بانتظار التوقيع: ' + doc.subject, 'let', doc.id);
    if (m === 'let' && old && old.status !== 'معتمد' && doc.status === 'معتمد' && doc.by !== me.id) await notify(store, [doc.by], 'تم توقيع الخطاب: ' + doc.subject, 'let', doc.id);
    if (m === 'com' && doc.chair && (!old || old.chair !== doc.chair) && doc.chair !== me.id) await notify(store, [doc.chair], 'تم تعيينك رئيساً لـ ' + doc.name, 'com', doc.id);
    if (m === 'kpi') { const t = +doc.target, a = +doc.actual; const bad = isFinite(t) && isFinite(a) && (doc.better === 'low' ? a > t : a < t);
      if (bad) await notify(store, users.filter(u => u.admin || can(u, 'kpi', 'e')).map(u => u.id), `مؤشر دون المستهدف: ${doc.name} (${a} من ${t})`, 'kpi', doc.id); }
    // committee notifications
    const mgrs = cc => cc ? [cc.chair, ...cIds(cc.secs)].filter(x => x && x !== me.id) : [];
    const heads = users.filter(u => u.admin).map(u => u.id);
    if (m === 'task' && newCom && old && old.status !== 'قيد المراجعة' && doc.status === 'قيد المراجعة') await notify(store, mgrs(newCom), `مهمة بانتظار مراجعتك (${newCom.name}): ${doc.title}`, 'com', newCom.id);
    if (m === 'task' && newCom && old && old.status !== 'مكتملة' && doc.status === 'مكتملة' && doc.owner && doc.owner !== me.id) await notify(store, [doc.owner], `اعتُمد إنجاز مهمتك «${doc.title}»${doc.q ? ' — تقييم الجودة ' + doc.q + '/5' : ''}`, 'com', newCom.id);
    if (m === 'com' && old) { const added = comMembers(doc).filter(x => !comMembers(old).includes(x) && x !== me.id); if (added.length) await notify(store, added, 'تمت إضافتك إلى ' + doc.name, 'com', doc.id); }
    if (m === 'com' && !old) { const added = comMembers(doc).filter(x => x !== me.id && x !== doc.chair); if (added.length) await notify(store, added, 'تمت إضافتك إلى ' + doc.name, 'com', doc.id); }
    if (m === 'act' && !old) await notify(store, mgrs(newCom), `نشاط جديد في ${newCom.name}: ${doc.title}`, 'com', newCom.id);
    if (m === 'crep' && doc.status === 'مرسل' && old?.status !== 'مرسل') await notify(store, heads, `تقرير ${doc.period || 'دوري'} من ${newCom.name} بانتظار اطلاعك`, 'com', newCom.id);
    if (m === 'crep' && doc.status === 'تمت المراجعة' && old?.status !== 'تمت المراجعة') await notify(store, [doc.by, newCom.chair].filter(x => x && x !== me.id), `اطّلع رئيس القسم على تقرير ${newCom.name}${doc.headNote ? ': ' + doc.headNote : ''}`, 'com', newCom.id);
    return { status: 200, body: { ok: true, doc: noDean(m, doc, true), zoomErr } };
  }
  if (act === 'del') {
    const m = b.mod, c = COL[m]; if (!c) return { status: 400, body: { error: 'mod' } };
    const old = noDean(m, await store.readOne(c, b.id));
    // the applicant may withdraw their own request while nobody has decided on it yet
    const ownOpen = m === 'req' && old && old.by === me.id && ['عند رئيس القسم', 'معاد للاستكمال'].includes(old.status);
    let ok = can(me, m, 'd') || ownOpen;
    const oc = old?.com ? (await store.readOne('s_com', old.com)) : null, r = comRole(me, oc);
    if (oc && m === 'task') ok = ok || isMgr(r);
    if (oc && m === 'meet') ok = ok || isMgr(r);
    if (CMODS.includes(m)) ok = !!oc && (isMgr(r) || (m === 'act' && old.by === me.id) || (m === 'crep' && old.by === me.id && old.status !== 'تمت المراجعة'));
    if (!ok) return { status: 403, body: { error: 'forbidden' } };
    if (!old) return { status: 200, body: { ok: true, gone: true } };
    await store.writeDoc(c, b.id, null); await log(store, me.id, 'del', m, b.id, old?.title || old?.name || old?.subject || '', { com: old.com || (m === 'com' ? old.id : '') });
    for (const f of old.files || []) try { await store.writeDoc('_s_file', f.id, null); } catch (e) { console.error('file delete failed', e); }
    return { status: 200, body: { ok: true } };
  }
  if (act === 'upload') { // evidence & attachments, stored with the data (max 3 MB each)
    const cc = await store.readOne('s_com', clean(b.com, 60)); if (!comRole(me, cc)) return { status: 403, body: { error: 'forbidden' } };
    const type = clean(b.type, 120), data = String(b.data || ''); if (!FILE_OK.test(type)) return { status: 415, body: { error: 'type' } };
    const size = Math.floor(data.length * 3 / 4); if (!data || size > 3.2 * 1024 * 1024 || !/^[A-Za-z0-9+/=]+$/.test(data.slice(0, 2000))) return { status: 413, body: { error: 'too_large' } };
    const id = 'f_' + rid(), f = { id, name: clean(b.name, 120).replace(/[\\/:*?"<>|]+/g, '_') || 'file', type, size };
    await store.writeDoc('_s_file', id, { ...f, com: cc.id, by: me.id, at: Date.now(), data });
    await log(store, me.id, 'upload', 'file', id, f.name, { com: cc.id });
    return { status: 200, body: { ok: true, file: f } };
  }
  if (act === 'file') {
    const f = await store.readOne('_s_file', clean(b.id, 60)); if (!f) return { status: 404, body: { error: 'gone' } };
    if (!comRole(me, await store.readOne('s_com', f.com))) return { status: 403, body: { error: 'forbidden' } };
    return { status: 200, body: { name: f.name, type: f.type, data: f.data } };
  }
  if (act === 'audit') { // audit trail: head of department sees everything, a chair / rapporteur sees their committees
    const coms = await store.readCol('s_com'); const mine = coms.filter(c => isMgr(comRole(me, c))).map(c => c.id);
    if (!me.admin && !mine.length) return { status: 403, body: { error: 'forbidden' } };
    let L = (await store.readCol('s_log')).filter(l => l.act !== 'login' || me.admin);
    if (!me.admin) L = L.filter(l => l.com && mine.includes(l.com));
    return { status: 200, body: { log: L.sort((a, b) => b.at - a.at).slice(0, 1500) } };
  }
  if (act === 'evalw') {
    if (!me.admin) return { status: 403, body: { error: 'forbidden' } };
    const w = {}; for (const k of Object.keys(EVALW0)) w[k] = Math.max(0, Math.min(100, Math.round(+b.w?.[k] || 0)));
    if (!Object.values(w).some(Boolean)) return { status: 400, body: { error: 'weights' } };
    await store.writeDoc('s_meta', 'evalw', { id: 'evalw', w }); await log(store, me.id, 'edit', 'eval', 'evalw', 'أوزان مؤشرات تقييم الأداء', { det: Object.entries(w).map(([k, v]) => k + ' ' + v + '%').join(' · ') });
    return { status: 200, body: { ok: true } };
  }
  if (act === 'myPhoto') { // profile photo: small JPEG data URL resized in the browser
    const ph = String(b.photo || ''); if (ph && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(ph) || ph.length > 120000)) return { status: 400, body: { error: 'photo' } };
    const tid = me.admin && b.id ? clean(b.id, 40) : me.id; const u = tid === me.id ? me : await store.readOne('s_users', tid); if (!u) return { status: 404, body: { error: 'gone' } };
    const doc = { ...u, photo: ph }; await store.writeDoc('s_users', u.id, doc); await log(store, me.id, 'edit', 'users', u.id, 'صورة الملف الشخصي: ' + u.name);
    return { status: 200, body: { ok: true } };
  }
  if (act === 'myPhone') {
    if (b.phone && !normPhone(b.phone)) return { status: 400, body: { error: 'phone' } };
    const doc = { ...me, phone: normPhone(b.phone), waOpt: b.waOpt !== false }; await store.writeDoc('s_users', me.id, doc);
    return { status: 200, body: { ok: true, me: pub(doc) } };
  }
  if (act === 'waTest') {
    if (!me.admin) return { status: 403, body: { error: 'forbidden' } };
    if (!hp?.push) return { status: 400, body: { error: 'wa_off' } };
    if (!me.phone) return { status: 400, body: { error: 'phone' } };
    try { await hp.push(me, 'رسالة تجريبية من نظام «ناظم» ✓'); return { status: 200, body: { ok: true } }; }
    catch (e) { return { status: 502, body: { error: 'wa_fail', detail: String(e.message || e).slice(0, 300) } }; }
  }
  if (act === 'read') { // mark notifications read
    const all = (await store.readCol('s_notif')).filter(n => n.to === me.id && !n.read && (!b.id || n.id === b.id));
    if (store.writeMany) { if (all.length) await store.writeMany('s_notif', all.map(n => ({ ...n, read: true }))); } else for (const n of all) await store.writeDoc('s_notif', n.id, { ...n, read: true });
    return { status: 200, body: { ok: true } };
  }
  if (act === 'pw') {
    if (String(b.pass || '').length < 10) return { status: 400, body: { error: 'weak' } };
    const rec = await store.readOne('_s_auth', me.id);
    if (!rec || !(await hp.check(String(b.old || ''), rec))) return { status: 401, body: { error: 'old' } };
    await store.writeDoc('_s_auth', me.id, { id: me.id, ...(await hp.hash(b.pass)), envTag: rec.envTag }); return { status: 200, body: { ok: true } };
  }
  // ---- administration ----
  if (!me.admin) return { status: 403, body: { error: 'forbidden' } };
  if (act === 'user') {
    const u = b.user || {}; const id = clean(u.id, 40).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (!id) return { status: 400, body: { error: 'id' } };
    const old = await store.readOne('s_users', id);
    if (!old && !b.pass) return { status: 400, body: { error: 'pass' } };
    if (b.pass && String(b.pass).length < 10) return { status: 400, body: { error: 'weak' } };
    if (u.phone && !normPhone(u.phone)) return { status: 400, body: { error: 'phone' } };
    const doc = { ...(old || {}), id, name: clean(u.name, 80) || id, title: clean(u.title, 80), email: clean(u.email, 120), phone: normPhone(u.phone), waOpt: u.waOpt !== false, preset: clean(u.preset, 20),
      admin: id === ADMIN_ID ? true : !!u.admin, active: id === ADMIN_ID ? true : u.active !== false, perms: u.perms || old?.perms || PRESETS.view.p(), at: old?.at || Date.now() };
    await store.writeDoc('s_users', id, doc);
    if (b.pass) await store.writeDoc('_s_auth', id, { id, ...(await hp.hash(b.pass)), temp: !!b.temp });
    await log(store, me.id, old ? 'edit' : 'add', 'users', id, doc.name);
    if (!old) await notify(store, [id], 'مرحباً بك في النظام، تم إنشاء حسابك', 'sys', '');
    else if (JSON.stringify(old.perms) !== JSON.stringify(doc.perms)) await notify(store, [id], 'تم تحديث صلاحياتك في النظام', 'sys', '');
    return { status: 200, body: { ok: true, user: pub(doc) } };
  }
  if (act === 'userDel') {
    if (b.id === ADMIN_ID) return { status: 400, body: { error: 'admin' } };
    await store.writeDoc('s_users', b.id, null); await store.writeDoc('_s_auth', b.id, null); await log(store, me.id, 'del', 'users', b.id, b.id);
    return { status: 200, body: { ok: true } };
  }
  if (act === 'org') { const o = { id: 'org', name: clean(b.name, 120) || 'القسم', sub: clean(b.sub, 120) }; await store.writeDoc('s_meta', 'org', o); return { status: 200, body: { ok: true } }; }
  if (act === 'seed') { await seed(store, me.id); await log(store, me.id, 'add', 'sys', '', 'تحميل بيانات تجريبية'); return { status: 200, body: { ok: true } }; }
  if (act === 'wipe') {
    for (const c of Object.values(COL)) for (const d of await store.readCol(c)) await store.writeDoc(c, d.id, null);
    for (const n of await store.readCol('s_notif')) await store.writeDoc('s_notif', n.id, null);
    await log(store, me.id, 'del', 'sys', '', 'مسح بيانات العرض'); return { status: 200, body: { ok: true } };
  }
  return { status: 400, body: { error: 'act' } };
}

export async function seed(store, by) {
  const day = 864e5, now = Date.now(), d = n => new Date(now + n * day).toISOString().slice(0, 10);
  const W = async (c, o) => { const id = rid(); await store.writeDoc(c, id, { id, by, at: now - Math.random() * 6 * day, upd: now, ...o }); };
  const R = [['اعتماد خطة الفصل الدراسي الثاني', 'أكاديمي', 'عند رئيس القسم', 2, 'عالية'], ['طلب تكليف أستاذ متعاون', 'موارد بشرية', 'عند رئيس القسم', 5, 'متوسطة'], ['اعتماد نتائج الاختبارات النهائية', 'أكاديمي', 'معتمد', -3, 'عالية'],
    ['شراء أجهزة لمعمل اللغات', 'مالي', 'عند رئيس القسم', -1, 'متوسطة'], ['طلب إجازة علمية', 'موارد بشرية', 'عند رئيس القسم', 7, 'منخفضة'], ['تعديل جدول المحاضرات', 'أكاديمي', 'مرفوض', -6, 'منخفضة'], ['مشاركة في مؤتمر دولي', 'بحثي', 'معتمد', -10, 'متوسطة'], ['طلب دعم نشر بحث', 'بحثي', 'معاد للاستكمال', 3, 'متوسطة']];
  for (const [title, type, status, due, priority] of R) { const i = FLOW.indexOf(status), t0 = now - (4 + Math.random() * 4) * day;
    const hist = [{ s: 'تقديم الطلب', by, at: t0 }, { s: 'عند رئيس القسم', by, at: t0 + 3e5 }];
    if (i >= 2) hist.push({ s: 'معتمد', by, at: t0 + 2.5 * day });
    if (status === 'مرفوض') hist.push({ s: 'مرفوض', by, at: t0 + 2.4 * day, note: 'يتعارض مع الجدول المعتمد' });
    if (status === 'معاد للاستكمال') hist.push({ s: 'معاد للاستكمال', by, at: t0 + day, note: 'يرجى إرفاق خطاب القبول' });
    await W('s_req', { title, type, applicant: ['د. أحمد', 'د. سارة', 'أ. محمد', 'د. نورة'][Math.floor(Math.random() * 4)], status, due: d(due), priority, details: '', hist, at: t0 }); }
  const T = [['إعداد تقرير الأداء الفصلي', 'جارية', 4, 60, 'عالية'], ['تحديث توصيف المقررات', 'جارية', -2, 40, 'عالية'], ['متابعة استبانات رضا الطلاب', 'مكتملة', -5, 100, 'متوسطة'], ['تجهيز ملفات الاعتماد', 'لم تبدأ', 10, 0, 'عالية'],
    ['جدولة اجتماع مجلس القسم', 'مكتملة', -1, 100, 'منخفضة'], ['حصر احتياجات التدريب', 'جارية', 6, 30, 'متوسطة'], ['مراجعة توزيع الأعباء التدريسية', 'لم تبدأ', -1, 0, 'عالية']];
  for (const [title, status, due, progress, priority] of T) await W('s_task', { title, status, due: d(due), progress: String(progress), priority, owner: by });
  const K = [['نسبة إنجاز المعاملات في وقتها', 90, 78, '%', 'high'], ['متوسط زمن إنجاز الطلب', 5, 7, 'يوم', 'low'], ['رضا الطلاب عن المقررات', 85, 88, '%', 'high'], ['نسبة المهام المكتملة', 80, 64, '%', 'high'], ['نسبة حضور الاجتماعات', 90, 93, '%', 'high'], ['الأبحاث المنشورة هذا العام', 12, 9, 'بحث', 'high']];
  await seedExtras(store, by);
  for (const [name, target, actual, unit, better] of K) await W('s_kpi', { name, target: String(target), actual: String(actual), unit, better, period: 'الفصل الأول 1448' });
}

export async function seedExtras(store, by) {
  const day = 864e5, now = Date.now(), d = n => new Date(now + n * day).toISOString().slice(0, 10);
  const W = async (c, o) => { const id = rid(); await store.writeDoc(c, id, { id, by, at: now - Math.random() * 6 * day, upd: now, ...o }); };
  const ids = (await store.readCol('s_users')).map(u => u.id); const pick = (n, o = 0) => ids.length ? ids.slice(o, o + n).join(',') || by : by;
  const C = [['لجنة الجداول والاختبارات', 'تنظيم الجداول الدراسية ومواعيد الاختبارات ومتابعة رصد الدرجات.', '#3B82F6'], ['لجنة الجودة والتطوير', 'متابعة مؤشرات الأداء وخطط التحسين وتجهيز ملفات الجودة.', '#34C38F'], ['لجنة الإرشاد الأكاديمي', 'متابعة الطلاب المتعثرين وتوزيع المرشدين والساعات المكتبية.', '#F2B54E'], ['لجنة الأنشطة والشراكات', 'تنظيم الأنشطة الطلابية والفعاليات والشراكات مع المجتمع.', '#A78BFA']];
  const comIds = [];
  for (const [name, mission, color] of C) { const id = rid(); comIds.push(id); await store.writeDoc('s_com', id, { id, name, mission, color, chair: by, members: pick(3, comIds.length - 1), by, at: now, upd: now }); }
  await seedComWork(store, by, comIds);
  const M = [['اجتماع مجلس القسم الدوري', 2, '10:00', 'قاعة الاجتماعات', '', 'مجدول', '1. متابعة خطة الفصل\n2. الطلبات المعلقة\n3. ما يستجد'], ['اجتماع لجنة الجداول', 5, '11:30', 'عن بُعد', comIds[0], 'مجدول', '1. مسودة جدول الاختبارات النهائية'], ['اجتماع لجنة الجودة', -4, '09:00', 'مكتب رئيس القسم', comIds[1], 'منعقد', '1. مراجعة مؤشرات الفصل']];
  for (const [title, dd, time, place, com, status, agenda] of M) await W('s_meet', { title, date: d(dd), time, place, com, status, agenda, attendees: pick(4), minutes: status === 'منعقد' ? 'تمت مراجعة المؤشرات، والاتفاق على رفع نسبة إنجاز المهام قبل نهاية الشهر.' : '' });
  const DC = [['تفعيل المتابعة الإلكترونية لأعمال القسم', '12/1448', -20, 200], ['مواعيد رفع درجات أعمال الفصل', '15/1448', -8, 30], ['تشكيل فريق متابعة مؤشرات الأداء', '18/1448', -2, 365]];
  for (const [title, no, ago, dur] of DC) await W('s_dec', { title, no, date: d(ago), until: d(ago + dur), body: 'نص القرار يُكتب هنا بإيجاز، مع تاريخ السريان والجهات المعنية بالتنفيذ.', audience: 'جميع منسوبي القسم' });
  await W('s_let', { subject: 'طلب تكليف أستاذ متعاون', to: 'سعادة رئيس القسم', body: 'السلام عليكم ورحمة الله وبركاته،\n\nنفيد سعادتكم بحاجة القسم إلى تكليف أستاذ متعاون لتدريس المقررات الشاغرة للفصل القادم، ونأمل التكرم بالموافقة.\n\nوتقبلوا خالص التحية والتقدير.', status: 'مسودة' });
  await W('s_let', { subject: 'إفادة بإنهاء المهام', to: 'من يهمه الأمر', body: 'يفيد القسم بأن صاحب الطلب قد أنهى المهام المكلف بها خلال الفصل الدراسي.\n\nوقد أعطيت له هذه الإفادة بناءً على طلبه.', status: 'معتمد', signedBy: by, signedAt: now - day, no: 'خ/2026/214' });
  const PO = [['مدة الرد على الطلبات', 'الطلبات', 'يُرد على كل طلب خلال ثلاثة أيام عمل من وصوله إلى كل مرحلة، وإذا تجاوزها يظهر تنبيه تلقائي للمسؤول.'], ['مسار اعتماد الطلبات', 'الطلبات', 'يُعتمد الطلب من رئيس القسم. يجوز إعادة الطلب لصاحبه للاستكمال مع ذكر السبب.'], ['إسناد المهام ومتابعتها', 'المهام', 'لكل مهمة مسؤول واحد وموعد محدد. يحدّث المسؤول نسبة الإنجاز أسبوعياً على الأقل.'], ['محاضر الاجتماعات', 'الاجتماعات', 'يُرفع المحضر خلال يومين من الاجتماع، وتُحوَّل كل توصية إلى مهمة بمسؤول وموعد.'], ['توقيع الخطابات', 'الخطابات', 'لا يصدر الخطاب إلا بعد اعتماده من صاحب الصلاحية، ويُحفظ برقم وتاريخ.']];
  for (const [title, cat, body] of PO) await W('s_pol', { title, cat, body });
}

// demo work for the committees: tasks on each board, activities with evidence, annual plan, regulations and a periodic report
export async function seedComWork(store, by, comIds) {
  const day = 864e5, now = Date.now(), d = n => new Date(now + n * day).toISOString().slice(0, 10);
  const W = async (c, o) => { const id = rid(); await store.writeDoc(c, id, { id, by, at: now - 8 * day, upd: now, ...o }); return id; };
  const TK = [
    [['إعداد مسودة جدول الاختبارات النهائية', 'جارية', 60, -6, 5, 4], ['مراجعة تعارضات القاعات', 'قيد المراجعة', 90, -10, 2, 3], ['رصد درجات أعمال الفصل', 'مكتملة', 100, -20, -3, 3, 5], ['تحديث دليل الاختبارات', 'لم تبدأ', 0, 2, 20, 2]],
    [['إعداد خطة تحسين مؤشرات الجودة', 'لم تبدأ', 0, 1, 25, 4], ['استكمال متطلبات الاعتماد البرامجي', 'جارية', 45, -15, -1, 5], ['مراجعة نتائج استبانات المقررات', 'قيد المراجعة', 85, -12, 4, 3], ['إعداد تقرير الأداء السنوي للجنة', 'مكتملة', 100, -30, -5, 4, 4]],
    [['حصر الطلاب المتعثرين', 'مكتملة', 100, -18, -8, 3, 5], ['توزيع المرشدين الأكاديميين', 'جارية', 55, -7, 6, 3], ['تحديث الساعات المكتبية', 'لم تبدأ', 0, 3, 15, 1]],
    [['تصميم خطة الأنشطة للفصل القادم', 'لم تبدأ', 0, 5, 30, 3], ['تنفيذ أسبوع الأنشطة الأكاديمية', 'مكتملة', 100, -25, -12, 4, 4], ['مراجعة نتائج الأنشطة المنفذة', 'قيد المراجعة', 80, -6, 1, 2]]
  ];
  for (let i = 0; i < comIds.length && i < TK.length; i++) {
    const c = await store.readOne('s_com', comIds[i]); const people = comMembers(c);
    let j = 0; for (const [title, status, progress, s0, due, w, q] of TK[i]) {
      await W('s_task', { title, status, progress: String(progress), start: d(s0), due: d(due), w: String(w), q: q ? String(q) : '', com: c.id, owner: people[j++ % people.length] || by, priority: w >= 4 ? 'عالية' : 'متوسطة', ...(status === 'مكتملة' ? { doneAt: now + (due - (q === 4 ? -1 : 1)) * day } : {}) });
    }
    await W('s_act', { com: c.id, title: ['ورشة تنظيم الاختبارات', 'زيارة مراجع الجودة الداخلي', 'لقاء تعريفي للطلاب المستجدين', 'معرض الأنشطة الطلابية'][i], date: d(-9 + i), kind: ['ورشة عمل', 'زيارة', 'لقاء', 'فعالية'][i], status: 'منفذ', details: 'نُفذ النشاط بمشاركة أعضاء اللجنة وفق الخطة المعتمدة.', report: 'تحقق الهدف من النشاط، وبلغ عدد المستفيدين 45 مستفيداً. التوصية: تكرار النشاط كل فصل.', files: [] });
    await W('s_act', { com: c.id, title: 'نشاط مخطط للشهر القادم', date: d(18 + i), kind: 'ورشة عمل', status: 'مخطط', details: '', report: '', files: [] });
    await W('s_cdoc', { com: c.id, kind: 'plan', title: 'الخطة السنوية للجنة 1448هـ', year: '1448', note: 'الأهداف: رفع نسبة الإنجاز إلى 90%، وتوثيق جميع الأنشطة بالشواهد، ورفع تقرير شهري لرئيس القسم.', files: [] });
    await W('s_cdoc', { com: c.id, kind: 'reg', title: 'الدليل التنظيمي لأعمال اللجنة', year: '1448', note: 'مهام اللجنة، وآلية انعقاد الاجتماعات، ونصاب الحضور، ورفع التوصيات.', files: [] });
    if (i < 2) await W('s_crep', { com: c.id, period: 'شهري', from: d(-30), to: d(0), status: i ? 'تمت المراجعة' : 'مرسل', sentAt: now - 2 * day, done: 'إنجاز مهمتين من أربع، وتنفيذ نشاط واحد موثق بالشواهد.', issues: 'تأخر مهمة بسبب انتظار بيانات من عمادة القبول.', next: 'استكمال المهام الجارية ورفع التقرير القادم في موعده.', headNote: i ? 'شكراً للجنة، يُرجى التركيز على المهام المتأخرة.' : '', files: [] });
  }
}
