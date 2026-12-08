/* Cotizador de asesoría académica: <div data-quote></div> (asesoria.html#cotizar).
   Preguntas paso a paso → celular + autorización → precio aproximado (lo calcula el servidor) → WhatsApp para la proforma. */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const NOTE = "Es un precio aproximado y general. El valor final depende de los detalles de tu trabajo y te lo confirmamos en una proforma personalizada.";

  function mount(root) {
    let form = [], step = 0, ans = {}, contact = { phone: "", name: "", consent: false };
    const active = () => form.filter(f => !(f.skipIf && Object.entries(f.skipIf).some(([k, vals]) => vals.includes(ans[k]))));

    function head(i, n) {
      return `<div class="rn-head"><span>Pregunta <b>${i}</b> de ${n}</span><span class="qt-note-s">Precio aproximado</span></div><div class="qt-bar"><span style="width:${Math.round(((i - 1) / n) * 100)}%"></span></div>`;
    }

    function render() {
      const qs = active();
      if (step < qs.length) return renderQ(qs[step], step + 1, qs.length + 1);
      if (step === qs.length) return renderContact(qs.length + 1);
    }

    function renderQ(f, i, n) {
      const many = f.type === "many", val = ans[f.id] ?? (many ? [] : null);
      root.innerHTML = `${head(i, n)}<p class="rn-q">${esc(f.q)}</p>${f.hint ? `<p class="qt-hint">${esc(f.hint)}</p>` : ""}
        <div class="rn-opts" role="${many ? "group" : "radiogroup"}" aria-label="${esc(f.q)}">${f.options.map((o, k) => {
          const on = many ? val.includes(o.value) : val === o.value;
          return `<button type="button" class="opt${on ? " sel" : ""}" role="${many ? "checkbox" : "radio"}" aria-checked="${on}" data-v="${esc(o.value)}"><span class="lt" aria-hidden="true">${many ? (on ? "✓" : "") : String.fromCharCode(65 + k)}</span><span>${esc(o.text)}</span></button>`;
        }).join("")}</div>
        <p class="qt-err" role="alert" hidden></p>
        <div class="rn-nav"><button type="button" class="btn o" data-back ${step === 0 ? "disabled" : ""}>Atrás</button><button type="button" class="btn" data-next>Siguiente</button></div>`;
      root.querySelectorAll(".opt").forEach(b => b.onclick = () => {
        const v = b.dataset.v;
        if (many) { const s = new Set(ans[f.id] || []); s.has(v) ? s.delete(v) : s.add(v); ans[f.id] = [...s]; render(); }
        else { ans[f.id] = v; step++; render(); focusTop(); }
      });
      root.querySelector("[data-back]").onclick = () => { step = Math.max(0, step - 1); render(); focusTop(); };
      root.querySelector("[data-next]").onclick = () => {
        const v = ans[f.id];
        if (!f.optional && (!v || (many && !v.length))) { const e = root.querySelector(".qt-err"); e.textContent = many ? "Elige al menos una opción." : "Elige una opción."; e.hidden = false; return; }
        step++; render(); focusTop();
      };
    }

    function renderContact(n) {
      root.innerHTML = `${head(n, n)}<p class="rn-q">¡Listo! ¿A qué número te escribimos?</p>
        <p class="qt-hint">Déjanos tu WhatsApp para ver tu precio aproximado. Un asesor puede contactarte para resolver tus dudas.</p>
        <form class="rn-form qt-form" novalidate>
          <label>Celular (WhatsApp)<input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="10" placeholder="09XXXXXXXX" value="${esc(contact.phone)}" required></label>
          <label>Tu nombre (opcional)<input name="name" autocomplete="name" maxlength="80" placeholder="Ej.: María Pérez" value="${esc(contact.name)}"></label>
          <label class="rn-check"><input type="checkbox" name="consent" ${contact.consent ? "checked" : ""}> Acepto que For Winners use mis datos para contactarme sobre sus servicios, de acuerdo con la Ley Orgánica de Protección de Datos Personales.</label>
          <label class="rv-hp" aria-hidden="true">No llenar<input name="website" tabindex="-1" autocomplete="off"></label>
          <p class="qt-err" role="alert" hidden></p>
          <div class="rn-nav"><button type="button" class="btn o" data-back>Atrás</button><button type="submit" class="btn">Ver mi precio</button></div>
        </form>`;
      const fm = root.querySelector("form"), err = root.querySelector(".qt-err");
      const fail = m => { err.textContent = m; err.hidden = !m; };
      fm.phone.addEventListener("input", () => { fm.phone.value = fm.phone.value.replace(/\D/g, "").slice(0, 10); });
      root.querySelector("[data-back]").onclick = () => { keep(); step--; render(); focusTop(); };
      const keep = () => { contact = { phone: fm.phone.value, name: fm.name.value, consent: fm.consent.checked }; };
      fm.onsubmit = async e => {
        e.preventDefault(); keep(); fail("");
        if (!/^09\d{8}$/.test(contact.phone)) return fail("Escribe un celular de 10 dígitos que empiece con 09."), fm.phone.focus();
        if (!contact.consent) return fail("Para ver el precio debes aceptar el uso de tus datos."), fm.consent.focus();
        const btn = fm.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Calculando…";
        try {
          const r = await fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: ans, ...contact, website: fm.website.value }) });
          const d = await r.json().catch(() => ({}));
          if (!r.ok || !d.min) throw new Error(d.error || "No pudimos calcular tu precio. Intenta de nuevo.");
          renderResult(d);
        } catch (x) { fail(x.message); btn.disabled = false; btn.textContent = "Ver mi precio"; }
      };
    }

    function renderResult(d) {
      root.innerHTML = `<div class="qt-result">
        <p class="label">Tu precio aproximado</p>
        <p class="qt-price"><span>$${d.min}</span> <small>a</small> <span>$${d.max}</span></p>
        <p class="qt-warn" role="note"><b>Precio general, no definitivo.</b> ${esc(NOTE)}</p>
        <ul class="qt-lines">${d.lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul>
        <div class="row"><a class="btn qt-wa" href="${esc(d.waUrl)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15L2 22l5.1-1.3A10 10 0 1 0 12 2Zm5.8 14.2c-.2.7-1.4 1.3-1.9 1.3-.5.1-1.1.1-1.8-.1a16 16 0 0 1-4.8-2.9c-1.8-1.6-2.9-3.6-3-3.8-.1-.2-.7-1-.7-1.9s.5-1.4.7-1.6c.2-.2.4-.2.6-.2h.4c.2 0 .4 0 .6.5l.8 2c.1.2.1.3 0 .5l-.3.4-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.1 1.5 1.8 1 .9 1.9 1.2 2.2 1.3.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.1.1.7-.1 1.4Z"/></svg> Solicitar proforma personalizada</a><button type="button" class="btn o" data-again>Cotizar otro trabajo</button></div>
      </div>`;
      root.querySelector("[data-again]").onclick = () => { ans = {}; step = 0; render(); focusTop(); };
      focusTop();
    }

    function focusTop() {
      const r = root.getBoundingClientRect();
      if (r.top < 70 || r.top > innerHeight * 0.6) root.scrollIntoView({ block: "start", behavior: "smooth" });
    }

    root.innerHTML = `<p class="rn-load">Cargando el cotizador…</p>`;
    fetch("/api/quote").then(r => r.json()).then(f => { form = f; render(); })
      .catch(() => { root.innerHTML = `<p class="rn-load">No pudimos cargar el cotizador. <a class="lk wal" href="contacto.html">Escríbenos por WhatsApp</a>.</p>`; });
  }

  const start = () => document.querySelectorAll("[data-quote]").forEach(mount);
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
})();
