'use strict';
/* =====================================================================
   העלאת טפסים חדשים.
   מעלים PDF או תמונה של טופס. האתר מזהה בו שורות כתיבה, תיבות סימון ותאים ריקים
   בטבלאות, מציע אותם כשדות, ומאפשר להוסיף/למחוק שדות. אחר כך ממלאים אותו כמו שאר
   הטפסים, ומפיקים PDF. הקובץ לא נשלח לשום מקום: הוא נשמר רק בדפדפן הזה (IndexedDB).
   הקובץ הזה משתמש במשתנים הגלובליים של index.html (FORMS, db, save, go, esc ...).
   ===================================================================== */

const PAGE_W = 1240;      // רוחב עמוד לעיבוד (≈150dpi ל-A4)
const MAX_PAGES = 12;
const CX = {editing:false, tool:'del', cellMode:'mark', undo:[]};   // מצב המסך

// מסך מילוי נפתח תמיד במצב מילוי (לא עריכה)
const goBase = go;
go = function(v){ if(v.name === 'fill' && view.name !== 'fill') CX.editing = false; return goBase(v); };

/* ---------- אחסון מקומי (IndexedDB) ---------- */
const IDBX = {
  db: null,
  open(){
    if(this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('tfasim-forms', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('forms', {keyPath:'id'});
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  run(mode, fn){
    return this.open().then(db => new Promise((res, rej) => {
      const tx = db.transaction('forms', mode); const req = fn(tx.objectStore('forms'));
      tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    }));
  },
  all(){ return this.run('readonly', st => st.getAll()); },
  put(rec){ return this.run('readwrite', st => st.put(rec)); },
  del(id){ return this.run('readwrite', st => st.delete(id)); },
};

function customFormObj(rec){
  const i = FORMS.findIndex(f => f.id === rec.id);
  if(i >= 0 && FORMS[i].scan) FORMS[i].scan.pages.forEach(u => URL.revokeObjectURL(u));
  const f = {id: rec.id, custom: true, rec, title: rec.title, source: 'הועלה למכשיר הזה', tags: ['הועלה', rec.title],
    intro: [], sub: '', blocks: [], fields: rec.fields,
    scan: {dir: '', pages: rec.pages.map(pg => URL.createObjectURL(pg.blob)), f: {}, fs: 10, blank: 'custom'}};
  if(i >= 0) FORMS[i] = f; else FORMS.push(f);
  return f;
}
IDBX.all().then(list => {
  list.sort((a, b) => a.created - b.created).forEach(customFormObj);
  if(typeof view !== 'undefined' && view.name === 'home') render();
}).catch(() => {});   // אחסון לא זמין (למשל גלישה פרטית): טפסים שהועלו יחיו עד סגירת הדף

async function persist(f){
  try{ await IDBX.put(f.rec); return true; }catch(err){ return false; }
}

/* ---------- ממשק בדף הבית ---------- */
function uploadCard(){
  return `<div class="card upl"><h2>העלאת טופס חדש</h2>
    <p class="muted">מעלים קובץ PDF או תמונה של טופס. האתר מזהה בו שורות כתיבה, תיבות סימון ותאים ריקים בטבלאות, ואפשר להוסיף או למחוק שדות. אחר כך ממלאים אותו כמו שאר הטפסים ומפיקים PDF.
    הקובץ לא נשלח לשום מקום ונשמר רק במכשיר הזה.</p>
    <label class="btn">בחירת קובץ…<input type="file" id="upl" accept="application/pdf,image/*" hidden></label>
    <div id="uplStatus" class="muted" role="status" style="margin-top:8px"></div></div>`;
}
function customCardButtons(f){
  return `<div class="row blank"><span class="muted">טופס שהועלה:</span>
    <button class="btn ghost small" data-act="cxEditForm" data-id="${f.id}">עריכת שדות</button>
    <button class="btn danger small" data-act="cxDelForm" data-id="${f.id}">מחיקת הטופס</button></div>`;
}

/* ---------- טעינת pdf.js (מקומי) ---------- */
let pdfjsReady = null;
function loadPdfJs(){
  if(window.pdfjsLib) return Promise.resolve();
  return pdfjsReady || (pdfjsReady = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'vendor/pdf.min.js';
    s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; res(); };
    s.onerror = () => rej(new Error('pdf.js'));
    document.head.append(s);
  }));
}

