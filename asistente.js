/* Asistente de tareas · Equipo Creativo LE COLLEZIONI
   Entiende frases en español (crear, consultar y cambiar tareas) y las muestra para confirmar.
   Funciona en el navegador; no envía nada a otros servicios (el dictado lo hace el propio navegador). */
/* ============================================================
   ASISTENTE · intérprete de frases (español)
   "crea una tarea para Julián con diseño y la descripción es hacer una pieza para el viernes"
   → { intent:'crear', talento, tipo, titulo, descripcion, fecha_entrega, prioridad, proyecto }
   También consultas ("¿qué tiene pendiente Liz?") y cambios ("pasa la pieza de Julián a revisión").
   Sin servicios externos: todo se entiende en el navegador.
   ============================================================ */
(function (root) {
  const A = {};
  const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const NUM = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30 };
  const INFINITIVO = { haga: 'hacer', hagan: 'hacer', tome: 'tomar', tomen: 'tomar', edite: 'editar', disene: 'diseñar', diseñe: 'diseñar', grabe: 'grabar', monte: 'montar', prepare: 'preparar', saque: 'sacar', revise: 'revisar',
    actualice: 'actualizar', arme: 'armar', redacte: 'redactar', escriba: 'escribir', ajuste: 'ajustar', adapte: 'adaptar', cambie: 'cambiar', organice: 'organizar', imprima: 'imprimir',
    envie: 'enviar', mande: 'mandar', suba: 'subir', publique: 'publicar', cree: 'crear', retoque: 'retocar', corrija: 'corregir', termine: 'terminar', entregue: 'entregar', busque: 'buscar' };
  // Tipo probable según lo que hay que hacer (si no se dijo)
  const TIPO_POR_PALABRA = [[/\bfotos?\b|\bfotografi|\bsesion\b|\bbodegon/, 'Fotografía'], [/\bvideos?\b|\breels?\b|\btiktok|\bclip/, 'Video'], [/\bcopys?\b|\btextos?\b|\bcaption|\bredact/, 'Copy'],
    [/\bmailing|\bnewsletter|\bcorreo\s+masivo/, 'Mailing'], [/\bvitrina/, 'Vitrina'], [/\bvalla|\bpendon|\bgran\s+formato|\bbacklight/, 'Gran formato'], [/\bpautas?\b|\banuncio|\bads\b/, 'Pauta'],
    [/\bpiezas?\b|\bpost\b|\bbanner|\bflyer|\bafiche|\bpublicacion|\bhistoria|\bstories|\bcarrusel|\barte\b|\bdiseno|\bdisenar|\blogo|\bpop\b|\bhabladores?/, 'Diseño']];
  const TIPOS_BASE = ['Diseño', 'Fotografía', 'Video', 'Copy', 'Pauta', 'Redes', 'Edición', 'Vitrina', 'POP', 'Catálogo', 'Mailing', 'Gran formato', 'Animación', 'Ilustración', 'Producción', 'Contenido', 'Montaje', 'Impresión'];

  // Minúsculas sin tildes, conservando la posición de cada letra (para recortar el texto original)
  A.norm = function (s) {
    s = String(s == null ? '' : s).normalize('NFC');
    let o = '';
    for (let i = 0; i < s.length; i++) { const t = s[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); o += t.length === 1 ? t : (t[0] || s[i]); }
    return o;
  };
  const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  /* ---------- fechas ---------- */
  const isoDe = d => d.toISOString().slice(0, 10);
  const fechaDe = iso => new Date(iso + 'T12:00:00Z');
  const masDias = (iso, n) => { const d = fechaDe(iso); d.setUTCDate(d.getUTCDate() + n); return isoDe(d); };
  const dow = iso => fechaDe(iso).getUTCDay();
  const lunesSiguiente = hoy => masDias(hoy, ((8 - dow(hoy)) % 7) || 7);
  const finDeSemana = hoy => masDias(hoy, (5 - dow(hoy) + 7) % 7);                 // viernes de esta semana
  const numero = t => /^\d+$/.test(t) ? parseInt(t, 10) : (NUM[t] || null);
  // → { iso, ini, fin } de la primera fecha que aparezca en n (texto normalizado)
  A.fecha = function (n, hoy) {
    const hallados = [];
    const add = (m, iso, extra) => { if (iso) hallados.push({ iso, ini: m.index, fin: m.index + m[0].length, largo: m[0].length + (extra || 0) }); };
    let m;
    const re = (src) => new RegExp(src, 'g');
    for (m of n.matchAll(re('\\bpasado\\s+manana\\b'))) add(m, masDias(hoy, 2), 5);
    for (m of n.matchAll(re('\\b(hoy|manana)\\b'))) {
      if (m[1] === 'manana' && /pasado\s+$/.test(n.slice(0, m.index))) continue;
      if (m[1] === 'manana' && /\b(en|por|de|esta)\s+la\s+$/.test(n.slice(0, m.index))) continue;     // "en la mañana" = hora
      add(m, m[1] === 'hoy' ? hoy : masDias(hoy, 1));
    }
    for (m of n.matchAll(re('\\b(?:(proximo|siguiente|este|esta)\\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?:\\s+(?:de\\s+la\\s+)?(proxima\\s+semana|semana\\s+que\\s+viene|que\\s+viene|siguiente|de\\s+esta\\s+semana))?\\b'))) {
      const t = DIAS.indexOf(m[2]);
      const proximo = m[1] === 'proximo' || m[1] === 'siguiente' || (m[3] && !/esta/.test(m[3]));
      let iso;
      if (proximo) iso = masDias(lunesSiguiente(hoy), (t + 6) % 7);
      else { let d = (t - dow(hoy) + 7) % 7; if (d === 0) d = 7; iso = masDias(hoy, d); }
      add(m, iso);
    }
    for (m of n.matchAll(re('\\b(\\d{1,2})\\s+de\\s+(' + MESES.join('|') + ')(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b'))) {
      const dd = parseInt(m[1], 10), mm = MESES.indexOf(m[2]);
      let y = m[3] ? parseInt(m[3], 10) : parseInt(hoy.slice(0, 4), 10);
      let iso = `${y}-${String(mm + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      if (!m[3] && iso < hoy) iso = `${y + 1}-${iso.slice(5)}`;
      if (dd >= 1 && dd <= 31) add(m, iso);
    }
    for (m of n.matchAll(re('\\b(\\d{1,2})[/\\-.](\\d{1,2})(?:[/\\-.](\\d{2,4}))?\\b'))) {
      const dd = +m[1], mm = +m[2]; if (dd < 1 || dd > 31 || mm < 1 || mm > 12) continue;
      let y = m[3] ? +m[3] : +hoy.slice(0, 4); if (y < 100) y += 2000;
      let iso = `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      if (!m[3] && iso < hoy) iso = `${y + 1}-${iso.slice(5)}`;
      add(m, iso);
    }
    for (m of n.matchAll(re('\\b(?:el|este|para el)\\s+(\\d{1,2})\\b(?!\\s*(?:de\\s+(?:' + MESES.join('|') + ')|[/\\-.]\\d|%|\\s*(?:piezas?|fotos?|videos?|unidades|referencias|dias|horas)))'))) {
      const dd = +m[1]; if (dd < 1 || dd > 31) continue;
      const y = +hoy.slice(0, 4), mes = +hoy.slice(5, 7), hd = +hoy.slice(8, 10);
      let yy = y, mm = mes; if (dd < hd) { mm++; if (mm > 12) { mm = 1; yy++; } }
      add(m, `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`);
    }
    for (m of n.matchAll(re('\\ben\\s+(\\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince)\\s+(dias?|semanas?)\\b'))) {
      const k = numero(m[1]); if (k) add(m, masDias(hoy, /semana/.test(m[2]) ? 7 * k : k));
    }
    for (m of n.matchAll(re('\\b(?:la\\s+)?(proxima\\s+semana|semana\\s+que\\s+viene|otra\\s+semana)\\b'))) add(m, masDias(lunesSiguiente(hoy), 4));
    for (m of n.matchAll(re('\\b(esta\\s+semana)\\b'))) add(m, finDeSemana(hoy) < hoy ? hoy : finDeSemana(hoy));
    for (m of n.matchAll(re('\\b(?:a\\s+)?(?:fin|final|finales)\\s+de(?:l)?\\s+mes\\b'))) { const d = fechaDe(hoy); add(m, isoDe(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 12)))); }
    if (!hallados.length) return null;
    hallados.sort((a, b) => a.ini - b.ini || b.largo - a.largo);
    const h = hallados[0];
    // palabras de enlace delante de la fecha ("para el", "antes del", "con fecha de"…)
    const antes = n.slice(0, h.ini), pre = /(?:\b(?:para|antes\s+del?|a\s+mas\s+tardar|con\s+fecha(?:\s+de\s+entrega)?(?:\s+(?:de|del|para))?|fecha(?:\s+de\s+entrega)?(?:\s+(?:de|del|para|el))?|entrega(?:\s+(?:el|para))?|vence|que\s+vence|al|hasta)\s+(?:el\s+|la\s+|este\s+|esta\s+)?|\bel\s+)$/.exec(antes);
    return { iso: h.iso, ini: pre ? h.ini - pre[0].length : h.ini, fin: h.fin };
  };

  /* ---------- prioridad ---------- */
  A.prioridad = function (n) {
    const pr = [
      ['urgente', /\b(?:es\s+|con\s+)?(?:prioridad\s+)?(?:urgente|urgencia|super\s+urgente|lo\s+antes\s+posible|ya\s+mismo|para\s+ya)\b/],
      ['alta', /\b(?:con\s+)?(?:prioridad\s+alta|alta\s+prioridad|muy\s+importante|importante|prioritari[oa])\b/],
      ['baja', /\b(?:con\s+)?(?:prioridad\s+baja|baja\s+prioridad|sin\s+afan|sin\s+prisa|cuando\s+pueda)\b/],
      ['media', /\b(?:con\s+)?(?:prioridad\s+(?:media|normal)|media\s+prioridad)\b/]
    ];
    for (const [k, re] of pr) { const m = re.exec(n); if (m) return { valor: k, ini: m.index, fin: m.index + m[0].length }; }
    return null;
  };

  /* ---------- persona (talentos) ---------- */
  A.persona = function (n, talentos) {
    const hallados = [];
    (talentos || []).forEach(t => {
      const full = A.norm(t.nombre).trim().replace(/\s+/g, ' '); if (!full) return;
      const partes = full.split(' ');
      const variantes = [full]; if (partes.length > 1) variantes.push(partes[0]);
      variantes.forEach((v, k) => {
        if (v.length < 3) return;
        const re = new RegExp('\\b' + esc(v) + '\\b', 'g'); let m;
        while ((m = re.exec(n))) hallados.push({ t, ini: m.index, fin: m.index + m[0].length, completo: k === 0 });
      });
    });
    if (!hallados.length) return null;
    const conPrep = h => /\b(?:para|a|de|asign\w*\s+a|encargad[oa]\s*:?|responsable\s*:?|la\s+de|lo\s+de|las\s+de)\s+$/.test(n.slice(0, h.ini));
    hallados.sort((a, b) => (conPrep(b) - conPrep(a)) || (b.completo - a.completo) || a.ini - b.ini);
    const h = hallados[0], antes = n.slice(0, h.ini);
    const pre = /\b(?:para|asign\w*\s+a|encargad[oa]\s*:?|responsable\s*:?|a)\s+$/.exec(antes);
    // todas las menciones de esa persona (para quitarlas de la descripción)
    const todas = hallados.filter(x => x.t === h.t);
    return { talento: h.t, ini: pre ? h.ini - pre[0].length : h.ini, fin: h.fin, menciones: todas, todosNombres: hallados };
  };
  // "para Julián" cuando Julián no está en Talentos
  A.nombreDesconocido = function (original, n) {
    const m = /\b(?:para|a)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,})(?:\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}))?/.exec(original);
    if (!m) return null;
    const pal = A.norm(m[1]);
    if (DIAS.includes(pal) || MESES.includes(pal) || /^(hoy|manana|el|la|que|una|un|revision|progreso|diseno|fotografia|video)$/.test(pal)) return null;
    return { nombre: m[1] + (m[2] ? ' ' + m[2] : ''), ini: m.index, fin: m.index + m[0].length };
  };

  /* ---------- tipo ---------- */
  A.listaTipos = function (tareas) {
    const vistos = new Map();
    TIPOS_BASE.forEach(t => vistos.set(A.norm(t), t));
    (tareas || []).forEach(t => { const v = String(t.tipo || '').trim(); if (v && v.length <= 30 && !vistos.has(A.norm(v))) vistos.set(A.norm(v), v); });
    return [...vistos.entries()].map(([n, label]) => ({ n, label })).sort((a, b) => b.n.length - a.n.length);
  };
  A.tipo = function (n, tipos) {
    for (const t of tipos) {
      const re = new RegExp('\\b(?:(?:con|de|del|tipo|area\\s+de|categoria|en)\\s+(?:tipo\\s+|area\\s+de\\s+)?)?' + esc(t.n) + '\\b');
      const m = re.exec(n);
      if (m) {
        const explicito = /^(con|de|del|tipo|area|categoria|en)\b/.test(m[0]);
        return { valor: t.label, ini: m.index, fin: m.index + m[0].length, explicito };
      }
    }
    return null;
  };

  /* ---------- proyecto ---------- */
  A.proyecto = function (n, proyectos) {
    const m = /\b(?:del|para\s+el|en\s+el|al|el)\s+proyecto\s+(?:de\s+)?(.+?)(?=\s+(?:para|con|y|que|la\s+descripcion|descripcion|urgente|prioridad|el\s+titulo)\b|[,.]|$)/.exec(n);
    const lista = (proyectos || []).map(p => ({ p, n: A.norm(p.nombre).trim() })).filter(x => x.n);
    if (m) {
      const q = m[1].trim();
      let best = null, bs = 0;
      lista.forEach(x => { const s = x.n === q ? 100 : x.n.startsWith(q) || q.startsWith(x.n) ? 60 : x.n.includes(q) ? 40 : q.split(' ').filter(w => w.length > 2 && x.n.includes(w)).length * 10; if (s > bs) { bs = s; best = x.p; } });
      return { proyecto: best, buscado: q, ini: m.index, fin: m.index + m[0].length };
    }
    for (const x of lista) { if (x.n.length < 5) continue; const r = new RegExp('\\b' + esc(x.n) + '\\b').exec(n); if (r) return { proyecto: x.p, ini: r.index, fin: r.index + r[0].length, implicito: true }; }
    return null;
  };

  /* ---------- intención ---------- */
  const RE_CREAR = /\b(?:crea|crear|creame|creale|cree|genera|generame|agrega|agregar|agregale|anade|anadele|registra|registrale|haz|hazme|hazle|abre|abreme|pon|ponle|ponme|asigna|asignale|necesito|quiero|nueva|nuevo|mete|metele)\b[^.?]*?\btareas?\b|^\s*(?:nueva|otra)\s+tarea\b|^\s*tarea\s+(?:para|nueva)\b/;
  const RE_CAMBIO = /\b(?:pasale|pasasela|pasaselo|dale|dasela|daselo|entregale|pasa|pasala|pasalo|pasar|mueve|muevela|muevelo|mover|marca|marcala|marcalo|cambia|cambiala|cambiale|cambiar|ponla|ponlo|ponle|pon|asigna|asignala|asignalo|reasigna|reasignala|completa|completala|termina|terminala|aprueba|apruebala|finaliza|finalizala|cierra|cierrala|manda|mandala|devuelve|devuelvela|corre|correla|aplaza|aplazala|mueve|sube|subele|baja|bajale|quitale|deja|dejala)\b/;
  const RE_PREGUNTA = /^\s*(?:tareas|pendientes|lo\s+de)\b|\bsin\s+asignar\b|^\s*(?:que|cuales?|cuantas?|cuantos|como\s+va|como\s+van|muestra|muestrame|mostrar|ver|veamos|dime|dame|lista|listame|ensename|busca|buscame|hay|tiene|tengo|en\s+que)\b|\?|\b(?:que\s+tiene|tiene\s+pendiente|pendientes\s+de|tareas\s+de|que\s+vence|que\s+hay|atrasad|vencid)/;

  A.entender = function (texto, ctx) {
    ctx = ctx || {};
    const original = String(texto || '').normalize('NFC').trim().replace(/\s+/g, ' ');
    const n = A.norm(original);
    const hoy = ctx.hoy || isoDe(new Date());
    if (!n.trim()) return { intent: 'nada' };
    if (RE_CREAR.test(n)) return Object.assign({ intent: 'crear', texto: original }, A.crear(original, n, ctx, hoy));
    if (RE_CAMBIO.test(n) && !/^\s*(?:que|cuales?|cuantas?)\b/.test(n)) return Object.assign({ intent: 'cambiar', texto: original }, A.cambio(original, n, ctx, hoy));
    if (RE_PREGUNTA.test(n)) return Object.assign({ intent: 'consultar', texto: original }, A.consulta(original, n, ctx, hoy));
    // "Julián, diseño, hacer una pieza" sin verbo: si nombra a alguien y algo que hacer, es crear
    if (A.persona(n, ctx.talentos) && n.split(' ').length >= 4) return Object.assign({ intent: 'crear', texto: original }, A.crear(original, n, ctx, hoy));
    return { intent: 'nada', texto: original };
  };

  // Quita tramos [ini, fin) del texto original y limpia conectores sueltos
  function quitar(original, tramos, desde, hasta) {
    desde = desde || 0; hasta = hasta == null ? original.length : hasta;
    const ts = tramos.filter(Boolean).map(t => [Math.max(t.ini, desde), Math.min(t.fin, hasta)]).filter(t => t[1] > t[0]).sort((a, b) => a[0] - b[0]);
    let out = '', p = desde;
    ts.forEach(([i, f]) => { if (i > p) out += original.slice(p, i) + ' '; p = Math.max(p, f); });
    out += original.slice(p, hasta);
    return limpiar(out);
  }
  function limpiar(s) {
    let t = String(s).replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' ').trim();
    const ini = /^(?:[,.;:\-–]+|y|e|con|de|del|que|para|el|la|a|es|sea|:)\s+/i, fin = /\s+(?:y|e|con|de|del|para|el|la|a|al|en|que|por|ponla|ponle|ponlo|que\s+sea|y\s+que\s+sea|es)$|[,;:\-–]+$/i;
    let antes; do { antes = t; t = t.replace(ini, '').replace(fin, '').trim(); } while (t !== antes);
    return t;
  }

  /* ---------- crear ---------- */
  A.crear = function (original, n, ctx, hoy) {
    const r = { avisos: [] };
    const tipos = A.listaTipos(ctx.tareas);
    // comando ("crea una tarea", "ponle una tarea nueva"...)
    const cmd = /^(?:\s*(?:oye|hola|asistente|porfa|por\s+favor|bueno|ok|listo)[\s,]+)*(?:me\s+)?(?:crea|crear|creame|creale|cree|genera|generame|agrega|agregar|agregale|anade|anadele|registra|registrale|haz|hazme|hazle|abre|abreme|pon|ponle|ponme|asigna|asignale|necesito|quiero|mete|metele)?(?:\s*(?:una|otra|la|esta))?(?:\s*(?:nueva|nuevo))?\s*tareas?(?:\s+nueva)?(?:\s+(?:que\s+sea|que\s+se\s+llame))?\s*/.exec(n);
    const cIni = cmd ? cmd.index + cmd[0].length : 0;
    // título y descripción explícitos
    const mDesc = /\b(?:y\s+)?(?:la\s+|su\s+|con\s+(?:la\s+)?|de\s+)?descripcion(?:\s+de\s+la\s+tarea)?(?:\s+(?:es|seria|sera|va\s+a\s+ser|dice|que\s+diga|que\s+sea))?\s*:?\s*/.exec(n);
    const mTit = /\b(?:y\s+)?(?:con\s+)?(?:el\s+|de\s+)?titulo(?:\s+(?:es|seria|sera|dice|que\s+diga))?\s*:?\s*|\b(?:que\s+se\s+llame|llamada|titulada)\s+/.exec(n);
    const mQue = /\b(?:para\s+que\s+|que\s+)(?:haga|hagan|diseñe|disene|cree|edite|grabe|monte|prepare|tome|saque|revise|actualice|arme|redacte|escriba|ajuste|adapte|cambie|haga\s+una|organice|imprima|envie|mande|suba|publique)\b/.exec(n)
      || /\b(?:para|de)\s+(?=(?:hacer|disenar|crear|editar|grabar|montar|preparar|tomar|sacar|revisar|actualizar|armar|redactar|escribir|ajustar|adaptar|cambiar|organizar|imprimir|enviar|subir|publicar)\b)/.exec(n);
    const fecha = A.fecha(n, hoy), pri = A.prioridad(n), per = A.persona(n, ctx.talentos), tip = A.tipo(n, tipos), proy = A.proyecto(n, ctx.proyectos);
    if (fecha) r.fecha_entrega = fecha.iso;
    if (pri) r.prioridad = pri.valor;
    if (per) {
      r.talento = per.talento;
      // "para Cielo y Liz", "para Cielo, Liz y Mateo": una tarea para cada una
      const otros = [], conector = g => /^\s*(?:,|y|e|,\s*y|,\s*e)\s*(?:para\s+|a\s+)?$/.test(g);
      const ms = per.todosNombres.slice().sort((x, y) => x.ini - y.ini).filter((x, i, arr) => !arr.slice(0, i).some(z => z.t === x.t && z.fin >= x.ini));
      let k = ms.findIndex(x => x.t === per.talento && x.ini <= per.fin && x.fin >= per.ini); if (k < 0) k = ms.findIndex(x => x.t === per.talento);
      for (let i = k + 1; i < ms.length && conector(n.slice(ms[i - 1].fin, ms[i].ini)); i++) if (ms[i].t !== per.talento && !otros.includes(ms[i].t)) otros.push(ms[i].t);
      if (otros.length) { r.talentos = [per.talento, ...otros]; per.todosNombres.filter(x => otros.includes(x.t)).forEach(x => per.menciones.push(x)); }
    } else { const d = A.nombreDesconocido(original, n); if (d) { r.nombreDesconocido = d.nombre; r.avisos.push(`No encontré a “${d.nombre}” en Talentos: escoge la persona.`); r._desconocido = d; } }
    if (tip) r.tipo = tip.valor;
    if (proy) { if (proy.proyecto) r.proyecto = proy.proyecto; else r.avisos.push(`No encontré el proyecto “${proy.buscado}”.`); }
    const tramos = [fecha, pri, proy, r._desconocido].filter(Boolean);
    if (per) per.menciones.forEach(x => { const pre = /(?:\b(?:para|a|asign\w*\s+a)|\s(?:y|e)|,)\s+$/.exec(n.slice(0, x.ini)); tramos.push({ ini: pre ? x.ini - pre[0].length : x.ini, fin: x.fin }); });
    // dónde empieza lo que hay que hacer (descripción)
    let dIni = -1, dFin = original.length;
    if (mDesc) { dIni = mDesc.index + mDesc[0].length; if (mTit && mTit.index > dIni) dFin = mTit.index; }
    else if (mQue && mQue.index >= cIni) { dIni = mQue.index + (/^para\s+que\s+/.test(mQue[0]) ? 9 : /^que\s+/.test(mQue[0]) ? 4 : mQue[0].length); if (mTit && mTit.index > dIni) dFin = mTit.index; }
    // el tipo se quita del texto si se dijo como tipo ("con diseño", "diseño:") o antes de la descripción
    const tipoFuera = tip && (tip.explicito || (dIni >= 0 && tip.fin <= dIni) || /^\s*[,:]/.test(n.slice(tip.fin)) || /[,:]\s*$/.test(n.slice(0, tip.ini))
      || (per && per.menciones.some(x => /^[\s,]*$/.test(n.slice(x.fin, tip.ini)))) || (cmd && /^[\s,]*$/.test(n.slice(cIni, tip.ini)))
      || /^\s*(?:hacer|disenar|crear|editar|grabar|montar|preparar|tomar|sacar|revisar|actualizar|armar|redactar|escribir|ajustar|adaptar|organizar|imprimir|subir|publicar)\b/.test(n.slice(tip.fin)));
    const tramosConTipo = tipoFuera ? tramos.concat([tip]) : tramos;
    let desc = '', titulo = '';
    if (mTit) {
      const tIni = mTit.index + mTit[0].length;
      const tFin = mDesc && mDesc.index > tIni ? mDesc.index : original.length;
      titulo = quitar(original, tramos, tIni, tFin);
    }
    if (dIni >= 0) desc = quitar(original, tramos, dIni, dFin);
    else desc = quitar(original, tramosConTipo, cIni, mTit && mTit.index > cIni ? mTit.index : original.length);
    desc = desc.replace(/^(?:y\s+)?(?:la\s+)?descripcion\s+(?:es\s+)?/i, '');
    desc = desc.replace(/^(\S+)/, w => INFINITIVO[A.norm(w)] || w);
    if (tip && A.norm(desc).replace(/[^a-z ]/g, '').trim() === A.norm(tip.valor)) desc = '';
    if (titulo) r.titulo = cap(titulo);
    if (desc) r.descripcion = cap(desc);
    if (!r.titulo) {
      if (desc) {
        let t = desc.split(/(?<=[.;])\s|,\s+(?=y\s|para\s|con\s)/)[0];
        if (t.length > 60) { t = t.slice(0, 60); t = t.slice(0, t.lastIndexOf(' ') > 30 ? t.lastIndexOf(' ') : 60) + '…'; }
        r.titulo = cap(t);
      } else r.titulo = (r.tipo || 'Tarea') + (r.talento && !r.talentos ? ' · ' + r.talento.nombre.split(' ')[0] : '');
    }
    if (r.descripcion && r.titulo && A.norm(r.descripcion) === A.norm(r.titulo)) r.descripcion = r.descripcion;   // igual: se deja en los dos
    if (!r.prioridad) r.prioridad = 'media';
    if (!r.tipo) { const txt = A.norm((r.titulo || '') + ' ' + (r.descripcion || '')); const hit = TIPO_POR_PALABRA.find(([re]) => re.test(txt)); if (hit) { r.tipo = hit[1]; r.tipoSugerido = true; } }
    delete r._desconocido;
    if (!r.talento && !r.nombreDesconocido) r.avisos.push('¿Para quién es? Escoge la persona.');
    return r;
  };

  /* ---------- consultar ---------- */
  A.consulta = function (original, n, ctx, hoy) {
    const q = { filtros: [] };
    const per = A.persona(n, ctx.talentos);
    if (per) { q.talento = per.talento; q.filtros.push(per.talento.nombre); }
    else if (/\bsin\s+(?:asignar|persona|responsable|encargad)/.test(n)) { q.sinAsignar = true; q.filtros.push('sin asignar'); }
    if (/\b(?:atrasad|vencid|retrasad|tarde|se\s+pasaron|pasad[ao]s?\s+de\s+fecha)/.test(n)) { q.rango = 'vencidas'; q.filtros.push('atrasadas'); }
    else if (/\b(?:esta\s+semana|en\s+la\s+semana)\b/.test(n)) { q.rango = 'semana'; q.desde = hoy; q.hasta = masDias(hoy, (7 - dow(hoy)) % 7); q.filtros.push('esta semana'); }
    else if (/\b(?:proxima\s+semana|semana\s+que\s+viene)\b/.test(n)) { const l = lunesSiguiente(hoy); q.rango = 'proxima'; q.desde = l; q.hasta = masDias(l, 6); q.filtros.push('la próxima semana'); }
    else { const f = A.fecha(n, hoy); if (f) { q.rango = 'dia'; q.desde = q.hasta = f.iso; q.filtros.push(f.iso === hoy ? 'hoy' : f.iso); } }
    if (/\brevision|por\s+revisar|revisar\b/.test(n)) { q.estado = 'en_revision'; q.filtros.push('en revisión'); }
    else if (/\b(?:en\s+)?progreso|en\s+proceso|haciendo|trabajando\b/.test(n)) { q.estado = 'en_progreso'; q.filtros.push('en progreso'); }
    else if (/\b(?:completad|terminad|hech[ao]s|entregad|finalizad|listas?\b|cerrad)/.test(n)) { q.estado = 'completada'; q.filtros.push('completadas'); }
    else if (/\b(?:sin\s+empezar|por\s+empezar|no\s+ha(?:n)?\s+empezado)\b/.test(n)) { q.estado = 'pendiente'; q.filtros.push('sin empezar'); }
    const pri = A.prioridad(n); if (pri && pri.valor !== 'media') { q.prioridad = pri.valor; q.filtros.push('prioridad ' + pri.valor); }
    q.contar = /\bcuant[ao]s\b/.test(n);
    return q;
  };
  A.filtrar = function (q, tareas, hoy) {
    let ts = (tareas || []).slice();
    if (q.estado) ts = ts.filter(t => t.estado === q.estado); else ts = ts.filter(t => t.estado !== 'completada');
    if (q.talento) ts = ts.filter(t => t.talento_id === q.talento.id);
    if (q.sinAsignar) ts = ts.filter(t => !t.talento_id);
    if (q.prioridad) ts = ts.filter(t => t.prioridad === q.prioridad);
    if (q.rango === 'vencidas') ts = ts.filter(t => t.fecha_entrega && t.fecha_entrega < hoy && t.estado !== 'completada');
    else if (q.desde) ts = ts.filter(t => t.fecha_entrega && t.fecha_entrega >= q.desde && t.fecha_entrega <= q.hasta);
    const orden = { urgente: 0, alta: 1, media: 2, baja: 3 };
    if (q.estado === 'completada') ts.sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
    else ts.sort((a, b) => (a.fecha_entrega || '9999').localeCompare(b.fecha_entrega || '9999') || (orden[a.prioridad] ?? 2) - (orden[b.prioridad] ?? 2));
    return ts;
  };

  /* ---------- cambiar ---------- */
  const VACIAS = new Set('la el los las lo le les de del a al que y e en con para por una un uno unos unas tarea tareas esa ese eso esta este esto mi su sus ya ahora porfa favor por oye asistente me te se nos ok bueno listo tambien pero como donde cuando mas'.split(' '));
  const VERBOS = /^(pasale|pasasela|pasaselo|dale|dasela|daselo|entregale|pasa|pasala|pasalo|pasar|mueve|muevela|muevelo|mover|marca|marcala|marcalo|cambia|cambiala|cambiale|cambiar|ponla|ponlo|ponle|pon|asigna|asignala|asignalo|reasigna|reasignala|completa|completala|termina|terminala|aprueba|apruebala|finaliza|finalizala|cierra|cierrala|manda|mandala|devuelve|devuelvela|corre|correla|aplaza|aplazala|sube|subele|baja|bajale|quitale|deja|dejala|fecha|prioridad|estado|entrega|nueva|nuevo|asignada|asignado)$/;
  A.cambio = function (original, n, ctx, hoy) {
    const r = { cambios: {}, tramos: [] };
    // estado
    const est = [
      ['en_revision', /\b(?:a|en|como|para)\s+(?:la\s+)?revision\b|\bpor\s+revisar\b|\ba\s+revisar\b/],
      ['completada', /\b(?:completala|completalo|completa|terminala|terminalo|termina|apruebala|aprueba|finalizala|finaliza|cierrala|cierra)\b|\b(?:como\s+|a\s+)?(?:completada|terminada|lista|finalizada|hecha|aprobada|cerrada)\b/],
      ['en_progreso', /\b(?:a|en|como)\s+(?:en\s+)?(?:progreso|proceso|curso)\b|\b(?:empezada|iniciada|en\s+marcha)\b/],
      ['pendiente', /\b(?:a|en|como)\s+(?:pendiente|por\s+hacer|sin\s+empezar)\b|\bdevuelvela\b|\bdevuelve\b/]
    ];
    for (const [k, re] of est) { const m = re.exec(n); if (m) { r.cambios.estado = k; r.tramos.push({ ini: m.index, fin: m.index + m[0].length }); break; } }
    // fecha
    const f = A.fecha(n, hoy);
    if (f && /\b(?:fecha|para|al|el|a|hasta|entrega|aplaza|corre|mueve|cambia|pasa)\b/.test(n.slice(Math.max(0, f.ini - 30), f.fin))) { r.cambios.fecha_entrega = f.iso; r.tramos.push(f); }
    // prioridad
    let pri = A.prioridad(n);
    if (!pri && /\bprioridad\b/.test(n)) { const m = /\b(?:a|en|como)\s+(urgente|alta|media|normal|baja)\b/.exec(n); const p0 = /\bprioridad\b/.exec(n); if (m) { pri = { valor: m[1] === 'normal' ? 'media' : m[1], ini: m.index, fin: m.index + m[0].length }; r.tramos.push({ ini: p0.index, fin: p0.index + p0[0].length }); } }
    if (pri) { r.cambios.prioridad = pri.valor; r.tramos.push(pri); }
    // persona: "asígnala a Liz" / "pásala a Liz" cambia la persona; "la de Julián" solo dice cuál tarea
    const per = A.persona(n, ctx.talentos);
    if (per) {
      for (const x of per.todosNombres) {
        const antes = n.slice(0, x.ini);
        if (/\b(?:asign\w*|reasign\w*|pasa\w*|manda\w*|dale|daselo|dasela|entrega\w*)\s+(?:\w+\s+){0,6}?a\s+$|\bpara\s+que\s+la\s+haga\s+$|\ba\s+$/.test(antes) && !/\b(?:la|lo|las)\s+de\s+$/.test(antes) && /\b(?:asign|reasign|pasa|manda|dale|dase|entrega)/.test(antes)) {
          r.cambios.talento = x.t; r.tramos.push({ ini: x.ini - (/\ba\s+$/.exec(antes) || [''])[0].length, fin: x.fin });
        } else if (!r.de) { r.de = x.t; r.tramos.push({ ini: x.ini, fin: x.fin }); }
      }
    }
    // qué tarea: las palabras que quedan
    const resto = A.norm(quitar(original, r.tramos, 0, original.length));
    r.palabras = resto.split(/[^a-z0-9ñ]+/).filter(w => w.length >= 3 && !VACIAS.has(w) && !VERBOS.test(w));
    r.referencia = /\b(?:ponla|ponlo|pasala|pasalo|muevela|muevelo|marcala|marcalo|cambiala|cambiale|asignala|asignalo|completala|terminala|apruebala|esa|esta|la\s+ultima|la\s+que\s+(?:acabo\s+de\s+crear|cree|creaste))\b/.test(n);
    delete r.tramos;
    return r;
  };
  // Tareas que más se parecen a lo que se dijo
  A.buscarTareas = function (c, tareas, ctx) {
    let ts = (tareas || []).filter(t => c.cambios.estado === 'pendiente' || c.cambios.estado === 'en_progreso' ? true : t.estado !== 'completada');
    if (c.de) ts = ts.filter(t => t.talento_id === c.de.id);
    const pal = c.palabras || [];
    if (!pal.length) {
      if (ctx && ctx.ultima) { const u = (tareas || []).find(t => t.id === ctx.ultima); if (u) return [{ t: u, s: 1 }]; }
      if (c.de) return ts.map(t => ({ t, s: 0.5 }));
      return [];
    }
    const raiz = w => w.length > 5 ? w.slice(0, w.length - 2) : w;           // pieza/piezas, diseño/diseños
    const pun = ts.map(t => {
      const txt = A.norm((t.titulo || '') + ' ' + (t.descripcion || '') + ' ' + (t.tipo || ''));
      const tit = A.norm(t.titulo || '');
      let s = 0; pal.forEach(w => { const r = raiz(w); if (new RegExp('\\b' + esc(r)).test(tit)) s += 2; else if (new RegExp('\\b' + esc(r)).test(txt)) s += 1; });
      // a revisión suele ir lo que está en progreso; a completada, lo que está en revisión
      const previo = { en_revision: 'en_progreso', completada: 'en_revision', en_progreso: 'pendiente' }[c.cambios.estado];
      if (s && previo && t.estado === previo) s += 0.5;
      return { t, s: s / pal.length };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s || String(b.t.created_at || '').localeCompare(String(a.t.created_at || '')));
    return pun;
  };

  A.TIPOS_BASE = TIPOS_BASE;
  A.masDias = masDias;
  if (typeof module === 'object' && module.exports) module.exports = A;
  else root.AsistenteNLP = A;
})(typeof self !== 'undefined' ? self : this);

