// Pase HD · «Hojas HD»: se carga desde un marcador de Chrome estando en HemoHL7 (web.hemohl7.com).
// Pide a Pase HD la lista de pacientes del turno, genera en HemoHL7 la hoja de monitoreo de cada uno
// (Registro HD → Imprimir hoja de paciente actual → Aceptar) y le manda cada PDF a Pase HD, que lo guarda con su expediente.
// Sube a Notas Médicas (tipo Diaria) las notas marcadas como hechas en Pase HD, solo si lo confirmas.
// Trae a Pase HD los laboratorios que falten (al traerlos, HemoHL7 solo se lee) y sube a HemoHL7 los que falten allá, solo si lo confirmas.
// También lee los 3 renglones de «Recordatorios» (Prescripción) y, solo si lo confirmas, guarda en HemoHL7 los que editaste en Pase HD.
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
#hojas-hl7 select{border:1px solid #7ab;border-radius:8px;padding:5px 6px;font-size:13px;background:#fff;color:#222}
#hojas-hl7 input[type=date]{border:1px solid #7ab;border-radius:8px;padding:4px 6px;font-size:13px}
#hojas-hl7 .mu{color:#666;font-size:12px}
#hojas-hl7 ul{list-style:none;margin:6px 0;padding:0}
#hojas-hl7 li{display:flex;gap:8px;padding:4px 0;border-bottom:1px solid #eee;font-size:13px}
#hojas-hl7 li b{width:62px;flex:none}
#hojas-hl7 li span{flex:1}
#hojas-hl7 li i{font-style:normal;flex:none}
#hojas-hl7 .err{color:#b00}
#hojas-hl7 .hd{cursor:pointer}
#hojas-hl7.mini{width:230px}#hojas-hl7.mini #hh-ui{display:none}#hojas-hl7.mini .bd{padding:6px 12px 8px}
#hojas-hl7 pre{white-space:pre-wrap;font-size:12px;max-height:40vh;overflow:auto;margin:4px 0 0}
#hojas-hl7 summary{cursor:pointer}
#hojas-hl7 .pl{border:0;background:none;padding:4px 0;color:#1f7a7a;font-weight:600}
#hojas-hl7 ul{max-height:38vh;overflow:auto}
#hojas-hl7 .fi{background:#fff6da;border:1px solid #e3c565;border-radius:8px;padding:7px 9px;margin:0 0 8px;font-size:13px}
#hojas-hl7 .rv{border:1px solid #cdd;border-radius:8px;padding:7px 9px;margin:6px 0;font-size:13px}
#hojas-hl7 .rv label{display:flex;gap:6px;align-items:center;font-weight:700;margin-bottom:4px}
#hojas-hl7 .rv div{overflow-wrap:anywhere;padding:1px 0 1px 6px;border-left:3px solid #ccc;margin:2px 0;min-height:18px}
#hojas-hl7 .rv .a{color:#777;text-decoration:line-through}
#hojas-hl7 .rv .n{border-color:#1f7a7a;font-weight:600}`;
  let box = null, oculto = false, stTxt = 'Conectando con Pase HD…', stErr = false, abrirBtn = false;
  const $ = s => box ? box.querySelector(s) : null;
  function montar() {
    let d; try { d = D(); } catch (e) { return; }
    if (!d || !d.body || d.body.tagName === 'FRAMESET') return;
    if (box && box.ownerDocument === d && d.contains(box)) return;
    box = d.createElement('div'); box.id = 'hojas-hl7';
    box.innerHTML = `<style>${CSS}</style><div class="hd" title="Tocar para encoger o expandir"><span>⬇ Hojas HD</span><button data-min></button><button data-x title="Cerrar">✕</button></div><div class="bd"><div id="hh-st"></div><div id="hh-ui"></div></div>`;
    box.addEventListener('click', onClick); box.addEventListener('change', onChange); box.addEventListener('input', ev => { if (ev.target.id === 'hh-un') { uno = ev.target.value.trim(); rotulos(); } });
    d.body.appendChild(box);
    box.style.display = oculto ? 'none' : '';
    pintaMin(); pintaSt(); pinta();
  }
  // encoger: queda solo la barra y el avance
  let mini = false, verL = false;
  function pintaMin() { if (!box) return; box.classList.toggle('mini', mini); const b = $('[data-min]'); b.textContent = mini ? '▸' : '▾'; b.title = mini ? 'Expandir' : 'Encoger'; }
  const vigila = setInterval(montar, 400);
  function pintaSt() {
    const e = $('#hh-st'); if (!e) return;
    e.className = stErr ? 'err' : 'mu';
    e.innerHTML = esc(stTxt) + (abrirBtn ? '<div style="margin-top:6px"><button id="hh-open">Abrir Pase HD</button></div>' : '');
  }
  const st = (t, err) => { stTxt = t; stErr = !!err; pintaSt(); };

  // ---------- conexión con Pase HD ----------
  let pase = window.opener && !window.opener.closed ? window.opener : null;
  let lista = null, pend = null, nLista = 0, rev = null, fecha = '', turno = 0, corriendo = false, parar = false, conectando = 0;
  const acks = {};
  window.addEventListener('message', ev => {
    if (ev.origin !== PASE_ORIGIN) return;
    const m = ev.data; if (!m || m.app !== 'pase') return;
    if (ev.source && (!pase || pase.closed)) pase = ev.source;
    if (m.t === 'aqui') { if (!lista && !buscando) conectar(fecha); return; }
    if (m.t === 'lista') {
      lista = m.turnos || {}; fecha = m.fecha; pend = Array.isArray(m.pend) ? m.pend : null; conNotas = !!m.notas; conLabs = !!m.labs; conSube = !!m.sube; conUno = !!m.uno; labPend = Array.isArray(m.lp) ? m.lp : null; nLista++;
      if (!turno || !lista[turno]) turno = lista[m.turno] ? m.turno : (+Object.keys(lista)[0] || m.turno);
      abrirBtn = false; st('Conectado con Pase HD.'); pinta();
    } else if (m.t === 'hoja-ok' && acks[m.e]) { acks[m.e](m); delete acks[m.e]; }
    else if (m.t === 'notas-ok' && acks.notas) { acks.notas(m); delete acks.notas; }
    else if (m.t === 'labs-ok' && acks['l:' + m.e]) { acks['l:' + m.e](m); delete acks['l:' + m.e]; }
    else if (m.t === 'labs-pac-ok' && acks.pac) { acks.pac(m); delete acks.pac; }
    else if (m.t === 'labs-sube-ok' && acks.sube) { acks.sube(m); delete acks.sube; }
    else if (m.t === 'labs-visto-ok' && acks['lv:' + m.e]) { acks['lv:' + m.e](m); delete acks['lv:' + m.e]; }
    else if (m.t === 'labs-elige-ok' && acks['le:' + m.e]) { acks['le:' + m.e](m); delete acks['le:' + m.e]; }
    else if (m.t === 'rec-ok' && acks['r:' + m.e]) { acks['r:' + m.e](m); delete acks['r:' + m.e]; }
  });
  const enviar = m => { try { pase.postMessage(Object.assign({ app: 'hl7' }, m), PASE_ORIGIN); return true; } catch (e) { return false; } };
  let buscando = false;
  async function conectar(f) {
    const yo = ++conectando; lista = null; pinta();
    if (!pase || pase.closed) {
      abrirBtn = true;
      st('Esta pestaña no está ligada a Pase HD. Toca «Abrir Pase HD» (o en Pase usa «Sincronizar HemoHL7»).', true);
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
    if (rev) { ui.innerHTML = pintaRev(); return; }
    if (revN) { ui.innerHTML = pintaRevN(); btnNotas(); return; }
    if (revS) { ui.innerHTML = pintaRevS(); btnSube(); return; }
    if (revL) { ui.innerHTML = pintaRevL(); btnLabs(); return; }
    const ts = Object.keys(lista).map(Number).sort((a, b) => a - b);
    const L = lista[turno] || [];
    const y = ($('ul') || {}).scrollTop || 0;
    ui.innerHTML = `
<div class="row"><span class="mu">Fecha</span><input type="date" id="hh-f" value="${esc(fecha)}" ${corriendo ? 'disabled' : ''}></div>
<div class="row">${ts.length ? ts.map(t => `<button data-t="${t}" class="${t === turno ? 'on' : ''}" ${corriendo ? 'disabled' : ''}>T${t} (${lista[t].length})</button>`).join('') : '<span class="mu">No hay pacientes capturados en Pase HD para esa fecha.</span>'}</div>
${L.length ? `<button class="pl" id="hh-lista">${verL ? '▾ Ocultar' : '▸ Ver'} pacientes (${L.length})</button>${verL ? `<ul>${L.map(p => { const s = estados[p.x] || ''; return `<li><b>${esc(p.x)}</b><span>${esc(p.n || '')}</span><i class="${/^⚠/.test(s) ? 'err' : ''}" title="${esc(s)}">${esc(s ? s.slice(0, 2) : '·')}</i></li>`; }).join('')}</ul>` : ''}
<p class="mu">Fecha propuesta en la hoja: ${esc(fechaMx(fecha))}. Cada hoja se guarda en Pase HD con su expediente y reemplaza la anterior.</p>
${corriendo ? `<button id="hh-stop" ${parar ? 'disabled' : ''}>${parar ? 'Deteniendo…' : 'Detener'}</button>` : `<button class="pr" id="hh-go">Bajar ${L.length} hoja${L.length === 1 ? '' : 's'} del T${turno}</button>`}` : ''}
${corriendo ? '' : `<div class="row" style="margin:10px 0 0;padding-top:8px;border-top:1px solid #dde"><span class="mu" style="width:100%">Recordatorios de la prescripción</span>${pend ? `${L.length ? `<button id="hh-leer">Leer los del T${turno}</button>` : ''}<button id="hh-mod" class="${pend.length ? 'on' : ''}" ${pend.length ? '' : 'disabled'}>Actualizar modificados (${pend.length})</button>` : '<span class="mu">Necesita Pase HD 11.102 o más nueva.</span>'}</div>`}
${corriendo || !L.length ? '' : `<div class="row" style="margin:10px 0 0;padding-top:8px;border-top:1px solid #dde"><span class="mu" style="width:100%">Notas médicas</span>${conNotas ? `<button id="hh-nt">Subir notas del T${turno}</button>` : '<span class="mu">Necesita Pase HD 11.105 o más nueva.</span>'}</div>`}
${corriendo ? '' : `<div class="row" style="margin:10px 0 0;padding-top:8px;border-top:1px solid #dde"><span class="mu" style="width:100%">Laboratorios</span>${conLabs ? `<button id="hh-lb" title="De HemoHL7 a Pase HD">⬇ Traer labs ${esc(deQuien())}</button>${conSube ? `<button id="hh-ls" style="${uno ? '' : 'display:none'}" title="De Pase HD a HemoHL7, con revisión previa">⬆ Subir labs ${esc(deQuien())}</button>` : ''}<select id="hh-lr" title="Qué tanto revisar al traer o subir">${[['12', 'Últimos 12 meses'], ['6', 'Últimos 6 meses'], ['1', 'Solo el último'], ['0', 'Todo el historial']].map(([v, n]) => `<option value="${v}" ${v === rango ? 'selected' : ''}>${n}</option>`).join('')}</select>${conUno ? `<input id="hh-un" value="${esc(uno)}" placeholder="Un solo paciente: RL0000" autocomplete="off" style="border:1px solid #7ab;border-radius:8px;padding:5px 8px;font-size:13px;width:185px" title="Escribe un expediente para traer o subir solo sus labs">` : ''}${pintaPend(L)}` : '<span class="mu">Necesita Pase HD 11.109 o más nueva.</span>'}</div>`}
<div id="hh-res" class="mu" style="margin-top:8px">${resTxt}</div>`;
    if (y && $('ul')) $('ul').scrollTop = y;
  }
  let resTxt = '';
  function onClick(ev) {
    const t = ev.target;
    if (t.closest('[data-x]')) { if (corriendo) parar = true; oculto = true; box.style.display = 'none'; return; }
    if (t.closest('.hd')) { mini = !mini; pintaMin(); return; }
    if (t.id === 'hh-lista') { verL = !verL; pinta(); return; }
    if (t.id === 'hh-open') { pase = window.open(PASE + '#hojas-hl7', 'pasehd'); conectar(fecha); return; }
    const tb = t.closest('[data-t]'); if (tb) { turno = +tb.dataset.t; pinta(); return; }
    if (t.id === 'hh-go') { bajar(); return; }
    if (t.id === 'hh-leer') { leerRec(); return; }
    if (t.id === 'hh-mod') { prepararRec(); return; }
    if (t.id === 'hh-nt') { prepararNotas(); return; }
    if (t.id === 'hh-nsi') { subirNotas(); return; }
    if (t.id === 'hh-nno') { revN = null; resTxt = ''; st('No se subió ninguna nota.'); pinta(); return; }
    if (t.id === 'hh-n5') { let k = 0; revN.R.forEach(r => { r.on = !r.hueco && k < 5; if (r.on) k++; }); pinta(); return; }
    if (t.id === 'hh-ls') { if (uno) prepararSube({ x: uno }); return; }
    if (t.id === 'hh-lo') { verOtros = !verOtros; pinta(); return; }
    if (t.dataset && t.dataset.lsu !== undefined) { const p = (labPend || []).find(z => z.e === t.dataset.lsu); if (p) prepararSube({ x: p.x, fs: p.f }); return; }
    if (t.id === 'hh-ssi') { subirLabs(); return; }
    if (t.id === 'hh-sno') { revS = null; resTxt = ''; st('No se subió ningún laboratorio.'); pinta(); return; }
    if (t.id === 'hh-s1') { const k = revS.R.findIndex(r => r.on); revS.R.forEach((r, i) => { r.on = i === Math.max(k, 0); }); pinta(); return; }
    if (t.id === 'hh-lb') { traerLabs(); return; }
    if (t.id === 'hh-lsi') { guardarElegidos(); return; }
    if (t.id === 'hh-lno') { revL = null; st('Las diferencias se quedaron como estaban.'); pinta(); return; }
    if (t.id === 'hh-no') { rev = null; st('No se guardó nada en HemoHL7.'); pinta(); return; }
    if (t.id === 'hh-si') { guardarRec(); return; }
    if (t.id === 'hh-stop') { parar = true; pinta(); }
  }
  function onChange(ev) {
    if (ev.target.dataset.rn !== undefined) { revN.R[+ev.target.dataset.rn].on = ev.target.checked; btnNotas(); return; }
    if (ev.target.dataset.rv !== undefined) { rev[+ev.target.dataset.rv].on = ev.target.checked; pinta(); return; }
    if (ev.target.dataset.rs !== undefined) { revS.R[+ev.target.dataset.rs].on = ev.target.checked; btnSube(); return; }
    if (ev.target.dataset.rl !== undefined) { revL[+ev.target.dataset.rl].usa = ev.target.value === '1'; btnLabs(); return; }
    if (ev.target.id === 'hh-lr') { rango = ev.target.value; try { localStorage.setItem('hh-rango', rango); } catch (e) { } return; }
    if (ev.target.id === 'hh-f' && ev.target.value) conectar(ev.target.value);
  }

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
  async function hojaDe(x, fMx, rec) {
    if (form() === 'FormaPrescripcion') await salirPresc();
    if (enNotas()) await salirNotas();
    if (enLabs()) await salirLabs();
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
    if (rec) { // hojas de recordatorios recién cambiados: aquí la comprobación es obligatoria
      if (txt.length <= 50) throw new Error('no se pudo comprobar la hoja nueva; no se guardó');
      const pl = s => String(s).replace(/\s+/g, '').toUpperCase(), T = pl(txt);
      if (rec.some(r => r && !T.includes(pl(r)))) throw new Error('la hoja nueva no trae los recordatorios nuevos; no se guardó');
    }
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

  // manda algo a Pase HD y espera su acuse
  const mandar = (k, m) => new Promise((res, rej) => {
    acks[k] = r => r.ok ? res(r) : rej(new Error(r.msg || 'Pase HD no lo guardó'));
    setTimeout(() => { if (acks[k]) { delete acks[k]; rej(new Error('Pase HD no confirmó')); } }, 15000);
    if (!enviar(m)) { delete acks[k]; rej(new Error('Se cerró Pase HD')); }
  });

  // ---------- Recordatorios (Prescripción) ----------
  const REC = ['TIWDBAE1', 'TIWDBAE2', 'TIWDBAE3'];
  const btn = n => D().querySelector('input[type=button][name="' + n + '"]');
  const id = n => D().getElementById(n);
  const norm = s => { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s === '--' ? '' : s; };
  // HemoHL7 pasa los recordatorios a mayúsculas al abrir Modificar: se comparan sin distinguirlas
  const may = s => norm(s).toUpperCase(), igual3 = (a, b) => a.every((t, i) => may(t) === may(b[i]));
  // qué renglón cambió al abrir Modificar; si a la vista son iguales, señala el carácter distinto
  const difRec = (a, b) => a.map((t, i) => {
    const x = norm(t), y = norm(b[i]); if (may(x) === may(y)) return '';
    let k = 0; while (k < x.length && may(x[k]) === may(y[k])) k++;
    const c = s => k < s.length ? '«' + s[k] + '» (código ' + s.charCodeAt(k) + ')' : 'fin del texto';
    return 'el renglón ' + (i + 1) + ' se ve como «' + x + '», pero al darle Modificar aparece «' + y + '» [posición ' + (k + 1) + ': ' + c(x) + ' / ' + c(y) + ']';
  }).filter(Boolean).join('; ');
  const editando = () => { const b = btn('ACEPTAR'); return form() === 'FormaPrescripcion' && !!b && !b.disabled; };
  const pulsa = async n => { const b = btn(n); if (!b || b.disabled) throw new Error('El botón ' + n + ' no está disponible'); await navega(() => b.click()); await S(250); };
  async function salirPresc() {
    if (editando()) throw new Error('Hay una prescripción abierta en modo Modificar; ciérrala tú primero');
    await pulsa('REGRESAR');
  }
  async function abrirPresc(x) {
    if (form() === 'FormaImprime') await pulsa('CANCELAR');
    if (enNotas()) await salirNotas();
    if (enLabs()) await salirLabs();
    if (editando()) throw new Error('Hay una prescripción abierta en modo Modificar; ciérrala tú primero');
    if (form() !== 'FormaPrescripcion' && form() !== 'FormaEntrada') throw new Error('Abre la pantalla principal de HemoHL7');
    const nm = await buscar(x);
    if (form() !== 'FormaPrescripcion') { await pulsa('PRESCRIPCION'); }
    if (form() !== 'FormaPrescripcion' || nz((id('AE1') || {}).value) !== nz(x)) throw new Error('No se abrió la prescripción de ese expediente');
    const c = id('CB1'), ul = btn('ULTIMA');
    if (!c || !c.options.length) throw new Error('No tiene prescripción en HemoHL7');
    if (c.selectedIndex !== 0 || (ul && !ul.disabled)) throw new Error('No quedó a la vista la prescripción más reciente');
    return { nm, l: leeRec(), pv: norm(c.options[0].text), n: c.options.length };
  }
  const leeRec = () => REC.map(n => { const e = id(n + 'DIV'); if (!e) throw new Error('No encontré los recordatorios'); return e.textContent.replace(/\u00a0/g, ' ').trim(); });
  // todo lo que se ve de la prescripción, menos los recordatorios y quién/cuándo la generó
  function foto() {
    const o = {}, no = REC.map(n => n + 'DIV').concat(['IWDBLABEL4', 'IWDBL9']);
    D().querySelectorAll('span[id],div[id]').forEach(e => { if (!e.closest('#hojas-hl7') && !no.includes(e.id) && !e.querySelector('[id],input,select')) o[e.id] = norm(e.textContent); });
    D().querySelectorAll('input[type=checkbox]').forEach(e => { if (!e.closest('#hojas-hl7')) o['c:' + (e.name || e.id)] = e.checked; });
    return o;
  }
  // en modo Modificar: cada campo debe traer lo mismo que la prescripción anterior
  function difEdicion(a) {
    const dif = [];
    D().querySelectorAll('input[type=text],select,input[type=checkbox]').forEach(e => {
      if (e.closest('#hojas-hl7')) return; const n = e.name || e.id; if (REC.includes(n)) return;
      if (e.type === 'checkbox') { if (a['c:' + n] !== e.checked) dif.push(n); return; }
      const v = norm(e.tagName === 'SELECT' ? (e.selectedOptions[0] || {}).text : e.value);
      const k = [n, n + 'DIV', n === 'DBLCBFILTRO' ? 'DBLFILTRO' : ''].find(z => z in a);
      if (!k || a[k] !== v) dif.push(n);
    });
    return dif;
  }
  // Modificar → 3 renglones → Aceptar. Antes de Aceptar, cualquier duda termina en Cancelar.
  async function escribeRec(x, antes, nuevo) {
    const p = await abrirPresc(x);
    if (p.pv !== antes.pv || !igual3(p.l, antes.l)) throw new Error('cambió en HemoHL7 mientras revisabas; no se guardó');
    const a = foto(); let aviso = '', enviado = false;
    try {
      await pulsa('MODIFICAR');
      if (!editando() || norm((id('IWLABEL25') || {}).textContent) !== norm(p.nm)) throw new Error('no se abrió el modo Modificar de ese paciente');
      const cajas = REC.map(n => D().querySelector('input[type=text][name="' + n + '"]'));
      if (cajas.some(c => !c)) throw new Error('no aparecieron los 3 recordatorios');
      if (!igual3(cajas.map(c => c.value), p.l)) throw new Error('no se guardó nada: ' + difRec(p.l, cajas.map(c => c.value)));
      let dif = difEdicion(a); if (dif.length) throw new Error('otros datos de la prescripción cambiaron solos (' + dif.slice(0, 4).join(', ') + ')');
      nuevo.forEach((t, i) => { if (cajas[i].maxLength > 0 && t.length > cajas[i].maxLength) throw new Error('el renglón ' + (i + 1) + ' es muy largo'); });
      REC.forEach((n, i) => { if (may(nuevo[i]) !== may(p.l[i])) setv(n, nuevo[i]); });
      dif = difEdicion(a); if (dif.length) throw new Error('otros datos de la prescripción cambiaron (' + dif.slice(0, 4).join(', ') + ')');
      // si HemoHL7 saca un aviso, se le dan 8 s más por si de todos modos guarda; luego manda lo que diga la pantalla
      const w = W(); let sigue; const conAviso = new Promise(r => { sigue = r; }).then(() => S(8000));
      w.alert = t => { aviso = String(t); sigue(); }; w.confirm = t => { aviso = String(t); sigue(); return false; };
      enviado = true;
      const nv = pulsa('ACEPTAR'); nv.catch(() => { });
      await Promise.race([nv, conAviso]);
      if (editando()) throw new Error('HemoHL7 no aceptó el cambio' + (aviso ? ': ' + aviso : ''));
    } catch (e) {
      if (editando()) { try { await pulsa('CANCELAR'); } catch (_) { e.message += '; quedó abierta en Modificar, ciérrala con Cancelar'; e.grave = true; } }
      else if (enviado) { e.message = 'no se sabe si se guardó (' + e.message + '); revísalo en HemoHL7'; e.grave = true; }
      throw e;
    }
    // ya guardó: se vuelve a leer desde HemoHL7
    let d; try { d = await abrirPresc(x); } catch (e) { e.message = 'se envió, pero no se pudo comprobar (' + e.message + '); revísalo en HemoHL7'; e.grave = true; throw e; }
    const b = foto(), otros = Object.keys(Object.assign({}, a, b)).filter(k => a[k] !== b[k]);
    if (!igual3(d.l, nuevo) || otros.length) { const e = new Error(otros.length ? 'se guardó, pero otros datos quedaron distintos (' + otros.slice(0, 4).join(', ') + '); revísalo en HemoHL7' : 'lo guardado no coincide con lo que escribiste; revísalo en HemoHL7'); e.grave = true; throw e; }
    return d;
  }
  // si solo cambian las mayúsculas, Pase conserva tu texto y ya no lo cuenta como pendiente
  const conMisLetras = (l, mio) => mio ? l.map((t, i) => may(t) === may(mio[i]) ? mio[i] : t) : l;
  const mandaRec = (p, d) => mandar('r:' + p.e, { t: 'rec', e: p.e, x: p.x, l: conMisLetras(d.l, p.nuevo || p.l), pv: d.pv });
  // vuelve a pedir la lista sin perder el turno elegido (los pendientes cambian mientras editas en Pase)
  async function refrescar() { const n = nLista; for (let i = 0; i < 10 && n === nLista; i++) { if (!enviar({ t: 'hola', fecha })) break; await S(500); } if (n === nLista) throw new Error('Pase HD no respondió'); }

  async function leerRec() {
    if (corriendo) return; const L = ((lista && lista[turno]) || []).slice(); if (!L.length) return;
    corriendo = true; parar = false; resTxt = ''; L.forEach(p => estados[p.x] = ''); pinta();
    let ok = 0; const mal = [];
    try {
      for (const p of L) {
        if (parar) break; estados[p.x] = '⏳ leyendo…'; pinta(); st('Leyendo recordatorios de ' + p.x + ' (' + (ok + mal.length + 1) + ' de ' + L.length + ')…');
        try { const d = await abrirPresc(p.x); await mandaRec(p, d); estados[p.x] = '✅ ' + d.l.filter(Boolean).join(' · '); ok++; }
        catch (e) { estados[p.x] = '⚠ ' + e.message; mal.push(p.x + ': ' + e.message); }
        pinta();
      }
      try { await refrescar(); } catch (e) { }
    } finally {
      corriendo = false; const t = 'Recordatorios leídos: ' + ok + (mal.length ? ', ' + mal.length + ' con problema' : ''); enviar({ t: 'fin', txt: t });
      st((parar ? 'Detenido. ' : '') + t + '.', !!mal.length); resTxt = mal.map(esc).join('<br>'); parar = false; pinta();
    }
  }
  // paso 1: leer cómo están ahora en HemoHL7 y enseñar antes/después
  async function prepararRec() {
    if (corriendo) return; corriendo = true; parar = false; resTxt = ''; pinta();
    const R = [], mal = [];
    try {
      st('Pidiendo cambios a Pase HD…'); await refrescar();
      for (const p of pend || []) {
        if (parar) break; st('Revisando ' + p.x + ' (' + (R.length + mal.length + 1) + ' de ' + pend.length + ')…');
        try {
          const d = await abrirPresc(p.x);
          if (igual3(d.l, p.l)) { await mandaRec(p, d); continue; } // alguien ya lo dejó igual en HemoHL7
          const conf = !igual3(d.l, p.hl); R.push({ e: p.e, x: p.x, nm: d.nm, antes: d, nuevo: p.l, conf, on: !conf });
        } catch (e) { mal.push(p.x + ': ' + e.message); }
      }
      st(parar ? 'Detenido. No se guardó nada.' : R.length ? 'Revisa los cambios. Todavía no se guarda nada en HemoHL7.' : 'No hay cambios por guardar.', !!mal.length);
      if (R.length && !parar) { rev = R; mini = false; pintaMin(); }
    } catch (e) { st(e.message, true); }
    corriendo = false; parar = false; resTxt = mal.map(esc).join('<br>'); if (!rev) { try { await refrescar(); } catch (e) { } } pinta();
  }
  function pintaRev() {
    const n = rev.filter(r => r.on).length;
    return firma() + rev.map((r, k) => `<div class="rv"><label><input type="checkbox" data-rv="${k}" ${r.on ? 'checked' : ''}><span>${esc(r.x)} · ${esc(r.nm)}</span></label>${r.conf ? '<span class="err">⚠ En HemoHL7 cambió desde la última lectura. Márcalo solo si quieres reemplazar lo que hay ahora.</span>' : ''}${r.nuevo.map((t, i) => may(t) === may(r.antes.l[i]) ? `<div>${esc(t) || '<span class="mu">(vacío)</span>'}</div>` : `<div class="a">${esc(r.antes.l[i]) || '(vacío)'}</div><div class="n">${esc(t) || '(vacío)'}</div>`).join('')}</div>`).join('')
      + `<p class="mu">Cada paciente quedará con una prescripción nueva en HemoHL7, a nombre del usuario que entró. Solo cambian estos renglones; EPO, hierro y UF no se tocan. Después se baja su hoja.</p><button class="pr" id="hh-si" ${n ? '' : 'disabled'}>Guardar ${n} en HemoHL7 y bajar su${n === 1 ? '' : 's'} hoja${n === 1 ? '' : 's'}</button><div style="margin-top:6px"><button id="hh-no">Cancelar</button></div><div class="err" style="margin-top:8px">${resTxt}</div>`;
  }
  // paso 2 (ya confirmado): guardar, comprobar y bajar la hoja nueva
  async function guardarRec() {
    if (corriendo || !rev) return; const L = rev.filter(r => r.on); if (!L.length) return;
    rev = null; corriendo = true; parar = false; resTxt = ''; pinta();
    let ok = 0, hj = 0, grave = false; const det = [];
    tapar(true);
    try {
      for (const r of L) {
        if (parar) break; st('Guardando ' + r.x + ' (' + (det.length + 1) + ' de ' + L.length + ')…'); pinta();
        let d; try { d = await escribeRec(r.x, r.antes, r.nuevo); } catch (e) { det.push('⚠ ' + r.x + ': ' + e.message); if (e.grave) { grave = true; break; } continue; }
        ok++; let m = '✅ ' + r.x + ': guardado';
        try { await mandaRec(r, d); } catch (e) { m += ' en HemoHL7, pero Pase HD no se enteró (' + e.message + ')'; }
        st('Bajando la hoja nueva de ' + r.x + '…');
        try { const h = await hojaDe(r.x, fechaMx(fecha), d.l); await mandar(r.e, { t: 'hoja', e: r.e, x: r.x, n: h.nm, buf: h.buf }); hj++; m += ' y hoja actualizada'; }
        catch (e) { m += '. ⚠ Hoja: ' + e.message; }
        det.push(m); resTxt = det.map(esc).join('<br>'); pinta();
      }
      try { await refrescar(); } catch (e) { }
    } finally {
      tapar(false); corriendo = false; const falta = L.length - ok, t = 'Recordatorios guardados en HemoHL7: ' + ok + ' de ' + L.length + ' · hojas nuevas: ' + hj;
      enviar({ t: 'fin', txt: t + (falta ? ' · revisa el panel' : '') });
      st((grave ? 'Me detuve por seguridad. ' : parar ? 'Detenido. ' : '') + t + '.', falta > 0 || hj < ok); parar = false;
      if (det.length < L.length) det.push('Sin tocar: ' + L.slice(det.length).map(r => r.x).join(', '));
      resTxt = det.map(esc).join('<br>'); pinta();
    }
  }

  // ---------- Notas médicas (tipo Diaria, con la fecha de la sesión) ----------
  let revN = null, conNotas = false;
  const enNotas = () => form() === 'FormaEvolucionRepMed';
  const notaAbierta = () => { const b = btn('ACEPTAR'); return enNotas() && !!b && !b.disabled; };
  const memo = () => D().querySelector('textarea[name="IWDBMEMO1"]');
  const tipoSel = () => D().querySelector('select[name="TIPOCB"]');
  const tipoTxt = () => { const s = tipoSel(); return s && s.selectedOptions[0] ? norm(s.selectedOptions[0].text) : ''; };
  const fechaNota = () => { const a = D().querySelector('input[name="DBDATE1"]'), b = id('DBDATE1calvalue'); return a && b && a.value === b.value ? a.value : ''; };
  const historial = () => [...((id('IWCOMBOBOX1') || {}).options || [])].map(o => norm(o.text));
  const diarias = f => historial().map((t, i) => t.startsWith(f + ' ') && / DI$/.test(t) ? i : -1).filter(i => i >= 0);
  const palabras = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter(w => w.length > 2);
  const mismoNombre = (a, b) => { const A = palabras(a), B = palabras(b); return A.length > 0 && A.filter(w => B.includes(w)).length >= Math.min(2, A.length); };
  async function salirNotas() {
    if (notaAbierta()) throw new Error('Hay una nota abierta sin guardar en HemoHL7; ciérrala tú primero');
    await pulsa('REGRESAR');
  }
  async function abrirNotas(x) {
    if (notaAbierta()) throw new Error('Hay una nota abierta sin guardar en HemoHL7; ciérrala tú primero');
    if (form() === 'FormaPrescripcion') await salirPresc();
    if (form() === 'FormaImprime') await pulsa('CANCELAR');
    if (enLabs()) await salirLabs();
    if (!enNotas()) { if (form() !== 'FormaEntrada') throw new Error('Abre la pantalla principal de HemoHL7'); await pulsa('EVOLUCIONREPMED'); }
    if (!enNotas()) throw new Error('No se abrió Notas Médicas');
    return await buscar(x);
  }
  // Nueva → Diaria, fecha, texto → Revisar tamaño (el servidor lo regresa y se compara) → Aceptar → se vuelve a leer lo guardado
  async function subirNota(r, f) {
    const nm = await abrirNotas(r.x);
    if (norm(nm) !== norm(r.nm)) throw new Error('el paciente no es el que revisaste');
    if (diarias(f).length) throw new Error('ya tiene nota diaria del ' + f + '; no se duplicó');
    let aviso = '', enviado = false, sigue; const oye = () => { const w = W(); w.alert = t => { aviso = String(t); if (sigue) sigue(); }; w.confirm = t => { aviso = String(t); if (sigue) sigue(); return false; }; };
    const revisa = () => {
      if (!notaAbierta() || norm((id('IWLABEL25') || {}).textContent) !== norm(nm)) throw new Error('la nota nueva no quedó abierta en ese paciente');
      if (tipoTxt() !== 'Diaria') throw new Error('no se pudo poner el tipo «Diaria»');
      if (fechaNota() !== f) throw new Error('HemoHL7 no aceptó la fecha ' + f);
      if (norm(memo().value) !== norm(r.txt)) throw new Error('HemoHL7 cambió o cortó el texto de la nota');
    };
    try {
      await pulsa('NUEVA');
      if (!notaAbierta() || !memo() || memo().readOnly || !tipoSel()) throw new Error('no se abrió la nota nueva');
      if (memo().value.trim()) throw new Error('la nota nueva no venía vacía');
      const o = [...tipoSel().options].find(z => norm(z.text) === 'Diaria'); if (!o) throw new Error('no encontré el tipo «Diaria»');
      setv('TIPOCB', o.value); const cv = id('DBDATE1calvalue'); if (!cv) throw new Error('no encontré la fecha de la nota'); cv.value = f; setv('DBDATE1', f); setv('IWDBMEMO1', r.txt);
      revisa(); oye(); await pulsa('REVISARTAMANIO'); revisa();
      const tam = +String((id('IWLABEL9') || {}).textContent).replace(/\D/g, ''); if (!tam || tam > 4000) throw new Error(tam ? 'mide ' + tam + ' y el máximo es 4000' : 'HemoHL7 no midió la nota');
      const conAviso = new Promise(z => { sigue = z; }).then(() => S(8000)); aviso = ''; oye(); enviado = true;
      const nv = pulsa('ACEPTAR'); nv.catch(() => { });
      await Promise.race([nv, conAviso]);
      if (notaAbierta()) throw new Error('HemoHL7 no aceptó la nota' + (aviso ? ': ' + aviso : ''));
    } catch (e) {
      if (notaAbierta()) { try { await pulsa('CANCELAR'); } catch (_) { e.message += '; quedó abierta, ciérrala con Cancelar'; e.grave = true; } }
      else if (enviado) { e.message = 'no se sabe si se guardó (' + e.message + '); revísala en HemoHL7'; e.grave = true; }
      throw e;
    }
    try {
      await abrirNotas(r.x); const d = diarias(f);
      if (d.length !== 1) throw new Error(d.length ? 'aparecen ' + d.length + ' notas diarias de ese día' : 'no aparece con la fecha ' + f);
      const c = id('IWCOMBOBOX1'); if (c.selectedIndex !== d[0]) { await navega(() => { c.selectedIndex = d[0]; c.dispatchEvent(new (W().Event)('change', { bubbles: true })); }); await S(250); }
      if (id('IWCOMBOBOX1').selectedIndex !== d[0] || tipoTxt() !== 'Diaria' || norm(memo().value) !== norm(r.txt)) throw new Error('lo guardado no coincide con la nota');
    } catch (e) { e.message = 'se envió, pero al comprobarla ' + e.message + '; revísala en HemoHL7'; e.grave = true; throw e; }
  }
  async function prepararNotas() {
    if (corriendo) return; corriendo = true; parar = false; resTxt = ''; pinta();
    const f = fechaMx(fecha), tt = turno, R = [], ya = [], no = [], mal = [];
    try {
      st('Pidiendo las notas a Pase HD…'); const m = await mandar('notas', { t: 'notas', fecha, turno: tt }); const L = [];
      for (const p of m.L) {
        if (!p.hecha) { no.push(p.x); continue; }
        if (!p.txt) { mal.push(p.x + ': marcada como hecha, pero sin texto; ábrela en Pase y vuelve a marcarla'); continue; }
        const lg = p.txt.replace(/\r?\n/g, '\r\n').length; if (lg > 4000) { mal.push(p.x + ': mide ' + lg + ' y el máximo es 4000'); continue; }
        const z = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(p.txt.slice(0, 250)), fz = z ? z[1].padStart(2, '0') + '/' + z[2].padStart(2, '0') + '/' + z[3] : '';
        if (fz !== f) { mal.push(p.x + ': la nota dice ' + (fz || 'sin fecha') + ' y la sesión es del ' + f); continue; }
        L.push(p);
      }
      let k = 0;
      for (const p of L) {
        if (parar) break; st('Revisando ' + p.x + ' (' + (++k) + ' de ' + L.length + ')…');
        try {
          const nm = await abrirNotas(p.x);
          if (diarias(f).length) { ya.push(p.x); continue; }
          if (!mismoNombre(p.n, nm)) { mal.push(p.x + ': en HemoHL7 ese expediente es de «' + nm + '» y en Pase de «' + (p.n || 'sin nombre') + '»'); continue; }
          const hueco = /_{2,}/.test(p.txt); R.push({ x: p.x, nm, txt: p.txt, hueco, on: !hueco });
        } catch (e) { mal.push(p.x + ': ' + e.message); }
      }
      if (R.length && !parar) { revN = { f, t: tt, R }; mini = false; pintaMin(); }
      st(parar ? 'Detenido. No se subió nada.' : R.length ? 'Notas listas para subir. Todavía no se guarda nada en HemoHL7.' : 'No hay notas por subir del T' + tt + '.', !!mal.length);
    } catch (e) { st(e.message, true); }
    corriendo = false; parar = false;
    resTxt = [ya.length ? '✅ Ya estaban en HemoHL7: ' + ya.join(', ') : '', no.length ? '○ Sin marcar como hechas: ' + no.join(', ') : ''].concat(mal.map(t => '⚠ ' + t)).filter(Boolean).map(esc).join('<br>'); pinta();
  }
  const btnNotas = () => { const n = revN.R.filter(r => r.on).length, b = $('#hh-nsi'); if (b) { b.disabled = !n; b.textContent = 'Subir ' + n + ' nota' + (n === 1 ? '' : 's') + ' a HemoHL7'; } };
  function pintaRevN() {
    return firma() + `<div class="row"><span class="mu">T${revN.t} · tipo Diaria · fecha ${esc(revN.f)}</span>${revN.R.length > 5 ? '<button id="hh-n5">Solo las primeras 5</button>' : ''}</div>`
      + revN.R.map((r, k) => `<div class="rv"><label><input type="checkbox" data-rn="${k}" ${r.on ? 'checked' : ''}><span>${esc(r.x)} · ${esc(r.nm)}</span></label>${r.hueco ? '<span class="err">⚠ Tiene espacios sin llenar (__).</span>' : ''}<details><summary class="mu">Ver nota (${r.txt.length} car.)</summary><pre>${esc(r.txt)}</pre></details></div>`).join('')
      + `<p class="mu">Quedan guardadas en el expediente a nombre del usuario que entró a HemoHL7.</p><button class="pr" id="hh-nsi"></button><div style="margin-top:6px"><button id="hh-nno">Cancelar</button></div><div class="mu" style="margin-top:8px">${resTxt}</div>`;
  }
  async function subirNotas() {
    if (corriendo || !revN) return; const { f, R } = revN, L = R.filter(r => r.on); if (!L.length) return;
    revN = null; corriendo = true; parar = false; resTxt = ''; pinta();
    let ok = 0, grave = false; const det = [];
    try {
      for (const r of L) {
        if (parar) break; st('Subiendo la nota de ' + r.x + ' (' + (det.length + 1) + ' de ' + L.length + ')…');
        try { await subirNota(r, f); ok++; det.push('✅ ' + r.x + ': nota guardada y comprobada'); }
        catch (e) { det.push('⚠ ' + r.x + ': ' + e.message); if (e.grave) { grave = true; break; } }
        resTxt = det.map(esc).join('<br>'); pinta();
      }
    } finally {
      corriendo = false; const t = 'Notas subidas a HemoHL7: ' + ok + ' de ' + L.length; enviar({ t: 'fin', txt: t + (ok < L.length ? ' · revisa el panel' : '') });
      st((grave ? 'Me detuve por seguridad. ' : parar ? 'Detenido. ' : '') + t + '.', ok < L.length); parar = false;
      if (det.length < L.length) det.push('Sin tocar: ' + L.slice(det.length).map(r => r.x).join(', '));
      resTxt = det.map(esc).join('<br>'); pinta();
    }
  }

  // ---------- Laboratorios: solo se leen de HemoHL7 (nunca se toca Nueva ni Modificar) y se completan en Pase HD ----------
  let conLabs = false, revL = null, rango = '12';
  try { const r = localStorage.getItem('hh-rango'); if (/^(1|6|12|0)$/.test(r || '')) rango = r; } catch (e) { }
  const enLabs = () => form() === 'FormaLaboratorio';
  const isoMx = t => { const m = /^(\d\d)\/(\d\d)\/(\d{4})/.exec(norm(t)); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
  const labAbierto = () => { const b = btn('ACEPTAR'); return enLabs() && !!b && !b.disabled; };
  async function salirLabs() {
    if (labAbierto()) throw new Error('Hay unos laboratorios abiertos sin guardar en HemoHL7; ciérralos tú primero');
    await pulsa('REGRESAR');
  }
  async function abrirLabs(x) {
    if (labAbierto()) throw new Error('Hay unos laboratorios abiertos sin guardar en HemoHL7; ciérralos tú primero');
    if (form() === 'FormaPrescripcion') await salirPresc();
    if (enNotas()) await salirNotas();
    if (form() === 'FormaImprime') await pulsa('CANCELAR');
    if (!enLabs()) {
      if (form() !== 'FormaEntrada') throw new Error('Abre la pantalla principal de HemoHL7');
      await buscar(x); // sin paciente cargado, HemoHL7 no abre Laboratorios
      const b = [...D().querySelectorAll('input[type=button]')].find(z => /^laboratorios?$/i.test(norm(z.value))); if (!b) throw new Error('No encontré el botón Laboratorios');
      await pulsa(b.name);
    }
    if (!enLabs()) throw new Error('No se abrió Laboratorios');
    return await buscar(x);
  }
  // fechas que ofrece HemoHL7, de la más nueva a la más vieja
  const fechasLab = () => [...((id('IWCOMBOBOX1') || {}).options || [])].map((o, i) => ({ i, f: isoMx(o.text) })).filter(o => o.f);
  function leeLab() {
    const d = {}; let casillas = 0;
    D().querySelectorAll('span[id^="DBAE"],span[id^="DBCB"],span[id^="TIWDBADVEDIT"]').forEach(e => { if (e.closest('#hojas-hl7')) return; casillas++; const t = norm(e.textContent); if (t) d[e.id.replace(/DIV$/, '')] = t; });
    if (!casillas) throw new Error('No encontré las casillas de resultados');
    return d;
  }
  async function irFecha(o, x, nm) {
    if (!enLabs()) throw new Error('Se cerró Laboratorios'); // en la pantalla principal ese mismo selector es el de clínica
    const c = id('IWCOMBOBOX1');
    if (c.selectedIndex !== o.i) { await navega(() => { c.selectedIndex = o.i; c.dispatchEvent(new (W().Event)('change', { bubbles: true })); }); await S(200); }
    const z = id('IWCOMBOBOX1');
    if (!enLabs() || !z || z.selectedIndex !== o.i || isoMx((z.selectedOptions[0] || {}).text) !== o.f || nz((id('AE1') || {}).value) !== nz(x) || norm((id('IWLABEL25') || {}).textContent) !== norm(nm)) throw new Error('HemoHL7 no abrió los resultados del ' + fechaMx(o.f));
  }
  const desde = () => { if (+rango < 2) return ''; const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - +rango); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01'; };
  // «un solo paciente»: si está escrito, traer y subir se limitan a él
  let uno = '', conUno = false;
  const deQuien = () => uno ? 'de ' + uno.toUpperCase() : 'del T' + turno;
  function rotulos() { const a = $('#hh-lb'), b = $('#hh-ls'); if (a) a.textContent = '⬇ Traer labs ' + deQuien(); if (b) { b.textContent = '⬆ Subir labs ' + deQuien(); b.style.display = uno ? '' : 'none'; } }
  async function traerLabs() {
    if (corriendo) return; let L = ((lista && lista[turno]) || []).slice(), solo1 = null;
    if (uno) { try { solo1 = (await mandar('pac', { t: 'labs-pac', x: uno })).p; L = [solo1]; } catch (e) { st(e.message, true); return; } }
    if (!L.length) return;
    corriendo = true; parar = false; resTxt = ''; L.forEach(p => estados[p.x] = ''); pinta();
    let hechos = 0, nF = 0, nV = 0; const mal = [], sin = [], nuevos = [], conf = [], notas = [];
    try {
      try { await refrescar(); } catch (e) { }
      const sabe = {}; ((lista && lista[turno]) || []).forEach(p => sabe[p.x] = p.lf || []); if (solo1) sabe[solo1.x] = solo1.lf || [];
      for (const p of L) {
        if (parar) break; const que = 'Labs de ' + p.x + ' (' + (hechos + mal.length + 1) + ' de ' + L.length + ')';
        estados[p.x] = '⏳ leyendo…'; pinta(); st(que + '…');
        const leido = []; let fallo = null, vacio = false;
        try {
          const nm = await abrirLabs(p.x);
          if (p.n && !mismoNombre(p.n, nm)) throw new Error('en HemoHL7 ese expediente es de «' + nm + '» y en Pase de «' + p.n + '»');
          const F = fechasLab(), ya = new Set(sabe[p.x] || []), min = desde();
          if (!F.length) vacio = true;
          const ult = F.reduce((a, o) => o.f > a ? o.f : a, ''); // la más nueva siempre se vuelve a leer, por si la corrigieron
          const Q = F.filter(o => o.f === ult || (rango !== '1' && !ya.has(o.f) && o.f >= min));
          for (const o of Q) {
            if (parar) break; if (Q.length > 1) st(que + ': fecha ' + (leido.length + 1) + ' de ' + Q.length + '…');
            await irFecha(o, p.x, nm); leido.push({ f: o.f, d: leeLab() });
          }
        } catch (e) { fallo = e; }
        // aunque una fecha falle, lo ya leído de ese paciente se guarda
        if (leido.length) {
          try {
            const r = await mandar('l:' + p.e, { t: 'labs', e: p.e, x: p.x, L: leido });
            nF += r.fechas.length; nV += r.n; if (r.n) nuevos.push(p.x + ': ' + r.n + ' resultado' + (r.n === 1 ? '' : 's') + ' (' + r.fechas.map(f => fechaMx(f)).join(', ') + ')');
            r.conf.forEach(c => conf.push(Object.assign({ e: p.e, x: p.x, usa: null }, c)));
            r.otra.forEach(o => notas.push(p.x + ': lo del ' + fechaMx(o.f) + ' ya está en Pase con fecha ' + fechaMx(o.p) + '; no se duplicó'));
            r.raro.forEach(t => notas.push(p.x + ': no entendí ' + t));
          } catch (e) { fallo = fallo || e; }
        }
        if (fallo) { estados[p.x] = '⚠ ' + fallo.message; mal.push(p.x + ': ' + fallo.message + (leido.length ? ' (lo demás que alcancé a leer sí se procesó)' : '')); }
        else { hechos++; if (vacio) sin.push(p.x); estados[p.x] = vacio ? '○ sin laboratorios en HemoHL7' : '✅ leído'; }
        pinta();
      }
    } catch (e) { mal.push(e.message); }
    corriendo = false;
    const t = 'Labs: ' + hechos + ' de ' + L.length + ' pacientes revisados · ' + nV + ' resultado' + (nV === 1 ? '' : 's') + ' nuevo' + (nV === 1 ? '' : 's') + ' en Pase HD' + (conf.length ? ' · ' + conf.length + ' distinto' + (conf.length === 1 ? '' : 's') : '');
    enviar({ t: 'fin', txt: t }); st((parar ? 'Detenido. ' : '') + t + '.', !!mal.length); parar = false;
    resTxt = mal.map(z => '⚠ ' + z).concat(nuevos.map(z => '✅ ' + z), notas.map(z => '○ ' + z), sin.length ? ['○ Sin laboratorios en HemoHL7: ' + sin.join(', ')] : []).map(esc).join('<br>');
    if (conf.length) { revL = conf; mini = false; pintaMin(); }
    pinta();
  }
  const btnLabs = () => { const n = revL.filter(c => c.usa !== null).length, b = $('#hh-lsi'); if (b) { b.disabled = !n; b.textContent = 'Guardar lo elegido (' + n + ') en Pase HD'; } };
  function pintaRevL() {
    return `<p class="mu">Estos resultados son distintos en Pase HD y en HemoHL7. No se cambió nada: elige cuál es el correcto. Los que no elijas se quedan como están.</p>`
      + revL.map((c, k) => `<div class="rv"><label style="cursor:default"><span>${esc(c.x)} · ${esc(c.n)} · ${esc(fechaMx(c.f))}</span></label><div><label style="font-weight:400"><input type="radio" name="hl${k}" data-rl="${k}" value="0" ${c.usa === false ? 'checked' : ''}><span>Pase HD: <b>${esc(c.a)}</b></span></label><label style="font-weight:400"><input type="radio" name="hl${k}" data-rl="${k}" value="1" ${c.usa === true ? 'checked' : ''}><span>HemoHL7: <b>${esc(c.h)}</b></span></label></div></div>`).join('')
      + `<p class="mu">Solo cambia Pase HD. En HemoHL7 no se toca nada.</p><button class="pr" id="hh-lsi"></button><div style="margin-top:6px"><button id="hh-lno">Dejar todo como está</button></div><div class="mu" style="margin-top:8px">${resTxt}</div>`;
  }
  async function guardarElegidos() {
    if (corriendo || !revL) return; const L = revL.filter(c => c.usa !== null); if (!L.length) return;
    revL = null; corriendo = true; pinta(); st('Guardando en Pase HD…'); const G = {}, mal = []; let ok = 0;
    L.forEach(c => (G[c.e] = G[c.e] || []).push(c));
    for (const e in G) { try { await mandar('le:' + e, { t: 'labs-elige', e, C: G[e].map(c => ({ f: c.f, k: c.k, a: c.a, h: c.h, usa: c.usa })) }); ok += G[e].length; } catch (err) { mal.push('⚠ ' + G[e][0].x + ': ' + err.message); } }
    corriendo = false; const t = 'Diferencias resueltas en Pase HD: ' + ok + ' de ' + L.length; enviar({ t: 'fin', txt: t }); st(t + '.', !!mal.length);
    resTxt = mal.map(esc).concat(resTxt || []).join('<br>'); pinta();
  }

  // ---------- Subir a HemoHL7 los laboratorios que solo están en Pase HD ----------
  let revS = null, conSube = false, labPend = null, verOtros = false;
  // pendientes: primero los del turno elegido; el resto, plegado. Se suben de uno en uno
  function pintaPend(L) {
    if (!labPend) return ''; const T = labPend.filter(p => L.some(z => z.e === p.e)), O = labPend.filter(p => !T.includes(p));
    const li = p => `<li style="align-items:center"><b>${esc(p.x)}</b><span>${esc(p.f.map(fechaMx).join(', '))}</span><button data-lsu="${esc(p.e)}">⬆ Subir</button></li>`;
    return `<div style="width:100%"><b style="font-size:13px">Labs por subir a HemoHL7 (${labPend.length})</b>${T.length ? '<ul>' + T.map(li).join('') + '</ul>' : `<div class="mu">Ninguno en el T${turno}.</div>`}${O.length ? `<button class="pl" id="hh-lo">${verOtros ? '▾ Ocultar' : '▸ Ver'} otros pacientes (${O.length})</button>${verOtros ? '<ul>' + O.map(li).join('') + '</ul>' : ''}` : ''}</div>`;
  }
  // usuario y clínica con los que se entró: así quedará firmado lo que se guarde
  const usuario = () => ([...D().querySelectorAll('span')].filter(e => !e.closest('#hojas-hl7')).map(e => norm(e.textContent)).find(t => /^Dra?\.? \S/.test(t)) || '');
  const clinica = () => norm((id('IWDBLABEL1') || {}).textContent);
  const firma = () => { const n = usuario(), c = clinica(); return `<div class="fi">${n ? 'Se guardará en HemoHL7 a nombre de <b>' + esc(n) + '</b>' : '⚠ No alcancé a ver con qué usuario entraste; revísalo arriba a la derecha'}${c ? ' · ' + esc(c) : ''}</div>`; };
  const CALC = ['DBAE8', 'TIWDBADVEDIT1', 'TIWDBADVEDIT2']; // HemoHL7 los puede calcular solo
  const vacioL = t => !norm(t) || /^-+$/.test(norm(t));
  const serie = t => /^neg/i.test(t) ? '1' : /^pos/i.test(t) ? '0' : t;
  function igualL(k, a, h) { // a: lo que manda Pase; h: lo que se ve en HemoHL7. El redondeo no cuenta
    if (/^DBCB/.test(k)) return String(a) === serie(norm(h));
    const x = parseFloat(String(a).replace(',', '.')), y = parseFloat(norm(h).replace(',', '.')); if (!isFinite(x) || !isFinite(y)) return norm(a) === norm(h);
    const dc = t => (String(t).trim().replace(',', '.').split('.')[1] || '').length; return Math.abs(x - y) <= 0.5 * Math.pow(10, -Math.min(dc(a), dc(norm(h)))) + 1e-9;
  }
  const verL7 = (k, v) => /^DBCB/.test(k) ? (v === '1' ? 'Negativo' : v === '0' ? 'Positivo' : v) : v;
  const diasL = (a, b) => Math.abs(new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5;
  // paso 1: comparar. No escribe nada en HemoHL7
  async function prepararSube(sel) {
    if (corriendo) return; corriendo = true; parar = false; resTxt = ''; pinta();
    const R = [], mal = [], dif = [], notas = [], nada = []; let nm7 = {};
    try {
      st('Pidiendo los labs a Pase HD…'); const m = await mandar('sube', { t: 'labs-sube', x: sel.x, fs: sel.fs || null, desde: desde(), solo: !sel.fs && rango === '1' }); nm7 = m.nm; let k = 0;
      for (const p of m.L) {
        if (parar) break; k++; (p.sin || []).forEach(z => notas.push(p.x + ' ' + fechaMx(z.f) + ': solo tiene estudios sin casilla en HemoHL7 (' + z.n.join(', ') + ')')); if (!p.L.length) { nada.push(p.x); continue; }
        st('Comparando labs de ' + p.x + ' (' + k + ' de ' + m.L.length + ')…');
        try {
          const nm = await abrirLabs(p.x); if (!mismoNombre(p.n, nm)) throw new Error('en HemoHL7 ese expediente es de «' + nm + '» y en Pase de «' + (p.n || 'sin nombre') + '»');
          const F = fechasLab(), visto = [], leidas = {}; let algo = false;
          const lee = async o => { if (!leidas[o.i]) { await irFecha(o, p.x, nm); leidas[o.i] = leeLab(); } return leidas[o.i]; };
          for (const x of p.L) {
            if (parar) break; const fx = fechaMx(x.f); x.raro.forEach(t => notas.push(p.x + ' ' + fx + ': no se puede subir ' + t)); const ks = Object.keys(x.d); if (!ks.length) continue;
            const mis = F.filter(o => o.f === x.f);
            if (mis.length > 1) { mal.push(p.x + ': HemoHL7 tiene ' + mis.length + ' capturas del ' + fx + '; complétala a mano'); continue; }
            if (mis.length) {
              const h = await lee(mis[0]), falta = {}; let dd = 0;
              ks.forEach(c => { if (vacioL(h[c])) falta[c] = x.d[c]; else if (!igualL(c, x.d[c], h[c])) { dd++; dif.push(p.x + ' ' + fx + ' ' + (nm7[c] || c) + ': Pase ' + verL7(c, x.d[c]) + ' / HemoHL7 ' + h[c]); } });
              if (Object.keys(falta).length) { R.push({ e: p.e, x: p.x, nm, f: x.f, hs: x.hs, nueva: false, d: falta, antes: h, aj: (x.aj || []).filter(t => Object.keys(falta).some(c => t.startsWith((nm7[c] || c) + ' '))), on: true }); algo = true; } else visto.push({ f: x.f, hs: x.hs });
              continue;
            }
            let otra = ''; // ¿la misma muestra, capturada en HemoHL7 con otra fecha?
            for (const o of F.filter(o => diasL(o.f, x.f) <= 7)) { const h = await lee(o), c = ks.filter(z => !vacioL(h[z])); if (c.length >= 4 && c.every(z => igualL(z, x.d[z], h[z]))) { otra = o.f; break; } }
            if (otra) { notas.push(p.x + ': lo del ' + fx + ' ya está en HemoHL7 con fecha ' + fechaMx(otra) + '; no se duplica'); visto.push({ f: x.f, hs: x.hs }); continue; }
            R.push({ e: p.e, x: p.x, nm, f: x.f, hs: x.hs, nueva: true, d: x.d, antes: null, aj: x.aj, on: true }); algo = true;
          }
          if (visto.length) { try { await mandar('lv:' + p.e, { t: 'labs-visto', e: p.e, V: visto }); } catch (e) { } }
          if (!algo) nada.push(p.x);
        } catch (e) { mal.push(p.x + ': ' + e.message); }
      }
      if (R.length && !parar) { revS = { R, nm: nm7, quien: usuario(), cl: clinica() }; mini = false; pintaMin(); }
      if (!R.length) try { await refrescar(); } catch (e) { }
      st(parar ? 'Detenido. No se subió nada.' : R.length ? 'Labs listos para subir. Todavía no se guarda nada en HemoHL7.' : 'No falta nada por subir de ' + sel.x.toUpperCase() + '.', !!mal.length);
    } catch (e) { st(e.message, true); }
    corriendo = false; parar = false;
    resTxt = mal.map(z => '⚠ ' + z).concat(dif.length ? ['≠ Distintos (no se reemplazan): '].concat(dif) : [], notas.map(z => '○ ' + z), nada.length ? ['○ Sin labs por subir: ' + nada.join(', ')] : []).map(esc).join('<br>'); pinta();
  }
  const btnSube = () => { const n = revS.R.filter(r => r.on).length, b = $('#hh-ssi'); if (b) { b.disabled = !n; b.textContent = 'Guardar ' + n + ' captura' + (n === 1 ? '' : 's') + ' en HemoHL7'; } };
  function pintaRevS() {
    return firma() + (revS.R.length > 1 ? '<div class="row"><button id="hh-s1">Solo la primera</button></div>' : '')
      + revS.R.map((r, k) => `<div class="rv"><label><input type="checkbox" data-rs="${k}" ${r.on ? 'checked' : ''}><span>${esc(r.x)} · ${esc(r.nm)}</span></label><div><b>${esc(fechaMx(r.f))}</b> · ${r.nueva ? 'captura nueva' : 'llenar casillas vacías'}</div><div>${Object.keys(r.d).map(c => esc(revS.nm[c] || c) + ' <b>' + esc(verL7(c, r.d[c])) + '</b>').join(' · ')}</div>${r.aj && r.aj.length ? `<span class="mu">Redondeo de HemoHL7: ${esc(r.aj.join(', '))}</span>` : ''}</div>`).join('')
      + `<p class="mu">Solo se llenan casillas vacías; lo que ya está en HemoHL7 no se cambia.</p><button class="pr" id="hh-ssi"></button><div style="margin-top:6px"><button id="hh-sno">Cancelar</button></div><div class="mu" style="margin-top:8px">${resTxt}</div>`;
  }
  // casillas de la captura abierta: texto o lista, con su valor
  const casillasL = () => { const o = {}; D().querySelectorAll('input[type=text],select').forEach(e => { if (!e.closest('#hojas-hl7') && /^(DBAE|DBCB|TIWDBADVEDIT|CB0)\d+$/.test(e.name || '')) o[e.name] = e; }); return o; };
  const valL = e => e.tagName === 'SELECT' ? (e.value === '-1' ? '' : e.value) : norm(e.value);
  // paso 2 (ya confirmado): Nueva o Modificar → llenar vacías → comprobar → Aceptar → volver a leer
  async function escribeLab(r) {
    const fx = fechaMx(r.f); if (usuario() !== revQ.quien || clinica() !== revQ.cl) { const e = new Error('cambió el usuario o la clínica de HemoHL7; no se guardó'); e.grave = true; throw e; }
    const nm = await abrirLabs(r.x); if (norm(nm) !== norm(r.nm)) throw new Error('el paciente no es el que revisaste');
    const F = fechasLab(), mis = F.filter(o => o.f === r.f), igualFoto = (a, b) => Object.keys(Object.assign({}, a, b)).every(k => norm(a[k]) === norm(b[k]));
    if (r.nueva ? mis.length : mis.length !== 1) throw new Error('cambió en HemoHL7 mientras revisabas; no se guardó');
    if (!r.nueva) { await irFecha(mis[0], r.x, nm); if (!igualFoto(leeLab(), r.antes)) throw new Error('cambió en HemoHL7 mientras revisabas; no se guardó'); }
    let aviso = '', enviado = false;
    try {
      await pulsa(r.nueva ? 'NUEVA' : 'MODIFICAR');
      if (!labAbierto() || norm((id('IWLABEL25') || {}).textContent) !== norm(nm)) throw new Error('no se abrió la captura de ese paciente');
      const C = casillasL(), ini = {}; for (const k in C) ini[k] = valL(C[k]);
      if (Object.keys(C).length < 10) throw new Error('no encontré las casillas de la captura');
      if (r.nueva && Object.keys(ini).some(k => ini[k])) throw new Error('la captura nueva no venía vacía');
      if (!r.nueva) for (const k in r.antes) if (C[k] && !vacioL(r.antes[k]) && !igualL(k, ini[k], r.antes[k])) throw new Error('al abrir Modificar cambió ' + (revQ.nm[k] || k));
      for (const k in r.d) {
        const c = C[k], n = revQ.nm[k] || k, v = String(r.d[k]); if (!c) throw new Error('no encontré la casilla de ' + n);
        if (ini[k]) throw new Error('la casilla de ' + n + ' ya no está vacía'); if (c.maxLength > 0 && v.length > c.maxLength) throw new Error(n + ' no cabe en la casilla');
        if (c.tagName === 'SELECT' && ![...c.options].some(o => o.value === v && (v === '1' ? /^neg/i : /^pos/i).test(norm(o.text)))) throw new Error('HemoHL7 cambió las opciones de ' + n);
      }
      if (r.nueva) { const cv = id('DBDATE1calvalue'); if (!cv || !D().querySelector('input[name="DBDATE1"]')) throw new Error('no encontré la fecha de la captura'); cv.value = fx; setv('DBDATE1', fx); if (fechaNota() !== fx) throw new Error('no se pudo poner la fecha ' + fx); }
      for (const k in r.d) setv(k, String(r.d[k]));
      for (const k in C) if (valL(C[k]) !== (k in r.d ? String(r.d[k]) : ini[k])) throw new Error('no se pudo llenar bien ' + (revQ.nm[k] || k));
      const w = W(); let sigue; const conAviso = new Promise(z => { sigue = z; }).then(() => S(8000));
      w.alert = t => { aviso = String(t); sigue(); }; w.confirm = t => { aviso = String(t); sigue(); return false; }; enviado = true;
      const nv = pulsa('ACEPTAR'); nv.catch(() => { }); await Promise.race([nv, conAviso]);
      if (labAbierto()) throw new Error('HemoHL7 no aceptó los resultados' + (aviso ? ': ' + aviso : ''));
    } catch (e) {
      if (labAbierto()) { try { await pulsa('CANCELAR'); } catch (_) { e.message += '; quedó abierta, ciérrala con Cancelar'; e.grave = true; } }
      else if (enviado) { e.message = 'no se sabe si se guardó (' + e.message + '); revísalo en HemoHL7'; e.grave = true; }
      throw e;
    }
    try {
      if (norm(await abrirLabs(r.x)) !== norm(nm)) throw new Error('no abrió al mismo paciente');
      const G = fechasLab(), y = G.filter(o => o.f === r.f); if (y.length !== 1) throw new Error(y.length ? 'aparecen ' + y.length + ' capturas del ' + fx : 'no aparece la fecha ' + fx);
      if (G.length !== F.length + (r.nueva ? 1 : 0)) throw new Error('cambió el número de capturas');
      await irFecha(y[0], r.x, nm); const h = leeLab();
      for (const k in r.d) if (!igualL(k, r.d[k], h[k] || '')) throw new Error((revQ.nm[k] || k) + ' no quedó con el valor enviado');
      Object.keys(Object.assign({}, h, r.antes || {})).forEach(k => { if (!(k in r.d) && !CALC.includes(k) && (vacioL(h[k]) ? '' : norm(h[k])) !== (vacioL((r.antes || {})[k]) ? '' : norm(r.antes[k]))) throw new Error((revQ.nm[k] || k) + ' quedó distinto'); });
      return h;
    } catch (e) { e.message = 'se envió, pero al comprobar: ' + e.message + '; revísalo en HemoHL7'; e.grave = true; throw e; }
  }
  let revQ = null;
  async function subirLabs() {
    if (corriendo || !revS) return; const L = revS.R.filter(r => r.on); if (!L.length) return;
    revQ = revS; revS = null; corriendo = true; parar = false; resTxt = ''; pinta();
    let ok = 0, grave = false; const det = [];
    try {
      for (const r of L) {
        if (parar) break; st('Guardando labs de ' + r.x + ' (' + (det.length + 1) + ' de ' + L.length + ')…');
        try {
          await escribeLab(r); ok++; let m = '✅ ' + r.x + ' ' + fechaMx(r.f) + ': guardado y comprobado';
          try { await mandar('lv:' + r.e, { t: 'labs-visto', e: r.e, V: [{ f: r.f, hs: r.hs }] }); } catch (e) { m += ' (Pase HD no se enteró)'; }
          det.push(m);
        } catch (e) { det.push('⚠ ' + r.x + ' ' + fechaMx(r.f) + ': ' + e.message); if (e.grave) { grave = true; break; } }
        resTxt = det.map(esc).join('<br>'); pinta();
      }
      try { await refrescar(); } catch (e) { }
    } finally {
      corriendo = false; const t = 'Labs guardados en HemoHL7: ' + ok + ' de ' + L.length; enviar({ t: 'fin', txt: t + (ok < L.length ? ' · revisa el panel' : '') });
      st((grave ? 'Me detuve por seguridad. ' : parar ? 'Detenido. ' : '') + t + '.', ok < L.length); parar = false;
      if (det.length < L.length) det.push('Sin tocar: ' + L.slice(det.length).map(r => r.x + ' ' + fechaMx(r.f)).join(', '));
      resTxt = det.map(esc).join('<br>'); pinta();
    }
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
          const resp = await mandar(p.e, { t: 'hoja', e: p.e, x: p.x, n: h.nm, buf: h.buf });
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
