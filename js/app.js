import {
  initializeApp, getAuth, signInAnonymously, connectAuthEmulator,
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, deleteDoc, collection,
  query, where, getDocs, onSnapshot, writeBatch, runTransaction, serverTimestamp, arrayUnion
} from './firebase.js';
import { firebaseConfig } from './config.js';
import {
  NOMBRE_OPCION, gana, resultadoRonda, PUNTOS_PARA_GANAR, sortear, token, hashClave, leerCodigo
} from './logica.js';

// ------------------------------------------------------------------ utilidades
// ?emu en localhost usa el emulador de Firebase (solo para pruebas).
const EMU = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('emu');
const CONFIG = EMU ? { apiKey: 'demo-key', projectId: 'demo-intercambio', authDomain: 'localhost' } : firebaseConfig;
const BASE = location.origin + location.pathname + (EMU ? location.search : '');

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const appEl = $('#app');
const capa = $('#duelo');
const toastEl = $('#toast');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icono = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const inicial = n => esc((String(n || '?').trim()[0] || '?').toUpperCase());
const ms = t => (t && typeof t.toMillis === 'function' ? t.toMillis() : 0);
const esperar = n => new Promise(r => setTimeout(r, n));
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cargandoHTML = '<div class="tarjeta cargando"><span class="girando" aria-hidden="true"></span> Cargando…</div>';

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } }
};
const K = { codigo: 'ix.codigo', visto: 'ix.visto.' };

let toastT;
function toast(msg, error = false) {
  toastEl.textContent = msg;
  toastEl.className = 'toast ver' + (error ? ' error' : '');
  clearTimeout(toastT);
  toastT = setTimeout(() => { toastEl.className = 'toast' + (error ? ' error' : ''); }, 3600);
}
function fallo(e, msg = 'Algo ha fallado. Inténtalo otra vez.') {
  console.warn(e);
  toast(e?.code === 'unavailable' ? 'Sin conexión. Revisa tu internet.' : msg, true);
}
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); toast('Copiado'); return; } catch { /* plan B */ }
  const t = document.createElement('textarea');
  t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
  document.body.append(t); t.select();
  try { document.execCommand('copy'); toast('Copiado'); } catch { toast('Mantén presionado el enlace para copiarlo', true); }
  t.remove();
}
function fechaBonita(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return iso || '';
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}
function whatsapp(texto) { return 'https://wa.me/?text=' + encodeURIComponent(texto); }

// ---------------------------------------------------------------------- estado
let auth, db;
const S = {
  uid: null, modo: null, pubListo: false, pub: null,
  pid: null, yo: null, asig: null, destinoId: null, destino: null,
  cola: null, colaVista: false, dueloId: null, duelo: null, dueloAbierto: false,
  miEleccion: null, histVisto: null, animando: false, fase: null, resolviendo: {},
  propuesta: null, cargandoProp: false, aplicando: false, incompatibles: new Map(), buscando: false,
  gustosSucio: false, ajustesSucio: false, abriendo: false, recienUnido: false,
  admin: false, parts: [], duelos: [], verCadena: false, cadena: null, abiertos: new Set()
};
const subs = {};
function sub(k, f) { if (subs[k]) subs[k](); subs[k] = f; }
function desub(k) { if (subs[k]) { subs[k](); delete subs[k]; } }
let avisarPub;
const pubListo = new Promise(r => { avisarPub = r; });

// ---------------------------------------------------------------------- inicio
if (!CONFIG.apiKey || CONFIG.apiKey.startsWith('PEGA')) {
  appEl.innerHTML = `<div class="tarjeta"><h2>Falta un paso</h2>
    <p>Esta web todavía no está conectada a Firebase. Abre <b>js/config.js</b> y pega la configuración de tu proyecto, como explica el README (paso 3).</p></div>`;
} else {
  arrancar().catch(errorGrave);
}

function errorGrave(e) {
  console.error(e);
  const c = e?.code || '';
  let msg = 'No se ha podido conectar. Revisa tu conexión y recarga la página.';
  if (c.includes('operation-not-allowed') || c.includes('admin-restricted')) {
    msg = 'Falta activar el acceso <b>Anónimo</b> en Firebase (Authentication → Método de acceso). Mira el README, paso 2.';
  } else if (c === 'permission-denied') {
    msg = 'La base de datos rechaza la conexión. ¿Has publicado las reglas de <b>firestore.rules</b>? Mira el README, paso 4.';
  }
  appEl.innerHTML = `<div class="tarjeta"><h2>¡Ups!</h2><p>${msg}</p></div>`;
}

async function arrancar() {
  const fb = initializeApp(CONFIG);
  auth = getAuth(fb);
  db = getFirestore(fb);
  if (EMU) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth);
  S.uid = auth.currentUser.uid;

  sub('pub', onSnapshot(doc(db, 'config', 'publico'), s => {
    S.pub = s.exists() ? s.data() : null;
    S.pubListo = true;
    avisarPub();
    pintarCabecera();
    refrescar();
    pintarDuelo();
  }, errorGrave));

  window.addEventListener('hashchange', enrutar);
  setInterval(tic, 4000);
  await enrutar();
}

let cadenaRuta = Promise.resolve();
function enrutar() {
  cadenaRuta = cadenaRuta.then(enrutarYa).catch(e => fallo(e));
  return cadenaRuta;
}
async function enrutarYa() {
  if (location.hash.startsWith('#c=')) {
    const c = leerCodigo(location.hash);
    history.replaceState(null, '', location.pathname + location.search);
    if (c) await usarCodigo(c, false); else toast('Ese enlace no es válido', true);
  }
  const modo = location.hash === '#admin' ? 'admin' : 'part';
  if (modo !== S.modo) {
    S.modo = modo;
    appEl.dataset.vista = '';
    appEl.innerHTML = cargandoHTML;
    pintarCabecera();
    if (modo === 'admin') await iniciarAdmin(); else await iniciarParticipante();
  }
  refrescar();
}

function pintarCabecera() {
  const ev = S.pub?.evento || {};
  const nombre = ev.nombre || 'Intercambio de Navidad';
  $('#titulo').textContent = nombre;
  document.title = nombre;
  const chips = [];
  if (ev.fecha) chips.push('Entrega: ' + fechaBonita(ev.fecha));
  if (ev.presupuesto) chips.push('Presupuesto: ' + ev.presupuesto);
  $('#chips').innerHTML = chips.map(c => `<span class="chip">${esc(c)}</span>`).join('');
  $('#pie').innerHTML = S.modo === 'admin'
    ? '<a href="#">Ir a mi página de participante</a>'
    : '<a href="#admin">Soy el organizador</a>';
}

function refrescar() {
  if (S.modo === 'admin') return pintarAdmin();
  if (S.modo !== 'part' || !S.pubListo) return;
  if (!S.pub) {
    return pintar('sin-evento', `<div class="tarjeta portada">${icono('regalo', 'grande')}
      <h2>Todavía no hay intercambio</h2>
      <p>El organizador aún no lo ha preparado. Vuelve a abrir este enlace un poco más tarde.</p>
      <p class="nota">¿Eres el organizador? <a href="#admin">Prepáralo aquí</a>.</p></div>`);
  }
  if (!S.pid) return S.pub.fase === 'inscripcion' ? pintarUnirse() : pintarCerrado();
  if (!S.yo) return pintar('cargando', cargandoHTML);
  pintarPanel();
}

// Solo repinta si cambia de vista: así no se borra lo que estás escribiendo.
function pintar(vista, html) {
  if (appEl.dataset.vista === vista) return false;
  appEl.dataset.vista = vista;
  appEl.innerHTML = html;
  return true;
}

// ------------------------------------------------------------ participante
let partIniciado = false;
async function iniciarParticipante() {
  if (partIniciado) return;
  partIniciado = true;
  if (S.pid) return;
  let ses = null;
  try { ses = await getDoc(doc(db, 'sesiones', S.uid)); } catch { /* sin sesión */ }
  if (ses?.exists()) {
    S.pid = ses.data().pid;
    suscribirParticipante();
  } else {
    const c = leerCodigo(ls.get(K.codigo));
    if (c) await usarCodigo(c, true);
  }
}

