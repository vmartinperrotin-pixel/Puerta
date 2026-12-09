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
  const REDUCIDO = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const vibrar = (p) => {
    const ua = navigator.userActivation;
    if (ua && !ua.hasBeenActive) return; // el navegador solo deja vibrar después de un toque
    try { navigator.vibrate && navigator.vibrate(p); } catch (e) {}
  };

  /* ---------------- Colores ---------------- */
  function rgb(hex) {
    let h = String(hex || "#888").replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const hexA = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
  const oscuro = (hex, f = 0.55) => { const [r, g, b] = rgb(hex); return `rgb(${(r * f) | 0},${(g * f) | 0},${(b * f) | 0})`; };
  function pintarColor(el, p) {
    el.style.setProperty("--color", p.color);
    el.style.setProperty("--color-a", hexA(p.color, 0.55));
    el.style.setProperty("--color-osc", oscuro(p.color));
  }

  const COLOR_TIPO = {
    "eléctrico": "#E8A800", "hielo": "#3FB5E0", "volador": "#8F7AE6", "normal": "#9C9A7E", "planta": "#3FA34D",
    "fuego": "#F26B1D", "agua": "#3B82F6", "hada": "#E879B8", "navideño": "#E3263C", "siniestro": "#4B3F5C",
    "psíquico": "#F0508C", "dragón": "#5B4BE0", "tierra": "#C8994A", "roca": "#A8904A", "bicho": "#8BB020",
    "veneno": "#A040A0", "lucha": "#C03028", "fantasma": "#705898", "acero": "#8A9BB0",
  };
  function chipsTipo(tipo, max = 9) {
    const frag = document.createDocumentFragment();
    String(tipo || "").split("·").map((t) => t.trim()).filter(Boolean).slice(0, max).forEach((t) => {
      const k = t.toLowerCase();
      const s = document.createElement("span");
      s.className = "tipo" + (k === "legendario" ? " legendario" : "");
      s.style.setProperty("--c", COLOR_TIPO[k] || "#6f7596");
      s.textContent = t;
      frag.appendChild(s);
    });
    return frag;
  }
  function stats(p) {
    if (Array.isArray(p.stats)) return p.stats;
    return ["Espíritu navideño", "Ternura", "Energía"].map((n, i) => {
      let h = 7;
      for (const ch of p.id + i) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      return [n, p.legendario ? 100 - i * 2 : 62 + (h % 37)];
    });
  }
  const nuevaPB = (clase = "") => {
    const el = $("#tpl-pb").content.firstElementChild.cloneNode(true);
    if (clase) el.className += " " + clase;
    return el;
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
    bus: null,
    iniciar() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { this.ctx = new AC(); try { this.mezcla(); } catch (e) { this.bus = null; } }
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      Voz.desbloquear();
    },
    // Mesa de mezcla: filtro suave + un poco de eco de sala + compresor (suena parejo y sin estridencias)
    mezcla() {
      const c = this.ctx;
      const filtro = c.createBiquadFilter();
      filtro.type = "lowpass"; filtro.frequency.value = 6000; filtro.Q.value = 0.5;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4;
      comp.attack.value = 0.003; comp.release.value = 0.2;
      const sala = c.createConvolver();
      const n = Math.floor(c.sampleRate * 1.4), ir = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
      }
      sala.buffer = ir;
      const eco = c.createGain(); eco.gain.value = 0.18;
      const maestro = c.createGain(); maestro.gain.value = 1.6;
      // Limitador final: más volumen para un pasillo con ruido, pero sin que truene la bocina
      const limite = c.createDynamicsCompressor();
      limite.threshold.value = -3; limite.knee.value = 0; limite.ratio.value = 20;
      limite.attack.value = 0.001; limite.release.value = 0.12;
      this.bus = c.createGain();
      this.bus.connect(filtro);
      filtro.connect(comp);
      filtro.connect(sala); sala.connect(eco); eco.connect(comp);
      comp.connect(maestro); maestro.connect(limite); limite.connect(c.destination);
    },
    salida() { return this.bus || this.ctx.destination; },
    nota(f, t, dur, tipo = "square", vol = 0.06) {
      if (!estado.sonido || !this.ctx) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      const t0 = c.currentTime + t;
      o.type = tipo;
      o.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(this.salida());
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
      o.connect(g).connect(this.salida());
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    },
    // Ruido filtrado: soplidos, golpes y explosiones de luz
    ruido(dur, t = 0, vol = 0.05, f1 = 800, f2 = 3000, q = 1) {
      if (!estado.sonido || !this.ctx) return;
      const c = this.ctx, t0 = c.currentTime + t;
      if (!this.blanco) {
        this.blanco = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const d = this.blanco.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const fuente = c.createBufferSource();
      fuente.buffer = this.blanco; fuente.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass"; bp.Q.value = q;
      bp.frequency.setValueAtTime(f1, t0);
      bp.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.06, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      fuente.connect(bp).connect(g).connect(this.salida());
      fuente.start(t0);
      fuente.stop(t0 + dur + 0.05);
    },
    aparece() {
      this.barrido(200, 1600, 0.5, "sine", 0.05);
      this.ruido(0.5, 0, 0.03, 2000, 7000, 1.5);
      [523, 659, 784, 1047, 1319].forEach((f, i) => this.nota(f, 0.25 + i * 0.07, 0.18));
    },
    lanzar() { this.barrido(300, 1400, 0.45, "triangle", 0.06); this.ruido(0.45, 0, 0.12, 500, 2600, 0.9); },
    agarrar() { this.nota(587, 0, 0.05, "triangle", 0.05); this.nota(880, 0.04, 0.07, "triangle", 0.045); },
    fallo() { this.barrido(620, 150, 0.4, "triangle", 0.06); this.ruido(0.3, 0, 0.05, 2200, 600, 1); },
    esquivar() { this.barrido(330, 990, 0.12, "sine", 0.06); this.barrido(990, 440, 0.16, "sine", 0.05, 0.12); },
    aparecerBola() { this.barrido(500, 1500, 0.14, "sine", 0.045); },
    calif(n) { [784, 988, 1175, 1568].slice(0, n + 1).forEach((f, i) => this.nota(f, i * 0.075, 0.2, "triangle", 0.065)); },
    impacto() { this.nota(140, 0, 0.08, "square", 0.07); this.nota(1800, 0, 0.04, "square", 0.04); this.ruido(0.16, 0, 0.12, 1800, 300, 0.8); },
    absorber() { this.barrido(1400, 180, 0.7, "sawtooth", 0.04); this.barrido(700, 90, 0.7, "square", 0.03); this.ruido(0.7, 0, 0.06, 4000, 400, 1.2); },
    rebote() { this.nota(220, 0, 0.06, "square", 0.05); this.nota(260, 0.22, 0.05, "square", 0.035); },
    meneo() { this.nota(196, 0, 0.12, "square", 0.05); this.nota(147, 0.08, 0.1, "square", 0.04); },
    atrapado() {
      this.nota(1200, 0, 0.05, "square", 0.05);
      [784, 784, 784, 1047, 988, 1047, 1319].forEach((f, i) =>
        this.nota(f, 0.15 + i * 0.12, i === 6 ? 0.5 : 0.11, "square", 0.05));
    },
    yaAtrapado() { this.nota(880, 0, 0.1, "triangle", 0.06); this.nota(1175, 0.1, 0.2, "triangle", 0.06); },
    pokedex() { [1568, 1976, 2349].forEach((f, i) => this.nota(f, i * 0.06, 0.06, "square", 0.03)); },
    legendario() {
      this.barrido(55, 40, 2.2, "sawtooth", 0.09);                       // temblor
      [220, 262, 330, 440, 523, 659, 880, 1047].forEach((f, i) => this.nota(f, 1.1 + i * 0.1, 0.3, "square", 0.05));
      [1047, 1319, 1568].forEach((f) => this.nota(f, 2.0, 1.1, "triangle", 0.05));
    },
    pip() { this.nota(880, 0, 0.15, "square", 0.06); },
    misterio() {
      this.barrido(180, 720, 1.1, "triangle", 0.06);
      [392, 466, 554, 659].forEach((f, i) => this.nota(f, i * 0.22, 0.2, "square", 0.035));
    },
    revelar() {
      this.nota(2093, 0, 0.08, "square", 0.04);
      [784, 988, 1175, 1568].forEach((f, i) => this.nota(f, 0.05 + i * 0.06, 0.22, "triangle", 0.06));
    },
    ding(i) {
      const f = 523.25 * Math.pow(2, [0, 4, 7, 12, 16, 19, 24, 28][i % 8] / 12);
      this.nota(f, 0, 0.35, "triangle", 0.07); this.nota(f * 2, 0.02, 0.2, "sine", 0.03);
    },
    // Fanfarria original para el Salón de la Fama
    fanfarria() {
      const n = [[392, 0, 0.14], [523, 0.15, 0.14], [659, 0.3, 0.14], [784, 0.45, 0.42], [659, 0.9, 0.14], [784, 1.05, 0.9]];
      n.forEach(([f, t, d]) => { this.nota(f, t, d, "square", 0.05); this.nota(f / 2, t, d, "triangle", 0.05); });
      [523, 659, 784].forEach((f) => this.nota(f, 1.05, 1.1, "triangle", 0.035));
    },
    obturador() { this.barrido(2400, 300, 0.12, "square", 0.05); },
    // Intro
    click() { this.nota(1500, 0, 0.03, "square", 0.05); this.nota(750, 0.03, 0.05, "square", 0.04); },
    carga() { this.barrido(160, 1300, 0.62, "triangle", 0.06); this.barrido(80, 650, 0.62, "sawtooth", 0.025); this.ruido(0.62, 0, 0.05, 300, 4000, 2); },
    abrir() {
      this.barrido(1900, 240, 0.55, "sawtooth", 0.035);
      this.barrido(130, 40, 0.6, "sine", 0.2);
      this.ruido(0.9, 0, 0.16, 5000, 350, 0.6);
      [1047, 1319, 1568, 2093, 2637].forEach((f, i) => this.nota(f, 0.08 + i * 0.055, 0.32, "triangle", 0.05));
    },
    escapa(i) { this.barrido(480 + i * 90, 1600 + i * 120, 0.24, "sine", 0.03); this.ruido(0.32, 0, 0.05, 900, 3800, 1.4); },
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
    decir(texto, alEmpezar, alTerminar) {
      if (!estado.sonido || !this.hay) return false;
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
        u.onstart = alEmpezar || null;
        u.onend = u.onerror = alTerminar || null;
        speechSynthesis.speak(u);
        return true;
      } catch (e) { return false; }
    },
    callar() { if (this.hay) try { speechSynthesis.cancel(); } catch (e) {} },
  };

  /* ---------------- Nieve y confeti ---------------- */
  const FX = (() => {
    const cv = $("#fx"), cx = cv.getContext("2d");
    let W = 0, H = 0, dpr = 1;
    const copos = [], confeti = [];
    let maxCopos = REDUCIDO ? 15 : 70, base = maxCopos;
    let velocidad = 1, viento = 0, finVentisca = 0;
    const colores = ["#FFCB45", "#E3263C", "#7FD8FF", "#5be37a", "#ffffff", "#ff8fab"];

    function medir() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function nuevoCopo(arriba) {
      const r = 1 + Math.random() * 3.2;
      return { x: Math.random() * W, y: arriba ? -10 : Math.random() * H, r, v: 0.3 + r * 0.35, a: 0.35 + r * 0.17,
               d: Math.random() * Math.PI * 2 };
    }
    function cuadro(ts) {
      if (finVentisca && ts > finVentisca) { finVentisca = 0; velocidad = 1; viento = 0; maxCopos = base; }
      cx.clearRect(0, 0, W, H);
      while (copos.length < maxCopos) copos.push(nuevoCopo(false));
      if (copos.length > maxCopos) copos.length = maxCopos;
      for (const c of copos) {
        c.y += c.v * velocidad; c.d += 0.02; c.x += Math.sin(c.d) * 0.45 + viento * c.v;
        if (c.y > H + 10) Object.assign(c, nuevoCopo(true));
        if (c.x > W + 10) c.x = -10;
        cx.globalAlpha = Math.min(1, c.a);
        cx.fillStyle = "#fff";
        cx.beginPath(); cx.arc(c.x, c.y, c.r, 0, Math.PI * 2); cx.fill();
      }
      cx.globalAlpha = 1;
      for (let i = confeti.length - 1; i >= 0; i--) {
        const p = confeti[i];
        p.vy += 0.25; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y > H + 20) { confeti.splice(i, 1); continue; }
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale(1, Math.cos(p.rot * 2));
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
        if (REDUCIDO) n = 30;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
          confeti.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, rot: Math.random() * 6,
                         vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 6, h: 4 + Math.random() * 6,
                         c: colores[(Math.random() * colores.length) | 0] });
        }
      },
      poca(n) { base = REDUCIDO ? Math.min(n, 15) : n; if (!finVentisca) maxCopos = base; },
      ventisca(ms) {
        if (REDUCIDO) return;
        maxCopos = 320; velocidad = 4; viento = 2.2;
        finVentisca = performance.now() + ms;
      },
    };
  })();

  /* ---------------- Efectos sueltos ---------------- */
  const T = (x, y, extra = "") => `translate(${x}px, ${y}px) translate(-50%, -50%) ${extra}`;

  function chispas(x, y, n = 12, color = "#FFCB45", radio = 110) {
    if (REDUCIDO) n = Math.min(n, 4);
    for (let i = 0; i < n; i++) {
      const d = document.createElement("div");
      d.className = "chispa";
      d.style.setProperty("--c", color);
      document.body.appendChild(d);
      const a = Math.random() * Math.PI * 2, r = radio * (0.45 + Math.random() * 0.75), s = 0.6 + Math.random();
      d.animate([
        { transform: `translate(${x}px, ${y}px) scale(${s})`, opacity: 1 },
        { transform: `translate(${x + Math.cos(a) * r}px, ${y + Math.sin(a) * r}px) scale(0)`, opacity: 0 },
      ], { duration: 700 + Math.random() * 500, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" })
        .finished.then(() => d.remove());
    }
  }

  function estela(x, y, s = 1) {
    const e = document.createElement("div");
    e.className = "estela";
    document.body.appendChild(e);
    e.animate([
      { transform: `translate(${x}px, ${y}px) scale(${(1.3 * s).toFixed(2)})`, opacity: 0.9 },
      { transform: `translate(${x}px, ${y}px) scale(${(0.2 * s).toFixed(2)})`, opacity: 0 },
    ], { duration: 380, fill: "both" }).finished.then(() => e.remove());
  }

  function estrellasVuelan(x, y) {
    [-135, -90, -45].forEach((g, i) => {
      const s = document.createElement("span");
      s.className = "estrella-vuela";
      s.textContent = "★";
      document.body.appendChild(s);
      const a = (g * Math.PI) / 180;
      s.animate([
        { transform: T(x, y, "scale(.2) rotate(0deg)"), opacity: 1 },
        { transform: T(x + Math.cos(a) * 90, y + Math.sin(a) * 90, "scale(1.25) rotate(140deg)"), opacity: 1, offset: 0.6 },
        { transform: T(x + Math.cos(a) * 112, y + Math.sin(a) * 112, "scale(.8) rotate(200deg)"), opacity: 0 },
      ], { duration: 1100, delay: i * 70, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" }).finished.then(() => s.remove());
    });
  }

  function destelloPantalla(ms = 700) {
    const d = document.createElement("div");
    d.className = "destello-pantalla";
    document.body.appendChild(d);
    d.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: ms, fill: "both" })
      .finished.then(() => d.remove());
  }

  function temblor(el, veces = 6) {
    el.animate([
      { transform: "translate(0,0)" }, { transform: "translate(-8px,4px)" }, { transform: "translate(7px,-5px)" },
      { transform: "translate(-6px,-3px)" }, { transform: "translate(5px,6px)" }, { transform: "translate(0,0)" },
    ], { duration: 120, iterations: veces });
  }

  function mensajeGrande(t) {
    const m = $("#mensaje-grande");
    const s = m.querySelector("span");
    s.textContent = t;
    m.classList.remove("oculto");
    s.style.animation = "none"; void s.offsetWidth; s.style.animation = "";
  }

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
    const partes = String(CFG.titulo).trim().split(/\s+/);
    const titulo2 = partes.length > 1 ? partes.pop() : "";
    const textos = {
      titulo1: partes.join(" "), titulo2,
      salon: CFG.salon, total: LISTA.length, mensajeFinal: CFG.mensajeFinal,
      historia: CFG.historia ||
        "Hay " + LISTA.length + " Pokémon navideños escondidos en nuestra puerta. " +
        "Activa la cámara y apunta a las esferas para hacerlos aparecer.",
    };
    $$("[data-texto]").forEach((el) => { el.textContent = textos[el.dataset.texto]; });
  }

  function pintarPips() {
    $$("[data-pips]").forEach((cont) => {
      cont.innerHTML = "";
      LISTA.forEach((p) => {
        const s = document.createElement("span");
        s.className = "pip" + (atrapado(p.id) ? " lleno" : "");
        cont.appendChild(s);
      });
      if (LEG) {
        const s = document.createElement("span");
        s.className = "pip estrella" + (estado.legendario ? " lleno" : "");
        s.textContent = "⭐";
        cont.appendChild(s);
      }
    });
  }

  function actualizarProgreso() {
    $$(".progreso").forEach((el) => (el.textContent = estado.atrapados.length + "/" + LISTA.length));
    pintarPips();
    const total = LISTA.length + (LEG ? 1 : 0);
    const hechos = estado.atrapados.length + (LEG && estado.legendario ? 1 : 0);
    $("#anillo-valor").style.strokeDashoffset = String(326.7 * (1 - hechos / total));
    $("#btn-ir-medalla").classList.toggle("oculto", !misionCompleta());
    $("#btn-buscar-leg").classList.toggle("oculto", !faltaLegendario());
    $("#btn-saltar").classList.toggle("oculto", !faltaLegendario());
    $("#btn-seguir").classList.toggle("oculto", completo());
    Orbita.pintar();
  }

  function tarjeta(p, i) {
    const ok = esAtrapado(p);
    const b = document.createElement("button");
    b.className = "tarjeta" + (ok ? "" : " bloqueada") + (p.legendario ? " leg" : "");
    b.style.setProperty("--i", i);
    pintarColor(b, p);
    const n = document.createElement("span"); n.className = "num"; n.textContent = p.legendario ? "★" : num(p);
    const mini = document.createElement("div"); mini.className = "mini";
    const dib = dibujoDe(p);                      // bloqueado: se ve como silueta
    if (!ok) dib.alt = "";
    mini.appendChild(dib);
    if (p.imagen) mini.classList.add("con-imagen");
    const nombre = document.createElement("div"); nombre.className = "nombre";
    nombre.textContent = ok ? p.nombre : "???";
    b.append(n, mini, nombre);
    if (ok) {
      const t = document.createElement("div"); t.className = "tipos"; t.appendChild(chipsTipo(p.tipo, 2));
      b.appendChild(t);
      b.addEventListener("click", () => abrirFicha(p, false));
      inclinable(b);
    } else {
      b.disabled = true;
      const pista = p.legendario
        ? (completo() ? "¡Apunta la Poké-Cámara al QR grande de la puerta!" : "Atrapa a los " + LISTA.length + " Pokémon… y algo pasará.")
        : p.pista;
      if (pista) {
        const s = document.createElement("span"); s.className = "pista"; s.textContent = "Pista: " + pista;
        b.appendChild(s);
      }
    }
    return b;
  }

  // La carta se inclina en 3D y el brillo holográfico sigue al dedo
  function inclinable(el) {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = limitar((e.clientX - r.left) / r.width, 0, 1), y = limitar((e.clientY - r.top) / r.height, 0, 1);
      el.classList.add("inclinando");
      el.style.setProperty("--rx", ((0.5 - y) * 24).toFixed(1) + "deg");
      el.style.setProperty("--ry", ((x - 0.5) * 24).toFixed(1) + "deg");
      el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
    });
    const soltar = () => {
      el.classList.remove("inclinando");
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    };
    el.addEventListener("pointerleave", soltar);
    el.addEventListener("pointercancel", soltar);
    el.addEventListener("pointerup", soltar);
  }

  function pintarPokedex() {
    const grid = $("#grid");
    grid.innerHTML = "";
    LISTA.forEach((p, i) => grid.appendChild(tarjeta(p, i)));
    if (LEG) grid.appendChild(tarjeta(LEG, LISTA.length));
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
    $("#" + id).scrollTop = 0;
    document.body.dataset.pantalla = id;
    FX.poca(id === "camara" ? 25 : id === "foto" ? 0 : 70);
    if (id === "inicio") Orbita.iniciar(); else Orbita.parar();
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
      "(desde el enlace https). También puedes escanear las esferas con la cámara normal de tu celular.";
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
    soltarMira();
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
    return bases.some((b) => u.host === b.host && u.pathname.toLowerCase().startsWith(b.pathname.toLowerCase()));
  }

  // Convierte coordenadas del video a coordenadas de la pantalla (el video usa object-fit: cover)
  function aPantalla(puntos) {
    const r = video.getBoundingClientRect();
    const vw = video.videoWidth, vh = video.videoHeight;
    const s = Math.max(r.width / vw, r.height / vh);
    const ox = r.left + (r.width - vw * s) / 2, oy = r.top + (r.height - vh * s) / 2;
    const P = puntos.map((p) => ({ x: ox + p.x * s, y: oy + p.y * s }));
    const xs = P.map((p) => p.x), ys = P.map((p) => p.y);
    let lado = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      lado += Math.hypot(a.x - b.x, a.y - b.y);
    }
    return {
      x: xs.reduce((a, v) => a + v, 0) / P.length,
      y: ys.reduce((a, v) => a + v, 0) / P.length,
      lado: lado / P.length,
      caja: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)),
    };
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

  // La mira "se engancha" al código encontrado
  function fijarMira(pos) {
    const m = $("#mira");
    m.classList.add("fijada");
    const lado = Math.max(90, pos.caja * 1.3);
    m.style.left = pos.x + "px";
    m.style.top = pos.y + "px";
    m.style.width = m.style.height = lado + "px";
  }
  function soltarMira() {
    const m = $("#mira");
    m.classList.remove("fijada", "con-sprite");
    m.style.left = m.style.top = m.style.width = m.style.height = "";
  }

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
          : "¡Ese es el código de entrada! 😄 Ahora busca las esferas escondidas 👀");
      }
    }

    if (!p) {
      if (ahora - ultimaDeteccion > 700) {
        soltarMira();
        if (!encuentroActual) ocultarAR();
      }
      if (ahora - ultimaDeteccion > 9000 && ahora - ultimoMensaje > 9000) {
        ultimoMensaje = ahora;
        hud(faltaLegendario() ? "⭐ Apunta al QR GRANDE de la puerta" :
            "Acércate a las esferas: cada Pokémon tiene un código escondido 👀");
      }
      return;
    }

    ultimaDeteccion = ahora;
    const pos = aPantalla(res.puntos);
    fijarMira(pos);

    if (encuentroActual && encuentroActual !== p) return; // terminando otro encuentro
    const lim = Math.min(innerWidth, innerHeight);
    const tam = p.legendario ? limitar(pos.lado * 1.9, 200, lim * 0.8) : limitar(pos.lado * 1.7, 130, lim * 0.64);
    moverAR(pos.x, pos.y - tam * 0.15, tam);

    if (mostrando !== p.id) {
      if (esAtrapado(p)) {
        mostrarPokemon(p);
        Sonido.yaAtrapado();
        burbuja(p.legendario ? "¡Gracias por salvar la Navidad! ❄️" : "¡Feliz Navidad! 🎄 Ya estoy en tu Pokédex");
        hud(p.nombre + " ya está en tu Pokédex ✅");
      } else if (p.legendario) {
        invocarLegendario(p);
      } else {
        revelar(p);
      }
    }
  }

  function hud(t) { $("#hud-texto").textContent = t; }
  function hudInicial() {
    hud(faltaLegendario() ? "⭐ ¡Apunta al QR GRANDE de la puerta!" : "Apunta a una esfera de la puerta 🎄");
  }

  /* ---------------- El Pokémon en "realidad aumentada" ---------------- */
  const ar = $("#ar"), sprite = $("#sprite"), cuerpo = $("#sprite-cuerpo");
  const arPos = { x: innerWidth / 2, y: innerHeight / 2, tam: 160 };
  const arMeta = { x: innerWidth / 2, y: innerHeight / 2, tam: 160 };
  let mostrando = null, arVisible = false;

  // Mientras se lanza, el Pokémon se queda entre el cartel de arriba y la Pokébola de abajo
  let limEnc = null;
  const arCrudo = { x: arMeta.x, y: arMeta.y, tam: arMeta.tam };
  function moverAR(x, y, tam) {
    arCrudo.x = x; arCrudo.y = y; arCrudo.tam = tam;
    if (limEnc) {
      tam = Math.min(tam, (limEnc.abajo - limEnc.arriba) * 0.98);
      const yMin = limEnc.arriba + tam * 0.5;
      y = limitar(y, yMin, Math.max(yMin, limEnc.abajo - tam * 0.5));
    }
    arMeta.x = x; arMeta.y = y; arMeta.tam = tam;
    if (!arVisible) Object.assign(arPos, arMeta);
  }
  const reajustarAR = () => moverAR(arCrudo.x, arCrudo.y, arCrudo.tam);
  (function suavizar() {
    // Movimiento suave entre una detección y otra
    arPos.x += (arMeta.x - arPos.x) * 0.3;
    arPos.y += (arMeta.y - arPos.y) * 0.3;
    arPos.tam += (arMeta.tam - arPos.tam) * 0.2;
    if (arVisible) {
      const m = 12, t = arPos.tam;
      const x = limitar(arPos.x, m + t / 2, innerWidth - m - t / 2);
      // Durante el lanzamiento el nombre de arriba está oculto: manda el límite del encuentro
      const y = limEnc ? arPos.y : limitar(arPos.y, t * 0.9, innerHeight - t * 0.75);
      ar.style.width = ar.style.height = t + "px";
      ar.style.setProperty("--tam", t + "px");
      ar.style.transform = `translate(${x - t / 2}px, ${y - t / 2}px)`;
      arPos.vx = x; arPos.vy = y;
    }
    requestAnimationFrame(suavizar);
  })();

  function mostrarPokemon(p, silueta = false) {
    mostrando = p.id;
    cuerpo.innerHTML = "";
    const dib = dibujoDe(p);
    if (silueta) { dib.classList.add("silueta"); dib.alt = ""; }
    cuerpo.appendChild(dib);
    cuerpo.classList.toggle("con-imagen", !!p.imagen);
    ar.classList.toggle("legendario", !!p.legendario);
    pintarColor(ar, p);
    $("#placa-nombre").textContent = p.nombre;
    const pt = $("#placa-tipos");
    pt.innerHTML = "";
    pt.appendChild(chipsTipo(p.tipo, 1));
    $("#burbuja").classList.add("oculto");
    ar.classList.remove("oculto", "absorbido");
    arVisible = true;
    $("#mira").classList.add("con-sprite");
    sprite.getAnimations().forEach((a) => a.cancel());
    ar.classList.remove("materializa");
    void ar.offsetWidth;
    ar.classList.add("materializa");
    setTimeout(() => chispas(arPos.vx || arMeta.x, arPos.vy || arMeta.y, 16, p.legendario ? "#7FD8FF" : p.color, arPos.tam * 0.9), 280);
    vibrar(60);
  }

  function ocultarAR() {
    ar.classList.add("oculto");
    ar.classList.remove("materializa");
    arVisible = false;
    mostrando = null;
    $("#mira").classList.remove("con-sprite");
  }

  function burbuja(t) {
    const b = $("#burbuja");
    b.textContent = t;
    b.classList.remove("oculto");
  }

  /* ---------------- Encuentro ---------------- */
  let encuentroActual = null, capturando = false, sinCamara = false, turnoCine = 0;

  function abrirEncuentro(p, desdeEnlace = false, conSonido = true) {
    encuentroActual = p;
    sinCamara = desdeEnlace;
    $("#enc-sobre").textContent = p.legendario ? "¡Un Pokémon LEGENDARIO apareció!" : "¡Un Pokémon salvaje apareció!";
    $("#enc-nombre").textContent = p.nombre;
    const et = $("#enc-tipos");
    et.innerHTML = "";
    et.appendChild(chipsTipo(p.tipo));
    const enc = $("#encuentro");
    pintarColor(enc, p);
    enc.classList.toggle("leg", !!p.legendario);
    enc.classList.remove("oculto", "lanzado");
    const cartel = $("#enc-cartel");
    cartel.style.animation = "none"; void cartel.offsetWidth; cartel.style.animation = "";
    document.body.classList.add("con-encuentro");
    $("#btn-huir-texto").textContent = desdeEnlace ? "Ahora no" : "Seguir buscando";
    if (!p.legendario && conSonido) Sonido.aparece();
    Tiro.preparar(p);
  }

  // "¿Quién es ese Pokémon?": aparece como silueta y luego se revela a color
  let turnoRevelar = 0;
  async function revelar(p, desdeEnlace = false) {
    const turno = ++turnoRevelar;
    encuentroActual = p;
    sinCamara = desdeEnlace;
    const sigue = () => turno === turnoRevelar && encuentroActual === p;
    document.body.classList.add("con-encuentro");
    mostrarPokemon(p, true);
    ar.classList.add("revelando");
    $("#quien").classList.remove("oculto");
    Sonido.misterio();
    await espera(REDUCIDO ? 500 : 1500);
    if (!sigue()) return;
    destelloPantalla(450);
    const dib = cuerpo.firstElementChild;
    if (dib) { void dib.offsetWidth; dib.classList.remove("silueta"); }
    ar.classList.remove("revelando");
    $("#quien").classList.add("oculto");
    Sonido.revelar();
    vibrar([40, 40, 80]);
    chispas(arPos.vx || arMeta.x, arPos.vy || arMeta.y, 18, p.color, arPos.tam * 0.95);
    if (!REDUCIDO) sprite.animate([{ transform: "scale(1)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }],
      { duration: 450, easing: "cubic-bezier(.2,1.6,.4,1)" });
    await espera(550);
    if (!sigue()) return;
    abrirEncuentro(p, desdeEnlace, false);
  }

  // Cinemática del legendario: franjas de cine, ventisca, temblor… y aparece
  async function invocarLegendario(p) {
    const turno = ++turnoCine;
    encuentroActual = p;
    mostrando = p.id;
    const cine = $("#cine"), texto = $("#cine-texto");
    const sigue = () => turno === turnoCine && pantalla === "camara";
    texto.textContent = "";
    cine.classList.remove("oculto", "saliendo", "revelado");
    cine.querySelectorAll(".cine-oscuro, .cine-aurora").forEach((el) => el.getAnimations().forEach((a) => a.id === "revelar" && a.cancel()));
    document.body.classList.add("con-encuentro");
    Sonido.legendario();
    FX.ventisca(5500);
    vibrar([150, 80, 150, 80, 400]);
    temblor($("#camara"), 9);
    await espera(500);
    for (const ch of "Algo se acerca…") {
      if (!sigue()) return;
      texto.textContent += ch;
      await espera(60);
    }
    await espera(800);
    if (!sigue()) return;
    destelloPantalla(800);
    texto.textContent = "¡Pokémon legendario!";
    cine.classList.add("revelado");
    cine.querySelectorAll(".cine-oscuro, .cine-aurora").forEach((el) => {
      const a = el.animate([{ opacity: 1 }, { opacity: el.classList.contains("cine-oscuro") ? 0.3 : 0.45 }],
        { duration: 700, easing: "ease-out", fill: "forwards" });
      a.id = "revelar";
    });
    mostrarPokemon(p);
    chispas(arPos.vx || arMeta.x, arPos.vy || arMeta.y, 26, "#7FD8FF", 200);
    await espera(1900);
    if (!sigue()) return;
    cine.classList.add("saliendo");
    await espera(600);
    if (!sigue()) return;
    cine.classList.add("oculto");
    abrirEncuentro(p);
  }

  function cerrarCine() {
    turnoCine++;
    $("#cine").classList.add("oculto");
  }

  function cerrarEncuentro() {
    cerrarCine();
    turnoRevelar++;
    Tiro.quitar();
    $("#quien").classList.add("oculto");
    ar.classList.remove("revelando");
    $("#encuentro").classList.add("oculto");
    $("#fondo-encuentro").classList.add("oculto");
    $("#mensaje-grande").classList.add("oculto");
    document.body.classList.remove("con-encuentro");
    encuentroActual = null;
    if (sinCamara || pantalla !== "camara") ocultarAR();
    sinCamara = false;
    hudInicial();
  }

  /* ---------------- 🎯 Lanzar la Pokébola con el dedo ----------------
     Se arrastra la Pokébola y se suelta hacia arriba. La velocidad del dedo
     da la fuerza y la dirección. Si pasa cerca del Pokémon, ¡le pega!
     Cada fallo da más ayuda y, después de dos, aparece "Lanzar por mí". */
  const Tiro = (() => {
    const dock = $("#enc-dock"), bola = $("#bola-tiro"), pista = $("#enc-pista"), mano = $("#enc-mano");
    const btnAuto = $("#btn-auto"), nucleo = $("#diana-nucleo");
    let p = null, fase = "nada", fallos = 0, turno = 0, puntero = null;
    const pos = { x: 0, y: 0 };
    let agarre = { x: 0, y: 0 }, desfase = { x: 0, y: 0 }, muestras = [];
    let tMano = 0, tAuto = 0;

    const nombreBola = () => (p && p.legendario ? "la Master Ball" : "la Pokébola");
    // Hora del evento en el mismo reloj que performance.now() (algunos navegadores viejos usan otro)
    const reloj = (ev) => (ev && Math.abs(ev.timeStamp - performance.now()) < 3000 ? ev.timeStamp : performance.now());

    function reposo() {
      const b = $("#enc-base").getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 - 30 };
    }
    function colocar(x, y, extra = "") {
      pos.x = x; pos.y = y;
      bola.style.transform = T(x, y, extra);
    }
    function decir(t, aviso = false) {
      pista.textContent = t;
      pista.classList.remove("aviso");
      if (aviso) { void pista.offsetWidth; pista.classList.add("aviso"); }
    }
    function programarMano(ms) {
      clearTimeout(tMano);
      mano.classList.remove("activa");
      tMano = setTimeout(() => { if (fase === "lista") mano.classList.add("activa"); }, ms);
    }
    function objetivo() {
      const tam = arPos.tam || 160;
      return { x: arPos.vx || arMeta.x, y: (arPos.vy || arMeta.y) + tam * 0.06, tam };
    }

    // Zona libre para el Pokémon: entre el cartel de arriba y la Pokébola de abajo
    function medirLimites() {
      const c = $("#enc-cartel");
      limEnc = { arriba: c.offsetTop + c.offsetHeight + 14, abajo: dock.offsetTop + pista.offsetTop - 12 };
      reajustarAR();
    }

    function nuevaBola(conPop = true) {
      bola.innerHTML = "";
      bola.appendChild(nuevaPB(p.legendario ? "master" : ""));
      bola.classList.remove("oculto", "agarrada");
      const r = reposo();
      colocar(r.x, r.y);
      fase = "lista";
      if (conPop && !REDUCIDO) {
        bola.firstElementChild.animate([
          { transform: "scale(0) rotate(-200deg)", opacity: 0 },
          { transform: "scale(1.15) rotate(12deg)", opacity: 1, offset: 0.7 },
          { transform: "none", opacity: 1 },
        ], { duration: 480, easing: "cubic-bezier(.2,.8,.2,1)" });
      }
      programarMano(fallos ? 500 : 1300);
    }

    function preparar(nuevo) {
      p = nuevo;
      turno++;
      fallos = 0;
      clearTimeout(tAuto);
      btnAuto.classList.add("oculto");
      document.body.classList.add("con-tiro");
      decir("Desliza " + nombreBola() + " hacia arriba ☝️");
      medirLimites();
      nuevaBola();
      // Si en un rato no lo ha logrado, aparece la ayuda
      tAuto = setTimeout(() => { if (fase === "lista") btnAuto.classList.remove("oculto"); }, 10000);
    }

    function quitar() {
      turno++;
      fase = "nada";
      p = null;
      puntero = null;
      clearTimeout(tMano); clearTimeout(tAuto);
      mano.classList.remove("activa");
      bola.classList.add("oculto");
      bola.innerHTML = "";
      document.body.classList.remove("con-tiro");
      $$(".bola-vuelo.fallida").forEach((el) => el.remove());
      if (limEnc) { limEnc = null; if (!capturando) reajustarAR(); }
    }

    /* --- El dedo --- */
    dock.addEventListener("pointerdown", (e) => {
      if (fase !== "lista" || e.target.closest("button")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      Sonido.iniciar();
      puntero = e.pointerId;
      try { dock.setPointerCapture(puntero); } catch (err) {}
      fase = "agarrada";
      // Si se toca la bola se conserva el punto de agarre; si no, la bola salta bajo el dedo
      const cerca = Math.hypot(e.clientX - pos.x, e.clientY - pos.y) < 64;
      desfase = cerca ? { x: pos.x - e.clientX, y: pos.y - e.clientY } : { x: 0, y: -14 };
      muestras = [];
      bola.classList.add("agarrada");
      clearTimeout(tMano);
      mano.classList.remove("activa");
      Sonido.agarrar();
      vibrar(10);
      mover(e);
      agarre = { x: pos.x, y: pos.y };
    });
    dock.addEventListener("pointermove", (e) => { if (fase === "agarrada" && e.pointerId === puntero) mover(e); });
    dock.addEventListener("pointerup", (e) => { if (fase === "agarrada" && e.pointerId === puntero) soltar(e); });
    dock.addEventListener("pointercancel", (e) => {
      if (fase === "agarrada" && e.pointerId === puntero) { puntero = null; volverAReposo(); }
    });

    function mover(e) {
      const lista = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of lista.length ? lista : [e]) {
        muestras.push({
          x: limitar(ev.clientX + desfase.x, 24, innerWidth - 24),
          y: limitar(ev.clientY + desfase.y, 24, innerHeight - 24),
          t: reloj(ev),
        });
      }
      const ult = muestras[muestras.length - 1];
      while (muestras.length > 2 && ult.t - muestras[0].t > 160) muestras.shift();
      const inclina = limitar((ult.x - pos.x) * 1.4, -28, 28);
      colocar(ult.x, ult.y, `rotate(${inclina.toFixed(1)}deg) scale(1.08)`);
    }

    function volverAReposo(aviso) {
      fase = "volviendo";
      bola.classList.remove("agarrada");
      const r = reposo(), de = { x: pos.x, y: pos.y }, mi = turno;
      colocar(r.x, r.y);
      bola.animate([{ transform: T(de.x, de.y) }, { transform: T(r.x, r.y) }], { duration: 420, easing: "cubic-bezier(.2,1.4,.4,1)" })
        .finished.then(() => { if (mi === turno && fase === "volviendo") { fase = "lista"; programarMano(300); } }).catch(() => {});
      if (aviso) decir(aviso, true);
    }

    function soltar(e) {
      puntero = null;
      bola.classList.remove("agarrada");
      // Velocidad del dedo en los últimos ~110 ms (px por milisegundo)
      const ahora = reloj(e);
      const ventana = muestras.filter((m) => ahora - m.t <= 110);
      let vx = 0, vy = 0;
      if (ventana.length >= 2) {
        const a = ventana[0], b = ventana[ventana.length - 1];
        const dt = Math.max(14, b.t - a.t);
        vx = (b.x - a.x) / dt; vy = (b.y - a.y) / dt;
      }
      const r = reposo(), rapidez = Math.hypot(vx, vy);
      let dir = null, fuerza = 0;
      if (rapidez > 0.28 && vy < -0.2) {
        dir = { x: vx / rapidez, y: vy / rapidez }; fuerza = rapidez;
      } else if (r.y - pos.y > 80) {
        // La subió y la soltó despacito: un lanzamiento suave en la dirección en que la llevó
        const dx = pos.x - agarre.x, dy = pos.y - agarre.y, d = Math.hypot(dx, dy) || 1;
        if (dy < 0) { dir = { x: dx / d, y: dy / d }; fuerza = 0.25; }
      }
      if (!dir || dir.y > -0.3) {
        const movio = Math.hypot(pos.x - r.x, pos.y - r.y) > 26;
        volverAReposo(!movio ? "Arrastra " + nombreBola() + " y suéltala hacia arriba ☝️" :
          pos.y < r.y - 20 && Math.abs(pos.x - r.x) < r.y - pos.y ? "¡Más rápido! Desliza y suelta de golpe 💨" :
          "¡Desliza hacia ARRIBA, hacia el Pokémon! ☝️");
        return;
      }
      lanzarBola(pos.x, pos.y, dir, fuerza);
    }

    // ¿Le pega? Proyecta la línea del lanzamiento y mide qué tan cerca pasa del Pokémon
    function resolver(x0, y0, dir, fuerza, perfecto) {
      const o = objetivo();
      const rx = o.x - x0, ry = o.y - y0;
      const along = rx * dir.x + ry * dir.y;          // qué tan lejos queda, siguiendo la línea
      const perp = rx * dir.y - ry * dir.x;           // qué tan de lado pasa
      const alcance = 60 + Math.min(fuerza, 6) * 300;
      const radio = Math.max(o.tam * 0.55, along * 0.27) * (1 + 0.4 * fallos) * (p.legendario ? 1.15 : 1);
      const lado = { x: dir.x * along - rx, y: dir.y * along - ry };   // por dónde pasa respecto al centro
      if (perfecto || Math.hypot(rx, ry) < o.tam * 0.42) return { tipo: "acierto", o, lado: { x: 0, y: 0 } };
      if (along > 0 && Math.abs(perp) <= radio) {
        if (alcance >= along - radio * 0.5) return { tipo: "acierto", o, lado };
        return { tipo: "corto", o, alcance };
      }
      return { tipo: "lado", o, alcance: Math.max(220, along + o.tam * 0.9), along, lado };
    }

    // Vuelo en arco (curva de Bézier), girando, alejándose (se hace chiquita) y con estela
    function volar(cont, desde, haciaFn, op) {
      const mi = turno;
      return new Promise((listo) => {
        const t0 = performance.now();
        let paso = false;
        (function cuadro(ts) {
          if (mi !== turno) { listo(null); return; }
          const t = limitar((ts - t0) / op.dur, 0, 1);
          const u = 1 - Math.pow(1 - t, 2);
          const fin = haciaFn();
          const cx = desde.x + (fin.x - desde.x) * 0.5, cy = Math.min(desde.y, fin.y) - op.alto;
          const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
          const x = a * desde.x + b * cx + c * fin.x, y = a * desde.y + b * cy + c * fin.y;
          const s = 1 + (op.escFin - 1) * u;
          cont.style.transform = T(x, y, `rotate(${(op.giro * u).toFixed(1)}deg) scale(${s.toFixed(3)})`);
          if (op.desvanecer) cont.style.opacity = String(1 - limitar((t - 0.7) / 0.3, 0, 1));
          if (!REDUCIDO && Math.random() < 0.75) estela(x, y, s);
          if (op.alPasar && !paso && t >= op.alPasar.t) { paso = true; op.alPasar.fn(); }
          if (t < 1) requestAnimationFrame(cuadro); else listo({ x, y, s });
        })(t0);
      });
    }

    // Reacciones del Pokémon cuando falla el tiro
    function esquivar(lado) {
      Sonido.esquivar();
      if (REDUCIDO) return;
      const t = arPos.tam || 160, dx = lado * t * 0.24;
      cuerpo.animate([
        { transform: "translate(0, 0)" },
        { transform: `translate(${dx}px, ${-t * 0.12}px) rotate(${lado * 9}deg)`, offset: 0.35 },
        { transform: `translate(${dx}px, 0) rotate(0deg)`, offset: 0.6 },
        { transform: "translate(0, 0)" },
      ], { duration: 760, easing: "cubic-bezier(.3,.7,.4,1)" });
    }
    function reirse() {
      Sonido.esquivar();
      if (REDUCIDO) return;
      const t = arPos.tam || 160;
      cuerpo.animate([
        { transform: "translateY(0)" }, { transform: `translateY(${-t * 0.09}px)` }, { transform: "translateY(0)" },
        { transform: `translateY(${-t * 0.06}px)` }, { transform: "translateY(0)" },
      ], { duration: 620, easing: "ease-in-out" });
    }

    // Qué tan bueno fue el tiro: depende de qué tan chiquita estaba la diana al pegar
    function calificar(x, y) {
      const o = objetivo();
      const m = /matrix\(\s*([-\d.e]+)/.exec(getComputedStyle(nucleo).transform || "");
      const esc = m ? Math.abs(parseFloat(m[1])) : 1;
      if (Math.hypot(x - o.x, y - o.y) > esc * o.tam * 0.39 + o.tam * 0.09) return null;
      if (esc <= 0.45) return { nivel: 3, texto: "¡Excelente!", color: "#ff4d6d" };
      if (esc <= 0.72) return { nivel: 2, texto: "¡Genial!", color: "#ffcb45" };
      return { nivel: 1, texto: "¡Bien!", color: "#4ade80" };
    }

    async function lanzarBola(x0, y0, dir, fuerza, perfecto = false) {
      const res = resolver(x0, y0, dir, fuerza, perfecto);
      const mi = turno, poke = p, o = res.o;
      fase = "volando";
      clearTimeout(tMano); clearTimeout(tAuto);
      mano.classList.remove("activa");
      bola.classList.add("oculto");
      const cont = document.createElement("div");
      cont.className = "bola-vuelo";
      const pb = nuevaPB(poke.legendario ? "master" : "");
      cont.appendChild(pb);
      cont.style.transform = T(x0, y0);
      document.body.appendChild(cont);
      Sonido.lanzar();
      vibrar(15);
      const escFin = limitar((o.tam * 0.24) / 72, 0.5, 0.85);

      if (res.tipo === "acierto") {
        // ¡Le pega! Desde aquí ya nada puede interrumpir la captura
        capturando = true;
        $("#encuentro").classList.add("lanzado");
        const lim = o.tam * 0.28, largo = Math.hypot(res.lado.x, res.lado.y);
        const k = largo > 0 ? Math.min(largo * 0.6, lim) / largo : 0;
        const ox = res.lado.x * k, oy = res.lado.y * k;
        const fin = () => { const t = objetivo(); return { x: t.x + ox, y: t.y + oy }; };
        const f0 = fin(), d = Math.hypot(f0.x - x0, f0.y - y0);
        const r = await volar(cont, { x: x0, y: y0 }, fin,
          { dur: limitar(380 + d * 0.6, 520, 860), escFin, alto: limitar(d * 0.3, 60, 200), giro: 720 });
        if (!r) { cont.remove(); capturando = false; return; }
        const calif = calificar(r.x, r.y);
        quitar();
        capturar(poke, cont, pb, r.x, r.y, escFin, calif);
        return;
      }

      // ---- No le pegó ----
      fallos++;
      cont.classList.add("fallida");
      if (res.tipo === "corto") {
        const fin = { x: x0 + dir.x * res.alcance, y: y0 + dir.y * res.alcance };
        const prop = limitar(res.alcance / Math.max(1, Math.hypot(o.x - x0, o.y - y0)), 0.2, 1);
        const esc = 1 + (escFin - 1) * prop;
        const r = await volar(cont, { x: x0, y: y0 }, () => fin,
          { dur: limitar(300 + res.alcance * 0.7, 380, 700), escFin: esc, alto: limitar(res.alcance * 0.35, 40, 160), giro: 540 });
        if (!r) { cont.remove(); return; }
        Sonido.rebote();
        const lado = dir.x >= 0 ? 1 : -1;
        const S = (g) => `rotate(${g}deg) scale(${esc.toFixed(3)})`;
        await cont.animate([
          { transform: T(r.x, r.y, S(540)), opacity: 1 },
          { transform: T(r.x + lado * 28, r.y - 26 * esc, S(640)), opacity: 1, offset: 0.32 },
          { transform: T(r.x + lado * 52, r.y, S(740)), opacity: 1, offset: 0.58 },
          { transform: T(r.x + lado * 92, r.y, S(900)), opacity: 0 },
        ], { duration: 720, easing: "ease-out", fill: "forwards" }).finished.catch(() => {});
        if (mi !== turno) { cont.remove(); return; }
        Sonido.fallo();
        reirse();
        decir("¡Le faltó fuerza! Desliza más rápido 💪", true);
      } else {
        const fin = { x: limitar(x0 + dir.x * res.alcance, 24, innerWidth - 24), y: Math.max(-30, y0 + dir.y * res.alcance) };
        const u = limitar(res.along / res.alcance, 0, 1), tPasa = 1 - Math.sqrt(1 - u);
        const ladoEsquiva = res.lado.x > 0 ? -1 : 1;
        const r = await volar(cont, { x: x0, y: y0 }, () => fin, {
          dur: limitar(420 + res.alcance * 0.5, 560, 900), escFin: escFin * 0.6, alto: limitar(res.alcance * 0.22, 40, 170),
          giro: 900, desvanecer: true, alPasar: { t: Math.max(0, tPasa - 0.2), fn: () => esquivar(ladoEsquiva) },
        });
        if (!r) { cont.remove(); return; }
        Sonido.fallo();
        decir("¡Casi! Apunta directo al Pokémon 🎯", true);
      }
      cont.remove();
      if (mi !== turno) return;
      if (fallos >= 2) btnAuto.classList.remove("oculto");
      await espera(260);
      if (mi !== turno) return;
      Sonido.aparecerBola();
      nuevaBola();
    }

    function auto() {
      if (fase !== "lista" || !p) return;
      Sonido.iniciar();
      const r = reposo(), o = objetivo();
      const d = Math.hypot(o.x - r.x, o.y - r.y) || 1;
      decir("¡Allá va! 🎯");
      lanzarBola(r.x, r.y, { x: (o.x - r.x) / d, y: (o.y - r.y) / d }, 3, true);
    }

    addEventListener("resize", () => {
      if (!p) return;
      medirLimites();
      if (fase === "lista") { const r = reposo(); colocar(r.x, r.y); }
    });
    // Con teclado: Enter o Espacio lanzan
    document.addEventListener("keydown", (e) => {
      if (fase !== "lista" || (e.key !== "Enter" && e.key !== " ")) return;
      if (e.target.closest && e.target.closest("button, input, textarea")) return;
      e.preventDefault();
      auto();
    });

    return { preparar, quitar, auto };
  })();

  /* ---------------- Captura: la Pokébola atrapa al Pokémon ---------------- */
  async function capturar(p, cont, pb, ix, iy, esc, calif) {
    const S = (extra = "") => `${extra} scale(${esc.toFixed(3)})`;
    $("#encuentro").classList.add("oculto");
    $("#burbuja").classList.add("oculto");
    $("#mensaje-grande").classList.add("oculto");
    const tam = arPos.tam || 160;
    const tx = arPos.vx || innerWidth / 2, ty = arPos.vy || innerHeight / 2;

    // 1) ¡Golpe! Rebota hacia arriba del Pokémon dando una vuelta
    Sonido.impacto();
    vibrar(30);
    chispas(ix, iy, 12, "#ffffff", 80 * esc + 20);
    if (calif) {
      const el = document.createElement("div");
      el.className = "calif";
      el.style.setProperty("--c", calif.color);
      el.textContent = calif.texto;
      document.body.appendChild(el);
      const cx = limitar(ix, 120, innerWidth - 120), cy = Math.max(64, Math.max(70, ty - tam * 0.62 - 18) - 66);
      el.animate([
        { transform: T(cx, cy + 30, "scale(.3)"), opacity: 0 },
        { transform: T(cx, cy, "scale(1.15)"), opacity: 1, offset: 0.16 },
        { transform: T(cx, cy - 10, "scale(1)"), opacity: 1, offset: 0.72 },
        { transform: T(cx, cy - 40, "scale(.9)"), opacity: 0 },
      ], { duration: 1500, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" }).finished.then(() => el.remove());
      Sonido.calif(calif.nivel);
      if (calif.nivel === 3) estrellasVuelan(ix, iy);
    }
    const bx = tx + (ix - tx) * 0.4, by2 = Math.max(70, ty - tam * 0.62 - 18);
    await cont.animate([
      { transform: T(ix, iy, S("rotate(0deg)")) },
      { transform: T((ix + bx) / 2, Math.min(iy, by2) - 30, S("rotate(-220deg)")), offset: 0.6 },
      { transform: T(bx, by2, S("rotate(-360deg)")) },
    ], { duration: 440, easing: "cubic-bezier(.2,.75,.35,1)", fill: "forwards" }).finished;
    pb.classList.add("abierta");
    chispas(bx, by2, 10, "#ffffff", 70);

    // 2) Rayo rojo: el Pokémon se vuelve luz y entra a la bola
    Sonido.absorber();
    const rayo = document.createElement("div");
    rayo.className = "rayo";
    const largo = Math.hypot(tx - bx, ty - by2), ang = (Math.atan2(ty - by2, tx - bx) * 180) / Math.PI;
    rayo.style.width = largo + "px";
    rayo.style.transform = `translate(${bx}px, ${by2}px) rotate(${ang}deg)`;
    document.body.appendChild(rayo);
    rayo.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.5, offset: 0.25 }, { opacity: 1, offset: 0.4 },
      { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 760, fill: "both" });
    ar.classList.add("absorbido");
    const rojo = "brightness(.8) sepia(1) saturate(7) hue-rotate(-38deg) brightness(1.5)";
    await sprite.animate([
      { transform: "translate(0, 0) scale(1)", filter: "none", opacity: 1 },
      { transform: "translate(0, 0) scale(1.06)", filter: rojo, opacity: 1, offset: 0.35 },
      { transform: `translate(${bx - tx}px, ${by2 - ty}px) scale(.04)`, filter: rojo, opacity: 0.2 },
    ], { duration: 760, easing: "cubic-bezier(.55,0,.8,.45)", fill: "forwards" }).finished;
    rayo.remove();
    ar.classList.add("oculto");
    arVisible = false;
    pb.classList.remove("abierta");

    // 3) Cae al suelo y rebota
    const suelo = Math.min(ty + tam * 0.42, innerHeight - 130);
    const sombra = document.createElement("div");
    sombra.className = "suelo-sombra";
    document.body.appendChild(sombra);
    sombra.animate([
      { transform: `translate(${bx}px, ${suelo + 36 * esc}px) scale(${0.3 * esc})`, opacity: 0.2 },
      { transform: `translate(${bx}px, ${suelo + 36 * esc}px) scale(${esc * 1.2})`, opacity: 1 },
    ], { duration: 420, fill: "both" });
    await cont.animate([
      { transform: T(bx, by2, S()), easing: "cubic-bezier(.5,0,1,.5)" },
      { transform: T(bx, suelo, S()), offset: 0.55, easing: "cubic-bezier(0,.5,.5,1)" },
      { transform: T(bx, suelo - 34, S()), offset: 0.75, easing: "cubic-bezier(.5,0,1,.5)" },
      { transform: T(bx, suelo, S()), offset: 0.9, easing: "cubic-bezier(0,.5,.5,1)" },
      { transform: T(bx, suelo - 8, S()), offset: 0.95 },
      { transform: T(bx, suelo, S()) },
    ], { duration: 680, fill: "forwards" }).finished;
    Sonido.rebote();

    // 4) Se menea… (con un tiro excelente basta un meneo: ¡captura crítica!)
    const meneos = calif && calif.nivel === 3 ? 1 : 3;
    pb.style.transformOrigin = "50% 88%";
    for (let i = 0; i < meneos; i++) {
      await espera(i === 0 ? 380 : 440);
      pb.classList.add("brilla");
      Sonido.meneo();
      vibrar(25);
      await pb.animate([
        { transform: "rotate(0)" }, { transform: "rotate(-26deg)" }, { transform: "rotate(22deg)" },
        { transform: "rotate(-8deg)" }, { transform: "rotate(0)" },
      ], { duration: 540, easing: "ease-in-out" }).finished;
      pb.classList.remove("brilla");
    }

    // 5) ¡Clic! Atrapado
    await espera(320);
    pb.classList.add("cerrada");
    Sonido.atrapado();
    vibrar([60, 60, 140]);
    estrellasVuelan(bx, suelo);
    chispas(bx, suelo, 18, "#FFCB45", 140);
    FX.confeti(bx, suelo, 150);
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
      await espera(2500);
    } else {
      mensajeGrande(meneos === 1 ? "¡Captura crítica!" : "¡Atrapado!");
      await espera(1500);
    }
    cont.animate([{ opacity: 1 }, { opacity: 0, transform: T(bx, suelo, `scale(${(esc * 0.3).toFixed(3)})`) }], { duration: 260, fill: "forwards" })
      .finished.then(() => cont.remove());
    sombra.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).finished.then(() => sombra.remove());
    $("#mensaje-grande").classList.add("oculto");

    $("#fondo-encuentro").classList.add("oculto");
    document.body.classList.remove("con-encuentro");
    limEnc = null;
    encuentroActual = null;
    mostrando = p.id; // ya está dentro de la Pokébola: no reaparece hasta dejar de apuntar
    sinCamara = false;
    capturando = false;
    abrirFicha(p, nuevo);
  }

  /* ---------------- Ficha: el aparato Pokédex ---------------- */
  let accionFicha = null;
  function abrirFicha(p, nuevo) {
    const caja = $("#ficha-caja");
    caja.classList.toggle("legendaria", !!p.legendario);
    pintarColor(caja, p);
    $("#ficha-num").textContent = num(p);
    const img = $("#ficha-img"); img.innerHTML = ""; img.appendChild(dibujoDe(p));
    if (nuevo && !REDUCIDO) {
      img.firstElementChild.animate([
        { transform: "scale(0) rotate(-25deg)", opacity: 0 },
        { transform: "scale(1.2) rotate(6deg)", opacity: 1, offset: 0.6 },
        { transform: "scale(1) rotate(0)", opacity: 1 },
      ], { duration: 700, delay: 250, easing: "cubic-bezier(.2,.9,.3,1.2)", fill: "backwards" });
    }
    $("#ficha-nombre").textContent = p.nombre;
    const ft = $("#ficha-tipos"); ft.innerHTML = ""; ft.appendChild(chipsTipo(p.tipo));
    $("#ficha-desc").textContent = p.descripcion;
    $("#ficha-nuevo").classList.toggle("oculto", !nuevo);

    // Estadísticas con barras que se llenan
    const st = $("#ficha-stats");
    st.innerHTML = "";
    const barras = [];
    stats(p).forEach(([nombre, valor]) => {
      const fila = document.createElement("div"); fila.className = "stat";
      const n = document.createElement("span"); n.textContent = nombre;
      const b = document.createElement("span"); b.className = "barra";
      const i = document.createElement("i"); b.appendChild(i);
      const v = document.createElement("span"); v.className = "valor"; v.textContent = "0";
      fila.append(n, b, v);
      st.appendChild(fila);
      barras.push([i, v, valor]);
    });
    setTimeout(() => {
      barras.forEach(([i, v, valor]) => {
        i.style.width = valor + "%";
        const t0 = performance.now();
        (function contar(ts) {
          const k = Math.min(1, (ts - t0) / 1000);
          v.textContent = Math.round(valor * (1 - Math.pow(1 - k, 3)));
          if (k < 1) requestAnimationFrame(contar);
        })(t0);
      });
    }, 350);

    // ¿Qué sigue? Buscar al legendario, recibir la medalla o seguir buscando
    const avisoF = $("#ficha-aviso"), accion = $("#ficha-accion");
    avisoF.classList.add("oculto");
    accion.classList.add("oculto");
    accionFicha = null;
    if (nuevo && !p.legendario && faltaLegendario()) {
      avisoF.textContent = "🌨️ ¡Completaste la Pokédex! Pero… la puerta empezó a temblar. " +
                           "Apunta la Poké-Cámara al QR GRANDE de la puerta.";
      avisoF.classList.remove("oculto");
      accion.textContent = "⭐ ¡Buscar al legendario!";
      accionFicha = buscarLegendario;
    } else if (nuevo && misionCompleta()) {
      accion.textContent = "🏅 ¡Recibir mi medalla!";
      accionFicha = () => ir("medalla");
    }
    if (accionFicha) accion.classList.remove("oculto");
    $("#ficha-cerrar").textContent = accionFicha ? "Después" : (pantalla === "camara" ? "Seguir buscando" : "Cerrar");
    $("#ficha").classList.remove("oculto");
    $("#ficha-caja").scrollTop = 0;

    // La lente azul parpadea mientras la Pokédex "habla"
    const lente = $("#ficha-lente");
    if (nuevo) {
      Sonido.pokedex();
      lente.classList.add("hablando");
      const texto = p.nombre + ". " + (p.legendario ? "Pokémon legendario. " : "Pokémon tipo " + p.tipo + ". ") + p.descripcion;
      const hablo = Voz.decir(texto, () => lente.classList.add("hablando"), () => lente.classList.remove("hablando"));
      if (!hablo) setTimeout(() => lente.classList.remove("hablando"), 1500);
    }
  }
  function cerrarFicha() {
    Voz.callar();
    $("#ficha-lente").classList.remove("hablando");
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
    const atras = $("#moneda-atras");
    atras.innerHTML = "";
    if (LEG && estado.legendario) atras.appendChild(dibujoDe(LEG)); else atras.textContent = "🎄";
    if (estado.nombre) mostrarCertificado(false);
    else {
      $("#form-nombre").classList.remove("oculto");
      $("#certificado").classList.add("oculto");
      $("#btn-foto").classList.add("oculto");
      $("#btn-fama").classList.add("oculto");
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
    $("#btn-fama").classList.remove("oculto");
    if (celebrar) { FX.confeti(innerWidth / 2, innerHeight * 0.4, 200); Sonido.atrapado(); }
  }

  /* ---------------- 📸 Foto recuerdo con tu equipo ---------------- */
  const Foto = (() => {
    const lz = $("#foto-lienzo"), cx = lz.getContext("2d");
    const W = 1080, H = 1350;
    lz.width = W; lz.height = H;
    const vid = $("#foto-video");
    const FUENTE = '"Fredoka", "Nunito", system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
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
      g.fillStyle = "#E3263C";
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

    function texto(t, x, y, tam, color, maxW, peso = 700, borde = null) {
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
      cx.shadowColor = dorada ? "#FFCB45" : "rgba(0,0,0,.45)";
      cx.shadowBlur = dorada ? 40 : 16;
      const g = cx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.6, p.color); g.addColorStop(1, oscuro(p.color));
      cx.fillStyle = g;
      cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill();
      cx.shadowBlur = 0;
      cx.lineWidth = dorada ? 12 : 8;
      cx.strokeStyle = dorada ? "#FFCB45" : "#fff";
      cx.stroke();
      const im = imgs[p.id];
      if (im && im.complete && im.naturalWidth) {
        const c = recorteDe(im);
        const s = Math.min((r * 1.7) / c.w, (r * 1.7) / c.h);
        cx.drawImage(im, c.x, c.y, c.w, c.h, x - (c.w * s) / 2, y - (c.h * s) / 2, c.w * s, c.h * s);
      } else {
        cx.font = `${Math.round(r * 1.05)}px ${FUENTE}`;
        cx.textAlign = "center"; cx.textBaseline = "middle";
        cx.fillText(p.emoji, x, y + r * 0.06);
      }
      cx.restore();
    }

    function pintar(ts = 0) {
      // Fondo: la cámara (en espejo si es la frontal)
      cx.fillStyle = "#141b4d"; cx.fillRect(0, 0, W, H);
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
      cx.lineWidth = 8; cx.strokeStyle = "#FFCB45"; cx.strokeRect(48, 48, W - 96, H - 96);

      // Guirnalda de luces
      cx.lineWidth = 4; cx.strokeStyle = "#1d3a2c";
      cx.beginPath(); cx.moveTo(52, 205); cx.quadraticCurveTo(W / 2, 300, W - 52, 205); cx.stroke();
      const colores = ["#ff4d4d", "#FFCB45", "#7FD8FF", "#5be37a", "#ff8fab"];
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
      gr.addColorStop(0, "#f0364c"); gr.addColorStop(1, "#a10f26");
      cx.fillStyle = gr;
      rectRedondo(W / 2 - 420, 72, 840, 120, 40); cx.fill();
      cx.restore();
      cx.lineWidth = 6; cx.strokeStyle = "#fff";
      rectRedondo(W / 2 - 420, 72, 840, 120, 40); cx.stroke();
      texto(CFG.titulo, W / 2, 134, 66, "#FFCB45", 780, 700, "#7a0c1d");

      // Cartel de abajo con el nombre
      cx.save();
      cx.shadowColor = "rgba(0,0,0,.4)"; cx.shadowBlur = 18;
      cx.fillStyle = "#FFF8EE";
      rectRedondo(80, H - 270, W - 160, 190, 36); cx.fill();
      cx.restore();
      cx.lineWidth = 6; cx.strokeStyle = "#F2A516";
      rectRedondo(80, H - 270, W - 160, 190, 36); cx.stroke();
      texto("🏆 " + (estado.nombre || "Entrenador Pokémon"), W / 2, H - 220, 56, "#2a4fb0", W - 240);
      texto(estado.legendario ? "Maestro Pokémon Legendario" : "Maestro Pokémon Navideño", W / 2, H - 160, 38, "#E3263C", W - 240, 600);
      texto(CFG.salon + " · Navidad " + new Date().getFullYear(), W / 2, H - 112, 32, "#333", W - 240, 500);

      // El equipo posando alrededor, como stickers (de arriba hacia abajo para que se encimen bien)
      const pose = [];
      LISTA.forEach((p, i) => { if (atrapado(p.id) && i < PUESTOS.length) pose.push([p, PUESTOS[i], i]); });
      if (LEG && estado.legendario) pose.push([LEG, PUESTO_LEG, 9]);
      pose.sort((a, b) => a[1][1] - b[1][1]).forEach(([p, pu, i]) => ponerPegatina(p, pu, ts, i));
    }

    // Dónde posa cada Pokémon: x, y (fracción de la foto), tamaño (fracción del ancho), giro
    const PUESTOS = [
      [0.20, 0.69, 0.31, -5], [0.165, 0.31, 0.23, -8], [0.14, 0.52, 0.23, 6],
      [0.86, 0.52, 0.23, -6], [0.50, 0.745, 0.19, 0], [0.80, 0.70, 0.30, 4],
      [0.36, 0.26, 0.15, -6], [0.64, 0.26, 0.15, 6],
    ];
    const PUESTO_LEG = [0.80, 0.29, 0.31, 8];
    const pegs = {};

    // Caja del dibujo dentro de la imagen (las imágenes son cuadradas, con aire alrededor)
    function recorteDe(im) {
      if (im._caja) return im._caja;
      const c = document.createElement("canvas");
      const k = 160 / Math.max(im.naturalWidth, im.naturalHeight);
      c.width = Math.max(1, Math.round(im.naturalWidth * k));
      c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(im, 0, 0, c.width, c.height);
      let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
      try {
        const d = g.getImageData(0, 0, c.width, c.height).data;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
          if (d[(y * c.width + x) * 4 + 3] > 16) {
            if (x < x0) x0 = x; if (x > x1) x1 = x;
            if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
        }
      } catch (e) { x1 = -1; }
      if (x1 < 0) return (im._caja = { x: 0, y: 0, w: im.naturalWidth, h: im.naturalHeight });
      x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1);
      x1 = Math.min(c.width - 1, x1 + 1); y1 = Math.min(c.height - 1, y1 + 1);
      return (im._caja = { x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: (y1 - y0 + 1) / k });
    }

    // Convierte la imagen en un sticker: borde blanco + sombra (se calcula una sola vez)
    function pegatina(p, caja) {
      const clave = p.id + "@" + caja;
      if (pegs[clave]) return pegs[clave];
      const im = imgs[p.id];
      if (!im || !im.complete || !im.naturalWidth) return null;
      const rc = recorteDe(im);
      const e = Math.min(caja / rc.w, caja / rc.h);
      const w = Math.round(rc.w * e), h = Math.round(rc.h * e);
      const b = Math.max(6, Math.round(caja * 0.032)), m = b + 34;
      const sil = document.createElement("canvas"); sil.width = w; sil.height = h;
      const sg = sil.getContext("2d");
      sg.drawImage(im, rc.x, rc.y, rc.w, rc.h, 0, 0, w, h);
      sg.globalCompositeOperation = "source-in";
      sg.fillStyle = "#fff"; sg.fillRect(0, 0, w, h);
      const st = document.createElement("canvas"); st.width = w + 2 * b; st.height = h + 2 * b;
      const tg = st.getContext("2d");
      for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; tg.drawImage(sil, b + Math.cos(a) * b, b + Math.sin(a) * b); }
      tg.drawImage(im, rc.x, rc.y, rc.w, rc.h, b, b, w, h);
      const c = document.createElement("canvas"); c.width = st.width + 2 * m; c.height = st.height + 2 * m;
      const g = c.getContext("2d");
      g.shadowColor = p.legendario ? "rgba(255, 203, 69, .95)" : "rgba(0, 0, 0, .42)";
      g.shadowBlur = p.legendario ? 34 : 18;
      g.shadowOffsetY = p.legendario ? 0 : 10;
      g.drawImage(st, m, m);
      return (pegs[clave] = c);
    }

    function ponerPegatina(p, [fx, fy, ft, giro], ts, i) {
      const caja = Math.round(W * ft);
      const x = W * fx, y = H * fy + Math.sin(ts / 520 + i * 1.7) * 7;
      const peg = pegatina(p, caja);
      if (!peg) { insignia(p, x, y, caja * 0.36, !!p.legendario); return; }
      cx.save();
      cx.translate(x, y);
      cx.rotate((giro * Math.PI) / 180 + Math.sin(ts / 900 + i) * 0.02);
      cx.drawImage(peg, -peg.width / 2, -peg.height / 2);
      cx.restore();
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
        Sonido.pip();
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
    moverAR(innerWidth / 2, innerHeight * 0.4, Math.min(250, innerWidth * 0.62));
    revelar(p, true);
  }

  /* ---------------- Órbita: los Pokémon giran alrededor de la Pokébola ---------------- */
  const Orbita = (() => {
    const cont = $("#orbita");
    let items = [], vivo = false, firma = "";
    function pintar() {
      const todos = LISTA.concat(LEG ? [LEG] : []);
      const f = todos.map((p) => p.id + (esAtrapado(p) ? 1 : 0)).join();
      if (f === firma) return;
      firma = f;
      cont.innerHTML = "";
      items = todos.map((p) => {
        const el = document.createElement("div");
        const ok = esAtrapado(p);
        el.className = "orb" + (ok ? "" : " misterio") + (p.legendario ? " leg" : "");
        pintarColor(el, p);
        const d = dibujoDe(p);
        if (!ok) d.alt = "";
        el.appendChild(d);
        cont.appendChild(el);
        return el;
      });
      if (!vivo) cuadro(performance.now(), true);
    }
    function cuadro(ts, unaVez) {
      if (!vivo && !unaVez) return;
      const n = items.length;
      const rx = Math.min(165, (innerWidth - 74) / 2), ry = 48;
      const vel = REDUCIDO ? 0 : 0.42;
      items.forEach((el, i) => {
        const a = (ts / 1000) * vel + (i / n) * Math.PI * 2;
        const s = Math.sin(a), c = Math.cos(a), k = (s + 1) / 2;   // k = 1 delante, 0 detrás
        el.style.transform = `translate(${(c * rx).toFixed(1)}px, ${(s * ry + 6).toFixed(1)}px) scale(${(0.62 + 0.45 * k).toFixed(3)})`;
        el.style.zIndex = s > 0 ? 6 : 1;
        el.style.opacity = (0.45 + 0.55 * k).toFixed(2);
      });
      if (!unaVez) requestAnimationFrame(cuadro);
    }
    return {
      pintar,
      iniciar() { if (!vivo) { vivo = true; requestAnimationFrame(cuadro); } },
      parar() { vivo = false; },
    };
  })();

  // Tocar la Pokébola de la portada: se menea y suelta chispas
  $(".hero-bola").addEventListener("click", () => {
    Sonido.iniciar();
    Sonido.pokedex();
    const pb = $(".hero-bola > .pb");
    const r = pb.getBoundingClientRect();
    chispas(r.left + r.width / 2, r.top + r.height / 2, 16, "#FFCB45", 130);
    pb.animate([{ transform: "rotate(0)" }, { transform: "rotate(-18deg)" }, { transform: "rotate(14deg)" },
      { transform: "rotate(-6deg)" }, { transform: "rotate(0)" }], { duration: 600, easing: "ease-in-out" });
    vibrar(30);
  });

  /* ---------------- Cielo, Pokébolas e intro ---------------- */
  function prepararEscena() {
    const gen = (n) => Array.from({ length: n }, () =>
      `${(Math.random() * 100).toFixed(2)}vw ${(Math.random() * 72).toFixed(2)}vh 0 ${Math.random() < 0.15 ? 1 : 0}px ` +
      `rgba(255,255,255,${(0.35 + Math.random() * 0.65).toFixed(2)})`).join(",");
    $(".estrellas.e1").style.boxShadow = gen(70);
    $(".estrellas.e2").style.boxShadow = gen(50);
    $(".hero-pb").replaceWith(nuevaPB());
  }

  function entradaHero() {
    if (REDUCIDO) return;
    Array.from($(".hero").children).forEach((el, i) => {
      el.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }],
        { duration: 600, delay: 80 + i * 70, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
    });
  }

  /* ---------------- Intro: tocar la Pokébola y que se abra ----------------
     Pantalla de inicio: la Pokébola espera un toque (eso también enciende el sonido).
     Se aprieta, se menea, se carga de energía, se abre con un destello y
     los Pokémon salen volando como luces. Luego aparece la portada. */
  function intro(alTerminar) {
    const el = $("#intro");
    const conEnlace = !!idDesdeTexto(location.search);
    let visto = false;
    try { visto = sessionStorage.getItem("pokecam-intro") === "1"; } catch (e) {}
    if (REDUCIDO || (visto && !conEnlace)) { el.remove(); entradaHero(); alTerminar(); return; }
    const corta = visto || conEnlace;
    if (conEnlace) {
      $("#intro-sobre").textContent = "¡Encontraste una esfera!";
      $("#intro-toca").textContent = "¡Un Pokémon te espera! Toca la Pokébola";
    }
    document.body.classList.add("con-intro");
    el.classList.remove("oculto");
    const bola = $("#intro-bola"), ib = $("#ib"), arriba = $("#ib-arriba"), boton = $("#ib-boton");
    const anima = (elem, kf, op) => elem.animate(kf, op).finished.catch(() => {});
    let empezo = false, saltado = false, terminado = false;

    async function terminar() {
      if (terminado) return;
      terminado = true;
      const flash = $("#intro-flash");
      await anima(flash, [{ opacity: getComputedStyle(flash).opacity }, { opacity: 1 }], { duration: saltado ? 160 : 240, fill: "forwards" });
      document.body.classList.remove("con-intro");
      entradaHero();
      alTerminar();
      await anima(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 560, easing: "ease-out", fill: "forwards" });
      el.remove();
    }

    // Chispas de luz que la Pokébola "absorbe" al cargarse
    function absorber(cx, cy, tam) {
      for (let i = 0; i < 18; i++) {
        const d = document.createElement("div");
        d.className = "chispa";
        d.style.setProperty("--c", i % 3 ? "#7FD8FF" : "#FFCB45");
        document.body.appendChild(d);
        const ang = Math.random() * Math.PI * 2, r = tam * (0.9 + Math.random() * 0.8);
        d.animate([
          { transform: `translate(${cx + Math.cos(ang) * r}px, ${cy + Math.sin(ang) * r}px) scale(1.4)`, opacity: 0 },
          { opacity: 1, offset: 0.3 },
          { transform: `translate(${cx}px, ${cy}px) scale(.2)`, opacity: 0.9 },
        ], { duration: 520, delay: i * 22, easing: "cubic-bezier(.55,0,.9,.4)", fill: "both" }).finished.then(() => d.remove());
      }
    }

    // Los Pokémon salen volando como siluetas de luz
    function escapan(cx, cy) {
      const lista = LISTA.slice(0, 8);
      const n = lista.length, lejos = Math.max(innerWidth, innerHeight) * 0.8;
      lista.forEach((p, i) => {
        const im = dibujoDe(p);
        im.alt = "";
        im.classList.add("intro-poke");
        el.appendChild(im);
        const ang = -Math.PI / 2 + (i - (n - 1) / 2) * (Math.PI * 1.5 / Math.max(1, n - 1)) + (Math.random() - 0.5) * 0.25;
        const mx = cx + Math.cos(ang) * lejos * 0.42, my = cy + Math.sin(ang) * lejos * 0.42 - 40;
        const fx = cx + Math.cos(ang) * lejos, fy = cy + Math.sin(ang) * lejos;
        const giro = (Math.random() < 0.5 ? -1 : 1) * (200 + Math.random() * 200);
        im.animate([
          { transform: T(cx, cy, "scale(.1) rotate(0deg)"), opacity: 0 },
          { transform: T((cx + mx) / 2, (cy + my) / 2 - 30, "scale(.9) rotate(" + giro * 0.3 + "deg)"), opacity: 1, offset: 0.18 },
          { transform: T(mx, my, "scale(1.1) rotate(" + giro * 0.6 + "deg)"), opacity: 1, offset: 0.5 },
          { transform: T(fx, fy, "scale(.7) rotate(" + giro + "deg)"), opacity: 0 },
        ], { duration: 1500, delay: 60 + i * 110, easing: "cubic-bezier(.25,.7,.4,1)", fill: "both" }).finished.then(() => im.remove());
        setTimeout(() => Sonido.escapa(i), 60 + i * 110);
      });
    }

    async function empezar() {
      if (empezo) return;
      empezo = true;
      Sonido.iniciar();
      try { sessionStorage.setItem("pokecam-intro", "1"); } catch (e) {}
      el.classList.add("empezo");
      $("#intro-saltar").classList.remove("oculto");
      vibrar(20);

      // 1) Se aprieta el botón
      Sonido.click();
      await anima(ib, [{ transform: "scale(1)" }, { transform: "scale(.9, .86)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }],
        { duration: 340, easing: "ease-out" });
      if (saltado) return;

      // 2) Se menea (tres veces; una sola si es la versión corta)
      for (let i = 0, n = corta ? 1 : 3; i < n; i++) {
        boton.classList.add("brilla");
        Sonido.meneo();
        vibrar(18);
        await anima(ib, [{ transform: "rotate(0)" }, { transform: "rotate(-17deg)" }, { transform: "rotate(13deg)" },
          { transform: "rotate(-5deg)" }, { transform: "rotate(0)" }], { duration: 480, easing: "ease-in-out" });
        boton.classList.remove("brilla");
        if (saltado) return;
        await espera(110);
      }

      // 3) Se carga de energía: tiembla, brilla y absorbe chispas
      const r = bola.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      Sonido.carga();
      el.classList.add("cargando");
      absorber(cx, cy, r.width);
      await anima(ib, [
        { transform: "translate(0, 0) scale(1)" }, { transform: "translate(-3px, 2px) scale(1.02)" },
        { transform: "translate(3px, -2px) scale(1.03)" }, { transform: "translate(-2px, -3px) scale(1.04)" },
        { transform: "translate(2px, 3px) scale(1.05)" }, { transform: "translate(0, 0) scale(1.06)" },
      ], { duration: corta ? 400 : 620, easing: "linear", fill: "forwards" });
      if (saltado) return;

      // 4) ¡Se abre!
      Sonido.abrir();
      vibrar([30, 40, 90]);
      el.classList.remove("cargando");
      el.classList.add("abierta");
      anima(arriba, [
        { transform: "translateY(0) rotateX(0deg) rotate(0deg)" },
        { transform: "translateY(-92%) rotateX(62deg) rotate(-9deg)", offset: 0.6 },
        { transform: "translateY(-80%) rotateX(54deg) rotate(-6deg)" },
      ], { duration: 620, easing: "cubic-bezier(.2,.9,.3,1)", fill: "forwards" });
      anima($("#ib-haz"), [{ opacity: 0, transform: "scaleY(0)" }, { opacity: 1, transform: "scaleY(1)", offset: 0.25 },
        { opacity: 0.85, transform: "scaleY(1.05)", offset: 0.7 }, { opacity: 0, transform: "scaleY(1.1)" }],
        { duration: 1900, easing: "ease-out", fill: "forwards" });
      anima($("#ib-luz"), [{ opacity: 0, transform: "scaleY(.2)" }, { opacity: 1, transform: "scaleY(1.15)" }], { duration: 260, fill: "forwards" });
      anima($("#ib-destello"), [{ transform: "scale(0)", opacity: 1 }, { transform: "scale(16)", opacity: 0.95, offset: 0.5 },
        { transform: "scale(26)", opacity: 0 }], { duration: 1100, easing: "cubic-bezier(.2,.8,.2,1)" });
      anima($("#intro-flash"), [{ opacity: 0 }, { opacity: 0.75, offset: 0.15 }, { opacity: 0 }], { duration: 650 });
      chispas(cx, cy, 26, "#FFCB45", r.width * 1.15);
      chispas(cx, cy, 16, "#7FD8FF", r.width * 0.9);
      await espera(160);
      if (saltado) return;

      // 5) Los Pokémon salen volando (en la versión del enlace, directo al Pokémon)
      if (!conEnlace) {
        escapan(cx, cy - r.height * 0.1);
        const msg = $("#intro-msg");
        msg.innerHTML = "¡Los Pokémon escaparon!<small>Encuéntralos en nuestra puerta</small>";
        msg.classList.remove("oculto");
        if (!corta) Voz.decir("¡Los Pokémon escaparon! Encuéntralos en nuestra puerta.");
        await espera(corta ? 1100 : 2300);
      } else {
        await espera(420);
      }
      if (!saltado) terminar();
    }

    bola.addEventListener("click", (e) => { e.stopPropagation(); empezar(); });
    el.addEventListener("click", (e) => { if (!e.target.closest("#intro-saltar")) empezar(); });
    $("#intro-saltar").addEventListener("click", (e) => { e.stopPropagation(); saltado = true; Voz.callar(); terminar(); });
  }

  /* ---------------- 🏆 Salón de la Fama ---------------- */
  const Fama = (() => {
    const cont = $("#fama"), esc = $("#fama-escenario"), cartel = $("#fama-cartel"), final = $("#fama-final");
    let turno = 0, alTerminar = null;

    function crear(p, tam) {
      const el = document.createElement("div");
      el.className = "fama-poke" + (p.legendario ? " leg" : "");
      el.style.width = el.style.height = tam + "px";
      pintarColor(el, p);
      el.appendChild(dibujoDe(p));
      esc.appendChild(el);
      return el;
    }
    function pedestal(x, y, w) {
      const d = document.createElement("div");
      d.className = "fama-pedestal";
      d.style.width = w + "px";
      d.style.transform = T(x, y);
      esc.prepend(d);
      d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: "both" });
    }
    function anunciar(texto, color) {
      cartel.textContent = texto;
      cartel.style.setProperty("--c", color || "rgba(255,255,255,.5)");
      cartel.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1)" }],
        { duration: 320, easing: "cubic-bezier(.2,1.5,.4,1)", fill: "both" });
    }
    const apagarCartel = () => cartel.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" });

    async function mostrar(listo) {
      const t = ++turno;
      const sigue = () => t === turno;
      alTerminar = listo || null;
      esc.innerHTML = "";
      cartel.textContent = "";
      final.classList.add("oculto");
      $("#fama-listo").classList.add("oculto");
      $("#fama-saltar").classList.remove("oculto");
      $("#fama-sub").textContent = "El equipo de " + (estado.nombre || "Entrenador");
      cont.classList.remove("oculto");
      document.body.classList.add("con-fama");
      Sonido.iniciar();
      Sonido.fanfarria();

      const W = innerWidth, H = innerHeight;
      const equipo = LISTA.filter((p) => atrapado(p.id));
      const cols = 3, filas = Math.max(1, Math.ceil(equipo.length / cols));
      const s = Math.min(W / 3.3, H * 0.12, 120);                   // tamaño final en la fila
      const yFila = (f) => H * 0.55 + f * s * 1.02;
      const grande = Math.min(W * 0.56, H * 0.27, 240);              // tamaño bajo el reflector
      const cx = W / 2, cy = H * 0.33;
      cartel.style.top = (cy + grande * 0.5) + "px";

      await espera(REDUCIDO ? 200 : 1000);
      for (let i = 0; i < equipo.length; i++) {
        if (!sigue()) return;
        const p = equipo[i];
        const el = crear(p, grande);
        anunciar(p.nombre, p.color);
        Sonido.ding(i);
        vibrar(20);
        await el.animate([
          { transform: T(cx, cy, "scale(0) rotate(-30deg)"), opacity: 0 },
          { transform: T(cx, cy, "scale(1.12) rotate(4deg)"), opacity: 1, offset: 0.65 },
          { transform: T(cx, cy, "scale(1)"), opacity: 1 },
        ], { duration: 420, easing: "ease-out", fill: "forwards" }).finished;
        chispas(cx, cy, 14, p.color, grande * 0.6);
        await espera(REDUCIDO ? 100 : 420);
        if (!sigue()) return;
        const col = i % cols, fila = Math.floor(i / cols);
        const enFila = Math.min(cols, equipo.length - fila * cols);
        const x = W / 2 + (col - (enFila - 1) / 2) * (W / cols) * 0.95, y = yFila(fila);
        apagarCartel();
        el.animate([{ transform: T(cx, cy, "scale(1)") }, { transform: T(x, y, `scale(${(s / grande).toFixed(3)})`) }],
          { duration: 380, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" });
        await espera(380);
        pedestal(x, y + s * 0.46, s * 0.95);
      }

      if (LEG && estado.legendario) {
        if (!sigue()) return;
        anunciar("¡Y el legendario…!", "#7FD8FF");
        Sonido.misterio();
        await espera(REDUCIDO ? 200 : 1100);
        if (!sigue()) return;
        destelloPantalla(700);
        Sonido.revelar();
        vibrar([60, 40, 120]);
        const g2 = grande * 1.15;
        const el = crear(LEG, g2);
        anunciar(LEG.nombre, "#FFCB45");
        await el.animate([
          { transform: T(cx, cy, "scale(0)"), opacity: 0 },
          { transform: T(cx, cy, "scale(1.18)"), opacity: 1, offset: 0.6 },
          { transform: T(cx, cy, "scale(1)"), opacity: 1 },
        ], { duration: 650, easing: "ease-out", fill: "forwards" }).finished;
        chispas(cx, cy, 22, "#7FD8FF", g2 * 0.7);
        chispas(cx, cy, 16, "#FFCB45", g2 * 0.5);
        await espera(REDUCIDO ? 100 : 900);
        if (!sigue()) return;
        const sl = Math.min(W * 0.46, H * 0.2, 190);
        apagarCartel();
        el.animate([{ transform: T(cx, cy, "scale(1)") }, { transform: T(W / 2, H * 0.3, `scale(${(sl / g2).toFixed(3)})`) }],
          { duration: 450, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" });
        await espera(450);
      }

      if (!sigue()) return;
      final.style.top = (yFila(filas - 1) + s / 2 + 16) + "px";
      final.style.bottom = "auto";
      $("#fama-nombre").textContent = "🏆 " + (estado.nombre || "Entrenador Pokémon");
      $("#fama-rango").textContent = LEG && estado.legendario ? "Maestro Pokémon Legendario" : "Maestro Pokémon Navideño";
      final.classList.remove("oculto");
      Sonido.atrapado();
      FX.confeti(W * 0.2, H * 0.45, 140);
      setTimeout(() => sigue() && FX.confeti(W * 0.8, H * 0.45, 140), 350);
      setTimeout(() => sigue() && FX.confeti(W / 2, H * 0.25, 160), 800);
      $("#fama-saltar").classList.add("oculto");
      $("#fama-listo").classList.remove("oculto");
    }

    function cerrar() {
      turno++;
      cont.classList.add("oculto");
      document.body.classList.remove("con-fama");
      esc.innerHTML = "";
      const f = alTerminar;
      alTerminar = null;
      if (f) f();
    }
    $("#fama-saltar").addEventListener("click", cerrar);
    $("#fama-listo").addEventListener("click", cerrar);
    return { mostrar };
  })();

  /* ---------------- Botones ---------------- */
  $("#btn-camara").addEventListener("click", iniciarCamara);
  $("#btn-seguir").addEventListener("click", iniciarCamara);
  $("#btn-buscar-leg").addEventListener("click", iniciarCamara);
  $("#btn-salir").addEventListener("click", () => ir("inicio"));
  $$("[data-ir]").forEach((b) => b.addEventListener("click", () => { Sonido.iniciar(); ir(b.dataset.ir); }));
  $$("[data-volver]").forEach((b) => b.addEventListener("click", () => {
    if (anterior === "camara") iniciarCamara(); else ir("inicio");
  }));
  $("#btn-auto").addEventListener("click", () => Tiro.auto());
  $("#btn-huir").addEventListener("click", () => {
    const p = encuentroActual;
    cerrarEncuentro();
    if (p && pantalla === "camara") burbuja("¡Aquí te espero! 👋");
  });
  $("#ficha-cerrar").addEventListener("click", cerrarFicha);
  $("#btn-fama").addEventListener("click", () => Fama.mostrar());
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
    $("#nombre").blur();
    Fama.mostrar(() => mostrarCertificado(true));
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
  prepararEscena();
  llenarTextos();
  pintarSonido();
  actualizarProgreso();
  Orbita.iniciar();
  prepararDetector();
  intro(revisarEnlace);

  // Para pruebas desde la consola
  window.PokeCam = { estado, ir };
})();
