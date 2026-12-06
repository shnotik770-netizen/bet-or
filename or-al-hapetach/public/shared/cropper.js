/** חלון חיתוך: גרירה להזזה, מחוון לזום. מחזיר Blob (jpeg 256×256) או null בביטול */
(function () {
  const V = 280, OUT = 256;
  function crop(file) {
    return new Promise(async (resolve) => {
      let bmp;
      try { bmp = await createImageBitmap(file); } catch (_) { return resolve(undefined); }
      const base = Math.max(V / bmp.width, V / bmp.height);
      let zoom = 1, ox = 0, oy = 0; // ox, oy: היסט מרכז התמונה ביחס למרכז המסגרת (בפיקסלי תצוגה)
      const ov = document.createElement('div');
      ov.id = 'cropOv';
      ov.style.cssText = 'position:fixed;inset:0;z-index:999;background:#000d;display:flex;align-items:center;justify-content:center;direction:rtl;font-family:inherit;color:#fff';
      ov.innerHTML = `<div style="background:#1b2a6b;border-radius:18px;padding:16px;width:min(92vw,340px);text-align:center">
        <div style="font-weight:800;margin-bottom:8px">גוררים להזזה · מחוון להגדלה</div>
        <canvas id="cropCv" width="${V}" height="${V}" style="width:${V}px;height:${V}px;border-radius:50%;touch-action:none;background:#000;cursor:grab;max-width:100%"></canvas>
        <input id="cropZ" type="range" min="1" max="4" step="0.01" value="1" style="width:100%;margin:12px 0">
        <div style="display:flex;gap:10px"><button id="cropNo" type="button" style="flex:1;padding:12px;border-radius:12px;border:0;font-weight:800;font-size:1rem">ביטול</button><button id="cropOk" type="button" style="flex:1;padding:12px;border-radius:12px;border:0;font-weight:800;font-size:1rem;background:#ffb21e">אישור</button></div></div>`;
      document.body.appendChild(ov);
      const cv = ov.querySelector('#cropCv'), ctx = cv.getContext('2d');
      function clamp(size) {
        const w = bmp.width * base * zoom * size / V, h = bmp.height * base * zoom * size / V;
        return { w, h };
      }
      function limit() {
        const w = bmp.width * base * zoom, h = bmp.height * base * zoom;
        ox = Math.max(-(w - V) / 2, Math.min((w - V) / 2, ox));
        oy = Math.max(-(h - V) / 2, Math.min((h - V) / 2, oy));
      }
      function draw(c, size) {
        const k = size / V, w = bmp.width * base * zoom * k, h = bmp.height * base * zoom * k;
        c.fillStyle = '#000'; c.fillRect(0, 0, size, size);
        c.drawImage(bmp, size / 2 + ox * k - w / 2, size / 2 + oy * k - h / 2, w, h);
      }
      const paint = () => { limit(); draw(ctx, V); };
      paint();
      let drag = null;
      cv.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; };
      cv.onpointermove = (e) => { if (!drag) return; const r = cv.getBoundingClientRect(), k = V / r.width; ox = drag.ox + (e.clientX - drag.x) * k; oy = drag.oy + (e.clientY - drag.y) * k; paint(); };
      cv.onpointerup = cv.onpointercancel = () => { drag = null; cv.style.cursor = 'grab'; };
      ov.querySelector('#cropZ').oninput = (e) => { zoom = +e.target.value; paint(); };
      cv.onwheel = (e) => { e.preventDefault(); zoom = Math.max(1, Math.min(4, zoom - e.deltaY / 500)); ov.querySelector('#cropZ').value = zoom; paint(); };
      const close = (v) => { ov.remove(); resolve(v); };
      ov.querySelector('#cropNo').onclick = () => close(null);
      ov.querySelector('#cropOk').onclick = () => {
        const out = document.createElement('canvas'); out.width = out.height = OUT;
        limit(); draw(out.getContext('2d'), OUT);
        out.toBlob((b) => close(b), 'image/jpeg', 0.88);
      };
    });
  }
  window.Cropper = { crop };
})();