async function usarCodigo(c, silencioso) {
  try {
    await setDoc(doc(db, 'sesiones', S.uid), { pid: c.pid, t: c.t });
  } catch (e) {
    console.warn(e);
    if (silencioso) ls.del(K.codigo); else toast('Ese enlace no es válido o ya no existe', true);
    return false;
  }
  ls.set(K.codigo, `${c.pid}.${c.t}`);
  if (S.pid !== c.pid) {
    reiniciarParticipante();
    S.pid = c.pid;
    suscribirParticipante();
    if (!silencioso) toast('¡Hola de nuevo!');
  }
  return true;
}

function reiniciarParticipante() {
  ['yo', 'asig', 'destino', 'cola', 'duelo'].forEach(desub);
  pararBusqueda();
  Object.assign(S, {
    pid: null, yo: null, asig: null, destinoId: null, destino: null, cola: null, colaVista: false,
    dueloId: null, duelo: null, dueloAbierto: false, gustosSucio: false
  });
  appEl.dataset.vista = '';
  pintarDuelo();
}

async function olvidarme(msg) {
  try { await deleteDoc(doc(db, 'sesiones', S.uid)); } catch { /* da igual */ }
  ls.del(K.codigo);
  reiniciarParticipante();
  if (msg) toast(msg);
  refrescar();
}

function suscribirParticipante() {
  const pid = S.pid;
  sub('yo', onSnapshot(doc(db, 'participantes', pid), s => {
    if (pid !== S.pid) return;
    if (!s.exists()) { olvidarme('Ya no estás en la lista del intercambio. Puedes volver a unirte.'); return; }
    S.yo = s.data();
    refrescar();
  }, e => fallo(e)));

  sub('asig', onSnapshot(doc(db, 'asignaciones', pid), s => {
    if (pid !== S.pid) return;
    S.asig = s.exists() ? s.data() : null;
    const d = S.asig?.regalaA || null;
    if (d !== S.destinoId) {
      S.destinoId = d;
      S.destino = null;
      if (d) {
        sub('destino', onSnapshot(doc(db, 'participantes', d), x => {
          if (d !== S.destinoId) return;
          S.destino = x.exists() ? x.data() : null;
          pintarAmigo();
        }, e => console.warn('destino', e)));
      } else desub('destino');
    }
    refrescar();
    pintarDuelo();
  }, e => fallo(e)));

  sub('cola', onSnapshot(doc(db, 'cola', pid), s => {
    if (pid !== S.pid) return;
    S.cola = s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null;
    // Una búsqueda que se quedó abierta de otra visita se cancela.
    if (!S.colaVista) {
      S.colaVista = true;
      if (S.cola?.esperando && !tBuscar) {
        updateDoc(doc(db, 'cola', pid), { esperando: false, t: serverTimestamp() }).catch(() => {});
      }
    }
    const d = S.cola?.duelo || null;
    if (d !== S.dueloId) {
      Object.assign(S, { dueloId: d, duelo: null, histVisto: null, propuesta: null, aplicando: false, miEleccion: null, animando: false });
      if (d) sub('duelo', onSnapshot(doc(db, 'duelos', d), x => alCambiarDuelo(d, x), e => console.warn('duelo', e)));
      else desub('duelo');
    }
    if (!S.cola?.esperando) pararBusqueda();
    refrescar();
    pintarDuelo();
  }, e => fallo(e)));
}

function pintarUnirse() {
  pintar('unirse', `
    <section class="tarjeta portada">
      ${icono('regalo', 'grande')}
      <h2>¡Únete al intercambio!</h2>
      <p>Escribe tu nombre para inscribirte. Después cuenta lo que te gusta para que acierten con tu regalo.</p>
      <form id="f-unirse" class="fila">
        <input id="u-nombre" type="text" maxlength="40" autocomplete="given-name" placeholder="Tu nombre" aria-label="Tu nombre" required>
        <button class="boton">Unirme</button>
      </form>
      <ol class="pasos">
        <li><b class="num">1</b><span>Te inscribes con tu nombre.</span></li>
        <li><b class="num">2</b><span>Escribes qué te gusta, tu talla y lo que no quieres.</span></li>
        <li><b class="num">3</b><span>El organizador hace el sorteo y descubres a quién le regalas.</span></li>
        <li><b class="num">4</b><span>¿No te convence? Te lo juegas en un duelo de carbón, papel de regalo o tijeras.</span></li>
      </ol>
    </section>
    ${tarjetaCodigo('¿Ya te habías unido?')}`);
}

function pintarCerrado() {
  pintar('cerrado', `
    <section class="tarjeta portada">
      ${icono('regalo', 'grande')}
      <h2>Las inscripciones están cerradas</h2>
      <p>El sorteo ya se ha hecho. Si te uniste antes, entra con tu enlace personal. Si lo has perdido, pídeselo al organizador.</p>
    </section>
    ${tarjetaCodigo('Entrar con mi enlace')}`);
}

function tarjetaCodigo(titulo) {
  return `<section class="tarjeta">
    <h2>${titulo}</h2>
    <p class="nota">Abre tu enlace personal o pégalo aquí.</p>
    <form id="f-codigo" class="fila">
      <input id="u-codigo" type="text" placeholder="Pega tu enlace personal" aria-label="Tu enlace personal" required>
      <button class="boton verde">Entrar</button>
    </form></section>`;
}

async function unirse(form) {
  const nombre = $('#u-nombre').value.trim().replace(/\s+/g, ' ');
  if (!nombre) return;
  const boton = form.querySelector('button');
  boton.disabled = true;
  try {
    const pid = doc(collection(db, 'participantes')).id;
    const t = token();
    const b = writeBatch(db);
    b.set(doc(db, 'participantes', pid), {
      nombre, gustos: { gusta: '', tallas: '', evitar: '' }, creado: serverTimestamp(), act: serverTimestamp()
    });
    b.set(doc(db, 'secretos', pid), { t });
    b.set(doc(db, 'sesiones', S.uid), { pid, t });
    await b.commit();
    ls.set(K.codigo, `${pid}.${t}`);
    reiniciarParticipante();
    S.pid = pid;
    S.recienUnido = true;
    suscribirParticipante();
    toast('¡Ya estás dentro, ' + nombre + '!');
  } catch (e) {
    boton.disabled = false;
    fallo(e, S.pub?.fase !== 'inscripcion' ? 'Las inscripciones ya están cerradas' : 'No se pudo completar. Inténtalo otra vez.');
  }
}

async function entrarConCodigo() {
  const c = leerCodigo($('#u-codigo').value);
  if (!c) return toast('Ese enlace no es válido', true);
  await usarCodigo(c, false);
  refrescar();
}

// --------------------------------------------------------------- panel personal
function pintarPanel() {
  if (appEl.dataset.vista !== 'panel:' + S.pid) {
    appEl.dataset.vista = 'panel:' + S.pid;
    appEl.innerHTML = `
      <section class="tarjeta" id="c-amigo"></section>
      <section class="tarjeta duelo-card oculto" id="c-duelo"></section>
      <section class="tarjeta" id="c-gustos">${formGustosHTML()}</section>
      <section class="tarjeta" id="c-enlace"></section>`;
    S.gustosSucio = false;
    llenarGustos(true);
    pintarEnlace();
    if (S.recienUnido) {
      S.recienUnido = false;
      setTimeout(() => { $('#c-gustos')?.scrollIntoView({ behavior: sinMovimiento ? 'auto' : 'smooth', block: 'start' }); $('#g-gusta')?.focus({ preventScroll: true }); }, 400);
    }
  }
  pintarAmigo();
  pintarTarjetaDuelo();
  llenarGustos(false);
}

