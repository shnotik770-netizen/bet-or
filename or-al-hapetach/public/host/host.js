(function () {
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const KEY = q.get('key') || localStorage.getItem('oah_host_key') || '';
  if (q.get('key')) { localStorage.setItem('oah_host_key', KEY); history.replaceState(null, '', '/host'); }
  const clock = Net.clock();
  let S = null, open = new Set(), net;

  const PH = { lobby: 'לוֹבִּי', intro: 'פְּתִיחָה', running: 'מֵרוֹץ', paused: 'מֻשְׁהֶה', finished: 'הִסְתַּיֵּם' };
  const act = (a, extra) => net.send(Object.assign({ t: 'h', a }, extra || {}));
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hide'), 2500); }

  function render() {
    if (!S) return;
    $('ph').textContent = PH[S.phase] || S.phase;
    $('cnt').textContent = `${S.families.length}/${S.max} משפחות`;
    const w = $('warn');
    if (S.unverified && S.unverified.length) { w.classList.remove('hide'); w.textContent = `⚠ ${S.unverified.length} שורות מהשיחה טרם אומתו מול המקור (ראו CONTENT.md). לבדוק לפני האירוע.`; } else w.classList.add('hide');

    const c = $('ctrl'); c.innerHTML = '';
    const btn = (txt, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = txt; b.onclick = fn; c.appendChild(b); return b; };
    if (S.phase === 'lobby') { btn('▶ הַפְעָלַת פְּתִיחָה', 'alt', () => act('intro')); btn('התחל מירוץ', '', () => act('start')).disabled = !S.families.length; }
    if (S.phase === 'intro') btn('🏁 התחל מירוץ', '', () => act('start')).disabled = !S.families.length;
    if (S.phase === 'running') btn('⏸ השהיה', 'alt', () => act('pause'));
    if (S.phase === 'paused') btn('▶ המשך', '', () => act('resume'));

    const L = $('list'); const ids = new Set();
    S.families.forEach((f) => {
      ids.add(f.id);
      let el = L.querySelector(`[data-id="${f.id}"]`);
      if (!el) { el = document.createElement('div'); el.className = 'fam'; el.dataset.id = f.id; L.appendChild(el); }
      el.style.setProperty('--c', Art.COLORS[f.color].hex);
      el.classList.toggle('open', open.has(f.id));
      const pips = Array.from({ length: 8 }, (_, i) => `<i class="${i < f.lit ? 'on' : ''}"></i>`).join('');
      const stat = f.finished ? `סִיֵּם #${f.rank} · ${Net.fmt(f.finalMs)}` : (S.phase === 'lobby' || S.phase === 'intro' ? 'מחכה' : `נֵר ${f.stage}${f.awaiting ? ' (קורא)' : ''}`);
      const adj = f.adjustMs ? ` · תיקון ${f.adjustMs > 0 ? '+' : ''}${f.adjustMs / 1000}ש׳` : '';
      el.innerHTML = `<div class="fr"><div class="av">${Art.avatar(f)}</div><div class="nm"></div><div class="st">${stat}<span class="dot ${f.connected ? '' : 'off'}"></span></div></div>
        <div class="pips">${pips}</div><div class="det">רמזים: ${f.hints} · דילוגים: ${f.skips}${adj} · טיפות ${f.stats.drops} · להבות ${f.stats.flames}</div>
        <div class="act"></div>`;
      el.querySelector('.nm').textContent = f.name + (f.nick ? ' · ' + f.nick : '');
      el.querySelector('.fr').onclick = () => { open.has(f.id) ? open.delete(f.id) : open.add(f.id); render(); };
      const A = el.querySelector('.act');
      const ab = (t, cls, fn) => { const b = document.createElement('button'); b.textContent = t; if (cls) b.className = cls; b.onclick = (e) => { e.stopPropagation(); fn(); }; A.appendChild(b); };
      ab('💡 רמז', '', () => { act('hint', { id: f.id }); toast('נשלח רמז ל' + f.name); });
      ab('⏭ דלג שלב', '', () => { if (confirm(`לדלג בשביל ${f.name} על נר ${f.stage}?`)) act('skip', { id: f.id }); });
      ab('✏️ שם וכינוי', '', () => { const n = prompt('שם המשפחה', f.name); if (n === null) return; const k = prompt('כינוי (תגית)', f.nick || ''); act('rename', { id: f.id, name: n, nick: k === null ? undefined : k }); });
      ab('+10 ש׳', '', () => act('adjust', { id: f.id, sec: 10 }));
      ab('−10 ש׳', '', () => act('adjust', { id: f.id, sec: -10 }));
      ab('🔌 שחרר טלפון', 'd', () => { if (confirm('לנתק את הטלפון של ' + f.name + '? הוא יוכל להתחבר מחדש מטלפון חדש.')) act('release', { id: f.id }); });
      if (S.phase === 'lobby' || S.phase === 'intro') ab('🗑 הסר', 'd', () => act('remove', { id: f.id }));
    });
    [...L.children].forEach((e) => { if (!ids.has(e.dataset.id)) e.remove(); });
  }
  setInterval(() => { if (S) $('clk').textContent = Net.fmt(clock.now()); }, 250);

  $('reset').onclick = () => { if (confirm('למחוק את כל המשפחות ולהתחיל משחק חדש?')) act('reset', { confirm: true }); };

  net = Net.connect({
    role: 'host', key: KEY,
    onState(s) { S = s; clock.set(s); render(); },
    onMsg(m) { if (m.t === 'err') toast(m.code === 'badkey' ? 'מפתח מנחה שגוי. סרקו שוב את ה-QR של המנחה.' : m.code === 'nofamilies' ? 'אין משפחות' : 'שגיאה'); },
    onStatus(on) { $('conn').classList.toggle('hide', on); },
  });
  window.__host = { get state() { return S; } };
})();
