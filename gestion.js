/* Capa de datos (Supabase), sesión y gestión CRUD del dashboard */
const sb = supabase.createClient(APP_CONFIG.SUPABASE_URL, APP_CONFIG.SUPABASE_KEY);
var D = [];
let user = null, sucio = false, cache = [], g = { tab: 'ventas', pag: 0, q: '', tabla: '' };
const PAG = 20, q = s => document.querySelector(s);
const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ENT = {
  productos: { t: 'Productos', ord: 'sku', f: [['sku', 'SKU', 'pattern="SKU-[0-9]{5,}" title="Formato SKU-00000" maxlength="20"'], ['nombre', 'Nombre', 'maxlength="150"']] },
  clientes: { t: 'Clientes', ord: 'codigo', f: [['codigo', 'Código', 'pattern="CLI-[0-9]{4,}" title="Formato CLI-0000" maxlength="20"'], ['nombre', 'Nombre', 'maxlength="150"']] },
  lineas_negocio: { t: 'Líneas de negocio', ord: 'nombre', f: [['nombre', 'Nombre', 'maxlength="80"']] },
  canales: { t: 'Canales', ord: 'nombre', f: [['nombre', 'Nombre', 'maxlength="80"']] }
};
const TABS = [['ventas', 'Ventas'], ...Object.entries(ENT).map(([k, v]) => [k, v.t]), ['historial', 'Historial'], ['carga', 'Carga inicial']];

function aviso(m, ok) { const t = document.createElement('div'); t.className = 'toast' + (ok ? ' ok' : ''); t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 6000) }
function msgErr(e) { return e.code === '23505' ? 'Ya existe un registro con ese valor.' : e.code === '23514' ? 'Valor no válido: revisa el formato y que unidades y venta tengan el mismo signo.' : e.code === '42501' ? 'No tienes permiso: inicia sesión.' : e.message }

async function cargarDatos() {
  const { data, error } = await sb.rpc('obtener_ventas');
  if (error) { aviso('No se pudo leer la base de datos: ' + error.message); return false }
  D = data || [];
  const max = D.reduce((m, r) => r[0] > m ? r[0] : m, '');
  q('#hasta').textContent = max ? 'Datos hasta ' + new Date(max + 'T00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin datos';
  return true
}
async function refrescar() { if (await cargarDatos() && D.length) iniciar() }
async function arrancar() {
  pintarSesion();
  await cargarDatos();
  if (D.length) iniciar();
  else q('#content').innerHTML = '<div class="panel"><h2>La base de datos está vacía</h2><p>Inicia sesión y abre <b>Gestionar datos → Carga inicial</b> para cargar el histórico.</p></div>';
}

/* ---------- Sesión ---------- */
sb.auth.onAuthStateChange((_e, s) => { user = s?.user || null; setTimeout(() => { pintarSesion(); if (!q('#gestion').hidden) pintarGestion() }, 0) });
function pintarSesion() {
  q('#sesion').innerHTML = (user ? `<small>${E(user.email)}</small><button data-act="salir">Salir</button>` : '<button data-act="entrar">Iniciar sesión</button>') + '<button data-act="gestion">Gestionar datos</button>'
}
function dialogoLogin() {
  const d = q('#dlg');
  d.innerHTML = `<form method="dialog"><h3>Acceso</h3><label>Correo<input id="em" type="email" required autocomplete="email"></label><label>Contraseña (mínimo 8 caracteres)<input id="pw" type="password" minlength="8" required autocomplete="current-password"></label><div class="fila"><button value="x" formnovalidate>Cancelar</button><button id="b-reg">Crear cuenta</button><button id="b-ent" class="pri">Entrar</button></div><small>Al crear una cuenta recibirás un correo para confirmarla.</small></form>`;
  d.querySelector('form').onsubmit = async e => {
    const id = e.submitter?.id; if (id !== 'b-ent' && id !== 'b-reg') return; e.preventDefault();
    const email = q('#em').value.trim(), password = q('#pw').value, reg = id === 'b-reg';
    const r = reg ? await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }) : await sb.auth.signInWithPassword({ email, password });
    if (r.error) return aviso(r.error.message);
    if (reg && !r.data.session) aviso('Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.', 1);
    d.close()
  };
  d.showModal()
}