function pintarAmigo() {
  const el = $('#c-amigo');
  if (!el || S.abriendo || !S.yo) return;
  const nombre = esc(S.yo.nombre);
  const sinGustos = !Object.values(S.yo.gustos || {}).some(v => String(v).trim());
  if (S.pub?.fase !== 'sorteado') {
    el.innerHTML = `<h2>Hola, ${nombre}</h2>
      <p>¡Ya estás inscrito! El sorteo todavía no se ha hecho. Cuando el organizador lo haga, aquí descubrirás a quién le regalas.</p>
      ${sinGustos ? '<p><b>Mientras tanto, escribe abajo lo que te gusta.</b></p>' : '<p class="nota">Tus gustos están guardados. Puedes cambiarlos cuando quieras.</p>'}`;
    return;
  }
  if (!S.asig) {
    el.innerHTML = `<h2>Hola, ${nombre}</h2><p>El sorteo ya se ha hecho, pero no te ha tocado nadie. Habla con el organizador.</p>`;
    return;
  }
  const visto = ls.get(K.visto + S.pid + '.' + S.asig.regalaA);
  if (!visto) {
    el.innerHTML = `<h2>Hola, ${nombre}</h2>
      <p>¡Ya se ha hecho el sorteo! Tu amigo secreto te espera dentro del regalo.</p>
      <div class="caja-zona">
        <button class="caja" data-acc="abrir-regalo" aria-label="Abrir el regalo y descubrir a quién le regalas">
          <span class="cuerpo"></span><span class="tapa"><span class="lazo"></span></span>
        </button>
        <p class="toca">Toca el regalo para abrirlo</p>
      </div>`;
    return;
  }
  const g = S.destino?.gustos;
  el.innerHTML = `<h2>Hola, ${nombre}</h2>
    <div class="etiqueta"><div class="para">Le regalas a</div><div class="quien">${esc(S.asig.nombre)}</div></div>
    ${S.destino ? gustosHTML(g) : '<p class="nota" style="margin-top:14px">Cargando sus gustos…</p>'}
    <p class="nota" style="margin:14px 0 0">Es secreto: no se lo cuentes a nadie. Si cambia sus gustos, lo verás aquí al momento.</p>`;
}

function gustosHTML(g) {
  const items = [['Le gusta', g?.gusta], ['Tallas', g?.tallas], ['Mejor no le regales', g?.evitar]];
  return `<div class="gustos-ver">${items.map(([t, v]) => {
    const lleno = String(v || '').trim();
    return `<div class="gusto ${lleno ? '' : 'vacio'}"><b>${t}</b><p>${lleno ? esc(v) : 'Aún no lo ha escrito.'}</p></div>`;
  }).join('')}</div>`;
}

function abrirRegalo(boton) {
  if (S.abriendo || !S.asig) return;
  S.abriendo = true;
  boton.classList.add('abierta');
  setTimeout(() => {
    ls.set(K.visto + S.pid + '.' + S.asig.regalaA, '1');
    S.abriendo = false;
    pintarAmigo();
  }, sinMovimiento ? 0 : 700);
}

function formGustosHTML() {
  return `<h2>Lo que me gusta</h2>
    <p class="nota">Solo lo verá quien te regale (y el organizador).</p>
    <form id="f-gustos">
      <div class="campo"><label for="g-nombre">Tu nombre</label>
        <input id="g-nombre" type="text" maxlength="40" required autocomplete="given-name"></div>
      <div class="campo"><label for="g-gusta">Qué me gusta</label>
        <div class="ayuda" id="g-gusta-ayuda">Aficiones, colores, marcas, ideas de regalo…</div>
        <textarea id="g-gusta" maxlength="800" aria-describedby="g-gusta-ayuda"></textarea></div>
      <div class="campo"><label for="g-tallas">Tallas</label>
        <input id="g-tallas" type="text" maxlength="300" placeholder="Camiseta M, pie 39…"></div>
      <div class="campo"><label for="g-evitar">Mejor no me regales</label>
        <textarea id="g-evitar" maxlength="400" placeholder="Cosas que ya tengo o que no me gustan"></textarea></div>
      <div class="fila"><button class="boton">Guardar</button><span class="guardado" id="g-estado" role="status"></span></div>
    </form>`;
}

function llenarGustos(forzar) {
  if (!$('#f-gustos') || !S.yo || (S.gustosSucio && !forzar)) return;
  const g = S.yo.gustos || {};
  $('#g-nombre').value = S.yo.nombre || '';
  $('#g-gusta').value = g.gusta || '';
  $('#g-tallas').value = g.tallas || '';
  $('#g-evitar').value = g.evitar || '';
  const cerrado = S.pub?.fase === 'sorteado';
  $('#g-nombre').disabled = cerrado;
  $('#g-nombre').title = cerrado ? 'El nombre ya no se puede cambiar después del sorteo' : '';
}

async function guardarGustos(form) {
  const boton = form.querySelector('button');
  boton.disabled = true;
  const datos = {
    gustos: { gusta: $('#g-gusta').value.trim(), tallas: $('#g-tallas').value.trim(), evitar: $('#g-evitar').value.trim() },
    act: serverTimestamp()
  };
  const nombre = $('#g-nombre').value.trim().replace(/\s+/g, ' ');
  if (S.pub?.fase === 'inscripcion' && nombre) datos.nombre = nombre;
  try {
    await updateDoc(doc(db, 'participantes', S.pid), datos);
    S.gustosSucio = false;
    $('#g-estado').textContent = 'Guardado ✓';
    toast('¡Gustos guardados!');
  } catch (e) { fallo(e, 'No se pudo guardar. Inténtalo otra vez.'); }
  boton.disabled = false;
}

async function pintarEnlace() {
  const el = $('#c-enlace');
  if (!el) return;
  let cod = ls.get(K.codigo);
  const c = leerCodigo(cod);
  if (!c || c.pid !== S.pid) {
    try {
      const s = await getDoc(doc(db, 'secretos', S.pid));
      cod = `${S.pid}.${s.data().t}`;
      ls.set(K.codigo, cod);
    } catch { cod = null; }
  }
  if (!$('#c-enlace')) return;
  const url = cod ? BASE + '#c=' + cod : '';
  el.innerHTML = `<h2>Tu enlace personal</h2>
    <p class="nota">Guárdalo: sirve para entrar como tú desde otro celular o navegador. No se lo pases a nadie.</p>
    <div class="copiar"><input type="text" readonly value="${esc(url)}" aria-label="Tu enlace personal">
      <button class="boton peq verde" data-acc="copiar" data-txt="${esc(url)}">Copiar</button></div>
    <div class="fila" style="margin-top:12px">
      <a class="boton peq claro" href="${esc(whatsapp('Mi enlace del intercambio (no lo compartas): ' + url))}" target="_blank" rel="noopener">Enviármelo por WhatsApp</a>
      <button class="enlace" data-acc="salir">Salir en este celular</button>
    </div>`;
}

async function salir() {
  if (!confirm('¿Salir en este celular? Para volver a entrar necesitarás tu enlace personal.')) return;
  await olvidarme('Saliste. Vuelve cuando quieras con tu enlace.');
}

// ---------------------------------------------------------------- tarjeta duelo
function rivalNombre(D) {
  const i = D.jugadores.indexOf(S.pid);
  return D.nombres?.[1 - i] || 'tu rival';
}
function dueloPendiente(D) {
  return D && (D.estado === 'jugando' || (!D.aplicado && D.decision == null));
}

function pintarTarjetaDuelo() {
  const el = $('#c-duelo');
  if (!el) return;
  const d = S.pub?.duelos;
  const visible = S.pub?.fase === 'sorteado' && S.asig && d?.activos;
  el.classList.toggle('oculto', !visible);
  if (!visible) return;
  const max = d.max ?? 1;
  const restantes = Math.max(0, max - (S.asig.cambios || 0));
  let accion;
  if (dueloPendiente(S.duelo)) {
    accion = `<button class="boton oro ancho" data-acc="abrir-duelo">Volver a tu duelo contra ${esc(rivalNombre(S.duelo))}</button>`;
  } else if (restantes <= 0) {
    accion = `<p><b>Ya usaste ${max === 1 ? 'tu cambio' : 'todos tus cambios'}.</b> Te toca regalarle a ${esc(S.asig.nombre)}.</p>`;
  } else {
    accion = `<button class="boton oro ancho" data-acc="buscar-duelo">Quiero cambiar: ¡Duelo!</button>
      <p class="nota" style="color:#bfd8cc;margin:10px 0 0;text-align:center">Te ${restantes === 1 ? 'queda 1 cambio' : `quedan ${restantes} cambios`}.</p>`;
  }
  const texto = d.modo === 'siempre'
    ? 'Presiona «Duelo» y te emparejamos con otra persona que también quiera cambiar. Juegan al mejor de 3 y, al terminar, se intercambian las personas a las que les regalan.'
    : 'Presiona «Duelo» y te emparejamos con otra persona que también quiera cambiar. Juegan al mejor de 3: quien gane ve a quién le regala el otro y decide si se intercambian.';
  el.innerHTML = `<h2>¿No te convence a quién te tocó?</h2>
    <p>${texto}</p>
    <div class="trio">${icono('carbon')}${icono('papel')}${icono('tijeras')}</div>
    <ul class="reglas"><li>Carbón aplasta tijeras</li><li>Papel de regalo envuelve carbón</li><li>Tijeras cortan papel de regalo</li></ul>
    ${accion}`;
}

