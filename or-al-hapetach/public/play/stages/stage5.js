/* שלב 5 – הנר שלא נגמר. מקישים כשהסמן בתוך האזור הזהוב; שמונה פגיעות ממלאות שמן ל-8 ימים. */
(function () {
  const NEED = 8;
  Kit.css('s5css', `
.s5-track { position:relative; height:70px; margin:0 18px; border-radius:35px; background:#ffffff1c; overflow:hidden; direction:ltr; }
.s5-zone { position:absolute; top:0; bottom:0; background:#ffd86b66; box-shadow:inset 0 0 0 3px #ffd86b; border-radius:30px; }
.s5-cur { position:absolute; top:6px; bottom:6px; width:10px; margin-left:-5px; background:#fff; border-radius:5px; box-shadow:0 0 12px #fff; }
.s5-days { display:flex; gap:6px; padding:0 18px; direction:ltr; } .s5-days i { flex:1; height:34px; border-radius:10px; background:#ffffff1c; transition:background .2s, box-shadow .2s; } .s5-days i.on { background:linear-gradient(#ffe27a,#f9b12a); box-shadow:0 0 12px #f9b12a99; }
.s5-main { flex:1; min-height:0; display:flex; flex-direction:column; justify-content:space-around; align-items:stretch; padding:8px 0; text-align:center; direction:rtl; }
.s5-flame { display:flex; justify-content:center; }
.s5-btn { margin:0 18px max(14px, env(safe-area-inset-bottom)); font-size:1.8rem; min-height:92px; }
`);
  window.Stages = window.Stages || {};
  window.Stages[5] = {
    mount(root, api) {
      root.innerHTML = `<div class="kit"><div class="s5-main"><div class="s5-flame"></div><div class="s5-days">${'<i></i>'.repeat(NEED)}</div><div class="s5-track"><div class="s5-zone"></div><div class="s5-cur"></div></div><div class="msg" id="s5m" style="font-weight:800;min-height:1.6em"></div></div><button class="btn s5-btn">🕯 הַדְלֵקוּ!</button></div>`;
      const track = root.querySelector('.s5-track'), zone = root.querySelector('.s5-zone'), cur = root.querySelector('.s5-cur'), days = [...root.querySelectorAll('.s5-days i')], msg = root.querySelector('#s5m'), flameBox = root.querySelector('.s5-flame');
      let n = 0, pos = 0, dir = 1, speed = 0.42, zc = 0.5, zw = 0.28, dead = false, finished = false, hintT = 0;
      const paintFlame = () => { flameBox.innerHTML = `<svg viewBox="-30 -50 60 100" width="${60 + n * 8}" height="${100 + n * 12}"><rect x="-9" y="0" width="18" height="46" rx="4" fill="#fffaf0" stroke="#d9c9a3" stroke-width="2"/>${Art.flameSVG(0, -2, 0.6 + n * 0.12)}</svg>`; };
      const place = () => { zc = 0.15 + Math.random() * 0.7; zone.style.left = (zc - zw / 2) * 100 + '%'; zone.style.width = zw * 100 + '%'; track.dataset.zone = zc.toFixed(3); track.dataset.w = zw; };
      const tune = () => { speed = Math.min(0.66, 0.42 + n * 0.03); zw = Math.max(0.18, 0.28 - n * 0.012); }; // הקושי תלוי במספר הנרות הנוכחי: פחתו נרות, חוזר להאט
      const paint = () => { days.forEach((d, i) => d.classList.toggle('on', i < n)); paintFlame(); };
      const loop = Kit.loop((dt) => {
        if (finished) return;
        pos += dir * speed * dt; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; }
        cur.style.left = pos * 100 + '%'; track.dataset.pos = pos.toFixed(3);
      });
      root.querySelector('.s5-btn').addEventListener('click', () => {
        if (finished) return;
        if (Math.abs(pos - zc) <= zw / 2 + 0.02) {
          n++; api.sfx.land(); api.stat('flame'); msg.textContent = `יוֹם ${n}!`; tune(); place(); paint();
          if (n >= NEED) { finished = true; api.sfx.bonus(); msg.textContent = 'הַשֶּׁמֶן הִסְפִּיק לִשְׁמוֹנָה יָמִים!'; setTimeout(() => !dead && api.done(), 1400); }
        } else { if (n > 0) n--; tune(); place(); api.sfx.wrong(); msg.textContent = 'הַשֶּׁמֶן נִשְׁפַּךְ… אֶחָד פָּחוֹת'; try { navigator.vibrate && navigator.vibrate(80); } catch (_) {} paint(); }
      });
      place(); paint();
      return {
        pause() { loop.pause(); }, resume() { loop.resume(); },
        hint() { zone.style.background = '#ffd86bcc'; clearTimeout(hintT); hintT = setTimeout(() => { zone.style.background = ''; }, 5000); },
        destroy() { dead = true; loop.stop(); clearTimeout(hintT); },
      };
    },
  };
})();
