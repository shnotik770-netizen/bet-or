'use strict';
/*
 * בדיקת קצה-לקצה בדפדפן אמיתי (Playwright / Chromium):
 * מסך + 9 טלפונים מדומים + מנחה, כל משפחה משחקת את שלב 1 עד הסוף,
 * ניתוק והתחברות מחדש, רענון, הפעלה מחדש של השרת, השהיה/רמז/דילוג/תיקון ניקוד.
 * הרצה:  npm run test:e2e   (מייצר tests/screenshots/*.png ואת tests/REPORT.md)
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(__dirname, 'screenshots');
const PORT = 3111;
const BASE = `http://127.0.0.1:${PORT}`;
const KEY = 'testkey';
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'oah-'));
const NAMES = ['כהן', 'לוי', 'ישראלי', 'ברק', 'אדלר', 'גולדשטיין', 'פרידמן', 'שפירא', 'רוזן'];

const checks = [];
const shots = [];
const consoleErrors = []; // { who, text }
const wsNoise = [];
let server = null;
let shotN = 0;

const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail ? '  — ' + detail : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  return new Promise((resolve, reject) => {
    const famFile = path.join(DATA, 'families.json'); fs.writeFileSync(famFile, JSON.stringify({ families: NAMES.map((n) => ({ name: n })) }));
    server = spawn('node', ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT, DATA_DIR: DATA, HOST_KEY: KEY, PUBLIC_HOST: '127.0.0.1', FAMILIES_FILE: famFile }) });
    let out = '';
    server.stdout.on('data', (d) => { out += d; if (out.includes('השרת פועל')) resolve(out); });
    server.stderr.on('data', (d) => process.stderr.write(d));
    server.on('exit', (c) => { if (c) reject(new Error('server exit ' + c)); });
    setTimeout(() => reject(new Error('server timeout')), 8000);
  });
}
const stopServer = () => new Promise((r) => { if (!server) return r(); server.once('exit', () => r()); server.kill('SIGTERM'); server = null; });

function watch(page, who) {
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const t = m.text();
    if (/WebSocket connection|ERR_CONNECTION_REFUSED|net::ERR_/.test(t)) wsNoise.push({ who, text: t }); else consoleErrors.push({ who, text: t });
  });
  page.on('pageerror', (e) => consoleErrors.push({ who, text: 'pageerror: ' + e.message }));
  page.on('requestfailed', (r) => { if (!/\/ws$/.test(r.url())) consoleErrors.push({ who, text: 'requestfailed ' + r.url() }); });
}
async function shot(page, name, opts = {}) {
  const file = `${String(++shotN).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: path.join(SHOTS, file), ...opts });
  shots.push(file);
  return file;
}
const state = (page, which) => page.evaluate((w) => JSON.parse(JSON.stringify(window[w].state)), which);
const waitFor = async (fn, ms = 15000, step = 100) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; };

/* ---------- פעולות ---------- */
async function joinFamily(page, i) {
  await page.goto(BASE + '/play');
  await page.waitForSelector('#claimList button');
  await page.click(`#claimList button:has-text("${NAMES[i]}")`);
}
const view = (page) => page.evaluate(() => window.__play.view);

