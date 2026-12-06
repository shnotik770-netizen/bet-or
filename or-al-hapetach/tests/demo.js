'use strict';
// בדיקת אתר ההדגמה: /demo, הדגמה אוטומטית, בוטים של משפחות מדומות, אין שגיאות קונסול.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(__dirname, 'screenshots');
const PORT = 3113, BASE = `http://127.0.0.1:${PORT}`;
const res = []; const errs = [];
const check = (n, ok, d = '') => { res.push(ok); console.log((ok ? '  ✓ ' : '  ✗ ') + n + (d ? ' — ' + d : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const env = Object.assign({}, process.env, {
    PORT, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'oahd-')), DEMO_SITE: '1', RESET: '1', PUBLIC_URL: BASE,
    FAMILIES_FILE: path.join(ROOT, 'content', 'families.example.json'),
  });
  const srv = spawn('node', ['server.js'], { cwd: ROOT, env });
  await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('השרת פועל') && r()));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await (await b.newContext({ viewport: { width: 1400, height: 1500 }, deviceScaleFactor: 1 })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/'); await sleep(1500);
  check('השורש מפנה לדף ההדגמה', page.url().endsWith('/demo'));
  await page.screenshot({ path: path.join(SHOTS, 'demo-01-before.png') });
  await page.click('#auto');
  await sleep(24000);
  await page.screenshot({ path: path.join(SHOTS, 'demo-02-intro.png') });
  const screenFrame = page.frames().find((f) => f.url().endsWith('/screen'));
  const st = () => screenFrame.evaluate(() => JSON.parse(JSON.stringify(window.__screen.state)));
  let s = await st();
  check('3 הטלפונים הצטרפו אוטומטית', s.families.filter((f) => f.connected && !f.id.startsWith('bot')).length >= 3 + 4, `phase=${s.phase}`);
  const t0 = Date.now(); let lit = 0;
  while (Date.now() - t0 < 90000) { s = await st(); lit = s.families.slice(0, 3).reduce((a, f) => a + f.lit, 0); if (lit >= 3 && s.families.slice(5).some((f) => f.lit >= 1)) break; await sleep(1500); }
  check('המירוץ רץ: 3 משפחות הדליקו נר 1 (שלב 1 שוחק בטלפון)', lit >= 3, `lit=${lit}`);
  check('משפחות מדומות התקדמו מעצמן', s.families.slice(5).some((f) => f.lit >= 1), JSON.stringify(s.families.map((f) => f.lit)));
  await page.screenshot({ path: path.join(SHOTS, 'demo-03-race.png') });
  check('אין שגיאות קונסול', errs.length === 0, errs.join(' | '));
  await b.close(); srv.kill('SIGTERM');
  const ok = res.filter(Boolean).length; console.log(`\n${ok}/${res.length} עברו\n`);
  process.exit(ok === res.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