// ------------------------------------------------------------------- buscar rival
let tLatido = null, tBuscar = null;

async function empezarDuelo() {
  if (!S.yo || !S.asig) return;
  S.dueloAbierto = true;
  S.incompatibles.clear();
  try {
    await setDoc(doc(db, 'cola', S.pid), { nombre: S.yo.nombre, esperando: true, duelo: null, t: serverTimestamp() });
  } catch (e) {
    S.dueloAbierto = false;
    pintarDuelo();
    return fallo(e, 'No se pudo entrar en la sala de duelos');
  }
  pintarDuelo();
  pararBusqueda();
  tLatido = setInterval(() => updateDoc(doc(db, 'cola', S.pid), { t: serverTimestamp() }).catch(() => {}), 20000);
  tBuscar = setInterval(intentarEmparejar, 3000);
  intentarEmparejar();
}

function pararBusqueda() {
  clearInterval(tLatido);
  clearInterval(tBuscar);
  tLatido = tBuscar = null;
}

async function cancelarBusqueda() {
  pararBusqueda();
  S.dueloAbierto = false;
  pintarDuelo();
  try { await updateDoc(doc(db, 'cola', S.pid), { esperando: false, t: serverTimestamp() }); } catch { /* da igual */ }
}

async function intentarEmparejar() {
  if (S.buscando || !S.cola?.esperando || S.cola?.duelo) return;
  S.buscando = true;
  try {
    const q = await getDocs(query(collection(db, 'cola'), where('esperando', '==', true)));
    const ahora = Date.now();
    const candidatos = q.docs
      .filter(d => d.id !== S.pid && d.id !== S.asig?.regalaA)
      .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
      .filter(c => !c.duelo && ahora - ms(c.t) < 110000 && !((S.incompatibles.get(c.id) || 0) > ahora))
      .sort((a, b) => ms(a.t) - ms(b.t));
    for (const c of candidatos) {
      try { await crearDuelo(c); return; } catch (e) {
        if (e.message === 'yo-ocupado') return;
        // Las reglas rechazan parejas que no pueden intercambiarse (p. ej. si uno regala al otro).
        S.incompatibles.set(c.id, ahora + (e.code === 'permission-denied' ? 60000 : 4000));
      }
    }
  } catch (e) { console.warn('emparejar', e); }
  finally { S.buscando = false; }
}

function crearDuelo(c) {
  return runTransaction(db, async tx => {
    const mioRef = doc(db, 'cola', S.pid);
    const suyoRef = doc(db, 'cola', c.id);
    const mio = await tx.get(mioRef);
    const suyo = await tx.get(suyoRef);
    if (!mio.exists() || !mio.data().esperando || mio.data().duelo) throw new Error('yo-ocupado');
    if (!suyo.exists() || !suyo.data().esperando || suyo.data().duelo) throw new Error('otro-ocupado');
    const ref = doc(collection(db, 'duelos'));
    tx.set(ref, {
      jugadores: [c.id, S.pid], nombres: [suyo.data().nombre, mio.data().nombre],
      ronda: 1, puntos: [0, 0], listos: [], historial: [], estado: 'jugando',
      ganador: null, decision: null, aplicado: false, modo: S.pub.duelos.modo, motivo: null, act: serverTimestamp()
    });
    tx.update(mioRef, { esperando: false, duelo: ref.id });
    tx.update(suyoRef, { esperando: false, duelo: ref.id });
  });
}

// ---------------------------------------------------------------------- el duelo
function alCambiarDuelo(id, x) {
  if (id !== S.dueloId || !x.exists()) return;
  const primera = !S.duelo;
  const D = x.data({ serverTimestamps: 'estimate' });
  S.duelo = D;
  if (S.histVisto == null) S.histVisto = D.historial.length;
  if (primera) {
    const meToca = D.estado === 'terminado' && !D.aplicado && D.decision == null && (D.modo === 'siempre' || D.ganador === S.pid);
    if (D.estado === 'jugando' || meToca) S.dueloAbierto = true;
  }
  if (D.estado === 'jugando' && D.listos.includes(S.pid) && S.miEleccion?.r !== D.ronda) recuperarEleccion(id, D.ronda);
  if (D.estado === 'jugando' && D.listos.length === 2) resolver(id, D);
  if (D.historial.length > S.histVisto && !S.animando) animarRonda();
  if (D.estado === 'terminado' && !D.aplicado && D.decision == null) prepararFinal();
  pintarDuelo();
  pintarTarjetaDuelo();
}

async function recuperarEleccion(id, r) {
  try {
    const s = await getDoc(doc(db, 'duelos', id, 'jugadas', `${r}_${S.pid}`));
    if (s.exists() && id === S.dueloId) { S.miEleccion = { r, e: s.data().e }; pintarDuelo(); }
  } catch { /* no pasa nada */ }
}

async function elegir(e) {
  const D = S.duelo, id = S.dueloId;
  if (!D || D.estado !== 'jugando' || D.listos.includes(S.pid) || S.animando || S.miEleccion?.r === D.ronda) return;
  S.miEleccion = { r: D.ronda, e };
  pintarDuelo();
  try {
    const b = writeBatch(db);
    b.set(doc(db, 'duelos', id, 'jugadas', `${D.ronda}_${S.pid}`), { e });
    b.update(doc(db, 'duelos', id), { listos: arrayUnion(S.pid), act: serverTimestamp() });
    await b.commit();
  } catch (err) {
    S.miEleccion = null;
    pintarDuelo();
    fallo(err, 'No se pudo enviar tu jugada');
  }
}

async function resolver(id, D) {
  const r = D.ronda, clave = id + ':' + r;
  if (S.resolviendo[clave]) return;
  S.resolviendo[clave] = true;
  // Los dos celulares pueden anotar la ronda; el segundo jugador espera un momento
  // para que normalmente lo haga solo uno.
  if (D.jugadores.indexOf(S.pid) === 1) {
    await esperar(900);
    if (S.dueloId !== id || S.duelo?.estado !== 'jugando' || S.duelo.ronda !== r) return;
  }
  try {
    const [a, b] = D.jugadores;
    const [ja, jb] = await Promise.all([
      getDoc(doc(db, 'duelos', id, 'jugadas', `${r}_${a}`)),
      getDoc(doc(db, 'duelos', id, 'jugadas', `${r}_${b}`))
    ]);
    const ea = ja.data().e, eb = jb.data().e;
    await runTransaction(db, async tx => {
      const ref = doc(db, 'duelos', id);
      const V = (await tx.get(ref)).data();
      if (V.estado !== 'jugando' || V.ronda !== r || V.listos.length !== 2) return;
      const g = resultadoRonda(ea, eb);
      const puntos = [...V.puntos];
      if (g >= 0) puntos[g]++;
      const fin = puntos.findIndex(p => p >= PUNTOS_PARA_GANAR);
      tx.update(ref, {
        ronda: r + 1, puntos, listos: [], historial: [...V.historial, { r, a: ea, b: eb, g }],
        estado: fin >= 0 ? 'terminado' : 'jugando', ganador: fin >= 0 ? V.jugadores[fin] : null, act: serverTimestamp()
      });
    });
  } catch (e) {
    console.warn('resolver', e);
    S.resolviendo[clave] = false;
    setTimeout(() => {
      if (S.dueloId === id && S.duelo?.estado === 'jugando' && S.duelo.ronda === r && S.duelo.listos.length === 2) resolver(id, S.duelo);
    }, 1500);
  }
}

function animarRonda() {
  S.animando = true;
  S.fase = 'agitar';
  pintarDuelo();
  setTimeout(() => {
    S.fase = 'revelar';
    pintarDuelo();
    setTimeout(() => {
      S.histVisto++;
      S.animando = false;
      S.fase = null;
      if (S.duelo && S.duelo.historial.length > S.histVisto) animarRonda();
      else { pintarDuelo(); if (S.duelo?.estado === 'terminado') prepararFinal(); }
    }, sinMovimiento ? 1200 : 1900);
  }, sinMovimiento ? 100 : 1100);
}

