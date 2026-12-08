/* Reseñas de For Winners.
   - <div data-reviews></div>: sección de reseñas (promedio, total y tarjetas). Opcional: data-reviews-limit="6".
   - <form data-review-form>: formulario de /resena.
   Las reseñas del sitio y las de Google se muestran con los mismos datos: nombre, estrellas, fecha y reseña.
   Las de Google llevan la foto y el enlace de su autor, la atribución «Google Maps» y el enlace a la reseña original
   (requisitos de Google). Se piden solo cuando la sección aparece en pantalla y no se guardan. */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const monthKey = d => String(d || "").slice(0, 7); // YYYY-MM
  const monthLabel = d => { const k = monthKey(d); const m = +k.slice(5, 7); return m ? `${MESES[m - 1]} ${k.slice(0, 4)}` : ""; };
  const num = n => String(n).replace(".", ",");
  const stars = (n, cls = "") => `<span class="rv-stars ${cls}" role="img" aria-label="${n} de 5 estrellas">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= Math.round(n) ? "on" : ""}" aria-hidden="true">★</span>`).join("")}</span>`;
  const initial = n => esc((String(n).trim()[0] || "?").toUpperCase());
  const getJSON = url => fetch(url, { headers: { Accept: "application/json" } }).then(r => r.ok ? r.json() : Promise.reject(r.status));

  /* ---------- Sección de reseñas ---------- */
  function card(r) {
    const g = r.source === "google";
    const avatar = g && r.photo
      ? `<img class="rv-av" src="${esc(r.photo)}" alt="" width="40" height="40" loading="lazy" referrerpolicy="no-referrer">`
      : `<span class="rv-av" aria-hidden="true">${initial(r.name)}</span>`;
    const name = g && r.authorUri ? `<a href="${esc(r.authorUri)}" target="_blank" rel="noopener">${esc(r.name)}</a>` : esc(r.name);
    const long = r.text.length > 260;
    return `<article class="rv-card${g ? " rv-g" : ""}">
      <header>${avatar}<div><b class="rv-name">${name}</b><span class="rv-date">${esc(monthLabel(r.date))}</span></div></header>
      ${stars(r.rating)}
      <p class="rv-text${long ? " clamp" : ""}">${esc(r.text)}</p>${long ? `<button class="rv-more linkbtn" type="button">Leer más</button>` : ""}
      ${g ? `<footer><span class="rv-attr">Reseña de <span class="gmp-attribution" translate="no">Google Maps</span></span>${r.uri ? `<a href="${esc(r.uri)}" target="_blank" rel="noopener">Ver en Google Maps</a>` : ""}</footer>` : ""}
    </article>`;
  }

  function mountList(el) {
    const limit = +el.dataset.reviewsLimit || 6;
    let site = null, google = null, shown = limit;
    el.classList.add("rv");
    el.innerHTML = `<div class="rv-summary" aria-live="polite"></div><div class="rv-grid"></div><div class="row rv-actions"></div>`;
    const sum = el.querySelector(".rv-summary"), grid = el.querySelector(".rv-grid"), actions = el.querySelector(".rv-actions");

    function render() {
      const items = [...(site?.items || []), ...(google?.items || [])]
        .sort((a, b) => monthKey(b.date).localeCompare(monthKey(a.date)) || (b.source === "google") - (a.source === "google"));
      const section = el.closest("section");
      if (!items.length) { if (section && el.dataset.reviewsHideEmpty != null) section.hidden = true; sum.innerHTML = `<p class="rv-empty">Todavía no hay reseñas publicadas.</p>`; grid.innerHTML = ""; actions.innerHTML = ""; return; }
      if (section) section.hidden = false;
      const s = site?.stats || { avg: 0, count: 0 }, p = google?.place;
      sum.innerHTML =
        (s.count ? `<div class="rv-avg"><strong>${num(s.avg.toFixed(1))}</strong><div>${stars(s.avg, "lg")}<span>${s.count} ${s.count === 1 ? "reseña" : "reseñas"} de nuestros estudiantes</span></div></div>` : "") +
        (p && p.count ? `<a class="rv-avg rv-avg-g" href="${esc(p.uri)}" target="_blank" rel="noopener"><strong>${num(p.rating.toFixed(1))}</strong><div>${stars(p.rating, "lg")}<span>${p.count} ${p.count === 1 ? "reseña" : "reseñas"} en <span class="gmp-attribution" translate="no">Google Maps</span></span></div></a>` : "");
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
      if (!d.google) return;
      // Google: solo cuando la sección se ve (cada consulta cuenta para el cupo gratuito mensual).
      const load = () => getJSON("/api/reviews/google").then(g => { if (g && g.enabled) { google = g; render(); } }).catch(() => {});
      if (!("IntersectionObserver" in window)) return load();
      const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: "200px" });
      io.observe(el);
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
        consent: f.consent.checked, website: f.website.value,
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
    document.querySelectorAll("form[data-review-form]").forEach(mountForm);
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
})();
