(function () {
  const $ = (id) => document.getElementById(id);
  const clock = Net.clock();
  let S = null, prevLit = {}, firstState = true, srvOffset = 0, curPhase = null;

  $('brandIcon').innerHTML = Art.menorahIcon(64);
  fetch('/api/info').then((r) => r.json()).then((i) => { $('qrurl').textContent = i.playUrl.replace('http://', ''); });
  $('qr').src = '/api/qr/play.svg';

  /* ---------- קול ---------- */
  function unlock() { if (Sfx.unlock()) { $('soundOv').classList.add('hide'); syncMusic(); } }
  $('soundOv').addEventListener('click', unlock);
  document.addEventListener('pointerdown', () => { if (!Sfx.ready) unlock(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H' || e.key === 'י') toggleHostQr();
    else if (e.key === 'f' || e.key === 'F') document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
    else if (e.key === 'm' || e.key === 'M') { Music.on ? Music.stop() : (unlock(), syncMusic(true)); }
    else if (e.key === 's' || e.key === 'S') unlock();
  });
  // אם הדפדפן מרשה שמע אוטומטית (לדוגמה כשהוגדר בהפעלה), נסתיר את ההנחיה
  setInterval(() => { if (Sfx.ready) $('soundOv').classList.add('hide'); }, 1500);
  function syncMusic(force) {
    if (!Sfx.ready || !S) return;
    if (S.phase === 'lobby') Music.start('calm');
    else if (S.phase === 'intro') Music.start('epic');
    else if (S.phase === 'running') Music.start('fast');
    else if (S.phase === 'paused') Music.stop();
    else if (S.phase === 'finished') Music.start('calm');
  }

  async function toggleHostQr() {
    const ov = $('hostQrOv');
    if (!ov.classList.contains('hide')) return ov.classList.add('hide');
    try {
      const r = await fetch('/api/host-url');
      if (!r.ok) throw new Error();
      const j = await r.json();
      $('hostQr').src = '/api/qr/host.svg?' + Date.now();
      $('hostUrl').textContent = j.url;
      ov.classList.remove('hide');
    } catch (_) { alert('QR למנחה זמין רק במחשב שמריץ את השרת (כתובת localhost).'); }
  }
  $('hostQrOv').addEventListener('click', () => $('hostQrOv').classList.add('hide'));

  /* ---------- לובי ---------- */
  const WELCOME_BASE = ['חַג חֲנֻכָּה שָׂמֵחַ!', 'יְחִי הַמֶּלֶךְ הַמָּשִׁיחַ!', 'בְּרוּכִים הַבָּאִים!', 'מְעַט אוֹר דּוֹחֶה הַרְבֵּה מִן הַחֹשֶׁךְ', 'שְׂמֵחִים יַחַד, מִשְׁפָּחוֹת מְאִירוֹת', 'עוֹד נֵר, עוֹד אוֹר, עוֹד שִׂמְחָה', 'הַנֵּרוֹת הַלָּלוּ קֹדֶשׁ הֵם', 'חַג אוֹרִים שָׂמֵחַ לְכֻלָּם!'];
  let wishKey = '';
  const welcomeList = () => (S && S.clan ? [`בְּרוּכִים הַבָּאִים לְ${S.clan}!`] : []).concat(WELCOME_BASE);
  let wIdx = -1, wTimer = null, wishIdx = 0;
  // כמה נרות דולקים בחנוכייה של מסך הפתיחה: 4 עד מחר ב-15:30 (שעון ישראל), ואז נר נוסף בכל יום ב-15:30
  function welcomeCandles(now = Date.now()) {
    const q = new URLSearchParams(location.search).get('candles'); if (q) return Math.max(1, Math.min(8, +q || 4));
    let n = 4;
    [Date.UTC(2026, 11, 8, 13, 30), Date.UTC(2026, 11, 9, 13, 30), Date.UTC(2026, 11, 10, 13, 30), Date.UTC(2026, 11, 11, 13, 30)].forEach((t) => { if (now >= t) n++; });
    return n;
  }
  function paintCandles() {
    const m = $('wMenorah'), n = welcomeCandles();
    for (let k = 0; k <= 8; k++) m.querySelector(`[data-c="${k}"] .lit-wrap`).classList.toggle('off', !(k === 0 || k <= n));
  }
  function startWelcome() {
    if (wTimer) return;
    const m = $('wMenorah');
    if (!m.firstChild) {
      m.innerHTML = Art.menorahSVG(0);
    }
    paintCandles();
    const tick = () => {
      paintCandles();
      const t = $('wText'); t.classList.remove('in');
      const ws = ((S && S.wishes) || []).slice().reverse(); // החדשים ראשונים
      wIdx++;
      // אחרי כל משפט קבוע בא איחול של משפחה (אם יש). כל איחול מוצג 25 שניות
      const useWish = ws.length && wIdx % 2 === 1;
      setTimeout(() => {
        const main = $('wMain'), by = $('wBy');
        if (useWish) { const w = ws[wishIdx++ % ws.length]; main.textContent = w.text; by.textContent = 'איחול מ' + w.by; t.classList.add('isWish'); main.style.fontSize = w.text.length > 55 ? '2.6rem' : w.text.length > 32 ? '3.1rem' : w.text.length > 18 ? '3.8rem' : '4.6rem'; }
        else { main.textContent = welcomeList()[(wIdx >> (ws.length ? 1 : 0)) % welcomeList().length]; by.textContent = ''; t.classList.remove('isWish'); main.style.fontSize = main.textContent.length > 26 ? '3.6rem' : main.textContent.length > 18 ? '4.4rem' : ''; }
        t.classList.add('in');
      }, 600);
      return useWish ? 25000 : 5200;
    };
    const loop = () => { const d = tick(); wTimer = setTimeout(loop, d); };
    loop();
  }
  function stopWelcome() { if (wTimer) { clearTimeout(wTimer); wTimer = null; } }
  function renderLobby(st) {
    const el = $('slots');
    if (!el.children.length) for (let i = 0; i < 10; i++) el.insertAdjacentHTML('beforeend', '<div class="slot"></div>');
    [...el.children].forEach((slot, i) => {
      const f = st.families[i];
      if (!f) { slot.className = 'slot'; slot.innerHTML = st.families.length ? '' : 'מְחַכִּים לְמִשְׁפָּחָה…'; slot.style.visibility = st.families.length ? 'hidden' : ''; slot.dataset.id = ''; return; }
      slot.style.visibility = '';
      const key = [f.name, f.nick, f.connected, f.icon, f.defIcon, Art.logoText].join('|');
      if (slot.dataset.id === f.id && slot.dataset.n === key) return;
      slot.dataset.id = f.id; slot.dataset.n = key;
      slot.className = 'slot full'; slot.style.setProperty('--c', Art.COLORS[f.color].hex);
      slot.innerHTML = `<div class="av">${Art.avatar(f)}</div><div class="nm"></div><div class="nick"></div>`;
      slot.querySelector('.nm').textContent = f.name; slot.querySelector('.nick').textContent = f.nick || '';
      slot.classList.toggle('dim', !f.connected);
    });
  }

  /* ---------- לוח מירוץ ---------- */
  const cells = {};
  const crownSVG = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 18 L2 7 L8 12 L12 5 L16 12 L22 7 L21 18z" fill="#d89a1c" stroke="#7a4f00" stroke-width="1"/></svg>';
  function renderBoard(st) {
    const grid = $('grid'); grid.classList.toggle('g10', st.families.length > 9);
    st.families.forEach((f) => {
      let c = cells[f.id];
      if (!c) {
        c = document.createElement('div'); c.className = 'fam'; c.dataset.id = f.id;
        c.style.setProperty('--c', Art.COLORS[f.color].hex);
        c.innerHTML = `<div class="fh"><div class="av">${Art.avatar(f)}</div><div class="nm"></div><div class="nick"></div><div class="meta"></div><div class="badge hide"></div></div>${Art.menorahSVG(f.color)}`;
        grid.appendChild(c); cells[f.id] = c;
      }
      const ak = (f.icon || '') + '|' + (f.defIcon || '') + '|' + Art.logoText; if (c.dataset.ak !== ak) { c.dataset.ak = ak; c.querySelector('.av').innerHTML = Art.avatar(f); }
      const nmEl = c.querySelector('.nm'); nmEl.textContent = f.name; nmEl.classList.toggle('long', f.name.length > 8);
      const nk = c.querySelector('.nick'); nk.textContent = f.nick || ''; nk.classList.toggle('hide', !f.nick);
      const meta = c.querySelector('.meta');
      meta.innerHTML = (f.finished ? 'סִיֵּם' : `נֵרוֹת ${f.lit}/8`) + `<span class="dot ${f.connected ? '' : 'off'}"></span>`;
      c.classList.toggle('dim', !f.connected && !f.finished);
      meta.classList.toggle('hide', !!f.rank);
      // נרות
      c.querySelectorAll('[data-c]').forEach((g) => {
        const k = Number(g.dataset.c);
        const on = k === 0 ? f.lit >= 1 : k <= f.lit;
        g.querySelector('.lit-wrap').classList.toggle('off', !on);
      });
      // דירוג
      const b = c.querySelector('.badge');
      if (f.rank) {
        b.classList.remove('hide'); b.classList.toggle('crown', f.rank === 1);
        b.innerHTML = (f.rank === 1 ? crownSVG : '') + `<span>${f.rank === 1 ? '' : '#' + f.rank + ' · '}${Net.fmt(f.finalMs)}</span>`;
      } else b.classList.add('hide');
      // הדלקה חדשה
      if (!firstState && prevLit[f.id] != null && f.lit > prevLit[f.id]) { c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse'); }
      prevLit[f.id] = f.lit;
    });
    // סדר תצוגה קבוע לפי הצטרפות; התאמת רשת לפי מספר המשפחות
    const n = st.families.length;
    grid.style.gridTemplateRows = `repeat(${Math.max(1, Math.ceil(n / (n > 9 ? 4 : 3)))}, minmax(0, 1fr))`;
  }
  function renderTicker(st) {
    const t = $('ticker');
    const L = st.lastLine;
    if (!L) { t.classList.add('hide'); return; }
    const f = st.families.find((x) => x.id === L.famId);
    t.classList.remove('hide');
    t.innerHTML = `<div class="av">${f ? Art.avatar(f) : ''}</div><div><b></b> <span class="ln"></span> <span class="ref"></span></div>`;
    t.querySelector('b').textContent = `${L.name} · נֵר ${L.n}:`;
    t.querySelector('.ln').textContent = L.text;
    const refTxt = [L.ref, L.status].filter(Boolean).join(' · ');
    t.querySelector('.ref').textContent = refTxt ? `(${refTxt})` : '';
  }

  /* ---------- סצנת הפתיחה ---------- */
  const intro = (() => {
    const svg = $('introSvg');
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
    const stars = [];
    for (let i = 0; i < 70; i++) stars.push(mk('circle', { cx: (i * 337) % 1600, cy: (i * 191) % 360 + 10, r: 1 + (i % 3) * 0.8, fill: '#fff3d8' }, $('stars')));
    for (let i = 0; i < 8; i++) { if (i === 3 || i === 4) continue; const x = 240 + i * 150 + (i > 4 ? 120 : 0); mk('rect', { x: x - 28, y: 400, width: 56, height: 300, rx: 8 }, $('cols')); }
    // ענני חושך הומוריסטיים (מופשטים) שמנסים לנשוף על האור ומסתחררים
    const clouds = [0, 1, 2].map((i) => {
      const g = mk('g', {}, $('clouds'));
      mk('ellipse', { cx: 0, cy: 0, rx: 74, ry: 52, fill: '#5a4d86' }, g);
      mk('ellipse', { cx: -50, cy: 10, rx: 44, ry: 34, fill: '#5a4d86' }, g);
      mk('ellipse', { cx: 52, cy: 12, rx: 46, ry: 34, fill: '#5a4d86' }, g);
      mk('circle', { cx: -22, cy: -8, r: 12, fill: '#fff' }, g); mk('circle', { cx: 22, cy: -8, r: 12, fill: '#fff' }, g);
      const p1 = mk('circle', { cx: -22, cy: -8, r: 5.5, fill: '#2a1b3d' }, g), p2 = mk('circle', { cx: 22, cy: -8, r: 5.5, fill: '#2a1b3d' }, g);
      const mouth = mk('ellipse', { cx: 0, cy: 26, rx: 11, ry: 7, fill: '#2a1b3d' }, g);
      return { g, p1, p2, mouth };
    });
    const runners = Art.COLORS.map((c, i) => {
      const g = mk('g', {}, $('runners'));
      mk('circle', { cx: 0, cy: 0, r: 20, fill: c.hex, stroke: '#fff3d8', 'stroke-width': 3 }, g);
      mk('circle', { cx: -6, cy: -4, r: 3, fill: '#2a1b3d' }, g); mk('circle', { cx: 6, cy: -4, r: 3, fill: '#2a1b3d' }, g);
      mk('path', { d: 'M-7 6 Q0 12 7 6', stroke: '#2a1b3d', 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round' }, g);
      return g;
    });
    const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
    const ease = (x) => x * x * (3 - 2 * x);
    const T1 = 'בְּבֵית הַמִּקְדָּשׁ הַחָשׁוּךְ מִסְתַּתֵּר סוֹד.';
    const T2 = 'מִי תַּגִּיעַ רִאשׁוֹנָה לָאוֹר?';
    const txt = $('introText');
    function render(t) {
      $('blackfade').setAttribute('opacity', 1 - ease(seg(t, 0, 3)));
      stars.forEach((s, i) => s.setAttribute('opacity', (0.35 + 0.35 * Math.sin(t * 1.7 + i)).toFixed(2)));
      $('temple').setAttribute('opacity', ease(seg(t, 1.5, 6)));
      const flick = 0.06 * Math.sin(t * 7) + 0.04 * Math.sin(t * 13);
      $('doorLight').setAttribute('opacity', Math.max(0, 0.05 + 0.55 * ease(seg(t, 7, 22)) + flick * seg(t, 7, 22)));
      $('glowC').setAttribute('opacity', Math.max(0, 0.9 * ease(seg(t, 7, 22)) + flick));
      const sc = 0.1 + 0.9 * ease(seg(t, 7, 20));
      $('spark').setAttribute('transform', `translate(800 ${640 - 20 * seg(t, 7, 20)}) scale(${sc.toFixed(3)})`);
      $('jar').setAttribute('opacity', ease(seg(t, 15, 19)) * (1 - 0.2 * Math.sin(t * 3)));
      // עננים
      clouds.forEach((c, i) => {
        const t0 = 9 + i * 0.9;
        const inn = ease(seg(t, t0, t0 + 3)), out = ease(seg(t, 18.5 + i * 0.4, 22));
        const side = i === 0 ? -1 : i === 1 ? 1 : 0;
        const x = 800 + side * (700 - 440 * inn) + side * 900 * out + (side === 0 ? 0 : 0);
        const y = side === 0 ? 150 + 400 * inn - 700 * out : 520 + Math.sin(t * 2 + i) * 14 - 300 * out;
        const puff = t > 13.5 && t < 18.5 ? 1 + 0.12 * Math.sin(t * 9 + i) : 1;
        const rot = out * 540 * (i % 2 ? 1 : -1);
        c.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${puff.toFixed(3)})`);
        c.g.setAttribute('opacity', (inn * (1 - out)).toFixed(2));
        const dz = out > 0 ? 6 * Math.sin(t * 20) : 0;
        c.p1.setAttribute('cx', -22 + dz); c.p2.setAttribute('cx', 22 + dz);
        c.mouth.setAttribute('ry', t > 13.5 && t < 18.5 ? 7 + 5 * Math.abs(Math.sin(t * 9 + i)) : 7);
      });
      // המשפחות רצות אל הפתח
      runners.forEach((g, i) => {
        const a = 21 + i * 0.25, k = ease(seg(t, a, a + 5));
        const x0 = 120 + i * 80, x1 = 560 + i * 60, y = 810 + 20 * Math.sin(t * 5 + i) * seg(t, a, a + 5);
        g.setAttribute('transform', `translate(${(x0 + (x1 - x0) * k).toFixed(1)} ${y.toFixed(1)})`);
        g.setAttribute('opacity', seg(t, a, a + 1).toFixed(2));
      });
      // טקסט
      const o1 = seg(t, 3.5, 5) * (1 - seg(t, 12, 13.5)), o2 = seg(t, 19.5, 21);
      let msg = '', o = 0;
      if (o1 > 0.01) { msg = T1; o = o1; } else if (o2 > 0.01) { msg = T2; o = o2; }
      if (txt.textContent !== msg) txt.textContent = msg;
      txt.style.opacity = o.toFixed(2);
      $('introWait').classList.toggle('hide', t < S_INTRO_MS() / 1000);
    }
    return { render };
  })();
  const S_INTRO_MS = () => (S && S.introMs) || 30000;

  let raf = null;
  function loop() {
    if (S) {
      $('clock').textContent = Net.fmt(clock.now());
      if (S.phase === 'intro') intro.render(Math.max(0, (Date.now() + srvOffset - S.introAt) / 1000));
    }
    raf = requestAnimationFrame(loop);
  }

  /* ---------- מצב ---------- */
  const LABEL = { lobby: 'לוֹבִּי: מִצְטָרְפִים', intro: 'הַפְתָּחָה', running: 'הַמֵּרוֹץ בְּעִצּוּמוֹ', paused: 'מֻשְׁהֶה', finished: 'הַמֵּרוֹץ נִגְמַר' };
  /* ---------- מסך סיום ---------- */
  let CONTENT = null;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function renderFinale(st) {
    const fin = st.families.filter((f) => f.rank).sort((a, b) => a.rank - b.rank);
    const rest = st.families.filter((f) => !f.rank);
    const vowTxt = (f) => (f.vow != null && CONTENT && CONTENT.hiddurim && CONTENT.hiddurim.items[f.vow]) || '';
    const pod = [fin[1], fin[0], fin[2]].filter(Boolean);
    $('podium').innerHTML = pod.map((f) => `<div class="pc p${f.rank}" style="--c:${Art.COLORS[f.color].hex}">${f.rank === 1 ? crownSVG : ''}<div class="pav">${Art.avatar(f)}</div><div class="pnm">${esc(f.name)}</div><div class="ptm">${Net.fmt(f.finalMs)}</div><div class="pbar"><b>${f.rank}</b></div></div>`).join('');
    $('rank').innerHTML = fin.concat(rest).map((f) => `<div class="rr" style="--c:${Art.COLORS[f.color].hex}"><b class="rn">${f.rank || '–'}</b><span class="rav">${Art.avatar(f)}</span><span class="rnm">${esc(f.name)}${f.nick ? ' · ' + esc(f.nick) : ''}</span><span class="rt">${f.rank ? Net.fmt(f.finalMs) : 'לֹא סִיְּמוּ'}</span><span class="rv">${esc(vowTxt(f))}</span></div>`).join('');
    const aw = st.awards || {}, byId = (id) => st.families.find((f) => f.id === id);
    $('awards').innerHTML = [aw.lit, aw.gold].filter(Boolean).map((a, i) => `<div class="aw"><div class="at">${a.label}</div><div class="an">${a.ids.map((id) => esc(byId(id).name)).join(' · ')}</div><div class="ac">${a.value}</div></div>`).join('') || '<div class="aw"><div class="at">הַפְּרָסִים יוֹפִיעוּ כְּשֶׁיִּשְׁלְחוּ מַתָּנוֹת</div></div>';
    if (CONTENT) $('talkMap').innerHTML = CONTENT.stages.map((s) => `<li><span>${esc(s.line.text)}</span></li>`).join('') + `<li class="src">${esc(CONTENT.source.title)}</li>`;
  }
  function onState(st) {
    S = st; Art.setLogoText(st.clan); srvOffset = st.serverNow - Date.now(); clock.set(st);
    const ph = st.phase;
    $('phaseLabel').textContent = LABEL[ph] || '';
    $('lobby').classList.toggle('hide', ph !== 'lobby');
    $('intro').classList.toggle('hide', ph !== 'intro');
    $('board').classList.toggle('hide', !(ph === 'running' || ph === 'paused'));
    $('finale').classList.toggle('hide', ph !== 'finished');
    $('pauseOv').classList.toggle('hide', ph !== 'paused');
    document.body.classList.toggle('pre', ph === 'lobby');
    if (ph === 'lobby') $('phaseLabel').textContent = st.clan || '';
    if (ph === 'lobby') { renderLobby(st); startWelcome(); } else stopWelcome();
    if (ph === 'running' || ph === 'paused') { renderBoard(st); }
    if (ph === 'finished') renderFinale(st);
    // איחולים רצים בתחתית המסך בזמן המשחק
    const ws = (st.wishes || []).slice().reverse(), showRun = ws.length && (ph === 'running' || ph === 'paused');
    $('wishRun').classList.toggle('hide', !showRun); document.body.classList.toggle('hasWishes', !!showRun);
    if (showRun) {
      const key = ws.map((w) => w.id).join(',');
      if (wishKey !== key) {
        wishKey = key;
        const txt = ws.map((w) => `✨ ${w.text} · ${w.by}`).join('      ');
        $('wishTrack').textContent = txt + '      ' + txt;
        $('wishTrack').style.animationDuration = Math.max(30, Math.round(txt.length * 0.55)) + 's';
      }
    }
    $('alertBar').classList.toggle('hide', !st.alert); if (st.alert) $('alertTxt').textContent = st.alert.text;
    // אווירת חושך: כשאף נר לא דלוק המסך חשוך, והחושך נעלם ככל שיותר נרות נדלקים
    const avg = st.families.length ? st.families.reduce((a, f) => a + f.lit, 0) / (st.families.length * 8) : 0;
    $('dark').style.opacity = (ph === 'running' || ph === 'paused') ? String(Math.max(0, 0.78 * (1 - Math.min(1, avg * 1.6)))) : '0';
    if (ph === 'lobby' && curPhase && curPhase !== 'lobby') { Object.keys(cells).forEach((k) => { cells[k].remove(); delete cells[k]; }); prevLit = {}; firstState = true; }
    if (curPhase !== ph) { curPhase = ph; syncMusic(); if (ph === 'running') Sfx.bonus(); }
    // איפוס משחק: ננקה תאים
    if (!st.families.length) { Object.keys(cells).forEach((k) => { cells[k].remove(); delete cells[k]; }); $('slots').innerHTML = ''; prevLit = {}; }
    firstState = false;
  }
  // חץ אור בין שתי משפחות (שלבים 7 ו-8)
  function beam(ev) {
    const a = cells[ev.from], b = cells[ev.to]; if (!a || !b) return;
    const bd = $('board').getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const x1 = ra.left + ra.width / 2 - bd.left, y1 = ra.top + ra.height / 2 - bd.top, x2 = rb.left + rb.width / 2 - bd.left, y2 = rb.top + rb.height / 2 - bd.top;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'beam');
    svg.style.cssText = `position:absolute;inset:0;width:${bd.width}px;height:${bd.height}px;pointer-events:none;z-index:30;overflow:visible`;
    const col = ev.type === 'flame' ? '#ff9a2e' : '#ffe27a';
    svg.innerHTML = `<defs><filter id="bg"><feGaussianBlur stdDeviation="6"/></filter></defs>
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="16" stroke-linecap="round" opacity=".7" filter="url(#bg)"/>
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff6e3" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 14"><animate attributeName="stroke-dashoffset" from="56" to="0" dur=".5s" repeatCount="indefinite"/></line>
      <circle r="14" fill="${col}"><animate attributeName="cx" from="${x1}" to="${x2}" dur="1.4s" fill="freeze"/><animate attributeName="cy" from="${y1}" to="${y2}" dur="1.4s" fill="freeze"/></circle>`;
    $('board').style.position = 'relative'; $('board').appendChild(svg);
    setTimeout(() => svg.remove(), 2600);
  }
  // הכרזה ענקית: משפחה עברה שלב
  const passQ = []; let passBusy = false;
  function passNext() {
    const it = passQ.shift();
    if (!it) { passBusy = false; return; }
    passBusy = true;
    const f = (S && S.families.find((x) => x.id === it.id)); if (!f) return passNext();
    const col = Art.COLORS[f.color] ? Art.COLORS[f.color].hex : '#ffd36b';
    const st = CONTENT && CONTENT.stages[it.n - 1];
    const ban = $('passBan'); ban.style.setProperty('--c', col);
    $('passAv').innerHTML = Art.avatar(f);
    $('passNm').textContent = f.name;
    $('passSt').textContent = it.n >= 8 ? 'סִיְּמוּ אֶת כׇּל הַשְּׁלָבִים!' : `עָבְרוּ שָׁלָב ${it.n}` + (st ? ` · ${st.name}` : '') + '!';
    ban.classList.remove('hide'); ban.classList.remove('go'); void ban.offsetWidth; ban.classList.add('go');
    setTimeout(() => { ban.classList.add('hide'); setTimeout(passNext, 250); }, passQ.length > 2 ? 2200 : 3600);
  }
  function onEvent(ev) {
    if (ev.kind === 'candle' && S && S.phase === 'running') { passQ.push({ id: ev.id, n: ev.n }); if (!passBusy) passNext(); }
    if (ev.kind === 'beam') { Sfx.bonus(); beam(ev); }
    if (ev.kind === 'finish') { Sfx.fanfare(); setTimeout(() => Sfx.bonus(), 900); }
    if (ev.kind === 'candle') { Sfx.candle(ev.n); if (ev.first) setTimeout(() => Sfx.fanfare(), 700); }
  }

  fetch('/api/content').then((r) => r.json()).then((c) => { CONTENT = c; if (S && S.phase === 'finished') renderFinale(S); }).catch(() => {});
  Net.connect({
    role: 'screen', onState, onEvent,
    onStatus: (on) => $('conn').classList.toggle('hide', on),
  });
  loop();
  window.__screen = { get state() { return S; }, intro };
})();
