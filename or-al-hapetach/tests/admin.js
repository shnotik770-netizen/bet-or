'use strict';
// בדיקת ניהול המשפחות מטלפון המנחה: קוד מנהל, הוספה, העלאת אייקון, עריכה, משחק חדש.
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'); const SHOTS = path.join(__dirname, 'screenshots');
const PORT = 3115, BASE = `http://127.0.0.1:${PORT}`, KEY = 'secret-code';
const res = []; const errs = [];
const check = (n, ok, d = '') => { res.push(!!ok); console.log((ok ? '  ✓ ' : '  ✗ ') + n + (d ? ' — ' + d : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const snap = (o) => JSON.parse(JSON.stringify(o));
(async () => {
  const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'oaha-'));
  const srv = spawn('node', ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, DATA_DIR: DATA, HOST_KEY: KEY, PUBLIC_HOST: '127.0.0.1', FAMILIES_FILE: path.join(DATA, 'none.json') }) });
  await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('השרת פועל') && r()));
  const b = await chromium.launch();
  const watch = (p, w) => { p.on('console', (m) => { if (m.type() === 'error' && !/403|badkey/.test(m.text())) errs.push(w + ': ' + m.text()); }); p.on('pageerror', (e) => errs.push(w + ': ' + e.message)); };
  const hc = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  const host = await hc.newPage(); watch(host, 'host');
  const hostState = () => host.evaluate(() => JSON.parse(JSON.stringify(window.__host.state)));
  await host.goto(BASE + '/host'); await host.waitForSelector('#login:not(.hide)');
  check('בלי קוד: מוצג מסך קוד מנהל', true); await host.screenshot({ path: path.join(SHOTS, 'admin-01-login.png') });
  await host.fill('#code', 'wrong'); await host.click('#loginGo'); await host.waitForSelector('#login:not(.hide)'); await sleep(800);
  check('קוד שגוי: חוזרים למסך הקוד', await host.isVisible('#login'));
  await host.fill('#code', KEY); await host.click('#loginGo'); await host.waitForSelector('#addFam:not(.hide)');
  check('קוד נכון: ממשק המנחה נפתח', true);
  // הוספת משפחה עם תמונה
  const png = path.join(SHOTS, 'admin-01-login.png');
  await host.click('#addFam'); await host.fill('#fName', 'משפחת כהן'); await host.fill('#fNick', 'האריות');
  if (fs.existsSync(png)) { await host.setInputFiles('#fFile', png); await host.waitForSelector('#cropCv'); await host.fill('#cropZ', '2'); const bx = await host.locator('#cropCv').boundingBox(); await host.mouse.move(bx.x + 100, bx.y + 100); await host.mouse.down(); await host.mouse.move(bx.x + 60, bx.y + 90); await host.mouse.up(); check('חלון חיתוך: זום וגרירה', true); await host.click('#cropOk'); await host.waitForSelector('#fPrev img', { timeout: 8000 }); check('העלאת תמונה: מוצגת בתצוגה מקדימה', true); }
  await host.screenshot({ path: path.join(SHOTS, 'admin-02-form.png') });
  await host.click('#fSave'); await host.waitForSelector('.fam');
  await host.click('#addFam'); await host.fill('#fName', 'משפחת לוי'); await host.click('#fSave'); await sleep(500);
  const st = await hostState();
  check('שתי משפחות נוספו', st.families.length === 2 && st.families[0].nick === 'האריות', st.families.map((f) => f.name).join());
  check('לאייקון שהועלה יש כתובת שמוגשת', !st.families[0].icon || (await host.evaluate((u) => fetch(u).then((r) => r.ok), st.families[0].icon)));
  // עריכה
  await host.click('.fam:nth-of-type(2) .fr'); await host.click('.fam.open button:has-text("עריכה")'); await host.fill('#fName', 'משפחת לוי-כהן'); await host.fill('#fNick', 'הנמרים'); await host.click('#fSave'); await sleep(500);
  const st2 = await hostState();
  check('עריכה: שם וכינוי עודכנו', st2.families[1].name === 'משפחת לוי-כהן' && st2.families[1].nick === 'הנמרים');
  await host.screenshot({ path: path.join(SHOTS, 'admin-03-list.png'), fullPage: true });
  // שינוי סדר
  await host.click('.fam.open button:has-text("הַעֲלָה")'); await sleep(500);
  const st2b = await hostState();
  check('שינוי סדר: משפחה 2 עלתה למקום הראשון', st2b.families[0].name === 'משפחת לוי-כהן' && st2b.families[1].name === 'משפחת כהן');
  // טלפון משפחה בוחר מהרשימה
  const pc = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true }); const ph = await pc.newPage(); watch(ph, 'play');
  await ph.goto(BASE + '/play'); await ph.waitForSelector('#claimList button');
  check('טלפון: רשימת המשפחות מופיעה', (await ph.$$('#claimList button')).length === 2);
  await ph.screenshot({ path: path.join(SHOTS, 'admin-04-play-pick.png') });
  await ph.click('#claimList button >> nth=0'); await ph.waitForSelector('#vWait:not(.hide)');
  // המשפחה עצמה עורכת שם ותמונה
  await ph.click('#editBtn'); await ph.fill('#eName', 'משפחת כהן החדשה'); await ph.fill('#eNick', 'הדובים');
  await ph.setInputFiles('#eFile', path.join(SHOTS, 'admin-01-login.png')); await ph.waitForSelector('#cropOk'); await ph.click('#cropOk'); await ph.waitForSelector('#ePrev img', { timeout: 8000 });
  await ph.screenshot({ path: path.join(SHOTS, 'admin-05-family-edit.png') });
  await ph.click('#eSave'); await sleep(600);
  const stE = await hostState(); const fe = stE.families.find((x) => x.name === 'משפחת כהן החדשה');
  check('משפחה עורכת בעצמה: שם, כינוי ותמונה התעדכנו אצל המנחה', fe && fe.nick === 'הדובים' && !!fe.icon, fe ? fe.nick + ' ' + fe.icon : 'לא נמצאה');
  // משחק חדש
  host.on('dialog', (d) => d.accept());
  await host.click('#ctrl button:has-text("התחל מירוץ")'); await sleep(500);
  if (!(await host.locator('.fam').first().evaluate((e) => e.classList.contains('open')))) await host.click('.fam:nth-of-type(1) .fr'); await host.locator('.fam').first().locator('button:has-text("דלג")').click(); await sleep(500);
  const st3 = await hostState();
  check('המשחק רץ והנר עלה', st3.phase === 'running' && st3.families[0].lit === 1);
  await host.click('#newGame'); await sleep(600);
  const st4 = await hostState();
  check('משחק חדש: ניקוד אופס, המשפחות נשארו', st4.phase === 'lobby' && st4.families.length === 2 && st4.families.every((f) => f.lit === 0), `${st4.phase} ${st4.families.length}`);
  const pv = await ph.evaluate(() => window.__play.view);
  check('הטלפון נשאר מחובר אחרי משחק חדש', pv === 'vWait', pv);
  ph.on('dialog', (d) => d.accept()); await ph.click('#leaveBtn'); await ph.waitForSelector('#vJoin:not(.hide)', { timeout: 6000 }).catch(() => {});
  const pv2 = await ph.evaluate(() => window.__play.view);
  check('כפתור יציאה: חוזרים לרשימת המשפחות', pv2 === 'vJoin', pv2);
  check('אין שגיאות קונסול', errs.length === 0, errs.join(' | '));
  await b.close(); srv.kill('SIGTERM');
  const ok = res.filter(Boolean).length; console.log(`\n${ok}/${res.length} עברו\n`); process.exit(ok === res.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