/* ---------- עיבוד תמונה: ניקוי תאורה ויישור ---------- */
function enhancePhoto(c){
  const w = c.width, h = c.height, ctx = c.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h), d = img.data, n = w*h;
  const lum = new Uint8Array(n);
  for(let i = 0, j = 0; j < n; i += 4, j++) lum[j] = (d[i]*299 + d[i+1]*587 + d[i+2]*114) / 1000;
  const B = 24, bw = Math.ceil(w/B), bh = Math.ceil(h/B);
  let bg = new Float32Array(bw*bh);
  for(let by = 0; by < bh; by++) for(let bx = 0; bx < bw; bx++){
    let m = 0; const y1 = Math.min(h, (by+1)*B), x1 = Math.min(w, (bx+1)*B);
    for(let y = by*B; y < y1; y += 2){ const r = y*w; for(let x = bx*B; x < x1; x += 2){ const v = lum[r+x]; if(v > m) m = v; } }
    bg[by*bw+bx] = m;
  }
  const spread = (a, rad, pick) => { const o = new Float32Array(a.length);
    for(let y = 0; y < bh; y++) for(let x = 0; x < bw; x++){ let acc = pick === 'max' ? 0 : 0, k = 0;
      for(let dy = -rad; dy <= rad; dy++) for(let dx = -rad; dx <= rad; dx++){ const yy = y+dy, xx = x+dx; if(yy < 0 || xx < 0 || yy >= bh || xx >= bw) continue;
        const v = a[yy*bw+xx]; if(pick === 'max'){ if(v > acc) acc = v; } else { acc += v; k++; } }
      o[y*bw+x] = pick === 'max' ? acc : acc / k; }
    return o; };
  bg = spread(spread(bg, 2, 'max'), 2, 'avg');
  for(let y = 0; y < h; y++){
    const by = Math.min(bh-1, (y/B)|0);
    for(let x = 0; x < w; x++){
      const b = bg[by*bw + Math.min(bw-1, (x/B)|0)] || 255;
      let v = lum[y*w+x] / Math.max(b, 40) * 255; v = (v - 70) / (235 - 70); v = v < 0 ? 0 : v > 1 ? 1 : v;
      const o = (y*w+x)*4; d[o] = d[o+1] = d[o+2] = v*255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const ang = skewAngle(c);
  if(Math.abs(ang) > 0.15) rotateCanvas(c, ang);
}
function skewAngle(c){   // זווית הטיה (מעלות): מחפשת את הזווית שבה שורות הטקסט הכי "חדות"
  const sw = 700, sh = Math.round(c.height * sw / c.width), s = document.createElement('canvas'); s.width = sw; s.height = sh;
  s.getContext('2d').drawImage(c, 0, 0, sw, sh);
  const d = s.getContext('2d').getImageData(0, 0, sw, sh).data, xs = [], ys = [];
  for(let y = 0; y < sh; y++) for(let x = 0; x < sw; x++) if(d[(y*sw+x)*4] < 120){ xs.push(x); ys.push(y); }
  if(xs.length < 500) return 0;
  let best = 0, bestScore = -1;
  for(let a = -4; a <= 4.001; a += 0.2){
    const t = Math.tan(a*Math.PI/180), hist = new Float32Array(sh*2 + 400);
    for(let i = 0; i < xs.length; i++){ const yy = Math.round(ys[i] + (xs[i] - sw/2)*t) + 200; if(yy >= 0 && yy < hist.length) hist[yy]++; }
    let sc = 0; for(let i = 0; i < hist.length; i++) sc += hist[i]*hist[i];
    if(sc > bestScore){ bestScore = sc; best = a; }
  }
  return best;
}
function rotateCanvas(c, deg){   // מסובב את הקנבס במקום; השוליים נשארים לבנים
  const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
  const x = t.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height);
  x.translate(t.width/2, t.height/2); x.rotate(deg*Math.PI/180); x.drawImage(c, -c.width/2, -c.height/2);
  const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(t, 0, 0);
}
function rotate90(c){
  const t = document.createElement('canvas'); t.width = c.height; t.height = c.width;
  const x = t.getContext('2d'); x.translate(t.width/2, t.height/2); x.rotate(Math.PI/2); x.drawImage(c, -c.width/2, -c.height/2);
  return t;
}

