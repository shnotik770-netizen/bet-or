'use strict';
/*
 * אור על הפתח – שרת המשחק.
 * שרת יחיד: מגיש את /screen /play /host ומסנכרן מצב ב-WebSocket.
 * רץ ברשת המקומית בלבד. אין שום קריאה החוצה בזמן המשחק.
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const CONTENT = JSON.parse(fs.readFileSync(path.join(__dirname, 'content', 'content.json'), 'utf8'));
const TOTAL_STAGES = 8;
const MAX_FAMILIES = 10;
const INTRO_MS = 30000;

/* ---------- כתובת מקומית ---------- */
function lanIp() {
  if (process.env.PUBLIC_HOST) return process.env.PUBLIC_HOST;
  const cands = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) cands.push(i.address);
  }
  const pref = cands.find((a) => /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a));
  return pref || cands[0] || 'localhost';
}
const HOST_ADDR = lanIp();
const BASE_URL = process.env.PUBLIC_URL ? process.env.PUBLIC_URL.replace(/\/$/, '') : `http://${HOST_ADDR}:${PORT}`;
// אתר הדגמה ציבורי: דף /demo, משפחות מדומות שמתחרות, ומפתח המנחה נחשף רק לדף ההדגמה
const DEMO_SITE = process.env.DEMO_SITE === '1';
const DEMO_HUMANS = 5; // משפחות ראשונות מיועדות לטלפונים אמיתיים, והשאר "בוטים"

/* ---------- מצב המשחק ---------- */
const rid = (n = 6) => crypto.randomBytes(n).toString('hex');
/* ---------- משפחות מוגדרות מראש (אופציונלי): content/families.json ---------- */
const FAMILIES_FILE = process.env.FAMILIES_FILE
  ? path.resolve(process.env.FAMILIES_FILE) : path.join(__dirname, 'content', 'families.json');
const ICON_RE = /^[\w.\-]+\.(png|jpe?g|webp|svg)$/i;
function loadPresets() {
  try {
    const raw = JSON.parse(fs.readFileSync(FAMILIES_FILE, 'utf8'));
    const list = Array.isArray(raw) ? raw : raw.families;
    return (list || []).slice(0, MAX_FAMILIES).map((p, i) => ({
      name: nameOk(p.name, 22) || 'משפחה ' + (i + 1),
      nick: nameOk(p.nickname || p.nick || '', 24),
      color: Number.isInteger(p.color) && p.color >= 0 && p.color < 9 ? p.color : i,
      char: i,
      icon: typeof p.icon === 'string' && ICON_RE.test(p.icon) ? p.icon : null,
    }));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('קובץ המשפחות לא נקרא:', e.message);
    return [];
  }
}
const PRESETS = loadPresets();
function newFamily(b) {
  return {
    id: 'f' + rid(3), token: rid(12), name: b.name, nick: b.nick || '', icon: b.icon || null, preset: !!b.preset,
    color: b.color, char: b.char, connected: !!b.connected,
    lit: 0, stage: 1, awaiting: false, finishedMs: null, adjustMs: 0, hints: 0, skips: 0,
    times: [], stageStartMs: 0, stats: { drops: 0, flames: 0, sent: 0 }, vow: null,
  };
}
const seedFamilies = () => PRESETS.map((p, i) => {
  const f = newFamily(Object.assign({}, p, { preset: true }));
  if (DEMO_SITE && i >= DEMO_HUMANS) { f.bot = true; f.connected = true; f.nextAt = 0; }
  return f;
});

let S = freshState();

