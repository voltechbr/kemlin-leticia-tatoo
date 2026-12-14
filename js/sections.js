/* Kemlin Leticia Tattoo — ETAPA 05
   Estilos (palco de fotos), depoimentos (a partir de CONFIG.depoimentos) e chamadas de contato.
   Usa CONFIG do main.js. Sem número de WhatsApp, as chamadas levam ao direct do Instagram
   e a mensagem pronta é copiada para colar na conversa. */
(() => {
  "use strict";
  const $  = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const cfg = typeof CONFIG !== "undefined" ? CONFIG : {};
  const wa = String(cfg.whatsapp || "").replace(/\D/g, "");
  const igUrl = `https://instagram.com/${cfg.instagram || "kemlin_leticia_tattoo"}`;

  const GERAL = "Olá, Kemlin! Vi seu site e quero pedir um orçamento de tatuagem. Vou te enviar a referência, o local do corpo e o tamanho aproximado.";
  const porEstilo = nome =>
    `Olá, Kemlin! Quero fazer uma tatuagem no estilo ${nome} e gostaria de um orçamento. Vou te enviar a referência, o local do corpo e o tamanho aproximado.`;

  /* ---------- aviso discreto ---------- */
  const toast = document.createElement("div");
  toast.className = "toast"; toast.setAttribute("role", "status"); toast.setAttribute("aria-live", "polite");
  document.body.appendChild(toast);
  let tt;
  const say = txt => { toast.textContent = txt; toast.classList.add("is-on"); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove("is-on"), 3800); };

  /* ---------- chamadas com mensagem pronta ---------- */
  function applyCta(a) {
    const msg = a.dataset.msg;
    if (!msg) return;
    a.href = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(msg)}` : igUrl;
    const label = wa ? a.dataset.labelWa : a.dataset.labelIg;
    if (label && !a.id.startsWith("wa")) a.textContent = label;
  }
  document.addEventListener("click", e => {
    const a = e.target.closest("a[data-msg]");
    if (!a || wa || a.getAttribute("aria-disabled") === "true") return;
    // sem WhatsApp ativo: copia a mensagem e deixa o link abrir o Instagram
    if (navigator.clipboard) navigator.clipboard.writeText(a.dataset.msg).then(() => say("Mensagem copiada. Cole no direct do Instagram."), () => {});
  });

  /* ---------- botões de agendamento/orçamento/contato: abrem o WhatsApp da Kemlin ----------
     Sem número configurado, mantêm o href original (âncora #agendar). */
  if (wa) $$("a[data-wa-msg]").forEach(a => {
    a.href = `https://wa.me/${wa}?text=${encodeURIComponent(a.dataset.waMsg)}`;
    a.target = "_blank";
    a.rel = "noopener";
  });

  /* ---------- canal WhatsApp (painel) e formulário ---------- */
  const waLink = $("#waLink");
  if (waLink) {
    if (wa) {
      applyCta(waLink);
      $("#waText").textContent = "Chamar no WhatsApp";
    } else {
      waLink.removeAttribute("href");
      waLink.removeAttribute("target");
      waLink.setAttribute("aria-disabled", "true");
      waLink.dataset.msg = "";
      $("#waText").textContent = "Número em breve";
    }
  }
  const send = $("#quoteForm button[type=submit]");
  if (send && !wa) send.textContent = "Enviar pelo Instagram";

  /* ---------- Estilos: o palco acompanha o item ativo ---------- */
  const items = $$("#stylesList .style");
  const groups = $$("#stylesStage .shots");
  const cta = $("#stylesCta");
  function setActive(i) {
    items.forEach((it, k) => it.classList.toggle("is-active", k === i));
    groups.forEach((g, k) => g.classList.toggle("is-active", k === i));
    if (cta) {
      cta.dataset.msg = porEstilo($("h3", items[i]).textContent.trim().toLowerCase());
      applyCta(cta);
    }
  }
  if (items.length && items.length === groups.length) {
    const hoverOk = matchMedia("(hover: hover) and (pointer: fine)").matches;
    items.forEach((it, i) => {
      it.addEventListener("click", () => setActive(i));
      it.addEventListener("focus", () => setActive(i));
      if (hoverOk) it.addEventListener("mouseenter", () => setActive(i));
    });
    setActive(0);
  }

  /* ---------- Depoimentos reais (CONFIG.depoimentos) ---------- */
  const list = $("#depoList");
  const reais = (Array.isArray(cfg.depoimentos) ? cfg.depoimentos : [])
    .filter(d => d && String(d.texto || "").trim() && String(d.nome || "").trim());
  if (list && reais.length) {
    list.textContent = "";
    reais.forEach(d => {
      const q = document.createElement("blockquote");
      q.className = "quote";
      const body = document.createElement("div");
      const nota = Math.round(Number(d.nota));
      if (nota >= 1 && nota <= 5) {
        const s = document.createElement("span");
        s.className = "quote__stars"; s.setAttribute("role", "img"); s.setAttribute("aria-label", `Nota ${nota} de 5`);
        for (let k = 1; k <= 5; k++) { const i = document.createElement("i"); i.textContent = "★"; if (k <= nota) i.className = "on"; s.appendChild(i); }
        body.appendChild(s);
      }
      const p = document.createElement("p"); p.textContent = d.texto.trim();
      body.appendChild(p);
      const f = document.createElement("footer");
      f.textContent = d.cidade ? `${d.nome.trim()}, ${d.cidade.trim()}` : d.nome.trim();
      q.append(body, f);
      list.appendChild(q);
    });
  }
  $$("a[data-msg]").forEach(applyCta);
})();