/* ---------- זיהוי שדות בעמוד ---------- */
function findRuns(get, n, minLen, maxGap){
  const out = []; let s = -1, last = -1;
  for(let i = 0; i < n; i++){
    if(get(i)){ if(s < 0) s = i; last = i; }
    else if(s >= 0 && i - last > maxGap){ if(last - s + 1 >= minLen) out.push([s, last]); s = -1; }
  }
  if(s >= 0 && last - s + 1 >= minLen) out.push([s, last]);
  return out;
}
function detectFields(c, photo){   // photo: צילום/סריקה, שבו קווים מעוותים ולכן לא מזהים שורות כתיבה
  const W = c.width, H = c.height, px = c.getContext('2d').getImageData(0, 0, W, H).data;
  const gray = new Uint8Array(W*H), ink = new Uint8Array(W*H), ink2 = new Uint8Array(W*H);
  for(let i = 0, j = 0; j < W*H; i += 4, j++){ const g = (px[i]*299 + px[i+1]*587 + px[i+2]*114) / 1000; gray[j] = g; ink[j] = g < 165 ? 1 : 0; ink2[j] = g < 200 ? 1 : 0; }
  /* 1. קווים אופקיים (שורות כתיבה וגבולות טבלה) */
  const minLen = Math.round(W*0.045), segs = [];
  for(let y = 0; y < H; y++) for(const [a, b] of findRuns(x => ink[y*W+x], W, minLen, 2)) segs.push([y, a, b]);
  const lines = []; let active = [];
  for(const [y, a, b] of segs){
    const hit = active.find(l => y - l.y2 <= 2 && Math.min(b, l.x2) - Math.max(a, l.x1) > 0.5*Math.min(b - a, l.x2 - l.x1));
    if(hit){ hit.y2 = y; hit.x1 = Math.min(hit.x1, a); hit.x2 = Math.max(hit.x2, b); }
    else { const l = {y1: y, y2: y, x1: a, x2: b}; lines.push(l); active.push(l); }
    if(active.length > 400) active = active.filter(l => y - l.y2 <= 2);
  }
  const hl = lines.filter(l => l.y2 - l.y1 <= 8).map(l => ({y: (l.y1 + l.y2)/2, x1: l.x1, x2: l.x2}));
  /* 2. שדות של ריבועים קטנים (תאריך, ת.ז., טלפון): סימני הפרדה אנכיים קצרים, באותו גובה ובמרווחים קבועים */
  const ticks = [];
  for(let x = 0; x < W; x++){
    for(const [a, b] of findRuns(y => ink[y*W+x], H, 16, 1)){
      if(b - a + 1 > 60) continue;
      const last = ticks[ticks.length-1];
      if(last && Math.abs(last.y2 - b) <= 2 && x - last.x2 <= 2 && Math.abs(last.y1 - a) <= 3) { last.x2 = x; }
      else ticks.push({x1: x, x2: x, y1: a, y2: b});
    }
  }
  const combs = [], byBottom = new Map();
  for(const tk of ticks){ if(tk.x2 - tk.x1 > 4) continue; const key = Math.round(tk.y2 / 4); (byBottom.get(key) || byBottom.set(key, []).get(key)).push(tk); }
  for(const list of byBottom.values()){
    list.sort((a, b) => a.x1 - b.x1);
    let run = [];
    const flush = () => {
      if(run.length >= 5){
        const xs = run.map(r => (r.x1 + r.x2)/2), gaps = xs.slice(1).map((v, i) => v - xs[i]), med = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
        if(med >= 12 && med <= 70 && gaps.filter(g => Math.abs(g/med - Math.round(g/med)) < 0.25).length >= 0.7*gaps.length){
          const top = Math.min(...run.map(r => r.y1)), bot = Math.max(...run.map(r => r.y2));
          combs.push({xs, x1: xs[0] - med, x2: xs[xs.length-1] + med, y1: top, y2: bot, med});
        }
      }
      run = [];
    };
    for(const tk of list){
      if(run.length){ const g = tk.x1 - run[run.length-1].x2, prev = run.length > 1 ? run[run.length-1].x1 - run[run.length-2].x1 : 0;
        if(g > 90 || (prev && g > 3.2*prev)) flush(); }
      run.push(tk);
    }
    flush();
  }
  /* 3. אזורים לבנים סגורים: תיבות סימון ותאים ריקים */
  const wall = new Uint8Array(W*H);
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const j = y*W+x; if(ink2[j]){ wall[j] = 1; if(x+1 < W) wall[j+1] = 1; if(y+1 < H) wall[j+W] = 1; } }
  const lab = new Int32Array(W*H), q = new Int32Array(W*H), regions = [];
  let id = 0;
  for(let s = 0; s < W*H; s++){
    if(wall[s] || lab[s]) continue;
    id++; let qh = 0, qt = 0; q[qt++] = s; lab[s] = id;
    let x1 = W, y1 = H, x2 = 0, y2 = 0, area = 0, sum = 0, edge = false;
    while(qh < qt){
      const p = q[qh++], y = (p / W) | 0, x = p - y*W;
      area++; sum += gray[p]; if(x < x1) x1 = x; if(x > x2) x2 = x; if(y < y1) y1 = y; if(y > y2) y2 = y;
      if(x === 0 || y === 0 || x === W-1 || y === H-1) edge = true;
      if(x > 0 && !wall[p-1] && !lab[p-1]){ lab[p-1] = id; q[qt++] = p-1; }
      if(x < W-1 && !wall[p+1] && !lab[p+1]){ lab[p+1] = id; q[qt++] = p+1; }
      if(y > 0 && !wall[p-W] && !lab[p-W]){ lab[p-W] = id; q[qt++] = p-W; }
      if(y < H-1 && !wall[p+W] && !lab[p+W]){ lab[p+W] = id; q[qt++] = p+W; }
    }
    if(!edge && area >= 60) regions.push({x1, y1, x2, y2, w: x2-x1+1, h: y2-y1+1, area, mean: sum/area});
  }
  const innerInk = r => { let n = 0; for(let y = r.y1 + 4; y <= r.y2 - 4; y++) for(let x = r.x1 + 4; x <= r.x2 - 4; x++) n += ink2[y*W+x]; return n; };
  const inComb = r => combs.some(cb => Math.min(r.x2, cb.x2) - Math.max(r.x1, cb.x1) > 0.3*r.w && Math.min(r.y2, cb.y2) - Math.max(r.y1, cb.y1) > 0.3*r.h);
  const found = [];
  for(const r of regions){
    const fill = r.area / (r.w*r.h);
    if(r.w >= 12 && r.w <= 56 && r.h >= 9 && r.h <= 56 && r.w/r.h > 0.75 && r.w/r.h < 1.65 && fill > 0.85){ if(!inComb(r)) found.push({t:'mark', ...r}); continue; }
    if(r.w >= 34 && r.h >= 22 && r.w <= 0.8*W && r.h <= 0.5*H && r.mean > 236 && fill > 0.9 && innerInk(r) <= 6 && !inComb(r))
      found.push({t: (r.w > 0.5*W && r.h > 0.05*H) ? 'text' : 'cell?', ...r});
  }
  for(const cb of combs) found.push({t:'text', comb: cb.xs.concat([cb.xs[cb.xs.length-1] + cb.med]).map(v => +(v/W*100).toFixed(2)), x1: Math.round(cb.xs[0]), x2: Math.round(cb.xs[cb.xs.length-1] + cb.med), y1: cb.y1, y2: cb.y2});
  // תא ריק בטבלה (רשת של תאים זהים) = סימון; תא בודד = שדה טקסט
  const grid = found.filter(f => f.t === 'cell?');
  for(const f of grid){
    const nb = grid.filter(o => o !== f && Math.abs(o.w - f.w) <= 0.1*f.w + 4 && Math.abs(o.h - f.h) <= 0.18*f.h + 4 && (Math.abs(o.x1 - f.x1) <= 6 || Math.abs(o.y1 - f.y1) <= 6)).length;
    f.t = (nb >= 2 && f.w/f.h < 7) ? 'mark' : 'text'; f.cell = f.t === 'mark';
  }
  /* 4. שורות כתיבה: קווים שאינם גבול של תא או של מסגרת */
  const cells = found.filter(f => f.cell || f.t === 'mark' || f.comb);
  const wallAt = (x, y, thick) => { let n = 0; for(let dy = -22; dy <= 22; dy++){ if(Math.abs(dy) <= thick/2 + 2) continue; const yy = Math.round(y)+dy; if(yy < 0 || yy >= H) continue; if(ink[yy*W + x]) n++; } return n; };
  const answers = [];
  for(const l of (photo ? [] : hl)){
    const len = l.x2 - l.x1; if(len < W*0.06 || len > W*0.93 || l.y > H*0.945 || l.y < H*0.035) continue;   // לא כותרות/תחתיות
    const border = cells.some(f => (Math.abs(l.y - f.y1) <= 9 || Math.abs(l.y - f.y2) <= 9) &&
      Math.min(l.x2, f.x2) - Math.max(l.x1, f.x1) >= 0.5*Math.min(len, f.x2 - f.x1));
    const frame = wallAt(Math.min(W-1, l.x1+3), l.y, 4) >= 12 && wallAt(Math.max(0, l.x2-3), l.y, 4) >= 12;
    if(!border && !frame) answers.push({...l});
  }
  answers.sort((a, b) => a.y - b.y || a.x1 - b.x1);
  const merged = [];
  for(const a of answers){
    const m = merged.find(z => Math.abs(z.y - a.y) <= 3 && a.x1 - z.x2 <= 40 && a.x1 >= z.x1 - 5);
    if(m){ m.x2 = Math.max(m.x2, a.x2); } else merged.push(a);
  }
  const lh = Math.round(H*0.022);
  for(const a of merged) found.push({t:'text', x1: a.x1, x2: a.x2, y1: Math.max(0, a.y - lh + 3), y2: a.y - 2});
  /* 5. סדר קריאה (מלמעלה למטה, מימין לשמאל) וצורה סופית באחוזים */
  const band = H*0.012;
  found.sort((a, b) => Math.round(a.y1/band) - Math.round(b.y1/band) || b.x1 - a.x1);
  return found.map(f => ({t: f.t, cell: !!f.cell, ...(f.comb ? {comb: f.comb} : {}), x: +(f.x1/W*100).toFixed(2), y: +(f.y1/H*100).toFixed(2),
    w: +((f.x2-f.x1+1)/W*100).toFixed(2), h: +((f.y2-f.y1+1)/H*100).toFixed(2)}));
}

