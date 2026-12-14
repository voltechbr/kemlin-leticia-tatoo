/* Kemlin Leticia Tattoo — ETAPA 01
   JS leve: sem bibliotecas, sem animação contínua em JS. */

/* ---------- Configuração (preencher quando houver) ---------- */
const CONFIG = {
  // WhatsApp com DDI + DDD, só números. Ex.: "5541999999999". Vazio = formulário abre o Instagram.
  whatsapp: "5541992866513",
  instagram: "kemlin_leticia_tattoo",
  // Depoimentos reais. Vazio = a seção mostra o estado de espera, sem textos fictícios.
  // Formato: { texto: "…", nome: "Nome", cidade: "Cidade", nota: 5 }  (cidade e nota são opcionais)
  depoimentos: []
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Nav ---------- */
const nav = $("#nav");
const toggle = $("#navToggle");
const links = $(".nav__links");
links.id = "navLinks";

const onScroll = () => nav.classList.toggle("is-solid", window.scrollY > 40);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

const closeMenu = () => {
  links.classList.remove("is-open");
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Abrir menu");
  document.body.style.overflow = "";
};
toggle.addEventListener("click", () => {
  const open = links.classList.toggle("is-open");
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  document.body.style.overflow = open ? "hidden" : "";
});
$$("a", links).forEach(a => a.addEventListener("click", closeMenu));
window.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });

/* ---------- Hero: vídeo ---------- */
const hero = $("#hero");
const video = $("#heroVideo");
const saveData = navigator.connection && navigator.connection.saveData;

if (video) {
  // arquivo leve para celular; versão completa (WebM quando suportado) para o resto
  const isMobile = window.matchMedia("(max-width: 700px)").matches;
  const webm = !!video.canPlayType && video.canPlayType('video/webm; codecs="vp9"') === "probably";
  const src = isMobile ? "assets/video/hero-mobile.mp4"
            : webm ? "assets/video/hero.webm" : "assets/video/hero.mp4";

  if (reduceMotion || saveData) {
    // sem movimento: mantém só o quadro de abertura (poster em CSS)
    video.remove();
  } else {
    video.addEventListener("loadeddata", () => hero.classList.add("has-video"), { once: true });
    // o vídeo só começa a baixar depois da página carregada: poster + texto aparecem primeiro
    const start = () => { video.src = src; video.play().catch(() => {}); };
    document.readyState === "complete" ? start() : window.addEventListener("load", start, { once: true });

    // pausa fora da tela para poupar bateria e CPU
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([en]) => {
        en.isIntersecting ? video.play().catch(() => {}) : video.pause();
      }, { threshold: 0.05 }).observe(hero);
    }
  }
}

/* ---------- Portfólio: revelação suave ao entrar na tela ---------- */
const works = $$(".work");
if ("IntersectionObserver" in window && !reduceMotion) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  works.forEach(w => { w.classList.add("reveal"); io.observe(w); });
}

/* ---------- Espaços de foto: carregam sozinhos quando o arquivo existir ----------
   Basta salvar as imagens em assets/portfolio/trabalho-01.jpg … trabalho-10.jpg
   e assets/about/kemlin.jpg. Aceita .jpg, .jpeg, .webp e .png. */
const EXTS = ["jpg"]; // salve a foto como .jpg (evita requisições 404 desnecessárias)
function tryLoad(base, i = 0) {
  return new Promise(resolve => {
    if (i >= EXTS.length) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => tryLoad(base, i + 1).then(resolve);
    img.src = `${base}.${EXTS[i]}`;
  });
}
$$(".slot[data-name]").forEach(async slot => {
  const img = await tryLoad(`assets/${slot.dataset.folder}/${slot.dataset.name}`);
  if (!img) return;
  img.alt = slot.dataset.alt || "";
  img.decoding = "async";
  img.loading = "lazy";
  slot.appendChild(img);
  slot.classList.add("is-filled");
});

/* ---------- Estilos: toque abre/fecha (no desktop vale o hover) ---------- */
$$(".style").forEach(el => {
  el.addEventListener("click", () => el.classList.toggle("is-open"));
  el.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.classList.toggle("is-open"); }
  });
});

/* ---------- Contato / WhatsApp ---------- */
const wa = CONFIG.whatsapp.replace(/\D/g, "");
const igUrl = `https://instagram.com/${CONFIG.instagram}`;
if (wa) {
  const waLink = $("#waLink");
  waLink.href = `https://wa.me/${wa}?text=${encodeURIComponent(waLink.dataset.msg || "Olá, Kemlin! Vim pelo seu site e gostaria de saber mais sobre suas tatuagens.")}`;
  $("#waText").textContent = "Chamar no WhatsApp";
}

const form = $("#quoteForm");
const hint = $("#formHint");
form.addEventListener("submit", e => {
  e.preventDefault();
  const f = new FormData(form);
  const ideia = (f.get("ideia") || "").toString().trim();
  const local = (f.get("local") || "").toString().trim();
  const tam = (f.get("tamanho") || "").toString().trim();

  if (!ideia || !local || !tam) {
    hint.textContent = "Preencha a ideia, o local do corpo e o tamanho para montar o orçamento.";
    hint.style.color = "var(--magenta-soft)";
    return;
  }
  const msg =
    "Olá, Kemlin! Quero pedir um orçamento de tatuagem.\n\n" +
    `Ideia/referência: ${ideia}\n` +
    `Local do corpo: ${local}\n` +
    `Tamanho aproximado: ${tam} cm`;

  if (wa) {
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
    hint.textContent = "Abrimos o WhatsApp. Envie também a imagem de referência na conversa.";
  } else {
    // sem número configurado: copia o texto e leva ao Instagram
    (navigator.clipboard ? navigator.clipboard.writeText(msg) : Promise.reject())
      .then(() => { hint.textContent = "Mensagem copiada. Cole no direct do Instagram."; })
      .catch(() => { hint.textContent = "Envie pelo direct do Instagram com essas três informações."; })
      .finally(() => window.open(igUrl, "_blank", "noopener"));
  }
  hint.style.color = "";
});