function freshState() {
  return {
    hostKey: process.env.HOST_KEY || rid(4),
    phase: 'lobby', // lobby | intro | running | paused | finished
    introAt: null,
    accMs: 0, // זמן משחק שנצבר
    runSince: null, // תחילת הקטע הרץ הנוכחי
    families: seedFamilies(),
    lastLine: null,
    finishOrder: [],
    clan: '',
    defaultIcon: null,
    alertText: 'ביקשו להזכיר לשמור על הילדים שלא יופיעו למטה',
    wishes: [],
    seq: 0,
  };
}

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (process.env.RESET === '1') return;
    S = Object.assign(freshState(), raw);
    if (process.env.HOST_KEY) S.hostKey = process.env.HOST_KEY;
    // אחרי הפעלה מחדש של השרת, משחק רץ מושהה, ושעון המשחק נשמר.
    if (S.phase === 'running') {
      S.accMs += Math.max(0, (S.savedAt || Date.now()) - (S.runSince || Date.now()));
      S.phase = 'paused';
      S.runSince = null;
    }
    if (!S.families.length && PRESETS.length) S.families = seedFamilies();
    S.families.forEach((f) => { f.connected = !!f.bot; });
  } catch (_) { /* מצב חדש */ }
}
let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 250);
}
function saveNow() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    S.savedAt = Date.now();
    fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(S));
    fs.renameSync(STATE_FILE + '.tmp', STATE_FILE);
  } catch (e) { console.error('שמירת מצב נכשלה:', e.message); }
}

const gameMs = () => S.accMs + (S.phase === 'running' && S.runSince ? Date.now() - S.runSince : 0);
const finalMs = (f) => (f.finishedMs == null ? null : f.finishedMs + (f.adjustMs || 0));

function lineFor(stageN) {
  const st = CONTENT.stages.find((s) => s.n === stageN);
  return st ? st.line : null;
}
const unverified = () => CONTENT.stages.filter((s) => !s.line.verified).map((s) => s.n);

/* ---------- בניית מצב לכל סוג לקוח ---------- */
function ranks() {
  const fin = S.families.filter((f) => f.finishedMs != null).sort((a, b) => finalMs(a) - finalMs(b));
  const map = {};
  fin.forEach((f, i) => { map[f.id] = i + 1; });
  return map;
}
function pubFamily(f, rk) {
  return {
    id: f.id, name: f.name, nick: f.nick || '', icon: f.icon ? '/families/' + f.icon : null, defIcon: !f.icon && S.defaultIcon ? '/families/' + S.defaultIcon : null, color: f.color, char: f.char,
    connected: !!f.connected, lit: f.lit, stage: f.stage,
    awaiting: !!f.awaiting, finished: f.finishedMs != null,
    finalMs: finalMs(f), rank: rk[f.id] || null,
    adjustMs: f.adjustMs || 0, hints: f.hints || 0, skips: f.skips || 0,
    stats: f.stats, stageStartMs: f.stageStartMs, times: f.times, vow: f.vow == null ? null : f.vow,
  };
}
function awards() {
  const top = (key, label, minV = 1) => {
    const v = S.families.map((f) => ({ id: f.id, v: key(f) }));
    const m = Math.max(0, ...v.map((x) => x.v));
    return m >= minV ? { label, value: m, ids: v.filter((x) => x.v === m).map((x) => x.id) } : null;
  };
  return {
    lit: top((f) => (f.stats.sent || 0), 'הַמִּשְׁפָּחָה שֶׁהֵאִירָה הֲכִי הַרְבֵּה'),
    gold: top((f) => f.stats.drops || 0, 'יְדַיִם זְהוּבוֹת (הֲכִי הַרְבֵּה טִפּוֹת)'),
  };
}
function checkFinish() {
  if (S.phase === 'running' && S.families.length && S.families.every((x) => x.finishedMs != null && !x.awaiting)) {
    S.accMs = gameMs(); S.runSince = null; S.phase = 'finished';
    emit({ kind: 'finish' });
  }
}
function baseState() {
  const rk = ranks();
  return {
    phase: S.phase, introAt: S.introAt, introMs: INTRO_MS,
    gameMs: gameMs(), serverNow: Date.now(),
    families: S.families.map((f) => pubFamily(f, rk)),
    lastLine: S.lastLine,
    alert: S.alert || null,
    clan: S.clan || '',
    wishes: (S.wishes || []).map((w) => { const fm = S.families.find((x) => x.id === w.fid); return { id: w.id, text: w.text, by: fm ? fm.name : w.by, fid: w.fid }; }),
    awards: S.phase === 'finished' ? awards() : null,
    max: MAX_FAMILIES, preset: true,
  };
}
function stateFor(client) {
  const st = baseState();
  if (client.role === 'host') {
    st.unverified = unverified();
    st.playUrl = BASE_URL + '/play';
    st.alertText = S.alertText || '';
    st.hasDefaultIcon = !!S.defaultIcon;
  }
  if (client.role === 'play') {
    const f = client.fid && S.families.find((x) => x.id === client.fid);
    const you = f ? st.families.find((x) => x.id === f.id) : null;
    const line = you && you.awaiting ? lineFor(you.lit) : null;
    return {
      phase: st.phase, introAt: st.introAt, gameMs: st.gameMs, serverNow: st.serverNow, max: MAX_FAMILIES, preset: true, alert: S.alert || null, clan: S.clan || '',
      you, youLine: line ? Object.assign({}, line, { n: you.lit }) : null,
      took: { chars: S.families.map((x) => x.char), colors: S.families.map((x) => x.color) },
      claimable: f ? [] : S.families.filter(claimOpen).map((x) => ({ id: x.id, name: x.name, nick: x.nick || '', icon: x.icon ? '/families/' + x.icon : null, color: x.color, char: x.char })),
      others: you ? S.families.filter((x) => x.id !== you.id).map((x) => ({ id: x.id, name: x.name, nick: x.nick || '', icon: x.icon ? '/families/' + x.icon : null, color: x.color, char: x.char, lit: x.lit, stage: x.stage, finished: x.finishedMs != null })) : [],
      rankInfo: you ? { rank: you.rank, total: S.families.filter((x) => x.finishedMs != null).length } : null,
    };
  }
  return st;
}