/* ---------- העלאה ועיבוד קובץ ---------- */
const normText = t => String(t).replace(/[\s‎‏‪-‮]/g, '');
const hasText = (t, s) => { s = normText(s); return t.includes(s) || t.includes([...s].reverse().join('')); };
const toBlob = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));

async function importFile(file){
  const st = document.getElementById('uplStatus'), say = t => { if(st) st.textContent = t; };
  const pages = []; let text = '';
  try{
    if(file.type === 'application/pdf' || /\.pdf$/i.test(file.name)){
      say('טוען את הקובץ…'); await loadPdfJs();
      const pdf = await pdfjsLib.getDocument({data: new Uint8Array(await file.arrayBuffer())}).promise;
      const n = Math.min(pdf.numPages, MAX_PAGES);
      for(let i = 1; i <= n; i++){
        say(`מעבד עמוד ${i} מתוך ${n}…`);
        const pg = await pdf.getPage(i), v = pg.getViewport({scale: PAGE_W / pg.getViewport({scale:1}).width});
        const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        await pg.render({canvasContext: ctx, viewport: v}).promise;
        const t = (await pg.getTextContent()).items.map(x => x.str).join(' '); text += ' ' + t;
        c.photo = normText(t).length < 40;
        if(c.photo) enhancePhoto(c);   // עמוד שהוא תמונה (סריקה): מנקים ומיישרים
        pages.push(c);
      }
    }else if(file.type.startsWith('image/')){
      say('מעבד את התמונה…');
      const bmp = await createImageBitmap(file), c = document.createElement('canvas');
      c.width = PAGE_W; c.height = Math.round(bmp.height * PAGE_W / bmp.width);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
      c.photo = true; enhancePhoto(c); pages.push(c);
    }else{ say('סוג הקובץ לא נתמך. אפשר להעלות PDF או תמונה.'); return; }
  }catch(err){ say('לא הצלחתי לקרוא את הקובץ. נסי קובץ אחר.'); console.error(err); return; }

  // האם זה טופס שכבר קיים באתר? (לפי טקסט בקובץ; כל מילות הזיהוי של הטופס חייבות להופיע)
  const nt = normText(text);
  const known = FORMS.find(f => !f.custom && f.match && nt && f.match.every(m => hasText(nt, m)));
  if(known && confirm(`נראה שזה הטופס "${known.title}", והוא כבר קיים באתר עם הדפים המקוריים. לפתוח אותו במקום?\n\nאישור = לפתוח את הטופס הקיים. ביטול = ליצור טופס חדש מהקובץ.`)){
    say(''); return newEntry(known.id);
  }
  say('מזהה שדות…'); await new Promise(r => setTimeout(r, 30));
  const fields = [];
  pages.forEach((c, p) => detectFields(c, c.photo).forEach(f => fields.push({...f, p})));
  fields.forEach((f, i) => f.id = 'f' + (i+1));
  const rec = {id: 'u-' + uid(), title: file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'טופס חדש', created: Date.now(), fields, pages: []};
  for(const c of pages) rec.pages.push({blob: await toBlob(c, 0.88), w: c.width, h: c.height, photo: !!c.photo});
  const saved = await persist({rec});
  const f = customFormObj(rec);
  say('');
  CX.editing = true; CX.tool = 'del';
  go({name: 'review', id: f.id});
  if(!saved) alert('לא ניתן לשמור את הטופס בדפדפן הזה (אולי גלישה פרטית). אפשר להשתמש בו עד שסוגרים את הדף.');
}
document.addEventListener('change', ev => {
  if(ev.target.id === 'upl' && ev.target.files[0]){ const f = ev.target.files[0]; ev.target.value = ''; importFile(f); }
});

