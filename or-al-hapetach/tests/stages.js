'use strict';
// בדיקת שלבים 2–8: בוטים משחקים כל שלב בטלפון אמיתי (דפדפן), ובודקים ג'סטות בין משפחות, בלי שגיאות קונסול.
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const WebSocket = require('ws');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'); const SHOTS = path.join(__dirname, 'screenshots');
const PORT = 3114, BASE = `http://127.0.0.1:${PORT}`, KEY = 'k';
const res = []; const errs = [];
const check = (n, ok, d = '') => { res.push(!!ok); console.log((ok ? '  ✓ ' : '  ✗ ') + n + (d ? ' — ' + d : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : [2, 3, 4, 5, 6, 7, 8];

(async () => {
  const env = Object.assign({}, process.env, { PORT, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'oahs-')), HOST_KEY: KEY, PUBLIC_HOST: '127.0.0.1', FAMILIES_FILE: path.join(ROOT, 'content', 'families.example.json') });
  const srv = spawn('node', ['server.js'], { cwd: ROOT, env });
  await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('השרת פועל') && r()));
  const hostWs = new WebSocket(`ws://127.0.0.1:${PORT}/ws`); let HS = null;
  await new Promise((r) => { hostWs.on('open', () => hostWs.send(JSON.stringify({ t: 'hello', role: 'host', key: KEY }))); hostWs.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') { HS = m.s; r(); } }); });
  hostWs.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') HS = m.s; });
  const act = (a, x) => hostWs.send(JSON.stringify(Object.assign({ t: 'h', a }, x || {})));
  const b = await chromium.launch();
  const watch = (pg, who) => { pg.on('console', (m) => { if (m.type() === 'error') errs.push(who + ': ' + m.text()); }); pg.on('pageerror', (e) => errs.push(who + ': ' + e.message)); };
  const phone = async (who, famIdx) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const p = await c.newPage(); watch(p, who); await p.goto(BASE + '/play'); await p.waitForSelector('#claimList button');
    await p.locator('#claimList button').nth(famIdx).click(); await p.waitForSelector('#vWait:not(.hide)'); return p;
  };
  const A = await phone('A', 0), B = await phone('B', 0); // B מקבלת את המשפחה הפנויה הראשונה (השנייה)
  const scr = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage(); watch(scr, 'screen'); await scr.goto(BASE + '/screen');
  const fam = (i) => HS.families[i];
  act('start'); await sleep(500);
  const pageToStage = async (n) => {
    while (fam(0).stage < n) { act('skip', { id: fam(0).id }); await sleep(120); }
    // הכרטיסים
    for (let i = 0; i < 30; i++) {
      const v = await A.evaluate(() => window.__play.view);
      if (v === 'vLine') await A.click('#lineNext'); else if (v === 'vCard') { await A.click('#cardGo'); } else if (v === 'vGame') break;
      await sleep(250);
    }
    await A.waitForSelector('#vGame:not(.hide) #gArea > *');
  };
  const doneWait = async (n, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fam(0).lit >= n) return true; await sleep(400); } return false; };

  const bots = {
    2: async () => { for (let k = 0; k < 40 && fam(0).lit < 2; k++) { const side = await A.evaluate(() => { const c = document.querySelector('.s2-card'); return c ? c.dataset.side : null; }); if (side) await A.click(`.kit-ctrl button[data-a="${side}"]`); await sleep(380); } },
    3: async () => {
      const box = await A.locator('.kit-field').boundingBox(); await A.mouse.move(box.x + box.width / 2, box.y + 100); await A.mouse.down();
      for (let k = 0; k < 1500 && fam(0).lit < 3; k++) {
        const x = await A.evaluate(() => { let best = null; document.querySelectorAll('.s3-drop').forEach((d) => { if (d.dataset.type === 'k') return; const y = +d.dataset.y; if (!best || y > best.y) best = { y, x: +d.dataset.x }; }); return best && best.x; });
        if (x != null) await A.mouse.move(box.x + x, box.y + 200); await sleep(40);
      } await A.mouse.up();
    },
    4: async () => {
      for (let k = 0; k < 900 && fam(0).lit < 4; k++) {
        const dir = await A.evaluate(() => { const me = document.querySelector('.s4-me'); if (!me) return 0; const lane = +me.dataset.lane, H = document.querySelector('.kit-field').clientHeight; const obs = [...document.querySelectorAll('.s4-ob')].filter((o) => +o.dataset.y > H - 330 && +o.dataset.y < H); const bad = new Set(obs.map((o) => +o.dataset.lane)); if (!bad.has(lane)) return 0; const free = [0, 1, 2].filter((l) => !bad.has(l)).sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane))[0]; return free == null ? 0 : (free > lane ? 1 : -1); });
        if (dir) await A.click(`.kit-ctrl button[data-a="${dir > 0 ? 'R' : 'L'}"]`); await sleep(70);
      }
    },
    5: async () => { for (let k = 0; k < 2000 && fam(0).lit < 5; k++) { const ok = await A.evaluate(() => { const t = document.querySelector('.s5-track'); if (!t) return false; return Math.abs(+t.dataset.pos - +t.dataset.zone) < +t.dataset.w / 2 - 0.03; }); if (ok) { await A.click('.s5-btn'); await sleep(150); } else await sleep(25); } },
    6: async () => {
      let wrongs = 0, sawSlow = false;
      for (let k = 0; k < 500 && fam(0).lit < 6; k++) {
        const r = await A.evaluate(() => { const s = window.__s6seal; const jar = document.querySelector(`.s6-jar[data-k="${s}"]`); return jar && !jar.disabled ? s : null; });
        if (r != null && wrongs < 2) { wrongs++; await A.click(`.s6-jar[data-k="${(r + 1) % 8}"]`); await sleep(3500); if (wrongs === 2) { sawSlow = await A.evaluate(() => !document.querySelector('#s6slow').classList.contains('hide')); check('שלב 6: אחרי 2 טעויות מופיע כפתור "לאט"', sawSlow); await A.screenshot({ path: path.join(SHOTS, 'stage6-slow-button.png') }); await A.evaluate(() => document.querySelector('#s6slow').click()); } continue; }
        if (r != null) { await A.click(`.s6-jar[data-k="${r}"]`); await sleep(1800); } else await sleep(150);
      }
    },
    7: async () => {
      await A.waitForSelector('.kit-list button'); await A.click('.kit-list button'); await A.waitForSelector('.s7-kind button'); await A.click('.s7-kind button[data-k="time"]');
      await sleep(600); check('שלב 7: הנמענת קיבלה 10 שניות', fam(1).adjustMs === -10000, 'adjustMs=' + fam(1).adjustMs);
      const toast = await B.evaluate(() => document.getElementById('giftToast').textContent); check('שלב 7: הודעה בטלפון הנמענת', /טיפה/.test(toast), toast);
      await scr.screenshot({ path: path.join(SHOTS, 'stage7-screen-beam.png') });
      await A.screenshot({ path: path.join(SHOTS, 'stage7-phone.png') });
    },
    8: async () => {
      for (let k = 0; k < 2000; k++) { const done = await A.evaluate(() => !!document.querySelector('.kit-list button')); if (done) break; const ok = await A.evaluate(() => { const t = document.querySelector('.s8-track'); if (!t) return false; return Math.abs(+t.dataset.pos - +t.dataset.zone) < +t.dataset.w / 2 - 0.03; }); if (ok) { await A.click('#s8b'); await sleep(200); } else await sleep(25); }
      await A.screenshot({ path: path.join(SHOTS, 'stage8-phone.png') });
      await A.click('.kit-list button'); await sleep(600);
      check('שלב 8: הנמענת קיבלה 15 שניות', fam(1).adjustMs === -25000 || fam(1).adjustMs === -15000, 'adjustMs=' + fam(1).adjustMs);
    },
  };
  for (const n of only) {
    await pageToStage(n);
    await A.screenshot({ path: path.join(SHOTS, `stage${n}-phone-start.png`) });
    const t0 = Date.now();
    await bots[n]();
    const ok = await doneWait(n, n === 7 ? 30000 : 15000);
    check(`שלב ${n} הושלם בידי הבוט`, ok, `lit=${fam(0).lit} ב-${((Date.now() - t0) / 1000).toFixed(0)}ש׳`);
  }
  check('אין שגיאות קונסול', errs.length === 0, errs.join(' | '));
  await b.close(); hostWs.close(); srv.kill('SIGTERM');
  const ok = res.filter(Boolean).length; console.log(`\n${ok}/${res.length} עברו\n`); process.exit(ok === res.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