/* ---------- WebSocket ---------- */
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const clients = new Set();

const send = (c, obj) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(obj)); };
function pushState(c) { send(c, { t: 'state', s: stateFor(c) }); }
function broadcast() { S.seq++; for (const c of clients) if (c.ready) pushState(c); save(); }
function emit(ev, onlyRoles) {
  for (const c of clients) if (c.ready && (!onlyRoles || onlyRoles.includes(c.role))) send(c, { t: 'ev', ev });
}
// משפחה פתוחה לבחירה: לא מחוברת, או (לפני תחילת המשחק) עם פחות מ-2 טלפונים
function claimOpen(x) { return !x.connected || ((S.phase === 'lobby' || S.phase === 'intro') && familyClients(x.id).length < 2); }
function familyClients(id) { return [...clients].filter((c) => c.role === 'play' && c.fid === id); }
function refreshConn(id) {
  const f = S.families.find((x) => x.id === id);
  if (f) f.connected = familyClients(id).length > 0;
}

function completeStage(f, stage, by) {
  if (S.phase !== 'running') return false;
  if (f.finishedMs != null || stage !== f.stage) return false;
  const now = gameMs();
  f.times.push(now);
  f.lit += 1;
  f.stage += 1;
  f.stageStartMs = now;
  if (by === 'host') f.skips = (f.skips || 0) + 1;
  const line = lineFor(f.lit);
  if (f.lit >= TOTAL_STAGES) {
    f.finishedMs = now;
    f.awaiting = true; // מציגים את השורה האחרונה, ואז מסך סיום
    S.finishOrder.push(f.id);
  } else {
    f.awaiting = true;
  }
  S.lastLine = { famId: f.id, name: f.name, color: f.color, n: f.lit, text: line.text, ref: line.ref, status: line.status, verified: line.verified };
  emit({ kind: 'candle', id: f.id, n: f.lit, by: by || 'play', first: f.finishedMs != null && S.finishOrder[0] === f.id });
  return true;
}

function nameOk(n, max = 14) {
  n = String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
  return n;
}

function iconOk(v) { return typeof v === 'string' && ICON_RE.test(v) ? v : null; }

function onMessage(c, m) {
  if (!m || typeof m.t !== 'string') return;
  if (m.t === 'hello') {
    c.role = ['screen', 'host', 'play'].includes(m.role) ? m.role : null;
    if (!c.role) return c.ws.close();
    if (c.role === 'host' && m.key !== S.hostKey) { send(c, { t: 'err', code: 'badkey' }); return c.ws.close(); }
    if (c.role === 'play' && m.token) {
      const f = S.families.find((x) => x.token === m.token);
      if (f) { c.fid = f.id; f.connected = true; }
      else send(c, { t: 'badToken' });
    }
    c.ready = true;
    send(c, { t: 'hi', token: c.fid ? S.families.find((x) => x.id === c.fid).token : undefined });
    pushState(c);
    if (c.fid) broadcast();
    return;
  }
  if (!c.ready) return;

  if (c.role === 'play') return onPlay(c, m);
  if (c.role === 'host') return onHost(c, m);
}

