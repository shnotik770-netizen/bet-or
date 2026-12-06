/* שמע מסונתז ב-WebAudio: כלי נגינה בלבד, בלי קול שר ובלי קבצים. הלחן מקורי, בסולם מודאלי בסגנון חנוכה (לא ציטוט של לחן קיים). */
(function () {
  let ctx = null, master = null, musicGain = null, musicOn = false, musicTimer = null, step = 0, nextT = 0, mode = 'calm';
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.0; musicGain.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // תו בסגנון תיבת נגינה: סינוס + אוברטון, דעיכה מהירה
  function bell(freq, t, dur = 0.9, vol = 0.18, dest) {
    const c = ensure(); if (!c) return;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(dest || master);
    [[1, 1], [2.01, 0.35], [3.98, 0.12]].forEach(([m, a]) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m;
      const og = c.createGain(); og.gain.value = a; o.connect(og); og.connect(g);
      o.start(t); o.stop(t + dur + 0.05);
    });
  }
  function pluck(freq, t, dur = 0.5, vol = 0.12, type = 'triangle', dest) {
    const c = ensure(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  const Sfx = {
    unlock() { return !!ensure(); },
    get ready() { return !!ctx && ctx.state === 'running'; },
    tap() { const c = ensure(); if (!c) return; pluck(660, c.currentTime, 0.12, 0.08, 'sine'); },
    move() { const c = ensure(); if (!c) return; pluck(520, c.currentTime, 0.08, 0.05, 'sine'); },
    land() { const c = ensure(); if (!c) return; const t = c.currentTime; pluck(196, t, 0.25, 0.16, 'triangle'); bell(392, t + 0.02, 0.5, 0.1); },
    good() { const c = ensure(); if (!c) return; const t = c.currentTime; bell(587, t, 0.5, 0.14); bell(784, t + 0.09, 0.7, 0.14); },
    wrong() { const c = ensure(); if (!c) return; const t = c.currentTime; pluck(220, t, 0.28, 0.14, 'sawtooth'); pluck(165, t + 0.13, 0.4, 0.14, 'sawtooth'); },
    bonus() { const c = ensure(); if (!c) return; const t = c.currentTime; [523, 659, 784, 1047].forEach((f, i) => bell(f, t + i * 0.08, 0.9, 0.14)); },
    // הדלקת נר: עולה בגובה לפי מספר הנר
    candle(n) {
      const c = ensure(); if (!c) return; const t = c.currentTime;
      const sc = [62, 63, 66, 67, 69, 70, 72, 74];
      const f = mtof(sc[Math.max(0, Math.min(7, n - 1))] + 12);
      pluck(mtof(40), t, 0.5, 0.1, 'sine');
      bell(f, t, 1.4, 0.2); bell(f * 1.5, t + 0.1, 1.2, 0.1);
      // חיכוך קצר של הצתה
      const nb = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      const s = c.createBufferSource(); s.buffer = nb;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500;
      const g = c.createGain(); g.gain.value = 0.12; s.connect(hp); hp.connect(g); g.connect(master); s.start(t);
    },
    fanfare() {
      const c = ensure(); if (!c) return; const t = c.currentTime;
      [[62, 0], [66, .14], [69, .28], [74, .42], [78, .64], [81, .8], [86, 1.0]].forEach(([m, d]) => { bell(mtof(m + 12), t + d, 1.6, 0.16); pluck(mtof(m), t + d, .5, .06); });
    },
  };

  /* ---- מוזיקה: לחן מודאלי חוזר + בס ---- */
  const MEL = [62, 63, 66, 67, 69, 67, 66, 63, 62, 63, 66, 69, 70, 69, 67, 66, 67, 69, 70, 72, 70, 69, 67, 66, 63, 66, 67, 69, 67, 66, 63, 62];
  const BASS = [38, 38, 45, 45, 38, 38, 46, 45];
  function schedule() {
    if (!musicOn || !ctx) return;
    const dt = mode === 'fast' ? 0.2 : mode === 'epic' ? 0.24 : 0.3;
    while (nextT < ctx.currentTime + 0.4) {
      const i = step % MEL.length;
      const vol = mode === 'calm' ? 0.07 : 0.1;
      bell(mtof(MEL[i] + 12), nextT, 0.8, vol, musicGain);
      if (i % 4 === 0) pluck(mtof(BASS[(i / 4) % BASS.length]), nextT, dt * 3.6, 0.11, 'triangle', musicGain);
      if (mode !== 'calm' && i % 2 === 1) pluck(mtof(MEL[i] - 12), nextT, 0.15, 0.04, 'triangle', musicGain);
      nextT += dt; step++;
    }
  }
  const Music = {
    start(m) {
      const c = ensure(); if (!c) return;
      mode = m || 'calm';
      musicGain.gain.cancelScheduledValues(c.currentTime);
      musicGain.gain.linearRampToValueAtTime(1, c.currentTime + 1.2);
      if (!musicOn) { musicOn = true; step = 0; nextT = c.currentTime + 0.1; musicTimer = setInterval(schedule, 120); }
    },
    setMode(m) { mode = m; },
    stop() {
      if (!ctx) return;
      musicGain.gain.cancelScheduledValues(ctx.currentTime);
      musicGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.0);
      musicOn = false; clearInterval(musicTimer);
    },
    get on() { return musicOn; },
  };
  window.Sfx = Sfx; window.Music = Music;
})();
