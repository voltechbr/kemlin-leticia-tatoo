/* Kemlin Leticia Tattoo — ETAPA 04
   Animações e experiência visual. Sem bibliotecas, sem ScrollTrigger.
   - Revelação no scroll: IntersectionObserver (um observer, classes CSS).
   - Parallax: um único rAF por scroll, só nos elementos visíveis, só translate.
   - Cursor de máquina de tatuagem: só com mouse (hover + pointer fino).
   Nada aqui altera estrutura, textos ou funcionalidades: só classes e estilos. */
(() => {
  "use strict";

  const $  = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const raf = requestAnimationFrame;

  /* ======================================================
     1 · REVELAÇÃO NO SCROLL
     ====================================================== */
  function initReveal() {
    if (reduce || !("IntersectionObserver" in window)) return false;
    root.classList.add("mo");

    const seen = new Set();
    function tag(list, { soft = false, step = 0.11, base = 0, dist } = {}) {
      list.forEach((el, i) => {
        if (!el || seen.has(el)) return;
        seen.add(el);
        el.classList.add(soft ? "mo-soft" : "mo-rv");
        if (el.classList.contains("display")) el.classList.add("mo-head");
        const d = base + i * step;
        if (d) el.style.setProperty("--d", d.toFixed(2) + "s");
        if (dist) el.style.setProperty("--dist", dist + "px");
        io.observe(el);
      });
    }

    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const el = en.target;
        io.unobserve(el);
        el.classList.add("mo-in");
        // ao terminar, devolve o elemento ao CSS original (preserva transições próprias)
        const d = parseFloat(el.style.getPropertyValue("--d")) || 0;
        setTimeout(() => {
          el.classList.remove("mo-rv", "mo-soft", "mo-in", "mo-head");
          el.style.removeProperty("--d");
          el.style.removeProperty("--dist");
        }, (d + 1.7) * 1000);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -7% 0px" });

    tag($$(".portfolio .sec-head > *"), { step: 0.12 });
    tag($$(".portfolio__foot .textlink"));
    tag($$(".sim__stage"), { soft: true });
    tag($$(".sim__text > *"), { step: 0.12 });
    tag($$(".depo .sec-head > *"), { step: 0.12 });
    tag($$(".need li"), { step: 0.1, dist: 18 });
    tag($$(".guide__art"), { soft: true });
    tag($$(".guide__text > *"), { step: 0.12 });
    tag($$(".contact__item"), { step: 0.12, dist: 18 });
    tag($$(".foot > *"), { step: 0.1, dist: 14 });
    return true;
  }

  /* seções na tela → libera as animações decorativas contínuas */
  function initLive() {
    if (reduce || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("mo-live", e.isIntersecting)),
      { rootMargin: "120px 0px" });
    $$(".sobre,.portfolio,.estilos,.sim,.depo,.agendar").forEach(s => io.observe(s));
  }

  /* ======================================================
     2 · PARALLAX (scroll) + PROFUNDIDADE (mouse)
     ====================================================== */
  function initDepth() {
    if (reduce) return;

    const isSmall = () => matchMedia("(max-width: 900px)").matches;
    const items = [];
    const add = (sel, speed) => $$(sel).forEach(el => items.push({ el, speed, base: 0, off: 0, vis: false }));

    // colunas esquerda "mais perto", direita "mais longe": diferença pequena entre vizinhas
    add(".w-a,.w-c,.w-e,.w-h", -0.035);
    add(".w-b,.w-d,.w-j", 0.04);
    add(".w-f", 0.015);
    add(".w-g", 0.05);
    add(".w-i", -0.02);
    add(".sobre__photo", 0.045);

    const hero = $("#hero");
    const heroMedia = $(".hero__media");
    const heroContent = $(".hero__content");
    let heroH = hero ? hero.offsetHeight : 0;
    let vh = innerHeight;

    const vio = "IntersectionObserver" in window
      ? new IntersectionObserver(es => es.forEach(e => { items.find(i => i.el === e.target).vis = e.isIntersecting; }),
          { rootMargin: "200px 0px" })
      : null;
    items.forEach(i => vio ? vio.observe(i.el) : (i.vis = true));

    function measure() {
      vh = innerHeight;
      heroH = hero ? hero.offsetHeight : 0;
      const y = scrollY;
      items.forEach(i => {
        const r = i.el.getBoundingClientRect();
        i.base = r.top + y + r.height / 2 - i.off;
      });
      update();
    }

    let ticking = false;
    function update() {
      ticking = false;
      const y = scrollY;
      const k = isSmall() ? 0.4 : 1;


      const c = y + vh / 2;
      items.forEach(i => {
        if (!i.vis) return;
        const off = Math.round((i.base - c) * i.speed * k * 10) / 10;
        if (Math.abs(off - i.off) < 0.1) return;
        i.off = off;
        i.el.style.translate = `0 ${off}px`;
      });
    }
    const onScroll = () => { if (!ticking) { ticking = true; raf(update); } };
    addEventListener("scroll", onScroll, { passive: true });

    let mt;
    const remeasure = () => { clearTimeout(mt); mt = setTimeout(() => raf(measure), 120); };
    addEventListener("resize", remeasure);
    addEventListener("load", remeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
    if ("ResizeObserver" in window) new ResizeObserver(remeasure).observe(document.body);
    measure();

    /* mouse → profundidade suave no hero e no simulador (só desktop) */
    if (fine) {
      const sim = $("#simulador");
      let px = 0, py = 0, pend = false;
      const apply = () => {
        pend = false;
        const set = el => { if (!el) return; el.style.setProperty("--mx", px.toFixed(3)); el.style.setProperty("--my", py.toFixed(3)); };
        if (scrollY < heroH) set(hero);
        const r = sim && sim.getBoundingClientRect();
        if (r && r.bottom > 0 && r.top < vh) set(sim);
      };
      addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse") return;
        px = (e.clientX / innerWidth) * 2 - 1;
        py = (e.clientY / innerHeight) * 2 - 1;
        if (!pend) { pend = true; raf(apply); }
      }, { passive: true });
    }
  }

  /* ======================================================
     3 · PORTFÓLIO — inclinação leve + luz que segue o mouse
         (os botões também ganham um leve efeito magnético)
     ====================================================== */
  function initHover() {
    if (reduce || !fine) return;

    $$(".work").forEach(w => {
      let rect = null, pend = false, ex = 0, ey = 0;
      const paint = () => {
        pend = false;
        if (!rect) return;
        const nx = clamp((ex - rect.left) / rect.width, 0, 1);
        const ny = clamp((ey - rect.top) / rect.height, 0, 1);
        w.style.setProperty("--ry", ((nx - 0.5) * 5).toFixed(2) + "deg");
        w.style.setProperty("--rx", ((0.5 - ny) * 5).toFixed(2) + "deg");
        w.style.setProperty("--lx", (nx * 100).toFixed(1) + "%");
        w.style.setProperty("--ly", (ny * 100).toFixed(1) + "%");
      };
      w.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") { w.style.setProperty("--rx", "0deg"); w.style.setProperty("--ry", "0deg"); rect = w.getBoundingClientRect(); } });
      w.addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse" || !rect) return;
        ex = e.clientX; ey = e.clientY;
        if (!pend) { pend = true; raf(paint); }
      }, { passive: true });
      w.addEventListener("pointerleave", () => {
        rect = null;
        w.style.setProperty("--rx", "0deg");
        w.style.setProperty("--ry", "0deg");
      });
    });

    $$(".btn:not(.btn--off)").forEach(b => {
      b.addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse") return;
        const r = b.getBoundingClientRect();
        const dx = clamp((e.clientX - (r.left + r.width / 2)) * 0.14, -6, 6);
        const dy = clamp((e.clientY - (r.top + r.height / 2)) * 0.2, -4, 4);
        b.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
      }, { passive: true });
      b.addEventListener("pointerleave", () => { b.style.translate = ""; });
    });
  }

  /* ======================================================
     4 · CURSOR — MÁQUINA DE TATUAGEM
     ====================================================== */
  function initCursor() {
    return; /* substituído por js/cursor.js */
    if (!fine) return; // celular/tablet: toque normal, sem cursor customizado

    const NS = "http://www.w3.org/2000/svg";
    const tm = document.createElement("div");
    tm.className = "tm";
    tm.setAttribute("aria-hidden", "true");
    tm.innerHTML =
      '<div class="tm__ring"></div>' +
      '<div class="tm__sway"><div class="tm__pose">' +
      '<svg viewBox="0 0 56 104" xmlns="http://www.w3.org/2000/svg">' +
        '<g transform="translate(0 8)" stroke-linejoin="round" stroke-linecap="round">' +
          /* cordão clip */
          '<path d="M35 8 C45 6 46 -2 52 -6" fill="none" stroke="#ff4f9a" stroke-width="1.6"/>' +
          /* agulha (vibra no clique) */
          '<g class="tm__needle"><path d="M24 94 V68" stroke="#ece3d9" stroke-width="1.1" fill="none"/></g>' +
          /* ponteira metálica */
          '<path d="M24 90 L21 72 H27 Z" fill="#ece3d9" stroke="#050304" stroke-width=".6"/>' +
          /* grip */
          '<path d="M19.4 72 H28.6 L29.6 47 H18.4 Z" fill="#4a0c1f" stroke="#ece3d9" stroke-width="1"/>' +
          '<path d="M19 54 H29 M18.8 60 H29.2 M19.2 66 H28.8" stroke="#ece3d9" stroke-opacity=".38" stroke-width=".8" fill="none"/>' +
          /* corpo / quadro */
          '<path d="M14.5 47 H33.5 L35 39 V21 H13 V39 Z" fill="#1a060d" stroke="#ece3d9" stroke-width="1"/>' +
          /* bobinas */
          '<rect x="15.5" y="9" width="7" height="22" rx="1.8" fill="#a3162f" stroke="#ece3d9" stroke-width=".9"/>' +
          '<rect x="25.5" y="9" width="7" height="22" rx="1.8" fill="#a3162f" stroke="#ece3d9" stroke-width=".9"/>' +
          '<path d="M15.8 14 H22.2 M15.8 18 H22.2 M15.8 22 H22.2 M15.8 26 H22.2 M25.8 14 H32.2 M25.8 18 H32.2 M25.8 22 H32.2 M25.8 26 H32.2" stroke="#050304" stroke-opacity=".38" stroke-width=".8" fill="none"/>' +
          /* barra da armadura e parafuso de contato */
          '<rect x="12.5" y="5" width="23" height="3.4" rx="1" fill="#ece3d9"/>' +
          '<path d="M35.5 6.7 H39.5" stroke="#ece3d9" stroke-width="1.3" fill="none"/>' +
          '<rect x="38.6" y="3" width="2.6" height="12" rx="1" fill="#d6246e" stroke="#ece3d9" stroke-width=".6"/>' +
        '</g></svg></div></div>';
    document.body.appendChild(tm);

    const mkLayer = fixed => {
      const l = document.createElement("div");
      l.className = "tm-ink" + (fixed ? " tm-ink--fixed" : "");
      l.setAttribute("aria-hidden", "true");
      document.body.appendChild(l);
      return l;
    };
    const inkDoc = mkLayer(false), inkFixed = mkLayer(true);

    const sway = $(".tm__sway", tm);
    const SEL = {
      text: 'input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]),textarea,[contenteditable=""],[contenteditable="true"]',
      off:  '[aria-disabled="true"],:disabled',
      link: 'a[href],button,[role="link"],[role="button"],summary,.style,select',
      work: ".work"
    };

    let tx = -100, ty = -100, x = tx, y = ty, rot = 0;
    let shown = false, running = false, last = 0;
    let dirx = 0.94, diry = -0.34, lastX = null, lastY = null;
    let tat = null; // tatuagem em curso: { t0, dx, dy }
    let lastTarget = null;
    const marks = [];

    const setState = t => {
      const text = t && t.closest(SEL.text);
      const off  = t && t.closest(SEL.off);
      const link = !text && !off && t && t.closest(SEL.link);
      const work = !link && !text && !off && t && t.closest(SEL.work);
      tm.classList.toggle("is-text", !!text);
      tm.classList.toggle("is-off", !!off);
      tm.classList.toggle("is-link", !!link);
      tm.classList.toggle("is-work", !!work);
    };

    const ease = t => 1 - Math.pow(1 - t, 3);
    const easeIO = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    const DRAW = 300, BACK = 260, LEN = 34;

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const k = reduce ? 1 : 1 - Math.exp(-dt * 30);
      const px = x, py = y;
      x += (tx - x) * k;
      y += (ty - y) * k;

      // balanço delicado proporcional ao atraso do movimento
      const target = reduce ? 0 : clamp((tx - x) * 0.35, -9, 9);
      rot += (target - rot) * (1 - Math.exp(-dt * 14));

      let ox = 0, oy = 0, busy = false;
      if (tat) {
        const e = now - tat.t0;
        let p;
        if (e < DRAW) p = ease(e / DRAW);
        else if (e < DRAW + BACK) p = 1 - easeIO((e - DRAW) / BACK);
        else { p = 0; tat = null; tm.classList.remove("is-busy"); }
        if (tat) {
          busy = true;
          ox = tat.dx * LEN * p;
          oy = tat.dy * LEN * p;
          if (e < DRAW) { ox += Math.sin(e * 0.9) * 0.55; oy += Math.cos(e * 1.1) * 0.55; } // vibração do motor
        }
      }

      tm.style.transform = `translate3d(${(x + ox).toFixed(2)}px,${(y + oy).toFixed(2)}px,0)`;
      sway.style.transform = `rotate(${rot.toFixed(2)}deg)`;

      const moving = Math.abs(tx - x) > 0.08 || Math.abs(ty - y) > 0.08 || Math.abs(rot) > 0.05;
      if (moving || busy) raf(frame); else running = false;
    }
    const kick = () => { if (!running) { running = true; last = performance.now(); raf(frame); } };

    function show() { if (!shown) { shown = true; x = tx; y = ty; root.classList.add("tm-on"); } tm.classList.add("is-on"); tm.classList.remove("is-hidden"); }
    function hide() { tm.classList.add("is-hidden"); }

    addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") { hide(); root.classList.remove("tm-on"); shown = false; return; } // híbridos: toque volta ao normal
      if (!shown) { tx = x = e.clientX; ty = y = e.clientY; }
      tx = e.clientX; ty = e.clientY;
      show();

      // direção recente do mouse (define o sentido do traço)
      if (lastX !== null) {
        const mx = e.clientX - lastX, my = e.clientY - lastY, m = Math.hypot(mx, my);
        if (m > 2) { dirx = dirx * 0.6 + (mx / m) * 0.4; diry = diry * 0.6 + (my / m) * 0.4; const n = Math.hypot(dirx, diry) || 1; dirx /= n; diry /= n; }
      }
      lastX = e.clientX; lastY = e.clientY;

      if (e.target !== lastTarget) { lastTarget = e.target; setState(e.target); }
      kick();
    }, { passive: true });

    document.addEventListener("mouseout", e => { if (!e.relatedTarget) hide(); });
    document.addEventListener("mouseover", () => { if (shown) tm.classList.remove("is-hidden"); });
    addEventListener("blur", hide);

    /* clique: a máquina "tatua" um traço curto e deixa tinta bordô */
    addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !shown) return;
      tm.classList.add("is-down");
      if (tm.classList.contains("is-text")) return;
      leaveInk(e.clientX, e.clientY, !!e.target.closest(".nav"));
      if (!reduce) { tat = { t0: performance.now(), dx: dirx, dy: diry }; tm.classList.add("is-busy"); kick(); }
    });
    const release = () => tm.classList.remove("is-down");
    addEventListener("pointerup", release);
    addEventListener("pointercancel", release);

    function leaveInk(cx, cy, fixed) {
      const layer = fixed ? inkFixed : inkDoc;
      const ex = dirx * LEN, ey = diry * LEN;
      // leve curvatura: controle deslocado perpendicularmente
      const qx = ex / 2 - diry * 2.4, qy = ey / 2 + dirx * 2.4;
      const d = `M0 0 Q${qx.toFixed(2)} ${qy.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)}`;

      const svg = document.createElementNS(NS, "svg");
      svg.style.left = (fixed ? cx : cx + scrollX) + "px";
      svg.style.top  = (fixed ? cy : cy + scrollY) + "px";
      const mk = (w, color, op) => {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", d); p.setAttribute("fill", "none"); p.setAttribute("stroke", color);
        p.setAttribute("stroke-width", w); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-opacity", op);
        svg.appendChild(p); return p;
      };
      const body = mk(3.2, "#5c0b22", 0.95);   // tinta bordô profunda
      const core = mk(1.3, "#a3162f", 0.75);   // núcleo mais vivo
      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("r", "1.9"); dot.setAttribute("fill", "#5c0b22");
      svg.appendChild(dot);
      layer.appendChild(svg);

      if (!reduce && svg.animate) {
        const L = body.getTotalLength();
        [body, core].forEach(p => {
          p.style.strokeDasharray = L;
          p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: DRAW, easing: "cubic-bezier(.33,1,.68,1)", fill: "backwards" });
        });
        dot.animate([{ opacity: 0, scale: .4 }, { opacity: 1, scale: 1 }], { duration: 140, easing: "ease-out", fill: "backwards" });
      }
      const life = svg.animate
        ? svg.animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0 }], { duration: reduce ? 1200 : 3200, easing: "ease-in", fill: "forwards" })
        : null;
      const kill = () => { svg.remove(); const i = marks.indexOf(svg); if (i > -1) marks.splice(i, 1); };
      if (life) life.onfinish = kill; else setTimeout(kill, 2500);

      marks.push(svg);
      if (marks.length > 14) marks.shift().remove();
    }
  }

  /* ---------- inicialização (isolada: se algo falhar, o site segue normal) ---------- */
  const safe = fn => { try { return fn(); } catch (err) { console.warn("[motion]", err); } };
  if (fine && !reduce) root.classList.add("mo-fine");
  const revealOk = safe(initReveal);
  if (revealOk === undefined) root.classList.remove("mo");
  safe(initLive);
  safe(initDepth);
  safe(initHover);
  safe(initCursor);
})();
