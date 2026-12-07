/* איורים בקוד (SVG): דמויות, צבעים, אייקונים וחנוכייה. בלי תמונות ובלי קבצים חיצוניים. */
(function () {
  const COLORS = [
    { name: 'אדום', hex: '#e5533d' }, { name: 'כתום', hex: '#f08a24' }, { name: 'צהוב', hex: '#f2c230' },
    { name: 'ירוק', hex: '#5fb84d' }, { name: 'טורקיז', hex: '#2fa8a0' }, { name: 'כחול', hex: '#3b82d6' },
    { name: 'סגול', hex: '#8a63d8' }, { name: 'ורוד', hex: '#e0569f' }, { name: 'חום', hex: '#a2744c' }, { name: 'ליים', hex: '#a3c93a' },
  ];
  const CHAR_NAMES = ['דוב', 'אריה', 'ארנב', 'חתול', 'ינשוף', 'פיל', 'שועל', 'כבשה', 'צב'];
  const D = '#3a2a2a';
  const eyes = (y = 50, dx = 11, r = 3.4) =>
    `<circle cx="${50 - dx}" cy="${y}" r="${r}" fill="${D}"/><circle cx="${50 + dx}" cy="${y}" r="${r}" fill="${D}"/>` +
    `<circle cx="${50 - dx + 1}" cy="${y - 1}" r="1.1" fill="#fff"/><circle cx="${50 + dx + 1}" cy="${y - 1}" r="1.1" fill="#fff"/>`;
  const smile = (y = 66, w = 7) => `<path d="M${50 - w} ${y} Q50 ${y + 7} ${50 + w} ${y}" stroke="${D}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const cheeks = (y = 60) => `<circle cx="32" cy="${y}" r="4.5" fill="#ff8f8f" opacity=".45"/><circle cx="68" cy="${y}" r="4.5" fill="#ff8f8f" opacity=".45"/>`;

  const FACES = [
    /* דוב */ () => `<circle cx="24" cy="28" r="12" fill="#9a6339"/><circle cx="76" cy="28" r="12" fill="#9a6339"/><circle cx="24" cy="28" r="6" fill="#d9a77e"/><circle cx="76" cy="28" r="6" fill="#d9a77e"/>
      <circle cx="50" cy="55" r="35" fill="#b57a4a"/><ellipse cx="50" cy="66" rx="16" ry="12" fill="#ecd0ac"/><ellipse cx="50" cy="60" rx="6" ry="4.5" fill="${D}"/>${eyes(47)}${smile(68, 6)}`,
    /* אריה */ () => `<circle cx="50" cy="54" r="44" fill="#c0731f"/><circle cx="50" cy="54" r="36" fill="#d98d2b"/><circle cx="25" cy="30" r="8" fill="#f1b94a"/><circle cx="75" cy="30" r="8" fill="#f1b94a"/>
      <circle cx="50" cy="56" r="29" fill="#f5c45a"/><ellipse cx="50" cy="66" rx="14" ry="10" fill="#fbe3a8"/><path d="M44 60 h12 l-6 7z" fill="${D}"/>${eyes(49)}${smile(70, 6)}`,
    /* ארנב */ () => `<ellipse cx="36" cy="22" rx="9" ry="24" fill="#f4eee6"/><ellipse cx="64" cy="22" rx="9" ry="24" fill="#f4eee6"/><ellipse cx="36" cy="24" rx="4.5" ry="17" fill="#f7a9b8"/><ellipse cx="64" cy="24" rx="4.5" ry="17" fill="#f7a9b8"/>
      <circle cx="50" cy="62" r="30" fill="#f8f3ec"/>${eyes(57)}<ellipse cx="50" cy="65" rx="4" ry="3" fill="#f27c97"/>${smile(70, 6)}<rect x="46.5" y="72" width="7" height="8" rx="2" fill="#fff" stroke="#d6cdc2"/>${cheeks(66)}`,
    /* חתול */ () => `<path d="M20 40 L24 12 L44 28z" fill="#e08a3c"/><path d="M80 40 L76 12 L56 28z" fill="#e08a3c"/><path d="M26 34 L27 20 L38 29z" fill="#f7b3a1"/><path d="M74 34 L73 20 L62 29z" fill="#f7b3a1"/>
      <circle cx="50" cy="58" r="33" fill="#eb9a4c"/><path d="M44 28 v10 M50 26 v12 M56 28 v10" stroke="#c9742a" stroke-width="3" stroke-linecap="round"/>${eyes(54, 12)}<path d="M46 62 h8 l-4 5z" fill="#e5707d"/>
      <path d="M50 67 v3 M50 70 q-6 5 -11 1 M50 70 q6 5 11 1" stroke="${D}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M14 60 l14 3 M14 70 l14 -3 M86 60 l-14 3 M86 70 l-14 -3" stroke="${D}" stroke-width="1.6" stroke-linecap="round"/>`,
    /* ינשוף */ () => `<path d="M22 22 L34 34 L18 40z" fill="#7a5a3c"/><path d="M78 22 L66 34 L82 40z" fill="#7a5a3c"/><ellipse cx="50" cy="58" rx="36" ry="38" fill="#8a6644"/><ellipse cx="50" cy="70" rx="22" ry="20" fill="#e9d4b0"/>
      <circle cx="35" cy="48" r="15" fill="#fff6e0"/><circle cx="65" cy="48" r="15" fill="#fff6e0"/><circle cx="35" cy="48" r="7.5" fill="${D}"/><circle cx="65" cy="48" r="7.5" fill="${D}"/><circle cx="37.5" cy="45.5" r="2.4" fill="#fff"/><circle cx="67.5" cy="45.5" r="2.4" fill="#fff"/>
      <path d="M44 58 h12 l-6 11z" fill="#f2a31f"/>`,
    /* פיל */ () => `<circle cx="20" cy="50" r="19" fill="#8c98a6"/><circle cx="80" cy="50" r="19" fill="#8c98a6"/><circle cx="20" cy="50" r="11" fill="#e3b5b5"/><circle cx="80" cy="50" r="11" fill="#e3b5b5"/>
      <circle cx="50" cy="52" r="31" fill="#a6b1be"/><path d="M42 62 Q42 90 56 88 Q62 87 60 80 Q52 84 52 62z" fill="#a6b1be" stroke="#8c98a6" stroke-width="1.5"/>${eyes(48, 13)}<path d="M64 74 q6 -2 10 4" stroke="#fff" stroke-width="0" fill="none"/>`,
    /* שועל */ () => `<path d="M16 46 L22 8 L46 30z" fill="#e0662b"/><path d="M84 46 L78 8 L54 30z" fill="#e0662b"/><path d="M22 36 L24 18 L38 30z" fill="#3a2a2a"/><path d="M78 36 L76 18 L62 30z" fill="#3a2a2a"/>
      <path d="M50 88 L10 56 Q10 34 50 34 Q90 34 90 56z" fill="#ee7b34"/><path d="M50 88 L22 62 Q36 56 50 66 Q64 56 78 62z" fill="#fff4e6"/>${eyes(52, 15)}<circle cx="50" cy="82" r="4.2" fill="${D}"/>`,
    /* כבשה */ () => `<g fill="#fffaf0" stroke="#e7dcc6" stroke-width="1.5"><circle cx="26" cy="38" r="14"/><circle cx="50" cy="26" r="15"/><circle cx="74" cy="38" r="14"/><circle cx="20" cy="60" r="13"/><circle cx="80" cy="60" r="13"/><circle cx="34" cy="76" r="13"/><circle cx="66" cy="76" r="13"/></g>
      <ellipse cx="50" cy="55" rx="23" ry="26" fill="#4a3b3b"/><ellipse cx="28" cy="52" rx="8" ry="4.5" fill="#4a3b3b" transform="rotate(-20 28 52)"/><ellipse cx="72" cy="52" rx="8" ry="4.5" fill="#4a3b3b" transform="rotate(20 72 52)"/>
      <circle cx="41" cy="50" r="4.2" fill="#fff"/><circle cx="59" cy="50" r="4.2" fill="#fff"/><circle cx="41" cy="50" r="2.2" fill="#000"/><circle cx="59" cy="50" r="2.2" fill="#000"/><ellipse cx="50" cy="62" rx="5" ry="3.4" fill="#a5787a"/><path d="M44 69 Q50 73 56 69" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    /* צב */ () => `<ellipse cx="50" cy="62" rx="40" ry="30" fill="#4f9a4a"/><path d="M14 66 Q50 20 86 66z" fill="#6bb35e"/><path d="M50 36 v30 M30 50 l-6 14 M70 50 l6 14 M34 40 q16 -8 32 0" stroke="#3a7a38" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="50" cy="26" r="15" fill="#a8cf79"/><circle cx="44" cy="23" r="3" fill="${D}"/><circle cx="56" cy="23" r="3" fill="${D}"/><path d="M45 31 Q50 35 55 31" stroke="${D}" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="43" cy="22" r="1" fill="#fff"/><circle cx="55" cy="22" r="1" fill="#fff"/>`,
  ];

  /** דמות מאוירת על רקע בצבע המשפחה */
  function charSVG(i, colorIdx, size) {
    const c = COLORS[colorIdx] ? COLORS[colorIdx].hex : '#888';
    const s = size ? ` width="${size}" height="${size}"` : '';
    return `<svg viewBox="0 0 100 100"${s} class="char" role="img" aria-label="${CHAR_NAMES[i] || ''}"><circle cx="50" cy="50" r="48" fill="${c}"/><circle cx="50" cy="50" r="48" fill="#fff" opacity=".22"/>${(FACES[i] || FACES[0])()}<circle cx="50" cy="50" r="46.5" fill="none" stroke="${c}" stroke-width="3"/></svg>`;
  }

  /* ---- להבה ---- */
  const flameSVG = (cx, cy, s = 1, cls = 'flame') =>
    `<g transform="translate(${cx} ${cy}) scale(${s})"><g class="${cls}"><path d="M0 -34 C 12 -18 14 -6 0 4 C -14 -6 -12 -18 0 -34z" fill="#ffb21e"/><path d="M0 -22 C 7 -12 8 -5 0 2 C -8 -5 -7 -12 0 -22z" fill="#fff3a6"/></g></g>`;

  /* ---- חנוכייה על המסך הגדול ----
     קנים ישרים ואלכסוניים בלבד, בהתאם למנורה של "בניין מדליק" (mekoravim/binyan-madlik, Menorah.jsx).
     9 נרות: 8 רגילים + שמש. נר מספר k (1..8) מודלק מימין לשמאל. */
  const ARMS = [10, 20, 30, 40], TOP = 34, SLOPE = 1.05, CH = 15;
  const candleX = (k) => (k === 0 ? 50 : k <= 4 ? 100 - 10 * k : 90 - 10 * k);
  const FLAME_D = 'M0 0 c-3.6 0 -4.4 -4.2 0 -10 c4.4 5.8 3.6 10 0 10 Z';
  let uidN = 0;
  function menorahSVG(colorIdx) {
    const uid = 'm' + (++uidN);
    const c = COLORS[colorIdx] ? COLORS[colorIdx].hex : '#f9b12a';
    let g = `<defs>
      <linearGradient id="${uid}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".55" stop-color="#f9b12a"/><stop offset="1" stop-color="#c97a12"/></linearGradient>
      <linearGradient id="${uid}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e9dcc0"/></linearGradient>
      <radialGradient id="${uid}f" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff7c2"/><stop offset=".45" stop-color="#f9b12a"/><stop offset="1" stop-color="#f08528"/></radialGradient>
      <radialGradient id="${uid}l" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd86b" stop-opacity=".8"/><stop offset="1" stop-color="#ffb21e" stop-opacity="0"/></radialGradient></defs>`;
    g += `<g stroke="url(#${uid}g)" stroke-width="5" stroke-linecap="round" fill="none">` +
      ARMS.map((d) => `<line x1="${50 - d}" y1="${TOP}" x2="50" y2="${TOP + d * SLOPE}"/><line x1="${50 + d}" y1="${TOP}" x2="50" y2="${TOP + d * SLOPE}"/>`).join('') + '</g>';
    g += `<g fill="url(#${uid}g)"><rect x="47.5" y="${TOP - 9}" width="5" height="${97 - TOP}" rx="2.5"/>` +
      [1, 2, 3, 4, 5, 6, 7, 8].map((k) => `<rect x="${candleX(k) - 4.5}" y="${TOP - 4}" width="9" height="5" rx="1.5"/>`).join('') +
      `<rect x="45.5" y="${TOP - 13}" width="9" height="5" rx="1.5"/><path d="M36 96 L64 96 L57 87 L43 87 Z"/></g>`;
    g += `<rect x="32" y="97" width="36" height="3" rx="1.5" fill="${c}"/>`;
    for (let k = 0; k <= 8; k++) {
      const x = candleX(k), top = (k === 0 ? TOP - 13 : TOP - 4) - CH;
      g += `<g data-c="${k}"><rect x="${x - 2.4}" y="${top}" width="4.8" height="${CH}" rx="1" fill="url(#${uid}w)" stroke="${c}" stroke-width=".7"/>` +
        `<g class="lit-wrap off"><circle cx="${x}" cy="${top - 4}" r="11" fill="url(#${uid}l)"/>` +
        `<g transform="translate(${x} ${top + 0.5}) scale(1.15)"><g class="flame"><path d="${FLAME_D}" fill="url(#${uid}f)"/></g></g></g></g>`;
    }
    return `<svg viewBox="0 -9 100 110" class="menorah" aria-hidden="true">${g}</svg>`;
  }
  // אייקון קטן: מנורה זהובה עם להבות (לכותרת)
  function menorahIcon(size = 56) {
    const cups = [...ARMS.map((d) => 50 - d), ...ARMS.map((d) => 50 + d)];
    return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><g stroke="#f9b12a" stroke-width="5.5" stroke-linecap="round" fill="none">` +
      ARMS.map((d) => `<line x1="${50 - d}" y1="${TOP}" x2="50" y2="${TOP + d * SLOPE}"/><line x1="${50 + d}" y1="${TOP}" x2="50" y2="${TOP + d * SLOPE}"/>`).join('') +
      `<line x1="50" y1="${TOP - 8}" x2="50" y2="88"/></g><g fill="#f9b12a">` +
      cups.map((x) => `<rect x="${x - 4.5}" y="${TOP - 4}" width="9" height="5" rx="1.5"/>`).join('') +
      `<rect x="45.5" y="${TOP - 13}" width="9" height="5" rx="1.5"/><path d="M36 96 L64 96 L57 87 L43 87 Z"/></g><g fill="#ff9d2e">` +
      cups.map((x) => `<path d="M${x} ${TOP - 6} c-3.6 0 -4.4 -4.2 0 -10 c4.4 5.8 3.6 10 0 10 Z"/>`).join('') +
      `<path d="M50 ${TOP - 15} c-3.6 0 -4.4 -4.2 0 -10 c4.4 5.8 3.6 10 0 10 Z"/></g></svg>`;
  }

  /* ---- אייקונים לשלבים ולמצוות (24x24 grid, ציור בפשטות) ---- */
  const ICONS = {
    towers: '<rect x="3" y="14" width="5" height="7" rx="1" fill="#e5533d"/><rect x="3" y="8" width="5" height="6" rx="1" fill="#f08a24"/><rect x="10" y="12" width="5" height="9" rx="1" fill="#3b82d6"/><rect x="10" y="6" width="5" height="6" rx="1" fill="#8a63d8"/><rect x="17" y="16" width="5" height="5" rx="1" fill="#5fb84d"/>',
    swipe: '<path d="M3 12h18M17 8l4 4-4 4M7 8l-4 4 4 4" stroke="#fff3d8" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    drop: '<path d="M12 2 C 18 10 20 14 12 22 C 4 14 6 10 12 2z" fill="#ffd34d" stroke="#d89a1c" stroke-width="1.5"/>',
    run: '<circle cx="14" cy="5" r="2.6" fill="#fff3d8"/><path d="M13 8 l-3 5 4 3 -1 5 M10 13 l-5 1 M13 8 l5 3 3 -1" stroke="#fff3d8" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    flame: '<path d="M12 2 C 18 9 19 13 12 21 C 5 13 6 9 12 2z" fill="#ffb21e"/><path d="M12 10 C 15 14 15 16 12 19 C 9 16 9 14 12 10z" fill="#fff3a6"/>',
    jars: '<path d="M4 9 h6 v3 q2 2 0 8 h-6 q-2 -6 0 -8z" fill="#d9a05a"/><path d="M14 9 h6 v3 q2 2 0 8 h-6 q-2 -6 0 -8z" fill="#c98a45"/><circle cx="17" cy="15" r="2" fill="#e5533d"/>',
    gift: '<rect x="4" y="10" width="16" height="11" rx="2" fill="#e0569f"/><rect x="11" y="10" width="2" height="11" fill="#ffd34d"/><rect x="3" y="7" width="18" height="4" rx="1.5" fill="#f5a3cc"/><path d="M12 7 q-5 -5 -6 -1 q1 2 6 1 q5 1 6 -1 q-1 -4 -6 1z" fill="#ffd34d"/>',
    door: '<path d="M4 21 V9 a8 8 0 0 1 16 0 V21z" fill="#6b4a2b"/><path d="M8 21 V10 a4 4 0 0 1 8 0 V21z" fill="#ffd86b"/>',
    /* מצוות לשלב 1 */
    tzitzit: '<rect x="4" y="3" width="16" height="8" rx="1.5" fill="#fff6e0" stroke="#6b5a8a" stroke-width="1.4"/><path d="M4 6 h16 M4 8.5 h16" stroke="#3b6fd0" stroke-width="1.2"/><path d="M6 11 v10 M9 11 v8 M15 11 v8 M18 11 v10" stroke="#fff6e0" stroke-width="1.6" stroke-linecap="round"/>',
    sukkah: '<path d="M3 21 V10 L12 3 L21 10 V21z" fill="#b98250"/><path d="M3 10 L12 3 L21 10" stroke="#5fb84d" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M5 8.5 l3 -2 M9 5.5 l3 -2 M14 5.5 l3 2 M17 8 l3 2" stroke="#3f8a35" stroke-width="2" stroke-linecap="round"/><rect x="9" y="13" width="6" height="8" rx="1" fill="#6b4a2b"/>',
    matzah: '<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="#f0d49a" stroke="#c8993f" stroke-width="1.4"/><g fill="#b98530"><circle cx="8" cy="8" r="1"/><circle cx="12" cy="7" r="1"/><circle cx="16" cy="9" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="14" cy="13" r="1"/><circle cx="8" cy="16.5" r="1"/><circle cx="12.5" cy="17" r="1"/><circle cx="16.5" cy="16" r="1"/></g>',
    megillah: '<rect x="3" y="5" width="3.5" height="14" rx="1.7" fill="#a2744c"/><rect x="17.5" y="5" width="3.5" height="14" rx="1.7" fill="#a2744c"/><rect x="5.5" y="6.5" width="13" height="11" fill="#fff3d0" stroke="#d8c18c"/><path d="M8 9.5 h8 M8 12 h8 M8 14.5 h5" stroke="#6b5a8a" stroke-width="1.3" stroke-linecap="round"/>',
    chanukah: '<rect x="9.5" y="9" width="5" height="12" rx="1" fill="#fffaf0" stroke="#d89a1c" stroke-width="1.3"/><path d="M12 1.5 C 15.5 6 16 8 12 9.5 C 8 8 8.5 6 12 1.5z" fill="#ffb21e"/><path d="M12 5 C 13.5 7 13.5 8 12 9 C 10.5 8 10.5 7 12 5z" fill="#fff3a6"/>',
  };
  const icon = (name, size = 48) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  /** אווטר של משפחה: אייקון מותאם אישית אם הוגדר, אחרת דמות מובנית */
  function avatar(f, size) {
    const c = COLORS[f.color] ? COLORS[f.color].hex : '#888';
    const src = f.icon || f.defIcon;
    if (src) {
      const st = size ? `width:${size}px;height:${size}px;` : '';
      return `<div class="imgav" style="--c:${c};${st}"><img src="${src}" alt="" draggable="false"></div>`;
    }
    return logoSVG('#ffd36b', size);
  }

  /** לוגו אוטומטי לכל מי שאין לו אייקון: שם המשפחה המורחבת (או "נוטיקים" כברירת מחדל) */
  let logoText = 'נוטיקים';
  const escT = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function setLogoText(t) { logoText = (t && String(t).trim()) || 'נוטיקים'; }
  function logoSVG(c, size) {
    const wh = size ? ` width="${size}" height="${size}"` : '';
    const words = logoText.split(/\s+/);
    let lines = [logoText];
    if (words.length > 1 && logoText.length > 8) { const mid = Math.ceil(words.length / 2); lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')]; }
    const longest = Math.max(...lines.map((l) => l.length));
    const fs = Math.max(9, Math.min(lines.length > 1 ? 19 : 22, 130 / longest));
    const y0 = lines.length > 1 ? 62 : 68, lh = fs * 1.15;
    const txt = lines.map((l, i) => `<text x="50" y="${(y0 + i * lh).toFixed(1)}" text-anchor="middle" font-size="${fs.toFixed(1)}" font-weight="800" fill="#ffd36b" font-family="Heebo,Arial,sans-serif" direction="rtl">${escT(l)}</text>`).join('');
    return `<svg viewBox="0 0 100 100"${wh} aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#1b2a6b" stroke="${c}" stroke-width="5"/><path d="M50 10 C 58 22 59 28 50 33 C 41 28 42 22 50 10z" fill="#ffb21e"/><path d="M50 18 C 54 24 54 27 50 30 C 46 27 46 24 50 18z" fill="#fff3a6"/><rect x="47" y="32" width="6" height="9" rx="1.5" fill="#fffaf0"/>${txt}<path d="M24 86 Q50 95 76 86" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/></svg>`;
  }
  window.Art = { setLogoText, get logoText() { return logoText; }, avatar, menorahIcon, COLORS, CHAR_NAMES, charSVG, menorahSVG, flameSVG, icon, ICONS };
})();
