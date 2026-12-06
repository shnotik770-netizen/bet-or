/* חיבור WebSocket עם חיבור מחדש אוטומטי וסנכרון שעון. */
(function () {
  function connect(opts) {
    // opts: role, key, getToken(), onState(s), onEvent(ev), onMsg(m), onStatus(online)
    let ws = null, closed = false, delay = 400, online = false;
    const api = {
      send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); },
      get online() { return online; },
      close() { closed = true; if (ws) ws.close(); },
      drop() { if (ws) ws.close(); }, // לבדיקות: ניתוק שמפעיל חיבור מחדש
    };
    function open() {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${location.host}/ws`);
      ws.onopen = () => {
        delay = 400;
        ws.send(JSON.stringify({ t: 'hello', role: opts.role, key: opts.key, token: opts.getToken && opts.getToken() }));
      };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (m.t === 'hi') { online = true; opts.onStatus && opts.onStatus(true); }
        if (m.t === 'state') opts.onState && opts.onState(m.s);
        else if (m.t === 'ev') opts.onEvent && opts.onEvent(m.ev);
        if (opts.onMsg) opts.onMsg(m);
      };
      ws.onclose = () => {
        if (online) { online = false; opts.onStatus && opts.onStatus(false); }
        else if (!closed) opts.onStatus && opts.onStatus(false);
        if (!closed) { setTimeout(open, delay); delay = Math.min(delay * 1.6, 2500); }
      };
      ws.onerror = () => { try { ws.close(); } catch (_) {} };
    }
    open();
    return api;
  }
  // שעון משחק מקומי שמתיישר לפי שעון השרת
  function clock() {
    let base = 0, at = 0, running = false;
    return {
      set(s) { base = s.gameMs; at = performance.now(); running = s.phase === 'running'; },
      now() { return base + (running ? performance.now() - at : 0); },
    };
  }
  const fmt = (ms) => {
    ms = Math.max(0, Math.round(ms / 1000));
    return Math.floor(ms / 60) + ':' + String(ms % 60).padStart(2, '0');
  };
  window.Net = { connect, clock, fmt };
})();
