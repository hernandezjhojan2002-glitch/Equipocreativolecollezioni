/* ============================================================
   AVISOS AL CELULAR · Equipo Creativo LE COLLEZIONI
   - Practicante: tarjeta "Avisos en este celular" con Activar / Probar / Desactivar.
   - Admin: Nuevo → "Avisos al celular": activar en su dispositivo, ver quién los tiene
     y revisar que la configuración de Supabase esté lista.
   Las notificaciones las manda la función "avisos" de Supabase (ver supabase/avisos.sql).
   ============================================================ */
(function () {
  'use strict';
  if (typeof STATE === 'undefined' || typeof supa === 'undefined' || typeof SUPABASE_URL === 'undefined') return;

  const SOPORTA = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const IOS = typeof esIOS === 'function' ? esIOS() : /iphone|ipad|ipod/i.test(navigator.userAgent);
  const INSTALADA = typeof esStandalone === 'function' ? esStandalone() : false;
  const FUNC = SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/avisos';

  if (typeof ICONS === 'object' && !ICONS.avisos) ICONS.avisos = '<path d="M4 11V7a4 4 0 118 0v4l1.2 1.6H2.8z"/><path d="M6.6 13.8a1.6 1.6 0 002.8 0"/><path d="M12.6 2.6l.9-.9M13.6 5.2h1.2"/>';

  const CSS = `
.av-card{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:var(--panel);border:1px solid var(--line);border-radius:var(--r-md);padding:14px 16px;margin:0 0 16px;}
.av-card .t{display:flex;gap:12px;align-items:center;min-width:0;flex:1 1 240px;}
.av-card .t svg{width:24px;height:24px;flex:none;}
.av-card b{font-weight:500;display:block;}
.av-card span{font-size:13px;color:var(--ink-2);line-height:1.45;}
.av-card .a{display:flex;gap:6px;flex-wrap:wrap;align-items:center;}
.av-card.on{padding:10px 14px;}
.av-card.on .t svg{color:var(--ok);}
.av-link{border:0;background:transparent;color:var(--ink-2);font-size:13px;cursor:pointer;padding:6px 4px;text-decoration:underline;text-underline-offset:3px;}
.av-msg{flex-basis:100%;font-size:13px;color:var(--warn);margin:2px 0 0;}
.av-msg.ok{color:var(--ok);}
.av-lista{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-direction:column;gap:2px;}
.av-lista li{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);font-size:14px;}
.av-lista li:last-child{border-bottom:0;}
.av-lista .si{color:var(--ok);font-weight:500;} .av-lista .no{color:var(--ink-3);}
.av-sec{margin:0 0 18px;} .av-sec h4{font-size:14px;font-weight:600;margin:0 0 6px;}
.av-chk{display:flex;gap:8px;font-size:13.5px;line-height:1.45;padding:3px 0;} .av-chk i{font-style:normal;flex:none;width:18px;}
`;
  function ponerCSS() { if (!document.getElementById('av-css')) { const st = document.createElement('style'); st.id = 'av-css'; st.textContent = CSS; document.head.appendChild(st); } }

  /* ---------- utilidades ---------- */
  const b64ABytes = s => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(t + '==='.slice((t.length + 3) % 4)); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const bytesAB64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const dispositivo = () => { const ua = navigator.userAgent; return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Otro'; };
  const baseApp = () => location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');

  async function registro() {
    if (!navigator.serviceWorker) return null;
    try {
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) reg = await navigator.serviceWorker.register('sw.js');
      return await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 8000))]);
    } catch (e) { return null; }
  }
  async function suscripcion() { const reg = await registro(); return reg ? reg.pushManager.getSubscription() : null; }
  const faltaSQL = err => /push_|PGRST202|schema cache|does not exist|42883/i.test(String((err && (err.message + ' ' + err.code)) || err));

  async function clavePublica() {
    const r = await supa.rpc('push_clave_publica');
    if (r.error) throw new Error(faltaSQL(r.error) ? 'sql' : 'red');
    if (r.data) return r.data;
    let res;   // primera vez: la función crea las llaves
    try { res = await fetch(FUNC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'clave' }) }); }
    catch (e) { throw new Error('funcion'); }
    if (!res.ok) throw new Error('funcion');
    const j = await res.json().catch(() => ({}));
    if (!j.publica) throw new Error('funcion');
    return j.publica;
  }

  // quien: { talento, pin } para un practicante, o { admin: true }
  async function activar(quien, silencioso) {
    if (!SOPORTA) throw new Error('no_soporta');
    if (Notification.permission === 'denied') throw new Error('denegado');
    if (Notification.permission !== 'granted') {
      if (silencioso) throw new Error('cancelado');
      const p = await Notification.requestPermission();
      if (p !== 'granted') throw new Error(p === 'denied' ? 'denegado' : 'cancelado');
    }
    const reg = await registro(); if (!reg) throw new Error('sw');
    const pub = await clavePublica();
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey && bytesAB64(sub.options.applicationServerKey) !== pub) { try { await sub.unsubscribe(); } catch (e) {} sub = null; }
    if (!sub) { try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ABytes(pub) }); } catch (e) { throw new Error('suscribir'); } }
    const j = sub.toJSON();
    const r = await supa.rpc('push_guardar', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_url_app: baseApp(),
      p_dispositivo: dispositivo(), p_talento: quien.talento || null, p_pin: quien.pin || null });
    if (r.error) throw new Error(faltaSQL(r.error) ? 'sql' : 'red');
    if (!r.data || !r.data.ok) throw new Error((r.data && r.data.error) || 'red');
    if (!silencioso) { try { await supa.rpc('push_probar', { p_endpoint: j.endpoint }); } catch (e) {} }
    return sub;
  }
  async function desactivar() {
    const s = await suscripcion().catch(() => null);
    if (s) { try { await supa.rpc('push_quitar', { p_endpoint: s.endpoint }); } catch (e) {} try { await s.unsubscribe(); } catch (e) {} }
  }
  async function probar() {
    const s = await suscripcion().catch(() => null);
    if (!s) throw new Error('inactivo');
    const r = await supa.rpc('push_probar', { p_endpoint: s.endpoint });
    if (r.error) throw new Error(faltaSQL(r.error) ? 'sql' : 'red');
    if (!r.data || !r.data.ok) throw new Error((r.data && r.data.error) || 'red');
  }
  // 'instalar' | 'no_soporta' | 'denegado' | 'activo' | 'reactivar' | 'inactivo'
  async function estado() {
    if (IOS && !INSTALADA) return 'instalar';
    if (!SOPORTA) return 'no_soporta';
    if (Notification.permission === 'denied') return 'denegado';
    const s = Notification.permission === 'granted' ? await suscripcion().catch(() => null) : null;
    if (!s) return 'inactivo';
    try { const r = await supa.rpc('push_registrado', { p_endpoint: s.endpoint }); if (r.data === false) return 'reactivar'; } catch (e) {}
    return 'activo';
  }
  function textoError(code, admin) {
    return ({
      denegado: IOS ? 'Los avisos están bloqueados. Actívalos en Ajustes → Notificaciones → Equipo creativo → Permitir notificaciones.'
                    : 'Los avisos están bloqueados en este navegador. Toca el candado de la barra de direcciones → Notificaciones → Permitir, y vuelve a intentar.',
      cancelado: 'No se activaron. Toca otra vez y elige «Permitir».',
      sw: 'No pude preparar la app para los avisos. Ciérrala, ábrela otra vez e intenta de nuevo.',
      suscribir: 'El celular no aceptó los avisos. Revisa tu internet e intenta de nuevo.',
      sql: admin ? 'Falta correr supabase/avisos.sql en Supabase.' : 'Los avisos todavía no están listos. Avísale al jefe.',
      migracion: admin ? 'Falta correr supabase/avisos.sql en Supabase.' : 'Los avisos todavía no están listos. Avísale al jefe.',
      funcion: admin ? 'No pude hablar con la función «avisos»: créala en Supabase y apaga «Verify JWT».' : 'Los avisos todavía no están listos. Avísale al jefe.',
      clave: 'Tu clave no coincide. Sal y vuelve a entrar con tu clave.',
      bloqueado: 'Demasiados intentos con la clave. Espera unos minutos.',
      permiso: 'Tu sesión terminó. Vuelve a entrar.',
      espera: 'Espera unos segundos antes de otra prueba.',
      no_registrado: 'Este celular ya no estaba registrado: toca «Activar avisos» otra vez.',
      no_soporta: 'Este navegador no puede recibir avisos.',
      inactivo: 'Primero activa los avisos.',
      red: 'No pude conectar. Revisa tu internet e intenta de nuevo.'
    })[code] || 'No se pudo. Intenta de nuevo.';
  }

  /* ---------- practicante: tarjeta en "Mis tareas" ---------- */
  let ultimoEstado = null;
  function tarjetaAprendiz(est) {
    const quien = { talento: STATE.talentoId, pin: typeof claveGuardada === 'function' ? claveGuardada(STATE.talentoId) : '' };
    const c = document.createElement('div'); c.className = 'av-card'; c.id = 'av-card';
    const icono = ico('avisos');
    if (est === 'activo') {
      c.classList.add('on');
      c.innerHTML = `<div class="t">${ico('check')}<div><b>Avisos activados en este celular</b></div></div>
        <div class="a"><button type="button" class="av-link" data-a="probar">Probar</button><button type="button" class="av-link" data-a="quitar">Desactivar</button></div>`;
    } else if (est === 'instalar') {
      c.innerHTML = `<div class="t">${icono}<div><b>Recibe avisos en el iPhone</b><span>Instala la app (toca <b style="display:inline;font-weight:600">Instalar app</b> y sigue los pasos), ábrela desde el ícono y activa los avisos ahí.</span></div></div>
        <div class="a"><button type="button" class="btn small" data-a="instalar">Cómo instalar</button></div>`;
    } else if (est === 'denegado') {
      c.innerHTML = `<div class="t">${icono}<div><b>Avisos bloqueados</b><span>${esc(textoError('denegado'))}</span></div></div>`;
    } else {
      c.innerHTML = `<div class="t">${icono}<div><b>Avisos en este celular</b><span>Te llega una notificación cuando te pongan una tarea, cuando la aprueben o la devuelvan, y un día antes de cada entrega.</span></div></div>
        <div class="a"><button type="button" class="btn small" data-a="activar">Activar avisos</button><button type="button" class="av-link" data-a="luego">Ahora no</button></div>`;
    }
    const msg = (t, okk) => { let m = c.querySelector('.av-msg'); if (!m) { m = document.createElement('p'); m.className = 'av-msg'; c.appendChild(m); } m.classList.toggle('ok', !!okk); m.textContent = t; };
    const on = (a, f) => { const b = c.querySelector(`[data-a="${a}"]`); if (b) b.onclick = f; };
    on('activar', async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Activando…';
      try { await activar(quien); ultimoEstado = 'activo'; const n = tarjetaAprendiz('activo'); c.replaceWith(n); const m = document.createElement('p'); m.className = 'av-msg ok'; m.textContent = 'Listo. Te va a llegar un aviso de prueba.'; n.appendChild(m); }
      catch (err) { b.disabled = false; b.textContent = 'Activar avisos'; msg(textoError(err.message)); }
    });
    on('luego', () => { try { localStorage.setItem('ec_avisos_luego', String(Date.now())); } catch (e) {} c.remove(); });
    on('instalar', () => { if (typeof mostrarAyudaInstalar === 'function') mostrarAyudaInstalar(); });
    on('probar', async () => { try { await probar(); msg('Enviado. Debe llegarte en unos segundos.', true); } catch (err) { msg(textoError(err.message)); } });
    on('quitar', async () => { await desactivar(); ultimoEstado = 'inactivo'; c.replaceWith(tarjetaAprendiz('inactivo')); });
    return c;
  }
  async function pintarAprendiz() {
    if (STATE.mode !== 'aprendiz' || STATE._aprEstado !== 'ok') return;
    const main = document.querySelector('#app main'); if (!main) return;
    ponerCSS();
    const poner = est => {
      const viejo = document.getElementById('av-card');
      if (est === 'no_soporta') { if (viejo) viejo.remove(); return; }
      if (est === 'inactivo' || est === 'instalar') {
        let luego = 0; try { luego = +localStorage.getItem('ec_avisos_luego') || 0; } catch (e) {}
        if (Date.now() - luego < 7 * 864e5) { if (viejo) viejo.remove(); return; }
      }
      const n = tarjetaAprendiz(est);
      if (viejo) viejo.replaceWith(n);
      else { const perfil = main.querySelector('.profile-row'); if (perfil) perfil.insertAdjacentElement('afterend', n); else main.insertAdjacentElement('afterbegin', n); }
    };
    if (ultimoEstado) poner(ultimoEstado);
    let est = await estado();
    if (est === 'reactivar') {   // el celular ya tenía permiso: se vuelve a guardar sin preguntar
      try { await activar({ talento: STATE.talentoId, pin: claveGuardada(STATE.talentoId) }, true); est = 'activo'; } catch (e) { est = 'inactivo'; }
    }
    ultimoEstado = est;
    if (STATE.mode === 'aprendiz' && document.querySelector('#app main')) poner(est);
  }
  if (typeof renderAprendizVista === 'function') {
    const _apr = renderAprendizVista;
    renderAprendizVista = function () { const r = _apr.apply(this, arguments); try { pintarAprendiz(); } catch (e) {} return r; };
  }
  // si la vista ya se pintó antes de que cargara este archivo
  if (STATE.mode === 'aprendiz' && STATE._aprEstado === 'ok' && document.querySelector('#app main')) { try { pintarAprendiz(); } catch (e) {} }

  /* ---------- admin: panel "Avisos al celular" ---------- */
  async function abrirAdmin() {
    ponerCSS();
    document.querySelectorAll('.modal-overlay.av').forEach(x => x.remove());
    const o = el(`<div class="modal-overlay av"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="av-tit">
      <h3 id="av-tit">Avisos al celular</h3>
      <p class="hint" style="margin-top:-8px;">A los practicantes les llega una notificación cuando les pones una tarea o se la pasas, cuando la apruebas o la devuelves, y a las 8:00 a. m. de lo que entregan al día siguiente. A ti, cuando te envían algo a revisión o llega una solicitud.</p>
      <div class="av-sec"><h4>En este dispositivo</h4><div id="av-yo">Revisando…</div></div>
      <div class="av-sec"><h4>Practicantes</h4><ul class="av-lista" id="av-quien"><li><span class="no">Revisando…</span></li></ul>
        <p class="hint" style="margin:8px 0 0;">Cada uno los activa en su app con el botón «Activar avisos». En iPhone primero tiene que instalar la app (Compartir → Añadir a pantalla de inicio) y abrirla desde el ícono.</p></div>
      <div class="av-sec"><h4>Configuración en Supabase</h4><div id="av-conf">Revisando…</div></div>
      <div class="modal-actions"><button type="button" class="btn" id="av-ok">Listo</button></div></div></div>`);
    document.body.appendChild(o);
    o.querySelector('#av-ok').onclick = () => o.remove();
    o.addEventListener('mousedown', e => { if (e.target === o) o.remove(); });

    const yo = o.querySelector('#av-yo');
    const pintarYo = async (nota, okk) => {
      const est = await estado();
      const linea = { activo: 'Activados ✓', instalar: 'En iPhone, instala la app y ábrela desde el ícono para activarlos.', denegado: textoError('denegado'), no_soporta: textoError('no_soporta'), inactivo: 'No están activados.', reactivar: 'No están activados.' }[est];
      yo.innerHTML = `<p style="margin:0 0 8px;font-size:14px;">${esc(linea)}</p><div class="av-card" style="margin:0;padding:0;border:0;background:transparent;"><div class="a">
        ${est === 'activo' ? `<button type="button" class="btn small secondary" data-a="probar">Mandar prueba</button><button type="button" class="av-link" data-a="quitar">Desactivar</button>`
          : est === 'instalar' ? `<button type="button" class="btn small secondary" data-a="instalar">Cómo instalar</button>`
          : (est === 'inactivo' || est === 'reactivar') ? `<button type="button" class="btn small" data-a="activar">Activar en este dispositivo</button>` : ''}
        </div>${nota ? `<p class="av-msg${okk ? ' ok' : ''}">${esc(nota)}</p>` : ''}</div>`;
      const on = (a, f) => { const b = yo.querySelector(`[data-a="${a}"]`); if (b) b.onclick = f; };
      on('activar', async e => { e.currentTarget.disabled = true; try { await activar({ admin: true }); pintarYo('Listo. Te va a llegar un aviso de prueba.', true); revisar(); } catch (err) { pintarYo(textoError(err.message, true)); } });
      on('probar', async () => { try { await probar(); pintarYo('Enviado. Debe llegarte en unos segundos.', true); } catch (err) { pintarYo(textoError(err.message, true)); } });
      on('quitar', async () => { await desactivar(); pintarYo(); revisar(); });
      on('instalar', () => { if (typeof mostrarAyudaInstalar === 'function') mostrarAyudaInstalar(); });
    };
    const revisar = async () => {
      const conf = o.querySelector('#av-conf'), quien = o.querySelector('#av-quien');
      const chk = (bien, txt) => `<div class="av-chk"><i>${bien ? '✓' : '✗'}</i><span>${txt}</span></div>`;
      let res = null, sql = true;
      try { const r = await supa.rpc('push_resumen'); if (r.error) { sql = !faltaSQL(r.error); } else res = r.data; } catch (e) {}
      let funcion = false;
      try { const f = await fetch(FUNC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'estado' }) }); funcion = f.ok; } catch (e) {}
      conf.innerHTML = chk(sql && res && res.ok, sql ? 'Base de datos lista (avisos.sql)' : 'Falta correr <b>supabase/avisos.sql</b> en el SQL Editor')
        + chk(funcion, funcion ? 'Función «avisos» lista' : 'Falta la función <b>avisos</b>: Edge Functions → Deploy a new function → Via Editor, y apagar «Verify JWT»')
        + (res && res.ok ? chk(res.recordatorio === 'ok', res.recordatorio === 'ok' ? 'Recordatorio diario a las 8:00 a. m.' : 'Recordatorio diario: activa <b>Cron</b> (Integrations → Cron) y vuelve a correr avisos.sql') : '');
      const tal = (STATE.talentos || []).filter(t => t.activo !== false && t.acceso_habilitado !== false);
      const porT = {}; ((res && res.talentos) || []).forEach(x => { porT[x.talento_id] = x.n; });
      quien.innerHTML = tal.length ? tal.map(t => `<li><span>${esc(t.nombre)}</span>${porT[t.id] ? `<span class="si">Activados · ${porT[t.id]} ${porT[t.id] === 1 ? 'dispositivo' : 'dispositivos'}</span>` : '<span class="no">Aún no</span>'}</li>`).join('')
        : '<li><span class="no">No hay practicantes en Talentos.</span></li>';
    };
    pintarYo(); revisar();
  }
  if (typeof accionesRapidas === 'function') {
    const _acc = accionesRapidas;
    accionesRapidas = function () {
      const a = _acc.apply(this, arguments);
      if (STATE.mode === 'admin') a.push({ t: 'Avisos al celular', i: 'avisos', f: abrirAdmin });
      return a;
    };
  }
  // admin con el permiso ya dado: si su dispositivo se borró de la lista, se vuelve a guardar solo
  setTimeout(async () => {
    if (STATE.mode !== 'admin' || !STATE._enPanel) return;
    try { if (await estado() === 'reactivar') await activar({ admin: true }, true); } catch (e) {}
  }, 6000);

  // al tocar un aviso con la app abierta: traer lo nuevo
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => {
    if (e.data && e.data.tipo === 'aviso-abierto' && STATE._refrescar && typeof loadAll === 'function') loadAll().then(() => STATE._refrescar()).catch(() => {});
  });

  self.AvisosEquipo = { activar, desactivar, probar, estado, abrirAdmin };
})();
