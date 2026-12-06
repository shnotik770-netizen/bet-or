/* שלב 7 – טיפה לחבר. בוחרים משפחה אחרת ושולחים לה טיפה (10 שניות מתנה או רמז). ההמתנה 20 שניות. */
(function () {
  const WAIT = 20;
  Kit.css('s7css', `
.s7-ring { position:relative; width:170px; height:170px; } .s7-ring svg { width:100%; height:100%; transform:rotate(-90deg); }
.s7-num { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:3.4rem; font-weight:900; color:#ffd86b; }
.s7-t { font-size:1.35rem; font-weight:800; }
.s7-kind { display:flex; gap:10px; width:100%; } .s7-kind .btn { flex:1; font-size:1.1rem; padding:.4em .5em; min-height:74px; }
`);
  window.Stages = window.Stages || {};
  window.Stages[7] = {
    mount(root, api) {
      root.innerHTML = `<div class="kit"><div class="kit-center"></div></div>`;
      const box = root.querySelector('.kit-center');
      let dead = false, paused = false, left = WAIT, tmr = 0, target = null, hintT = 0;
      const cands = () => api.others.filter((o) => !o.finished && o.stage > 0);
      function pick() {
        const list = cands();
        if (!list.length) { box.innerHTML = '<div class="s7-t">אֵין עַכְשָׁיו לְמִי לִשְׁלֹחַ טִפָּה.<br>הַטִּפָּה נִשְׁמֶרֶת אֶצְלֵנוּ…</div>'; return wait(6); }
        box.innerHTML = '<div class="s7-t">לְמִי שׁוֹלְחִים טִפָּה?</div><div class="s-expl">שׁוֹלְחִים מַתָּנָה לְמִשְׁפָּחָה אַחֶרֶת כְּדֵי לַעֲזֹר לָהּ. הַשְּׁלִיחָה לוֹקַחַת 20 שְׁנִיּוֹת שֶׁל הַמְתָּנָה</div><div class="kit-list"></div>';
        const L = box.querySelector('.kit-list');
        list.forEach((o) => {
          const b = document.createElement('button'); b.dataset.id = o.id;
          b.innerHTML = `<span class="mini">${Art.avatar(o)}</span><span><span class="nm"></span><small>נֵר ${Math.min(8, o.lit + 1)}</small></span>`;
          b.querySelector('.nm').textContent = o.name + (o.nick ? ' · ' + o.nick : '');
          b.onclick = () => { target = o; kind(); };
          L.appendChild(b);
        });
      }
      function kind() {
        box.innerHTML = `<div class="s7-t"></div><div class="s-expl">בּוֹנוּס: הַמִּשְׁפָּחָה מְקַבֶּלֶת 10 שְׁנִיּוֹת פָּחוֹת בַּזְּמַן הַסּוֹפִי.<br>רֶמֶז: הִיא מְקַבֶּלֶת רֶמֶז בַּשָּׁלָב שֶׁלָּהּ.</div><div class="s7-kind"><button class="btn" data-k="time">⏱ 10 שְׁנִיּוֹת<br>מַתָּנָה</button><button class="btn alt" data-k="hint">💡 רֶמֶז<br>לַשָּׁלָב</button></div>`;
        box.querySelector('.s7-t').textContent = `מָה שׁוֹלְחִים ל${target.name}?`;
        box.querySelectorAll('button').forEach((b) => { b.onclick = () => { api.send({ t: 'gift', to: target.id, kind: b.dataset.k }); api.sfx.bonus(); wait(WAIT); }; });
      }
      function wait(sec) {
        left = sec;
        const C = 2 * Math.PI * 70;
        box.innerHTML = `<div class="s7-t">הַטִּפָּה בַּדֶּרֶךְ…</div><div class="s7-ring"><svg viewBox="0 0 170 170"><circle cx="85" cy="85" r="70" fill="none" stroke="#ffffff22" stroke-width="14"/><circle id="s7c" cx="85" cy="85" r="70" fill="none" stroke="#ffd86b" stroke-width="14" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg><div class="s7-num" id="s7n">${sec}</div></div><div class="s7-t" id="s7w"></div>`;
        if (target) box.querySelector('#s7w').textContent = `אֶל ${target.name}`;
        const c = box.querySelector('#s7c'), nEl = box.querySelector('#s7n');
        const tick = () => {
          if (dead) return;
          if (!paused) left -= 0.25;
          nEl.textContent = Math.max(0, Math.ceil(left)); c.style.strokeDashoffset = C * (1 - Math.max(0, left) / sec);
          if (left <= 0) { api.sfx.bonus(); return void api.done(); }
          tmr = setTimeout(tick, 250);
        };
        tick();
      }
      pick();
      return { pause() { paused = true; }, resume() { paused = false; }, hint() { Kit.pop(box, 'בּוֹחֲרִים מִשְׁפָּחָה וְשׁוֹלְחִים', 20); }, destroy() { dead = true; clearTimeout(tmr); clearTimeout(hintT); } };
    },
  };
})();