async function prepararFinal() {
  const D = S.duelo, id = S.dueloId;
  if (!D || D.estado !== 'terminado' || D.aplicado || D.decision != null) return;
  if (D.modo === 'siempre') { if (!S.aplicando && !S.animando) aplicarCambio(); return; }
  if (D.ganador === S.pid && !S.propuesta && !S.cargandoProp) {
    S.cargandoProp = true;
    try {
      const otro = D.jugadores.find(p => p !== S.pid);
      const s = await getDoc(doc(db, 'asignaciones', otro));
      if (id === S.dueloId) S.propuesta = s.data();
    } catch (e) { console.warn('propuesta', e); }
    S.cargandoProp = false;
    pintarDuelo();
  }
}

async function aplicarCambio() {
  const D = S.duelo, id = S.dueloId;
  if (!D || S.aplicando || D.aplicado) return;
  S.aplicando = true;
  pintarDuelo();
  if (D.modo === 'siempre' && D.ganador !== S.pid) {
    // En modo "siempre" lo hace el ganador; el otro solo entra si el ganador no está.
    await esperar(2500);
    if (id !== S.dueloId || S.duelo?.aplicado) { S.aplicando = false; return pintarDuelo(); }
  }
  try {
    const otro = D.jugadores.find(p => p !== S.pid);
    const [m, o] = await Promise.all([getDoc(doc(db, 'asignaciones', S.pid)), getDoc(doc(db, 'asignaciones', otro))]);
    const mia = m.data(), suya = o.data();
    const b = writeBatch(db);
    b.update(doc(db, 'asignaciones', S.pid), { regalaA: suya.regalaA, nombre: suya.nombre, cambios: (mia.cambios || 0) + 1, duelo: id });
    b.update(doc(db, 'asignaciones', otro), { regalaA: mia.regalaA, nombre: mia.nombre, cambios: (suya.cambios || 0) + 1, duelo: id });
    b.update(doc(db, 'duelos', id), { decision: 'cambio', aplicado: true, act: serverTimestamp() });
    await b.commit();
  } catch (e) {
    S.aplicando = false;
    if (S.duelo?.aplicado || id !== S.dueloId) return;
    if (S.duelo?.modo === 'siempre') {
      // Puede que el rival lo esté haciendo a la vez: reintenta en un momento.
      setTimeout(() => { if (S.dueloId === id && S.duelo && !S.duelo.aplicado) aplicarCambio(); }, 1500 + Math.random() * 2000);
    } else fallo(e, 'No se pudo hacer el intercambio');
  }
  pintarDuelo();
}

async function actualizarDuelo(datos, msg) {
  try { await updateDoc(doc(db, 'duelos', S.dueloId), { ...datos, act: serverTimestamp() }); }
  catch (e) { fallo(e, msg); }
}
function rendirse() {
  if (!S.duelo || !confirm('¿Seguro que te rindes? Tu rival gana el duelo.')) return;
  actualizarDuelo({ estado: 'terminado', ganador: S.duelo.jugadores.find(p => p !== S.pid), motivo: 'rendicion' }, 'No se pudo');
}
function reclamar() {
  actualizarDuelo({ estado: 'terminado', ganador: S.pid, motivo: 'ausencia' }, 'Todavía no: espera unos segundos más');
}
function quedarse() { actualizarDuelo({ decision: 'quedarse' }, 'No se pudo guardar tu decisión'); }
function liberar() { actualizarDuelo({ decision: 'quedarse' }, 'Todavía no: espera un poco más'); }

function cerrarDuelo() {
  S.dueloAbierto = false;
  pintarDuelo();
  refrescar();
}

// Repinta cada pocos segundos las pantallas que dependen del tiempo.
function tic() {
  const D = S.duelo;
  if (!S.dueloAbierto || !D || S.animando) return;
  const otro = D.jugadores.find(p => p !== S.pid);
  if ((D.estado === 'jugando' && D.listos.includes(S.pid) && !D.listos.includes(otro))
    || (D.estado === 'terminado' && D.decision == null && !D.aplicado)) pintarDuelo();
}

// -------------------------------------------------------------- vistas del duelo
function pintarDuelo() {
  if (!S.dueloAbierto || S.modo !== 'part') {
    if (!capa.hidden) { capa.hidden = true; document.body.style.overflow = ''; }
    return;
  }
  capa.hidden = false;
  document.body.style.overflow = 'hidden';
  let html;
  if (S.duelo && (S.duelo.estado === 'jugando' || S.animando)) html = vistaJuego();
  else if (S.duelo && !S.cola?.esperando) html = vistaFinal();
  else html = vistaBuscando();
  capa.innerHTML = html;
}

function vistaBuscando() {
  return `<div class="barra-sup"><span class="ronda">Sala de duelos</span>
      <button class="enlace" data-acc="cancelar">Cancelar</button></div>
    <div class="centro">
      <div class="radar">${icono('tijeras')}</div>
      <h2>Buscando rival…</h2>
      <p>Te emparejaremos con otra persona que también quiera cambiar. Deja esta pantalla abierta.</p>
      <p style="font-size:15px">Si no aparece nadie, avisa en el grupo para que alguien pulse «Duelo» a la vez que tú.</p>
    </div>`;
}

function pips(n) {
  return `<span class="pips" aria-label="${n} de ${PUNTOS_PARA_GANAR}">${Array.from({ length: PUNTOS_PARA_GANAR }, (_, i) => `<i class="${i < n ? 'lleno' : ''}"></i>`).join('')}</span>`;
}

function porque(x, y) {
  if (gana(x, y)) {
    return { carbon: 'El carbón aplasta las tijeras', papel: 'El papel de regalo envuelve el carbón', tijeras: 'Las tijeras cortan el papel de regalo' }[x];
  }
  return '';
}

function marcadorHTML(D, puntos) {
  const yo = D.jugadores.indexOf(S.pid), el = 1 - yo;
  return `<div class="marcador">
      <div class="jug"><span class="inicial">${inicial(D.nombres[yo])}</span><span class="nombre">Tú</span>${pips(puntos[yo])}</div>
      <span class="vs">vs</span>
      <div class="jug rival"><span class="inicial">${inicial(D.nombres[el])}</span><span class="nombre">${esc(D.nombres[el])}</span>${pips(puntos[el])}</div>
    </div>`;
}

function vistaJuego() {
  const D = S.duelo;
  const yo = D.jugadores.indexOf(S.pid), el = 1 - yo;
  const rival = esc(D.nombres[el]);
  let puntos = D.puntos, ronda = D.ronda, arena, grito = '', nota = '', bloqueado = false;

  if (S.animando) {
    // Mientras se anima, enseña el marcador de antes de esta ronda.
    const h = D.historial[S.histVisto];
    puntos = D.historial.slice(0, S.histVisto).reduce((p, x) => { if (x.g >= 0) p[x.g]++; return p; }, [0, 0]);
    ronda = h.r;
    bloqueado = true;
    if (S.fase === 'agitar') {
      arena = `<div class="arena agitar">${icono('carbon')}<span class="medio">vs</span>${icono('carbon', 'rival-svg')}</div>`;
      grito = '¡Carbón… papel… tijeras!';
    } else {
      const mia = yo === 0 ? h.a : h.b, suya = yo === 0 ? h.b : h.a;
      const res = h.g === -1 ? 'empate' : (h.g === yo ? 'gano' : 'pierdo');
      if (res !== 'empate') puntos[h.g]++;
      arena = `<div class="arena">${icono(mia, res === 'gano' ? 'gana' : res === 'pierdo' ? 'pierde' : '')}<span class="medio">vs</span>${icono(suya, 'rival-svg ' + (res === 'pierdo' ? 'gana' : res === 'gano' ? 'pierde' : ''))}</div>`;
      grito = res === 'empate' ? '¡Empate!' : res === 'gano' ? '¡Ganas la ronda!' : 'Pierdes la ronda';
      nota = res === 'empate'
        ? `Los dos eligieron ${NOMBRE_OPCION[mia].toLowerCase()}. Se repite.`
        : (res === 'gano' ? porque(mia, suya) : porque(suya, mia)) + '.';
    }
  } else {
    const elegida = S.miEleccion?.r === D.ronda ? S.miEleccion.e : null;
    const yaListo = D.listos.includes(S.pid) || elegida;
    if (yaListo) {
      bloqueado = true;
      arena = `<div class="arena">${elegida ? icono(elegida) : '<span></span>'}<span class="medio">vs</span><span class="medio" style="font-size:54px">?</span></div>`;
      const ausente = D.listos.includes(S.pid) && !D.listos.includes(D.jugadores[el]) && Date.now() - ms(D.act) > 42000;
      nota = `<span class="esperando-rival"><span class="girando" aria-hidden="true"></span> Esperando a ${rival}…</span>`
        + (ausente ? `<br><br><button class="boton oro" data-acc="reclamar">${rival} no responde: reclamar victoria</button>` : '');
    } else {
      arena = `<div class="arena">${icono('regalo')}<span class="medio">vs</span>${icono('regalo', 'rival-svg')}</div>`;
      grito = 'Elige tu jugada';
      nota = D.listos.length ? `${rival} ya ha elegido. ¡Te toca!` : 'Ninguno ve lo que elige el otro hasta el final de la ronda.';
    }
  }
  const elegida = S.miEleccion?.r === ronda ? S.miEleccion.e : null;
  return `<div class="barra-sup">
      <button class="enlace" data-acc="rendirse">Rendirse</button>
      <span class="ronda">Ronda ${ronda}</span>
      <button class="enlace" data-acc="cerrar">Ocultar</button>
    </div>
    <div class="centro">
      ${marcadorHTML(D, puntos)}
      ${arena}
      <div class="grito" aria-live="polite">${grito}</div>
      <p>${nota}</p>
      <div class="opciones">
        ${['carbon', 'papel', 'tijeras'].map(e => `<button class="opcion ${elegida === e ? 'elegida' : ''}" data-acc="elegir" data-e="${e}" ${bloqueado ? 'disabled' : ''}>
          ${icono(e)}<span>${NOMBRE_OPCION[e]}</span></button>`).join('')}
      </div>
      <p style="font-size:14px">Gana quien llegue antes a ${PUNTOS_PARA_GANAR} rondas.</p>
    </div>`;
}

