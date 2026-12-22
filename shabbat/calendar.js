/**
 * לוח הימים לדיווח: כל שבת וכל יום טוב (לוח ארץ ישראל).
 * הדיווח על יום נפתח בצאת הכוכבים בעפולה. כשיש יומיים קדושים ברצף, שניהם נפתחים בסוף השני.
 */
'use strict';
// הספרייה היא ESM בלבד, לכן טוענים אותה ב-import() לפני שהשרת מתחיל להאזין
let HebrewCalendar, HDate, Location, Zmanim, flags, AFULA;
const ready = import('@hebcal/core').then(m => {
  ({ HebrewCalendar, HDate, Location, Zmanim, flags } = m);
  AFULA = new Location(32.6091, 35.2892, true, 'Asia/Jerusalem', 'Afula', 'IL');
});
const PAST_DAYS = 70, FUTURE_DAYS = 60;

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const israelDate = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
const plain = s => s.replace(/\u05BE/g, '-').replace(/[\u0591-\u05C7]/g, '');

let cache = { today: '', days: [] };
function holyDays(today) {
  if (cache.today === today) return cache.days;
  const [y, m, d] = today.split('-').map(Number);
  const start = new Date(y, m - 1, d - PAST_DAYS), end = new Date(y, m - 1, d + FUTURE_DAYS);
  const events = HebrewCalendar.calendar({ start, end, il: true, sedrot: true, location: AFULA });
  const byDate = new Map();
  for (const ev of events) {
    const date = iso(ev.getDate().greg()), f = ev.getFlags();
    const e = byDate.get(date) || {};
    if (f & flags.CHAG) e.chag = plain(ev.render('he')).replace(/ \d{4}$/, '');
    if (f & flags.PARSHA_HASHAVUA) e.parsha = plain(ev.render('he'));
    if (f & flags.CHOL_HAMOED) e.chm = plain(ev.render('he'));
    byDate.set(date, e);
  }
  const days = [];
  for (const x = new Date(start); x <= end; x.setDate(x.getDate() + 1)) {
    const date = iso(x), e = byDate.get(date) || {}, shabbat = x.getDay() === 6;
    if (!shabbat && !e.chag) continue;
    const hd = new HDate(x);
    let label = e.chag || (e.parsha ? 'שבת ' + e.parsha : e.chm ? 'שבת חול המועד' : 'שבת');
    if (e.chag && shabbat) label = 'שבת · ' + e.chag;
    days.push({ date, label, hebrew: plain(hd.renderGematriya()).replace(/ תש\S+$/, ''), shabbat, at: x.getTime() });
  }
  // סוף הרצף: צאת הכוכבים של היום הקדוש האחרון
  for (let i = days.length - 1; i >= 0; i--) {
    const day = days[i], next = days[i + 1];
    const follows = next && Math.round((next.at - day.at) / 86400e3) === 1;
    day.opens = follows ? next.opens : new Zmanim(AFULA, new Date(day.at), false).tzeit(8.5).getTime();
  }
  cache = { today, days };
  return days;
}

/** past: ימים שכבר אפשר לדווח עליהם (מהאחרון). upcoming: ימים שעוד לא הגיעו או לא נגמרו. */
function calendar(now = new Date()) {
  const all = holyDays(israelDate(now));
  const view = d => ({ date: d.date, label: d.label, hebrew: d.hebrew, opens: d.opens });
  const past = all.filter(d => d.opens <= now.getTime()).reverse().map(view);
  const today = israelDate(now);
  const upcoming = all.filter(d => d.opens > now.getTime() && d.date >= today).slice(0, 6).map(view);
  return { past, upcoming };
}
module.exports = { calendar, ready };
