/* =========================================================
   Poké-Cámara Navideña — "Misión: Salvar la Navidad"
   - La cámara busca códigos QR escondidos en la puerta y hace
     "aparecer" un Pokémon encima de cada uno.
   - Al atraparlos a todos, el QR grande invoca al legendario.
   - Al final: medalla con nombre y foto recuerdo.
   ========================================================= */
(function () {
  "use strict";

  const CFG = window.CONFIG;
  const LISTA = CFG.pokemon;
  const POR_ID = {};
  LISTA.forEach((p, i) => { p.numero = i + 1; POR_ID[p.id] = p; });
  const LEG = CFG.legendario || null;
  if (LEG) LEG.legendario = true;

  const CLAVE = "pokecam-navidad-v1";
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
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
  estado.legendario = !!estado.legendario;
  if (estado.sonido === undefined) estado.sonido = true;
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) {} };

  const atrapado = (id) => estado.atrapados.includes(id);
  const esAtrapado = (p) => (p.legendario ? estado.legendario : atrapado(p.id));
  const completo = () => estado.atrapados.length >= LISTA.length;          // los Pokémon normales
  const faltaLegendario = () => !!LEG && completo() && !estado.legendario;
  const misionCompleta = () => completo() && (!LEG || estado.legendario);

  /* ---------------- Sonidos (sintetizados, sin archivos) ---------------- */
  const Sonido = {
    ctx: null,
    iniciar() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      Voz.desbloquear();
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
    barrido(f1, f2, dur, tipo = "square", vol = 0.05, t = 0) {
      if (!estado.sonido || !this.ctx) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      const t0 = c.currentTime + t;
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
    legendario() {
      this.barrido(55, 40, 1.6, "sawtooth", 0.09);                       // temblor
      [220, 262, 330, 440, 523, 659, 880, 1047].forEach((f, i) => this.nota(f, 0.5 + i * 0.1, 0.3, "square", 0.05));
      [1047, 1319, 1568].forEach((f) => this.nota(f, 1.4, 0.9, "triangle", 0.05));
    },
    pip(final) { this.nota(final ? 1320 : 880, 0, 0.15, "square", 0.06); },
    obturador() { this.barrido(2400, 300, 0.12, "square", 0.05); },
    // "Jingle Bells" (dominio público, 1857)
    villancico() {
      const E = 659, F = 698, G = 784, C = 523, D = 587;
      const n = [[E,1],[E,1],[E,2],[E,1],[E,1],[E,2],[E,1],[G,1],[C,1.5],[D,.5],[E,4],
                 [F,1],[F,1],[F,1.5],[F,.5],[F,1],[E,1],[E,1],[E,.5],[E,.5],[E,1],[D,1],[D,1],[E,1],[D,2],[G,2]];
      let t = 0;
      n.forEach(([f, d]) => { this.nota(f, t, d * 0.2, "square", 0.05); this.nota(f / 2, t, d * 0.2, "triangle", 0.05); t += d * 0.22; });
    },
  };

  /* ---------------- La Pokédex habla ---------------- */
  const Voz = {
    listo: false,
    hay: "speechSynthesis" in window,
    desbloquear() {
      // iPhone exige que la primera voz salga de un toque: decimos "nada" para desbloquearla
      if (this.listo || !this.hay) return;
      try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); this.listo = true; } catch (e) {}
    },
    voz() {
      const vs = speechSynthesis.getVoices();
      return vs.find((v) => /^es[-_]MX/i.test(v.lang)) || vs.find((v) => /^es[-_](US|419)/i.test(v.lang)) ||
             vs.find((v) => /^es/i.test(v.lang)) || null;
    },
    decir(texto) {
      if (!estado.sonido || !this.hay) return;
      try {
        speechSynthesis.cancel();
        const limpio = texto.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
          .replace(/·/g, " y ").replace(/…/g, ".").replace(/\s+/g, " ").trim();
        const u = new SpeechSynthesisUtterance(limpio);
        const v = this.voz();
        if (v) u.voice = v;
        u.lang = v ? v.lang : "es-MX";
        u.rate = 1.05;
        u.pitch = 1.15;
        speechSynthesis.speak(u);
      } catch (e) {}
    },
    callar() { if (this.hay) try { speechSynthesis.cancel(); } catch (e) {} },
  };

  /* ---------------- Nieve y confeti ---------------- */
  const FX = (() => {
    const cv = $("#fx"), cx = cv.getContext("2d");
    let W = 0, H = 0, dpr = 1;
    const copos = [], confeti = [];
    const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let maxCopos = reducido ? 15 : 70, base = maxCopos;
    let velocidad = 1, viento = 0, finVentisca = 0;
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
    function cuadro(ts) {
      if (finVentisca && ts > finVentisca) { finVentisca = 0; velocidad = 1; viento = 0; maxCopos = base; }
      cx.clearRect(0, 0, W, H);
      while (copos.length < maxCopos) copos.push(nuevoCopo(false));
      if (copos.length > maxCopos) copos.length = maxCopos;
      cx.fillStyle = "rgba(255,255,255,.85)";
      for (const c of copos) {
        c.y += c.v * velocidad; c.d += 0.02; c.x += Math.sin(c.d) * 0.5 + viento * c.v;
        if (c.y > H + 10) Object.assign(c, nuevoCopo(true));
        if (c.x > W + 10) c.x = -10;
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
      poca(n) { base = reducido ? Math.min(n, 15) : n; if (!finVentisca) maxCopos = base; },
      ventisca(ms) {
        if (reducido) return;
        maxCopos = 320; velocidad = 4; viento = 2.2;
        finVentisca = performance.now() + ms;
      },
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
  const num = (p) => (p.legendario ? "★ LEGENDARIO" : "N.º " + String(p.numero).padStart(3, "0"));

  function llenarTextos() {
    document.title = CFG.titulo;
    const textos = {
      titulo: CFG.titulo, salon: CFG.salon, total: LISTA.length, mensajeFinal: CFG.mensajeFinal,
      historia: CFG.historia ||
        "Hay " + LISTA.length + " Pokémon navideños escondidos en nuestra puerta. " +
        "Activa la cámara y apunta a los adornos para hacerlos aparecer.",
    };
    $$("[data-texto]").forEach((el) => { el.textContent = textos[el.dataset.texto]; });
  }

  function actualizarProgreso() {
    const t = estado.atrapados.length + "/" + LISTA.length;
    $$(".progreso").forEach((el) => (el.textContent = t));
    $("#contador-cam").textContent = faltaLegendario() ? "⭐ ¡Busca al legendario!" :
      (misionCompleta() && LEG ? "⭐ ¡Misión cumplida!" : "🎁 " + t);
    $("#relleno").style.width = (100 * estado.atrapados.length / LISTA.length) + "%";
    $("#btn-ir-medalla").classList.toggle("oculto", !misionCompleta());
    $("#btn-buscar-leg").classList.toggle("oculto", !faltaLegendario());
    $("#btn-saltar").classList.toggle("oculto", !faltaLegendario());
    $("#btn-seguir").classList.toggle("oculto", completo());
  }

  function tarjeta(p) {
    const ok = esAtrapado(p);
    const b = document.createElement("button");
    b.className = "tarjeta" + (ok ? "" : " bloqueada") + (p.legendario ? " leg" : "");
    b.style.setProperty("--color", p.color);
    const n = document.createElement("span"); n.className = "num"; n.textContent = p.legendario ? "★" : num(p);
    const mini = document.createElement("div"); mini.className = "mini";
    const nombre = document.createElement("div"); nombre.className = "nombre";
    if (ok) {
      mini.appendChild(dibujoDe(p));
      if (p.imagen) mini.classList.add("con-imagen");
      nombre.textContent = p.nombre;
      b.addEventListener("click", () => abrirFicha(p, false));
    } else {
      mini.textContent = p.legendario ? "★" : "?";
      nombre.textContent = "???";
      b.disabled = true;
    }
    b.append(n, mini, nombre);
    if (p.legendario) {
      const e = document.createElement("span"); e.className = "etiqueta-leg"; e.textContent = "LEGENDARIO";
      b.appendChild(e);
    }
    const pista = p.legendario
      ? (completo() ? "¡Apunta la Poké-Cámara al QR grande de la puerta!" : "Atrapa a los " + LISTA.length + " Pokémon… y algo pasará.")
      : p.pista;
    if (!ok && pista) {
      const s = document.createElement("span"); s.className = "pista"; s.textContent = "Pista: " + pista;
      b.appendChild(s);
    }
    return b;
  }

  function pintarPokedex() {
    const grid = $("#grid");
    grid.innerHTML = "";
    LISTA.forEach((p) => grid.appendChild(tarjeta(p)));
    if (LEG) grid.appendChild(tarjeta(LEG));
    actualizarProgreso();
  }

  /* ---------------- Navegación entre pantallas ---------------- */
  let pantalla = "inicio", anterior = "inicio";
  function ir(id) {
    if (id === pantalla) return;
    if (pantalla === "camara" && id !== "camara") detenerCamara();
    if (pantalla === "foto" && id !== "foto") Foto.detener();
    anterior = pantalla;
    pantalla = id;
    $$(".pantalla").forEach((s) => s.classList.toggle("activa", s.id === id));
    document.body.dataset.pantalla = id;
    document.body.classList.toggle("en-camara", id === "camara");
    FX.poca(id === "camara" ? 25 : id === "foto" ? 0 : 70);
    if (id === "pokedex") pintarPokedex();
    if (id === "medalla") prepararMedalla();
    if (id === "foto") Foto.abrir();
  }

  /* ---------------- Cámara ---------------- */
  function pedirCamara(lado) {
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const e = new Error("sin soporte"); e.name = "SinSoporte";
      return Promise.reject(e);
    }
    return navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: lado }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  }
  function errorCamara(e) {
    const n = e && e.name;
    if (n === "SinSoporte") return "📵 Este navegador no deja usar la cámara aquí. Abre la página en <b>Chrome o Safari</b> " +
      "(desde el enlace https). También puedes escanear los adornos con la cámara normal de tu celular.";
    if (n === "NotAllowedError") return "🔒 Necesitamos permiso para usar la cámara. Toca el ícono del candado o de “aA” " +
      "en la barra de direcciones, permite la <b>cámara</b> y vuelve a intentarlo.";
    if (n === "NotFoundError") return "📵 No encontramos ninguna cámara en este dispositivo.";
    return "😕 No se pudo encender la cámara. Cierra otras apps que la estén usando y vuelve a intentarlo.";
  }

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

  function aviso(html) {
    const a = $("#aviso-camara");
    a.innerHTML = html;
    a.classList.remove("oculto");
  }

  async function iniciarCamara() {
    Sonido.iniciar();
    const btn = $("#btn-camara");
    btn.textContent = "⏳ Encendiendo cámara…";
    try {
      flujo = await pedirCamara("environment");
    } catch (e) {
      btn.textContent = "📷 Activar Poké-Cámara";
      ir("inicio");
      aviso(errorCamara(e));
      return;
    }
    btn.textContent = "📷 Activar Poké-Cámara";
    $("#aviso-camara").classList.add("oculto");
    video.srcObject = flujo;
    try { await video.play(); } catch (e) {}
    ir("camara");
    hudInicial();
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

  // ¿Es el QR grande de la entrada? (la dirección de esta misma página, sin ?p=)
  function esEntrada(t) {
    if (/^pokecam:entrada$/i.test(t)) return true;
    let u;
    try { u = new URL(t); } catch (e) { return false; }
    if (u.searchParams.get("p")) return false;
    const bases = [new URL("./", location.href)];
    if (CFG.urlSitio) { try { bases.push(new URL(CFG.urlSitio.replace(/\/?$/, "/"))); } catch (e) {} }
    return bases.some((b) => u.host === b.host && u.pathname.startsWith(b.pathname));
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

  const fichaAbierta = () => !$("#ficha").classList.contains("oculto");

  function procesar(res) {
    if (!activo || capturando || fichaAbierta()) return;
    const ahora = performance.now();
    let p = null;

    if (res && res.texto) {
      const id = idDesdeTexto(res.texto);
      if (id) p = POR_ID[id];
      else if (LEG && esEntrada(res.texto) && completo()) p = LEG;
      else if (ahora - ultimoMensaje > 2500) {
        ultimoMensaje = ahora;
        hud(esEntrada(res.texto) && LEG
          ? "¡Ese es el QR de entrada! 😄 Primero atrapa a los " + LISTA.length + " Pokémon escondidos 👀"
          : "¡Ese es el código de entrada! 😄 Ahora busca los adornos escondidos 👀");
      }
    }

    if (!p) {
      if (ahora - ultimaDeteccion > 700) {
        $("#mira").classList.remove("encontrado");
        if (!encuentroActual) ocultarAR();
      }
      if (ahora - ultimaDeteccion > 9000 && ahora - ultimoMensaje > 9000) {
        ultimoMensaje = ahora;
        hud(faltaLegendario() ? "⭐ Apunta al QR GRANDE de la puerta" :
            "Acércate a los adornos: cada Pokémon tiene un código escondido 👀");
      }
      return;
    }

    ultimaDeteccion = ahora;
    const pos = aPantalla(res.puntos);
    $("#mira").classList.add("encontrado");

    if (encuentroActual && encuentroActual !== p) return; // terminando otro encuentro
    const lim = Math.min(innerWidth, innerHeight);
    const tam = p.legendario ? limitar(pos.lado * 1.8, 190, lim * 0.8) : limitar(pos.lado * 1.5, 110, lim * 0.6);
    moverAR(pos.x, pos.y - tam * 0.15, tam);

    if (mostrando !== p.id) {
      mostrarPokemon(p);
      if (esAtrapado(p)) {
        Sonido.yaAtrapado();
        burbuja(p.legendario ? "¡Gracias por salvar la Navidad! ❄️" : "¡Feliz Navidad! 🎄 Ya estoy en tu Pokédex");
        hud(p.nombre + " ya está en tu Pokédex ✅");
      } else {
        abrirEncuentro(p);
      }
    }
  }

  function hud(t) { $("#hud-texto").textContent = t; }
  function hudInicial() {
    hud(faltaLegendario() ? "⭐ ¡Apunta al QR GRANDE de la puerta!" : "Apunta a un adorno de la puerta 🎄");
  }

  /* ---------------- El Pokémon en "realidad aumentada" ---------------- */
  const ar = $("#ar"), sprite = $("#sprite"), cuerpo = $("#sprite-cuerpo");
  const arPos = { x: innerWidth / 2, y: innerHeight / 2, tam: 160 };
  const arMeta = { x: innerWidth / 2, y: innerHeight / 2, tam: 160 };
  let mostrando = null, arVisible = false;

  function moverAR(x, y, tam) {
    arMeta.x = x; arMeta.y = y; arMeta.tam = tam;
    if (!arVisible) Object.assign(arPos, arMeta);
  }
  (function suavizar() {
    // Movimiento suave entre una detección y otra
    arPos.x += (arMeta.x - arPos.x) * 0.3;
    arPos.y += (arMeta.y - arPos.y) * 0.3;
    arPos.tam += (arMeta.tam - arPos.tam) * 0.2;
    if (arVisible) {
      const m = 12, t = arPos.tam;
      const x = limitar(arPos.x, m + t / 2, innerWidth - m - t / 2);
      const y = limitar(arPos.y, t * 0.9, innerHeight - t * 0.6);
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
    ar.classList.toggle("legendario", !!p.legendario);
    ar.style.setProperty("--color", p.color);
    $("#burbuja").classList.add("oculto");
    ar.classList.remove("oculto");
    arVisible = true;
    sprite.getAnimations().forEach((a) => a.cancel());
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
    const t = $("#enc-texto");
    t.innerHTML = "";
    const nombre = Object.assign(document.createElement("b"), { textContent: p.nombre });
    if (p.legendario) {
      eventoLegendario();
      t.append("¡¡", nombre, ", el Pokémon LEGENDARIO, apareció!!");
      $("#btn-lanzar").textContent = "🟣 ¡Lanzar Master Ball!";
    } else {
      Sonido.aparece();
      t.append("¡Un ", nombre, " salvaje apareció!");
      $("#btn-lanzar").textContent = "🔴 ¡Lanzar Pokébola!";
    }
    t.classList.toggle("leg", !!p.legendario);
    $("#encuentro").classList.toggle("leg", !!p.legendario);
    $("#encuentro").classList.remove("oculto");
    document.body.classList.add("con-encuentro");
    $("#btn-huir").textContent = desdeEnlace ? "Ahora no" : "Seguir buscando";
  }

  function eventoLegendario() {
    Sonido.legendario();
    FX.ventisca(4500);
    vibrar([120, 60, 120, 60, 400]);
    const d = document.createElement("div");
    d.className = "destello-pantalla";
    document.body.appendChild(d);
    d.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: 900 }).finished.then(() => d.remove());
    $("#camara").animate([
      { transform: "translate(0,0)" }, { transform: "translate(-8px,4px)" }, { transform: "translate(7px,-5px)" },
      { transform: "translate(-6px,-3px)" }, { transform: "translate(5px,6px)" }, { transform: "translate(0,0)" },
    ], { duration: 120, iterations: 6 });
    mensajeGrande("¡LEGENDARIO!");
    setTimeout(() => { if (!capturando) $("#mensaje-grande").classList.add("oculto"); }, 2200);
  }

  function cerrarEncuentro() {
    $("#encuentro").classList.add("oculto");
    $("#fondo-encuentro").classList.add("oculto");
    $("#mensaje-grande").classList.add("oculto");
    document.body.classList.remove("con-encuentro");
    encuentroActual = null;
    if (sinCamara || pantalla !== "camara") ocultarAR();
    sinCamara = false;
    hudInicial();
  }

  const T = (x, y, extra = "") => `translate(${x}px, ${y}px) translate(-50%, -50%) ${extra}`;

  async function lanzar() {
    const p = encuentroActual;
    if (!p || capturando) return;
    capturando = true;
    Sonido.iniciar();
    $("#encuentro").classList.add("oculto");
    $("#burbuja").classList.add("oculto");
    $("#mensaje-grande").classList.add("oculto");

    const tx = arPos.vx || innerWidth / 2, ty = arPos.vy || innerHeight / 2;
    const sx = innerWidth / 2, sy = innerHeight + 50;
    const bola = document.createElement("div");
    bola.className = "bola-lanzada" + (p.legendario ? " master" : "");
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
    const nuevo = !esAtrapado(p);
    if (nuevo) {
      if (p.legendario) estado.legendario = true; else estado.atrapados.push(p.id);
      guardar();
    }
    actualizarProgreso();
    if (p.legendario) {
      mensajeGrande("¡Salvaste la Navidad!");
      setTimeout(() => FX.confeti(innerWidth * 0.2, innerHeight * 0.3, 120), 400);
      setTimeout(() => FX.confeti(innerWidth * 0.8, innerHeight * 0.3, 120), 800);
      await espera(2400);
    } else {
      mensajeGrande("¡Atrapado!");
      await espera(1300);
    }
    bola.animate([{ opacity: 1 }, { opacity: 0, transform: T(tx, by, "scale(.3)") }], { duration: 250, fill: "forwards" })
      .finished.then(() => bola.remove());
    $("#mensaje-grande").classList.add("oculto");

    $("#fondo-encuentro").classList.add("oculto");
    document.body.classList.remove("con-encuentro");
    encuentroActual = null;
    mostrando = p.id; // ya está dentro de la Pokébola: no reaparece hasta dejar de apuntar
    sinCamara = false;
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
  let accionFicha = null;
  function abrirFicha(p, nuevo) {
    $("#ficha-caja").classList.toggle("legendaria", !!p.legendario);
    $("#ficha-caja").style.setProperty("--color", p.color);
    $("#ficha-arriba").style.setProperty("--color", p.color);
    $("#ficha-num").textContent = num(p);
    const img = $("#ficha-img"); img.innerHTML = ""; img.appendChild(dibujoDe(p));
    $("#ficha-nombre").textContent = p.nombre;
    $("#ficha-tipo").textContent = p.tipo;
    $("#ficha-desc").textContent = p.descripcion;
    $("#ficha-nuevo").classList.toggle("oculto", !nuevo);

    // ¿Qué sigue? Buscar al legendario, recibir la medalla o seguir buscando
    const aviso = $("#ficha-aviso"), accion = $("#ficha-accion");
    aviso.classList.add("oculto");
    accion.classList.add("oculto");
    accionFicha = null;
    if (nuevo && !p.legendario && faltaLegendario()) {
      aviso.textContent = "🌨️ ¡Completaste la Pokédex! Pero… la puerta empezó a temblar. " +
                          "Apunta la Poké-Cámara al QR GRANDE de la puerta.";
      aviso.classList.remove("oculto");
      accion.textContent = "⭐ ¡Buscar al legendario!";
      accionFicha = buscarLegendario;
    } else if (nuevo && misionCompleta()) {
      accion.textContent = "🏅 ¡Recibir mi medalla!";
      accionFicha = () => ir("medalla");
    }
    if (accionFicha) accion.classList.remove("oculto");
    $("#ficha-cerrar").textContent = accionFicha ? "Después" : (pantalla === "camara" ? "Seguir buscando" : "Cerrar");
    $("#ficha").classList.remove("oculto");

    if (nuevo) {
      Voz.decir(p.nombre + ". " + (p.legendario ? "Pokémon legendario. " : "Pokémon tipo " + p.tipo + ". ") + p.descripcion);
    }
  }
  function cerrarFicha() {
    Voz.callar();
    $("#ficha").classList.add("oculto");
    if (pantalla === "pokedex") pintarPokedex();
    hudInicial();
  }
  function buscarLegendario() {
    if (pantalla === "camara") hudInicial();
    else iniciarCamara();
  }

  /* ---------------- Medalla ---------------- */
  function prepararMedalla() {
    if (!completo()) { ir("pokedex"); return; }
    if (estado.nombre) mostrarCertificado(false);
    else {
      $("#form-nombre").classList.remove("oculto");
      $("#certificado").classList.add("oculto");
      $("#btn-foto").classList.add("oculto");
    }
    setTimeout(() => { FX.confeti(innerWidth / 2, innerHeight * 0.3, 160); Sonido.villancico(); }, 250);
  }
  function mostrarCertificado(celebrar) {
    $("#cert-nombre").textContent = estado.nombre;
    const logro = $("#cert-logro");
    logro.innerHTML = "";
    const b = (t) => Object.assign(document.createElement("b"), { textContent: t });
    logro.append("por encontrar a los ", b(String(LISTA.length)), " Pokémon navideños");
    if (LEG && estado.legendario) logro.append(" y al legendario ", b(LEG.nombre), ", y salvar la Navidad");
    logro.append(" en la puerta de ", b(CFG.salon), ".");
    $("#cert-rango").textContent = "🏆 Rango: " + (LEG && estado.legendario ? "Maestro Pokémon Legendario" : "Maestro Pokémon Navideño");
    const fecha = estado.fecha ? new Date(estado.fecha) : new Date();
    $("#cert-fecha").textContent = fecha.toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
    $("#form-nombre").classList.add("oculto");
    $("#certificado").classList.remove("oculto");
    $("#btn-foto").classList.remove("oculto");
    if (celebrar) { FX.confeti(innerWidth / 2, innerHeight * 0.4, 200); Sonido.atrapado(); }
  }

  /* ---------------- 📸 Foto recuerdo con tu equipo ---------------- */
  const Foto = (() => {
    const lz = $("#foto-lienzo"), cx = lz.getContext("2d");
    const W = 1080, H = 1350;
    lz.width = W; lz.height = H;
    const vid = $("#foto-video");
    const FUENTE = '"Arial Rounded MT Bold", "Nunito", "Trebuchet MS", system-ui, sans-serif, ' +
                   '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
    let flujoF = null, frente = true, corriendo = false, url = null, blob = null, contando = false;
    const imgs = {};
    LISTA.concat(LEG ? [LEG] : []).forEach((p) => { if (p.imagen) { const i = new Image(); i.src = p.imagen; imgs[p.id] = i; } });
    const nieve = Array.from({ length: 60 }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: 3 + Math.random() * 6, v: 1 + Math.random() * 2.5, d: Math.random() * 6 }));

    // Patrón de bastón de caramelo para el marco
    const patron = (() => {
      const c = document.createElement("canvas"); c.width = c.height = 48;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, 48, 48);
      g.fillStyle = "#D7263D";
      for (let k = -48; k < 96; k += 24) {
        g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 12, 0); g.lineTo(k + 12 - 48, 48); g.lineTo(k - 48, 48); g.fill();
      }
      return cx.createPattern(c, "repeat");
    })();

    function rectRedondo(x, y, w, h, r) {
      cx.beginPath();
      cx.moveTo(x + r, y);
      cx.arcTo(x + w, y, x + w, y + h, r);
      cx.arcTo(x + w, y + h, x, y + h, r);
      cx.arcTo(x, y + h, x, y, r);
      cx.arcTo(x, y, x + w, y, r);
      cx.closePath();
    }

    function texto(t, x, y, tam, color, maxW, peso = 900, borde = null) {
      let s = tam;
      cx.font = `${peso} ${s}px ${FUENTE}`;
      while (cx.measureText(t).width > maxW && s > 18) { s -= 2; cx.font = `${peso} ${s}px ${FUENTE}`; }
      cx.textAlign = "center"; cx.textBaseline = "middle";
      if (borde) { cx.lineWidth = s * 0.16; cx.strokeStyle = borde; cx.lineJoin = "round"; cx.strokeText(t, x, y); }
      cx.fillStyle = color;
      cx.fillText(t, x, y);
    }

    function insignia(p, x, y, r, dorada) {
      cx.save();
      cx.shadowColor = dorada ? "#FFC93C" : "rgba(0,0,0,.45)";
      cx.shadowBlur = dorada ? 40 : 16;
      const g = cx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.6, p.color); g.addColorStop(1, p.color);
      cx.fillStyle = g;
      cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill();
      cx.shadowBlur = 0;
      cx.lineWidth = dorada ? 12 : 8;
      cx.strokeStyle = dorada ? "#FFC93C" : "#fff";
      cx.stroke();
      const im = imgs[p.id];
      if (im && im.complete && im.naturalWidth) {
        const s = Math.min((r * 1.7) / im.naturalWidth, (r * 1.7) / im.naturalHeight);
        cx.drawImage(im, x - (im.naturalWidth * s) / 2, y - (im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
      } else {
        cx.font = `${Math.round(r * 1.05)}px ${FUENTE}`;
        cx.textAlign = "center"; cx.textBaseline = "middle";
        cx.fillText(p.emoji, x, y + r * 0.06);
      }
      cx.restore();
    }

    function pintar(ts = 0) {
      // Fondo: la cámara (en espejo si es la frontal)
      cx.fillStyle = "#0E4D3A"; cx.fillRect(0, 0, W, H);
      if (vid.readyState >= 2 && vid.videoWidth) {
        const s = Math.max(W / vid.videoWidth, H / vid.videoHeight);
        const dw = vid.videoWidth * s, dh = vid.videoHeight * s;
        cx.save();
        if (frente) { cx.translate(W, 0); cx.scale(-1, 1); }
        cx.drawImage(vid, (W - dw) / 2, (H - dh) / 2, dw, dh);
        cx.restore();
      }

      // Nieve
      cx.fillStyle = "rgba(255,255,255,.9)";
      for (const c of nieve) {
        c.y += c.v; c.d += 0.03; c.x += Math.sin(c.d) * 0.8;
        if (c.y > H + 10) { c.y = -10; c.x = Math.random() * W; }
        cx.beginPath(); cx.arc(c.x, c.y, c.r, 0, Math.PI * 2); cx.fill();
      }

      // Marco de bastón de caramelo + línea dorada
      cx.lineWidth = 44; cx.strokeStyle = patron; cx.strokeRect(22, 22, W - 44, H - 44);
      cx.lineWidth = 8; cx.strokeStyle = "#FFC93C"; cx.strokeRect(48, 48, W - 96, H - 96);

      // Guirnalda de luces
      cx.lineWidth = 4; cx.strokeStyle = "#1d3a2c";
      cx.beginPath(); cx.moveTo(52, 205); cx.quadraticCurveTo(W / 2, 300, W - 52, 205); cx.stroke();
      const colores = ["#ff4d4d", "#FFC93C", "#4FC3F7", "#5be37a", "#ff8fab"];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, x = (1 - t) * (1 - t) * 52 + 2 * (1 - t) * t * (W / 2) + t * t * (W - 52);
        const y = (1 - t) * (1 - t) * 205 + 2 * (1 - t) * t * 300 + t * t * 205;
        const prendida = Math.floor(ts / 400 + i) % 3 !== 0;
        cx.save();
        cx.shadowColor = colores[i % 5]; cx.shadowBlur = prendida ? 28 : 0;
        cx.globalAlpha = prendida ? 1 : 0.55;
        cx.fillStyle = colores[i % 5];
        cx.beginPath(); cx.ellipse(x, y + 16, 11, 17, 0, 0, Math.PI * 2); cx.fill();
        cx.restore();
      }

      // Cartel de arriba
      cx.save();
      cx.shadowColor = "rgba(0,0,0,.4)"; cx.shadowBlur = 16;
      const gr = cx.createLinearGradient(0, 70, 0, 190);
      gr.addColorStop(0, "#D7263D"); gr.addColorStop(1, "#9E1B2D");
      cx.fillStyle = gr;
      rectRedondo(W / 2 - 420, 72, 840, 120, 40); cx.fill();
      cx.restore();
      cx.lineWidth = 6; cx.strokeStyle = "#fff";
      rectRedondo(W / 2 - 420, 72, 840, 120, 40); cx.stroke();
      texto(CFG.titulo, W / 2, 134, 66, "#FFC93C", 780, 900, "#1d3f7a");

      // El equipo: Pokémon atrapados a los lados y el legendario arriba
      const equipo = LISTA.filter((p) => atrapado(p.id));
      equipo.forEach((p, i) => {
        const izq = i % 2 === 0, fila = Math.floor(i / 2);
        insignia(p, izq ? 132 : W - 132, 560 + fila * 190, 78, false);
      });
      if (LEG && estado.legendario) insignia(LEG, W - 180, 375, 100, true);

      // Cartel de abajo con el nombre
      cx.save();
      cx.shadowColor = "rgba(0,0,0,.4)"; cx.shadowBlur = 18;
      cx.fillStyle = "#FFF8EE";
      rectRedondo(80, H - 270, W - 160, 190, 36); cx.fill();
      cx.restore();
      cx.lineWidth = 6; cx.strokeStyle = "#E09B00";
      rectRedondo(80, H - 270, W - 160, 190, 36); cx.stroke();
      texto("🏆 " + (estado.nombre || "Entrenador Pokémon"), W / 2, H - 220, 56, "#2a5db0", W - 240);
      texto(estado.legendario ? "Maestro Pokémon Legendario" : "Maestro Pokémon Navideño", W / 2, H - 160, 38, "#D7263D", W - 240);
      texto(CFG.salon + " · Navidad " + new Date().getFullYear(), W / 2, H - 112, 32, "#333", W - 240, 700);
    }

    function cuadro(ts) {
      if (!corriendo) return;
      pintar(ts);
      requestAnimationFrame(cuadro);
    }

    function apagar() {
      if (flujoF) flujoF.getTracks().forEach((t) => t.stop());
      flujoF = null;
      vid.srcObject = null;
    }

    async function encender() {
      apagar();
      $("#foto-error").classList.add("oculto");
      try {
        flujoF = await pedirCamara(frente ? "user" : "environment");
        vid.srcObject = flujoF;
        try { await vid.play(); } catch (e) {}
      } catch (e) {
        const er = $("#foto-error");
        er.innerHTML = errorCamara(e) + "<br><br>Igual puedes tomar la foto: saldrá con el fondo navideño.";
        er.classList.remove("oculto");
      }
    }

    function vista(enVivo) {
      $("#foto-resultado").classList.toggle("oculto", enVivo);
      $("#foto-controles").classList.toggle("oculto", !enVivo);
      $("#foto-acciones").classList.toggle("oculto", enVivo);
    }

    async function abrir() {
      vista(true);
      if (!corriendo) { corriendo = true; requestAnimationFrame(cuadro); }
      await encender();
    }

    function detener() { corriendo = false; contando = false; apagar(); $("#foto-cuenta").classList.add("oculto"); }

    async function disparar() {
      if (contando) return;
      contando = true;
      Sonido.iniciar();
      const cuenta = $("#foto-cuenta");
      cuenta.classList.remove("oculto");
      for (const n of [3, 2, 1]) {
        if (!contando) return;
        cuenta.textContent = n;
        cuenta.animate([{ transform: "scale(1.6)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 300 });
        Sonido.pip(false);
        await espera(800);
      }
      if (!contando) return;
      cuenta.classList.add("oculto");
      Sonido.obturador();
      vibrar(50);
      $("#foto-flash").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500 });
      pintar(performance.now());
      corriendo = false;
      blob = await new Promise((r) => lz.toBlob(r, "image/jpeg", 0.92));
      apagar();
      contando = false;
      if (!blob) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      $("#foto-resultado").src = url;
      const archivo = new File([blob], "poke-camara-navidena.jpg", { type: "image/jpeg" });
      const sePuede = !!(navigator.canShare && navigator.canShare({ files: [archivo] }));
      $("#foto-compartir").classList.toggle("oculto", !sePuede);
      vista(false);
      FX.confeti(innerWidth / 2, innerHeight * 0.3, 90);
    }

    function descargar() {
      if (!url) return;
      const a = document.createElement("a");
      a.href = url; a.download = "poke-camara-navidena.jpg";
      document.body.appendChild(a); a.click(); a.remove();
    }

    async function compartir() {
      if (!blob) return;
      const archivo = new File([blob], "poke-camara-navidena.jpg", { type: "image/jpeg" });
      try {
        await navigator.share({ files: [archivo], title: CFG.titulo, text: "¡Salvé la Navidad en la puerta de " + CFG.salon + "! 🎄" });
      } catch (e) {}
    }

    $("#foto-disparar").addEventListener("click", disparar);
    $("#foto-girar").addEventListener("click", () => { frente = !frente; encender(); });
    $("#foto-otra").addEventListener("click", abrir);
    $("#foto-guardar").addEventListener("click", descargar);
    $("#foto-compartir").addEventListener("click", compartir);

    return { abrir, detener };
  })();

  /* ---------------- Llegar desde un QR escaneado con la cámara normal ---------------- */
  function revisarEnlace() {
    const id = idDesdeTexto(location.search);
    if (!id) {
      if (faltaLegendario()) aviso("⭐ ¡Ya atrapaste a todos! Ahora activa la Poké-Cámara y apunta al <b>QR grande</b> de la puerta: algo legendario te espera.");
      return;
    }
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
  $("#btn-buscar-leg").addEventListener("click", iniciarCamara);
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
  $("#ficha-accion").addEventListener("click", () => { const a = accionFicha; cerrarFicha(); if (a) a(); });
  $("#ficha").addEventListener("click", (e) => { if (e.target.id === "ficha") cerrarFicha(); });
  $("#btn-reiniciar").addEventListener("click", () => {
    if (!confirm("¿Borrar todos los Pokémon atrapados y la medalla?")) return;
    estado.atrapados = []; estado.legendario = false; delete estado.nombre; delete estado.fecha; guardar();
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
  btnSonido.addEventListener("click", () => {
    estado.sonido = !estado.sonido; guardar(); pintarSonido();
    if (!estado.sonido) Voz.callar();
    Sonido.iniciar(); Sonido.yaAtrapado();
  });

  // Apagar la cámara si se cambia de app; volver a encenderla al regresar
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (pantalla === "camara") { activo = false; if (flujo) flujo.getTracks().forEach((t) => t.stop()); flujo = null; }
      if (pantalla === "foto") Foto.detener();
    } else {
      if (pantalla === "camara" && !flujo) { pantalla = "inicio"; iniciarCamara(); }
      if (pantalla === "foto" && $("#foto-resultado").classList.contains("oculto")) Foto.abrir();
    }
  });

  /* ---------------- Inicio ---------------- */
  document.body.dataset.pantalla = "inicio";
  llenarTextos();
  pintarSonido();
  actualizarProgreso();
  prepararDetector();
  revisarEnlace();

  // Para pruebas desde la consola
  window.PokeCam = { estado, ir };
})();
