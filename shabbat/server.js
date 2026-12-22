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

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ADMIN_CODE = process.env.ADMIN_CODE || '';
const DB_FILE = path.join(DATA_DIR, 'db.json');
const TIMES = ['', 'אחרי שחרית', 'סעודה שלישית', 'אחר'];

fs.mkdirSync(DATA_DIR, { recursive: true });
let db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : { shuls: [], assignments: [] };
function save() {
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db, null, 1));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}

const id = () => crypto.randomBytes(8).toString('hex');
const text = (v, max = 80) => String(v == null ? '' : v).trim().slice(0, max);
const time = v => (TIMES.includes(v) ? v : '');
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

/** מה שכל גולש רואה: בלי טלפונים, גבאים והערות להנהלה. */
function publicState() {
  return {
    shuls: db.shuls.map(s => ({ id: s.id, name: s.name, area: s.area, address: s.address })),
    assignments: db.assignments.map(a => ({ id: a.id, shulId: a.shulId, person: a.person, time: a.time, status: a.status })),
  };
}

const api = {
  state: () => publicState(),

  confirm(b) {
    const a = findAssignment(b.id);
    need(a.status === 'proposed', 'השיבוץ כבר עודכן. לשינוי פנו לאחראי');
    Object.assign(a, { phone: phone(b.phone), status: 'confirmed', time: time(b.time), note: text(b.note, 300), at: new Date().toISOString() });
    save();
    return publicState();
  },
  decline(b) {
    const a = findAssignment(b.id);
    need(a.status === 'proposed', 'השיבוץ כבר עודכן. לשינוי פנו לאחראי');
    Object.assign(a, { phone: phone(b.phone), status: 'declined', note: text(b.note, 300), at: new Date().toISOString() });
    save();
    return publicState();
  },
  join(b) {
    const s = findShul(b.shulId);
    const person = need(text(b.person), 'נא להזין שם');
    need(!db.assignments.some(a => a.shulId === s.id && a.person === person && a.status !== 'declined'), 'השם כבר רשום בבית הכנסת הזה');
    need(db.assignments.length < 2000, 'לא ניתן להוסיף עוד');
    db.assignments.push({ id: id(), shulId: s.id, person, time: time(b.time), status: 'confirmed', phone: phone(b.phone), note: text(b.note, 300), at: new Date().toISOString() });
    save();
    return publicState();
  },

  adminState: () => db,
  adminStatus(b) {
    const a = findAssignment(b.id);
    need(['proposed', 'confirmed'].includes(b.status), 'מצב לא מוכר');
    a.status = b.status;
    if (b.status === 'proposed') Object.assign(a, { phone: '', note: '' });
    save();
    return db;
  },
  adminDelete(b) {
    findAssignment(b.id);
    db.assignments = db.assignments.filter(a => a.id !== b.id);
    save();
    return db;
  },
  adminAdd(b) {
    let s = b.shulId ? findShul(b.shulId) : null;
    if (!s) {
      s = { id: id(), name: need(text(b.shulName), 'נא להזין שם בית כנסת'), area: text(b.area), address: text(b.address), gabbaim: [], note: '' };
      db.shuls.push(s);
    }
    if (text(b.person)) db.assignments.push({ id: id(), shulId: s.id, person: text(b.person), time: time(b.time), status: 'proposed', phone: '', note: '' });
    save();
    return db;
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
    }));
    db = { shuls, assignments };
    save();
    return db;
  },
};

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(obj));

http.createServer((req, res) => {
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
}).listen(PORT, () => console.log('listening on ' + PORT));