function onPlay(c, m) {
  const me = c.fid && S.families.find((x) => x.id === c.fid);
  if (m.t === 'join' && !me) {
    return send(c, { t: 'err', code: 'presetOnly' });
    const name = nameOk(m.name);
    const color = Number(m.color), ch = Number(m.char);
    if (!name || !(color >= 0 && color < 9) || !(ch >= 0 && ch < 9)) return send(c, { t: 'err', code: 'invalid' });
    if (S.families.length >= MAX_FAMILIES) return send(c, { t: 'err', code: 'full' });
    if (S.families.some((x) => x.color === color || x.char === ch)) return send(c, { t: 'err', code: 'taken' });
    const f = newFamily({ name, color, char: ch, connected: true });
    S.families.push(f);
    c.fid = f.id;
    send(c, { t: 'hi', token: f.token });
    return broadcast();
  }
  if (m.t === 'claim' && !me) {
    const f = S.families.find((x) => x.id === m.id);
    if (!f || !claimOpen(f)) return send(c, { t: 'err', code: 'notClaimable' });
    if (!f.connected || !familyClients(f.id).length) f.token = rid(12); // טלפון שני משתף את אותו קוד
    f.connected = true;
    c.fid = f.id;
    send(c, { t: 'hi', token: f.token });
    return broadcast();
  }
  if (!me) return;
  if (m.t === 'stageDone') {
    if (completeStage(me, Number(m.stage), 'play')) broadcast();
    else pushState(c);
  } else if (m.t === 'next') {
    if (me.awaiting) { me.awaiting = false; checkFinish(); broadcast(); }
  } else if (m.t === 'wish') {
    const text = nameOk(m.text, 90);
    S.wishes = S.wishes || [];
    if (!text || S.phase === 'finished') return send(c, { t: 'err', code: 'notNow' });
    if (S.wishes.filter((w) => w.fid === me.id).length >= 6) return send(c, { t: 'err', code: 'wishLimit' });
    if (S.wishes.length >= 100) return send(c, { t: 'err', code: 'full' });
    S.wishes.push({ id: rid(4), fid: me.id, by: me.name, text });
    send(c, { t: 'ev', ev: { type: 'wishOk' } });
    return broadcast();
  } else if (m.t === 'leave') {
    const others = familyClients(me.id).filter((x) => x !== c).length;
    if (!others) { me.token = rid(12); me.connected = false; }
    c.fid = null;
    send(c, { t: 'kicked' });
    return broadcast();
  } else if (m.t === 'editMe') {
    const n = nameOk(m.name, 22); if (n) me.name = n;
    if (typeof m.nick === 'string') me.nick = nameOk(m.nick, 24);
    if (m.icon === null) me.icon = null; else if (m.icon !== undefined) me.icon = iconOk(m.icon);
    broadcast();
  } else if (m.t === 'vow') {
    const n = (CONTENT.hiddurim && CONTENT.hiddurim.items || []).length;
    if (me.finishedMs != null || S.phase === 'finished') { const i = Number(m.i); if (Number.isInteger(i) && i >= 0 && i < n) { me.vow = i; broadcast(); } }
  } else if (m.t === 'stat') {
    if (m.kind === 'drop') me.stats.drops++;
    if (m.kind === 'flame') me.stats.flames++;
    save();
  } else if (m.t === 'gift' || m.t === 'flame') {
    if (S.phase !== 'running') return;
    const to = S.families.find((x) => x.id === m.to);
    if (!to || to.id === me.id || to.finishedMs != null) return;
    if (m.t === 'gift') {
      if (me.stage !== 7) return;
      if (m.kind === 'hint') familyClients(to.id).forEach((p) => send(p, { t: 'hint', stage: to.stage }));
      else to.adjustMs = (to.adjustMs || 0) - 10000;
      familyClients(to.id).forEach((p) => send(p, { t: 'gift', from: me.name, kind: m.kind === 'hint' ? 'hint' : 'time' }));
      me.stats.sent = (me.stats.sent || 0) + 1;
      emit({ kind: 'beam', type: 'gift', from: me.id, to: to.id });
    } else {
      if (me.stage !== 8 || to.lit >= 7) return;
      to.adjustMs = (to.adjustMs || 0) - 15000;
      familyClients(to.id).forEach((p) => send(p, { t: 'gift', from: me.name, kind: 'flame' }));
      me.stats.sent = (me.stats.sent || 0) + 1;
      emit({ kind: 'beam', type: 'flame', from: me.id, to: to.id });
    }
    broadcast();
  } else if (m.t === 'ping') {
    send(c, { t: 'pong', serverNow: Date.now(), gameMs: gameMs() });
  }
}