function vistaFinal() {
  const D = S.duelo;
  const gane = D.ganador === S.pid;
  const rival = esc(rivalNombre(D));
  const actual = esc(S.asig?.nombre || '');
  let motivo = '';
  if (D.motivo === 'rendicion') motivo = gane ? `${rival} se rindió.` : 'Te rendiste.';
  if (D.motivo === 'ausencia') motivo = gane ? `${rival} no respondió a tiempo.` : 'Tardaste demasiado en elegir.';
  let titulo, cuerpo = '', botones = '<button class="boton claro" data-acc="cerrar">Volver a mi página</button>';

  if (D.modo === 'siempre') {
    if (!D.aplicado) {
      titulo = gane ? '¡Ganaste!' : `Ganó ${rival}`;
      cuerpo = '<p class="esperando-rival"><span class="girando" aria-hidden="true"></span> Haciendo el intercambio…</p>';
      botones = '';
    } else {
      titulo = '¡Intercambio hecho!';
      cuerpo = `<p>Ahora le regalas a <b>${actual}</b>. ${gane ? 'Y encima ganaste el duelo.' : `El duelo lo ganó ${rival}.`}</p>`;
    }
  } else if (gane) {
    if (D.decision == null && !D.aplicado) {
      titulo = '¡Ganaste!';
      if (S.propuesta) {
        const nuevo = esc(S.propuesta.nombre);
        cuerpo = `<p>Tú decides: ¿se intercambian las personas a las que les regalan?</p>
          <div class="cambio-vs">
            <div class="ahora"><small>Ahora le regalas a</small><b>${actual}</b></div>
            <span class="vs" aria-hidden="true">→</span>
            <div class="nuevo"><small>Si se cambian, le regalarás a</small><b>${nuevo}</b></div>
          </div>`;
        botones = `<div class="decision">
          <button class="boton oro" data-acc="cambiar" ${S.aplicando ? 'disabled' : ''}>Cambiar: le regalaré a ${nuevo}</button>
          <button class="boton claro" data-acc="quedarse" ${S.aplicando ? 'disabled' : ''}>Me quedo con ${actual}</button></div>`;
      } else {
        cuerpo = '<p class="esperando-rival"><span class="girando" aria-hidden="true"></span> Mirando a quién le regala…</p>';
        botones = '';
      }
    } else if (D.decision === 'cambio') {
      titulo = '¡Cambio hecho!';
      cuerpo = `<p>Ahora le regalas a <b>${actual}</b>. Mira sus gustos en tu página.</p>`;
    } else {
      titulo = 'Te quedas como estabas';
      cuerpo = `<p>Le le sigues regalando a <b>${actual}</b>.</p>`;
    }
  } else {
    if (D.decision == null && !D.aplicado) {
      titulo = `Ganó ${rival}`;
      cuerpo = `<p class="esperando-rival"><span class="girando" aria-hidden="true"></span> ${rival} está decidiendo si se cambian…</p>`;
      botones = Date.now() - ms(D.act) > 185000
        ? `<button class="boton claro" data-acc="liberar">${rival} no decide: cerrar el duelo sin cambio</button>`
        : '';
    } else if (D.decision === 'cambio') {
      titulo = `${rival} decidió cambiar`;
      cuerpo = `<p>Ahora le regalas a <b>${actual}</b>. Mira sus gustos en tu página.</p>`;
    } else {
      titulo = 'Todo sigue igual';
      cuerpo = `<p>No hay cambio: le sigues regalando a <b>${actual}</b>.</p>`;
    }
  }
  return `<div class="barra-sup"><span class="ronda">Fin del duelo</span>
      <button class="enlace" data-acc="cerrar">Cerrar</button></div>
    <div class="centro">
      ${marcadorHTML(D, D.puntos)}
      <h2>${titulo}</h2>
      ${motivo ? `<p>${motivo}</p>` : ''}
      ${cuerpo}
      ${botones}
    </div>`;
}

// ------------------------------------------------------------------------ admin
let adminIniciado = false;
async function iniciarAdmin() {
  await pubListo;
  if (adminIniciado) return;
  adminIniciado = true;
  if (!S.pub) return;
  try { S.admin = (await getDoc(doc(db, 'admins', S.uid))).exists(); } catch { S.admin = false; }
  if (S.admin) suscribirAdmin();
}

function suscribirAdmin() {
  sub('parts', onSnapshot(collection(db, 'participantes'), s => {
    S.parts = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
      .sort((a, b) => ms(a.creado) - ms(b.creado));
    if (S.verCadena) cargarCadena();
    pintarAdmin();
  }, e => fallo(e)));
  sub('duelos-adm', onSnapshot(collection(db, 'duelos'), s => {
    S.duelos = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
      .sort((a, b) => ms(b.act) - ms(a.act));
    if (S.verCadena) cargarCadena();
    pintarAdmin();
  }, e => console.warn(e)));
}

function pintarAdmin() {
  if (S.modo !== 'admin') return;
  if (!S.pubListo) return;
  if (!S.pub) return pintarCrear();
  if (!S.admin) {
    return pintar('login', `<section class="tarjeta">
      <h2>Panel del organizador</h2>
      <p class="nota">Escribe la contraseña de administrador para ver quién se ha unido y hacer el sorteo.</p>
      <form id="f-login" class="fila">
        <input id="l-clave" type="password" autocomplete="current-password" placeholder="Contraseña" aria-label="Contraseña" required>
        <button class="boton">Entrar</button>
      </form></section>`);
  }
  if (pintar('admin', `
      <section class="tarjeta" id="a-resumen"></section>
      <section class="tarjeta" id="a-sorteo"></section>
      <section class="tarjeta" id="a-ajustes">${formAjustesHTML()}</section>
      <section class="tarjeta" id="a-duelos"></section>
      <section class="tarjeta"><h2>Este celular</h2>
        <p class="nota">Estás dentro como organizador. Si este celular no es tuyo, sal al terminar.</p>
        <button class="boton claro" data-acc="admin-salir">Salir del modo organizador</button></section>`)) {
    S.ajustesSucio = false;
  }
  pintarResumen();
  pintarSorteo();
  llenarAjustes();
  pintarDuelosAdmin();
}

