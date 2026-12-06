'use strict';
// בדיקת משפחות מוגדרות מראש: כינוי, אייקון מותאם, בחירה מרשימה, חסימת הצטרפות חופשית, עריכת שם וכינוי ע"י המנחה.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(__dirname, 'screenshots');
const PORT = 3112, BASE = `http://127.0.0.1:${PORT}`, KEY = 'k';
const res = []; const errs = [];
const check = (n, ok, d = '') => { res.push({ n, ok: !!ok, d }); console.log((ok ? '  ✓ ' : '  ✗ ') + n + (d ? ' — ' + d : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (p, w) => p.evaluate((x) => JSON.parse(JSON.stringify(window[x].state)), w);

(async () => {
  const env = Object.assign({}, process.env, {
    PORT, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'oahp-')), HOST_KEY: KEY, PUBLIC_HOST: '127.0.0.1',
    FAMILIES_FILE: path.join(ROOT, 'content', 'families.example.json'),
  });
  const srv = spawn('node', ['server.js'], { cwd: ROOT, env });
  await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('השרת פועל') && r()));
  const b = await chromium.launch();
  const watch = (pg, who) => {
    pg.on('console', (m) => { if (m.type() === 'error') errs.push(who + ': ' + m.text()); });
    pg.on('pageerror', (e) => errs.push(who + ': ' + e.message));
  };
  const scr = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); watch(scr, 'screen');
  await scr.goto(BASE + '/screen'); await sleep(900);
  const st = await state(scr, '__screen');
  check('9 משפחות נוצרו מראש, כולן מנותקות', st.families.length === 9 && st.families.every((f) => !f.connected));
  check('כינוי ואייקון הגיעו מהקובץ', st.families[0].nick === 'האריות' && st.families[0].icon === '/families/example-menorah.svg');
  check('המסך מציג כינוי ואייקון מותאם', (await scr.$$('.slot .nick')).length === 9 && !!(await scr.$('.slot .imgav img')));
  await scr.screenshot({ path: path.join(SHOTS, 'presets-01-screen-lobby.png') });

  const phone = async (who) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
    const p = await c.newPage(); watch(p, who); return p;
  };
  const p1 = await phone('p1'); await p1.goto(BASE + '/play'); await p1.waitForSelector('#claimBox:not(.hide)');
  check('טלפון: מוצגת רשימת משפחות במקום טופס חופשי', (await p1.$('#joinForm.hide')) !== null && (await p1.$$('#claimList button')).length === 9);
  await p1.screenshot({ path: path.join(SHOTS, 'presets-02-phone-pick.png') });
  await p1.click('#claimList button:has-text("האריות")');
  await p1.waitForSelector('#vWait:not(.hide)');
  const wn = await p1.textContent('#waitName');
  check('טלפון: נבחרה משפחת כהן עם כינוי', wn.includes('כהן') && wn.includes('האריות'), wn);
  await p1.screenshot({ path: path.join(SHOTS, 'presets-03-phone-wait.png') });

  const p2 = await phone('p2'); await p2.goto(BASE + '/play'); await p2.waitForSelector('#claimBox:not(.hide)');
  check('משפחה שכבר מחוברת לא מוצעת לטלפון אחר', (await p2.$$('#claimList button')).length === 8);
  const freeJoin = await p2.evaluate(() => new Promise((resolve) => {
    const w = new WebSocket(`ws://${location.host}/ws`);
    w.onopen = () => { w.send(JSON.stringify({ t: 'hello', role: 'play' })); w.send(JSON.stringify({ t: 'join', name: 'x', color: 1, char: 1 })); };
    w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'err') resolve(m.code); };
    setTimeout(() => resolve('none'), 2000);
  }));
  check('השרת חוסם הצטרפות חופשית כשיש משפחות מוגדרות', freeJoin === 'presetOnly', freeJoin);

  const hc = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const host = await hc.newPage(); watch(host, 'host');
  await host.goto(`${BASE}/host?key=${KEY}`); await host.waitForSelector('.fam');
  await host.click('.fam:nth-of-type(1) .fr');
  await host.click('.fam.open button:has-text("עריכה")');
  await host.fill('#fName', 'משפחת כהן-לוי'); await host.fill('#fNick', 'הנמרים'); await host.click('#fSave');
  await sleep(700);
  const s2 = await state(scr, '__screen');
  check('מנחה: שינוי שם וכינוי מתעדכן במסך', s2.families[0].name === 'משפחת כהן-לוי' && s2.families[0].nick === 'הנמרים');
  await scr.screenshot({ path: path.join(SHOTS, 'presets-04-screen-after-rename.png') });
  check('אין שגיאות קונסול', errs.length === 0, errs.join(' | '));

  await b.close(); srv.kill('SIGTERM');
  const ok = res.filter((r) => r.ok).length;
  console.log(`\n${ok}/${res.length} עברו\n`);
  process.exit(ok === res.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
