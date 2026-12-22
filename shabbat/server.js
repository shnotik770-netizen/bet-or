/**
 * שיבוץ שבתות בבתי הכנסת. Node בלי תלויות.
 * אין נתונים בקוד: ההנהלה טוענת אותם ממסך הניהול, והם נשמרים ב-DATA_DIR/db.json.
 * טלפונים ופרטי גבאים נשלחים רק להנהלה (ADMIN_CODE).
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { calendar, ready } = require('./calendar');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ADMIN_CODE = process.env.ADMIN_CODE || '';
const DB_FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
let db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : { shuls: [], assignments: [] };
db.people = db.people || {};   // טלפון → שם
db.reports = db.reports || []; // דיווח לכל שיבוץ ולכל שבת
function save() {
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db, null, 1));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}

const id = () => crypto.randomBytes(8).toString('hex');
const text = (v, max = 80) => String(v == null ? '' : v).trim().slice(0, max);
// מתי עושים את ההקהלה: אחת האפשרויות באתר, או טקסט חופשי ("זמן אחר")
const time = v => text(v, 40);
class Fail extends Error {}
const need = (v, msg) => { if (!v) throw new Fail(msg); return v; };

/** מספר ישראלי: 9–10 ספרות שמתחילות ב-0. */
function phone(v) {
  const p = String(v || '').replace(/[\s\-()]/g, '').replace(/^\+?972/, '0');
  return need(/^0\d{8,9}$/.test(p) && p, 'נא להזין מספר טלפון תקין');
}
const findShul = sid => need(db.shuls.find(s => s.id === sid), 'בית הכנסת לא נמצא');
const findAssignment = aid => need(db.assignments.find(a => a.id === aid), 'השיבוץ לא נמצא');

/* ניחוש קוד: אחרי 10 טעויות מאותה כתובת – חסימה לרבע שעה. */
const fails = new Map();
function admin(body, ip) {
  const f = fails.get(ip);
  if (f && f.n >= 10 && Date.now() - f.at < 15 * 60e3) throw new Fail('יותר מדי ניסיונות. נסו בעוד רבע שעה');
  const a = Buffer.from(String(body.code || '')), b = Buffer.from(ADMIN_CODE);
  if (!ADMIN_CODE || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    fails.set(ip, { n: (f ? f.n : 0) + 1, at: Date.now() });
    throw new Fail('קוד ניהול שגוי');
  }
  fails.delete(ip);
}

/** תאריכי הימים (שבתות וחגים) שכבר נפתחו לדיווח, מהאחרון; והימים הקרובים. */
const openDates = () => calendar().past.map(d => d.date);
const upcoming = () => calendar().upcoming.map(d => d.date);
/** שיבוץ חד־פעמי ישן, שכבר לא מוצג. */
const expired = (a, open = openDates()) => !!a.only && a.only < open[open.length - 1];

/** דשבורד: החודש האחרון. נספר לפי יום ובית כנסת, כך ששני מדווחים מאותו מקום לא נספרים פעמיים. */
function dashboard() {
  const since = new Date(Date.now() - 31 * 86400e3).toISOString().slice(0, 10);
  const days = calendar().past.filter(d => d.date >= since);
  const shulName = new Map(db.shuls.map(s => [s.id, s.name]));
  const count = new Map();
  const out = days.map(d => {
    const places = new Map();
    for (const r of db.reports) {
      if (r.week !== d.date || !r.went || !shulName.has(r.shulId)) continue;
      const p = places.get(r.shulId) || { shul: shulName.get(r.shulId), names: new Set(), participants: 0 };
      [r.person, ...(r.with || [])].forEach(n => p.names.add(n));
      p.participants = Math.max(p.participants, r.participants);
      places.set(r.shulId, p);
    }
    const list = [...places.values()].map(p => ({ shul: p.shul, names: [...p.names], participants: p.participants }));
    const goers = new Set(list.flatMap(p => p.names));
    goers.forEach(n => count.set(n, (count.get(n) || 0) + 1));
    return { date: d.date, label: d.label, hebrew: d.hebrew, goers: goers.size, participants: list.reduce((s, p) => s + p.participants, 0), list };
  });
  return {
    days: out,
    totals: {
      visits: out.reduce((s, d) => s + d.list.length, 0),
      people: count.size,
      participants: out.reduce((s, d) => s + d.participants, 0),
    },
    leaders: [...count].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'he')).slice(0, 10),
  };
}

/* הזיהוי הוא מספר הטלפון, בלי סיסמה. */
function who(b) {
  const p = phone(b.phone);
  return { phone: p, name: need(db.people[p], 'נא להיכנס שוב') };
}
const mine = (a, me) => a.phone === me.phone || (a.status === 'proposed' && a.person === me.name);

