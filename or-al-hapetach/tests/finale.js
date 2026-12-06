'use strict';
// בדיקת מסך הסיום: סיום אוטומטי כשכולן אישרו, הדלקת נר על חנוכיה בטלפון, פרסים, בחירת הידור, כפתור סיום של המנחה.
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const WebSocket = require('ws');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'); const SHOTS = path.join(__dirname, 'screenshots');
const PORT = 3116, BASE = `http://127.0.0.1:${PORT}`, KEY = 'k';
const res = []; const errs = [];
const check = (n, ok, d = '') => { res.push(!!ok); console.log((ok ? '  ✓ ' : '  ✗ ') + n + (d ? ' — ' + d : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const env = Object.assign({}, process.env, { PORT, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'oahf-')), HOST_KEY: KEY, PUBLIC_HOST: '127.0.0.1', FAMILIES_FILE: path.join(ROOT, 'content', 'families.example.json') });
  const srv = spawn('node', ['server.js'], { cwd: ROOT, env });
  await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('השרת פועל') && r()));
  const open = (role, extra) => new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`); const o = { ws, S: null };
    ws.on('open', () => ws.send(JSON.stringify(Object.assign({ t: 'hello', role }, extra))));
    ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') { o.S = m.s; if (!o.ready) { o.ready = true; resolve(o); } } });
  });
  const host = await open('host', { key: KEY });
  const act = (a, x) => host.ws.send(JSON.stringify(Object.assign({ t: 'h', a }, x || {})));
  const ids = host.S.families.map((f) => f.id);
  const fam = (i) => host.S.families[i];
  const bots = [];
  for (let i = 1; i < 9; i++) { const c = await open('play'); c.ws.send(JSON.stringify({ t: 'claim', id: ids[i] })); await sleep(120); bots.push(c); }
  const b = await chromium.launch();
  const watch = (p, w) => { p.on('console', (m) => { if (m.type() === 'error') errs.push(w + ': ' + m.text()); }); p.on('pageerror', (e) => errs.push(w + ': ' + e.message)); };
  const pc = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true }); const A = await pc.newPage(); watch(A, 'A');
  await A.goto(BASE + '/play'); await A.waitForSelector('#claimList button'); await A.click('#claimList button >> nth=0'); await A.waitForSelector('#vWait:not(.hide)');
  const scr = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); watch(scr, 'screen'); await scr.goto(BASE + '/screen'); await sleep(600);
  act('start'); await sleep(400);

  // אנימציית הדלקה על חנוכיה: נר 3
  for (let k = 0; k < 3; k++) { act('skip', { id: ids[0] }); await sleep(150); }
  await A.waitForSelector('#vLine:not(.hide)'); await sleep(300);
  const preLit = await A.evaluate(() => [...document.querySelectorAll('#lineCandle [data-c] .lit-wrap:not(.off)')].length);
  check('לפני ההדלקה: הנרות הקודמים (ושמש) דולקים והחדש כבוי', preLit === 3, 'דולקים=' + preLit);
  await A.screenshot({ path: path.join(SHOTS, 'ignite-1-before.png') });
  await sleep(1400); await A.screenshot({ path: path.join(SHOTS, 'ignite-2-lighting.png') });
  const hiddenText = await A.evaluate(() => getComputedStyle(document.getElementById('lineCard') || document.querySelector('.lineCard')).opacity);
  check('בזמן ההדלקה ההסבר עדיין מוסתר', Number(hiddenText) < 0.5, 'opacity=' + hiddenText);
  await sleep(2500);
  const postLit = await A.evaluate(() => [...document.querySelectorAll('#lineCandle [data-c] .lit-wrap:not(.off)')].length);
  check('אחרי ההדלקה: נר 3 נדלק (4 להבות עם שמש)', postLit === 4, 'דולקים=' + postLit);
  await A.screenshot({ path: path.join(SHOTS, 'ignite-3-explained.png') });
  await A.click('#lineNext');

  // משפחה 2 שולחת מתנה בשלב 7 (לפרס "האירה הכי הרבה")
  for (let k = 0; k < 6; k++) { act('skip', { id: ids[1] }); await sleep(100); }
  await sleep(300); bots[0].ws.send(JSON.stringify({ t: 'next' }));
  bots[0].ws.send(JSON.stringify({ t: 'gift', to: ids[2], kind: 'time' })); await sleep(300);
  // כולן מסיימות: מדלגים עד הסוף ומאשרים שורות
  for (let r = 0; r < 8; r++) {
    for (let i = 0; i < 9; i++) if (fam(i).stage <= 8) { act('skip', { id: ids[i] }); await sleep(40); }
    await sleep(200);
  }
  act('adjust', { id: ids[3], sec: -20 }); await sleep(300);
  check('לפני האישור האחרון: המשחק עדיין רץ', host.S.phase === 'running', host.S.phase);
  bots.forEach((c) => c.ws.send(JSON.stringify({ t: 'next' }))); await sleep(500);
  // טלפון A: מאשר את השורות עד הסוף
  for (let k = 0; k < 12; k++) { const v = await A.evaluate(() => window.__play.view); if (v === 'vLine') { await A.waitForFunction(() => !document.getElementById('vLine').classList.contains('pre'), null, { timeout: 8000 }); await A.click('#lineNext'); } if (host.S.phase === 'finished') break; await sleep(300); }
  await sleep(800);
  check('כשכולן אישרו: המשחק עובר לסיום אוטומטית', host.S.phase === 'finished', host.S.phase);
  check('פרס "האירה הכי הרבה" נקבע למשפחה ששלחה מתנה', host.S.awards && host.S.awards.lit && host.S.awards.lit.ids[0] === ids[1], JSON.stringify(host.S.awards && host.S.awards.lit));
  await A.waitForSelector('#vDone:not(.hide)'); await A.waitForSelector('#vowList button');
  check('טלפון: מוצגת רשימת ההידורים', (await A.$$('#vowList button')).length >= 8);
  await A.click('#vowList button >> nth=2'); await sleep(500);
  check('בחירת הידור נשמרה בשרת', fam(0).vow === 2, 'vow=' + fam(0).vow);
  await A.screenshot({ path: path.join(SHOTS, 'finale-phone.png') });
  await sleep(500);
  const vis = await scr.evaluate(() => ({ f: !document.getElementById('finale').classList.contains('hide'), pod: document.querySelectorAll('#podium .pc').length, rows: document.querySelectorAll('#rank .rr').length, aw: document.querySelectorAll('#awards .aw').length, map: document.querySelectorAll('#talkMap li').length }));
  check('מסך גדול: מסך סיום עם פודיום, דירוג, פרסים ומפת שיחה', vis.f && vis.pod === 3 && vis.rows === 9 && vis.aw >= 1 && vis.map === 9, JSON.stringify(vis));
  await scr.screenshot({ path: path.join(SHOTS, 'finale-screen.png') });
  // משחק חדש חוזר ללובי
  act('newGame'); await sleep(600);
  check('משחק חדש: חזרה ללובי ללא איבוד משפחות', host.S.phase === 'lobby' && host.S.families.length === 9);
  check('אין שגיאות קונסול', errs.length === 0, errs.join(' | '));
  await b.close(); bots.forEach((c) => c.ws.close()); host.ws.close(); srv.kill('SIGTERM');
  const ok = res.filter(Boolean).length; console.log(`\n${ok}/${res.length} עברו\n`); process.exit(ok === res.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
