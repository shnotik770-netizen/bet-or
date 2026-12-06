/* כלים משותפים לשלבים 2–8 */
(function () {
  window.Kit = {
    css(id, text) {
      if (document.getElementById(id)) return;
      const s = document.createElement('style'); s.id = id; s.textContent = text; document.head.appendChild(s);
    },
    shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    pop(host, txt, y) {
      const p = document.createElement('div'); p.className = 'kit-pop'; p.textContent = txt; p.style.top = (y == null ? 30 : y) + 'px';
      host.appendChild(p); setTimeout(() => p.remove(), 1400);
    },
    // לולאת אנימציה שמכבדת השהיה
    loop(fn) {
      let raf = 0, last = 0, stopped = false, paused = false;
      const frame = (ts) => { if (stopped) return; const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts; if (!paused) fn(dt); raf = requestAnimationFrame(frame); };
      raf = requestAnimationFrame(frame);
      return { pause() { paused = true; }, resume() { paused = false; last = 0; }, stop() { stopped = true; cancelAnimationFrame(raf); } };
    },
    bar(label) { return `<div class="kit-bar"><div class="kit-fill"></div><span>${label || ''}</span></div>`; },
  };
  Kit.css('kitcss', `
.kit { position:absolute; inset:0; display:flex; flex-direction:column; direction:rtl; }
.kit-field { position:relative; flex:1; min-height:0; overflow:hidden; touch-action:none; direction:ltr; }
.kit-pop { position:absolute; left:0; right:0; text-align:center; font-weight:900; font-size:1.6rem; color:#ffd86b; text-shadow:0 2px 8px #000a; pointer-events:none; direction:rtl; animation:kitpop 1.3s ease-out forwards; z-index:9; }
@keyframes kitpop { from{transform:translateY(0);opacity:1} to{transform:translateY(-60px);opacity:0} }
.kit-bar { position:relative; height:26px; margin:6px 14px; border-radius:13px; background:#ffffff22; overflow:hidden; direction:ltr; flex:none; }
.kit-fill { position:absolute; inset:0 auto 0 0; width:0; background:linear-gradient(90deg,#f9b12a,#ffe27a); transition:width .25s; }
.kit-bar span { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:.95rem; color:#2a1b3d; direction:rtl; }
.kit-ctrl { flex:none; display:flex; gap:10px; padding:8px 12px max(10px, env(safe-area-inset-bottom)); direction:ltr; height:92px; }
.kit-ctrl .btn { flex:1; font-size:1.8rem; padding:0; min-height:0; height:100%; }
.kit-center { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; padding:16px; text-align:center; direction:rtl; }
.kit-list { display:flex; flex-direction:column; gap:10px; width:100%; max-height:100%; overflow-y:auto; }
.kit-list button { display:flex; align-items:center; gap:12px; min-height:62px; padding:6px 12px; border:0; border-radius:16px; font-family:inherit; font-weight:800; font-size:1.2rem; color:#2a1b3d; background:var(--cream); text-align:right; }
.kit-list button .mini { width:46px; height:46px; flex:none; } .kit-list button .mini svg, .kit-list button .mini .imgav { width:100%; height:100%; }
.kit-list button small { display:block; font-size:.8rem; opacity:.7; font-weight:600; }
`);
})();