function pintarCrear() {
  pintar('crear', `<section class="tarjeta">
    <h2>Prepara el intercambio</h2>
    <p>Crea la contraseña de administrador. Con ella podrás ver quién se ha unido, leer sus gustos y hacer el sorteo.</p>
    <form id="f-crear">
      <div class="campo"><label for="c-nombre">Nombre del intercambio</label>
        <input id="c-nombre" type="text" maxlength="60" value="Intercambio de Navidad ${new Date().getFullYear()}" required></div>
      <div class="dos">
        <div class="campo"><label for="c-fecha">Día de la entrega</label><input id="c-fecha" type="date" value="${new Date().getFullYear()}-12-18"></div>
        <div class="campo"><label for="c-presu">Presupuesto</label><input id="c-presu" type="text" maxlength="30" value="$300" placeholder="$300"></div>
      </div>
      <div class="campo"><label for="c-esperados">¿Cuántas personas son?</label>
        <input id="c-esperados" type="number" min="3" max="200" value="18" inputmode="numeric"></div>
      <div class="dos">
        <div class="campo"><label for="c-clave">Contraseña de administrador</label>
          <input id="c-clave" type="password" minlength="6" autocomplete="new-password" required></div>
        <div class="campo"><label for="c-clave2">Repite la contraseña</label>
          <input id="c-clave2" type="password" minlength="6" autocomplete="new-password" required></div>
      </div>
      <button class="boton">Crear el intercambio</button>
    </form></section>`);
}

async function crearEvento(form) {
  const clave = $('#c-clave').value;
  if (clave.length < 6) return toast('La contraseña debe tener al menos 6 caracteres', true);
  if (clave !== $('#c-clave2').value) return toast('Las contraseñas no coinciden', true);
  const boton = form.querySelector('button');
  boton.disabled = true;
  try {
    const h = await hashClave(clave);
    const b = writeBatch(db);
    b.set(doc(db, 'config', 'secreto'), { h });
    b.set(doc(db, 'admins', S.uid), { h });
    b.set(doc(db, 'config', 'publico'), {
      evento: { nombre: $('#c-nombre').value.trim() || 'Intercambio de Navidad', fecha: $('#c-fecha').value, presupuesto: $('#c-presu').value.trim() },
      esperados: Math.max(3, parseInt($('#c-esperados').value, 10) || 18),
      fase: 'inscripcion',
      duelos: { activos: true, modo: 'ganador', max: 1 }
    });
    await b.commit();
    S.admin = true;
    suscribirAdmin();
    toast('¡Intercambio creado! Ya puedes invitar a todos.');
  } catch (e) {
    boton.disabled = false;
    fallo(e, 'No se pudo crear. Puede que alguien lo haya creado ya.');
  }
}

async function entrarAdmin(form) {
  const boton = form.querySelector('button');
  boton.disabled = true;
  try {
    const h = await hashClave($('#l-clave').value);
    await setDoc(doc(db, 'admins', S.uid), { h });
    S.admin = true;
    suscribirAdmin();
    refrescar();
  } catch (e) {
    console.warn(e);
    toast('Contraseña incorrecta', true);
  }
  boton.disabled = false;
}

async function salirAdmin() {
  desub('parts'); desub('duelos-adm');
  try { await deleteDoc(doc(db, 'admins', S.uid)); } catch { /* da igual */ }
  S.admin = false; S.parts = []; S.duelos = []; S.cadena = null; S.verCadena = false;
  appEl.dataset.vista = '';
  toast('Saliste del modo organizador');
  refrescar();
}

function pintarResumen() {
  const el = $('#a-resumen');
  if (!el) return;
  const n = S.parts.length;
  const esperados = S.pub.esperados || n;
  const conGustos = S.parts.filter(p => Object.values(p.gustos || {}).some(v => String(v).trim())).length;
  const pct = Math.min(100, Math.round(n / Math.max(1, esperados) * 100));
  const abierto = S.pub.fase === 'inscripcion';
  el.innerHTML = `<h2>Quién se ha unido</h2>
    <div class="estad">
      <div><b>${n}</b><span>de ${esperados} se han unido</span></div>
      <div><b>${conGustos}</b><span>han escrito sus gustos</span></div>
    </div>
    <div class="barra" aria-hidden="true"><i style="width:${pct}%"></i></div>
    ${abierto ? `<h3>Enlace para invitar</h3>
      <p class="nota">Compártelo en su grupo. Cada uno se inscribe con su nombre desde su celular.</p>
      <div class="copiar"><input type="text" readonly value="${esc(BASE)}" aria-label="Enlace para invitar">
        <button class="boton peq verde" data-acc="copiar" data-txt="${esc(BASE)}">Copiar</button></div>
      <p style="margin:10px 0 0"><a class="boton peq claro" target="_blank" rel="noopener"
        href="${esc(whatsapp(`¡Inscríbete al intercambio de Navidad! Entra aquí, pon tu nombre y lo que te gusta: ${BASE}`))}">Compartir por WhatsApp</a></p>` : ''}
    <h3>Lista</h3>
    ${n ? `<ul class="lista">${S.parts.map(personaHTML).join('')}</ul>` : '<p class="nota">Todavía no se ha unido nadie.</p>'}`;
  el.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => {
    if (d.open) S.abiertos.add(d.dataset.pid); else S.abiertos.delete(d.dataset.pid);
  }));
}

function personaHTML(p) {
  const tiene = Object.values(p.gustos || {}).some(v => String(v).trim());
  const cuando = p.creado ? p.creado.toDate().toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  const quitar = S.pub.fase === 'inscripcion'
    ? `<button class="boton peq claro" data-acc="quitar" data-pid="${esc(p.id)}">Quitar de la lista</button>` : '';
  return `<li><details class="persona" data-pid="${esc(p.id)}" ${S.abiertos.has(p.id) ? 'open' : ''}>
    <summary><span class="inicial">${inicial(p.nombre)}</span><span class="nom">${esc(p.nombre)}</span>
      <span class="marca-gustos ${tiene ? 'si' : 'no'}">${tiene ? 'Con gustos' : 'Sin gustos'}</span></summary>
    <div class="detalle">
      ${gustosHTML(p.gustos)}
      <p class="nota" style="margin:0">Se unió el ${esc(cuando)}</p>
      <div class="acciones">
        <button class="boton peq verde" data-acc="copiar-de" data-pid="${esc(p.id)}">Copiar su enlace personal</button>
        ${quitar}
      </div>
    </div></details></li>`;
}

function pintarSorteo() {
  const el = $('#a-sorteo');
  if (!el) return;
  const n = S.parts.length;
  if (S.pub.fase === 'inscripcion') {
    el.innerHTML = `<h2>Sorteo</h2>
      <p>Cuando estén todos, haz el sorteo. Cada uno verá a quién le regala en su página y ya no se podrá unir nadie más.</p>
      <button class="boton" data-acc="sorteo" ${n < 3 ? 'disabled' : ''}>Hacer el sorteo con ${n} ${n === 1 ? 'persona' : 'personas'}</button>
      ${n < 3 ? '<p class="nota" style="margin:10px 0 0">Hacen falta al menos 3 personas.</p>' : ''}`;
    return;
  }
  const nom = Object.fromEntries(S.parts.map(p => [p.id, p.nombre]));
  let cadena = '';
  if (S.verCadena) {
    cadena = !S.cadena ? '<p class="nota">Cargando…</p>' : `<ul class="cadena">${S.parts.map(p => {
      const a = S.cadena[p.id];
      if (!a) return `<li><b>${esc(p.nombre)}</b><span class="flecha">→</span><em>sin asignar</em></li>`;
      return `<li><b>${esc(p.nombre)}</b><span class="flecha">→</span><span>${esc(nom[a.regalaA] || a.nombre)}</span>${a.cambios ? `<small>${a.cambios} cambio${a.cambios > 1 ? 's' : ''}</small>` : ''}</li>`;
    }).join('')}</ul>`;
  }
  el.innerHTML = `<h2>Sorteo hecho</h2>
    <p>Cada uno ya puede ver a quién le regala en su página.</p>
    <button class="boton peq ${S.verCadena ? 'claro' : 'verde'}" data-acc="ver-cadena">${S.verCadena ? 'Ocultar quién regala a quién' : 'Ver quién regala a quién'}</button>
    ${S.verCadena ? '' : '<p class="nota" style="margin:8px 0 0">Ojo: si tú también participas, verás tu propia sorpresa.</p>'}
    ${cadena}
    <h3>Volver a empezar</h3>
    <p class="nota">Borra las asignaciones y los cambios de los duelos y vuelve a abrir las inscripciones. Después tendrás que sortear de nuevo.</p>
    <button class="boton peq claro peligro" data-acc="deshacer">Deshacer el sorteo</button>`;
}

async function cargarCadena() {
  try {
    const s = await getDocs(collection(db, 'asignaciones'));
    S.cadena = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
  } catch (e) { fallo(e); }
  pintarSorteo();
}