/* ---------- מסך סקירה / מילוי של טופס שהועלה ---------- */
const nextFieldId = f => 'f' + (1 + Math.max(0, ...f.fields.map(x => +x.id.slice(1) || 0)));
function fieldHtml(x, e){
  const pos = `left:${x.x}%;top:${x.y}%;width:${x.w}%;height:${x.h}%;--k:${(Math.min(x.h*0.62, 1.7)/100).toFixed(4)}`;
  if(CX.editing || !e) return `<div class="cf ed ${x.t}${x.cell ? ' cell' : ''}" data-fid="${x.id}" style="${pos}" title="${x.t === 'text' ? 'שדה טקסט' : 'תיבת סימון'}"></div>`;
  const v = e.values[x.id];
  if(x.t === 'mark' && !(x.cell && CX.cellMode === 'text'))
    return `<button type="button" class="cm" data-cm="${x.id}" aria-pressed="${v === true}" aria-label="תיבת סימון" style="${pos}"></button>`;
  const val = typeof v === 'string' ? v : '';
  return (x.h > 5 ? `<textarea class="cf" data-cf="${x.id}" aria-label="שדה טקסט" style="${pos}">${esc(val)}</textarea>`
    : `<input class="cf${x.cell ? ' cellin' : ''}"${x.comb ? ` dir="ltr" maxlength="${x.comb.length - 1}"` : ''} data-cf="${x.id}" aria-label="שדה טקסט" value="${esc(val)}" style="${pos}" autocomplete="off">`);
}
function pagesHtml(f, e){
  return f.scan.pages.map((url, p) => `<div class="cpage ${CX.editing ? 'editing tool-' + CX.tool : ''}" data-p="${p}">
    <img src="${url}" alt="עמוד ${p+1}" draggable="false">${f.fields.filter(x => x.p === p).map(x => fieldHtml(x, e)).join('')}<div class="rb" hidden></div>
    ${CX.editing ? `<button type="button" class="rot" data-act="cxRotate" data-p="${p}" title="סיבוב העמוד ב-90 מעלות והפעלה מחדש של הזיהוי">↻</button>` : ''}</div>`).join('');
}
function editToolsHtml(f){
  const t = (id, l) => `<button type="button" class="wm" data-act="cxTool" data-tool="${id}" aria-pressed="${CX.tool === id}">${l}</button>`;
  const n = f.fields.length;
  return `<div class="tools edtools"><span class="muted">${n} שדות זוהו. מה שחסר אפשר להוסיף, ומה שמיותר אפשר למחוק.</span>
    ${t('del', '🗑 מחיקה בלחיצה')}${t('text', '＋ שדה טקסט (גרירה)')}${t('mark', '＋ תיבת סימון (גרירה)')}
    <button type="button" class="wm" data-act="cxUndo"${CX.undo.length ? '' : ' disabled'}>↶ ביטול</button></div>`;
}
function setPageHeights(){
  document.querySelectorAll('.cpage').forEach(pg => pg.style.setProperty('--ph', pg.clientHeight + 'px'));
}
new ResizeObserver(setPageHeights).observe(document.body);
window.addEventListener('load', setPageHeights);