/** המסך האישי: בתי הכנסת שלי והדיווחים שלי. */
function myState(me) {
  return Object.assign(publicState(), {
    me,
    mine: db.assignments.filter(a => mine(a, me)).map(a => a.id),
    reports: db.reports.filter(r => r.phone === me.phone),
  });
}
function myAssignment(b, me) {
  const a = findAssignment(b.id);
  need(mine(a, me), 'השיבוץ רשום על שם אחר. פנו לאחראי');
  return a;
}
const adminData = () => { const cal = calendar(); return Object.assign({ days: cal.past, upcoming: cal.upcoming }, db); };

/** מה שכל גולש רואה: בלי טלפונים, גבאים והערות להנהלה. */
function publicState() {
  const cal = calendar(), open = cal.past.map(d => d.date);
  return {
    shuls: db.shuls.map(s => ({ id: s.id, name: s.name, area: s.area, address: s.address })),
    assignments: db.assignments.filter(a => !expired(a, open)).map(a => ({ id: a.id, shulId: a.shulId, person: a.person, time: a.time, status: a.status, only: a.only, skips: a.skips })),
    days: cal.past, upcoming: cal.upcoming, dashboard: dashboard(),
  };
}

const api = {
  state: () => publicState(),

  login(b) {
    const p = phone(b.phone);
    if (!db.people[p]) {
      const name = text(b.name);
      if (!name) return { needName: true };
      need(!Object.values(db.people).includes(name), 'השם כבר רשום עם טלפון אחר. פנו לאחראי');
      need(Object.keys(db.people).length < 2000, 'לא ניתן להוסיף עוד');
      db.people[p] = name;
      save();
    }
    return myState({ phone: p, name: db.people[p] });
  },
  confirm(b) {
    const me = who(b), a = myAssignment(b, me);
    need(time(b.time), 'נא לבחור מתי');
    Object.assign(a, { phone: me.phone, status: 'confirmed', time: time(b.time), at: new Date().toISOString() });
    save();
    return myState(me);
  },
  release(b) {
    const me = who(b), a = myAssignment(b, me);
    Object.assign(a, { phone: me.phone, status: 'declined', at: new Date().toISOString() });
    save();
    return myState(me);
  },
  join(b) {
    const me = who(b), s = findShul(b.shulId);
    need(time(b.time), 'נא לבחור מתי');
    const only = text(b.only, 10);
    need(!only || upcoming().includes(only), 'אפשר לבחור רק שבת או חג קרובים');
    const old = db.assignments.find(a => a.shulId === s.id && mine(a, me) && (a.only || '') === only);
    const rec = { status: 'confirmed', phone: me.phone, time: time(b.time), at: new Date().toISOString() };
    if (old) Object.assign(old, rec);
    else {
      need(db.assignments.length < 5000, 'לא ניתן להוסיף עוד');
      db.assignments.push(Object.assign({ id: id(), shulId: s.id, person: me.name, note: '' }, only ? { only } : {}, rec));
    }
    save();
    return myState(me);
  },
  /* היעדרות חד־פעמית משיבוץ קבוע (away=false מבטל אותה). */
  skip(b) {
    const me = who(b), a = myAssignment(b, me);
    need(a.status === 'confirmed' && !a.only, 'אפשר רק בשיבוץ קבוע ומאושר');
    need(upcoming().includes(b.week), 'אפשר לבחור רק שבת או חג קרובים');
    const open = openDates();
    a.skips = (a.skips || []).filter(w => w !== b.week && w >= open[open.length - 1]);
    if (b.away !== false) a.skips.push(b.week);
    save();
    return myState(me);
  },
  report(b) {
    const me = who(b), a = myAssignment(b, me);
    need(a.status === 'confirmed', 'קודם יש לאשר את השיבוץ');
    need(openDates().includes(b.week), 'הדיווח על היום הזה נפתח רק אחרי צאת השבת או החג');
    need(typeof b.went === 'boolean', 'נא לבחור אם הלכתם');
    need(a.only ? a.only === b.week : !(a.skips || []).includes(b.week), 'בשבת הזו לא היית משובץ כאן');
    const n = Math.min(Math.max(parseInt(b.participants, 10) || 0, 0), 9999);
    const others = [...new Set((Array.isArray(b.with) ? b.with : []).map(n => text(n, 40)).filter(n => n && n !== me.name))].slice(0, 10);
    const r = { with: b.went ? others : [], assignmentId: a.id, shulId: a.shulId, person: me.name, phone: me.phone, week: b.week, went: b.went, participants: b.went ? n : 0, note: text(b.note, 1000), at: new Date().toISOString() };
    const i = db.reports.findIndex(x => x.assignmentId === r.assignmentId && x.week === r.week && x.phone === r.phone);
    if (i >= 0) db.reports[i] = r;
    else { need(db.reports.length < 50000, 'לא ניתן להוסיף עוד'); db.reports.push(r); }
    save();
    return myState(me);
  },

  adminState: () => adminData(),
  adminForget(b) {
    delete db.people[phone(b.phone)];
    save();
    return adminData();
  },
  adminStatus(b) {
    const a = findAssignment(b.id);
    need(['proposed', 'confirmed'].includes(b.status), 'מצב לא מוכר');
    a.status = b.status;
    if (b.status === 'proposed') Object.assign(a, { phone: '', note: '' });
    save();
    return adminData();
  },
  adminDelete(b) {
    findAssignment(b.id);
    db.assignments = db.assignments.filter(a => a.id !== b.id);
    save();
    return adminData();
  },
  adminAdd(b) {
    let s = b.shulId ? findShul(b.shulId) : null;
    if (!s) {
      s = { id: id(), name: need(text(b.shulName), 'נא להזין שם בית כנסת'), area: text(b.area), address: text(b.address), gabbaim: [], note: '' };
      db.shuls.push(s);
    }
    if (text(b.person)) db.assignments.push({ id: id(), shulId: s.id, person: text(b.person), time: time(b.time), status: 'proposed', phone: '', note: '' });
    save();
    return adminData();
  },
  /* טעינת קובץ נתונים. מחליף הכול, לכן דורש replace כשכבר יש נתונים. */
  adminImport(b) {
    const d = b.data || {};
    need(Array.isArray(d.shuls) && Array.isArray(d.assignments), 'הקובץ אינו בפורמט הנכון');
    need(!db.shuls.length || b.replace === true, 'כבר קיימים נתונים');
    if (db.shuls.length) fs.copyFileSync(DB_FILE, DB_FILE + '.' + Date.now() + '.bak');
    const shuls = d.shuls.map(s => ({
      id: text(s.id) || id(), name: need(text(s.name), 'בית כנסת בלי שם'), area: text(s.area), address: text(s.address),
      gabbaim: (s.gabbaim || []).map(g => ({ name: text(g.name), phone: text(g.phone) })), note: text(s.note, 300),
    }));
    const ids = new Set(shuls.map(s => s.id));
    const assignments = d.assignments.map(a => ({
      id: text(a.id) || id(), shulId: need(ids.has(a.shulId) && a.shulId, 'שיבוץ לבית כנסת שלא קיים'),
      person: need(text(a.person), 'שיבוץ בלי שם'), time: time(a.time),
      status: ['confirmed', 'declined'].includes(a.status) ? a.status : 'proposed',
      phone: text(a.phone), note: text(a.note, 300), at: text(a.at),
      ...(a.only ? { only: text(a.only, 10) } : {}), ...(a.skips ? { skips: a.skips.map(w => text(w, 10)) } : {}),
    }));
    const people = {};
    for (const [p, n] of Object.entries(d.people || {})) if (/^0\d{8,9}$/.test(p)) people[p] = text(n);
    const reports = (d.reports || []).map(r => ({
      assignmentId: text(r.assignmentId), shulId: text(r.shulId), person: text(r.person), phone: text(r.phone), week: text(r.week),
      went: r.went === true, participants: Number(r.participants) || 0, note: text(r.note, 1000), at: text(r.at),
      with: (r.with || []).map(n => text(n, 40)),
    }));
    db = { shuls, assignments, people, reports };
    save();
    return adminData();
  },
};

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(obj));

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && (url === '/' || url === '/index.html')) {
    return send(res, 200, 'text/html; charset=utf-8', fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
  }
  if (req.method === 'GET' && url === '/logo.png') {
    return send(res, 200, 'image/png', fs.readFileSync(path.join(__dirname, 'public', 'logo.png')));
  }
  const name = url.replace(/^\/api\//, '');
  if (req.method !== 'POST' || !url.startsWith('/api/') || !Object.prototype.hasOwnProperty.call(api, name)) {
    return json(res, 404, { error: 'לא נמצא' });
  }
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 1e6) req.destroy(); });
  req.on('end', () => {
    try {
      const body = JSON.parse(raw || '{}') || {};
      // בפרוקסי (Railway) הכתובת האמיתית היא האחרונה ברשימה
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').pop().trim();
      if (name.startsWith('admin')) admin(body, ip);
      json(res, 200, api[name](body));
    } catch (e) {
      if (!(e instanceof Fail)) console.error(e);
      json(res, 400, { error: e instanceof Fail ? e.message : 'שגיאה' });
    }
  });
});
ready.then(() => server.listen(PORT, () => console.log('listening on ' + PORT)));