async function hacerSorteo() {
  const ids = S.parts.map(p => p.id);
  if (ids.length < 3) return toast('Hacen falta al menos 3 personas', true);
  if (!confirm(`¿Hacer el sorteo con ${ids.length} personas? Después ya no se podrá unir nadie más.`)) return;
  const m = sortear(ids);
  const nom = Object.fromEntries(S.parts.map(p => [p.id, p.nombre]));
  try {
    const b = writeBatch(db);
    ids.forEach(id => b.set(doc(db, 'asignaciones', id), { regalaA: m[id], nombre: nom[m[id]], cambios: 0, duelo: null }));
    b.update(doc(db, 'config', 'publico'), { fase: 'sorteado' });
    await b.commit();
    const ahora = await getDocs(collection(db, 'participantes'));
    if (ahora.size !== ids.length) toast('Alguien se unió justo mientras sorteabas: deshaz el sorteo y repítelo', true);
    else toast('¡Sorteo hecho! Ya pueden mirar a quién le regalan.');
  } catch (e) { fallo(e, 'No se pudo hacer el sorteo'); }
}

async function deshacerSorteo() {
  if (!confirm('¿Deshacer el sorteo? Se borrarán las asignaciones y los cambios de los duelos, y se reabrirán las inscripciones.')) return;
  try {
    const [as, co] = await Promise.all([getDocs(collection(db, 'asignaciones')), getDocs(collection(db, 'cola'))]);
    const b = writeBatch(db);
    as.forEach(d => b.delete(d.ref));
    co.forEach(d => b.delete(d.ref));
    b.update(doc(db, 'config', 'publico'), { fase: 'inscripcion' });
    await b.commit();
    S.verCadena = false; S.cadena = null;
    toast('Sorteo deshecho. Las inscripciones vuelven a estar abiertas.');
  } catch (e) { fallo(e, 'No se pudo deshacer'); }
}

async function quitarParticipante(pid) {
  const p = S.parts.find(x => x.id === pid);
  if (!p || !confirm(`¿Quitar a ${p.nombre} de la lista?`)) return;
  try {
    const b = writeBatch(db);
    b.delete(doc(db, 'participantes', pid));
    b.delete(doc(db, 'secretos', pid));
    await b.commit();
    toast(`${p.nombre} ya no está en la lista`);
  } catch (e) { fallo(e, 'No se pudo quitar'); }
}

async function copiarEnlaceDe(pid) {
  try {
    const s = await getDoc(doc(db, 'secretos', pid));
    await copiar(BASE + '#c=' + pid + '.' + s.data().t);
  } catch (e) { fallo(e, 'No se pudo obtener su enlace'); }
}

function formAjustesHTML() {
  return `<h2>Ajustes</h2>
    <form id="f-ajustes">
      <div class="campo"><label for="j-nombre">Nombre del intercambio</label><input id="j-nombre" type="text" maxlength="60" required></div>
      <div class="dos">
        <div class="campo"><label for="j-fecha">Día de la entrega</label><input id="j-fecha" type="date"></div>
        <div class="campo"><label for="j-presu">Presupuesto</label><input id="j-presu" type="text" maxlength="30"></div>
      </div>
      <div class="campo"><label for="j-esperados">¿Cuántas personas son?</label><input id="j-esperados" type="number" min="3" max="200" inputmode="numeric"></div>
      <h3>Duelos</h3>
      <label class="casilla"><input id="j-activos" type="checkbox"> Permitir duelos para cambiar de persona</label>
      <div class="campo"><label for="j-modo">¿Qué pasa al terminar el duelo?</label>
        <select id="j-modo">
          <option value="ganador">Quien gana decide si se cambian</option>
          <option value="siempre">Siempre se cambian (el duelo es por diversión)</option>
        </select></div>
      <div class="campo"><label for="j-max">Cambios máximos por persona</label><input id="j-max" type="number" min="0" max="5" inputmode="numeric"></div>
      <div class="fila"><button class="boton">Guardar ajustes</button><span class="guardado" id="j-estado" role="status"></span></div>
    </form>`;
}

function llenarAjustes() {
  if (!$('#f-ajustes') || S.ajustesSucio) return;
  const p = S.pub, ev = p.evento || {}, d = p.duelos || {};
  $('#j-nombre').value = ev.nombre || '';
  $('#j-fecha').value = ev.fecha || '';
  $('#j-presu').value = ev.presupuesto || '';
  $('#j-esperados').value = p.esperados || '';
  $('#j-activos').checked = !!d.activos;
  $('#j-modo').value = d.modo || 'ganador';
  $('#j-max').value = d.max ?? 1;
}

async function guardarAjustes(form) {
  const boton = form.querySelector('button');
  boton.disabled = true;
  try {
    await updateDoc(doc(db, 'config', 'publico'), {
      evento: { nombre: $('#j-nombre').value.trim() || 'Intercambio de Navidad', fecha: $('#j-fecha').value, presupuesto: $('#j-presu').value.trim() },
      esperados: Math.max(3, parseInt($('#j-esperados').value, 10) || 18),
      duelos: {
        activos: $('#j-activos').checked,
        modo: $('#j-modo').value === 'siempre' ? 'siempre' : 'ganador',
        max: Math.min(5, Math.max(0, parseInt($('#j-max').value, 10) || 0))
      }
    });
    S.ajustesSucio = false;
    $('#j-estado').textContent = 'Guardado ✓';
    toast('Ajustes guardados');
  } catch (e) { fallo(e, 'No se pudieron guardar los ajustes'); }
  boton.disabled = false;
}

function pintarDuelosAdmin() {
  const el = $('#a-duelos');
  if (!el) return;
  const filas = S.duelos.slice(0, 40).map(d => {
    const [a, b] = d.nombres || ['?', '?'];
    const g = d.ganador ? d.nombres[d.jugadores.indexOf(d.ganador)] : null;
    let estado = 'jugando';
    if (d.estado === 'terminado') {
      estado = `ganó ${g}` + (d.motivo === 'rendicion' ? ' (rendición)' : d.motivo === 'ausencia' ? ' (el otro no respondió)' : '');
      estado += d.decision === 'cambio' ? ' · se cambiaron' : d.decision === 'quedarse' ? ' · sin cambio' : ' · decidiendo';
    }
    return `<div class="duelo-lin"><span><b>${esc(a)}</b> ${d.puntos?.[0] ?? 0}–${d.puntos?.[1] ?? 0} <b>${esc(b)}</b></span><span>${esc(estado)}</span></div>`;
  });
  el.innerHTML = `<h2>Duelos</h2>${filas.length ? filas.join('') : '<p class="nota">Todavía no ha habido duelos.</p>'}`;
}

// ---------------------------------------------------------------------- eventos
const ACCIONES = {
  copiar: b => copiar(b.dataset.txt),
  salir,
  'abrir-regalo': abrirRegalo,
  'buscar-duelo': empezarDuelo,
  'abrir-duelo': () => { S.dueloAbierto = true; pintarDuelo(); },
  cancelar: cancelarBusqueda,
  cerrar: cerrarDuelo,
  elegir: b => elegir(b.dataset.e),
  rendirse,
  reclamar,
  cambiar: aplicarCambio,
  quedarse,
  liberar,
  sorteo: hacerSorteo,
  deshacer: deshacerSorteo,
  'ver-cadena': () => { S.verCadena = !S.verCadena; if (S.verCadena) { S.cadena = null; cargarCadena(); } pintarSorteo(); },
  quitar: b => quitarParticipante(b.dataset.pid),
  'copiar-de': b => copiarEnlaceDe(b.dataset.pid),
  'admin-salir': salirAdmin
};
const FORMULARIOS = {
  'f-unirse': unirse,
  'f-codigo': entrarConCodigo,
  'f-gustos': guardarGustos,
  'f-crear': crearEvento,
  'f-login': entrarAdmin,
  'f-ajustes': guardarAjustes
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-acc]');
  if (!b || b.disabled) return;
  const f = ACCIONES[b.dataset.acc];
  if (f) { e.preventDefault(); f(b); }
});
document.addEventListener('submit', e => {
  const f = FORMULARIOS[e.target.id];
  if (f) { e.preventDefault(); f(e.target); }
});
document.addEventListener('input', e => {
  if (e.target.closest('#f-gustos')) { S.gustosSucio = true; const s = $('#g-estado'); if (s) s.textContent = ''; }
  if (e.target.closest('#f-ajustes')) { S.ajustesSucio = true; const s = $('#j-estado'); if (s) s.textContent = ''; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.dueloAbierto && !S.cola?.esperando) cerrarDuelo();
});
