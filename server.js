/**
 * בית אור – שרת שיבוץ שיעורים למרחב הלמידה (בנות מנחם).
 * Node ללא תלויות. מגיש את public/index.html ומממש API ב-POST /api/<פעולה>.
 * הנתונים נשמרים בקובץ JSON בתיקייה DATA_DIR (ב-Railway: volume ב-/data).
 *
 * כניסה: מורה מקלידה את מספר הטלפון שלה (כפי שהוזן ברשימת המורות בצד הניהול).
 * הנהלה: קוד ניהול (משתנה הסביבה ADMIN_CODE).
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ai = require('./ai');

const CONFIG = {
  SCHOOL_NAME: 'בנות מנחם',
  SPACE_NAME: 'בית אור',
  TIMEZONE: 'Asia/Jerusalem',
  // כמה ימים קדימה פתוח לשיבוץ – ברירת מחדל (ההנהלה יכולה לשנות בהגדרות)
  DAYS_AHEAD: 10,
  MAX_DAYS_AHEAD: 90,
  // 0=ראשון ... 5=שישי
  SCHOOL_DAYS: [0, 1, 2, 3, 4, 5],
  // מספר השיעורים בכל יום – ברירת מחדל (ההנהלה יכולה לשנות בהגדרות). 5=שישי
  DEFAULT_LESSONS_PER_DAY: { 0: 6, 1: 6, 2: 6, 3: 6, 4: 6, 5: 3 },
  MAX_LESSONS: 10,
  // כמה ימים אחורה שיעור שעבר מופיע כ"ממתין למשוב"
  FEEDBACK_DAYS: 60,
  // תזכורת למשוב: על שיעורים מ־10 הימים האחרונים, החל מ־13:30 ביום השיעור
  FEEDBACK_REMIND_DAYS: 10,
  FEEDBACK_REMIND_TIME: '13:30',
};

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const ADMIN_CODE = process.env.ADMIN_CODE || '';

/* ---------- Storage ---------- */

fs.mkdirSync(DATA_DIR, { recursive: true });
let db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : {};
db.teachers = db.teachers || [];
db.bookings = db.bookings || [];
db.sessions = db.sessions || {};
// רשימות המתנה לשיעורים תפוסים: { id, date, lesson, teacherId, className, topic, createdAt }
db.waitlist = db.waitlist || [];
// הודעות למורות (למשל "קיבלת שיעור מרשימת ההמתנה"): { id, teacherId, text, createdAt, read }
db.notices = db.notices || [];
// שיבוצים קבועים שההנהלה קבעה: { id, teacherId, teacher, weekday, lesson, className, topic, from, to, createdAt }
db.series = db.series || [];
// הגדרות שהמנהלת קובעת: תקופת הפעילות, ימי חופש ושעות השיעורים
db.settings = Object.assign({
  startDate: '', endDate: '', vacations: [], lessonTimes: [], weeklyLimit: 0,
  daysAhead: CONFIG.DAYS_AHEAD,
  lessonsPerDay: Object.assign({}, CONFIG.DEFAULT_LESSONS_PER_DAY),
  // שיעורים חסומים ביום מסוים: { id, date, lessons: [3, 4], name }
  blockedSlots: [],
  // רשימות התשובות בשאלון המשוב (ההנהלה עורכת)
  // החלונית שקופצת למורה אחרי השתבצות (ההנהלה עורכת ויכולה לכבות)
  rulesPopup: {
    enabled: true,
    title: 'שימי לב!',
    main: 'מחובתך לדאוג שבית אור נשאר מסודר!',
    items: ['הפופים, הספרים, השולחנות, הכיסאות – במקום!', 'הבנות לא מכניסות אוכל'],
    button: 'אישור ✓',
  },
  quizLists: {
    activities: ['תחנות', 'חושים', 'תנועה', 'יצירה', 'שיח ודיון', 'משחק', 'דרמה', 'ניסוי וחקר', 'קריאה וסיפור', 'מוזיקה'],
    goals: ['למידת תוכן חדש', 'חזרה וחיזוק', 'העמקה ערכית־רגשית', 'גיבוש כיתתי', 'הכנה לחג או לפרשה'],
    aids: ['פופים', 'הפינה העגולה', 'פינת קריאה וספרייה', 'כלי יצירה', 'מקרן ומסך', 'לוח מחיק', 'ערכת חושים'],
  },
}, db.settings);

function daysAhead() { return db.settings.daysAhead > 0 ? db.settings.daysAhead : CONFIG.DAYS_AHEAD; }

/** Reason a specific lesson on a date is blocked by the admin ('' if not). */
function slotBlocked(date, lesson) {
  const b = db.settings.blockedSlots.find(x => x.date === date && x.lessons.indexOf(lesson) >= 0);
  return b ? b.name || 'לא זמין' : '';
}

function blockedBetween(start, end) {
  const out = {};
  db.settings.blockedSlots.forEach(b => {
    if (b.date >= start && b.date <= end) b.lessons.forEach(l => { out[b.date + '|' + l] = b.name || 'לא זמין'; });
  });
  return out;
}

function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE);
}

/* ---------- Dates ---------- */

/** Current time in Israel as "HH:MM". */
function nowTime() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: CONFIG.TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
}

/** The teacher's recent lessons that still have no feedback (newest first). */
function feedbackDue(teacher, w) {
  if (!teacher) return [];
  const from = addDays(w.today, -CONFIG.FEEDBACK_REMIND_DAYS);
  const todayCounts = nowTime() >= CONFIG.FEEDBACK_REMIND_TIME;
  return db.bookings
    .filter(b => b.teacherId === teacher.id && !hasFb(b) && b.date >= from && (b.date < w.today || (b.date === w.today && todayCounts)))
    .sort((a, b) => (b.date + b.lesson).localeCompare(a.date + a.lesson))
    .map(b => ({ id: b.id, date: b.date, lesson: b.lesson, teacher: b.teacher, className: b.className, topic: b.topic, mine: true }));
}

