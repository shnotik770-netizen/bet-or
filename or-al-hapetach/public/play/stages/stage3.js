/* שלב 3 – טיפות שמן. גוררים את הכד ותופסים: רגילה 1, זהב 3, טיפה כהה עם מנעול לא תופסים. */
(function () {
  const GOAL = 20;
  Kit.css('s3css', `
.s3-jar { position:absolute; bottom:6px; width:84px; height:78px; margin-left:-42px; }
.s3-drop { position:absolute; width:34px; height:44px; margin-left:-17px; }
.s3-drop svg { width:100%; height:100%; }
.s3-flash { animation:s3f .35s; } @keyframes s3f { 50% { filter:brightness(2.2) drop-shadow(0 0 14px #ffd86b); } }
`);
  const DROP = {
    n: '<path d="M12 2 C 18 10 20 14 12 22 C 4 14 6 10 12 2z" fill="#ffd34d" stroke="#d89a1c" stroke-width="1.5"/>',
    g: '<path d="M12 2 C 18 10 20 14 12 22 C 4 14 6 10 12 2z" fill="#fff08a" stroke="#f0a419" stroke-width="2"/><path d="M9 11 l2 2 4 -5" stroke="#f0a419" stroke-width="1.6" fill="none"/>',
    k: '<path d="M12 2 C 18 10 20 14 12 22 C 4 14 6 10 12 2z" fill="#6b4fb0" stroke="#d9ccff" stroke-width="1.5"/><rect x="8.5" y="11" width="7" height="6" rx="1" fill="#c9bfe8"/><path d="M10 11 v-2 a2 2 0 0 1 4 0 v2" stroke="#c9bfe8" stroke-width="1.4" fill="none"/>',
  };
  window.Stages = window.Stages || {};
  window.Stages[3] = {
    mount(root, api) {
      root.innerHTML = `<div class="kit">${Kit.bar(`0/${GOAL}`)}<div class="kit-field"><div class="s3-jar"><svg viewBox="0 0 40 60" width="84" height="78"><path d="M10 8 h20 v6 q8 6 6 28 q-1 12 -16 12 q-15 0 -16 -12 q-2 -22 6 -28z" fill="#c98a45" stroke="#7a4f1f" stroke-width="2"/><rect x="11" y="3" width="18" height="8" rx="2" fill="#8a5a28"/></svg></div></div><div class="kit-ctrl"><button class="btn alt" data-a="L">◀</button><button class="btn alt" data-a="R">▶</button></div></div>`;
      const field = root.querySelector('.kit-field'), jar = root.querySelector('.s3-jar'), fill = root.querySelector('.kit-fill'), lab = root.querySelector('.kit-bar span');
      let W = 0, H = 0, jx = 0, score = 0, lockGot = false, spawned = 0, lockSpawned = 0, nagged = false, drops = [], spawnIn = 0.5, dead = false, finished = false, hintT = 0;
      const size = () => { W = field.clientWidth; H = field.clientHeight; };
      const setJar = (x) => { jx = Math.max(42, Math.min(W - 42, x)); jar.style.left = jx + 'px'; jar.dataset.x = Math.round(jx); };
      size(); setJar(W / 2);
      const prog = () => { fill.style.width = Math.min(100, score / GOAL * 100) + '%'; lab.textContent = `${Math.min(score, GOAL)}/${GOAL}  ·  מנעול ${lockGot ? '✓' : '0/1'}`; };
      const ptr = (e) => { const r = field.getBoundingClientRect(); setJar(e.clientX - r.left); };
      let down = false;
      field.addEventListener('pointerdown', (e) => { down = true; try { field.setPointerCapture(e.pointerId); } catch (_) {} ptr(e); });
      field.addEventListener('pointermove', (e) => { if (down) ptr(e); });
      field.addEventListener('pointerup', () => { down = false; }); field.addEventListener('pointercancel', () => { down = false; });
      root.querySelector('.kit-ctrl').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setJar(jx + (b.dataset.a === 'L' ? -W * 0.14 : W * 0.14)); });
      function spawn() {
        const full = score >= GOAL && !lockGot; // הכד מלא אבל עוד לא בלעו מנעול: חייבים לראות מנעולים
        const r = Math.random();
        let type = full ? (r < 0.75 ? 'k' : 'n') : (r < 0.14 ? 'g' : r < 0.30 ? 'k' : 'n');
        spawned++; if (!lockGot && !full && spawned >= 10 && lockSpawned === 0) type = 'k';
        if (type === 'k') lockSpawned++;
        const el = document.createElement('div'); el.className = 's3-drop'; el.dataset.type = type;
        el.innerHTML = `<svg viewBox="0 0 24 24">${DROP[type]}</svg>`;
        const x = 30 + Math.random() * (W - 60); el.style.left = x + 'px'; el.dataset.x = Math.round(x);
        field.appendChild(el);
        drops.push({ el, x, y: -50, v: type === 'g' ? 330 : type === 'k' ? 190 : 175, type });
      }
      const loop = Kit.loop((dt) => {
        if (finished) return;
        spawnIn -= dt; if (spawnIn <= 0) { spawn(); spawnIn = 0.55 + Math.random() * 0.45; }
        const jy = H - 6 - 78; // גובה פתח הכד
        drops = drops.filter((d) => {
          d.y += d.v * dt; d.el.style.transform = `translateY(${d.y}px)`; d.el.dataset.y = Math.round(d.y);
          if (d.y + 44 >= jy && d.y < jy + 40 && Math.abs(d.x - jx) < 46) {
            d.el.remove();
            if (d.type === 'k') { score += 1; lockGot = true; api.sfx.bonus(); api.stat('drop'); Kit.pop(field, 'הַמַּנְעוּל נִבְלַע! ✓', H * 0.4); jar.classList.remove('s3-flash'); void jar.offsetWidth; jar.classList.add('s3-flash'); }
            else { score += d.type === 'g' ? 3 : 1; api.sfx.tap(); api.stat('drop'); if (d.type === 'g') { api.sfx.bonus(); Kit.pop(field, 'זָהָב! +3', H * 0.4); } jar.classList.remove('s3-flash'); void jar.offsetWidth; jar.classList.add('s3-flash'); }
            prog();
            if (score >= GOAL && !lockGot && !nagged) { nagged = true; Kit.pop(field, 'הַכַּד מָלֵא, אֲבָל חָסַר מַנְעוּל! תּוֹפְסִים אוֹתוֹ', H * 0.25); }
            if (score >= GOAL && lockGot && !finished) { finished = true; api.sfx.bonus(); Kit.pop(field, 'הַכַּד מָלֵא!', H * 0.3); setTimeout(() => !dead && api.done(), 1200); }
            return false;
          }
          if (d.y > H) { d.el.remove(); return false; }
          return true;
        });
      });
      prog();
      return {
        pause() { loop.pause(); }, resume() { loop.resume(); },
        hint() { jar.style.filter = 'drop-shadow(0 0 12px #ffd86b)'; clearTimeout(hintT); hintT = setTimeout(() => { jar.style.filter = ''; }, 5000); Kit.pop(field, 'תּוֹפְסִים הַכֹּל, וַחוֹבָה גַּם מַנְעוּל!', H * 0.3); },
        destroy() { dead = true; loop.stop(); clearTimeout(hintT); },
      };
    },
  };
})();