function renderReview(){
  const f = formById(view.id); if(!f) return go({name:'home'});
  bar.className = 'bar';
  bar.innerHTML = `<button data-act="home">→ חזרה</button><h1>${esc(f.title)}</h1><button class="main" data-act="cxDone">שמירה ומילוי</button>`;
  app.innerHTML = `<div class="card privacy">✅ הטופס נשמר במכשיר הזה. כך האתר זיהה אותו: <b>קווים כחולים</b> = שדה כתיבה, <b>קווים כתומים</b> = תיבת סימון.
    תקני כאן את הזיהוי, ואז "שמירה ומילוי".</div>
    <label class="search"><span>שם הטופס</span><input id="cxTitle" value="${esc(f.title)}" autocomplete="off"></label>
    ${editToolsHtml(f)}${pagesHtml(f, null)}`;
  setPageHeights();
}
function renderFillCustom(e, form){
  bar.className = 'bar fill';
  bar.innerHTML = `<button data-act="leave">→ יציאה</button><h1>${esc(form.title)}</h1>
    <span class="saved" id="saved" role="status">נשמר במכשיר ✓</span>
    <button data-act="cxEdit">${CX.editing ? '✓ סיום עריכה' : '✎ עריכת שדות'}</button>
    <button data-act="preview">תצוגה מקדימה</button>
    <label class="bwt"><input type="checkbox" class="bwcb"${bw ? ' checked' : ''}> שחור־לבן</label>
    <button class="main" data-act="print">שמירה כ-PDF / הדפסה</button>`;
  app.innerHTML = `<div class="tools"><input id="cxLabel" class="lbl" placeholder="שם / כותרת לזיהוי הטופס ברשימה (למשל שם הילד)" value="${esc(e.values._label)}" autocomplete="off">
      <button type="button" class="wm" data-act="cxCells" aria-pressed="${CX.cellMode === 'text'}">${CX.cellMode === 'text' ? 'תאי טבלה: כתיבה' : 'תאי טבלה: סימון ✕'}</button>
      <span class="muted">הכול נשמר אוטומטית במכשיר הזה בלבד.</span></div>
    ${CX.editing ? editToolsHtml(form) : ''}${pagesHtml(form, CX.editing ? null : e)}`;
  setPageHeights(); buildScan();
}