/* ---------- Formularios ---------- */
function formulario(titulo, campos, v, guardar) {
  const d = q('#frm');
  d.innerHTML = `<form method="dialog"><h3>${E(titulo)}</h3>${campos.map(c => `<label>${E(c.l)}${c.o ? `<select name="${c.k}" required>${c.o.map(([val, lab]) => `<option value="${E(val)}"${String(val) === String(v[c.k] ?? '') ? ' selected' : ''}>${E(lab)}</option>`).join('')}</select>` : `<input name="${c.k}" type="${c.t || 'text'}" value="${E(v[c.k] ?? '')}" ${c.a || ''} required>`}</label>`).join('')}<div class="fila"><button value="x" formnovalidate>Cancelar</button><button id="ok" class="pri">Guardar</button></div></form>`;
  const f = d.querySelector('form');
  f.onsubmit = async e => {
    if (e.submitter?.id !== 'ok') return; e.preventDefault();
    const err = await guardar(Object.fromEntries(new FormData(f)));
    if (err) aviso(err); else { d.close(); sucio = true; aviso('Guardado correctamente', 1); cargarRes() }
  };
  d.showModal()
}
async function opciones() {
  const s = (t, c) => sb.from(t).select(c).is('eliminado_en', null).order(ENT[t].ord).limit(5000);
  const [c, k, p, l] = await Promise.all([s('clientes', 'id,codigo,nombre'), s('canales', 'id,nombre'), s('productos', 'id,sku,nombre'), s('lineas_negocio', 'id,nombre')]);
  return { c: c.data.map(x => [x.id, x.codigo + ' · ' + x.nombre]), k: k.data.map(x => [x.id, x.nombre]), p: p.data.map(x => [x.id, x.sku + ' · ' + x.nombre]), l: l.data.map(x => [x.id, x.nombre]) }
}
async function formVenta(r) {
  const o = await opciones(), v = r || { fecha: new Date().toISOString().slice(0, 10), unidades: 1 };
  formulario(r ? 'Modificar venta' : 'Nueva venta', [
    { k: 'numero', l: 'Documento', a: 'pattern="FIC-[0-9]{7,}" title="Formato FIC-0000000" maxlength="20"' },
    { k: 'fecha', l: 'Fecha', t: 'date', a: 'min="2000-01-01" max="2100-12-31"' },
    { k: 'cliente_id', l: 'Cliente', o: o.c }, { k: 'canal_id', l: 'Canal', o: o.k },
    { k: 'producto_id', l: 'Producto', o: o.p }, { k: 'linea_id', l: 'Línea de negocio', o: o.l },
    { k: 'unidades', l: 'Unidades (negativo = devolución)', t: 'number', a: 'step="1"' },
    { k: 'venta_neta', l: 'Venta neta (PEN)', t: 'number', a: 'step="0.01"' }
  ], r ? { ...r, numero: r.documento } : v, async d => {
    if (d.unidades * d.venta_neta < 0) return 'Unidades y venta neta deben tener el mismo signo.';
    const { error } = await sb.rpc('guardar_venta', { p: { ...d, detalle_id: r?.detalle_id ?? null } });
    return error ? msgErr(error) : null
  })
}

