// Pase HD · «Hojas HD»: se carga desde un marcador de Chrome estando en HemoHL7 (web.hemohl7.com).
// Pide a Pase HD la lista de pacientes del turno, genera en HemoHL7 la hoja de monitoreo de cada uno
// (Registro HD → Imprimir hoja de paciente actual → Aceptar) y le manda cada PDF a Pase HD, que lo guarda con su expediente.
(() => {
  'use strict';
  if (window.__hojasHL7) { window.__hojasHL7.show(); return; }
  const PASE = 'https://diegonovello89-lgtm.github.io/PASEHD/';
  const PASE_ORIGIN = new URL(PASE).origin;
  const fr = () => document.querySelector('frame,iframe');
  const W = () => window.frames[0] || window, D = () => W().document;
  const q = n => D().getElementsByName(n)[0];
  const S = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nz = s => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
  const form = () => { try { return (q('IW_FormName') || {}).value || ''; } catch (e) { return ''; } };
  const fechaMx = iso => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };

  // ---------- panel (vive dentro del marco de HemoHL7; se vuelve a poner cada vez que la página cambia) ----------
  const CSS = `
#hojas-hl7{position:fixed;top:10px;right:10px;width:380px;max-height:calc(100vh - 20px);display:flex;flex-direction:column;background:#fff;border:1px solid #9cc;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:14px/1.35 system-ui,'Segoe UI',Arial,sans-serif;color:#222;z-index:2147483647;text-align:left}
#hojas-hl7 *{box-sizing:border-box;font-family:inherit}
#hojas-hl7 .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#e7f4f4;border-radius:12px 12px 0 0;font-weight:700}
#hojas-hl7 .hd span{flex:1}
#hojas-hl7 button{border:1px solid #7ab;background:#fff;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:13px;color:#222}
#hojas-hl7 button.on{background:#1f7a7a;color:#fff;border-color:#1f7a7a}
#hojas-hl7 button.pr{background:#1f7a7a;color:#fff;border-color:#1f7a7a;width:100%;padding:9px;font-size:14px;font-weight:600}
#hojas-hl7 button:disabled{opacity:.5;cursor:default}
#hojas-hl7 .bd{padding:10px 12px;overflow:auto}
#hojas-hl7 .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px}
#hojas-hl7 input[type=date]{border:1px solid #7ab;border-radius:8px;padding:4px 6px;font-size:13px}
#hojas-hl7 .mu{color:#666;font-size:12px}
#hojas-hl7 ul{list-style:none;margin:6px 0;padding:0}
#hojas-hl7 li{display:flex;gap:8px;padding:4px 0;border-bottom:1px solid #eee;font-size:13px}
#hojas-hl7 li b{width:62px;flex:none}
#hojas-hl7 li span{flex:1}
#hojas-hl7 li i{font-style:normal;flex:none}
#hojas-hl7 .err{color:#b00}`;
  let box = null, oculto = false, stTxt = 'Conectando con Pase HD…', stErr = false, abrirBtn = false;
  const $ = s => box ? box.querySelector(s) : null;
  function montar() {
    let d; try { d = D(); } catch (e) { return; }
    if (!d || !d.body || d.body.tagName === 'FRAMESET') return;
    if (box && box.ownerDocument === d && d.contains(box)) return;
    box = d.createElement('div'); box.id = 'hojas-hl7';
    box.innerHTML = `<style>${CSS}</style><div class="hd"><span>⬇ Hojas HemoHL7 → Pase HD</span><button data-x title="Cerrar">✕</button></div><div class="bd"><div id="hh-st"></div><div id="hh-ui"></div></div>`;
    box.addEventListener('click', onClick); box.addEventListener('change', onChange);
    d.body.appendChild(box);
    box.style.display = oculto ? 'none' : '';
    pintaSt(); pinta();
  }
  const vigila = setInterval(montar, 400);
  function pintaSt() {
    const e = $('#hh-st'); if (!e) return;
    e.className = stErr ? 'err' : 'mu';
    e.innerHTML = esc(stTxt) + (abrirBtn ? '<div style="margin-top:6px"><button id="hh-open">Abrir Pase HD</button></div>' : '');
  }
  const st = (t, err) => { stTxt = t; stErr = !!err; pintaSt(); };

  // ---------- conexión con Pase HD ----------
  let pase = window.opener && !window.opener.closed ? window.opener : null;
  let lista = null, fecha = '', turno = 0, corriendo = false, parar = false, conectando = 0;
  const acks = {};
  window.addEventListener('message', ev => {
    if (ev.origin !== PASE_ORIGIN) return;
    const m = ev.data; if (!m || m.app !== 'pase') return;
    if (ev.source && (!pase || pase.closed)) pase = ev.source;
    if (m.t === 'aqui') { if (!lista && !buscando) conectar(fecha); return; }
    if (m.t === 'lista') {
      lista = m.turnos || {}; fecha = m.fecha;
      if (!turno || !lista[turno]) turno = lista[m.turno] ? m.turno : (+Object.keys(lista)[0] || m.turno);
      abrirBtn = false; st('Conectado con Pase HD.'); pinta();
    } else if (m.t === 'hoja-ok' && acks[m.e]) { acks[m.e](m); delete acks[m.e]; }
  });
  const enviar = m => { try { pase.postMessage(Object.assign({ app: 'hl7' }, m), PASE_ORIGIN); return true; } catch (e) { return false; } };
  let buscando = false;
  async function conectar(f) {
    const yo = ++conectando; lista = null; pinta();
    if (!pase || pase.closed) {
      abrirBtn = true;
      st('Esta pestaña no está ligada a Pase HD. Toca «Abrir Pase HD» (o en Pase usa «Traer hojas de HemoHL7»).', true);
      return;
    }
    buscando = true; abrirBtn = false; st('Conectando con Pase HD…');
    for (let i = 0; i < 40 && !lista && yo === conectando; i++) { enviar({ t: 'hola', fecha: f || '' }); await S(500); }
    if (yo === conectando) buscando = false;
    if (!lista && yo === conectando) { abrirBtn = true; st('Pase HD no respondió. Revisa que esté abierto (versión 11.100 o más nueva) y vuelve a intentar.', true); }
  }

  // ---------- interfaz ----------
  const estados = {};
  function pinta() {
    const ui = $('#hh-ui'); if (!ui) return;
    if (!lista) { ui.innerHTML = ''; return; }
    const ts = Object.keys(lista).map(Number).sort((a, b) => a - b);
    const L = lista[turno] || [];
    ui.innerHTML = `
<div class="row"><span class="mu">Fecha</span><input type="date" id="hh-f" value="${esc(fecha)}" ${corriendo ? 'disabled' : ''}></div>
<div class="row">${ts.length ? ts.map(t => `<button data-t="${t}" class="${t === turno ? 'on' : ''}" ${corriendo ? 'disabled' : ''}>T${t} (${lista[t].length})</button>`).join('') : '<span class="mu">No hay pacientes capturados en Pase HD para esa fecha.</span>'}</div>
${L.length ? `<ul>${L.map(p => { const s = estados[p.x] || ''; return `<li><b>${esc(p.x)}</b><span>${esc(p.n || '')}</span><i class="${/^⚠/.test(s) ? 'err' : ''}" title="${esc(s)}">${esc(s ? s.slice(0, 2) : '·')}</i></li>`; }).join('')}</ul>
<p class="mu">Fecha propuesta en la hoja: ${esc(fechaMx(fecha))}. Cada hoja se guarda en Pase HD con su expediente y reemplaza la anterior.</p>
${corriendo ? `<button id="hh-stop" ${parar ? 'disabled' : ''}>${parar ? 'Deteniendo…' : 'Detener'}</button>` : `<button class="pr" id="hh-go">Bajar ${L.length} hoja${L.length === 1 ? '' : 's'} del T${turno}</button>`}` : ''}
<div id="hh-res" class="mu" style="margin-top:8px">${resTxt}</div>`;
  }
  let resTxt = '';
  function onClick(ev) {
    const t = ev.target;
    if (t.closest('[data-x]')) { if (corriendo) parar = true; oculto = true; box.style.display = 'none'; return; }
    if (t.id === 'hh-open') { pase = window.open(PASE + '#hojas-hl7', 'pasehd'); conectar(fecha); return; }
    const tb = t.closest('[data-t]'); if (tb) { turno = +tb.dataset.t; pinta(); return; }
    if (t.id === 'hh-go') { bajar(); return; }
    if (t.id === 'hh-stop') { parar = true; pinta(); }
  }
  function onChange(ev) { if (ev.target.id === 'hh-f' && ev.target.value) conectar(ev.target.value); }

  // ---------- HemoHL7 ----------
  // Cada Aceptar trae un window.open del PDF; lo anulamos para que no se abra una pestaña por paciente.
  let tapa = null;
  const tapar = on => {
    clearInterval(tapa); tapa = null; if (!on) return;
    let last = null;
    tapa = setInterval(() => { try { const w = W(); if (w.document !== last) { last = w.document; w.open = () => null; } } catch (e) { } }, 1);
  };
  const navega = (fn, ms = 30000) => new Promise((res, rej) => {
    const f = fr(); if (!f) { rej(new Error('No encontré el marco de HemoHL7')); return; }
    let ok = false; const h = () => { ok = true; f.removeEventListener('load', h); montar(); res(); };
    f.addEventListener('load', h);
    setTimeout(() => { if (!ok) { f.removeEventListener('load', h); rej(new Error('HemoHL7 tardó demasiado')); } }, ms);
    fn();
  });
  const setv = (n, v) => { D().querySelectorAll('[name="' + n + '"]').forEach(e => e.value = v); const c = W()[n + 'IWCL']; if (c) c.StateChanged = true; };
  async function buscar(x) {
    setv('AE1', x);
    await navega(() => q('SELECPAC').click()); await S(250);
    const ae = (D().getElementById('AE1') || {}).value || '';
    const nm = ((D().getElementById('IWLABEL25') || {}).textContent || '').trim();
    if (nz(ae) !== nz(x) || nm.length < 2) throw new Error('HemoHL7 no encontró el expediente');
    return nm;
  }
  async function hojaDe(x, fMx) {
    if (form() !== 'FormaImprime') {
      if (!q('AE1') || !W().TIWMAINMENU1SubmitValue) throw new Error('Abre la pantalla principal de HemoHL7');
      await buscar(x);
      await navega(() => W().TIWMAINMENU1SubmitValue('TIWMAINMENU1_3_2')); await S(250);
      if (form() !== 'FormaImprime') throw new Error('No se abrió «Imprimir hoja de paciente actual»');
    }
    const nm = await buscar(x);
    if (!q('ACEPTAR')) throw new Error('No apareció el botón Aceptar');
    if (fMx && q('FECHAPACIENTE')) { setv('FECHAPACIENTE', fMx); const cv = D().getElementById('FECHAPACIENTEcalvalue'); if (cv) cv.value = fMx; }
    await navega(() => q('ACEPTAR').click()); await S(300);
    const u = (D().documentElement.outerHTML.match(/\/hemohl7\/hemohl7\.dll\/[^"']*?RegistroHD\d+\.pdf/) || [])[0];
    if (!u) throw new Error('HemoHL7 no generó la hoja');
    const r = await W().fetch(new URL(u, location.href).href, { cache: 'no-store', credentials: 'include' });
    if (!r.ok) throw new Error('No se pudo bajar la hoja (' + r.status + ')');
    const buf = await r.arrayBuffer();
    if (new TextDecoder('latin1').decode(new Uint8Array(buf, 0, 5)) !== '%PDF-') throw new Error('Lo que bajó no es un PDF');
    const txt = await textoPdf(buf);
    if (txt.length > 50 && !txt.toUpperCase().includes(x.toUpperCase())) throw new Error('La hoja no trae el expediente ' + x + '; no se guardó');
    return { nm, buf };
  }
  // Comprobación extra: la hoja debe traer impreso el mismo expediente (pdf.js de Pase HD). Si no carga, se omite.
  let pdfjs;
  async function cargaPdfjs() {
    if (pdfjs !== undefined) return pdfjs;
    pdfjs = null;
    try {
      if (!window.pdfjsLib) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = PASE + 'vendor/pdf.min.js'; s.onload = res; s.onerror = rej; (document.head || document.documentElement).appendChild(s); setTimeout(rej, 8000); });
      if (window.pdfjsLib) { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PASE + 'vendor/pdf.worker.min.js'; pdfjs = window.pdfjsLib; }
    } catch (e) { pdfjs = null; }
    return pdfjs;
  }
  async function textoPdf(buf) {
    const L = await cargaPdfjs(); if (!L) return '';
    try {
      const doc = await L.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
      try { const tc = await (await doc.getPage(1)).getTextContent(); return tc.items.map(i => i.str).join(' '); }
      finally { try { doc.destroy(); } catch (e) { } }
    } catch (e) { return ''; }
  }

  async function bajar() {
    if (corriendo) return;
    const L = ((lista && lista[turno]) || []).slice(); if (!L.length) return;
    corriendo = true; parar = false; resTxt = ''; L.forEach(p => estados[p.x] = ''); pinta();
    const ok = [], mal = [];
    tapar(true);
    try {
      for (const p of L) {
        if (parar) break;
        estados[p.x] = '⏳ bajando…'; pinta(); st('Bajando ' + p.x + ' (' + (ok.length + mal.length + 1) + ' de ' + L.length + ')…');
        try {
          const h = await hojaDe(p.x, fechaMx(fecha));
          const resp = await new Promise((res, rej) => {
            acks[p.e] = res; setTimeout(() => { if (acks[p.e]) { delete acks[p.e]; rej(new Error('Pase HD no confirmó')); } }, 15000);
            if (!enviar({ t: 'hoja', e: p.e, x: p.x, n: h.nm, buf: h.buf })) { delete acks[p.e]; rej(new Error('Se cerró Pase HD')); }
          });
          if (!resp.ok) throw new Error(resp.msg || 'Pase HD no la guardó');
          estados[p.x] = '✅ ' + h.nm + (resp.dir ? ' · copia en carpeta' : ''); ok.push(p.x);
        } catch (e) { estados[p.x] = '⚠ ' + e.message; mal.push(p.x + ': ' + e.message); }
        pinta();
      }
    } finally {
      tapar(false); corriendo = false;
      enviar({ t: 'fin', ok: ok.length, mal: mal.length, turno, fecha });
      st((parar ? 'Detenido. ' : 'Listo. ') + ok.length + ' hoja(s) guardadas en Pase HD' + (mal.length ? ', ' + mal.length + ' con problema:' : '.'), !!mal.length);
      resTxt = mal.map(esc).join('<br>'); parar = false;
      pinta();
    }
  }

  window.__hojasHL7 = { show: () => { oculto = false; if (box) box.style.display = ''; montar(); if (!corriendo) conectar(fecha); }, stop: () => { parar = true; clearInterval(vigila); } };
  montar();
  if (!q('AE1')) st('Entra a HemoHL7 (clínica correcta) y vuelve a tocar el marcador.', true);
  else conectar('');
})();
