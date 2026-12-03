/* =========================================================
   Poké-Cámara Navideña
   Activa la cámara, busca códigos QR escondidos en la puerta
   y hace "aparecer" un Pokémon encima de cada uno.
   ========================================================= */
(function () {
  "use strict";

  const CFG = window.CONFIG;
  const LISTA = CFG.pokemon;
  const POR_ID = {};
  LISTA.forEach((p, i) => { p.numero = i + 1; POR_ID[p.id] = p; });

  const CLAVE = "pokecam-navidad-v1";
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const vibrar = (p) => {
    const ua = navigator.userActivation;
    if (ua && !ua.hasBeenActive) return; // el navegador solo deja vibrar después de un toque
    try { navigator.vibrate && navigator.vibrate(p); } catch (e) {}
  };

  /* ---------------- Progreso guardado ---------------- */
  const estado = (() => {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; }
  })();
  estado.atrapados = (estado.atrapados || []).filter((id) => POR_ID[id]);
  if (estado.sonido === undefined) estado.sonido = true;
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) {} };
  const atrapado = (id) => estado.atrapados.includes(id);
  const completo = () => estado.atrapados.length >= LISTA.length;

  /* ---------------- Sonidos (sintetizados, sin archivos) ---------------- */
  const Sonido = {
    ctx: null,
    iniciar() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    },
    nota(f, t, dur, tipo = "square", vol = 0.06) {
      if (!estado.sonido || !this.ctx) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      const t0 = c.currentTime + t;
      o.type = tipo;
      o.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(c.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    },
    barrido(f1, f2, dur, tipo = "square", vol = 0.05) {
      if (!estado.sonido || !this.ctx) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      const t0 = c.currentTime;
      o.type = tipo;
      o.frequency.setValueAtTime(f1, t0);
      o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(c.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    },
    aparece() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.nota(f, i * 0.07, 0.18)); },
    lanzar() { this.barrido(300, 1400, 0.45, "triangle", 0.08); },
    meneo() { this.nota(196, 0, 0.12, "square", 0.05); this.nota(147, 0.08, 0.1, "square", 0.04); },
    atrapado() {
      this.nota(1200, 0, 0.05, "square", 0.05);
      [784, 784, 784, 1047, 988, 1047, 1319].forEach((f, i) =>
        this.nota(f, 0.15 + i * 0.12, i === 6 ? 0.5 : 0.11, "square", 0.05));
    },
    yaAtrapado() { this.nota(880, 0, 0.1, "triangle", 0.06); this.nota(1175, 0.1, 0.2, "triangle", 0.06); },
    // "Jingle Bells" (dominio público, 1857)
    villancico() {
      const E = 659, F = 698, G = 784, C = 523, D = 587;
      const n = [[E,1],[E,1],[E,2],[E,1],[E,1],[E,2],[E,1],[G,1],[C,1.5],[D,.5],[E,4],
                 [F,1],[F,1],[F,1.5],[F,.5],[F,1],[E,1],[E,1],[E,.5],[E,.5],[E,1],[D,1],[D,1],[E,1],[D,2],[G,2]];
      let t = 0;
      n.forEach(([f, d]) => { this.nota(f, t, d * 0.2, "square", 0.05); this.nota(f / 2, t, d * 0.2, "triangle", 0.05); t += d * 0.22; });
    },
  };

  /* ---------------- Nieve y confeti ---------------- */
  const FX = (() => {
    const cv = $("#fx"), cx = cv.getContext("2d");
    let W = 0, H = 0, dpr = 1;
    const copos = [], confeti = [];
    const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let maxCopos = reducido ? 15 : 70;
    const colores = ["#FFC93C", "#D7263D", "#4FC3F7", "#5be37a", "#ffffff", "#ff8fab"];

    function medir() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function nuevoCopo(arriba) {
      return { x: Math.random() * W, y: arriba ? -10 : Math.random() * H, r: 1.5 + Math.random() * 3,
               v: 0.4 + Math.random() * 1.1, d: Math.random() * Math.PI * 2 };
    }
    function cuadro() {
      cx.clearRect(0, 0, W, H);
      while (copos.length < maxCopos) copos.push(nuevoCopo(false));
      if (copos.length > maxCopos) copos.length = maxCopos;
      cx.fillStyle = "rgba(255,255,255,.85)";
      for (const c of copos) {
        c.y += c.v; c.d += 0.02; c.x += Math.sin(c.d) * 0.5;
        if (c.y > H + 10) Object.assign(c, nuevoCopo(true));
        cx.beginPath(); cx.arc(c.x, c.y, c.r, 0, Math.PI * 2); cx.fill();
      }
      for (let i = confeti.length - 1; i >= 0; i--) {
        const p = confeti[i];
        p.vy += 0.25; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y > H + 20) { confeti.splice(i, 1); continue; }
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot);
        cx.fillStyle = p.c; cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        cx.restore();
      }
      requestAnimationFrame(cuadro);
    }
    addEventListener("resize", medir);
    medir();
    requestAnimationFrame(cuadro);
    return {
      confeti(x = W / 2, y = H / 3, n = 120) {
        if (reducido) n = 30;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
          confeti.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, rot: Math.random() * 6,
                         vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 6, h: 4 + Math.random() * 6,
                         c: colores[(Math.random() * colores.length) | 0] });
        }
      },
      poca(n) { maxCopos = reducido ? Math.min(n, 15) : n; },
    };
  })();

  /* ---------------- Utilidades de interfaz ---------------- */
  function dibujoDe(p) {
    if (p.imagen) {
      const img = document.createElement("img");
      img.src = p.imagen; img.alt = p.nombre;
      return img;
    }
    const s = document.createElement("span");
    s.className = "emoji"; s.textContent = p.emoji;
    return s;
  }
  const num = (n) => "N.º " + String(n).padStart(3, "0");

  function llenarTextos() {
    document.title = CFG.titulo;
    const textos = { titulo: CFG.titulo, salon: CFG.salon, total: LISTA.length, mensajeFinal: CFG.mensajeFinal };
    $$("[data-texto]").forEach((el) => { el.textContent = textos[el.dataset.texto]; });
  }

  function actualizarProgreso() {
    const t = estado.atrapados.length + "/" + LISTA.length;
    $$(".progreso").forEach((el) => (el.textContent = t));
    $("#relleno").style.width = (100 * estado.atrapados.length / LISTA.length) + "%";
    $("#btn-ir-medalla").classList.toggle("oculto", !completo());
  }

  function pintarPokedex() {
    const grid = $("#grid");
    grid.innerHTML = "";
    LISTA.forEach((p) => {
      const ok = atrapado(p.id);
      const b = document.createElement("button");
      b.className = "tarjeta" + (ok ? "" : " bloqueada");
      b.style.setProperty("--color", p.color);
      const n = document.createElement("span"); n.className = "num"; n.textContent = num(p.numero);
      const mini = document.createElement("div"); mini.className = "mini";
      const nombre = document.createElement("div"); nombre.className = "nombre";
      if (ok) {
        mini.appendChild(dibujoDe(p));
        if (p.imagen) mini.classList.add("con-imagen");
        nombre.textContent = p.nombre;
        b.addEventListener("click", () => abrirFicha(p, false));
      } else {
        mini.textContent = "?";
        nombre.textContent = "???";
        b.disabled = true;
      }
      b.append(n, mini, nombre);
      if (!ok && p.pista) {
        const pista = document.createElement("span"); pista.className = "pista"; pista.textContent = "Pista: " + p.pista;
        b.appendChild(pista);
      }
      grid.appendChild(b);
    });
    actualizarProgreso();
  }

  /* ---------------- Navegación entre pantallas ---------------- */
  let pantalla = "inicio", anterior = "inicio";
  function ir(id) {
    if (id === pantalla) return;
    if (pantalla === "camara" && id !== "camara") detenerCamara();
    anterior = pantalla;
    pantalla = id;
    $$(".pantalla").forEach((s) => s.classList.toggle("activa", s.id === id));
    document.body.classList.toggle("en-camara", id === "camara");
    FX.poca(id === "camara" ? 25 : 70);
    if (id === "pokedex") pintarPokedex();
    if (id === "medalla") prepararMedalla();
  }

  /* ---------------- Cámara y detección de QR ---------------- */
  const video = $("#video");
  const lienzo = document.createElement("canvas");
  const lctx = lienzo.getContext("2d", { willReadFrequently: true });
  let flujo = null, activo = false, ocupado = false, ultimoAnalisis = 0;
  let detectorNativo = null;
  let ultimaDeteccion = 0, ultimoMensaje = 0;

  async function prepararDetector() {
    if (!("BarcodeDetector" in window)) return;
    try {
      const formatos = await window.BarcodeDetector.getSupportedFormats();
      if (formatos.includes("qr_code")) detectorNativo = new window.BarcodeDetector({ formats: ["qr_code"] });
    } catch (e) { detectorNativo = null; }
  }

  function aviso(texto) {
    const a = $("#aviso-camara");
    a.innerHTML = texto;
    a.classList.remove("oculto");
  }

  async function iniciarCamara() {
    Sonido.iniciar();
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      ir("inicio");
      aviso("📵 Este navegador no deja usar la cámara aquí. Abre la página en <b>Chrome o Safari</b> " +
            "(desde el enlace https). También puedes escanear los adornos con la cámara normal de tu celular.");
      return;
    }
    const btn = $("#btn-camara");
    btn.textContent = "⏳ Encendiendo cámara…";
    try {
      flujo = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (e) {
      btn.textContent = "📷 Activar Poké-Cámara";
      ir("inicio");
      if (e && e.name === "NotAllowedError") {
        aviso("🔒 Necesitamos permiso para usar la cámara. Toca el ícono del candado o de “aA” en la barra " +
              "de direcciones, permite la <b>cámara</b> y vuelve a intentarlo.");
      } else if (e && e.name === "NotFoundError") {
        aviso("📵 No encontramos ninguna cámara en este dispositivo.");
      } else {
        aviso("😕 No se pudo encender la cámara. Cierra otras apps que la estén usando y vuelve a intentarlo.");
      }
      return;
    }
    btn.textContent = "📷 Activar Poké-Cámara";
    $("#aviso-camara").classList.add("oculto");
    video.srcObject = flujo;
    try { await video.play(); } catch (e) {}
    ir("camara");
    hud("Apunta a un adorno de la puerta 🎄");
    activo = true;
    ultimaDeteccion = performance.now();
    requestAnimationFrame(bucle);
  }

  function detenerCamara() {
    activo = false;
    if (flujo) flujo.getTracks().forEach((t) => t.stop());
    flujo = null;
    video.srcObject = null;
    if (encuentroActual && !capturando && !sinCamara) cerrarEncuentro();
    if (!encuentroActual) ocultarAR();
  }

  async function detectar() {
    if (video.readyState < 2 || !video.videoWidth) return null;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (detectorNativo) {
      const codigos = await detectorNativo.detect(video);
      const c = codigos.find((k) => idDesdeTexto(k.rawValue)) || codigos[0];
      return c ? { texto: c.rawValue, puntos: c.cornerPoints } : null;
    }
    // Plan B (iPhone y otros): jsQR sobre una versión reducida del video
    const esc = Math.min(1, 640 / Math.max(vw, vh));
    const w = Math.round(vw * esc), h = Math.round(vh * esc);
    if (lienzo.width !== w) lienzo.width = w;
    if (lienzo.height !== h) lienzo.height = h;
    lctx.drawImage(video, 0, 0, w, h);
    const datos = lctx.getImageData(0, 0, w, h);
    const r = window.jsQR(datos.data, w, h, { inversionAttempts: "dontInvert" });
    if (!r) return null;
    const L = r.location;
    const puntos = [L.topLeftCorner, L.topRightCorner, L.bottomRightCorner, L.bottomLeftCorner]
      .map((p) => ({ x: p.x / esc, y: p.y / esc }));
    return { texto: r.data, puntos };
  }

  // Lee el id del Pokémon desde el texto del QR: ".../?p=pikachu" o "pokecam:pikachu"
  function idDesdeTexto(t) {
    if (!t) return null;
    const m = String(t).match(/[?&]p=([a-z0-9_-]+)/i) || String(t).match(/^pokecam:([a-z0-9_-]+)$/i);
    const id = m && m[1].toLowerCase();
    return id && POR_ID[id] ? id : null;
  }

  // Convierte coordenadas del video a coordenadas de la pantalla (el video usa object-fit: cover)
  function aPantalla(puntos) {
    const r = video.getBoundingClientRect();
    const vw = video.videoWidth, vh = video.videoHeight;
    const s = Math.max(r.width / vw, r.height / vh);
    const ox = r.left + (r.width - vw * s) / 2, oy = r.top + (r.height - vh * s) / 2;
    const P = puntos.map((p) => ({ x: ox + p.x * s, y: oy + p.y * s }));
    const cx = P.reduce((a, p) => a + p.x, 0) / P.length;
    const cy = P.reduce((a, p) => a + p.y, 0) / P.length;
    let lado = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      lado += Math.hypot(a.x - b.x, a.y - b.y);
    }
    return { x: cx, y: cy, lado: lado / P.length };
  }

  function bucle(ts) {
    if (!activo) return;
    requestAnimationFrame(bucle);
    if (ocupado || capturando || ts - ultimoAnalisis < 90) return;
    ocupado = true;
    ultimoAnalisis = ts;
    detectar().then(procesar).catch(() => {}).finally(() => { ocupado = false; });
  }

  function procesar(res) {
    if (!activo || capturando || !$("#ficha").classList.contains("oculto")) return;
    const ahora = performance.now();
    const id = res && idDesdeTexto(res.texto);

    if (!id) {
      if (res && res.texto && ahora - ultimoMensaje > 2500) {
        ultimoMensaje = ahora;
        hud("¡Ese es el código de entrada! 😄 Ahora busca los adornos escondidos 👀");
      }
      if (ahora - ultimaDeteccion > 700) {
        $("#mira").classList.remove("encontrado");
        if (!encuentroActual) ocultarAR();
      }
      if (ahora - ultimaDeteccion > 9000 && ahora - ultimoMensaje > 9000) {
        ultimoMensaje = ahora;
        hud("Acércate a los adornos: cada Pokémon tiene un código escondido 👀");
      }
      return;
    }

    ultimaDeteccion = ahora;
    const p = POR_ID[id];
    const pos = aPantalla(res.puntos);
    $("#mira").classList.add("encontrado");

    if (encuentroActual && encuentroActual.id !== id) return; // terminando otro encuentro
    const tam = Math.max(110, Math.min(pos.lado * 1.5, Math.min(innerWidth, innerHeight) * 0.6));
    moverAR(pos.x, pos.y - tam * 0.15, tam);

    if (mostrando !== id) {
      mostrarPokemon(p);
      if (atrapado(id)) {
        Sonido.yaAtrapado();
        burbuja("¡Feliz Navidad! 🎄 Ya estoy en tu Pokédex");
        hud(p.nombre + " ya está en tu Pokédex ✅");
      } else {
        abrirEncuentro(p);
      }
    }
  }

  function hud(t) { $("#hud-texto").textContent = t; }

  /* ---------------- El Pokémon en "realidad aumentada" ---------------- */
  const ar = $("#ar"), sprite = $("#sprite"), cuerpo = $("#sprite-cuerpo");
  const arPos = { x: innerWidth / 2, y: innerHeight / 2, tam: 160 };
  const arMeta = { x: innerWidth / 2, y: innerHeight / 2, tam: 160 };
  let mostrando = null, arVisible = false;

  function moverAR(x, y, tam) {
    arMeta.x = x; arMeta.y = y; arMeta.tam = tam;
    if (!arVisible) { Object.assign(arPos, arMeta); }
  }
  (function suavizar() {
    // Movimiento suave entre una detección y otra
    arPos.x += (arMeta.x - arPos.x) * 0.3;
    arPos.y += (arMeta.y - arPos.y) * 0.3;
    arPos.tam += (arMeta.tam - arPos.tam) * 0.2;
    if (arVisible) {
      const m = 12, t = arPos.tam;
      const x = Math.max(m + t / 2, Math.min(innerWidth - m - t / 2, arPos.x));
      const y = Math.max(t * 0.9, Math.min(innerHeight - t * 0.6, arPos.y));
      ar.style.width = ar.style.height = t + "px";
      ar.style.setProperty("--tam", t + "px");
      ar.style.transform = `translate(${x - t / 2}px, ${y - t / 2}px)`;
      arPos.vx = x; arPos.vy = y;
    }
    requestAnimationFrame(suavizar);
  })();

  function mostrarPokemon(p) {
    mostrando = p.id;
    cuerpo.innerHTML = "";
    cuerpo.appendChild(dibujoDe(p));
    cuerpo.classList.toggle("con-imagen", !!p.imagen);
    ar.style.setProperty("--color", p.color);
    $("#burbuja").classList.add("oculto");
    ar.classList.remove("oculto");
    arVisible = true;
    sprite.getAnimations().forEach((a) => a.cancel());
    sprite.style.opacity = "";
    sprite.classList.remove("aparece");
    void sprite.offsetWidth;
    sprite.classList.add("aparece");
    vibrar(60);
  }

  function ocultarAR() {
    ar.classList.add("oculto");
    arVisible = false;
    mostrando = null;
  }

  function burbuja(t) {
    const b = $("#burbuja");
    b.textContent = t;
    b.classList.remove("oculto");
  }

  /* ---------------- Encuentro y captura ---------------- */
  let encuentroActual = null, capturando = false, sinCamara = false;

  function abrirEncuentro(p, desdeEnlace = false) {
    encuentroActual = p;
    sinCamara = desdeEnlace;
    Sonido.aparece();
    const t = $("#enc-texto");
    t.innerHTML = "";
    t.append("¡Un ", Object.assign(document.createElement("b"), { textContent: p.nombre }), " salvaje apareció!");
    $("#encuentro").classList.remove("oculto");
    document.body.classList.add("con-encuentro");
    $("#btn-huir").textContent = desdeEnlace ? "Ahora no" : "Seguir buscando";
    hud("¡Rápido, lanza la Pokébola! 🔴");
  }

  function cerrarEncuentro() {
    $("#encuentro").classList.add("oculto");
    document.body.classList.remove("con-encuentro");
    $("#fondo-encuentro").classList.add("oculto");
    encuentroActual = null;
    if (sinCamara || pantalla !== "camara") ocultarAR();
    sinCamara = false;
    hud("Apunta a un adorno de la puerta 🎄");
  }

  const T = (x, y, extra = "") => `translate(${x}px, ${y}px) translate(-50%, -50%) ${extra}`;

  async function lanzar() {
    const p = encuentroActual;
    if (!p || capturando) return;
    capturando = true;
    Sonido.iniciar();
    $("#encuentro").classList.add("oculto");
    $("#burbuja").classList.add("oculto");

    const tx = arPos.vx || innerWidth / 2, ty = arPos.vy || innerHeight / 2;
    const sx = innerWidth / 2, sy = innerHeight + 50;
    const bola = document.createElement("div");
    bola.className = "bola-lanzada";
    document.body.appendChild(bola);

    // 1) Lanzar la Pokébola en arco
    Sonido.lanzar();
    await bola.animate([
      { transform: T(sx, sy, "rotate(0deg) scale(1.5)") },
      { transform: T((sx + tx) / 2, Math.min(sy, ty) - 140, "rotate(400deg) scale(1.15)"), offset: 0.55 },
      { transform: T(tx, ty, "rotate(720deg) scale(1)") },
    ], { duration: 650, easing: "ease-out", fill: "forwards" }).finished;

    // 2) El Pokémon se convierte en luz y entra a la bola
    vibrar(40);
    await sprite.animate([
      { transform: "scale(1)", filter: "brightness(1)", opacity: 1 },
      { transform: "scale(1.15)", filter: "brightness(3)", opacity: 1, offset: 0.3 },
      { transform: "scale(0.05)", filter: "brightness(4)", opacity: 0 },
    ], { duration: 450, easing: "ease-in", fill: "forwards" }).finished;
    ar.classList.add("oculto");
    arVisible = false;

    // 3) La bola cae y se menea tres veces
    const by = Math.min(ty + 50, innerHeight - 140);
    await bola.animate([
      { transform: T(tx, ty, "rotate(720deg)") },
      { transform: T(tx, by, "rotate(720deg)"), offset: 0.6 },
      { transform: T(tx, by - 18, "rotate(720deg)"), offset: 0.8 },
      { transform: T(tx, by, "rotate(720deg)") },
    ], { duration: 500, easing: "ease-in", fill: "forwards" }).finished;
    for (let i = 0; i < 3; i++) {
      await espera(280);
      Sonido.meneo();
      vibrar(25);
      await bola.animate([
        { transform: T(tx, by, "rotate(0deg)") },
        { transform: T(tx, by, "rotate(-28deg)") },
        { transform: T(tx, by, "rotate(24deg)") },
        { transform: T(tx, by, "rotate(0deg)") },
      ], { duration: 420, easing: "ease-in-out", fill: "forwards" }).finished;
    }

    // 4) ¡Atrapado!
    await espera(200);
    bola.classList.add("cerrada");
    Sonido.atrapado();
    vibrar([60, 60, 120]);
    destellos(tx, by);
    FX.confeti(tx, by, 140);
    const nuevo = !atrapado(p.id);
    if (nuevo) { estado.atrapados.push(p.id); guardar(); }
    actualizarProgreso();
    mensajeGrande("¡Atrapado!");
    await espera(1300);
    bola.animate([{ opacity: 1 }, { opacity: 0, transform: T(tx, by, "scale(.3)") }], { duration: 250, fill: "forwards" })
      .finished.then(() => bola.remove());
    $("#mensaje-grande").classList.add("oculto");

    $("#fondo-encuentro").classList.add("oculto");
    document.body.classList.remove("con-encuentro");
    encuentroActual = null;
    mostrando = p.id; // ya está dentro de la Pokébola: no reaparece hasta dejar de apuntar
    capturando = false;
    abrirFicha(p, nuevo);
  }

  function destellos(x, y) {
    const simbolos = ["✨", "⭐", "❄️", "✨", "⭐", "🎄"];
    simbolos.forEach((s, i) => {
      const d = document.createElement("span");
      d.className = "destello";
      d.textContent = s;
      document.body.appendChild(d);
      const a = (i / simbolos.length) * Math.PI * 2 - Math.PI / 2;
      d.animate([
        { transform: T(x, y, "scale(.3)"), opacity: 1 },
        { transform: T(x + Math.cos(a) * 90, y + Math.sin(a) * 90, "scale(1.3)"), opacity: 1, offset: 0.6 },
        { transform: T(x + Math.cos(a) * 120, y + Math.sin(a) * 120, "scale(.6)"), opacity: 0 },
      ], { duration: 1000, easing: "ease-out", fill: "forwards" }).finished.then(() => d.remove());
    });
  }

  function mensajeGrande(t) {
    const m = $("#mensaje-grande");
    m.textContent = t;
    m.classList.remove("oculto");
    m.style.animation = "none"; void m.offsetWidth; m.style.animation = "";
  }

  /* ---------------- Ficha de Pokédex ---------------- */
  function abrirFicha(p, nuevo) {
    const f = $("#ficha");
    f.querySelector(".ficha").style.setProperty("--color", p.color);
    $("#ficha-arriba").style.setProperty("--color", p.color);
    $("#ficha-num").textContent = num(p.numero);
    const img = $("#ficha-img"); img.innerHTML = ""; img.appendChild(dibujoDe(p));
    $("#ficha-nombre").textContent = p.nombre;
    $("#ficha-tipo").textContent = p.tipo;
    $("#ficha-desc").textContent = p.descripcion;
    $("#ficha-nuevo").classList.toggle("oculto", !nuevo);
    $("#ficha-medalla").classList.toggle("oculto", !(nuevo && completo()));
    $("#ficha-cerrar").textContent = completo() ? "Cerrar" : (pantalla === "camara" ? "Seguir buscando" : "Cerrar");
    f.classList.remove("oculto");
  }
  function cerrarFicha() {
    $("#ficha").classList.add("oculto");
    if (pantalla === "pokedex") pintarPokedex();
    hud("Apunta a un adorno de la puerta 🎄");
  }

  /* ---------------- Medalla ---------------- */
  function prepararMedalla() {
    if (!completo()) { ir("pokedex"); return; }
    if (estado.nombre) mostrarCertificado(false);
    else {
      $("#form-nombre").classList.remove("oculto");
      $("#certificado").classList.add("oculto");
    }
    setTimeout(() => { FX.confeti(innerWidth / 2, innerHeight * 0.3, 160); Sonido.villancico(); }, 250);
  }
  function mostrarCertificado(celebrar) {
    $("#cert-nombre").textContent = estado.nombre;
    const fecha = estado.fecha ? new Date(estado.fecha) : new Date();
    $("#cert-fecha").textContent = fecha.toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
    $("#form-nombre").classList.add("oculto");
    $("#certificado").classList.remove("oculto");
    if (celebrar) { FX.confeti(innerWidth / 2, innerHeight * 0.4, 200); Sonido.atrapado(); }
  }

  /* ---------------- Llegar desde un QR escaneado con la cámara normal ---------------- */
  function revisarEnlace() {
    const id = idDesdeTexto(location.search);
    if (!id) return;
    history.replaceState(null, "", location.pathname);
    const p = POR_ID[id];
    if (atrapado(id)) { abrirFicha(p, false); return; }
    $("#fondo-encuentro").classList.remove("oculto");
    moverAR(innerWidth / 2, innerHeight * 0.4, Math.min(220, innerWidth * 0.55));
    mostrarPokemon(p);
    abrirEncuentro(p, true);
  }

  /* ---------------- Botones ---------------- */
  $("#btn-camara").addEventListener("click", iniciarCamara);
  $("#btn-seguir").addEventListener("click", iniciarCamara);
  $("#btn-salir").addEventListener("click", () => ir("inicio"));
  $$("[data-ir]").forEach((b) => b.addEventListener("click", () => { Sonido.iniciar(); ir(b.dataset.ir); }));
  $$("[data-volver]").forEach((b) => b.addEventListener("click", () => {
    if (anterior === "camara") iniciarCamara(); else ir("inicio");
  }));
  $("#btn-lanzar").addEventListener("click", lanzar);
  $("#btn-huir").addEventListener("click", () => {
    const p = encuentroActual;
    cerrarEncuentro();
    if (p && pantalla === "camara") burbuja("¡Aquí te espero! 👋");
  });
  $("#ficha-cerrar").addEventListener("click", cerrarFicha);
  $("#ficha-medalla").addEventListener("click", () => { $("#ficha").classList.add("oculto"); ir("medalla"); });
  $("#ficha").addEventListener("click", (e) => { if (e.target.id === "ficha") cerrarFicha(); });
  $("#btn-reiniciar").addEventListener("click", () => {
    if (!confirm("¿Borrar todos los Pokémon atrapados y la medalla?")) return;
    estado.atrapados = []; delete estado.nombre; delete estado.fecha; guardar();
    pintarPokedex();
  });
  $("#form-nombre").addEventListener("submit", (e) => {
    e.preventDefault();
    const n = $("#nombre").value.trim();
    if (!n) { $("#nombre").focus(); return; }
    estado.nombre = n; estado.fecha = Date.now(); guardar();
    mostrarCertificado(true);
  });
  const btnSonido = $("#btn-sonido");
  const pintarSonido = () => { btnSonido.textContent = estado.sonido ? "🔊" : "🔇"; };
  btnSonido.addEventListener("click", () => { estado.sonido = !estado.sonido; guardar(); pintarSonido(); Sonido.iniciar(); Sonido.yaAtrapado(); });

  // Apagar la cámara si se cambia de app; volver a encenderla al regresar
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && pantalla === "camara") { activo = false; if (flujo) flujo.getTracks().forEach((t) => t.stop()); flujo = null; }
    else if (!document.hidden && pantalla === "camara" && !flujo) { pantalla = "inicio"; iniciarCamara(); }
  });

  /* ---------------- Inicio ---------------- */
  llenarTextos();
  pintarSonido();
  actualizarProgreso();
  prepararDetector();
  revisarEnlace();

  // Para pruebas desde la consola
  window.PokeCam = { estado, ir };
})();