/* ---------- Panel de gestión ---------- */
function pintarGestion() {
  const t = g.tab, cat = ENT[t];
  q('#gestion').innerHTML = `<div class="gwrap"><div class="gtop"><h2>Gestión de datos</h2><button data-act="cerrar">Cerrar ✕</button></div>${user ? '' : '<div class="insight">Modo solo lectura: inicia sesión para agregar, modificar o eliminar información.</div>'}<nav>${TABS.map(([k, l]) => `<button data-act="tab" data-t="${k}" class="${k === t ? 'active' : ''}">${l}</button>`).join('')}</nav><div class="tools">${t !== 'carga' ? `<input id="buscar" placeholder="Buscar…" value="${E(g.q)}">` : ''}${t === 'historial' ? `<select id="ftabla"><option value="">Todas las tablas</option>${['documentos', 'detalle_venta', ...Object.keys(ENT), 'importacion'].map(x => `<option${x === g.tabla ? ' selected' : ''}>${x}</option>`).join('')}</select>` : ''}${user && (t === 'ventas' || cat) ? '<button class="pri" data-act="nuevo">+ Agregar</button>' : ''}</div><div id="res" class="panel"></div></div>`;
  const b = q('#buscar'); if (b) { let h; b.oninput = () => { clearTimeout(h); h = setTimeout(() => { g.q = b.value; g.pag = 0; cargarRes() }, 300) } }
  const f = q('#ftabla'); if (f) f.onchange = () => { g.tabla = f.value; g.pag = 0; cargarRes() };
  cargarRes()
}
const tabla = (cols, rows) => `<div class="scroll"><table><thead><tr>${cols.map(c => `<th>${E(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((x, i) => i === r.length - 1 && cols[i] === '' ? `<td>${x}</td>` : `<td>${E(x)}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="99">Sin resultados</td></tr>'}</tbody></table></div>`;
const pie = n => { const tp = Math.max(1, Math.ceil(n / PAG)); return `<div class="tools"><button data-act="pag" data-d="-1" ${g.pag <= 0 ? 'disabled' : ''}>←</button><span>Página ${g.pag + 1} de ${tp} · ${n} registros</span><button data-act="pag" data-d="1" ${g.pag + 1 >= tp ? 'disabled' : ''}>→</button></div>` };
const botones = (i, borrar = true) => user ? `<button data-act="edit" data-i="${i}">Editar</button> <button data-act="del" data-i="${i}">Eliminar</button>` : '';

async function cargarRes() {
  const t = g.tab, R = q('#res'); if (!R) return; const cat = ENT[t], a = g.pag * PAG;
  const s = g.q.replace(/[,()%*\\]/g, ' ').trim();
  if ((t === 'historial' || t === 'carga') && !user) { R.innerHTML = '<p>Inicia sesión para ver esta sección.</p>'; return }
  R.innerHTML = '<p>Cargando…</p>';
  if (t === 'ventas') {
    let c = sb.from('v_ventas').select('*', { count: 'exact' }).order('fecha', { ascending: false }).order('documento', { ascending: false }).range(a, a + PAG - 1);
    if (s) c = c.or(`documento.ilike.%${s}%,cliente.ilike.%${s}%,producto.ilike.%${s}%,sku.ilike.%${s}%`);
    const { data, count, error } = await c; if (error) return R.innerHTML = '<p>' + E(error.message) + '</p>'; cache = data;
    R.innerHTML = tabla(['Documento', 'Fecha', 'Cliente', 'Canal', 'Línea', 'Producto', 'Unid.', 'Venta neta', ''], data.map((r, i) => [r.documento, r.fecha, r.cliente_codigo + ' · ' + r.cliente, r.canal, r.linea, r.sku + ' · ' + r.producto, r.unidades, fmt(r.venta_neta), botones(i)])) + pie(count)
  } else if (cat) {
    let { data, error } = await sb.from(t).select('*').is('eliminado_en', null).order(cat.ord).limit(5000); if (error) return R.innerHTML = '<p>' + E(error.message) + '</p>';
    if (s) data = data.filter(r => cat.f.some(([k]) => String(r[k]).toLowerCase().includes(s.toLowerCase())));
    cache = data.slice(a, a + PAG);
    R.innerHTML = tabla([...cat.f.map(f => f[1]), 'Modificado', ''], cache.map((r, i) => [...cat.f.map(([k]) => r[k]), new Date(r.actualizado_en).toLocaleString('es-PE'), botones(i)])) + pie(data.length)
  } else if (t === 'historial') {
    let c = sb.from('v_historial').select('*', { count: 'exact' }).order('id', { ascending: false }).range(a, a + PAG - 1);
    if (g.tabla) c = c.eq('tabla', g.tabla);
    if (s) c = c.or(`usuario_email.ilike.%${s}%,operacion.ilike.%${s}%`);
    const { data, count, error } = await c; if (error) return R.innerHTML = '<p>' + E(error.message) + '</p>'; cache = data;
    R.innerHTML = tabla(['Fecha', 'Usuario', 'Tabla', 'Operación', 'Detalle', ''], data.map((h, i) => [new Date(h.fecha).toLocaleString('es-PE'), h.usuario_email || '—', h.tabla, h.operacion, resumen(h), ['ELIMINAR', 'ACTUALIZAR'].includes(h.operacion) ? `<button data-act="rev" data-i="${i}">${h.operacion === 'ELIMINAR' ? 'Restaurar' : 'Revertir'}</button>` : ''])) + pie(count)
  } else {
    const { count } = await sb.from('documentos').select('id', { count: 'exact', head: true }).is('eliminado_en', null);
    R.innerHTML = `<h3>Carga inicial del histórico</h3><p>Documentos actualmente en la base: <b>${count ?? 0}</b>. Carga el archivo <code>data/ventas_iniciales.json</code> por lotes. Es seguro repetirla: no duplica documentos ya cargados.</p><button class="pri" data-act="carga">Cargar datos iniciales</button><p id="prog"></p>`
  }
}
function resumen(h) {
  const a = h.datos_anteriores, n = h.datos_nuevos, ign = ['actualizado_en', 'actualizado_por', 'creado_en', 'creado_por', 'eliminado_en', 'eliminado_por', 'id'];
  if (h.operacion === 'IMPORTAR') return Object.entries(n).map(([k, v]) => k + ': ' + v).join(', ');
  if (h.operacion === 'ACTUALIZAR') return Object.keys(n).filter(k => !ign.includes(k) && JSON.stringify(a[k]) !== JSON.stringify(n[k])).map(k => `${k}: ${a[k]} → ${n[k]}`).join('; ');
  const r = n || a; return [r.numero, r.codigo, r.sku, r.nombre].filter(Boolean).join(' · ') || '#' + h.registro_id
}
async function cargaInicial() {
  const p = q('#prog'); p.textContent = 'Descargando archivo…';
  let filas; try { filas = await (await fetch('data/ventas_iniciales.json')).json() } catch (e) { return aviso('No se pudo leer data/ventas_iniciales.json') }
  const T = 500;
  for (let i = 0; i < filas.length; i += T) {
    const { error } = await sb.rpc('cargar_datos_iniciales', { p_filas: filas.slice(i, i + T) });
    if (error) return aviso(`Error en el lote ${i / T + 1}: ${error.message}. Puedes reintentar sin duplicar datos.`);
    p.textContent = `Cargando… ${Math.min(i + T, filas.length)} de ${filas.length}`
  }
  aviso('Carga completada', 1); sucio = true; cargarRes()
}

/* ---------- Acciones (delegación de eventos) ---------- */
const A = {
  entrar: dialogoLogin,
  salir: () => sb.auth.signOut(),
  gestion: () => { q('#gestion').hidden = false; document.body.style.overflow = 'hidden'; pintarGestion() },
  async cerrar() { q('#gestion').hidden = true; document.body.style.overflow = ''; if (sucio) { sucio = false; await refrescar() } },
  tab: d => { g.tab = d.t; g.pag = 0; g.q = ''; g.tabla = ''; pintarGestion() },
  pag: d => { g.pag = Math.max(0, g.pag + +d.d); cargarRes() },
  nuevo: () => g.tab === 'ventas' ? formVenta() : formCat(),
  edit: d => g.tab === 'ventas' ? formVenta(cache[d.i]) : formCat(cache[d.i]),
  async del(d) {
    const r = cache[d.i], v = g.tab === 'ventas';
    if (!confirm(v ? `¿Eliminar el documento ${r.documento}? Podrás restaurarlo desde el Historial.` : `¿Eliminar "${r.nombre}"? Podrás restaurarlo desde el Historial.`)) return;
    const { error } = v ? await sb.rpc('eliminar_documento', { p_id: r.documento_id }) : await sb.from(g.tab).update({ eliminado_en: new Date().toISOString() }).eq('id', r.id);
    if (error) return aviso(msgErr(error)); sucio = true; aviso('Eliminado (recuperable desde el Historial)', 1); cargarRes()
  },
  async rev(d) {
    const h = cache[d.i]; if (!confirm(`¿${h.operacion === 'ELIMINAR' ? 'Restaurar' : 'Revertir'} este cambio en ${h.tabla}?`)) return;
    const { error } = await sb.rpc('revertir_cambio', { p_historial_id: h.id });
    if (error) return aviso(msgErr(error)); sucio = true; aviso('Cambio revertido', 1); cargarRes()
  },
  carga: cargaInicial
};
function formCat(r) {
  const t = g.tab, c = ENT[t];
  formulario((r ? 'Modificar ' : 'Agregar ') + c.t.toLowerCase(), c.f.map(([k, l, a]) => ({ k, l, a })), r || {}, async d => {
    const x = await (r ? sb.from(t).update(d).eq('id', r.id) : sb.from(t).insert(d));
    return x.error ? msgErr(x.error) : null
  })
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) A[b.dataset.act]?.(b.dataset) });