function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CONFIG.TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function parseDate(s) { const p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
function addDays(s, n) { const d = parseDate(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function dow(s) { return parseDate(s).getUTCDay(); }

/** The visible range: from the Sunday of the first school week through the Saturday after the last open day. */
function windowNow() {
  const today = todayStr();
  const last = addDays(today, daysAhead());
  const start = dow(today) === 6 ? addDays(today, 1) : addDays(today, -dow(today));
  return { today, last, start, end: addDays(last, 6 - dow(last)) };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Lessons per weekday as set by the admin. Affects new bookings only; existing ones stay. */
function lessonsPerDay() {
  const out = {};
  CONFIG.SCHOOL_DAYS.forEach(d => {
    const n = db.settings.lessonsPerDay && db.settings.lessonsPerDay[d];
    out[d] = Number.isInteger(n) ? n : CONFIG.DEFAULT_LESSONS_PER_DAY[d];
  });
  return out;
}
function lessonsOnDay(date) { return lessonsPerDay()[dow(date)] || 0; }
function maxLessons() { return Math.max.apply(null, Object.values(lessonsPerDay()).concat([1])); }

function lessons(count) {
  const times = db.settings.lessonTimes || [];
  return Array.from({ length: count || maxLessons() }, (_, i) => ({ id: i + 1, name: 'שעה ' + (i + 1), time: times[i] || '' }));
}

/** Why a day is closed ('' if open): vacation name, or outside the active period. */
function closedReason(date) {
  const st = db.settings;
  if (st.startDate && date < st.startDate) return 'לפני תחילת הפעילות';
  if (st.endDate && date > st.endDate) return 'אחרי סיום הפעילות';
  const v = st.vacations.find(x => date >= x.from && date <= x.to);
  return v ? v.name || 'חופש' : '';
}

function closedDatesBetween(start, end) {
  const out = {};
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const r = closedReason(d);
    if (r) out[d] = r;
  }
  return out;
}

function isBookable(date, w) {
  if (!DATE_RE.test(date)) return false;
  if (date < w.today || date > w.last) return false;
  if (CONFIG.SCHOOL_DAYS.indexOf(dow(date)) < 0) return false;
  return !closedReason(date);
}

/* ---------- Calendar (Hebcal, Israel) ---------- */

const calCache = new Map();
async function getCalendar(start, end) {
  const key = start + ':' + end;
  const hit = calCache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const out = { parashot: {}, holidays: {} };
  try {
    const url = 'https://www.hebcal.com/hebcal?v=1&cfg=json&i=on&lg=he&s=on&maj=on&min=on&mod=on&nx=on&ss=off&mf=off&c=off' +
      '&start=' + start + '&end=' + addDays(end, 1);
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return out;
    ((await res.json()).items || []).forEach(it => {
      const d = String(it.date).slice(0, 10);
      const title = it.hebrew || it.title;
      if (it.category === 'parashat') out.parashot[d] = /^פרשת/.test(title) ? title : 'פרשת ' + title;
      else (out.holidays[d] = out.holidays[d] || []).push(title);
    });
    calCache.set(key, { value: out, until: Date.now() + 6 * 3600 * 1000 });
  } catch (e) {
    console.error('Hebcal:', e.message);
  }
  return out;
}

/* ---------- Helpers ---------- */

class UserError extends Error {}
class AuthError extends UserError {}
const fail = (msg) => { throw new UserError(msg); };

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}
/** Like clean() but keeps line breaks (for feedback text). */
function cleanMultiline(v, max) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

/** Normalize an Israeli phone number to 0XXXXXXXXX, or '' if invalid. */
function normPhone(v) {
  let d = String(v == null ? '' : v).replace(/\D/g, '');
  if (d.startsWith('972')) d = '0' + d.slice(3);
  if (d && d[0] !== '0') d = '0' + d;
  return /^0\d{8,9}$/.test(d) ? d : '';
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function teacherById(id) { return db.teachers.find(t => t.id === id); }

function publicBooking(b, ctx) {
  return {
    id: b.id, date: b.date, lesson: b.lesson, teacher: b.teacher, className: b.className, topic: b.topic,
    mine: !!(ctx && ctx.teacher) && b.teacherId === ctx.teacher.id,
    hasFeedback: hasFb(b),
    fixed: !!b.seriesId,
  };
}

function requireTeacher(ctx) { if (!ctx.teacher) throw new AuthError('יש להיכנס עם מספר הטלפון'); }
/** Effective weekly limit for a teacher (0 = unlimited): her personal limit, else the general one. */
function weeklyLimitOf(t) {
  if (t && t.weeklyLimit > 0) return t.weeklyLimit;
  return db.settings.weeklyLimit > 0 ? db.settings.weeklyLimit : 0;
}
function weekStartOf(date) { return addDays(date, -dow(date)); }
function countInWeek(teacherId, date) {
  const ws = weekStartOf(date), we = addDays(ws, 6);
  return db.bookings.filter(b => b.teacherId === teacherId && b.date >= ws && b.date <= we).length;
}
/** Parse an admin-entered limit: '' or 0 = none, otherwise 1..30. */
function parseLimit(v) {
  if (v === '' || v == null) return 0;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 30) fail('מגבלת השעות צריכה להיות מספר שלם בין 0 ל־30');
  return n;
}

function requireView(ctx) { if (!ctx.teacher && !ctx.admin && !ctx.guest) throw new AuthError('יש להיכנס עם מספר הטלפון'); }
function requireAny(ctx) { if (!ctx.teacher && !ctx.admin) throw new AuthError('יש להיכנס עם מספר הטלפון'); }
function requireAdmin(ctx) { if (!ctx.admin) throw new AuthError('קוד ניהול שגוי'); }
function canManage(ctx, b) { return ctx.admin || (ctx.teacher && b.teacherId === ctx.teacher.id); }

function resolveCtx(auth) {
  auth = auth || {};
  const ctx = { teacher: null, admin: false, guest: !!auth.guest };
  if (ADMIN_CODE && auth.adminCode && safeEqual(auth.adminCode, ADMIN_CODE)) ctx.admin = true;
  const s = auth.token && Object.prototype.hasOwnProperty.call(db.sessions, auth.token) ? db.sessions[auth.token] : null;
  if (s) {
    const t = teacherById(s.teacherId);
    if (t && t.active) ctx.teacher = t;
  }
  return ctx;
}

/** Per-slot waitlist summary for the schedule: count, and my place in line. */
function waitlistView(ctx, w) {
  const out = {};
  db.waitlist.filter(x => x.date >= w.today && x.date <= w.end)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .forEach(x => {
      const k = x.date + '|' + x.lesson;
      const v = out[k] || (out[k] = { count: 0 });
      v.count++;
      if (ctx.teacher && x.teacherId === ctx.teacher.id) { v.mine = x.id; v.pos = v.count; }
    });
  return out;
}

function shortDate(d) { return Number(d.slice(8)) + '.' + Number(d.slice(5, 7)); }

function hoursText(n) { return n === 1 ? 'שעה אחת' : n + ' שעות'; }

function notify(teacherId, text) {
  db.notices.push({ id: crypto.randomUUID(), teacherId, text, createdAt: new Date().toISOString(), read: false });
}

/**
 * A slot was freed: give it to the first teacher on its waitlist who can still take it
 * (active, under her weekly limit), and leave her a notice. Caller saves.
 */
function promoteWaitlist(date, lesson) {
  const today = windowNow().today;
  db.waitlist = db.waitlist.filter(x => x.date >= today);
  if (date < today || db.bookings.some(b => b.date === date && b.lesson === lesson)) return;
  const queue = db.waitlist.filter(x => x.date === date && x.lesson === lesson)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const entry of queue) {
    db.waitlist = db.waitlist.filter(x => x !== entry);
    const t = teacherById(entry.teacherId);
    if (!t || !t.active) continue;
    const limit = weeklyLimitOf(t);
    if (limit && countInWeek(t.id, date) >= limit) {
      notify(t.id, 'התפנתה שעה ' + lesson + ' ב־' + shortDate(date) + ' שחיכית לו, אבל הגעת למכסה השבועית ולכן הוא עבר הלאה.');
      continue;
    }
    db.bookings.push({
      id: crypto.randomUUID(), date, lesson, teacherId: t.id, teacher: t.name,
      className: entry.className, topic: entry.topic, createdAt: new Date().toISOString(), fromWaitlist: true,
    });
    notify(t.id, 'התפנה השיעור שחיכית לו ושובצת אליו אוטומטית: ' + 'שעה ' + lesson + ', ' + shortDate(date) + ' (' + entry.className + '). אם הוא כבר לא מתאים לך – אפשר לבטל בלוח.');
    return;
  }
}

/** Remove a booking and pass the slot to the waitlist. Caller saves. */
function removeBooking(b) {
  db.bookings = db.bookings.filter(x => x !== b);
  promoteWaitlist(b.date, b.lesson);
}

/* ---------- Feedback helpers ---------- */

/** A booking has feedback if it has text or a filled questionnaire. */
function hasFb(b) { return !!(b.feedback && (b.feedback.text || b.feedback.mode === 'quiz')); }

/** Feedback as shown to a viewer: the private note to the admin only goes to its writer and the admin. */
function fbFor(b, ctx) {
  if (!b.feedback) return null;
  if (ctx && canManage(ctx, b)) return b.feedback;
  const f = Object.assign({}, b.feedback);
  delete f.spaceIssue; delete f.spaceIssueDone;
  return f;
}

const QUIZ_CHOICES = {
  achieved: ['yes', 'partly', 'no'],
  recommend: ['very', 'changes', 'less'],
  prep: ['none', 'half', 'more'],
};

function pickList(v, allowed) {
  return Array.from(new Set((Array.isArray(v) ? v : []).map(x => clean(x, 40)).filter(x => allowed.indexOf(x) >= 0))).slice(0, 12);
}

/* ---------- AI helpers ---------- */

const aiCalls = new Map();
function checkAiRate(key) {
  const now = Date.now();
  const a = aiCalls.get(key);
  if (!a || a.reset < now) { aiCalls.set(key, { n: 1, reset: now + 60 * 60 * 1000 }); return; }
  if (++a.n > 40) fail('הגעת למספר הפניות המרבי לעוזר ה־AI בשעה הזו. נסי שוב מאוחר יותר');
}

async function lessonCtx(b) {
  const sat = addDays(b.date, 6 - dow(b.date));
  const cal = await getCalendar(addDays(sat, -6), sat);
  return { date: b.date, parasha: cal.parashot[sat] || '', className: b.className, topic: b.topic };
}

/** Tag a feedback in the background; skip if it changed meanwhile. */
function tagInBackground(b) {
  if (!ai.enabled()) return;
  const stamp = b.feedback.updatedAt;
  (async () => {
    try {
      const tags = await ai.tagFeedback(await lessonCtx(b), b.feedback.text);
      if (b.feedback && b.feedback.updatedAt === stamp) { b.feedback.tags = tags; save(); }
    } catch (e) {
      console.error('Tagging failed:', e.message);
    }
  })();
}

function adminData() {
  const w = windowNow();
  const from = addDays(w.today, -CONFIG.FEEDBACK_DAYS);
  return {
    today: w.today,
    teachers: db.teachers.map(t => ({ id: t.id, name: t.name, phone: t.phone, active: t.active, weeklyLimit: t.weeklyLimit || 0, rulesOff: !!t.rulesOff })),
    settings: db.settings,
    lessonCount: maxLessons(),
    lessonsByDay: lessonsPerDay(),
    maxLessons: CONFIG.MAX_LESSONS,
    maxDaysAhead: CONFIG.MAX_DAYS_AHEAD,
    defaultDaysAhead: CONFIG.DAYS_AHEAD,
    bookings: db.bookings.filter(b => b.date >= from).map(b => publicBooking(b, null))
      .sort((a, b) => (a.date + a.lesson).localeCompare(b.date + b.lesson)),
    series: db.series.map(x => Object.assign({}, x, {
      future: db.bookings.filter(b => b.seriesId === x.id && b.date >= w.today).length,
    })),
    waitingCount: db.waitlist.filter(x => x.date >= w.today).length,
    ai: ai.enabled(),
    issues: db.bookings.filter(b => b.feedback && b.feedback.spaceIssue)
      .map(b => ({ id: b.id, date: b.date, lesson: b.lesson, teacher: b.teacher, className: b.className, text: b.feedback.spaceIssue, done: !!b.feedback.spaceIssueDone }))
      .sort((a, b) => (Number(a.done) - Number(b.done)) || b.date.localeCompare(a.date)),
    feedback: db.bookings.filter(hasFb)
      .map(b => Object.assign(publicBooking(b, null), { feedback: b.feedback, canEdit: true }))
      .sort((a, b) => (b.date + b.lesson).localeCompare(a.date + a.lesson)),
  };
}

/* ---------- Login rate limit ---------- */

const attempts = new Map();
function checkRate(ip) {
  const now = Date.now();
  const a = attempts.get(ip);
  if (!a || a.reset < now) { attempts.set(ip, { n: 0, reset: now + 15 * 60 * 1000 }); return; }
  if (a.n >= 15) fail('יותר מדי ניסיונות כניסה. נסי שוב בעוד כמה דקות');
}
function noteFailure(ip) { const a = attempts.get(ip); if (a) a.n++; }

/* ---------- API ---------- */

const api = {
  login(ctx, phone, meta) {
    checkRate(meta.ip);
    const p = normPhone(phone);
    const t = p && db.teachers.find(x => x.phone === p && x.active);
    if (!t) { noteFailure(meta.ip); fail('המספר לא נמצא ברשימת המורות. אם זו טעות, פני לאחראית המרחב'); }
    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = { teacherId: t.id, createdAt: new Date().toISOString() };
    save();
    return { token, me: { id: t.id, name: t.name } };
  },

  logout(ctx, _x, meta) {
    if (meta.token && db.sessions[meta.token]) { delete db.sessions[meta.token]; save(); }
    return true;
  },

  async getState(ctx) {
    requireView(ctx);
    const w = windowNow();
    // Bookings made before a change to the number of lessons stay visible, so the grid covers them too.
    const weekBookings = db.bookings.filter(b => b.date >= w.start && b.date <= w.end);
    return {
      me: ctx.teacher ? {
        id: ctx.teacher.id, name: ctx.teacher.name, weeklyLimit: weeklyLimitOf(ctx.teacher),
        rulesShown: ctx.teacher.rulesShown || 0, rulesOff: !!ctx.teacher.rulesOff,
      } : null,
      admin: ctx.admin,
      guest: !ctx.teacher && !ctx.admin,
      window: w,
      config: {
        schoolName: CONFIG.SCHOOL_NAME, spaceName: CONFIG.SPACE_NAME, daysAhead: daysAhead(),
        schoolDays: CONFIG.SCHOOL_DAYS, lessons: lessons(Math.max.apply(null, [maxLessons()].concat(weekBookings.map(b => b.lesson)))),
        lessonsByDay: lessonsPerDay(), closedDates: closedDatesBetween(w.start, w.end),
        blockedSlots: blockedBetween(w.start, w.end),
        ai: ai.enabled(),
        quiz: db.settings.quizLists,
        rulesPopup: db.settings.rulesPopup,
      },
      teachers: ctx.admin ? db.teachers.filter(t => t.active).map(t => ({ id: t.id, name: t.name })) : [],
      bookings: weekBookings.map(b => publicBooking(b, ctx)),
      waitlist: waitlistView(ctx, w),
      feedbackDue: feedbackDue(ctx.teacher, w),
      notices: ctx.teacher ? db.notices.filter(n => n.teacherId === ctx.teacher.id && !n.read).map(n => ({ id: n.id, text: n.text, createdAt: n.createdAt })) : [],
      calendar: await getCalendar(w.start, w.end),
    };
  },

  /**
   * המורה אישרה את חלונית "שימי לב – לשמור על בית אור מסודר" שקופצת אחרי שיבוץ.
   * off: "אל תזכירו לי" – אפשרי מהפעם השלישית שהחלונית מוצגת.
   */
  ackRules(ctx, req) {
    requireTeacher(ctx);
    const t = ctx.teacher;
    t.rulesShown = (t.rulesShown || 0) + 1;
    if (req && req.off && t.rulesShown >= 3) t.rulesOff = true;
    save();
    return { rulesShown: t.rulesShown, rulesOff: !!t.rulesOff };
  },

  /** הצטרפות לרשימת ההמתנה של שיעור תפוס. */
  joinWaitlist(ctx, req) {
    requireTeacher(ctx);
    req = req || {};
    const date = String(req.date || '');
    const lesson = Number(req.lesson);
    const className = clean(req.className, 30);
    const topic = clean(req.topic, 120);
    if (!className) fail('יש למלא כיתה');
    if (!isBookable(date, windowNow()) || !(lesson >= 1 && lesson <= lessonsOnDay(date))) fail('לא ניתן להצטרף להמתנה לשיעור הזה');
    if (slotBlocked(date, lesson)) fail('השיעור הזה לא זמין');
    const taken = db.bookings.find(b => b.date === date && b.lesson === lesson);
    if (!taken) fail('השיעור פנוי – אפשר פשוט להשתבץ אליו');
    if (taken.teacherId === ctx.teacher.id) fail('השיעור כבר שלך');
    if (db.waitlist.some(x => x.date === date && x.lesson === lesson && x.teacherId === ctx.teacher.id)) fail('את כבר ברשימת ההמתנה לשיעור הזה');
    db.waitlist.push({ id: crypto.randomUUID(), date, lesson, teacherId: ctx.teacher.id, className, topic, createdAt: new Date().toISOString() });
    save();
    return api.getState(ctx);
  },

  leaveWaitlist(ctx, id) {
    requireTeacher(ctx);
    const before = db.waitlist.length;
    db.waitlist = db.waitlist.filter(x => !(x.id === id && x.teacherId === ctx.teacher.id));
    if (db.waitlist.length === before) fail('לא נמצאת ברשימת ההמתנה');
    save();
    return api.getState(ctx);
  },

  markNoticesRead(ctx) {
    requireTeacher(ctx);
    db.notices.forEach(n => { if (n.teacherId === ctx.teacher.id) n.read = true; });
    // Keep only recent notices.
    const cutoff = new Date(Date.now() - 90 * 864e5).toISOString();
    db.notices = db.notices.filter(n => !n.read || n.createdAt > cutoff);
    save();
    return api.getState(ctx);
  },

  book(ctx, req) {
    requireAny(ctx);
    req = req || {};
    let t = ctx.teacher;
    if (ctx.admin && req.teacherId) t = teacherById(String(req.teacherId));
    if (!t) fail('יש לבחור מורה');
    const date = String(req.date || '');
    const lesson = Number(req.lesson);
    const className = clean(req.className, 30);
    const topic = clean(req.topic, 120);
    if (!className) fail('יש למלא כיתה');
    if (!(lesson >= 1 && lesson <= CONFIG.MAX_LESSONS)) fail('שעה לא תקינה');
    if (date && DATE_RE.test(date) && lesson > lessonsOnDay(date)) fail('ביום הזה יש רק ' + lessonsOnDay(date) + ' שעות');
    if (!isBookable(date, windowNow())) fail('לא ניתן להשתבץ בתאריך זה');
    // No await between the check and the write, so concurrent requests cannot double-book.
    const taken = db.bookings.find(b => b.date === date && b.lesson === lesson);
    if (taken) fail('השעה הזו כבר תפוסה – ' + taken.teacher + ' השתבצה אליה');
    const blocked = slotBlocked(date, lesson);
    if (blocked && !ctx.admin) fail('השיעור הזה לא זמין לשיבוץ (' + blocked + ')');
    const limit = weeklyLimitOf(t);
    if (limit && !ctx.admin && countInWeek(t.id, date) >= limit) {
      fail('הגעת למכסה של ' + (limit === 1 ? 'שעה אחת' : limit + ' שעות') + ' בשבוע הזה. אפשר לבטל שיבוץ אחר או לפנות להנהלה');
    }
    db.bookings.push({
      id: crypto.randomUUID(), date, lesson, teacherId: t.id, teacher: t.name, className, topic,
      createdAt: new Date().toISOString(),
    });
    save();
    return api.getState(ctx);
  },

  cancel(ctx, id) {
    requireAny(ctx);
    const b = db.bookings.find(x => x.id === String(id || ''));
    if (!b) fail('השיבוץ לא נמצא (אולי כבר בוטל)');
    if (!canManage(ctx, b)) fail('אפשר לבטל רק שיבוץ שלך');
    if (b.date < windowNow().today && !ctx.admin) fail('לא ניתן לבטל שיעור שכבר עבר');
    removeBooking(b);
    save();
    return api.getState(ctx);
  },

  /** דף המשובים: כל המשובים, ושיעורים שעברו וממתינים למשוב. */
  async getFeedback(ctx) {
    requireAny(ctx);
    const w = windowNow();
    const from = addDays(w.today, -CONFIG.FEEDBACK_DAYS);
    const has = hasFb;
    const feed = db.bookings.filter(has);
    const pending = db.bookings.filter(b => !has(b) && b.date <= w.today && b.date >= from && canManage(ctx, b));
    const all = feed.concat(pending);
    let calendar = { parashot: {}, holidays: {} };
    if (all.length) {
      const min = all.reduce((m, b) => (b.date < m ? b.date : m), w.today);
      calendar = await getCalendar(addDays(min, -dow(min)), addDays(w.today, 6 - dow(w.today)));
    }
    const out = b => Object.assign(publicBooking(b, ctx), { feedback: fbFor(b, ctx), canEdit: canManage(ctx, b) });
    const byDateDesc = (a, b) => (b.date + b.lesson).localeCompare(a.date + a.lesson);
    return {
      today: w.today,
      lessons: lessons(CONFIG.MAX_LESSONS),
      ai: ai.enabled(),
      quiz: db.settings.quizLists,
      feed: feed.map(out).sort(byDateDesc),
      pending: pending.map(out).sort(byDateDesc),
      calendar,
    };
  },

  /**
   * כתיבה/עריכה של משוב על שיעור שעבר – בשאלון (mode: 'quiz') או בטקסט חופשי (mode: 'text').
   * req.delete מוחק את המשוב.
   */
  saveFeedback(ctx, req) {
    requireAny(ctx);
    req = req || {};
    const b = db.bookings.find(x => x.id === String(req.id || ''));
    if (!b) fail('השיעור לא נמצא');
    if (!canManage(ctx, b)) fail('רק המורה שלימדה את השיעור יכולה לכתוב עליו משוב');
    if (b.date > windowNow().today) fail('אפשר לכתוב משוב רק אחרי שהשיעור התקיים');
    if (req.delete) {
      delete b.feedback;
      save();
      return api.getFeedback(ctx);
    }
    const lists = db.settings.quizLists;
    const mode = req.mode === 'quiz' ? 'quiz' : 'text';
    const engagement = Number(req.engagement);
    const fb = {
      mode,
      engagement: engagement >= 1 && engagement <= 4 ? Math.round(engagement) : null,
      text: '',
      spaceIssue: clean(req.spaceIssue, 300),
    };
    if (mode === 'quiz') {
      fb.activities = pickList(req.activities, lists.activities);
      fb.goals = pickList(req.goals, lists.goals);
      fb.aids = pickList(req.aids, lists.aids);
      Object.keys(QUIZ_CHOICES).forEach(k => { fb[k] = QUIZ_CHOICES[k].indexOf(req[k]) >= 0 ? req[k] : null; });
      fb.highlight = clean(req.highlight, 300);
      fb.change = clean(req.change, 300);
      fb.tip = clean(req.tip, 300);
      if (!fb.activities.length) fail('יש לבחור מה עשינו');
      if (!fb.engagement) fail('יש לסמן כמה הבנות היו מעורבות');
    } else {
      fb.text = cleanMultiline(req.text, 2000);
      if (!fb.text) fail('יש לכתוב משוב');
    }
    const now = new Date().toISOString();
    const prev = b.feedback;
    fb.createdAt = (prev && prev.createdAt) || now;
    fb.updatedAt = now;
    if (prev && prev.spaceIssue === fb.spaceIssue && prev.spaceIssueDone) fb.spaceIssueDone = prev.spaceIssueDone;
    b.feedback = fb;
    if (mode === 'text') {
      if (prev && prev.tags && prev.text === fb.text) fb.tags = prev.tags;
      else tagInBackground(b);
    }
    save();
    return api.getFeedback(ctx);
  },

  /**
   * עזרה מה־AI בכתיבת משוב.
   * step 'questions': שאלות המשך על הטיוטה. step 'compose': ניסוח המשוב מהטיוטה והתשובות.
   */
  async feedbackAssist(ctx, req) {
    requireAny(ctx);
    req = req || {};
    if (!ai.enabled()) fail('עוזר ה־AI לא מופעל');
    const b = db.bookings.find(x => x.id === String(req.id || ''));
    if (!b) fail('השיעור לא נמצא');
    if (!canManage(ctx, b)) fail('רק המורה שלימדה את השיעור יכולה לכתוב עליו משוב');
    checkAiRate(ctx.teacher ? ctx.teacher.id : 'admin');
    const draft = cleanMultiline(req.draft, 3000);
    const c = await lessonCtx(b);
    if (req.step === 'questions') {
      if (!draft) fail('כתבי או הקליטי כמה מילים על השיעור, ואז אעזור להשלים');
      return { questions: await ai.followupQuestions(c, draft) };
    }
    const answers = (Array.isArray(req.answers) ? req.answers : []).slice(0, 3)
      .map(x => ({ q: clean(x && x.q, 200), a: cleanMultiline(x && x.a, 1000) }));
    if (!draft && !answers.some(x => x.a)) fail('אין עדיין מה לנסח');
    return { text: await ai.composeFeedback(c, draft, answers) };
  },

  /* ----- Admin ----- */

  adminLogin(ctx) { requireAdmin(ctx); return adminData(); },

  adminSaveTeacher(ctx, teacher) {
    requireAdmin(ctx);
    teacher = teacher || {};
    const name = clean(teacher.name, 40);
    const phone = normPhone(teacher.phone);
    const active = teacher.active !== false;
    const weeklyLimit = parseLimit(teacher.weeklyLimit);
    if (!name) fail('יש למלא שם');
    if (!phone) fail('מספר הטלפון לא תקין');
    const existing = teacher.id ? teacherById(String(teacher.id)) : null;
    if (teacher.id && !existing) fail('המורה לא נמצאה');
    if (db.teachers.some(t => t !== existing && t.name === name)) fail('כבר קיימת מורה בשם הזה');
    const dup = db.teachers.find(t => t !== existing && t.phone === phone);
    if (dup) fail('מספר הטלפון כבר שייך ל' + dup.name);
    if (existing) {
      existing.name = name; existing.phone = phone; existing.active = active; existing.weeklyLimit = weeklyLimit;
      db.bookings.forEach(b => { if (b.teacherId === existing.id) b.teacher = name; });
      db.series.forEach(x => { if (x.teacherId === existing.id) x.teacher = name; });
    } else {
      db.teachers.push({ id: crypto.randomUUID(), name, phone, active, weeklyLimit });
    }
    save();
    return adminData();
  },

  /** הוספת רשימה: שורה לכל מורה, "שם, טלפון" (גם טאב או מקף מפרידים). */
  adminAddTeachers(ctx, lines) {
    requireAdmin(ctx);
    const errors = [];
    let added = 0;
    (Array.isArray(lines) ? lines : []).forEach(line => {
      line = clean(line, 120);
      if (!line) return;
      const m = line.match(/^(.*?)[\s,;\t–-]*((?:\+?972|0)[\d\s-]{8,14})\s*$/);
      const name = m ? clean(m[1].replace(/[,;\t–-]+$/, ''), 40) : '';
      const phone = m ? normPhone(m[2]) : '';
      if (!name || !phone) { errors.push(line + ' – חסר שם או טלפון תקין'); return; }
      if (db.teachers.some(t => t.phone === phone)) { errors.push(line + ' – הטלפון כבר קיים'); return; }
      if (db.teachers.some(t => t.name === name)) { errors.push(line + ' – השם כבר קיים'); return; }
      db.teachers.push({ id: crypto.randomUUID(), name, phone, active: true });
      added++;
    });
    save();
    return Object.assign(adminData(), { added, errors });
  },

  adminDeleteTeacher(ctx, id) {
    requireAdmin(ctx);
    const t = teacherById(String(id || ''));
    if (!t) fail('המורה לא נמצאה');
    db.teachers = db.teachers.filter(x => x !== t);
    db.waitlist = db.waitlist.filter(x => x.teacherId !== t.id);
    Object.keys(db.sessions).forEach(k => { if (db.sessions[k].teacherId === t.id) delete db.sessions[k]; });
    save();
    return adminData();
  },

  /** תקופת הפעילות ושעות השיעורים. */
  adminSaveSettings(ctx, req) {
    requireAdmin(ctx);
    req = req || {};
    // Each admin section saves only its own fields.
    if ('startDate' in req || 'endDate' in req) {
      const startDate = String(req.startDate || '');
      const endDate = String(req.endDate || '');
      if (startDate && !DATE_RE.test(startDate)) fail('תאריך התחלה לא תקין');
      if (endDate && !DATE_RE.test(endDate)) fail('תאריך סיום לא תקין');
      if (startDate && endDate && endDate < startDate) fail('תאריך הסיום לפני תאריך ההתחלה');
      db.settings.startDate = startDate;
      db.settings.endDate = endDate;
    }
    if (req.weeklyLimit !== undefined) db.settings.weeklyLimit = parseLimit(req.weeklyLimit);
    if (req.rulesPopup && typeof req.rulesPopup === 'object') {
      const r = req.rulesPopup;
      const items = (Array.isArray(r.items) ? r.items : []).map(x => clean(x, 200)).filter(Boolean).slice(0, 10);
      const next = {
        enabled: r.enabled !== false,
        title: clean(r.title, 60),
        main: clean(r.main, 300),
        items,
        button: clean(r.button, 40) || 'אישור',
      };
      if (next.enabled && !next.title && !next.main && !items.length) fail('החלונית ריקה – כתבי בה משהו או כבי אותה');
      db.settings.rulesPopup = next;
      // "להציג שוב לכולן" – גם למורות שביקשו לא להזכיר להן
      if (req.resetRules) db.teachers.forEach(t => { t.rulesShown = 0; t.rulesOff = false; });
    }
    if (req.quizLists && typeof req.quizLists === 'object') {
      const next = {};
      ['activities', 'goals', 'aids'].forEach(k => {
        const list = Array.from(new Set((Array.isArray(req.quizLists[k]) ? req.quizLists[k] : []).map(x => clean(x, 30)).filter(Boolean))).slice(0, 30);
        if (!list.length && k !== 'aids') fail('הרשימה לא יכולה להיות ריקה');
        next[k] = list;
      });
      db.settings.quizLists = next;
    }
    if (req.lessonsPerDay && typeof req.lessonsPerDay === 'object') {
      const next = {};
      CONFIG.SCHOOL_DAYS.forEach(d => {
        const n = Number(req.lessonsPerDay[d]);
        if (!Number.isInteger(n) || n < 0 || n > CONFIG.MAX_LESSONS) fail('מספר השיעורים ביום צריך להיות בין 0 ל־' + CONFIG.MAX_LESSONS);
        next[d] = n;
      });
      db.settings.lessonsPerDay = next;
    }
    if (req.daysAhead !== undefined && req.daysAhead !== '') {
      const n = Number(req.daysAhead);
      if (!Number.isInteger(n) || n < 1 || n > CONFIG.MAX_DAYS_AHEAD) fail('מספר הימים מראש צריך להיות בין 1 ל־' + CONFIG.MAX_DAYS_AHEAD);
      db.settings.daysAhead = n;
    }
    if (Array.isArray(req.lessonTimes)) {
      db.settings.lessonTimes = Array.from({ length: CONFIG.MAX_LESSONS }, (_, i) => clean(req.lessonTimes[i], 20));
    }
    save();
    return adminData();
  },

  /** ימי חופש: יום בודד או טווח, עם שם (למשל "חנוכה"). */
  adminAddVacation(ctx, req) {
    requireAdmin(ctx);
    req = req || {};
    const from = String(req.from || '');
    const to = String(req.to || '') || from;
    const name = clean(req.name, 40) || 'חופש';
    if (!DATE_RE.test(from) || !DATE_RE.test(to)) fail('יש לבחור תאריך');
    if (to < from) fail('תאריך הסיום לפני תאריך ההתחלה');
    db.settings.vacations.push({ id: crypto.randomUUID(), from, to, name });
    db.settings.vacations.sort((a, b) => a.from.localeCompare(b.from));
    save();
    return adminData();
  },

  adminDeleteVacation(ctx, id) {
    requireAdmin(ctx);
    db.settings.vacations = db.settings.vacations.filter(v => v.id !== id);
    save();
    return adminData();
  },

  /** חסימת שיעורים מסוימים ביום מסוים (למשל: אירוע במרחב בשיעורים 3–4). */
  adminAddBlock(ctx, req) {
    requireAdmin(ctx);
    req = req || {};
    const date = String(req.date || '');
    if (!DATE_RE.test(date)) fail('יש לבחור תאריך');
    const max = lessonsOnDay(date);
    const lessonsList = Array.from(new Set((Array.isArray(req.lessons) ? req.lessons : []).map(Number)))
      .filter(n => Number.isInteger(n) && n >= 1 && n <= max).sort((a, b) => a - b);
    if (!lessonsList.length) fail('יש לבחור לפחות שעה אחת');
    const name = clean(req.name, 40);
    const existing = db.settings.blockedSlots.find(b => b.date === date);
    if (existing) {
      existing.lessons = Array.from(new Set(existing.lessons.concat(lessonsList))).sort((a, b) => a - b);
      if (name) existing.name = name;
    } else {
      db.settings.blockedSlots.push({ id: crypto.randomUUID(), date, lessons: lessonsList, name });
      db.settings.blockedSlots.sort((a, b) => a.date.localeCompare(b.date));
    }
    save();
    return adminData();
  },

  adminDeleteBlock(ctx, id) {
    requireAdmin(ctx);
    db.settings.blockedSlots = db.settings.blockedSlots.filter(b => b.id !== id);
    save();
    return adminData();
  },

  /** חגים מהלוח העברי בחודשים הקרובים – כהצעה להוספה כימי חופש. */
  async adminHolidaySuggestions(ctx) {
    requireAdmin(ctx);
    const w = windowNow();
    const cal = await getCalendar(w.today, addDays(w.today, 300));
    return Object.keys(cal.holidays).sort()
      .filter(d => CONFIG.SCHOOL_DAYS.indexOf(dow(d)) >= 0)
      .map(d => ({ date: d, names: cal.holidays[d].filter(n => !/^ראש חודש/.test(n)) }))
      .filter(x => x.names.length);
  },

  /**
   * שיבוץ קבוע: אותו שיעור, באותו יום בשבוע, לאותה מורה, לאורך תקופה.
   * יוצר שיבוצים אמיתיים לכל השבועות; ימים סגורים/חסומים/תפוסים מדולגים ומדווחים.
   */
  adminCreateSeries(ctx, req) {
    requireAdmin(ctx);
    req = req || {};
    const t = teacherById(String(req.teacherId || ''));
    if (!t) fail('יש לבחור מורה');
    const weekday = Number(req.weekday);
    const lesson = Number(req.lesson);
    const className = clean(req.className, 30);
    const topic = clean(req.topic, 120);
    if (CONFIG.SCHOOL_DAYS.indexOf(weekday) < 0) fail('יש לבחור יום בשבוע');
    if (!(lesson >= 1 && lesson <= CONFIG.MAX_LESSONS)) fail('יש לבחור שיעור');
    if (!className) fail('יש למלא כיתה');
    const today = windowNow().today;
    let from = String(req.from || today);
    const to = String(req.to || db.settings.endDate || '');
    if (!DATE_RE.test(from) || !DATE_RE.test(to)) fail('יש לבחור תאריך התחלה וסיום');
    if (from < today) from = today;
    if (to < from) fail('תאריך הסיום לפני תאריך ההתחלה');
    if (to > addDays(from, 400)) fail('אפשר לקבוע שיבוץ קבוע לשנה לכל היותר');

    const series = { id: crypto.randomUUID(), teacherId: t.id, teacher: t.name, weekday, lesson, className, topic, from, to, createdAt: new Date().toISOString() };
    const created = [], skipped = [];
    let d = addDays(from, (weekday - dow(from) + 7) % 7);
    for (; d <= to; d = addDays(d, 7)) {
      const reason = closedReason(d) || (lesson > lessonsOnDay(d) ? 'אין שעה ' + lesson + ' ביום הזה' : '') || slotBlocked(d, lesson);
      const taken = db.bookings.find(b => b.date === d && b.lesson === lesson);
      if (reason) { skipped.push({ date: d, reason }); continue; }
      if (taken) { skipped.push({ date: d, reason: 'תפוס – ' + taken.teacher }); continue; }
      db.bookings.push({
        id: crypto.randomUUID(), date: d, lesson, teacherId: t.id, teacher: t.name, className, topic,
        createdAt: new Date().toISOString(), seriesId: series.id,
      });
      created.push(d);
    }
    if (!created.length) fail('לא נוצר אף שיבוץ – כל התאריכים סגורים או תפוסים');
    db.series.push(series);
    save();
    return Object.assign(adminData(), { result: { created: created.length, skipped } });
  },

  /** ביטול שיבוץ קבוע: מוחק את השיבוצים העתידיים שלו (מהיום והלאה). שיעורים שעברו נשארים. */
  adminDeleteSeries(ctx, id) {
    requireAdmin(ctx);
    const x = db.series.find(s => s.id === id);
    if (!x) fail('השיבוץ הקבוע לא נמצא');
    const today = windowNow().today;
    db.bookings.filter(b => b.seriesId === id && b.date >= today).forEach(removeBooking);
    db.series = db.series.filter(s => s !== x);
    save();
    return adminData();
  },

  /** כל השיבוצים מאז ומעולם, לנתונים לפי מורה ולפי כיתה. */
  adminStats(ctx) {
    requireAdmin(ctx);
    return {
      today: windowNow().today,
      bookings: db.bookings.map(b => Object.assign(publicBooking(b, null), { teacherId: b.teacherId }))
        .sort((a, b) => (b.date + b.lesson).localeCompare(a.date + a.lesson)),
    };
  },

  /** סימון בקשת טיפול במרחב כ"טופל" (או החזרה ל"פתוח"). */
  adminIssueDone(ctx, id, done) {
    requireAdmin(ctx);
    const b = db.bookings.find(x => x.id === String(id || ''));
    if (!b || !b.feedback || !b.feedback.spaceIssue) fail('הבקשה לא נמצאה');
    b.feedback.spaceIssueDone = done ? new Date().toISOString() : undefined;
    save();
    return adminData();
  },

  /** תיוג משובים קיימים שעוד לא תויגו – עד 10 בכל קריאה (הדף קורא שוב עד שנגמר). */
  async adminTagFeedback(ctx) {
    requireAdmin(ctx);
    if (!ai.enabled()) fail('עוזר ה־AI לא מופעל');
    const todo = db.bookings.filter(b => b.feedback && b.feedback.text && b.feedback.mode !== 'quiz' && !b.feedback.tags);
    let tagged = 0;
    for (const b of todo.slice(0, 10)) {
      const stamp = b.feedback.updatedAt;
      const tags = await ai.tagFeedback(await lessonCtx(b), b.feedback.text);
      if (b.feedback && b.feedback.updatedAt === stamp) { b.feedback.tags = tags; tagged++; }
    }
    save();
    return Object.assign(adminData(), { tagged, remaining: Math.max(0, todo.length - Math.min(10, todo.length)) });
  },

  /** מחיקת משובים: רשימת מזהי שיבוצים, או 'all' למחיקת כל המשובים. השיבוצים עצמם נשארים. */
  adminDeleteFeedback(ctx, ids) {
    requireAdmin(ctx);
    const all = ids === 'all';
    const set = new Set(Array.isArray(ids) ? ids.map(String) : []);
    if (!all && !set.size) fail('לא נבחרו משובים');
    let n = 0;
    db.bookings.forEach(b => {
      if (b.feedback && (all || set.has(b.id))) { delete b.feedback; n++; }
    });
    save();
    return Object.assign(adminData(), { deleted: n });
  },

  adminCancel(ctx, id) {
    requireAdmin(ctx);
    api.cancel(ctx, id);
    return adminData();
  },
};

/* ---------- HTTP ---------- */

const INDEX_FILE = path.join(__dirname, 'public', 'index.html');

function send(res, status, body, type) {
  res.writeHead(status, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return send(res, 200, fs.readFileSync(INDEX_FILE), 'text/html; charset=utf-8');
  }
  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, '{"ok":true}');

  const m = url.pathname.match(/^\/api\/(\w+)$/);
  if (req.method === 'POST' && m && Object.prototype.hasOwnProperty.call(api, m[1])) {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 100000) req.destroy(); });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const auth = payload.auth || {};
        const ctx = resolveCtx(auth);
        const meta = { ip: String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), token: auth.token };
        const args = Array.isArray(payload.args) ? payload.args : [];
        const result = await api[m[1]](ctx, args[0], m[1] === 'login' || m[1] === 'logout' ? meta : args[1]);
        send(res, 200, JSON.stringify({ ok: true, result }));
      } catch (e) {
        if (!(e instanceof UserError)) console.error(e);
        const status = e instanceof AuthError ? 401 : e instanceof UserError ? 400 : 500;
        send(res, status, JSON.stringify({ ok: false, auth: e instanceof AuthError, error: e instanceof UserError ? e.message : 'שגיאת שרת' }));
      }
    });
    return;
  }
  send(res, 404, 'Not found', 'text/plain; charset=utf-8');
});

server.listen(PORT, () => {
  console.log('בית אור listening on :' + PORT + ' (data: ' + DB_FILE + ')' + (ADMIN_CODE ? '' : ' – ADMIN_CODE not set, admin disabled'));
});
