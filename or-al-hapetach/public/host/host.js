(function () {
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  let KEY = q.get('key') || localStorage.getItem('oah_host_key') || '';
  if (q.get('key')) { localStorage.setItem('oah_host_key', KEY); history.replaceState(null, '', '/host'); }
  const clock = Net.clock();
  let S = null, open = new Set(), net;

  const PH = { lobby: 'לוֹבִּי', intro: 'פְּתִיחָה', running: 'מֵרוֹץ', paused: 'מֻשְׁהֶה', finished: 'הִסְתַּיֵּם' };
  const act = (a, extra) => net.send(Object.assign({ t: 'h', a }, extra || {}));
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hide'), 2500); }

  function render() {
    if (!S) return;
    $('ph').textContent = PH[S.phase] || S.phase;
    $('cnt').textContent = `${S.families.length}/${S.max} משפחות`;
    const w = $('warn');
    if (S.unverified && S.unverified.length) { w.classList.remove('hide'); w.textContent = `⚠ ${S.unverified.length} שורות מהשיחה טרם אומתו מול המקור (ראו CONTENT.md). לבדוק לפני האירוע.`; } else w.classList.add('hide');

    const wl = $('wlist'); wl.innerHTML = ''; $('wcnt').textContent = (S.wishes || []).length;
    (S.wishes || []).forEach((w) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:8px;align-items:center;margin:6px 0'; const sp = document.createElement('span'); sp.style.flex = '1'; sp.textContent = `${w.by}: ${w.text}`; const x = document.createElement('button'); x.className = 'sm'; x.textContent = '✕'; x.onclick = () => act('delWish', { wid: w.id }); d.append(sp, x); wl.appendChild(d); });

    $('defClear').classList.toggle('hide', !S.hasDefaultIcon); $('defMsg').textContent = S.hasDefaultIcon ? 'מוצגת לכל משפחה שאין לה תמונה משלה' : 'כרגע מוצג לוגו נוטיקים';
    const c = $('ctrl'); c.innerHTML = '';
    const alertBtn = document.createElement('button'); alertBtn.className = 'btn ' + (S.alert ? '' : 'alt'); alertBtn.style.background = '#d62828'; alertBtn.style.color = '#fff';
    alertBtn.textContent = S.alert ? '📣 ביטול ההתראה למשתתפים' : '📣 התראה למשתתפים';
    alertBtn.onclick = () => { if (S.alert) return act('alertOff'); if (!S.alertText) { const t = prompt('נוסח ההתראה:'); if (!t) return; act('setAlertText', { text: t }); act('alert', { text: t }); } else act('alert'); };
    const editBtn = document.createElement('button'); editBtn.className = 'sm'; editBtn.textContent = '✏️ עריכת נוסח'; editBtn.title = S.alertText || '';
    editBtn.onclick = () => { const t = prompt('נוסח ההתראה למשתתפים:', S.alertText || ''); if (t !== null) act('setAlertText', { text: t }); };
    const prevTxt = document.createElement('div'); prevTxt.style.cssText = 'font-size:.9rem;opacity:.8;margin-top:4px'; prevTxt.textContent = 'נוסח נוכחי: ' + (S.alertText || '(ריק)');
    $('alertSlot').replaceChildren(alertBtn, ' ', editBtn, prevTxt);
    const btn = (txt, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = txt; b.onclick = fn; c.appendChild(b); return b; };
    if (S.phase === 'lobby') { btn('▶ הַפְעָלַת פְּתִיחָה', 'alt', () => act('intro')); btn('התחל מירוץ', '', () => act('start')).disabled = !S.families.length; }
    if (S.phase === 'intro') btn('🏁 התחל מירוץ', '', () => act('start')).disabled = !S.families.length;
    if (S.phase === 'running') { btn('⏸ השהיה', 'alt', () => act('pause')); btn('🏆 סיום והכרזה', 'alt', () => { if (confirm('לסיים עכשיו ולהכריז על התוצאות? משפחות שלא סיימו יופיעו בסוף.')) act('finish'); }); }
    if (S.phase === 'paused') { btn('▶ המשך', '', () => act('resume')); btn('🏆 סיום והכרזה', 'alt', () => { if (confirm('לסיים עכשיו ולהכריז על התוצאות?')) act('finish'); }); }

    $('addFam').classList.toggle('hide', !(S.phase === 'lobby' || S.phase === 'intro') || S.families.length >= S.max);
    const L = $('list'); const ids = new Set();
    S.families.forEach((f) => {
      ids.add(f.id);
      let el = L.querySelector(`[data-id="${f.id}"]`);
      if (!el) { el = document.createElement('div'); el.className = 'fam'; el.dataset.id = f.id; L.appendChild(el); }
      el.style.setProperty('--c', Art.COLORS[f.color].hex);
      el.classList.toggle('open', open.has(f.id));
      const pips = Array.from({ length: 8 }, (_, i) => `<i class="${i < f.lit ? 'on' : ''}"></i>`).join('');
      const stat = f.finished ? `סִיֵּם #${f.rank} · ${Net.fmt(f.finalMs)}` : (S.phase === 'lobby' || S.phase === 'intro' ? 'מחכה' : `נֵר ${f.stage}${f.awaiting ? ' (קורא)' : ''}`);
      const adj = f.adjustMs ? ` · תיקון ${f.adjustMs > 0 ? '+' : ''}${f.adjustMs / 1000}ש׳` : '';
      el.innerHTML = `<div class="fr"><div class="av">${Art.avatar(f)}</div><div class="nm"></div><div class="st">${stat}<span class="dot ${f.connected ? '' : 'off'}"></span></div></div>
        <div class="pips">${pips}</div><div class="det">רמזים: ${f.hints} · דילוגים: ${f.skips}${adj} · טיפות ${f.stats.drops} · להבות ${f.stats.flames}</div>
        <div class="act"></div>`;
      el.querySelector('.nm').textContent = f.name + (f.nick ? ' · ' + f.nick : '');
      el.querySelector('.fr').onclick = () => { open.has(f.id) ? open.delete(f.id) : open.add(f.id); render(); };
      const A = el.querySelector('.act');
      const ab = (t, cls, fn) => { const b = document.createElement('button'); b.textContent = t; if (cls) b.className = cls; b.onclick = (e) => { e.stopPropagation(); fn(); }; A.appendChild(b); };
      if (S.phase === 'lobby' || S.phase === 'intro') { ab('⬆ הַעֲלָה', '', () => act('move', { id: f.id, dir: 'up' })); ab('⬇ הוֹרֵד', '', () => act('move', { id: f.id, dir: 'down' })); }
      ab('💡 רמז', '', () => { act('hint', { id: f.id }); toast('נשלח רמז ל' + f.name); });
      ab('⏭ דלג שלב', '', () => { if (confirm(`לדלג בשביל ${f.name} על נר ${f.stage}?`)) act('skip', { id: f.id }); });
      ab('✏️ עריכה', '', () => openForm(f));
      ab('+10 ש׳', '', () => act('adjust', { id: f.id, sec: 10 }));
      ab('−10 ש׳', '', () => act('adjust', { id: f.id, sec: -10 }));
      ab('🔌 שחרר טלפון', 'd', () => { if (confirm('לנתק את הטלפון של ' + f.name + '? הוא יוכל להתחבר מחדש מטלפון חדש.')) act('release', { id: f.id }); });
      if (S.phase === 'lobby' || S.phase === 'intro') ab('🗑 הסר', 'd', () => act('remove', { id: f.id }));
    });
    [...L.children].forEach((e) => { if (!ids.has(e.dataset.id)) e.remove(); });
    S.families.forEach((f) => { const e = L.querySelector(`[data-id="${f.id}"]`); if (e) L.appendChild(e); });
  }
  setInterval(() => { if (S) $('clk').textContent = Net.fmt(clock.now()); }, 250);

  $('defFile').onchange = async () => {
    const file = $('defFile').files[0]; if (!file) return;
    try {
      const blob = await Cropper.crop(file);
      if (blob === undefined) throw new Error('bad');
      if (!blob) { $('defFile').value = ''; return; }
      $('defMsg').textContent = 'מעלה…';
      const r = await fetch('/api/icon?key=' + encodeURIComponent(KEY), { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      if (!r.ok) throw new Error(r.status);
      act('setDefaultIcon', { icon: (await r.json()).icon }); $('defMsg').textContent = '';
    } catch (_) { $('defMsg').textContent = 'העלאת התמונה נכשלה'; }
    $('defFile').value = '';
  };
  $('defClear').onclick = () => act('setDefaultIcon', { icon: null });
  $('setupNew').onclick = () => {
    const a = prompt('כמה משפחות משתתפות? (1 עד 10)', '9'); if (a === null) return;
    const n = Math.max(1, Math.min(10, parseInt(a, 10) || 0)); if (!n) return;
    const f = $('sFields'); f.innerHTML = '';
    for (let i = 0; i < n; i++) { const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 22; inp.placeholder = `משפחה ${i + 1}`; inp.autocomplete = 'off'; f.appendChild(inp); }
    $('sClan').value = ''; $('sAlert').value = S.alertText || '';
    $('sErr').textContent = ''; $('sform').classList.remove('hide'); f.firstChild.focus();
  };
  $('sCancel').onclick = () => $('sform').classList.add('hide');
  $('sGo').onclick = () => {
    const names = [...$('sFields').querySelectorAll('input')].map((i) => i.value.trim());
    if (!$('sClan').value.trim()) { $('sErr').textContent = 'חסר שם המשפחה המורחבת'; return; }
    if (names.some((x) => !x)) { $('sErr').textContent = 'חסר שם באחת המשפחות'; return; }
    if (!confirm('ליצור משחק חדש? המשפחות והניקוד הקודמים יימחקו.')) return;
    act('setup', { names, clan: $('sClan').value, alertText: $('sAlert').value }); $('sform').classList.add('hide');
  };
  $('newGame').onclick = () => { if (confirm('להתחיל משחק חדש? הניקוד יתאפס, ורשימת המשפחות והאייקונים נשארים.')) act('newGame'); };
  $('reset').onclick = () => { if (confirm('למחוק את כל המשפחות ולהתחיל מאפס?')) act('reset', { confirm: true }); };

  /* ---------- קוד מנהל ---------- */
  function askCode(msg) {
    $('app').classList.add('hide'); $('login').classList.remove('hide');
    $('loginErr').textContent = msg || '';
  }
  $('loginGo').onclick = () => { const v = $('code').value.trim(); if (v) { localStorage.setItem('oah_host_key', v); location.reload(); } };
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('loginGo').click(); });
  if (!KEY) askCode('');

  /* ---------- הוספה ועריכה של משפחה ---------- */
  let editing = null, pickedColor = 0, pickedChar = 0, pickedIcon = undefined;
  const form = $('fform');
  function paintForm() {
    const cs = $('fColors'), ch = $('fChars');
    cs.innerHTML = ''; ch.innerHTML = '';
    Art.COLORS.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sw' + (i === pickedColor ? ' sel' : ''); b.style.background = c.hex; b.onclick = () => { pickedColor = i; paintForm(); }; cs.appendChild(b); });
    Art.CHAR_NAMES.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ch' + (i === pickedChar ? ' sel' : ''); b.innerHTML = Art.charSVG(i, pickedColor); b.title = n; b.onclick = () => { pickedChar = i; pickedIcon = null; paintForm(); }; ch.appendChild(b); });
    const prev = $('fPrev');
    prev.innerHTML = typeof pickedIcon === 'string' ? `<img src="/families/${pickedIcon}" alt="">` : Art.avatar({ color: pickedColor });
    $('fClear').classList.toggle('hide', typeof pickedIcon !== 'string');
  }
  function openForm(f) {
    editing = f || null;
    pickedColor = f ? f.color : (S.families.length % Art.COLORS.length); pickedChar = f ? f.char : (S.families.length % 9);
    pickedIcon = f && f.icon ? f.icon.replace('/families/', '') : null;
    $('fTitle').textContent = f ? 'עריכת משפחה' : 'משפחה חדשה';
    $('fName').value = f ? f.name : ''; $('fNick').value = f ? f.nick : '';
    $('fErr').textContent = '';
    form.classList.remove('hide'); paintForm(); $('fName').focus();
  }
  $('fCancel').onclick = () => form.classList.add('hide');
  $('fClear').onclick = () => { pickedIcon = null; paintForm(); };
  $('fFile').onchange = async () => {
    const file = $('fFile').files[0]; if (!file) return;
    try {
      const blob = await Cropper.crop(file);
      if (blob === undefined) throw new Error('bad');
      if (!blob) { $('fFile').value = ''; return; }
      $('fErr').textContent = 'מעלה…';
      const r = await fetch('/api/icon?key=' + encodeURIComponent(KEY), { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      if (!r.ok) throw new Error(r.status);
      pickedIcon = (await r.json()).icon; $('fErr').textContent = ''; paintForm();
    } catch (e) { $('fErr').textContent = 'העלאת התמונה נכשלה'; }
    $('fFile').value = '';
  };
  $('fSave').onclick = () => {
    const name = $('fName').value.trim(); if (!name) { $('fErr').textContent = 'חסר שם משפחה'; return; }
    const base = { name, nick: $('fNick').value.trim(), color: pickedColor, char: pickedChar, icon: pickedIcon === undefined ? null : pickedIcon };
    if (editing) act('editFam', Object.assign({ id: editing.id }, base)); else act('addFam', base);
    form.classList.add('hide');
  };
  $('addFam').onclick = () => openForm(null);
  window.__openEdit = (f) => openForm(f);

  net = Net.connect({
    role: 'host', key: KEY,
    onState(s) { S = s; Art.setLogoText(s.clan); clock.set(s); render(); },
    onMsg(m) { if (m.t === 'err') { if (m.code === 'badkey') { localStorage.removeItem('oah_host_key'); return askCode('הקוד שגוי. נסו שוב.'); } toast({ nofamilies: 'אין משפחות', full: 'כבר יש 10 משפחות', notNow: 'אפשר להוסיף משפחה רק לפני תחילת המשחק', invalid: 'חסר שם' }[m.code] || 'שגיאה'); } },
    onStatus(on) { $('conn').classList.toggle('hide', on || !$('login').classList.contains('hide')); },
  });
  window.__host = { get state() { return S; } };
})();