function onHost(c, m) {
  if (m.t !== 'h') return;
  const f = m.id && S.families.find((x) => x.id === m.id);
  switch (m.a) {
    case 'intro':
      if (S.phase === 'lobby') { S.phase = 'intro'; S.introAt = Date.now(); }
      break;
    case 'start':
      if (S.phase === 'lobby' || S.phase === 'intro') {
        if (!S.families.length) return send(c, { t: 'err', code: 'nofamilies' });
        S.phase = 'running'; S.accMs = 0; S.runSince = Date.now();
        S.families.forEach((x) => { x.stageStartMs = 0; });
        emit({ kind: 'start' });
      }
      break;
    case 'finish':
      if (S.phase === 'running' || S.phase === 'paused') { S.accMs = gameMs(); S.runSince = null; S.phase = 'finished'; emit({ kind: 'finish' }); }
      break;
    case 'pause':
      if (S.phase === 'running') { S.accMs = gameMs(); S.runSince = null; S.phase = 'paused'; }
      break;
    case 'resume':
      if (S.phase === 'paused') { S.phase = 'running'; S.runSince = Date.now(); }
      break;
    case 'hint':
      if (f) { f.hints = (f.hints || 0) + 1; familyClients(f.id).forEach((p) => send(p, { t: 'hint', stage: f.stage })); }
      break;
    case 'skip':
      if (f) completeStage(f, f.stage, 'host');
      break;
    case 'adjust':
      if (f) f.adjustMs = (f.adjustMs || 0) + Math.round(Number(m.sec) || 0) * 1000;
      break;
    case 'rename':
      if (f) { const n = nameOk(m.name, 22); if (n) f.name = n; if (typeof m.nick === 'string') f.nick = nameOk(m.nick, 24); }
      break;
    case 'release':
      if (f) {
        familyClients(f.id).forEach((p) => { send(p, { t: 'kicked' }); p.fid = null; });
        f.token = rid(12); f.connected = false;
      }
      break;
    case 'addFam': {
      if (!(S.phase === 'lobby' || S.phase === 'intro')) return send(c, { t: 'err', code: 'notNow' });
      if (S.families.length >= MAX_FAMILIES) return send(c, { t: 'err', code: 'full' });
      const name = nameOk(m.name, 22);
      if (!name) return send(c, { t: 'err', code: 'invalid' });
      const used = (k) => S.families.map((x) => x[k]);
      const free = (k) => { for (let i = 0; i < (k === 'color' ? 10 : 9); i++) if (!used(k).includes(i)) return i; return 0; };
      const color = Number.isInteger(m.color) && m.color >= 0 && m.color < 10 ? m.color : free('color');
      const ch = Number.isInteger(m.char) && m.char >= 0 && m.char < 9 ? m.char : free('char');
      S.families.push(newFamily({ name, nick: nameOk(m.nick || '', 24), color, char: ch, icon: iconOk(m.icon), preset: true }));
      break;
    }
    case 'editFam':
      if (f) {
        const n = nameOk(m.name, 22); if (n) f.name = n;
        if (typeof m.nick === 'string') f.nick = nameOk(m.nick, 24);
        if (Number.isInteger(m.color) && m.color >= 0 && m.color < 10) f.color = m.color;
        if (Number.isInteger(m.char) && m.char >= 0 && m.char < 9) f.char = m.char;
        if (m.icon === null) f.icon = null; else if (m.icon !== undefined) f.icon = iconOk(m.icon);
      }
      break;
    case 'move':
      if (f && (S.phase === 'lobby' || S.phase === 'intro')) {
        const i = S.families.indexOf(f), j = i + (m.dir === 'up' ? -1 : 1);
        if (j >= 0 && j < S.families.length) { S.families[i] = S.families[j]; S.families[j] = f; }
      }
      break;
    case 'alert':
      { const text = nameOk(m.text, 200) || S.alertText; if (!text) return send(c, { t: 'err', code: 'invalid' }); S.alert = { id: rid(4), text }; }
      break;
    case 'setAlertText':
      S.alertText = nameOk(m.text, 200);
      if (S.alert && S.alertText) S.alert.text = S.alertText;
      break;
    case 'alertOff':
      S.alert = null;
      break;
    case 'setup': {
      // משחק חדש עם משפחות חדשות: המנחה מזין שמות, כולן מקבלות לוגו כללי אחיד
      const names = (Array.isArray(m.names) ? m.names : []).map((n) => nameOk(n, 22)).filter(Boolean).slice(0, MAX_FAMILIES);
      if (!names.length) return send(c, { t: 'err', code: 'invalid' });
      clients.forEach((p) => { if (p.role === 'play') { send(p, { t: 'kicked' }); p.fid = null; } });
      const key = S.hostKey;
      const prevAlert = S.alertText, prevDef = S.defaultIcon;
      S = freshState(); S.hostKey = key; S.families = [];
      S.defaultIcon = prevDef; S.clan = nameOk(m.clan, 30); S.alertText = nameOk(m.alertText, 200) || prevAlert;
      names.forEach((name, i) => S.families.push(newFamily({ name, color: i % 10, char: i % 9, preset: true })));
      break;
    }
    case 'setDefaultIcon':
      S.defaultIcon = m.icon === null ? null : iconOk(m.icon);
      break;
    case 'delWish':
      S.wishes = (S.wishes || []).filter((w) => w.id !== m.wid);
      break;
    case 'newGame': {
      S.wishes = [];
      clients.forEach((p) => { if (p.role === 'play') send(p, { t: 'reset' }); });
      S.families.forEach((x) => Object.assign(x, { lit: 0, stage: 1, awaiting: false, finishedMs: null, adjustMs: 0, hints: 0, skips: 0, times: [], stageStartMs: 0, stats: { drops: 0, flames: 0, sent: 0 }, vow: null }));
      Object.assign(S, { phase: 'lobby', introAt: null, accMs: 0, runSince: null, lastLine: null, finishOrder: [] });
      break;
    }
    case 'remove':
      if (f && (S.phase === 'lobby' || S.phase === 'intro')) {
        familyClients(f.id).forEach((p) => { send(p, { t: 'kicked' }); p.fid = null; });
        S.families = S.families.filter((x) => x.id !== f.id);
      }
      break;
    case 'reset':
      if (m.confirm === true) {
        const key = S.hostKey;
        clients.forEach((p) => { if (p.role === 'play') { send(p, { t: 'kicked' }); p.fid = null; } });
        S = freshState(); S.hostKey = key;
      }
      break;
    default: return;
  }
  checkFinish();
  broadcast();
}

