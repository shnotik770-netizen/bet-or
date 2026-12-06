/* שלב 2 – שני נסים. כרטיס מלחמה מחליקים ימינה להלל, כרטיס שמן שמאלה לנרות. */
(function () {
  const WAR = ['חֶרֶב', 'מָגֵן', 'חַשְׁמוֹנָאִים', 'נִצָּחוֹן', 'גִּבּוֹרִים', 'חַיָּלִים', 'קֶשֶׁת'];
  const OIL = ['פַּךְ שֶׁמֶן', 'מְנוֹרָה', 'פְּתִילָה', 'נֵר', 'שֶׁמֶן זַיִת', 'לֶהָבָה', 'שְׁמוֹנָה יָמִים'];
  const PENALTY = 2;
  Kit.css('s2css', `
.s2-side { position:absolute; top:0; height:96px; width:50%; display:flex; align-items:center; justify-content:center; text-align:center; font-weight:900; font-size:1.25rem; direction:rtl; padding:8px; opacity:.85; }
.s2-side.r { right:0; background:linear-gradient(180deg,#f9b12a55,transparent); } .s2-side.l { left:0; background:linear-gradient(180deg,#6aa8ff55,transparent); }
.s2-side.hint { animation:s2h .5s infinite alternate; } @keyframes s2h { to { filter:brightness(1.8); } }
.s2-card { position:absolute; left:50%; top:34%; width:60%; margin-left:-30%; height:30%; border-radius:22px; background:var(--cream); color:#2a1b3d; display:flex; align-items:center; justify-content:center; font-size:2rem; font-weight:900; text-align:center; direction:rtl; box-shadow:0 10px 30px #000a; touch-action:none; }
.s2-card.bad { animation:s2s .4s; background:#ffb3a6; } @keyframes s2s { 25%{margin-left:-35%} 75%{margin-left:-25%} }
.s2-card.fly { transition:transform .25s, opacity .25s; opacity:0; }
`);
  window.Stages = window.Stages || {};
  window.Stages[2] = {
    mount(root, api) {
      root.innerHTML = `<div class="kit">${Kit.bar('0/14')}<div class="kit-field"><div class="s2-side l">◀ נֵרוֹת (שֶׁמֶן)</div><div class="s2-side r">הַלֵּל (מִלְחָמָה) ▶</div></div><div class="kit-ctrl"><button class="btn alt" data-a="L">◀</button><button class="btn alt" data-a="R">▶</button></div></div>`;
      const field = root.querySelector('.kit-field'), fill = root.querySelector('.kit-fill'), lab = root.querySelector('.kit-bar span');
      const deck = Kit.shuffle(WAR.map((t) => ({ t, k: 'R' })).concat(OIL.map((t) => ({ t, k: 'L' }))));
      let i = 0, card = null, busy = false, dead = false, paused = false, dx = 0, startX = null, hintT = 0;
      const prog = () => { fill.style.width = (i / deck.length * 100) + '%'; lab.textContent = `${i}/${deck.length}`; };
      function next() {
        if (dead) return;
        if (i >= deck.length) { api.sfx.bonus(); Kit.pop(field, 'שְׁנֵי נִסִּים!', 60); return void setTimeout(() => !dead && api.done(), 900); }
        const d = deck[i];
        card = document.createElement('div'); card.className = 's2-card'; card.dataset.side = d.k; card.textContent = d.t; field.appendChild(card);
        busy = false; dx = 0;
      }
      async function answer(side) {
        if (!card || busy || paused) return; busy = true;
        const d = deck[i], el = card;
        if (side === d.k) {
          api.sfx.land(); el.classList.add('fly'); el.style.transform = `translateX(${side === 'R' ? 160 : -160}%)`; i++; prog();
          setTimeout(() => { el.remove(); next(); }, 230);
        } else {
          api.sfx.wrong(); el.style.transform = ''; el.classList.add('bad'); try { navigator.vibrate && navigator.vibrate(100); } catch (_) {}
          await new Promise((r) => setTimeout(r, 420)); el.classList.remove('bad');
          await api.penalty(PENALTY); busy = false;
        }
      }
      field.addEventListener('pointerdown', (e) => { if (!card || busy) return; startX = e.clientX; try { field.setPointerCapture(e.pointerId); } catch (_) {} });
      field.addEventListener('pointermove', (e) => { if (startX == null || !card || busy) return; dx = e.clientX - startX; card.style.transform = `translateX(${dx}px) rotate(${dx / 25}deg)`; });
      const end = () => { if (startX == null) return; const d = dx; startX = null; dx = 0; if (Math.abs(d) > 70) answer(d > 0 ? 'R' : 'L'); else if (card) card.style.transform = ''; };
      field.addEventListener('pointerup', end); field.addEventListener('pointercancel', end);
      root.querySelector('.kit-ctrl').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) answer(b.dataset.a); });
      prog(); next();
      return {
        pause() { paused = true; }, resume() { paused = false; },
        hint() { const k = deck[i] && deck[i].k; field.querySelectorAll('.s2-side').forEach((s) => s.classList.toggle('hint', s.classList.contains(k === 'R' ? 'r' : 'l'))); clearTimeout(hintT); hintT = setTimeout(() => field.querySelectorAll('.s2-side').forEach((s) => s.classList.remove('hint')), 6000); },
        destroy() { dead = true; clearTimeout(hintT); },
      };
    },
  };
})();
