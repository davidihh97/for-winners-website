/* Reseñas de For Winners.
   - <div data-reviews></div>: sección de reseñas (promedio, total y tarjetas). Opcional: data-reviews-limit="6".
   - <form data-review-form>: formulario de /resena.
   Cada reseña muestra nombre, estrellas, fecha y texto. Si GOOGLE_REVIEW_URL está configurado, se agrega
   un enlace para dejar también la reseña en Google (gratis, sin API). */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const monthKey = d => String(d || "").slice(0, 7); // YYYY-MM
  const monthLabel = d => { const k = monthKey(d); const m = +k.slice(5, 7); return m ? `${MESES[m - 1]} ${k.slice(0, 4)}` : ""; };
  const num = n => String(n).replace(".", ",");
  const stars = (n, cls = "") => `<span class="rv-stars ${cls}" role="img" aria-label="${n} de 5 estrellas">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= Math.round(n) ? "on" : ""}" aria-hidden="true">★</span>`).join("")}</span>`;
  const initial = n => esc((String(n).trim()[0] || "?").toUpperCase());
  const getJSON = url => fetch(url, { headers: { Accept: "application/json" } }).then(r => r.ok ? r.json() : Promise.reject(r.status));

  const WORD = ["", "Malo", "Regular", "Bueno", "Muy bueno", "Excelente"];
  const shortName = n => { const w = String(n).trim().split(/\s+/); return w.length > 1 ? `${w[0]} ${w[1][0]}.` : w[0]; };
  const avatarHtml = (r, cls) => r.photo
    ? `<img class="${cls}" src="${esc(r.photo)}" alt="" width="64" height="64" loading="lazy" decoding="async">`
    : `<span class="${cls}" aria-hidden="true">${initial(r.name)}</span>`;

  /* ---------- Portada: reseñas flotantes (llevan a resenas.html, la única página con todas) ----------
     Computadora: foto, nombre y una palabra (Excelente, Muy bueno…). Celular: solo la foto con sus estrellas. */
  function mountFloat(el) {
    const href = el.dataset.reviewsFloat || "resenas.html", max = 12;
    getJSON("/api/reviews").then(d => {
      const items = (d.items || []).slice(0, max), section = el.closest("section");
      if (!items.length) { if (section) section.hidden = true; return; }
      if (section) section.hidden = false;
      const s = d.stats;
      el.innerHTML = `<a class="rvf" href="${esc(href)}" aria-label="Ver todas las reseñas: promedio ${num(s.avg.toFixed(1))} de 5 con ${s.count} reseñas">
        <div class="rvf-cloud">${items.map((r, i) => `<span class="rvf-chip" style="--d:${(i * 0.7) % 4}s;--t:${5 + (i % 4)}s;--y:${[0, 18, -8, 26, 6, -14][i % 6]}px">
          ${avatarHtml(r, "rvf-av")}<span class="rvf-txt"><b>${esc(shortName(r.name))}</b><span>${WORD[r.rating]}</span></span>
          <span class="rvf-st" aria-hidden="true">★ ${r.rating}</span></span>`).join("")}</div>
        <span class="rvf-foot"><strong>${num(s.avg.toFixed(1))}</strong>${stars(s.avg)}<span>${s.count} ${s.count === 1 ? "reseña" : "reseñas"}</span><span class="rvf-go">Ver todas las reseñas ›</span></span>
      </a>`;
    }).catch(() => { const sec = el.closest("section"); if (sec) sec.hidden = true; });
  }

  /* ---------- Sección de reseñas ---------- */
  function card(r) {
    const avatar = avatarHtml(r, "rv-av");
    const name = esc(r.name);
    const long = r.text.length > 260;
    return `<article class="rv-card">
      <header>${avatar}<div><b class="rv-name">${name}</b><span class="rv-date">${esc(monthLabel(r.date))}</span></div></header>
      ${stars(r.rating)}
      <p class="rv-text${long ? " clamp" : ""}">${esc(r.text)}</p>${long ? `<button class="rv-more linkbtn" type="button">Leer más</button>` : ""}
    </article>`;
  }

  function mountList(el) {
    const limit = +el.dataset.reviewsLimit || 6;
    let site = null, shown = limit;
    el.classList.add("rv");
    el.innerHTML = `<div class="rv-summary" aria-live="polite"></div><div class="rv-grid"></div><div class="row rv-actions"></div>`;
    const sum = el.querySelector(".rv-summary"), grid = el.querySelector(".rv-grid"), actions = el.querySelector(".rv-actions");

    function render() {
      const items = [...(site?.items || [])].sort((a, b) => monthKey(b.date).localeCompare(monthKey(a.date)));
      const section = el.closest("section");
      if (!items.length) { if (section && el.dataset.reviewsHideEmpty != null) section.hidden = true; sum.innerHTML = `<p class="rv-empty">Todavía no hay reseñas publicadas.</p>`; grid.innerHTML = ""; actions.innerHTML = ""; return; }
      if (section) section.hidden = false;
      const s = site?.stats || { avg: 0, count: 0 }, g = site?.googleReviewUrl;
      sum.innerHTML =
        (s.count ? `<div class="rv-avg"><strong>${num(s.avg.toFixed(1))}</strong><div>${stars(s.avg, "lg")}<span>${s.count} ${s.count === 1 ? "reseña" : "reseñas"} de nuestros estudiantes</span></div></div>` : "") +
        (g ? `<a class="rv-g-link lk" href="${esc(g)}" target="_blank" rel="noopener">Déjanos también tu reseña en Google</a>` : "");
      grid.innerHTML = items.slice(0, shown).map(card).join("");
      actions.innerHTML = items.length > shown ? `<button class="btn o" type="button">Ver más reseñas</button>` : "";
      const more = actions.querySelector("button");
      if (more) more.onclick = () => { shown += limit; render(); };
    }

    grid.addEventListener("click", e => {
      const b = e.target.closest(".rv-more"); if (!b) return;
      const t = b.previousElementSibling; const open = t.classList.toggle("clamp");
      b.textContent = open ? "Leer más" : "Leer menos";
    });

    getJSON("/api/reviews").then(d => {
      site = d; render();
    }).catch(() => { sum.innerHTML = `<p class="rv-empty">No pudimos cargar las reseñas. Intenta de nuevo más tarde.</p>`; });
  }

  /* ---------- Formulario /resena ---------- */
  function mountForm(form) {
    const err = form.querySelector(".rv-err"), done = document.querySelector(form.dataset.done || "#rv-done");
    const sel = form.elements.service, mSel = form.elements.m, ySel = form.elements.y;
    const now = new Date();
    ySel.innerHTML = `<option value="">Año</option>` + Array.from({ length: now.getFullYear() - 2010 + 1 }, (_, i) => now.getFullYear() - i).map(y => `<option>${y}</option>`).join("");
    mSel.innerHTML = `<option value="">Mes</option>` + MESES.map((m, i) => `<option value="${String(i + 1).padStart(2, "0")}">${m[0].toUpperCase() + m.slice(1)}</option>`).join("");
    getJSON("/api/reviews/form").then(c => {
      sel.innerHTML = `<option value="">Elige un servicio</option>` + c.services.map(s => `<option>${esc(s)}</option>`).join("");
      form.dataset.google = c.googleReviewUrl || "";
    }).catch(() => { sel.innerHTML = `<option value="">No se pudo cargar la lista</option>`; });

    // Foto opcional: se recorta cuadrada y se reduce a 320×320 en el navegador antes de enviarla.
    let photo = "";
    const pIn = form.elements.photo, pPrev = form.querySelector(".rv-photo-prev"), pDel = form.querySelector(".rv-photo-del");
    const setPrev = () => { pPrev.innerHTML = photo ? `<img src="${photo}" alt="Tu foto">` : `<span aria-hidden="true">+</span>`; pDel.hidden = !photo; };
    pIn.addEventListener("change", async () => {
      const file = pIn.files && pIn.files[0]; if (!file) return;
      if (!/^image\//.test(file.type)) return fail("Elige una imagen (JPG o PNG).");
      try {
        const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); });
        const side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas"); c.width = c.height = 320;
        c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 320, 320);
        URL.revokeObjectURL(img.src);
        photo = c.toDataURL("image/jpeg", 0.82); fail(""); setPrev();
      } catch { fail("No pudimos leer esa imagen. Prueba con otra."); }
    });
    pDel.onclick = () => { photo = ""; pIn.value = ""; setPrev(); };
    setPrev();

    const body = form.elements.body, count = form.querySelector(".rv-count");
    const upd = () => { const n = body.value.trim().length; count.textContent = n < 20 ? `Faltan ${20 - n} caracteres` : `${n} / 1500`; count.classList.toggle("ok", n >= 20); };
    body.addEventListener("input", upd); upd();

    const fail = msg => { err.textContent = msg; err.hidden = !msg; if (msg) err.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
    form.addEventListener("submit", async e => {
      e.preventDefault(); fail("");
      const f = form.elements;
      const data = {
        name: f.name.value, email: f.email.value, service: f.service.value,
        rating: Number((form.querySelector('input[name="rating"]:checked') || {}).value || 0),
        body: f.body.value, month: f.y.value && f.m.value ? `${f.y.value}-${f.m.value}` : "",
        consent: f.consent.checked, website: f.website.value, photo: photo || undefined,
      };
      if (data.name.trim().length < 3) return fail("Escribe tu nombre."), f.name.focus();
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(data.email.trim())) return fail("Escribe un correo válido."), f.email.focus();
      if (!data.service) return fail("Elige el servicio que contrataste."), f.service.focus();
      if (!data.rating) return fail("Elige una calificación de 1 a 5 estrellas.");
      if (data.body.trim().length < 20) return fail("La reseña debe tener al menos 20 caracteres."), f.body.focus();
      if (!data.month) return fail("Indica el mes y el año del servicio."), (f.m.value ? f.y : f.m).focus();
      if (`${data.month}` > `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`) return fail("El mes del servicio no puede ser futuro.");
      if (!data.consent) return fail("Para enviar tu reseña debes autorizar su publicación."), f.consent.focus();
      const btn = form.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = "Enviando…";
      try {
        const r = await fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "No pudimos enviar tu reseña. Intenta de nuevo.");
        const g = d.googleReviewUrl || form.dataset.google;
        done.querySelector(".rv-who").textContent = d.name ? `, ${d.name}` : "";
        const gb = done.querySelector(".rv-google");
        if (g) { gb.href = g; gb.hidden = false; } else gb.hidden = true;
        form.hidden = true; done.hidden = false; done.focus();
        done.scrollIntoView({ block: "start", behavior: "smooth" });
      } catch (x) { fail(x.message); }
      finally { btn.disabled = false; btn.textContent = "Enviar reseña"; }
    });
  }

  const start = () => {
    document.querySelectorAll("[data-reviews]").forEach(mountList);
    document.querySelectorAll("[data-reviews-float]").forEach(mountFloat);
    document.querySelectorAll("form[data-review-form]").forEach(mountForm);
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
})();