wss.on('connection', (ws) => {
  const c = { ws, role: null, ready: false, fid: null, alive: true };
  clients.add(c);
  ws.on('pong', () => { c.alive = true; });
  ws.on('message', (d) => { try { onMessage(c, JSON.parse(d)); } catch (e) { console.error('הודעה פגומה', e.message); } });
  ws.on('close', () => {
    clients.delete(c);
    if (c.fid) { refreshConn(c.fid); broadcast(); }
  });
  ws.on('error', () => {});
});
setInterval(() => {
  for (const c of clients) {
    if (!c.alive) { c.ws.terminate(); continue; }
    c.alive = false; try { c.ws.ping(); } catch (_) {}
  }
}, 10000);
// מסנכרן שעון לכל הלקוחות מדי כמה שניות
// משפחות מדומות באתר ההדגמה: מתקדמות מעצמן בקצב אקראי
if (DEMO_SITE) {
  setInterval(() => {
    if (S.phase !== 'running') return;
    let changed = false;
    for (const f of S.families) {
      if (!f.bot || f.finishedMs != null) continue;
      if (!f.nextAt) f.nextAt = Date.now() + 9000 + Math.random() * 14000;
      if (Date.now() >= f.nextAt && completeStage(f, f.stage, 'bot')) {
        f.awaiting = false; f.nextAt = Date.now() + 9000 + Math.random() * 16000; changed = true;
      }
    }
    if (changed) broadcast();
  }, 1000);
}
setInterval(() => { if (S.phase === 'running') for (const c of clients) if (c.ready && c.role !== 'play') pushState(c); }, 5000);

