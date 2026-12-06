/* שלב 1 – מגדלי המצוות. בסגנון טטריס: לבנה נופלת, גוררים אותה למגדל הנכון.
   כל מגדל נעצר אחרי 2 קומות, ורק במגדל נר חנוכה אפשר קומה שלישית. */
(function () {
  const TOWERS = [
    { id: 'tzitzit', name: 'צִיצִית', cap: 2, color: '#4f78d8' },
    { id: 'sukkah', name: 'סֻכָּה', cap: 2, color: '#58a84a' },
    { id: 'matzah', name: 'מַצָּה', cap: 2, color: '#d19a3e' },
    { id: 'megillah', name: 'מְגִלָּה', cap: 2, color: '#8a63d8' },
    { id: 'chanukah', name: 'נֵר חֲנֻכָּה', cap: 3, color: '#f0a419' },
  ];
  const WRONG_PENALTY_SEC = 3;
  const FALL = 62, FAST = 1000; // פיקסלים לשנייה

  function injectCss() {
    if (document.getElementById('s1css')) return;
    const st = document.createElement('style'); st.id = 's1css';
    st.textContent = `
.s1 { position:absolute; inset:0; display:flex; flex-direction:column; }
.s1-field { position:relative; flex:1; min-height:0; touch-action:none; direction:ltr; overflow:hidden; }
.s1-col { position:absolute; top:0; bottom:0; }
.s1-col::before { content:''; position:absolute; inset:0 5px 64px; border-radius:14px; background:linear-gradient(#ffffff08,#ffffff14); box-shadow: inset 0 0 0 2px #ffffff14; }
.s1-col.hint::before { box-shadow: inset 0 0 0 4px #ffd86b, 0 0 24px #ffd86b; animation: s1h .6s infinite alternate; }
@keyframes s1h { to { background:#ffd86b44; } }
.s1-lab { position:absolute; left:0; right:0; bottom:0; height:62px; display:flex; flex-direction:column; align-items:center; justify-content:center; font-size:.82rem; font-weight:800; line-height:1.05; text-align:center; direction:rtl; gap:2px; }
.s1-lab::before { content:''; position:absolute; left:6px; right:6px; top:0; height:6px; border-radius:3px; background:var(--tc); }
.s1-brick { position:absolute; border-radius:10px; display:flex; align-items:center; justify-content:center; background:linear-gradient(color-mix(in srgb,var(--tc) 85%,#fff),var(--tc)); box-shadow: inset 0 -4px 0 #0003, 0 3px 6px #0005; }
.s1-fall { z-index:5; transition:left .11s ease-out; will-change:transform; }
.s1-fall.bad { animation:s1shake .35s; background:#e5533d; }
@keyframes s1shake { 20%{margin-left:-8px} 40%{margin-left:8px} 60%{margin-left:-6px} 80%{margin-left:6px} }
.s1-ghost { position:absolute; border-radius:10px; border:3px dashed #ffd86b; animation:s1h .7s infinite alternate; }
.s1-roof { position:absolute; height:0; border-left:solid transparent; border-right:solid transparent; border-bottom:solid var(--tc); }
.s1-badge { position:absolute; font-size:.75rem; font-weight:900; background:#fff3d8; color:#2a1b3d; border-radius:999px; padding:1px 8px; direction:rtl; white-space:nowrap; }
.s1-ctrl { flex:none; height:100px; display:flex; gap:10px; padding:8px 12px max(10px, env(safe-area-inset-bottom)); direction:ltr; }
.s1-ctrl .btn { flex:1; font-size:2rem; padding:0; min-height:0; height:100%; }
.s1-ctrl .btn.drop { flex:1.6; font-size:1.4rem; }
.s1-pop { position:absolute; left:0; right:0; text-align:center; font-weight:900; font-size:1.7rem; color:#ffd86b; text-shadow:0 2px 8px #000a; pointer-events:none; direction:rtl; animation:s1pop 1.4s ease-out forwards; z-index:9; }
@keyframes s1pop { from{transform:translateY(0);opacity:1} to{transform:translateY(-70px);opacity:0} }
.s1-fall.go { opacity:.0; }
`;
    document.head.appendChild(st);
  }

  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  window.Stages = window.Stages || {};
  window.Stages[1] = {
    mount(root, api) {
      injectCss();
      root.innerHTML = `<div class="s1"><div class="s1-field"></div><div class="s1-ctrl"><button class="btn alt" data-a="L" aria-label="שמאלה">◀</button><button class="btn drop" data-a="D">⬇ הוֹרִידוּ</button><button class="btn alt" data-a="R" aria-label="ימינה">▶</button></div></div>`;
      const field = root.querySelector('.s1-field');
      let W = 0, H = 0, colW = 0, floorH = 0, baseY = 0;
      const floors = TOWERS.map(() => 0);
      let queue = shuffle([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4]);
      let serial = 0, cur = null, raf = 0, last = 0, blocked = false, paused = false, dead = false, wrongRow = 0, ghostEl = null, hintT = 0;
      const colEls = [];

      // עמודה i מופיעה מימין לשמאל, כדי שהמגדל הראשון יהיה בצד ימין
      const colX = (i) => W - (i + 1) * colW;
      function layout() {
        W = field.clientWidth; H = field.clientHeight; colW = W / TOWERS.length;
        floorH = Math.min(58, Math.floor((H - 64 - 110) / 3.4));
        baseY = H - 62 - 4;
      }
      function build() {
        layout();
        TOWERS.forEach((t, i) => {
          const c = document.createElement('div'); c.className = 's1-col'; c.dataset.type = t.id; c.dataset.i = i;
          c.style.cssText = `left:${colX(i)}px;width:${colW}px;--tc:${t.color}`;
          c.innerHTML = `<div class="s1-lab">${Art.icon(t.id, 32)}<span>${t.name}</span></div>`;
          field.appendChild(c); colEls.push(c);
        });
      }
      const brickEl = (type) => {
        const b = document.createElement('div'); b.className = 's1-brick'; b.dataset.type = TOWERS[type].id;
        b.style.cssText = `width:${colW - 12}px;height:${floorH - 4}px;--tc:${TOWERS[type].color}`;
        b.innerHTML = Art.icon(TOWERS[type].id, Math.round(floorH * 0.66));
        return b;
      };
      const slotY = (floor) => baseY - (floor + 1) * floorH + 2; // top של קומה
      const pop = (txt, y) => { const p = document.createElement('div'); p.className = 's1-pop'; p.textContent = txt; p.style.top = y + 'px'; field.appendChild(p); setTimeout(() => p.remove(), 1500); };

      function spawn() {
        if (!queue.length) return finish();
        const type = queue.shift();
        const el = brickEl(type); el.classList.add('s1-fall');
        el.dataset.type = TOWERS[type].id; el.dataset.n = ++serial;
        const col = Math.floor(Math.random() * TOWERS.length);
        cur = { type, col, y: -floorH, fast: false, el };
        el.style.left = colX(col) + 6 + 'px';
        el.style.transform = `translateY(${cur.y}px)`;
        field.appendChild(el);
      }
      function setCol(c) {
        if (!cur || blocked) return;
        c = Math.max(0, Math.min(TOWERS.length - 1, c));
        if (c !== cur.col) { cur.col = c; cur.el.style.left = colX(c) + 6 + 'px'; api.sfx.move(); }
      }
      const colAt = (clientX) => { const r = field.getBoundingClientRect(); return Math.floor((r.right - clientX) / colW); };

      function place(type) {
        const f = floors[type]; floors[type]++;
        const b = brickEl(type); b.style.left = colX(type) + 6 + 'px'; b.style.top = slotY(f) + 'px';
        field.appendChild(b);
        const t = TOWERS[type];
        if (ghostEl && type === 4) { ghostEl.remove(); ghostEl = null; }
        if (floors[type] === t.cap) {
          if (t.cap === 2) { // גג: המגדל נעצר
            const r = document.createElement('div'); r.className = 's1-roof'; r.style.cssText = `--tc:${t.color};left:${colX(type) + 4}px;top:${slotY(1) - 22}px;border-left-width:${colW / 2 - 4}px;border-right-width:${colW / 2 - 4}px;border-bottom-width:22px`;
            field.appendChild(r);
            const s = document.createElement('div'); s.className = 's1-badge'; s.textContent = 'נעצר ✓'; s.style.cssText = `left:${colX(type) + colW / 2 - 28}px;top:${slotY(1) - 46}px`; field.appendChild(s);
          } else { // חנוכה: קומה שלישית
            const s = document.createElement('div'); s.className = 's1-badge'; s.textContent = '★'; s.style.cssText = `left:${colX(type) + colW / 2 - 10}px;top:${slotY(2) - 50}px`; field.appendChild(s);
            const fl = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fl.setAttribute('viewBox', '-20 -40 40 50'); fl.style.cssText = `position:absolute;left:${colX(type) + colW / 2 - 18}px;top:${slotY(2) - 44}px;width:36px;height:46px`;
            fl.innerHTML = Art.flameSVG(0, 6, 0.9); field.appendChild(fl);
            pop('קוֹמָה שְׁלִישִׁית!', slotY(2) - 70); api.sfx.bonus();
          }
        } else if (type === 4 && floors[type] === 2) { // רק לנר חנוכה יש עוד קומה
          ghostEl = document.createElement('div'); ghostEl.className = 's1-ghost';
          ghostEl.style.cssText = `left:${colX(4) + 6}px;top:${slotY(2)}px;width:${colW - 12}px;height:${floorH - 4}px`;
          field.appendChild(ghostEl);
        }
      }

      async function land() {
        const c = cur; cur = null; blocked = true;
        if (c.col === c.type) {
          c.el.remove(); place(c.type); api.sfx.land(); wrongRow = 0;
          setTimeout(() => { blocked = false; if (!dead) spawn(); }, 350);
        } else {
          c.el.classList.add('bad'); api.sfx.wrong(); try { navigator.vibrate && navigator.vibrate(120); } catch (_) {}
          pop(api.content.stage1.wrong, slotY(floors[c.col]) - 30);
          wrongRow++;
          await new Promise((r) => setTimeout(r, 450));
          c.el.remove();
          if (dead) return;
          await api.penalty(WRONG_PENALTY_SEC);
          if (dead) return;
          if (wrongRow >= 3) hint();
          queue.unshift(c.type); blocked = false; spawn();
        }
      }

      function hint() {
        const t = cur ? cur.type : (queue[0] != null ? queue[0] : 0);
        colEls.forEach((e, i) => e.classList.toggle('hint', i === t));
        clearTimeout(hintT); hintT = setTimeout(() => colEls.forEach((e) => e.classList.remove('hint')), 7000);
      }

      function finish() {
        blocked = true; api.sfx.bonus();
        pop('כָּל הַמִּגְדָּלִים מְלֵאִים!', H * 0.25);
        setTimeout(() => { if (!dead) api.done(); }, 1500);
      }

      function frame(ts) {
        if (dead) return;
        const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
        if (cur && !blocked && !paused) {
          cur.y += (cur.fast ? FAST : FALL) * dt;
          const target = slotY(floors[cur.col]);
          if (cur.y >= target) { cur.y = target; cur.el.style.transform = `translateY(${cur.y}px)`; land(); }
          else cur.el.style.transform = `translateY(${cur.y}px)`;
        }
        raf = requestAnimationFrame(frame);
      }

      /* קלט */
      let dragging = false;
      field.addEventListener('pointerdown', (e) => { dragging = true; field.setPointerCapture(e.pointerId); setCol(colAt(e.clientX)); });
      field.addEventListener('pointermove', (e) => { if (dragging) setCol(colAt(e.clientX)); });
      const up = () => { dragging = false; };
      field.addEventListener('pointerup', up); field.addEventListener('pointercancel', up);
      root.querySelector('.s1-ctrl').addEventListener('click', (e) => {
        const a = e.target.closest('button'); if (!a || !cur || blocked) return;
        // רק כפתורי כיוון ל"ימינה/שמאלה" – חזותית
        if (a.dataset.a === 'L') setCol(cur.col + 1);       // שמאלה = עמודה גבוהה יותר (ימין→שמאל)
        else if (a.dataset.a === 'R') setCol(cur.col - 1);
        else if (a.dataset.a === 'D') { cur.fast = true; api.sfx.tap(); }
      });

      build(); spawn(); raf = requestAnimationFrame(frame);
      const onResize = () => {};
      window.addEventListener('resize', onResize);
      return {
        pause() { paused = true; }, resume() { paused = false; last = 0; },
        hint,
        destroy() { dead = true; cancelAnimationFrame(raf); clearTimeout(hintT); window.removeEventListener('resize', onResize); },
      };
    },
  };
})();
