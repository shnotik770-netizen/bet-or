/* שלב 6 – שמונה כדים. רואים את החותם, מערבבים, ובוחרים את הכד החתום. שלושה סבבים. הרמזים מטעים. */
(function () {
  const ROUNDS = [{ swaps: 3, ms: 620 }, { swaps: 5, ms: 520 }, { swaps: 7, ms: 440 }];
  const PENALTY = 2;
  Kit.css('s6css', `
.s6-box { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; }
.s6-row { position:relative; width:94%; height:140px; direction:ltr; }
.s6-jar { position:absolute; top:0; width:11.5%; height:140px; margin-left:-5.75%; transition:left var(--sw,.45s) cubic-bezier(.5,0,.3,1); border:0; background:none; padding:0; }
.s6-jar svg { width:100%; height:100%; } .s6-jar .seal { display:none; } .s6-jar.show .seal { display:block; }
.s6-jar:disabled { opacity:1; } .s6-jar.pick { filter:brightness(1.4); } .s6-jar.wrong { animation:s6w .4s; } @keyframes s6w { 30%{transform:translateY(-14px)} 60%{transform:translateY(4px)} }
.s6-say { min-height:3.2em; font-weight:800; font-size:1.2rem; text-align:center; padding:0 14px; direction:rtl; }
.s6-slow { min-height:60px; font-size:1.25rem; padding:.3em 1.2em; } .s6-slow.hide { display:none; }
.s6-r { font-weight:900; color:#ffd86b; }
`);
  const JAR = (i) => `<svg viewBox="0 0 40 60"><path d="M10 8 h20 v6 q8 6 6 28 q-1 12 -16 12 q-15 0 -16 -12 q-2 -22 6 -28z" fill="#c98a45" stroke="#7a4f1f" stroke-width="2"/><rect x="12" y="4" width="16" height="8" rx="2" fill="#8a5a28"/><g class="seal"><circle cx="20" cy="34" r="9" fill="#e5533d" stroke="#fff3d8" stroke-width="2"/><path d="M20 28 l2 4 4 .5 -3 3 .8 4 -3.8 -2 -3.8 2 .8 -4 -3 -3 4 -.5z" fill="#ffe27a"/></g></svg>`;
  window.Stages = window.Stages || {};
  window.Stages[6] = {
    mount(root, api) {
      root.innerHTML = `<div class="s6-box"><div class="s6-r" id="s6r"></div><div class="s6-row"></div><div class="s6-say" id="s6s"></div><button class="btn alt s6-slow hide" id="s6slow">🐢 לְהַאֵט</button></div>`;
      const row = root.querySelector('.s6-row'), say = root.querySelector('#s6s'), rl = root.querySelector('#s6r');
      const jars = []; // jars[k] הכד הפיזי k
      let order = [], seal = 3, round = 0, phase = 'idle', dead = false, paused = false, timers = [], fails = 0, slow = false;
      const slowBtn = root.querySelector('#s6slow');
      slowBtn.onclick = () => { slow = true; slowBtn.classList.add('hide'); api.sfx.tap(); if (phase === 'pick') { phase = 'idle'; play(); } };
      const xOf = (slot) => (slot + 0.5) / 8 * 100;
      const later = (fn, ms) => new Promise((res) => { const t = setTimeout(() => { if (!dead) { fn && fn(); res(); } }, ms); timers.push(t); });
      const waitUnpaused = async () => { while (paused && !dead) await later(null, 150); };
      for (let k = 0; k < 8; k++) {
        const b = document.createElement('button'); b.className = 's6-jar'; b.dataset.k = k; b.innerHTML = JAR(k); b.disabled = true;
        b.addEventListener('click', () => choose(k)); row.appendChild(b); jars.push(b);
      }
      const layout = () => jars.forEach((b, k) => { b.style.left = xOf(order[k]) + '%'; b.dataset.slot = order[k]; });
      async function play() {
        const base = ROUNDS[round]; const R = slow ? { swaps: Math.max(2, Math.round(base.swaps * 0.6)), ms: Math.round(base.ms * 1.8) } : base; phase = 'show';
        rl.textContent = `סִבּוּב ${round + 1} מִתּוֹךְ 3`;
        order = [0, 1, 2, 3, 4, 5, 6, 7]; layout(); jars.forEach((b) => { b.classList.remove('pick', 'wrong', 'show'); b.disabled = true; });
        seal = Math.floor(Math.random() * 8); jars[seal].classList.add('show'); window.__s6seal = seal;
        say.textContent = 'זוֹכְרִים אֶת הַכַּד הֶחָתוּם!'; await later(null, slow ? 3000 : 1700);
        jars[seal].classList.remove('show'); phase = 'shuffle'; await waitUnpaused();
        for (let s = 0; s < R.swaps; s++) {
          await waitUnpaused();
          const a = Math.floor(Math.random() * 8); let b = Math.floor(Math.random() * 8); if (b === a) b = (a + 3) % 8;
          const t = order[a]; order[a] = order[b]; order[b] = t;
          row.style.setProperty('--sw', R.ms / 1000 + 's'); jars.forEach((j) => j.style.setProperty('--sw', R.ms / 1000 + 's')); layout();
          if (s === Math.floor(R.swaps / 2)) { const fake = (order[seal] + 2 + Math.floor(Math.random() * 5)) % 8; say.textContent = `רֶמֶז: הַחוֹתָם בַּמָּקוֹם ${8 - fake}! (אוּלַי מַטְעֶה 😉)`; }
          await later(null, R.ms + 60);
        }
        say.textContent = 'אֵיפֹה הַכַּד הֶחָתוּם?'; phase = 'pick'; jars.forEach((b) => { b.disabled = false; });
      }
      async function choose(k) {
        if (phase !== 'pick' || paused) return; phase = 'check';
        if (k === seal) {
          jars[k].classList.add('show', 'pick'); api.sfx.bonus(); jars.forEach((b) => { b.disabled = true; });
          round++; slowBtn.classList.add('hide');
          if (round >= ROUNDS.length) { say.textContent = 'מָצָאתֶם אֶת כָּל הַחוֹתָמוֹת!'; await later(null, 1400); api.done(); }
          else { say.textContent = 'נָכוֹן! עוֹד סִבּוּב'; await later(null, 1300); play(); }
        } else {
          jars[k].classList.add('wrong'); jars[seal].classList.add('show'); api.sfx.wrong(); say.textContent = 'לֹא הַכַּד הַזֶּה…';
          fails++; if (fails >= 2 && !slow) slowBtn.classList.remove('hide'); if (fails >= 4) slow = true;
          await later(null, 900); await api.penalty(PENALTY); if (!dead) play();
        }
      }
      play();
      return {
        pause() { paused = true; }, resume() { paused = false; },
        hint() { if (phase === 'pick') { say.textContent = 'רֶמֶז: הַחוֹתָם לֹא בִּקְצֵה הַשּׁוּרָה'; } },
        destroy() { dead = true; timers.forEach(clearTimeout); delete window.__s6seal; },
      };
    },
  };
})();