/* ============================================================
   ASISTENTE DE TAREAS · interfaz (Equipo Creativo, administrador)
   Se carga después de app.js. No cambia app.js: agrega el botón
   del micrófono a la barra de arriba y "Asistente" al menú Nuevo.
   ============================================================ */
(function () {
  'use strict';
  const A = self.AsistenteNLP;
  if (!A || typeof STATE === 'undefined' || typeof supa === 'undefined' || typeof openTareaModal !== 'function') return;

  const SR = self.SpeechRecognition || self.webkitSpeechRecognition;
  const TTS = 'speechSynthesis' in self && typeof SpeechSynthesisUtterance !== 'undefined';

  Object.assign(ICONS, {
    mic: '<rect x="5.8" y="1.8" width="4.4" height="7.6" rx="2.2"/><path d="M3.6 7.6a4.4 4.4 0 008.8 0M8 12v2.3M5.8 14.3h4.4"/>',
    enviar: '<path d="M2.5 8h10M8.8 3.8L13 8l-4.2 4.2"/>',
    voz: '<path d="M2.5 6.2h2.2L8 3.5v9L4.7 9.8H2.5z"/><path d="M10.6 5.6a3.4 3.4 0 010 4.8M12.4 3.9a5.8 5.8 0 010 8.2"/>',
    vozno: '<path d="M2.5 6.2h2.2L8 3.5v9L4.7 9.8H2.5z"/><path d="M10.5 6l3.5 4M14 6l-3.5 4"/>',
    cerrarx: '<path d="M4 4l8 8M12 4l-8 8"/>',
    deshacer: '<path d="M5.5 3.5L2.5 6.5l3 3"/><path d="M2.5 6.5H10a3.5 3.5 0 010 7H6.5"/>',
    abrirt: '<path d="M6 3.5H3.5v9h9V10M9 2.5h4.5V7M13.5 2.5L7.5 8.5"/>'
  });

  /* ---------- estilos ---------- */
  const CSS = `
.asis-fondo{position:fixed;inset:0;z-index:169;background:rgba(32,24,14,.28);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);display:none;}
:root[data-theme="dark"] .asis-fondo{background:rgba(0,0,0,.5);}
.asis{position:fixed;right:24px;bottom:24px;z-index:170;width:min(440px,calc(100vw - 48px));height:min(700px,calc(100vh - 110px));display:flex;flex-direction:column;
  background:var(--glass-2,var(--panel));border:1px solid var(--glass-line,var(--line));border-radius:26px;box-shadow:var(--shadow-pop);overflow:hidden;
  -webkit-backdrop-filter:blur(34px) saturate(1.6);backdrop-filter:blur(34px) saturate(1.6);animation:asis-in .22s cubic-bezier(.2,.8,.2,1);}
.asis[hidden]{display:none;}
@keyframes asis-in{from{opacity:0;transform:translateY(14px) scale(.98);}to{opacity:1;transform:none;}}
.asis-head{display:flex;align-items:center;gap:12px;padding:16px 14px 12px 18px;border-bottom:1px solid var(--line);}
.asis-orb{width:36px;height:36px;border-radius:50%;background:var(--ink);color:var(--on-accent);display:grid;place-items:center;flex:none;}
.asis-orb .ico{width:17px;height:17px;vertical-align:0;}
.asis-head .tx{flex:1;min-width:0;}
.asis-head b{display:block;font-size:16.5px;font-weight:600;letter-spacing:-.01em;}
.asis-head small{display:block;font-size:13px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.asis-ic{width:38px;height:38px;border-radius:50%;border:1px solid transparent;background:transparent;color:var(--ink-2);display:grid;place-items:center;cursor:pointer;flex:none;}
.asis-ic:hover{background:var(--sunken);color:var(--ink);}
.asis-ic .ico{width:18px;height:18px;vertical-align:0;}
.asis-ic:focus-visible,.asis-mic:focus-visible,.asis-env:focus-visible,.asis-chip:focus-visible,.asis-row:focus-visible,.asis-seg button:focus-visible,.asis-link:focus-visible{outline:2px solid var(--ink);outline-offset:2px;}
.asis-log{flex:1;overflow-y:auto;padding:16px 16px 8px;display:flex;flex-direction:column;gap:12px;overscroll-behavior:contain;}
.asis-msg{max-width:100%;font-size:14.5px;line-height:1.5;}
.asis-msg.yo{align-self:flex-end;max-width:86%;background:var(--ink);color:var(--on-accent);padding:9px 14px;border-radius:18px 18px 6px 18px;}
.asis-msg.el{align-self:stretch;color:var(--ink);}
.asis-msg.el>p{margin:0 0 2px;}
.asis-msg.el>p+p{margin-top:6px;}
.asis-msg .dim{color:var(--ink-2);}
.asis-card{margin-top:8px;background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:14px;}
:root[data-theme="dark"] .asis-card{background:rgba(255,255,255,.04);}
.asis-card-h{display:flex;align-items:center;gap:8px;justify-content:space-between;font-weight:600;font-size:14.5px;margin-bottom:10px;}
.asis-aviso{display:block;font-size:13px;line-height:1.45;color:var(--warn);background:var(--warn-bg);border-radius:10px;padding:7px 10px;margin:0 0 10px;}
.asis-f{margin-bottom:10px;min-width:0;}
.asis-f>label,.asis-f>.lb{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;font-weight:500;color:var(--ink-2);margin-bottom:4px;}
.asis-f>label small{font-weight:400;color:var(--ink-3);}
.asis-f input,.asis-f select,.asis-f textarea{width:100%;height:38px;padding:0 11px;border:1px solid var(--line-strong);border-radius:12px;background:var(--glass-2,var(--panel));font-size:14.5px;color:var(--ink);}
.asis-f textarea{height:auto;min-height:60px;padding:8px 11px;resize:vertical;line-height:1.45;}
.asis-f input:focus,.asis-f select:focus,.asis-f textarea:focus{outline:none;border-color:var(--ink);box-shadow:0 0 0 3px var(--ring);}
.asis-2{display:grid;grid-template-columns:1fr 1fr;gap:0 10px;}
.asis-para{display:flex;flex-direction:column;gap:6px;}
.asis-para .fila{display:flex;gap:6px;align-items:center;}
.asis-para .fila select{flex:1;}
.asis-para .fila .asis-ic{width:32px;height:32px;}
.asis-seg{display:flex;gap:4px;background:var(--sunken);border-radius:12px;padding:3px;}
.asis-seg button{flex:1;height:32px;border:0;border-radius:9px;background:transparent;font-size:13.5px;color:var(--ink-2);cursor:pointer;text-transform:capitalize;}
.asis-seg button[aria-pressed="true"]{background:var(--panel);color:var(--ink);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12);}
:root[data-theme="dark"] .asis-seg button[aria-pressed="true"]{background:rgba(255,255,255,.14);}
.asis-seg button[data-v="urgente"][aria-pressed="true"]{color:var(--danger);}
.asis-acc{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px;}
.asis-acc .btn{gap:6px;}
.asis-acc .btn .ico{width:14px;height:14px;vertical-align:0;}
.asis-link{border:0;background:transparent;color:var(--ink-2);font-size:13.5px;cursor:pointer;padding:6px 4px;text-decoration:underline;text-underline-offset:3px;}
.asis-link:hover{color:var(--ink);}
.asis-lista{display:flex;flex-direction:column;gap:2px;margin:4px -6px 0;}
.asis-row{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:transparent;border-radius:12px;padding:8px 8px;cursor:pointer;color:var(--ink);}
.asis-row:hover{background:var(--sunken);}
.asis-row .n{width:22px;height:22px;border-radius:50%;background:var(--sunken);color:var(--ink-2);font-size:12px;font-weight:600;display:grid;place-items:center;flex:none;}
.asis-row .tx{flex:1;min-width:0;}
.asis-row b{display:block;font-weight:500;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.asis-row small{display:block;font-size:12.5px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.asis-diff{list-style:none;margin:8px 0 10px;padding:0;display:flex;flex-direction:column;gap:4px;font-size:14px;}
.asis-diff s{color:var(--ink-3);}
.asis-ok{display:flex;gap:10px;align-items:flex-start;}
.asis-ok .ico{width:18px;height:18px;color:var(--ok);flex:none;margin-top:2px;vertical-align:0;stroke-width:2.2;}
.asis-sug{display:flex;gap:8px;overflow-x:auto;padding:4px 16px 10px;scrollbar-width:none;}
.asis-sug::-webkit-scrollbar{display:none;}
.asis-sug:empty{display:none;}
.asis-chip{flex:none;border:1px solid var(--line-strong);background:var(--glass-3,transparent);border-radius:999px;padding:7px 13px;font-size:13.5px;color:var(--ink);cursor:pointer;max-width:290px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.asis-chip:hover{border-color:var(--ink);}
.asis-bar{display:flex;align-items:center;gap:8px;padding:10px 12px 14px;border-top:1px solid var(--line);}
.asis-mic{position:relative;width:52px;height:52px;border-radius:50%;border:0;background:var(--ink);color:var(--on-accent);display:grid;place-items:center;cursor:pointer;flex:none;transition:transform .12s;}
.asis-mic .ico{width:22px;height:22px;vertical-align:0;stroke-width:1.8;}
.asis-mic:active{transform:scale(.94);}
.asis-mic.on{background:var(--danger);color:#fff;}
.asis-mic.on::after{content:'';position:absolute;inset:-6px;border-radius:50%;border:2px solid var(--danger);animation:asis-pulso 1.2s ease-out infinite;}
@keyframes asis-pulso{from{opacity:.8;transform:scale(.92);}to{opacity:0;transform:scale(1.25);}}
.asis-in{flex:1;min-width:0;height:46px;border:1px solid var(--line-strong);border-radius:999px;padding:0 16px;background:var(--glass-2,var(--panel));font-size:15px;color:var(--ink);}
.asis-in:focus{outline:none;border-color:var(--ink);box-shadow:0 0 0 3px var(--ring);}
.asis-in.oyendo{font-style:italic;color:var(--ink-2);}
.asis-env{width:46px;height:46px;border-radius:50%;border:1px solid var(--line-strong);background:transparent;color:var(--ink);display:grid;place-items:center;cursor:pointer;flex:none;}
.asis-env .ico{width:18px;height:18px;vertical-align:0;}
.asis-env:hover{border-color:var(--ink);}
.asis button[disabled]{opacity:.5;cursor:default;}
#cmd-asistente.on{background:var(--danger);color:#fff;border-color:var(--danger);}
@media(max-width:430px){body.con-asistente .cmd-right .theme-toggle.only-mobile{display:none !important;}}
@media(max-width:640px){
  .asis{left:8px;right:8px;bottom:8px;width:auto;height:min(88dvh,calc(100dvh - 16px));border-radius:24px;}
  .asis-fondo.ver{display:block;}
  .asis-chip{max-width:250px;}
}
@media (prefers-reduced-motion:reduce){.asis{animation:none;}.asis-mic.on::after{animation:none;opacity:.6;}}
`;

  /* ---------- utilidades ---------- */
  const S = { panel: null, ultima: null, pend: null, porVoz: false, rec: null, escuchando: false, oirLuego: false,
    hablar: (function () { try { return localStorage.getItem('ec_asis_voz') !== '0'; } catch (e) { return true; } })() };
  const hoy = () => (typeof hoyCO === 'function' ? hoyCO() : new Date().toISOString().slice(0, 10));
  const corto = t => (t && t.nombre ? t.nombre.split(' ')[0] : '');
  const talentoPorId = id => STATE.talentos.find(x => x.id === id);
  const proyectoPorId = id => STATE.proyectos.find(x => x.id === id);
  const LBL = Object.assign({ pendiente: 'Pendiente', en_progreso: 'En progreso', en_revision: 'En revisión', completada: 'Completada', bloqueada: 'Bloqueada' }, typeof LABELS_ESTADO === 'object' ? LABELS_ESTADO : {});
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  function fechaCorta(iso) {
    if (!iso) return 'sin fecha';
    const h = hoy(); if (iso === h) return 'hoy'; if (iso === A.masDias(h, 1)) return 'mañana';
    const d = new Date(iso + 'T12:00:00');
    return DIAS[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3);
  }
  function fechaHablada(iso) {
    if (!iso) return 'sin fecha';
    const h = hoy(); if (iso === h) return 'hoy'; if (iso === A.masDias(h, 1)) return 'mañana';
    const d = new Date(iso + 'T12:00:00');
    return 'el ' + DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()];
  }
  const plural = (n, s, p) => n + ' ' + (n === 1 ? s : (p || s + 's'));
  const ctx = () => ({ talentos: STATE.talentos, proyectos: STATE.proyectos, tareas: STATE.tareas, hoy: hoy(), ultima: S.ultima });
  const atrasada = t => (typeof isAtrasada === 'function' ? isAtrasada(t) : (t.fecha_entrega && t.fecha_entrega < hoy() && t.estado !== 'completada'));
  function pill(t) { return typeof pillEstadoTarea === 'function' ? pillEstadoTarea(t) : `<span class="pill dim">${esc(LBL[t.estado] || t.estado)}</span>`; }
  function apagar(card) { if (card) { card.style.opacity = '.55'; card.querySelectorAll('button,input,select,textarea').forEach(x => x.disabled = true); } }
  function fijarPend(np) { if (S.pend && S.pend !== np && S.pend.card && (!np || S.pend.card !== np.card)) apagar(S.pend.card); S.pend = np; }
  async function refrescar() { try { await loadAll(); renderAdminTab(); } catch (e) { console.error(e); } }

  /* ---------- voz que responde ---------- */
  function vozEs() {
    const vs = TTS ? speechSynthesis.getVoices() : [];
    return vs.find(v => /^es[-_]CO/i.test(v.lang)) || vs.find(v => /^es[-_](US|MX|419)/i.test(v.lang)) || vs.find(v => /^es/i.test(v.lang)) || null;
  }
  function decir(txt, luego) {
    if (!TTS || !S.hablar || !S.porVoz || !txt) { if (luego) setTimeout(luego, 250); return; }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(txt).replace(/[«»“”]/g, ''));
      u.lang = 'es-CO';
      const v = vozEs(); if (v) { try { u.voice = v; u.lang = v.lang; } catch (e) {} }
      u.rate = 1.05;
      if (luego) { let hecho = false; const f = () => { if (!hecho) { hecho = true; setTimeout(luego, 200); } }; u.onend = f; u.onerror = f; }
      speechSynthesis.speak(u);
    } catch (e) { if (luego) setTimeout(luego, 250); }
  }

  /* ---------- panel ---------- */
  function sugerencias() {
    const ts = STATE.talentos;
    const n1 = corto(ts[0]) || 'Julián', n2 = corto(ts[1]) || n1;
    return [
      `Crea una tarea para ${n1} de diseño: hacer una pieza para el viernes`,
      `¿Qué tiene pendiente ${n2}?`,
      '¿Qué vence esta semana?',
      '¿Qué está en revisión?',
      '¿Qué tareas están atrasadas?'
    ];
  }
  function pintarSugerencias(lista) {
    const box = S.panel.querySelector('#asis-sug');
    box.innerHTML = (lista || []).map(s => `<button type="button" class="asis-chip">${esc(s)}</button>`).join('');
    box.querySelectorAll('.asis-chip').forEach(b => b.onclick = () => { S.porVoz = false; procesar(b.textContent); });
  }
  function crearPanel() {
    if (!document.getElementById('asis-css')) { const st = document.createElement('style'); st.id = 'asis-css'; st.textContent = CSS; document.head.appendChild(st); }
    const fondo = el(`<div class="asis-fondo" id="asis-fondo"></div>`);
    const p = el(`<section class="asis" id="asis" role="dialog" aria-modal="false" aria-labelledby="asis-tit" hidden>
      <header class="asis-head">
        <span class="asis-orb">${ico('mic')}</span>
        <div class="tx"><b id="asis-tit">Asistente</b><small id="asis-estado">Crea, consulta o cambia tareas</small></div>
        <button type="button" class="asis-ic" id="asis-voz" aria-pressed="${S.hablar}" title="Responder en voz cuando le hablas">${ico(S.hablar ? 'voz' : 'vozno')}</button>
        <button type="button" class="asis-ic" id="asis-cerrar" aria-label="Cerrar el asistente">${ico('cerrarx')}</button>
      </header>
      <div class="asis-log" id="asis-log" aria-live="polite"></div>
      <div class="asis-sug" id="asis-sug"></div>
      <form class="asis-bar" id="asis-form" autocomplete="off">
        <button type="button" class="asis-mic" id="asis-mic" aria-label="Hablar">${ico('mic')}</button>
        <input class="asis-in" id="asis-q" type="text" enterkeyhint="send" placeholder="Habla o escribe…" aria-label="Qué necesitas">
        <button type="submit" class="asis-env" aria-label="Enviar">${ico('enviar')}</button>
      </form>
    </section>`);
    document.body.appendChild(fondo); document.body.appendChild(p);
    S.panel = p;
    fondo.onclick = cerrar;
    p.querySelector('#asis-cerrar').onclick = cerrar;
    p.querySelector('#asis-voz').onclick = e => {
      S.hablar = !S.hablar; try { localStorage.setItem('ec_asis_voz', S.hablar ? '1' : '0'); } catch (x) {}
      e.currentTarget.setAttribute('aria-pressed', S.hablar); e.currentTarget.innerHTML = ico(S.hablar ? 'voz' : 'vozno');
      if (!S.hablar && TTS) speechSynthesis.cancel();
      toast(S.hablar ? 'Te respondo en voz cuando me hables' : 'Respuestas solo en texto');
    };
    p.querySelector('#asis-mic').onclick = () => (S.escuchando ? parar() : escuchar());
    p.querySelector('#asis-q').addEventListener('input', () => { if (S.escuchando) parar(); });
    p.querySelector('#asis-form').onsubmit = e => {
      e.preventDefault(); const q = p.querySelector('#asis-q'); const v = q.value.trim(); if (!v) return;
      q.value = ''; S.porVoz = false; procesar(v);
    };
    const saludo = STATE.talentos.length
      ? `<p>Hola. Dime qué tarea creo, qué quieres saber o qué cambio.</p><p class="dim">Toca el micrófono y habla normal, por ejemplo: «crea una tarea para ${esc(corto(STATE.talentos[0]))} de diseño, la descripción es hacer una pieza».</p>`
      : `<p>Hola. Aún no hay personas en Talentos: agrégalas y podré asignarles tareas.</p>`;
    decirEl(saludo, null, true);
    pintarSugerencias(sugerencias());
  }
  function abrir(op) {
    op = op || {};
    if (!S.panel) crearPanel();
    S.panel.hidden = false;
    document.getElementById('asis-fondo').classList.add('ver');
    if (op.escuchar && SR) escuchar();
    else S.panel.querySelector('#asis-q').focus();
  }
  function cerrar() {
    if (!S.panel) return;
    parar(); if (TTS) speechSynthesis.cancel();
    S.panel.hidden = true; document.getElementById('asis-fondo').classList.remove('ver');
    const b = document.getElementById('cmd-asistente'); if (b) b.focus();
  }
  function estado(txt) { const s = S.panel && S.panel.querySelector('#asis-estado'); if (s) s.textContent = txt || 'Crea, consulta o cambia tareas'; }
  function bajar() { const log = S.panel.querySelector('#asis-log'); requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; }); }
  function decirYo(txt) { const m = el(`<div class="asis-msg yo"></div>`); m.textContent = txt; S.panel.querySelector('#asis-log').appendChild(m); bajar(); }
  function decirEl(html, hablado, sinVoz) {
    const m = el(`<div class="asis-msg el">${html}</div>`);
    S.panel.querySelector('#asis-log').appendChild(m); bajar();
    if (!sinVoz) decir(hablado, S.oirLuego ? () => { if (S.pend && !S.escuchando && !S.panel.hidden) escuchar(true); } : null);
    S.oirLuego = false;
    return m;
  }

  /* ---------- micrófono ---------- */
  function escuchar(auto) {
    if (!S.panel) crearPanel();
    const q = S.panel.querySelector('#asis-q'), mic = S.panel.querySelector('#asis-mic');
    if (!SR) {
      q.focus();
      decirEl(`<p>Este navegador no deja usar el micrófono aquí. Escribe, o usa el micrófono del teclado de tu celular para dictar.</p>`, null, true);
      return;
    }
    if (TTS) speechSynthesis.cancel();
    let rec;
    try { rec = new SR(); } catch (e) { return; }
    rec.lang = 'es-CO'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let final = '';
    rec.onresult = ev => {
      let parcial = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i]; if (r.isFinal) final += r[0].transcript; else parcial += r[0].transcript;
      }
      q.value = (final + ' ' + parcial).trim(); q.classList.toggle('oyendo', !!parcial);
    };
    rec.onerror = ev => {
      const m = { 'not-allowed': 'Necesito permiso para usar el micrófono. Actívalo en el candado de la barra de direcciones.', 'service-not-allowed': 'Necesito permiso para usar el micrófono.', 'no-speech': 'No te escuché. Toca el micrófono e intenta otra vez.', 'audio-capture': 'No encontré un micrófono.', network: 'El dictado necesita internet. Puedes escribir.' }[ev.error];
      if (m && ev.error !== 'aborted' && !(auto && ev.error === 'no-speech')) decirEl(`<p class="dim">${esc(m)}</p>`, null, true);
    };
    rec.onend = () => {
      S.escuchando = false; S.rec = null; mic.classList.remove('on'); mic.setAttribute('aria-label', 'Hablar'); q.classList.remove('oyendo');
      const b = document.getElementById('cmd-asistente'); if (b) b.classList.remove('on');
      estado();
      const txt = (final || '').trim();
      if (txt) { q.value = ''; S.porVoz = true; procesar(txt); }
    };
    try { rec.start(); } catch (e) { return; }
    S.rec = rec; S.escuchando = true;
    mic.classList.add('on'); mic.setAttribute('aria-label', 'Dejar de escuchar');
    const b = document.getElementById('cmd-asistente'); if (b) b.classList.add('on');
    q.value = ''; estado('Te escucho…');
  }
  function parar() { if (S.rec) { try { S.rec.stop(); } catch (e) {} } }

  /* ---------- entender y responder ---------- */
  const SI = /^(?:si|claro|dale|listo|ok|okay|okey|vale|de una|hagale|hazlo|creala|crealas|crealo|crear|crea|confirmo|confirmar|confirma|aplica|aplicar|aplicalo|perfecto|correcto|eso|asi esta bien|esta bien|guardala|guardar|guarda)(?:\s+(?:si|por favor|porfa|gracias|asi))*[.!]?$/;
  const NO = /^(?:no|cancela|cancelar|cancelala|olvidalo|olvida|dejalo|deja|nada|ninguna|ninguno)(?:\s+(?:gracias|por favor|asi|mejor))*[.!]?$/;
  const ORD = { primera: 0, primero: 0, uno: 0, una: 0, '1': 0, segunda: 1, segundo: 1, dos: 1, '2': 1, tercera: 2, tercero: 2, tres: 2, '3': 2, cuarta: 3, cuarto: 3, cuatro: 3, '4': 3, quinta: 4, quinto: 4, cinco: 4, '5': 4 };

  function procesar(texto) {
    texto = String(texto || '').trim(); if (!texto) return;
    decirYo(texto);
    pintarSugerencias([]);
    const n = A.norm(texto).trim();
    const p = S.pend;
    // respuestas cortas a lo que quedó pendiente
    if (p && SI.test(n)) { if (p.k === 'crear') return crearDesdeBorrador(p); if (p.k === 'cambio') return aplicarCambio(p); }
    if (p && NO.test(n)) { return cancelarPend('Listo, no hice nada.'); }
    if (p && p.k === 'elegir') {
      const m = /^(?:la\s+|el\s+|numero\s+|opcion\s+)?(primera|primero|segunda|segundo|tercera|tercero|cuarta|cuarto|quinta|quinto|uno|una|dos|tres|cuatro|cinco|[1-5])\b/.exec(n);
      const ult = /^(?:la\s+)?ultima$/.test(n) ? p.opciones.length - 1 : -1;
      const i = m ? ORD[m[1]] : ult;
      if (i >= 0 && p.opciones[i]) return elegir(p, p.opciones[i]);
    }
    const r = A.entender(texto, ctx());
    if (p && p.k === 'crear' && r.intent !== 'crear' && r.intent !== 'consultar') {
      if (r.intent === 'nada' || (r.intent === 'cambiar' && (!r.palabras.length || r.referencia))) { if (ajustarBorrador(p, texto)) return; }
    }
    if (r.intent === 'crear') return mostrarBorrador(r);
    if (r.intent === 'consultar') return responderConsulta(r);
    if (r.intent === 'cambiar') return prepararCambio(r);
    noEntendi();
  }
  function noEntendi() {
    decirEl(`<p>No te entendí del todo. Puedo:</p><p class="dim">· Crear: «crea una tarea para ${esc(corto(STATE.talentos[0]) || 'Julián')} de diseño, la descripción es hacer una pieza, para el viernes».<br>· Consultar: «¿qué tiene pendiente ${esc(corto(STATE.talentos[1] || STATE.talentos[0]) || 'Liz')}?», «¿qué vence esta semana?».<br>· Cambiar: «pasa la pieza de ${esc(corto(STATE.talentos[0]) || 'Julián')} a revisión», «ponla urgente».</p>`,
      'No te entendí. Puedo crear, consultar o cambiar tareas.');
    pintarSugerencias(sugerencias());
  }
  function cancelarPend(msg) {
    fijarPend(null);
    decirEl(`<p>${esc(msg)}</p>`, msg);
  }

  /* ---------- crear ---------- */
  function mostrarBorrador(r) {
    const d = {
      talentos: (r.talentos || (r.talento ? [r.talento] : [])).map(t => t.id),
      titulo: r.titulo || '', descripcion: r.descripcion || '', tipo: r.tipo || '',
      fecha_entrega: r.fecha_entrega || '', prioridad: r.prioridad || 'media', proyecto_id: r.proyecto ? r.proyecto.id : '',
      avisos: (r.avisos || []).slice()
    };
    if (r.tipoSugerido) d.avisos.push(`Puse el tipo «${r.tipo}» por lo que dijiste; cámbialo si no es.`);
    S.oirLuego = S.porVoz;
    const m = decirEl(`<p>${d.talentos.length > 1 ? `Así quedarían ${d.talentos.length} tareas, una para cada persona.` : 'Así quedaría la tarea.'} Revisa y toca <b>Crear</b>, o dime «sí».</p><div class="asis-card"></div>`,
      vozBorrador(d), false);
    const card = m.querySelector('.asis-card');
    fijarPend({ k: 'crear', card, d });
    pintarBorrador(S.pend);
  }
  function vozBorrador(d) {
    const per = d.talentos.map(id => corto(talentoPorId(id))).filter(Boolean);
    let s = 'Tarea' + (per.length ? ' para ' + per.join(' y ') : ' sin persona asignada') + ': ' + (d.titulo || 'sin título');
    if (d.fecha_entrega) s += ', para ' + fechaHablada(d.fecha_entrega);
    if (d.prioridad && d.prioridad !== 'media') s += ', prioridad ' + d.prioridad;
    return s + '. ¿La creo?';
  }
  function opcionesTalento(sel) {
    return `<option value="">— Sin asignar —</option>` + STATE.talentos.map(t => `<option value="${esc(t.id)}"${t.id === sel ? ' selected' : ''}>${esc(t.nombre)}</option>`).join('');
  }
  function pintarBorrador(p) {
    const d = p.d, card = p.card;
    const tipos = A.listaTipos(STATE.tareas);
    const para = (d.talentos.length ? d.talentos : ['']).map((id, i, arr) => `<div class="fila"><select data-para="${i}" aria-label="Persona ${i + 1}">${opcionesTalento(id)}</select>${arr.length > 1 ? `<button type="button" class="asis-ic" data-quitar="${i}" aria-label="Quitar persona">${ico('cerrarx')}</button>` : ''}</div>`).join('');
    card.innerHTML = `
      <div class="asis-card-h"><span>Nueva tarea</span><span class="pill dim">por confirmar</span></div>
      ${d.avisos.map(a => `<span class="asis-aviso">${esc(a)}</span>`).join('')}
      <div class="asis-f"><span class="lb">Para</span><div class="asis-para">${para}<button type="button" class="asis-link" data-a="otra" style="align-self:flex-start;">+ Otra persona</button></div></div>
      <div class="asis-f"><label for="asis-ti">Título</label><input id="asis-ti" data-f="titulo" value="${esc(d.titulo)}"></div>
      <div class="asis-f"><label for="asis-de">Descripción</label><textarea id="asis-de" data-f="descripcion" rows="2">${esc(d.descripcion)}</textarea></div>
      <div class="asis-2">
        <div class="asis-f"><label for="asis-tp">Tipo</label><input id="asis-tp" data-f="tipo" list="asis-tipos" value="${esc(d.tipo)}" placeholder="Diseño, video…"><datalist id="asis-tipos">${tipos.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
        <div class="asis-f"><label for="asis-fe">Entrega <small data-dia>${d.fecha_entrega ? esc(fechaCorta(d.fecha_entrega)) : ''}</small></label><input id="asis-fe" type="date" data-f="fecha_entrega" value="${esc(d.fecha_entrega)}"></div>
      </div>
      <div class="asis-f"><span class="lb">Prioridad</span><div class="asis-seg" role="group" aria-label="Prioridad">${PRIORIDADES.map(v => `<button type="button" data-v="${v}" aria-pressed="${d.prioridad === v}">${v}</button>`).join('')}</div></div>
      ${STATE.proyectos.length ? `<div class="asis-f"><label for="asis-pr">Proyecto</label><select id="asis-pr" data-f="proyecto_id"><option value="">— Sin proyecto —</option>${STATE.proyectos.map(x => `<option value="${esc(x.id)}"${x.id === d.proyecto_id ? ' selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></div>` : ''}
      <div class="asis-acc">
        <button type="button" class="btn small" data-a="crear">${ico('check')} ${d.talentos.length > 1 ? 'Crear ' + d.talentos.length + ' tareas' : 'Crear tarea'}</button>
        <button type="button" class="btn small secondary" data-a="mas">Más opciones</button>
        <button type="button" class="asis-link" data-a="cancelar">Cancelar</button>
      </div>`;
    const leer = () => leerBorrador(p);
    card.querySelectorAll('.asis-seg button').forEach(b => b.onclick = () => { card.querySelectorAll('.asis-seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); d.prioridad = b.dataset.v; });
    card.querySelector('#asis-fe').onchange = e => { card.querySelector('[data-dia]').textContent = e.target.value ? fechaCorta(e.target.value) : ''; };
    card.querySelectorAll('[data-para]').forEach(s => s.onchange = () => { leer(); const b = card.querySelector('[data-a="crear"]'); b.innerHTML = `${ico('check')} ${d.talentos.length > 1 ? 'Crear ' + d.talentos.length + ' tareas' : 'Crear tarea'}`; });
    card.querySelectorAll('[data-quitar]').forEach(b => b.onclick = () => { leer(); d.talentos.splice(+b.dataset.quitar, 1); pintarBorrador(p); });
    card.querySelector('[data-a="otra"]').onclick = () => { leer(); d.talentos.push(''); if (d.talentos.length === 2 && !d.talentos[0]) d.talentos.shift(); pintarBorrador(p); const ss = card.querySelectorAll('[data-para]'); ss[ss.length - 1].focus(); };
    card.querySelector('[data-a="crear"]').onclick = () => { S.porVoz = false; crearDesdeBorrador(p); };
    card.querySelector('[data-a="mas"]').onclick = () => masOpciones(p);
    card.querySelector('[data-a="cancelar"]').onclick = () => { if (S.pend === p) { S.porVoz = false; cancelarPend('Cancelado. No creé la tarea.'); } };
  }
  function leerBorrador(p) {
    const d = p.d, card = p.card;
    card.querySelectorAll('[data-f]').forEach(x => { d[x.dataset.f] = x.value.trim ? x.value.trim() : x.value; });
    d.talentos = Array.from(card.querySelectorAll('[data-para]')).map(s => s.value);
    const unicos = []; d.talentos.forEach(id => { if (!unicos.includes(id)) unicos.push(id); });
    d.talentos = unicos.length > 1 ? unicos.filter(Boolean) : unicos;
    if (!d.talentos.length) d.talentos = [''];
    return d;
  }
  function ajustarBorrador(p, texto) {
    const d = leerBorrador(p), n = A.norm(texto), h = hoy(), hecho = [];
    const f = A.fecha(n, h);
    if (/\bsin\s+fecha\b/.test(n)) { d.fecha_entrega = ''; hecho.push('sin fecha'); }
    else if (f) { d.fecha_entrega = f.iso; hecho.push('entrega ' + fechaCorta(f.iso)); }
    let pr = A.prioridad(n);
    if (!pr) { const m = /\bprioridad\s+(?:a\s+|en\s+)?(urgente|alta|media|normal|baja)\b/.exec(n); if (m) pr = { valor: m[1] === 'normal' ? 'media' : m[1] }; }
    if (pr) { d.prioridad = pr.valor; hecho.push('prioridad ' + pr.valor); }
    const per = A.persona(n, STATE.talentos);
    if (per) {
      const nuevos = (per.todosNombres || []).map(x => x.t.id).filter((id, i, a) => a.indexOf(id) === i);
      if (/\b(?:agrega|agregale|suma|anade|tambien|y\s+a)\b/.test(n)) nuevos.forEach(id => { if (!d.talentos.includes(id)) d.talentos.push(id); });
      else d.talentos = nuevos;
      d.talentos = d.talentos.filter(Boolean);
      hecho.push('para ' + d.talentos.map(id => corto(talentoPorId(id))).join(' y '));
    }
    const mt = /\btitulo\s+(?:es\s+|seria\s+|sera\s+|que\s+diga\s+)?:?\s*/.exec(n);
    if (mt) { const v = texto.slice(mt.index + mt[0].length).trim(); if (v) { d.titulo = v.charAt(0).toUpperCase() + v.slice(1); hecho.push('título'); } }
    const md = /\bdescripcion\s+(?:es\s+|seria\s+|sera\s+|que\s+diga\s+)?:?\s*/.exec(n);
    if (md) { const v = texto.slice(md.index + md[0].length).trim(); if (v) { d.descripcion = v.charAt(0).toUpperCase() + v.slice(1); hecho.push('descripción'); } }
    const tip = A.tipo(n, A.listaTipos(STATE.tareas));
    if (tip && (tip.explicito || /\btipo\b/.test(n) || n.split(/\s+/).length <= 3) && !mt && !md) { d.tipo = tip.valor; hecho.push('tipo ' + tip.valor); }
    const pj = A.proyecto(n, STATE.proyectos);
    if (pj && pj.proyecto) { d.proyecto_id = pj.proyecto.id; hecho.push('proyecto ' + pj.proyecto.nombre); }
    if (!hecho.length) return false;
    d.avisos = [];
    pintarBorrador(p);
    S.oirLuego = S.porVoz;
    decirEl(`<p>Ajusté: ${esc(hecho.join(', '))}. ¿La creo?</p>`, 'Listo, ' + hecho.join(', ') + '. ¿La creo?');
    return true;
  }
  function masOpciones(p) {
    const d = leerBorrador(p);
    fijarPend(null);
    openTareaModal(null, { titulo: d.titulo, descripcion: d.descripcion, tipo: d.tipo, prioridad: d.prioridad, fecha_entrega: d.fecha_entrega });
    const ovs = document.querySelectorAll('.modal-overlay'), ov = ovs[ovs.length - 1];
    if (ov) {
      const st = ov.querySelector('#f-talento'); if (st && d.talentos[0]) st.value = d.talentos[0];
      const sp = ov.querySelector('#f-proyecto'); if (sp && d.proyecto_id) sp.value = d.proyecto_id;
    }
    decirEl(`<p class="dim">Abrí el formulario completo con lo que me dijiste${d.talentos.length > 1 ? ' (ahí va solo la primera persona)' : ''}. Guarda desde ahí.</p>`, null, true);
  }
  async function crearDesdeBorrador(p) {
    if (S.pend !== p) return;
    const d = leerBorrador(p);
    if (!d.titulo) { decirEl(`<p>Falta el título. Escríbelo en la tarjeta o dime «el título es…».</p>`, 'Falta el título.'); p.card.querySelector('#asis-ti').focus(); return; }
    const btns = p.card.querySelectorAll('button'); btns.forEach(b => b.disabled = true);
    const crear = p.card.querySelector('[data-a="crear"]'); crear.textContent = 'Creando…';
    const ahora = new Date().toISOString();
    const filas = (d.talentos.length ? d.talentos : ['']).map(id => ({
      titulo: d.titulo, descripcion: d.descripcion, proyecto_id: d.proyecto_id || null, tipo: d.tipo, talento_id: id || null,
      fecha_entrega: d.fecha_entrega || null, prioridad: d.prioridad || 'media', estado: 'pendiente', link_archivo: '', updated_at: ahora
    }));
    let res;
    try { res = await supa.from('tareas').insert(filas).select(); } catch (e) { res = { error: e }; }
    if (res.error || !res.data || !res.data.length) {
      btns.forEach(b => b.disabled = false); crear.innerHTML = `${ico('check')} Crear tarea`;
      decirEl(`<p>No pude crear la tarea${res.error && res.error.message ? ': ' + esc(res.error.message) : ''}. Revisa tu conexión e intenta otra vez.</p>`, 'No pude crear la tarea.');
      return;
    }
    S.pend = null;
    const ids = res.data.map(x => x.id);
    S.ultima = ids[ids.length - 1];
    const per = filas.map(f => corto(talentoPorId(f.talento_id))).filter(Boolean);
    const quien = per.length ? ' para ' + per.join(' y ') : ' sin persona asignada';
    const cuando = d.fecha_entrega ? ', entrega ' + fechaCorta(d.fecha_entrega) : '';
    p.card.innerHTML = `<div class="asis-ok">${ico('check')}<div><b>${ids.length > 1 ? 'Creé ' + ids.length + ' tareas' : 'Tarea creada'}</b><br><span class="dim">«${esc(d.titulo)}»${esc(quien + cuando)}${d.prioridad !== 'media' ? ' · ' + esc(d.prioridad) : ''}</span></div></div>
      <div class="asis-acc" style="margin-top:10px;"><button type="button" class="btn small secondary" data-a="ver">${ico('abrirt')} Abrir</button><button type="button" class="btn small secondary" data-a="deshacer">${ico('deshacer')} Deshacer</button></div>`;
    decir('Listo, tarea creada' + quien + '.');
    await refrescar();
    p.card.querySelector('[data-a="ver"]').onclick = () => openTareaModal(ids[0]);
    p.card.querySelector('[data-a="deshacer"]').onclick = async e => {
      e.currentTarget.disabled = true;
      const r = await supa.from('tareas').delete().in('id', ids);
      if (r && r.error) { e.currentTarget.disabled = false; toast('No pude deshacer: ' + (r.error.message || 'error')); return; }
      if (ids.includes(S.ultima)) S.ultima = null;
      p.card.innerHTML = `<p class="dim" style="margin:0;">Deshecho: borré ${ids.length > 1 ? 'las tareas' : 'la tarea'} «${esc(d.titulo)}».</p>`;
      await refrescar();
    };
  }

  /* ---------- consultar ---------- */
  function filaTarea(t, i) {
    const per = talentoPorId(t.talento_id);
    const meta = [per ? per.nombre : 'Sin asignar', t.fecha_entrega ? fechaCorta(t.fecha_entrega) : 'sin fecha', t.prioridad && t.prioridad !== 'media' ? t.prioridad : ''].filter(Boolean).join(' · ');
    return `<button type="button" class="asis-row" data-id="${esc(t.id)}">${i != null ? `<span class="n">${i + 1}</span>` : ''}<span class="tx"><b>${esc(t.titulo || 'Sin título')}</b><small>${esc(meta)}</small></span>${pill(t)}</button>`;
  }
  function responderConsulta(q) {
    const h = hoy();
    const ts = A.filtrar(q, STATE.tareas, h);
    const N = ts.length;
    let que = q.estado === 'en_revision' ? 'en revisión' : q.estado === 'en_progreso' ? 'en progreso' : q.estado === 'completada' ? 'completadas' : q.estado === 'pendiente' ? 'sin empezar' : (q.rango === 'vencidas' ? '' : 'abiertas');
    if (q.prioridad) que += (que ? ' y ' : '') + (q.prioridad === 'urgente' ? 'urgentes' : 'de prioridad ' + q.prioridad);
    let cuando = '';
    if (q.rango === 'vencidas') cuando = 'atrasadas';
    else if (q.rango === 'semana') cuando = 'que vencen esta semana';
    else if (q.rango === 'proxima') cuando = 'para la próxima semana';
    else if (q.rango === 'dia') cuando = 'para ' + (q.desde === h ? 'hoy' : q.desde === A.masDias(h, 1) ? 'mañana' : fechaHablada(q.desde));
    const desc = [que, cuando].filter(Boolean).join(' ').replace(/^abiertas (que|para)/, '$1');
    const quien = q.talento ? corto(q.talento) : null;
    let txt;
    if (q.sinAsignar) txt = N ? `Hay ${plural(N, 'tarea')} sin asignar${cuando ? ' ' + cuando : ''}.` : `No hay tareas sin asignar${cuando ? ' ' + cuando : ''}.`;
    else if (quien) txt = N ? `${quien} tiene ${plural(N, 'tarea')} ${desc}.` : `${quien} no tiene tareas ${desc}.`;
    else txt = N ? `Hay ${plural(N, 'tarea')} ${desc}.` : `No hay tareas ${desc}.`;
    txt = txt.replace(/\s+\./, '.');
    if (N === 1) txt = txt.replace(/\babiertas\b/, 'abierta').replace(/\batrasadas\b/, 'atrasada').replace(/\bcompletadas\b/, 'completada').replace(/\burgentes\b/, 'urgente').replace(/\bque vencen\b/, 'que vence');
    const max = 8;
    const lista = ts.slice(0, max).map((t, i) => filaTarea(t)).join('');
    const mas = N > max ? `<button type="button" class="asis-link" data-a="todas">Ver las ${N} en Tareas</button>` : '';
    let hablado = txt;
    if (N && N <= 3) hablado += ' ' + ts.map(t => (t.titulo || '') + (t.fecha_entrega ? ', para ' + fechaHablada(t.fecha_entrega) : '')).join('. ') + '.';
    else if (N > 3) hablado += ' Las primeras: ' + ts.slice(0, 3).map(t => t.titulo).join(', ') + '.';
    const m = decirEl(`<p>${esc(txt)}</p>${N ? `<div class="asis-card" style="padding:8px 10px;"><div class="asis-lista">${lista}</div>${mas}</div>` : ''}`, hablado);
    if (N === 1) S.ultima = ts[0].id;
    m.querySelectorAll('.asis-row').forEach(b => b.onclick = () => { S.ultima = b.dataset.id; openTareaModal(b.dataset.id); });
    const bt = m.querySelector('[data-a="todas"]');
    if (bt) bt.onclick = () => {
      STATE.filtroTareas = Object.assign({ talento: '', proyecto: '', prioridad: '', estado: '', q: '' }, STATE.filtroTareas, { talento: q.talento ? q.talento.id : '', estado: q.estado || '', prioridad: q.prioridad || '' });
      if (typeof irATab === 'function') irATab('tareas');
      if (matchMedia('(max-width:640px)').matches) cerrar();
    };
  }

  /* ---------- cambiar ---------- */
  function prepararCambio(c) {
    const pc = S.pend && S.pend.k === 'cambio' ? S.pend : null;
    if (pc && (c.referencia || !c.palabras.length) && Object.keys(c.cambios).length) {
      return confirmarCambio(Object.assign({}, c, { cambios: Object.assign({}, pc.c.cambios, c.cambios) }), pc.t, pc.otras);
    }
    const cand = A.buscarTareas(c, STATE.tareas, ctx());
    const hay = Object.keys(c.cambios).length;
    if (!cand.length) {
      const msg = c.palabras.length ? `No encontré una tarea abierta con «${c.palabras.join(' ')}»${c.de ? ' de ' + corto(c.de) : ''}. Dime parte del título.` : '¿De cuál tarea? Dime parte del título o de quién es.';
      return decirEl(`<p>${esc(msg)}</p>`, msg);
    }
    if (!hay) {
      const t = cand[0].t; S.ultima = t.id;
      const msg = `¿Qué le cambio a «${t.titulo}»? Puedo pasarla a otro estado, cambiar la fecha, la prioridad o la persona.`;
      return decirEl(`<p>${esc(msg)}</p>`, msg);
    }
    const dudosa = cand.length > 1 && cand[1].s >= cand[0].s - 0.01;
    if (dudosa || (!c.palabras.length && cand.length > 1)) return preguntarCual(c, cand.slice(0, 5).map(x => x.t));
    confirmarCambio(c, cand[0].t, cand.slice(1, 5).map(x => x.t));
  }
  function preguntarCual(c, opciones) {
    S.oirLuego = S.porVoz;
    const m = decirEl(`<p>Encontré varias. ¿Cuál?</p><div class="asis-card" style="padding:8px 10px;"><div class="asis-lista">${opciones.map((t, i) => filaTarea(t, i)).join('')}</div></div>`,
      'Encontré varias. ' + opciones.slice(0, 3).map((t, i) => ['La primera', 'la segunda', 'la tercera'][i] + ': ' + t.titulo).join('. ') + '. ¿Cuál?');
    const card = m.querySelector('.asis-card');
    fijarPend({ k: 'elegir', card, c, opciones });
    card.querySelectorAll('.asis-row').forEach(b => b.onclick = () => { if (S.pend && S.pend.card === card) { S.porVoz = false; elegir(S.pend, opciones.find(t => t.id === b.dataset.id)); } });
  }
  function elegir(p, t) {
    fijarPend(null);
    confirmarCambio(p.c, t, p.opciones.filter(x => x.id !== t.id));
  }
  function diffCambio(t, cambios) {
    const out = [];
    if (cambios.estado && cambios.estado !== t.estado) out.push(['Estado', LBL[t.estado] || t.estado, LBL[cambios.estado]]);
    if (cambios.fecha_entrega && cambios.fecha_entrega !== t.fecha_entrega) out.push(['Entrega', t.fecha_entrega ? fechaCorta(t.fecha_entrega) : 'sin fecha', fechaCorta(cambios.fecha_entrega)]);
    if (cambios.prioridad && cambios.prioridad !== t.prioridad) out.push(['Prioridad', t.prioridad || 'media', cambios.prioridad]);
    if (cambios.talento && cambios.talento.id !== t.talento_id) { const a = talentoPorId(t.talento_id); out.push(['Persona', a ? a.nombre : 'Sin asignar', cambios.talento.nombre]); }
    return out;
  }
  function confirmarCambio(c, t, otras) {
    const dif = diffCambio(t, c.cambios);
    if (!dif.length) { S.ultima = t.id; const msg = `«${t.titulo}» ya está así. No hay nada que cambiar.`; return decirEl(`<p>${esc(msg)}</p>`, msg); }
    S.oirLuego = S.porVoz;
    const per = talentoPorId(t.talento_id);
    const hablado = `${t.titulo}${per ? ', de ' + corto(per) : ''}: ` + dif.map(x => x[0].toLowerCase() + ' a ' + x[2]).join(', ') + '. ¿Lo aplico?';
    const m = decirEl(`<p>¿Aplico este cambio?</p><div class="asis-card">
      <div class="asis-card-h"><span>${esc(t.titulo || 'Sin título')}</span>${pill(t)}</div>
      <div class="dim" style="font-size:13px;margin-top:-6px;">${esc(per ? per.nombre : 'Sin asignar')}${t.fecha_entrega ? ' · ' + esc(fechaCorta(t.fecha_entrega)) : ''}${t.proyecto_id && proyectoPorId(t.proyecto_id) ? ' · ' + esc(proyectoPorId(t.proyecto_id).nombre) : ''}</div>
      <ul class="asis-diff">${dif.map(x => `<li>${esc(x[0])}: <s>${esc(x[1])}</s> → <b>${esc(x[2])}</b></li>`).join('')}</ul>
      <div class="asis-acc"><button type="button" class="btn small" data-a="ok">${ico('check')} Aplicar</button>${otras.length ? `<button type="button" class="btn small secondary" data-a="otra">No es esta</button>` : ''}<button type="button" class="asis-link" data-a="cancelar">Cancelar</button></div></div>`, hablado);
    const card = m.querySelector('.asis-card');
    const p = { k: 'cambio', card, c, t, otras };
    fijarPend(p); S.ultima = t.id;
    card.querySelector('[data-a="ok"]').onclick = () => { S.porVoz = false; aplicarCambio(p); };
    card.querySelector('[data-a="cancelar"]').onclick = () => { if (S.pend === p) { S.porVoz = false; cancelarPend('Cancelado. No cambié nada.'); } };
    const o = card.querySelector('[data-a="otra"]');
    if (o) o.onclick = () => { if (S.pend !== p) return; fijarPend(null); S.porVoz = false; preguntarCual(c, otras); };
  }
  async function aplicarCambio(p) {
    if (S.pend !== p) return;
    const t = STATE.tareas.find(x => x.id === p.t.id) || p.t, cb = p.c.cambios;
    const antes = { estado: t.estado, fecha_entrega: t.fecha_entrega || null, prioridad: t.prioridad, talento_id: t.talento_id || null };
    const pay = { updated_at: new Date().toISOString() };
    if (cb.estado) pay.estado = cb.estado;
    if (cb.fecha_entrega) pay.fecha_entrega = cb.fecha_entrega;
    if (cb.prioridad) pay.prioridad = cb.prioridad;
    if (cb.talento) pay.talento_id = cb.talento.id;
    p.card.querySelectorAll('button').forEach(b => b.disabled = true);
    let r;
    try { r = await supa.from('tareas').update(pay).eq('id', t.id); } catch (e) { r = { error: e }; }
    if (r && r.error) {
      p.card.querySelectorAll('button').forEach(b => b.disabled = false);
      return decirEl(`<p>No pude cambiarla${r.error.message ? ': ' + esc(r.error.message) : ''}.</p>`, 'No pude cambiarla.');
    }
    if (pay.estado && pay.estado !== antes.estado && typeof registrarCambioEstado === 'function') { try { await registrarCambioEstado(t.id, antes.estado, pay.estado); } catch (e) {} }
    S.pend = null; S.ultima = t.id;
    const dif = diffCambio(Object.assign({}, t, antes), cb);
    p.card.innerHTML = `<div class="asis-ok">${ico('check')}<div><b>Listo</b><br><span class="dim">«${esc(t.titulo)}»: ${esc(dif.map(x => x[0].toLowerCase() + ' ' + x[2]).join(', '))}</span></div></div>
      <div class="asis-acc" style="margin-top:10px;"><button type="button" class="btn small secondary" data-a="ver">${ico('abrirt')} Abrir</button><button type="button" class="btn small secondary" data-a="deshacer">${ico('deshacer')} Deshacer</button></div>`;
    decir('Listo, ' + dif.map(x => x[0].toLowerCase() + ' ' + x[2]).join(', ') + '.');
    await refrescar();
    p.card.querySelector('[data-a="ver"]').onclick = () => openTareaModal(t.id);
    p.card.querySelector('[data-a="deshacer"]').onclick = async e => {
      e.currentTarget.disabled = true;
      const back = { updated_at: new Date().toISOString() };
      Object.keys(pay).forEach(k => { if (k in antes) back[k] = antes[k]; });
      const r2 = await supa.from('tareas').update(back).eq('id', t.id);
      if (r2 && r2.error) { e.currentTarget.disabled = false; toast('No pude deshacer: ' + (r2.error.message || 'error')); return; }
      if (back.estado && back.estado !== pay.estado && typeof registrarCambioEstado === 'function') { try { await registrarCambioEstado(t.id, pay.estado, back.estado); } catch (x) {} }
      p.card.innerHTML = `<p class="dim" style="margin:0;">Deshecho: «${esc(t.titulo)}» quedó como estaba.</p>`;
      await refrescar();
    };
  }

  /* ---------- entradas: botón de la barra y menú Nuevo ---------- */
  function ponerBoton() {
    if (STATE.mode !== 'admin') return;
    const der = document.querySelector('.cmd-right');
    if (!der || document.getElementById('cmd-asistente')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'cmd-asistente'; b.className = 'cmd-btn';
    b.title = 'Asistente: crea, consulta o cambia tareas hablando'; b.setAttribute('aria-label', 'Abrir el asistente de tareas');
    b.innerHTML = ico('mic');
    b.onclick = () => {
      if (S.panel && !S.panel.hidden) { if (S.escuchando) parar(); else if (SR) escuchar(); else cerrar(); return; }
      abrir({ escuchar: true });
    };
    const ref = document.getElementById('cmd-campana');
    der.insertBefore(b, ref || der.firstChild);
    document.body.classList.add('con-asistente');
    if (!document.getElementById('asis-css')) { const st = document.createElement('style'); st.id = 'asis-css'; st.textContent = CSS; document.head.appendChild(st); }
  }
  if (typeof accionesRapidas === 'function') {
    const _acc = accionesRapidas;
    accionesRapidas = function () {
      const a = _acc.apply(this, arguments);
      if (STATE.mode === 'admin') a.splice(1, 0, { t: 'Asistente (voz o texto)', i: 'mic', f: () => abrir({ escuchar: false }) });
      return a;
    };
  }
  if (typeof renderAdminApp === 'function') {
    const _r = renderAdminApp;
    renderAdminApp = function () { const x = _r.apply(this, arguments); try { ponerBoton(); } catch (e) {} return x; };
  }
  let tic = false;
  new MutationObserver(() => { if (tic) return; tic = true; requestAnimationFrame(() => { tic = false; ponerBoton(); if (S.panel && STATE.mode !== 'admin') cerrar(); }); })
    .observe(document.body, { childList: true, subtree: true });
  ponerBoton();
  if (TTS) { try { speechSynthesis.getVoices(); } catch (e) {} }
  document.addEventListener('keydown', e => {
    if (STATE.mode !== 'admin') return;
    if (e.key === 'Escape' && S.panel && !S.panel.hidden && !document.querySelector('.modal-overlay,.cmdk-overlay,.pop')) { cerrar(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'j') { e.preventDefault(); if (S.panel && !S.panel.hidden) { const q = S.panel.querySelector('#asis-q'); q.focus(); } else abrir({ escuchar: false }); }
  });
  self.AsistenteTareas = { abrir, cerrar, procesar: t => { if (!S.panel) crearPanel(); S.panel.hidden = false; procesar(t); } };
})();
