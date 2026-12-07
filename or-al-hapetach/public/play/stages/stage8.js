/* שלב 8 – אל הפתח מבחוץ. מדליקים להבה בתזמון מדויק, ואז מעבירים אותה למשפחה שעוד לא הגיעה לנר 8. */
(function () {
  const HITS = 3;
  Kit.css('s8css', `
.s8-track { position:relative; width:92%; height:76px; border-radius:38px; background:#ffffff1c; overflow:hidden; direction:ltr; }
.s8-zone { position:absolute; top:0; bottom:0; background:#ff9a2e77; box-shadow:inset 0 0 0 3px #ff9a2e; border-radius:30px; }
.s8-cur { position:absolute; top:6px; bottom:6px; width:10px; margin-left:-5px; background:#fff; border-radius:5px; box-shadow:0 0 12px #fff; }
.s8-big { font-size:1.4rem; font-weight:900; }
.s8-fl { display:flex; gap:10px; direction:ltr; } .s8-fl svg { width:70px; height:90px; opacity:.25; } .s8-fl svg.on { opacity:1; }
`);
  window.Stages = window.Stages || {};
  window.Stages[8] = {
    mount(root, api) {
      root.innerHTML = `<div class="kit"><div class="kit-center"><div class="s8-big" id="s8t">מַדְלִיקִים אֶת הַלֶּהָבָה</div><div class="s-expl">מַצְלִיחִים 3 הַדְלָקוֹת בַּתִּזְמוּן, וְאָז מַעֲבִירִים אֶת הַלֶּהָבָה לְמִשְׁפָּחָה שֶׁעוֹד לֹא הִגִּיעָה לַנֵּר הַשְּׁמִינִי. הִיא תְּקַבֵּל 15 שְׁנִיּוֹת בּוֹנוּס</div><div class="s8-fl">${[0, 1, 2].map(() => `<svg viewBox="-30 -50 60 100">${Art.flameSVG(0, 0, 1)}</svg>`).join('')}</div><div class="s8-track"><div class="s8-zone"></div><div class="s8-cur"></div></div><button class="btn" id="s8b" style="min-height:90px;font-size:1.7rem;width:92%">🔥 עַכְשָׁיו!</button></div></div>`;
      const box = root.querySelector('.kit-center'), track = root.querySelector('.s8-track'), zone = root.querySelector('.s8-zone'), cur = root.querySelector('.s8-cur'), t = root.querySelector('#s8t');
      const fl = [...root.querySelectorAll('.s8-fl svg')];
      let n = 0, pos = 0, dir = 1, speed = 0.5, zc = 0.5, zw = 0.24, dead = false, stage = 'hit', hintT = 0;
      const place = () => { zc = 0.15 + Math.random() * 0.7; zone.style.left = (zc - zw / 2) * 100 + '%'; zone.style.width = zw * 100 + '%'; track.dataset.zone = zc.toFixed(3); track.dataset.w = zw; };
      const loop = Kit.loop((dt) => {
        if (stage !== 'hit') return;
        pos += dir * speed * dt; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; }
        cur.style.left = pos * 100 + '%'; track.dataset.pos = pos.toFixed(3);
      });
      function pass() {
        stage = 'pass'; loop.stop();
        const list = api.others.filter((o) => !o.finished && o.lit < 7);
        if (!list.length) { t.textContent = 'כֻּלָּם כְּבָר קָרוֹבִים לַפֶּתַח!'; box.querySelectorAll('.s8-track,#s8b').forEach((e) => e.remove()); api.sfx.bonus(); return void setTimeout(() => !dead && api.done(), 1500); }
        box.innerHTML = '<div class="s8-big">לְמִי מַעֲבִירִים אֶת הַלֶּהָבָה?</div><div class="s-expl">הַמִּשְׁפָּחָה שֶׁתִּבָּחֵר תְּקַבֵּל 15 שְׁנִיּוֹת פָּחוֹת בַּזְּמַן הַסּוֹפִי</div><div class="kit-list"></div>';
        const L = box.querySelector('.kit-list');
        list.forEach((o) => {
          const b = document.createElement('button'); b.dataset.id = o.id;
          b.innerHTML = `<span class="mini">${Art.avatar(o)}</span><span><span class="nm"></span><small>עוֹד לֹא הִגִּיעוּ לַנֵּר הַשְּׁמִינִי · נֵר ${o.lit + 1}</small></span>`;
          b.querySelector('.nm').textContent = o.name + (o.nick ? ' · ' + o.nick : '');
          b.onclick = () => { api.send({ t: 'flame', to: o.id }); api.sfx.fanfare ? api.sfx.fanfare() : api.sfx.bonus(); box.innerHTML = `<div class="s8-big">הַלֶּהָבָה עָבְרָה אֶל ${o.name.replace(/[<>&]/g, '')}!</div>`; setTimeout(() => !dead && api.done(), 1800); };
          L.appendChild(b);
        });
      }
      root.querySelector('#s8b').addEventListener('click', () => {
        if (stage !== 'hit') return;
        if (Math.abs(pos - zc) <= zw / 2 + 0.02) {
          fl[n].classList.add('on'); n++; api.sfx.land(); api.stat('flame'); speed += 0.05; zw = Math.max(0.17, zw - 0.015);
          if (n >= HITS) { api.sfx.bonus(); t.textContent = 'הַלֶּהָבָה בּוֹעֶרֶת!'; stage = 'wait'; setTimeout(() => !dead && pass(), 900); } else place();
        } else { api.sfx.wrong(); try { navigator.vibrate && navigator.vibrate(80); } catch (_) {} t.textContent = 'כִּמְעַט… עוֹד פַּעַם'; }
      });
      place();
      return {
        pause() { loop.pause(); }, resume() { loop.resume(); },
        hint() { zone.style.background = '#ff9a2ecc'; clearTimeout(hintT); hintT = setTimeout(() => { zone.style.background = ''; }, 5000); },
        destroy() { dead = true; loop.stop(); clearTimeout(hintT); },
      };
    },
  };
})();