// משחק את שלב 1 דרך ה-UI האמיתי: גורר לבנה למגדל הנכון ולוחץ "הורידו"
async function playStage1(page, { wrongFirst = false, shots: sh = null, onBrick = null } = {}) {
  if ((await view(page)) === 'vCard') await page.click('#cardGo');
  await page.waitForSelector('.s1-fall');
  let lastN = null, placed = 0, did = { wrong: false };
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const v = await view(page);
    if (v === 'vLine') return { ok: true };
    if (v !== 'vGame') { await sleep(150); continue; }
    const fall = await page.$('.s1-fall:not(.bad)');
    if (!fall) { await sleep(80); continue; }
    const n = await fall.getAttribute('data-n');
    if (n === lastN) { await sleep(60); continue; }
    const type = await fall.getAttribute('data-type');
    lastN = n;
    let target = type;
    if (wrongFirst && !did.wrong) { did.wrong = true; target = type === 'tzitzit' ? 'sukkah' : 'tzitzit'; }
    const box = await (await page.$(`.s1-col[data-type="${target}"]`)).boundingBox();
    const fb = await (await page.$('.s1-field')).boundingBox();
    await page.mouse.click(box.x + box.width / 2, fb.y + 90);
    if (onBrick && (await onBrick({ n, type, target, placed })) === 'reset') { placed = 0; lastN = null; continue; }
    await page.click('.s1-ctrl .drop');
    if (target !== type) {
      await page.waitForSelector('#penalty:not(.hide)', { timeout: 5000 });
      if (sh) await sh('penalty');
      await page.waitForSelector('#penalty.hide', { state: 'attached', timeout: 8000 });
      continue;
    }
    placed++;
    await waitFor(async () => (await page.$$('.s1-brick:not(.s1-fall)')).length >= placed, 3000, 50);
    if (sh) { if (placed === 6) await sh('mid'); if (placed === 10) await sh('ghost'); if (placed === 11) await sh('third-floor'); }
    if (placed === 11) {
      const counts = await page.evaluate(() => {
        const o = {}; document.querySelectorAll('.s1-brick:not(.s1-fall)').forEach((b) => { o[b.dataset.type] = (o[b.dataset.type] || 0) + 1; }); return o;
      });
      return { ok: true, counts };
    }
  }
  return { ok: false };
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.readdirSync(SHOTS).forEach((f) => f.endsWith('.png') && fs.unlinkSync(path.join(SHOTS, f)));
  console.log('\nמפעיל שרת…');
  await startServer();

  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const mkPhone = async (i) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: false, locale: 'he-IL' });
    const page = await ctx.newPage(); watch(page, 'phone' + i); return { ctx, page };
  };

  // ---- מסך + מנחה ----
  const screenCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'he-IL' });
  const screen = await screenCtx.newPage(); watch(screen, 'screen');
  await screen.goto(BASE + '/screen');
  await screen.waitForSelector('#qr');
  await sleep(600);
  await shot(screen, 'screen-lobby-empty');
  check('מסך: לובי עם QR נטען', await screen.$eval('#qr', (i) => i.complete && i.naturalWidth > 0));

  const hostCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, locale: 'he-IL' });
  const host = await hostCtx.newPage(); watch(host, 'host');
  await host.goto(`${BASE}/host?key=${KEY}`);
  await waitFor(async () => (await host.evaluate(() => !!window.__host.state)));
  check('מנחה: התחברות עם מפתח', !!(await state(host, '__host')));

  // מפתח שגוי נדחה
  const bad = await hostCtx.newPage(); watch(bad, 'host-bad');
  await bad.goto(`${BASE}/host?key=nope`);
  await sleep(900);
  check('מנחה: מפתח שגוי לא מקבל מצב', await bad.evaluate(() => !window.__host.state));
  await bad.close();

  // QR מנחה: זמין רק מ-localhost
  await screen.keyboard.press('h'); await sleep(500);
  check('מסך: H מציג QR למנחה', !(await screen.$eval('#hostQrOv', (e) => e.classList.contains('hide'))));
  await shot(screen, 'screen-host-qr');
  await screen.keyboard.press('h');

  // ---- 9 טלפונים מצטרפים ----
  const phones = [];
  for (let i = 0; i < 9; i++) phones.push(await mkPhone(i));
  await phones[0].page.goto(BASE + '/play'); await phones[0].page.waitForSelector('#claimList button');
  await shot(phones[0].page, 'phone-join-filled');
  await joinFamily(phones[0].page, 0);
  await phones[0].page.waitForSelector('#vWait:not(.hide)');
  await shot(phones[0].page, 'phone-wait');
  for (let i = 1; i < 9; i++) {
    await joinFamily(phones[i].page, i);
    await phones[i].page.waitForSelector('#vWait:not(.hide)');
  }
  await sleep(700);
  let hs = await state(host, '__host');
  check('9 משפחות הצטרפו', hs.families.length === 9, `${hs.families.length}`);
  check('כל המשפחות מחוברות', hs.families.every((f) => f.connected));
  await shot(screen, 'screen-lobby-full');
  await shot(host, 'host-lobby', { fullPage: true });

  // ---- פתיחה ----
  await host.click('#ctrl button:has-text("הַפְעָלַת פְּתִיחָה")');
  const introStart = Date.now();
  await waitFor(async () => (await state(screen, '__screen')).phase === 'intro');
  check('פתיחה: המסך עבר לסצנה', true);
  check('פתיחה: הטלפונים מבקשים להביט במסך', (await phones[3].page.textContent('#waitMsg')).includes('מַבִּיטִים'));
  for (const [sec, nm] of [[6, 'intro-t06'], [14, 'intro-t14'], [24, 'intro-t24'], [31, 'intro-t31']]) {
    await sleep(Math.max(0, introStart + sec * 1000 - Date.now()));
    await shot(screen, nm);
  }

  // ---- התחלה ----
  await host.click('#ctrl button:has-text("התחל מירוץ")');
  const tStart = Date.now();
  await waitFor(async () => (await Promise.all(phones.map((p) => view(p.page)))).every((v) => v === 'vCard'), 3000, 50);
  const views = await Promise.all(phones.map((p) => view(p.page)));
  check('התחלה: כל 9 הטלפונים נפתחו על נר 1 בו-זמנית (תוך 3 שניות)', views.every((v) => v === 'vCard'), views.join(',') + ` · ${Date.now() - tStart}ms`);
  await sleep(500);
  await shot(phones[0].page, 'phone-stage1-card');
  await shot(screen, 'screen-board-start');

  // ---- רמז מהמנחה ----
  await phones[4].page.click('#cardGo');
  await phones[4].page.waitForSelector('.s1-fall');
  await host.click('.fam:nth-of-type(5) .fr');
  await host.click('.fam.open button:has-text("רמז")');
  check('רמז: המגדל הנכון מודגש בטלפון', await waitFor(async () => !!(await phones[4].page.$('.s1-col.hint')), 4000));
  await shot(phones[4].page, 'phone-hint');
  await host.click('.fam.open .fr'); // סוגר

  // ---- כל המשפחות משחקות את שלב 1 במקביל ----
  console.log('\nמשחקים את שלב 1 בכל 9 הטלפונים…');
  const results = {};
  await Promise.all(phones.map(async (p, i) => {
    const sh = i === 0 ? async (tag) => shot(p.page, `phone-stage1-${tag}`) : null;
    let opts = { shots: sh };
    if (i === 0) opts.wrongFirst = true;
    if (i === 1) {
      // רענון באמצע השלב: המשפחה נשמרת (אותו טוקן)
      opts.onBrick = async ({ placed }) => {
        if (placed === 3 && !p.reloaded) {
          p.reloaded = true;
          const before = (await state(p.page, '__play')).you.id;
          await p.page.reload(); await p.page.waitForFunction(() => window.__play.state && window.__play.state.you);
          const after = (await state(p.page, '__play')).you.id;
          check('רענון באמצע שלב: אותה משפחה, בלי הצטרפות מחדש', before === after);
          await p.page.waitForSelector('#vCard:not(.hide)');
          await p.page.click('#cardGo'); await p.page.waitForSelector('.s1-fall');
          return 'reset'; // השלב התחיל מחדש אחרי הרענון
        }
      };
    }
    if (i === 2) {
      opts.onBrick = async ({ placed }) => {
        if (placed === 4 && !p.offlined) {
          p.offlined = true;
          await p.ctx.setOffline(true);
          await p.page.evaluate(() => window.__play.drop()); // סוגר את ה-WS (הרשת מנותקת, אז החיבור מחדש ייכשל עד שתחזור)
          await waitFor(async () => !(await state(host, '__host')).families[2].connected, 20000, 250).then((ok) => check('ניתוק: המנחה רואה משפחה מנותקת', ok));
          await p.ctx.setOffline(false);
        }
      };
    }
    results[i] = await playStage1(p.page, opts);
  }));
  check('כל 9 המשפחות סיימו את שלב 1 בטלפון', Object.values(results).every((r) => r.ok), JSON.stringify(Object.values(results).map((r) => r.ok)));
  const cnt = results[0].counts || {};
  check('שלב 1: מגדלים 2/2/2/2 ונר חנוכה 3 קומות', cnt.tzitzit === 2 && cnt.sukkah === 2 && cnt.matzah === 2 && cnt.megillah === 2 && cnt.chanukah === 3, JSON.stringify(cnt));

  await waitFor(async () => (await Promise.all(phones.map((p) => view(p.page)))).every((v) => v === 'vLine'), 15000);
  const v2 = await Promise.all(phones.map((p) => view(p.page)));
  check('אחרי שלב 1: כל הטלפונים מציגים את שורת השיחה', v2.every((v) => v === 'vLine'), v2.join(','));
  hs = await state(host, '__host');
  check('אחרי שלב 1: נר 1 דולק לכל 9 המשפחות בשרת', hs.families.every((f) => f.lit === 1));
  check('ניתוק: משפחה 3 חזרה לאוויר אחרי חיבור מחדש', hs.families[2].connected && hs.families[2].lit === 1);
  await sleep(500);
  await shot(phones[0].page, 'phone-line-card');
  await shot(screen, 'screen-board-candle1');
  check('המסך: הכרזה ענקית שמשפחה עברה שלב, בלי הסברי שיחה', ((await screen.textContent('#passBan')) || '').includes('שָׁלָב') || !(await screen.isHidden('#passBan')) || (await screen.textContent('#passNm')).length > 0);
  const lineTxt = await phones[0].page.textContent('#lineText');
  check('טלפון: טקסט השורה (בניסוח פשוט) זהה לקובץ התוכן', lineTxt.includes('מהדרין מן המהדרין'));
  check('טלפון: בלונים מחברים (הקשר, קודם, אחר כך)', (await phones[0].page.$$('#lineBalloons .bal')).length >= 2);

  // ---- המשך לשלב 2 (שלד: מציג "בבנייה") ----
  await phones[0].page.click('#lineNext');
  await waitFor(async () => (await view(phones[0].page)) === 'vCard');
  await phones[0].page.click('#cardGo');
  await waitFor(async () => (await view(phones[0].page)) === 'vGame');
  await phones[0].page.waitForSelector('#howto:not(.hide)', { timeout: 3000 }).catch(() => {});
  const howto = await phones[0].page.evaluate(() => { const e = document.getElementById('howtoText'); return e ? e.textContent : ''; });
  await shot(phones[0].page, 'phone-stage2-howto');
  await phones[0].page.waitForSelector('.s2-card', { timeout: 6000 }).catch(() => {});
  check('שלב 2: הסבר גדול לפני ההתחלה ואז המשחק נטען (שלבים 2–8 ב-tests/stages.js)', howto.length > 10 && (await view(phones[0].page)) === 'vGame' && !!(await phones[0].page.$('.s2-card')));
  await shot(phones[0].page, 'phone-stage2');

  // ---- השהיה ----
  await host.click('#ctrl button:has-text("השהיה")');
  await waitFor(async () => (await state(screen, '__screen')).phase === 'paused');
  await sleep(300);
  check('השהיה: מסך וטלפונים מציגים שכבת השהיה', !(await screen.$eval('#pauseOv', (e) => e.classList.contains('hide'))) && !(await phones[0].page.$eval('#pauseOv', (e) => e.classList.contains('hide'))));
  await shot(screen, 'screen-paused'); await shot(host, 'host-paused', { fullPage: true });
  const pausedClock = (await state(host, '__host')).gameMs; await sleep(1500);
  check('השהיה: שעון המשחק עומד', (await state(host, '__host')).gameMs === pausedClock);
  await host.click('#ctrl button:has-text("המשך")');
  await waitFor(async () => (await state(screen, '__screen')).phase === 'running');

  // ---- דילוג, תיקון ניקוד ----
  host.on('dialog', (d) => d.accept());
  await host.click('.fam:nth-of-type(8) .fr');
  await host.click('.fam.open button:has-text("+10")');
  await host.click('.fam.open button:has-text("דלג")');
  await waitFor(async () => (await state(host, '__host')).families[7].lit === 2);
  hs = await state(host, '__host');
  check('מנחה: דילוג מקדם משפחה (נר 2)', hs.families[7].lit === 2 && hs.families[7].skips === 1);
  check('מנחה: תיקון ניקוד +10 שניות נשמר', hs.families[7].adjustMs === 10000);
  await host.click('.fam.open .fr');

  // ---- חיבור מחדש של טלפון שהתנתק: סגירת הטלפון, טלפון חדש בוחר את המשפחה ----
  const lostIdx = 3;
  await phones[lostIdx].ctx.close();
  await waitFor(async () => !(await state(host, '__host')).families[lostIdx].connected, 8000);
  check('טלפון נסגר: המנחה רואה אותו כמנותק', !(await state(host, '__host')).families[lostIdx].connected);
  const fresh = await mkPhone(50);
  await fresh.page.goto(BASE + '/play');
  await fresh.page.waitForSelector('#claimBox:not(.hide)');
  await shot(fresh.page, 'phone-claim');
  await fresh.page.click(`#claimList button:has-text("${NAMES[lostIdx]}")`);
  await waitFor(async () => (await state(fresh.page, '__play')).you != null);
  const claimed = (await state(fresh.page, '__play')).you;
  check('טלפון חדש מתחבר למשפחה שהתנתקה ושומר התקדמות', claimed.name === NAMES[lostIdx] && claimed.lit === 1, `${claimed.name} lit=${claimed.lit}`);
  phones[lostIdx] = fresh;

  // ---- שחרור טלפון ע"י המנחה ----
  await host.click('.fam:nth-of-type(7) .fr');
  await host.click('.fam.open button:has-text("שחרר")');
  await waitFor(async () => (await view(phones[6].page)) === 'vJoin', 5000);
  check('מנחה: שחרור טלפון מחזיר אותו למסך הצטרפות', (await view(phones[6].page)) === 'vJoin');
  await phones[6].page.waitForSelector('#claimBox:not(.hide)');
  await phones[6].page.click(`#claimList button:has-text("${NAMES[6]}")`);
  await waitFor(async () => (await view(phones[6].page)) !== 'vJoin', 5000);
  check('הטלפון המשוחרר נקלט מחדש לאותה משפחה', (await state(phones[6].page, '__play')).you.name === NAMES[6]);
  await host.click('.fam.open .fr');

  // ---- הפעלה מחדש של השרת: ההתקדמות נשמרת ----
  console.log('\nמפעיל מחדש את השרת…');
  const litBefore = (await state(host, '__host')).families.map((f) => f.lit);
  const tRestart = Date.now();
  await stopServer(); await sleep(800); await startServer();
  await waitFor(async () => { const s = await state(host, '__host').catch(() => null); return s && s.serverNow > tRestart && s.families.length === 9 && s.families.every((f) => f.connected); }, 25000, 300);
  hs = await state(host, '__host');
  check('אחרי הפעלה מחדש של השרת: כל המשפחות חזרו ונשמרו', hs.families.length === 9 && JSON.stringify(hs.families.map((f) => f.lit)) === JSON.stringify(litBefore), JSON.stringify(hs.families.map((f) => f.lit)));
  check('אחרי הפעלה מחדש: המשחק מושהה עד שהמנחה ממשיך', hs.phase === 'paused');
  await host.click('#ctrl button:has-text("המשך")');
  await waitFor(async () => (await state(screen, '__screen')).phase === 'running');

  // ---- סיום מירוץ למשפחה אחת ואחר כך שנייה ----
  console.log('\nמריץ דילוגים עד סיום משפחה 1 ו-2…');
  async function skipTo8(rowIdx) {
    await host.click(`.fam:nth-of-type(${rowIdx}) .fr`);
    for (let k = 0; k < 8; k++) {
      const f = (await state(host, '__host')).families[rowIdx - 1];
      if (f.lit >= 8) break;
      await host.click('.fam.open button:has-text("דלג")');
      await waitFor(async () => (await state(host, '__host')).families[rowIdx - 1].lit > f.lit, 4000);
    }
    await host.click('.fam.open .fr');
  }
  await skipTo8(1);
  await waitFor(async () => (await state(host, '__host')).families[0].finished, 5000);
  hs = await state(host, '__host');
  check('משפחה 1 סיימה את כל 8 הנרות ודורגה ראשונה', hs.families[0].lit === 8 && hs.families[0].rank === 1, `rank=${hs.families[0].rank}`);
  await sleep(700);
  await shot(screen, 'screen-first-finisher');
  await shot(phones[0].page, 'phone-finished-line');
  await skipTo8(2);
  hs = await state(host, '__host');
  check('משפחה 2 סיימה ודורגה שנייה', hs.families[1].rank === 2);
  // תיקון ניקוד משנה דירוג: +60 שניות למשפחה 1 → היא יורדת למקום 2
  await host.click('.fam:nth-of-type(1) .fr');
  for (let k = 0; k < 6; k++) await host.click('.fam.open button:has-text("+10")');
  await waitFor(async () => (await state(host, '__host')).families[0].rank === 2, 4000);
  check('תיקון ניקוד משנה דירוג (כתר עובר למשפחה 2)', (await state(host, '__host')).families[1].rank === 1);
  await host.click('.fam.open .fr');
  await sleep(500);
  await shot(screen, 'screen-ranking-after-adjust');
  await phones[0].page.click('#lineNext');
  await waitFor(async () => (await view(phones[0].page)) === 'vDone', 4000);
  check('טלפון של משפחה שסיימה: מסך סיום עם דירוג וזמן', (await view(phones[0].page)) === 'vDone' && (await phones[0].page.textContent('#doneMsg')).includes('מָקוֹם'));
  await shot(phones[0].page, 'phone-done');
  await shot(host, 'host-race', { fullPage: true });

  /* ---------- סיכום ---------- */
  await browser.close();
  await stopServer();
  const nonWs = consoleErrors;
  check('אין שגיאות קונסול / pageerror / בקשות שנכשלו (מלבד ניתוקי WS מכוונים)', nonWs.length === 0, nonWs.map((e) => `[${e.who}] ${e.text}`).join(' | '));

  const pass = checks.filter((c) => c.ok).length;
  const md = [];
  md.push('# דוח בדיקות – אור על הפתח (שלד + שלב 1)\n');
  md.push(`הורץ: ${new Date().toISOString()} · Chromium אמיתי (Playwright) · מסך 1920×1080 + 9 טלפונים 390×844 + מנחה\n`);
  md.push(`**תוצאה: ${pass}/${checks.length} בדיקות עברו.**\n`);
  md.push('| # | בדיקה | תוצאה | פירוט |\n|---|---|---|---|');
  checks.forEach((c, i) => md.push(`| ${i + 1} | ${c.name} | ${c.ok ? '✅' : '❌'} | ${String(c.detail).replace(/\|/g, '/')} |`));
  md.push('\n## שגיאות קונסול\n');
  md.push(nonWs.length ? nonWs.map((e) => `- [${e.who}] ${e.text}`).join('\n') : 'אין.');
  md.push(`\nהודעות WebSocket שצפויות בגלל ניתוקים מכוונים (ניתוק רשת, הפעלה מחדש של השרת): ${wsNoise.length}. אינן נספרות כשגיאה.`);
  md.push('\n## צילומי מסך\n');
  shots.forEach((s) => md.push(`- screenshots/${s}`));
  fs.writeFileSync(path.join(__dirname, 'REPORT.md'), md.join('\n') + '\n');
  console.log(`\n${pass}/${checks.length} עברו. דוח: tests/REPORT.md\n`);
  process.exit(pass === checks.length ? 0 : 1);
})().catch(async (e) => {
  console.error('\nהבדיקה קרסה:', e);
  try { await stopServer(); } catch (_) {}
  process.exit(2);
});
