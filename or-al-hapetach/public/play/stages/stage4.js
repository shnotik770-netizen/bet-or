/* שלב 4 – שליח המלך. רצים בשלושה נתיבים ומתחמקים ממכשולים עד שהמסלול נגמר. */
(function () {
  const TRACK_SEC = 32, HIT_LOSS = 0.08, PENALTY = 2;
  Kit.css('s4css', `
.s4-lane { position:absolute; top:0; bottom:0; width:33.333%; border-inline:2px dashed #ffffff22; }
.s4-me { position:absolute; bottom:18px; width:60px; height:70px; margin-left:-30px; transition:left .12s ease-out; z-index:3; }
.s4-me.hit { animation:s4h .4s; } @keyframes s4h { 50% { filter:brightness(2) hue-rotate(90deg); } }
.s4-ob { position:absolute; width:56px; height:48px; margin-left:-28px; border-radius:12px; background:linear-gradient(#8b7ab8,#4a3d70); box-shadow:inset 0 -5px 0 #0004; display:flex; align-items:center; justify-content:center; font-size:1.7rem; }
.s4-finish { position:absolute; left:0; right:0; height:14px; background:repeating-linear-gradient(90deg,#fff 0 20px,#222 20px 40px); }
`);
  window.Stages = window.Stages || {};
  window.Stages[4] = {
    mount(root, api) {
      root.innerHTML = `<div class="kit">${Kit.bar('הַדֶּרֶךְ לַמֶּלֶךְ')}<div class="kit-field"><div class="s4-lane" style="left:0"></div><div class="s4-lane" style="left:33.333%"></div><div class="s4-lane" style="left:66.666%"></div><div class="s4-me">${Art.icon('run', 60)}</div></div><div class="kit-ctrl"><button class="btn alt" data-a="L">◀</button><button class="btn alt" data-a="R">▶</button></div></div>`;
      const field = root.querySelector('.kit-field'), me = root.querySelector('.s4-me'), fill = root.querySelector('.kit-fill');
      let W = field.clientWidth, H = field.clientHeight, lane = 1, prog = 0, obs = [], spawnIn = 0.8, stun = 0, invul = 0, dead = false, finished = false, hintLane = -1, hintT = 0;
      const laneX = (l) => W * (l + 0.5) / 3;
      const setLane = (l) => { if (stun > 0) return; lane = Math.max(0, Math.min(2, l)); me.style.left = laneX(lane) + 'px'; me.dataset.lane = lane; api.sfx.move(); };
      me.style.left = laneX(1) + 'px'; me.dataset.lane = 1;
      root.querySelector('.kit-ctrl').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setLane(lane + (b.dataset.a === 'L' ? -1 : 1)); });
      let sx = null;
      field.addEventListener('pointerdown', (e) => { sx = e.clientX; try { field.setPointerCapture(e.pointerId); } catch (_) {} });
      field.addEventListener('pointerup', (e) => { if (sx == null) return; const d = e.clientX - sx; sx = null; if (Math.abs(d) > 30) setLane(lane + (d > 0 ? 1 : -1)); else { const r = field.getBoundingClientRect(); setLane(Math.floor((e.clientX - r.left) / (W / 3))); } });
      let wave = 0;
      function spawn() {
        wave++;
        const free = Math.floor(Math.random() * 3);
        for (let l = 0; l < 3; l++) {
          if (l === free || Math.random() < 0.35) continue;
          const el = document.createElement('div'); el.className = 's4-ob'; el.textContent = ['🪨', '🌵', '🕳'][(wave + l) % 3]; el.style.left = laneX(l) + 'px'; el.dataset.lane = l;
          field.appendChild(el); obs.push({ el, l, y: -60 });
        }
      }
      const loop = Kit.loop((dt) => {
        if (finished) return;
        if (stun > 0) { stun -= dt; if (stun <= 0) me.classList.remove('hit'); }
        invul = Math.max(0, invul - dt);
        prog += dt / TRACK_SEC; fill.style.width = Math.min(100, prog * 100) + '%';
        spawnIn -= dt; if (spawnIn <= 0 && prog < 0.92) { spawn(); spawnIn = 0.95 + Math.random() * 0.4; }
        const spd = 300, myY = H - 18 - 70;
        obs = obs.filter((o) => {
          o.y += spd * dt; o.el.style.transform = `translateY(${o.y}px)`; o.el.dataset.y = Math.round(o.y);
          if (!invul && o.l === lane && o.y + 48 > myY + 14 && o.y < myY + 60) {
            o.el.remove(); invul = 1.2; stun = 0.3; me.classList.add('hit'); api.sfx.wrong(); try { navigator.vibrate && navigator.vibrate(110); } catch (_) {}
            prog = Math.max(0, prog - HIT_LOSS); Kit.pop(field, 'אוֹי! חוֹזְרִים אָחוֹר', H * 0.3);
            loop.pause(); api.penalty(PENALTY).then(() => { if (!dead) loop.resume(); });
            return false;
          }
          if (o.y > H) { o.el.remove(); return false; }
          return true;
        });
        if (prog >= 1 && !finished) { finished = true; api.sfx.bonus(); Kit.pop(field, 'הִגַּעְתֶּם לַמֶּלֶךְ!', H * 0.3); setTimeout(() => !dead && api.done(), 1200); }
      });
      return {
        pause() { loop.pause(); }, resume() { loop.resume(); },
        hint() {
          const bad = new Set(obs.map((o) => o.l)); const good = [0, 1, 2].find((l) => !bad.has(l));
          field.querySelectorAll('.s4-lane').forEach((e, i) => { e.style.background = i === (good == null ? 1 : good) ? '#ffd86b33' : ''; }); clearTimeout(hintT); hintT = setTimeout(() => field.querySelectorAll('.s4-lane').forEach((e) => { e.style.background = ''; }), 4000);
        },
        destroy() { dead = true; loop.stop(); clearTimeout(hintT); },
      };
    },
  };
})();
