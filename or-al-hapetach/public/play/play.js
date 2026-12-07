(function () {
  const $ = (id) => document.getElementById(id);
  const SID = new URLSearchParams(location.search).get('sid'); // מאפשר כמה טלפונים בדף הדגמה אחד
  const TOKEN_KEY = 'oah_token' + (SID ? '_' + SID : '');
  const VIEWS = ['vJoin', 'vWait', 'vCard', 'vGame', 'vLine', 'vStub', 'vDone'];
  let S = null, content = null, net = null, view = null;
  let sel = { color: null, char: null };
  let cardSeenStage = null; // שלב שכרטיס ההוראה שלו כבר נסגר
  let mounted = null; // { n, inst }
  let paused = false, penaltyUntil = 0;
  const HOWTO_MS = 2200; // הסבר גדול שניה וקצת לפני שהשלב מתחיל

  window.Stages = window.Stages || {};
  const stageDefs = () => content.stages;

  function show(v) {
    if (view === v) return;
    view = v;
    VIEWS.forEach((id) => $(id).classList.toggle('hide', id !== v));
  }

  /* ---------- הצטרפות ---------- */
  function buildJoin() {
    const cs = $('colors'), ch = $('chars');
    if (!cs.children.length) {
      Art.COLORS.forEach((c, i) => {
        const b = document.createElement('button'); b.className = 'sw'; b.style.background = c.hex; b.dataset.i = i; b.setAttribute('aria-label', c.name);
        b.onclick = () => { sel.color = i; Sfx.tap(); paintJoin(); };
        cs.appendChild(b);
      });
      Art.CHAR_NAMES.forEach((n, i) => {
        const b = document.createElement('button'); b.className = 'chbtn'; b.dataset.i = i;
        b.innerHTML = `<span class="av"></span><span>${n}</span>`;
        b.onclick = () => { sel.char = i; Sfx.tap(); paintJoin(); };
        ch.appendChild(b);
      });
    }
    paintJoin();
  }
  function paintJoin() {
    const took = (S && S.took) || { chars: [], colors: [] };
    $('colors').querySelectorAll('.sw').forEach((b) => {
      const i = +b.dataset.i; b.disabled = took.colors.includes(i); b.classList.toggle('sel', sel.color === i);
    });
    $('chars').querySelectorAll('.chbtn').forEach((b) => {
      const i = +b.dataset.i; b.disabled = took.chars.includes(i); b.classList.toggle('sel', sel.char === i);
      b.querySelector('.av').innerHTML = Art.charSVG(i, sel.color == null ? i : sel.color);
    });
    if (sel.color != null && took.colors.includes(sel.color)) sel.color = null;
    if (sel.char != null && took.chars.includes(sel.char)) sel.char = null;
    const ok = $('nameIn').value.trim().length > 0 && sel.color != null && sel.char != null;
    $('joinBtn').disabled = !ok;
    const cl = (S && S.claimable) || [];
    const preset = !!(S && S.preset);
    $('joinForm').classList.toggle('hide', preset);
    $('presetHead').classList.toggle('hide', !preset);
    $('presetNone').classList.toggle('hide', !(preset && !cl.length));
    $('claimBox').classList.toggle('hide', !cl.length);
    $('claimLbl').textContent = preset ? '' : 'הַטֶּלֶפוֹן הִתְנַתֵּק? בּוֹחֲרִים אֶת הַמִּשְׁפָּחָה:';
    $('claimList').innerHTML = '';
    cl.forEach((f) => {
      const b = document.createElement('button');
      b.innerHTML = `<span class="mini">${Art.avatar(f, 48)}</span><span></span>`;
      b.lastChild.textContent = f.name + (f.nick ? ' · ' + f.nick : '');
      b.onclick = () => net.send({ t: 'claim', id: f.id });
      $('claimList').appendChild(b);
    });
  }
  $('nameIn').addEventListener('input', paintJoin);
  $('joinBtn').addEventListener('click', () => {
    Sfx.unlock(); Sfx.good();
    net.send({ t: 'join', name: $('nameIn').value, color: sel.color, char: sel.char });
  });

  /* ---------- שלבים ---------- */
  function unmount() {
    if (mounted) { try { mounted.inst && mounted.inst.destroy && mounted.inst.destroy(); } catch (_) {} mounted = null; }
    $('gArea').innerHTML = ''; const h = $('howto'); if (h) h.classList.add('hide');
  }
  function api(n) {
    return {
      stage: n,
      content,
      sfx: Sfx,
      done() { if (mounted && mounted.n === n && !mounted.finished) { mounted.finished = true; net.send({ t: 'stageDone', stage: n }); } },
      stat(kind) { net.send({ t: 'stat', kind }); },
      penalty(sec) { return penalty(sec); },
      get paused() { return paused; },
      get others() { return (S && S.others) || []; },
      send(m) { net.send(m); },
    };
  }
  function penalty(sec) {
    return new Promise((res) => {
      const end = Date.now() + sec * 1000; penaltyUntil = end;
      const box = $('penaltyBox'); $('penalty').classList.remove('hide');
      const tick = () => {
        const left = Math.ceil((end - Date.now()) / 1000);
        if (left <= 0) { $('penalty').classList.add('hide'); res(); return; }
        box.innerHTML = `נְנַסֶּה שׁוּב בְּעוֹד<b>${left}</b>`;
        setTimeout(tick, 200);
      };
      tick();
    });
  }
  function dots(you) {
    $('dots').innerHTML = '';
    for (let i = 1; i <= 8; i++) { const d = document.createElement('i'); if (i <= you.lit) d.className = 'on'; else if (i === you.stage) d.className = 'cur'; $('dots').appendChild(d); }
  }

  function paintAlert() {
    const a = S && S.alert, seen = localStorage.getItem('oah_alert_seen');
    const show = !!(a && a.id !== seen);
    if (show) $('alertTxt').textContent = a.text;
    if (show && $('alertOv').classList.contains('hide')) { try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (_) {} }
    $('alertOv').classList.toggle('hide', !show);
  }
  $('alertOk').addEventListener('click', () => { if (S && S.alert) localStorage.setItem('oah_alert_seen', S.alert.id); paintAlert(); });
  $('wishFab').addEventListener('click', () => { $('wishMsg2').textContent = ''; $('wishOv').classList.remove('hide'); });
  $('wishClose2').addEventListener('click', () => $('wishOv').classList.add('hide'));
  $('wishSend2').addEventListener('click', () => { const t = $('wishIn2').value.trim(); if (!t) return; net.send({ t: 'wish', text: t }); $('wishIn2').value = ''; $('wishMsg2').textContent = 'האיחול נשלח למסך הגדול!'; setTimeout(() => $('wishOv').classList.add('hide'), 900); });
  function render() {
    paintAlert();
    $('wishFab').classList.toggle('hide', !(S && S.you && (S.phase === 'running' || S.phase === 'paused')));
    if (!S || !content) return;
    const you = S.you;
    document.body.dataset.phase = S.phase;
    $('pauseOv').classList.toggle('hide', S.phase !== 'paused' || !you);
    const wasPaused = paused; paused = S.phase === 'paused';
    if (mounted && mounted.inst && wasPaused !== paused) { (paused ? mounted.inst.pause : mounted.inst.resume) && (paused ? mounted.inst.pause() : mounted.inst.resume()); }

    if (!you) { unmount(); show('vJoin'); buildJoin(); return; }
    if (S.phase === 'lobby' || S.phase === 'intro') {
      unmount(); show('vWait');
      $('waitAv').innerHTML = Art.avatar(you);
      $('wishBox').classList.toggle('hide', S.phase !== 'lobby' && S.phase !== 'intro');
      $('photoNote').classList.toggle('hide', !!you.icon || S.phase !== 'lobby');
      $('waitName').textContent = you.name + (you.nick ? ' · ' + you.nick : '');
      $('waitMsg').textContent = S.phase === 'intro' ? 'מַבִּיטִים בַּמָּסָךְ הַגָּדוֹל' : 'מַמְתִּינִים לַמַּנְחֶה…';
      return;
    }
    // running / paused / finished
    if (you.awaiting) { unmount(); return showLine(you); }
    if (you.finished || S.phase === 'finished') { unmount(); return showDone(you); }

    const n = you.stage, def = stageDefs().find((s) => s.n === n);
    if (cardSeenStage !== n) {
      unmount(); show('vCard');
      $('cardIcon').innerHTML = Art.icon(def.icon, 80);
      $('cardNo').textContent = `נֵר ${n} מִתּוֹךְ 8`;
      $('cardMenorah').innerHTML = Art.menorahSVG(you.color);
      $('cardMenorah').querySelectorAll('[data-c]').forEach((g) => { const k = Number(g.dataset.c); g.querySelector('.lit-wrap').classList.toggle('off', !(k >= 1 && k <= you.lit) && !(k === 0 && you.lit >= 1)); });
      $('cardName').textContent = def.name;
      $('cardInstr').textContent = def.instruction;
      return;
    }
    if (!window.Stages[n]) {
      unmount(); show('vStub');
      $('stubIcon').innerHTML = Art.icon(def.icon, 80); $('stubName').textContent = def.name; return;
    }
    show('vGame');
    dots(you);
    $('gName').textContent = def.name;
    if (!mounted || mounted.n !== n) {
      unmount();
      mounted = { n, finished: false, inst: null, pending: true };
      const m = mounted, ov = $('howto');
      $('howtoIcon').innerHTML = Art.icon(def.icon, 72); $('howtoText').textContent = def.howto || def.instruction;
      ov.classList.remove('hide'); const bar = $('howtoBar'); bar.style.transition = 'none'; bar.style.width = '100%'; void bar.offsetWidth; bar.style.transition = `width ${HOWTO_MS}ms linear`; bar.style.width = '0%';
      setTimeout(() => {
        if (mounted !== m) return;
        ov.classList.add('hide'); m.pending = false;
        m.inst = window.Stages[n].mount($('gArea'), api(n));
        if (paused && m.inst && m.inst.pause) m.inst.pause();
      }, HOWTO_MS);
    }
  }

  function showLine(you) {
    show('vLine');
    const n = you.lit, def = stageDefs().find((s) => s.n === n);
    const line = (S.youLine || def.line);
    $('lineTitle').textContent = you.finished ? 'כָּל הַנֵּרוֹת דּוֹלְקִים!' : `נֵר ${n} נִדְלַק!`;
    $('lineText').textContent = line.text;
    const refTxt = [line.ref, line.status].filter(Boolean).join(' · ');
    $('lineRef').textContent = refTxt;
    $('lineNext').textContent = you.finished ? 'סִיּוּם' : 'הַמְשֵׁךְ';
    if (lastLitShown !== n) { lastLitShown = n; balloons(def, you.finished); ignite(n, you.color); }
  }
  // בלונים שמחברים את נקודות השיחה: הקשר למשחק, מה היה קודם, ומה בא אחר כך
  function balloons(def, fin) {
    const box = $('lineBalloons'); box.innerHTML = '';
    const items = [['', 'מה זה קשור למשחק?', def.context, 'ctx'], ['', 'מה היה קודם', def.before, 'bef'], ['', 'ומה אחר כך', def.after, 'aft']].filter((x) => x[2]);
    items.forEach(([ic, t, txt, cls], i) => {
      const b = document.createElement('div'); b.className = 'bal ' + cls; b.style.setProperty('--d', (i * 0.9) + 's');
      b.innerHTML = `<b></b><span></span>`; b.querySelector('b').textContent = t; b.querySelector('span').textContent = txt; box.appendChild(b);
    });
  }
  let lastLitShown = null, igniteT = [];
  // אנימציית הדלקה: חנוכיה עם הנרות הקודמים דולקים ← הנר החדש נדלק עם צליל וזוהר ← רק אז ההסבר מהשיחה
  function ignite(n, color) {
    igniteT.forEach(clearTimeout); igniteT = [];
    const v = $('vLine'), c = $('lineCandle');
    v.classList.add('pre');
    c.innerHTML = Art.menorahSVG(color);
    c.querySelectorAll('[data-c]').forEach((g) => { const k = Number(g.dataset.c); g.querySelector('.lit-wrap').classList.toggle('off', !(k < n)); });
    igniteT.push(setTimeout(() => {
      const g = c.querySelector(`[data-c="${n}"]`); if (!g) return;
      g.querySelector('.lit-wrap').classList.remove('off'); g.classList.add('newlit'); Sfx.candle(n);
    }, 800));
    igniteT.push(setTimeout(() => v.classList.remove('pre'), 2800));
  }
  $('lineNext').addEventListener('click', () => { Sfx.tap(); net.send({ t: 'next' }); });

  function showDone(you) {
    show('vDone');
    $('doneAv').innerHTML = Art.avatar(you);
    if (you.finished) {
      $('doneTitle').textContent = you.rank === 1 ? 'הִגַּעְתֶּם רִאשׁוֹנִים לָאוֹר!' : 'כָּל הַנֵּרוֹת דּוֹלְקִים!';
      $('doneMsg').textContent = `מָקוֹם ${you.rank} · זְמַן ${Net.fmt(you.finalMs)}`;
    } else { $('doneTitle').textContent = 'הַמִּשְׂחָק הִסְתַּיֵּם'; $('doneMsg').textContent = 'הַבִּיטוּ בַּמָּסָךְ הַגָּדוֹל'; }
    const h = content && content.hiddurim, box = $('vowBox');
    if (!h || !you.finished) { box.classList.add('hide'); return; }
    box.classList.remove('hide');
    $('vowPrompt').textContent = you.vow != null ? 'הַהִדּוּר שֶׁלָּכֶם (אֶפְשָׁר לְשַׁנּוֹת):' : h.prompt;
    const L = $('vowList'), sig = you.vow + '|' + h.items.length;
    if (L.dataset.sig === sig) return; L.dataset.sig = sig; L.innerHTML = '';
    h.items.forEach((t, i) => {
      const b = document.createElement('button'); b.textContent = t; if (you.vow === i) b.className = 'sel';
      b.onclick = () => { Sfx.good(); net.send({ t: 'vow', i }); };
      L.appendChild(b);
    });
  }

  $('cardGo').addEventListener('click', () => {
    Sfx.unlock(); Sfx.good();
    cardSeenStage = S.you.stage; render();
  });

  /* ---------- עריכת שם ותמונה ע"י המשפחה ---------- */
  let eIcon;
  function paintE() {
    const you = S && S.you; if (!you) return;
    $('ePrev').innerHTML = typeof eIcon === 'string' ? `<img src="/families/${eIcon}" alt="">` : Art.avatar(Object.assign({}, you, { icon: null }));
    $('eClear').classList.toggle('hide', typeof eIcon !== 'string');
  }
  $('wishBtn').addEventListener('click', () => { const t = $('wishIn').value.trim(); if (!t) return; net.send({ t: 'wish', text: t }); $('wishIn').value = ''; $('wishMsg').textContent = 'האיחול נשלח למסך הגדול! אפשר לשלוח עוד.'; });
  $('leaveBtn').addEventListener('click', () => { if (confirm('לצאת מהמשפחה הזו? אפשר יהיה לבחור משפחה אחרת מהרשימה.')) net.send({ t: 'leave' }); });
  $('editBtn').addEventListener('click', () => {
    const you = S && S.you; if (!you) return;
    eIcon = you.icon ? you.icon.replace('/families/', '') : null;
    $('eName').value = you.name; $('eNick').value = you.nick || ''; $('eErr').textContent = '';
    $('editOv').classList.remove('hide'); paintE();
  });
  $('eCancel').onclick = () => $('editOv').classList.add('hide');
  $('eClear').onclick = () => { eIcon = null; paintE(); };
  $('eFile').onchange = async () => {
    const file = $('eFile').files[0]; if (!file) return;
    try {
      const blob = await Cropper.crop(file);
      if (blob === undefined) throw new Error('bad');
      if (!blob) { $('eFile').value = ''; return; }
      $('eErr').textContent = 'מעלה…';
      const r = await fetch('/api/icon?token=' + encodeURIComponent(localStorage.getItem(TOKEN_KEY) || ''), { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      if (!r.ok) throw new Error(r.status);
      eIcon = (await r.json()).icon; $('eErr').textContent = ''; paintE();
    } catch (_) { $('eErr').textContent = 'העלאת התמונה נכשלה'; }
    $('eFile').value = '';
  };
  $('eSave').onclick = () => {
    const name = $('eName').value.trim(); if (!name) { $('eErr').textContent = 'חסר שם'; return; }
    net.send({ t: 'editMe', name, nick: $('eNick').value.trim(), icon: eIcon === undefined ? null : eIcon }); $('editOv').classList.add('hide'); Sfx.good();
  };

  /* ---------- חיבור ---------- */
  net = Net.connect({
    role: 'play',
    getToken: () => localStorage.getItem(TOKEN_KEY),
    onState(s) {
      const prevLit = S && S.you ? S.you.lit : null;
      S = s; Art.setLogoText(s.clan);
      if (s.you && prevLit != null && s.you.lit < prevLit) cardSeenStage = null; // ניקוד תוקן
      render();
    },
    onMsg(m) {
      if (m.t === 'hi' && m.token) localStorage.setItem(TOKEN_KEY, m.token);
      if (m.t === 'badToken' || m.t === 'kicked') { localStorage.removeItem(TOKEN_KEY); cardSeenStage = null; if (m.t === 'kicked') { S = Object.assign({}, S, { you: null }); render(); } }
      if (m.t === 'err' && (m.code === 'wishLimit' || m.code === 'notNow')) { $('wishMsg').textContent = m.code === 'wishLimit' ? 'אפשר לשלוח עד 6 איחולים לכל משפחה.' : 'כבר אי אפשר לשלוח איחולים.'; $('wishMsg2').textContent = $('wishMsg').textContent; }
      else if (m.t === 'err') { const e = $('joinErr'); e.classList.remove('hide'); e.textContent = { taken: 'הצבע או הדמות כבר נבחרו. בוחרים אחרים.', full: 'כל 10 המשפחות כבר הצטרפו.', invalid: 'חסר שם, צבע או דמות.', presetOnly: 'המשפחות הוגדרו מראש. בוחרים את המשפחה מהרשימה.', notClaimable: 'המשפחה הזאת עדיין מחוברת.' }[m.code] || 'שגיאה'; setTimeout(() => e.classList.add('hide'), 3500); }
      if (m.t === 'reset') { cardSeenStage = null; lastLitShown = null; }
      if (m.t === 'gift') {
        const g = $('giftToast');
        g.textContent = m.kind === 'flame' ? `${m.from} העבירו לכם להבה! הרווחתם 15 שניות` : m.kind === 'hint' ? `${m.from} שלחו לכם רמז` : `${m.from} שלחו לכם טיפה! הרווחתם 10 שניות`;
        g.classList.remove('hide'); Sfx.bonus(); clearTimeout(g._t); g._t = setTimeout(() => g.classList.add('hide'), 5000);
      }
      if (m.t === 'hint' && mounted && mounted.inst && mounted.inst.hint) { Sfx.bonus(); mounted.inst.hint(); }
    },
    onStatus(on) { $('conn').classList.toggle('hide', on); },
  });
  fetch('/api/content').then((r) => r.json()).then((c) => { content = c; document.querySelectorAll('.srcNote').forEach((e) => { e.textContent = 'הַשּׁוּרוֹת מִבֻּסָּסוֹת עַל ' + c.source.title; }); render(); });
  // מונע גלילה/זום בלתי רצויים בזמן משחק
  document.addEventListener('touchmove', (e) => { if (view === 'vGame') e.preventDefault(); }, { passive: false });
  window.__play = { get state() { return S; }, get view() { return view; }, drop() { net.drop(); } };
})();