/* ---------- אירועי מילוי ---------- */
document.addEventListener('input', ev => {
  if(view.name !== 'fill') return;
  const e = currentEntry(); if(!e) return;
  const el = ev.target;
  if(el.id === 'cxLabel'){ e.values._label = el.value; e.updated = Date.now(); save(); return; }
  if(el.dataset && el.dataset.cf){ if(el.value) e.values[el.dataset.cf] = el.value; else delete e.values[el.dataset.cf]; e.updated = Date.now(); save(); }
});
document.addEventListener('click', ev => {
  const m = ev.target.closest('[data-cm]');
  if(m && view.name === 'fill'){
    const e = currentEntry(), id = m.dataset.cm, on = e.values[id] !== true;
    if(on) e.values[id] = true; else delete e.values[id];
    m.setAttribute('aria-pressed', on); e.updated = Date.now(); save(); return;
  }
  const fe = ev.target.closest('.cf.ed');
  if(fe && CX.editing && CX.tool === 'del'){
    const f = formById(view.name === 'review' ? view.id : currentEntry().formId), i = f.fields.findIndex(x => x.id === fe.dataset.fid);
    if(i >= 0){ CX.undo.push({field: f.fields.splice(i, 1)[0], i}); persist(f); rerenderCustom(); }
    return;
  }
  const b = ev.target.closest('[data-act]'); if(!b) return;
  const act = b.dataset.act, cur = () => view.name === 'review' ? formById(view.id) : formById(currentEntry().formId);
  if(act === 'cxTool'){ CX.tool = b.dataset.tool; rerenderCustom(); }
  else if(act === 'cxUndo' && CX.undo.length){ const u = CX.undo.pop(), f = cur(); f.fields.splice(Math.min(u.i, f.fields.length), 0, u.field); persist(f); rerenderCustom(); }
  else if(act === 'cxEdit'){ CX.editing = !CX.editing; CX.tool = 'del'; rerenderCustom(); }
  else if(act === 'cxCells'){ CX.cellMode = CX.cellMode === 'text' ? 'mark' : 'text'; rerenderCustom(); }
  else if(act === 'cxDone'){
    const f = formById(view.id), t = document.getElementById('cxTitle').value.trim();
    if(t){ f.title = f.rec.title = t; }
    CX.editing = false; persist(f).then(() => newEntry(f.id));
  }
  else if(act === 'cxEditForm'){ CX.editing = true; CX.tool = 'del'; go({name:'review', id: b.dataset.id}); }
  else if(act === 'cxDelForm'){
    const f = formById(b.dataset.id), n = db.entries.filter(x => x.formId === f.id).length;
    if(confirm(`למחוק את הטופס "${f.title}" מהמכשיר?` + (n ? `\nגם ${n} טפסים שמולאו ממנו יימחקו.` : ''))){
      db.entries = db.entries.filter(x => x.formId !== f.id); save();
      f.scan.pages.forEach(u => URL.revokeObjectURL(u)); FORMS.splice(FORMS.indexOf(f), 1);
      IDBX.del(f.id).catch(() => {}); render();
    }
  }
  else if(act === 'cxRotate') rotatePage(cur(), +b.dataset.p);
});
function rerenderCustom(){
  const y = scrollY;
  if(view.name === 'review') renderReview(); else renderFill();
  scrollTo(0, y);
}
document.addEventListener('input', ev => {
  if(ev.target.id === 'cxTitle' && view.name === 'review') bar.querySelector('h1').textContent = ev.target.value;
});
async function rotatePage(f, p){
  const img = await createImageBitmap(f.rec.pages[p].blob), c = document.createElement('canvas');
  c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
  const r = rotate90(c);
  const photo = !!f.rec.pages[p].photo;
  f.rec.pages[p] = {blob: await toBlob(r, 0.88), w: r.width, h: r.height, photo};
  f.fields = f.rec.fields = f.rec.fields.filter(x => x.p !== p).concat(detectFields(r, photo).map(x => ({...x, p})));
  f.fields.forEach((x, i) => x.id = 'f' + (i+1));   // מזהים חדשים: ערכים שמולאו קודם בעמוד הזה לא רלוונטיים עוד
  f.scan.pages.forEach(u => URL.revokeObjectURL(u)); f.scan.pages = f.rec.pages.map(pg => URL.createObjectURL(pg.blob));
  await persist(f); scanBox.dataset.form = ''; rerenderCustom();
}