/* ---------- HTTP ---------- */
const isLoopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const pub = path.join(__dirname, 'public');
const ICON_DIR = path.join(DATA_DIR, 'icons');
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
// העלאת אייקון למשפחה (מנחה בלבד): גוף הבקשה הוא קובץ התמונה עצמו
app.post('/api/icon', express.raw({ type: Object.keys(EXT), limit: '600kb' }), (req, res) => {
  const okTok = req.query.token && S.families.some((x) => x.token === req.query.token);
  if (req.query.key !== S.hostKey && !okTok) return res.status(403).json({ error: 'badkey' });
  const ext = EXT[req.headers['content-type']];
  if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'type' });
  const name = rid(5) + '.' + ext;
  fs.mkdirSync(ICON_DIR, { recursive: true });
  fs.writeFileSync(path.join(ICON_DIR, name), req.body);
  res.json({ icon: name });
});
app.use('/families', express.static(ICON_DIR, { index: false }));
app.disable('x-powered-by');
app.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.get('/api/content', (req, res) => res.json(CONTENT));
app.get('/api/info', (req, res) => res.json({ playUrl: BASE_URL + '/play', screenUrl: BASE_URL + '/screen' }));
app.get('/api/qr/play.svg', async (req, res) => {
  res.type('image/svg+xml').send(await QRCode.toString(BASE_URL + '/play', { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }));
});
// QR של המנחה: רק מהמחשב שמריץ את השרת
app.get('/api/qr/host.svg', async (req, res) => {
  if (!isLoopback(req)) return res.status(403).end();
  res.type('image/svg+xml').send(await QRCode.toString(`${BASE_URL}/host?key=${S.hostKey}`, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }));
});
app.get('/api/host-url', (req, res) => {
  if (!isLoopback(req)) return res.status(403).end();
  res.json({ url: `${BASE_URL}/host?key=${S.hostKey}` });
});
for (const p of ['screen', 'play', 'host']) {
  app.get('/' + p, (req, res) => res.sendFile(path.join(pub, p, 'index.html')));
}
app.get('/demo', (req, res) => res.sendFile(path.join(pub, 'demo', 'index.html')));
app.get('/api/demo-key', (req, res) => (DEMO_SITE ? res.json({ key: S.hostKey }) : res.status(404).end()));
app.get('/', (req, res) => (DEMO_SITE ? res.redirect('/demo') : res.sendFile(path.join(pub, 'home', 'index.html'))));
app.use(express.static(pub, { index: false }));

load();
saveNow();
server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  אור על הפתח – השרת פועל\n');
  console.log('  מסך גדול : ' + BASE_URL + '/screen');
  console.log('  משפחות   : ' + BASE_URL + '/play');
  console.log('  מנחה     : ' + BASE_URL + '/host?key=' + S.hostKey);
  console.log('  (במסך הגדול: לחיצה על H מציגה QR למנחה)\n');
  PRESETS.filter((p) => p.icon && !fs.existsSync(path.join(pub, 'families', p.icon))).forEach((p) => console.log(`  ⚠ חסר קובץ אייקון: public/families/${p.icon} (${p.name})`));
  if (PRESETS.length) console.log(`  משפחות מוגדרות מראש: ${PRESETS.length} (${path.basename(FAMILIES_FILE)})\n`);
  const u = unverified();
  if (u.length) console.log(`  ⚠ ${u.length} שורות מהשיחה (שלבים ${u.join(',')}) טרם אומתו מול המקור. ראו CONTENT.md\n`);
});
const bye = () => { saveNow(); process.exit(0); };
process.on('SIGINT', bye); process.on('SIGTERM', bye);
module.exports = { server, S: () => S };