/* ---------- הוספת שדה בגרירה ---------- */
(() => {
  let start = null, band = null;
  const pt = (pg, ev) => { const r = pg.getBoundingClientRect(); return {x: (ev.clientX - r.left)/r.width*100, y: (ev.clientY - r.top)/r.height*100}; };
  document.addEventListener('pointerdown', ev => {
    const pg = ev.target.closest('.cpage.editing'); if(!pg || ev.target.closest('.rot') || (CX.tool !== 'text' && CX.tool !== 'mark')) return;
    ev.preventDefault(); start = {pg, ...pt(pg, ev)}; band = pg.querySelector('.rb'); band.hidden = false;
    pg.setPointerCapture(ev.pointerId);
  });
  document.addEventListener('pointermove', ev => {
    if(!start) return; const p = pt(start.pg, ev);
    Object.assign(band.style, {left: Math.min(start.x, p.x) + '%', top: Math.min(start.y, p.y) + '%', width: Math.abs(p.x - start.x) + '%', height: Math.abs(p.y - start.y) + '%'});
  });
  document.addEventListener('pointerup', ev => {
    if(!start) return; const p = pt(start.pg, ev), s = start; start = null; band.hidden = true;
    const w = Math.abs(p.x - s.x), h = Math.abs(p.y - s.y);
    if(w < 1.2 || h < 0.6) return;
    const f = view.name === 'review' ? formById(view.id) : formById(currentEntry().formId);
    f.fields.push({id: nextFieldId(f), t: CX.tool, cell: CX.tool === 'mark' && w < 12, p: +s.pg.dataset.p,
      x: +Math.min(s.x, p.x).toFixed(2), y: +Math.min(s.y, p.y).toFixed(2), w: +w.toFixed(2), h: +h.toFixed(2)});
    persist(f); rerenderCustom();
  });
})();

/* ---------- הדפסה: שדות הטופס שהועלה על גבי הדפים ---------- */
function customOverlay(e, form, box){
  for(const x of form.fields){
    const v = e.values[x.id]; if(!v) continue;
    const b = [x.p + 1, x.x, x.y, x.w, x.h];
    if(x.t === 'mark' && v === true) box(b, 'xm cb', '✕');
    else if(typeof v === 'string' && x.comb){   // ספרה בכל ריבוע, משמאל לימין
      [...v.replace(/\s/g, '')].slice(0, x.comb.length - 1).forEach((ch, i) =>
        box([x.p + 1, x.comb[i], x.y + x.h*0.3, x.comb[i+1] - x.comb[i], x.h*0.65], 'sv small cell comb', `<span>${esc(ch)}</span>`));
    }
    else if(typeof v === 'string'){
      if(x.t === 'text' && x.h > 5) box(b, 'sv multi', esc(v), `line-height:${2.1*2.97}mm;`);
      else box(b, 'sv' + (x.cell ? ' small cell' : ''), `<span>${esc(v)}</span>`);
    }
  }
}

/* ---------- טופס ריק כ-PDF (בלי ספריות): כל עמוד הוא תמונת JPEG ---------- */
function pdfFromJpegs(items){
  const enc = new TextEncoder(), chunks = [], offs = []; let pos = 0;
  const add = d => { const u = typeof d === 'string' ? enc.encode(d) : d; chunks.push(u); pos += u.length; };
  const obj = (id, body) => { offs[id] = pos; add(`${id} 0 obj\n${body}\nendobj\n`); };
  const n = items.length, PW = 595.28, PH = 841.89;
  add('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${n} /Kids [${items.map((_, i) => `${3 + 3*i} 0 R`).join(' ')}] >>`);
  items.forEach((it, i) => {
    let w = PW, h = PW*it.h/it.w; if(h > PH){ h = PH; w = PH*it.w/it.h; }
    const content = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((PW - w)/2).toFixed(2)} ${(PH - h).toFixed(2)} cm /Im0 Do Q`;
    obj(3 + 3*i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${5 + 3*i} 0 R >> >> /Contents ${4 + 3*i} 0 R >>`);
    obj(4 + 3*i, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    offs[5 + 3*i] = pos;
    add(`${5 + 3*i} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${it.w} /Height ${it.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${it.bytes.length} >>\nstream\n`);
    add(it.bytes); add('\nendstream\nendobj\n');
  });
  const xref = pos, total = 3 + 3*n;
  add(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for(let id = 1; id < total; id++) add(String(offs[id]).padStart(10, '0') + ' 00000 n \n');
  add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, {type: 'application/pdf'});
}
async function downloadCustomBlank(f){
  const items = [];
  for(const pg of f.rec.pages) items.push({bytes: new Uint8Array(await pg.blob.arrayBuffer()), w: pg.w, h: pg.h});
  const a = document.createElement('a'); a.href = URL.createObjectURL(pdfFromJpegs(items)); a.download = f.title.replace(/[\\/:*?"<>|]/g, '-') + ' - ריק.pdf';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
