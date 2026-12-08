import { startAttempt, gradeAttempt } from "./engine.js";
import { publicCatalog, QUIZZES } from "./catalog.js";
import { sendEmail, normalizePhone, summaryLine, waLink, adminHtml } from "./notify.js";
import { checkEmail } from "./email-check.js";
import { practiceCatalog, practiceSet } from "./practice.js";
import { withContent, media, publishedWa } from "./content.js";
import { quote, quoteForm } from "./quote.js";
import { REVIEWS_SCHEMA, reviewsConfig, submitReview, notifyReview, publicReviews, googleReviews } from "./reviews.js";

const DEFAULT_WA = "593999769785";
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
// Intentos permitidos por IP: evita que alguien automatice la descarga de los bancos de preguntas.
const LIMITS = { practice: [[3600, 120], [86400, 400]], start: [[3600, 15], [86400, 40]], submit: [[3600, 20]], lead: [[3600, 10]], reviewTry: [[3600, 30]], quote: [[3600, 12], [86400, 30]], review: [[3600, 3], [86400, 6]], google: [[3600, 30]], check: [[3600, 60]] };
const bad = msg => json({ error: msg }, 400);
const tooMany = () => json({ error: "Demasiados envíos seguidos. Intenta en unos minutos." }, 429);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/m/")) return media(env, url.pathname.slice(3), request);
    // El administrador de reseñas vive en el panel (mismo inicio de sesión que el resto del panel).
    if (/^\/admin(\/resenas)?\/?$/.test(url.pathname)) return Response.redirect("https://admin.forwinnersec.com/resenas", 302);
    if (!url.pathname.startsWith("/api/")) return withContent(await env.ASSETS.fetch(request), env, url);
    try {
      return await api(request, env, ctx, url);
    } catch (e) {
      console.error(e);
      return json({ error: "Error interno" }, 500);
    }
  },
};

// Crea las tablas si aún no existen (equivale a las migraciones), para que el sitio
// funcione aunque no se hayan aplicado a mano en D1.
let schemaReady = null;
function ensureSchema(env) {
  if (!env.DB) return Promise.resolve();
  schemaReady ||= env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS assessments (id TEXT PRIMARY KEY, quiz TEXT NOT NULL, level TEXT, full_name TEXT NOT NULL, email TEXT, phone TEXT, score_pct INTEGER, result_json TEXT NOT NULL, email_status TEXT, whatsapp_status TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_assessments_quiz_date ON assessments(quiz, created_at)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS inquiries (id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, email TEXT, phone TEXT, interested_course TEXT, message TEXT, status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'enrolled', 'closed')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS rate_limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, reset_at INTEGER NOT NULL)"),
    ...REVIEWS_SCHEMA.map(q => env.DB.prepare(q)),
  ]).catch(e => { console.error("schema", e); schemaReady = null; });
  return schemaReady;
}

async function api(request, env, ctx, url) {
  const p = url.pathname;
  await ensureSchema(env);
  if (p === "/api/catalog" && request.method === "GET") return json(publicCatalog());

  // Práctica gratuita por tema: preguntas generadas con respuesta y explicación (sin datos de contacto).
  if (p === "/api/practice" && request.method === "GET") return json(practiceCatalog());
  if (p === "/api/practice" && request.method === "POST") {
    if (await limited(env, request, "practice")) return tooMany();
    const b = await body(request);
    const set = practiceSet(String(b.topic || ""), 5);
    return set ? json(set) : bad("Tema no encontrado");
  }

  // Verificación del correo mientras el usuario escribe (formato, dominio con correo y desechables).
  if (p === "/api/check-email" && request.method === "GET") {
    if (await limited(env, request, "check")) return tooMany();
    return json(await checkEmail(url.searchParams.get("e") || ""));
  }

  if (p === "/api/quiz/start" && request.method === "POST") {
    if (await limited(env, request, "start")) return json({ error: "Alcanzaste el límite de simuladores por ahora. Vuelve más tarde o escríbenos por WhatsApp para practicar con un tutor." }, 429);
    const b = await body(request);
    const seen = Array.isArray(b.seen) ? b.seen.filter(x => typeof x === "string").slice(-3000) : [];
    const sections = Array.isArray(b.sections) ? b.sections.map(String).slice(0, 10) : [];
    const attempt = startAttempt(String(b.quiz), String(b.level), { seen, sections });
    return attempt ? json(attempt) : bad("Simulador no encontrado");
  }

  // Inglés y test vocacional: resultado sin datos de contacto (sin revelar respuestas).
  if (p === "/api/quiz/grade" && request.method === "POST") {
    if (await limited(env, request, "submit")) return tooMany();
    const b = await body(request);
    if (QUIZZES[b.quiz]?.flow !== "open") return bad("Este simulador requiere tus datos para ver el resultado");
    const result = gradeAttempt(String(b.quiz), String(b.level), answersOf(b), "summary");
    return result ? json({ result, waUrl: waFor(env, result) }) : bad("No hay respuestas válidas");
  }

  // Diagnóstico y simuladores de admisión: el resultado se muestra después de dejar los datos.
  // Inglés y test vocacional: los datos desbloquean el informe completo en PDF.
  if ((p === "/api/quiz/submit" || p === "/api/quiz/report") && request.method === "POST") {
    if (await limited(env, request, "submit")) return tooMany();
    const b = await body(request);
    if (b.website) return json({ ok: true }); // honeypot anti-bots
    const contact = await checkContact(b.contact);
    if (contact.error) return bad(contact.error);
    const mode = p === "/api/quiz/report" ? "full" : "gate";
    const result = gradeAttempt(String(b.quiz), String(b.level), answersOf(b), mode);
    if (!result) return bad("No hay respuestas válidas");
    const id = crypto.randomUUID();
    await saveAttempt(env, id, result, contact);
    ctx.waitUntil(notifyAdmin(env, result, contact));
    return json({ id, result, waUrl: waFor(env, result), contact: { name: contact.name } });
  }

  if (p === "/api/lead" && request.method === "POST") {
    if (await limited(env, request, "lead")) return tooMany();
    const b = await body(request);
    if (b.website) return json({ ok: true });
    const contact = await checkContact(b);
    if (contact.error) return bad(contact.error);
    const service = String(b.service || "Asesoría académica").slice(0, 80);
    const message = String(b.message || "").slice(0, 1000);
    if (env.DB) {
      try {
        await env.DB.prepare("INSERT INTO inquiries (full_name, email, phone, interested_course, message) VALUES (?, ?, ?, ?, ?)")
          .bind(contact.name, contact.email, contact.phone, service, message || null).run();
      } catch (e) { console.error("lead db", e); }
    }
    if (env.ADMIN_EMAIL) ctx.waitUntil(sendEmail(env, { to: env.ADMIN_EMAIL, subject: `Nuevo contacto: ${service}`, html: adminHtml({ Nombre: contact.name, Correo: contact.email, WhatsApp: contact.phone, Servicio: service, Mensaje: message }, `<p><a href="${waLink(contact.phone, `Hola ${contact.name}, te escribimos de For Winners.`)}">Escribirle por WhatsApp</a></p>`) }));
    return json({ ok: true, name: contact.name });
  }

  // Cotizador de asesoría: preguntas (sin precios) y precio aproximado a cambio del celular.
  if (p === "/api/quote" && request.method === "GET") return json(quoteForm());
  if (p === "/api/quote" && request.method === "POST") {
    if (await limited(env, request, "quote")) return tooMany();
    const b = await body(request);
    if (b.website) return json({ ok: true }); // honeypot anti-bots
    const q = quote(b.answers);
    if (q.error) return bad(q.error);
    const digits = String(b.phone || "").replace(/\D/g, "");
    if (!/^09\d{8}$/.test(digits)) return bad("El celular debe tener 10 dígitos y empezar con 09");
    if (b.consent !== true) return bad("Debes aceptar el uso de tus datos para ver el precio");
    const phone = normalizePhone(digits);
    const name = String(b.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
    const message = `Cotización web: $${q.min}–$${q.max}\n${q.lines.join("\n")}`;
    if (env.DB) {
      try {
        await env.DB.prepare("INSERT INTO inquiries (full_name, email, phone, interested_course, message) VALUES (?, ?, ?, ?, ?)")
          .bind(name || "Cotización web (sin nombre)", null, phone, "Asesoría académica (cotización)", message).run();
      } catch (e) { console.error("quote db", e); }
    }
    if (env.ADMIN_EMAIL) ctx.waitUntil(sendEmail(env, { to: env.ADMIN_EMAIL, subject: `Nueva cotización: ${q.summary}`, html: adminHtml({ Nombre: name, WhatsApp: phone, "Precio mostrado": `$${q.min} – $${q.max}`, Detalle: q.lines.join(" · ") }, `<p><a href="${waLink(phone, `Hola${name ? " " + name.split(" ")[0] : ""}, te escribimos de For Winners por tu cotización de asesoría académica.`)}">Escribirle por WhatsApp</a></p>`) }));
    const wa = waLink(publishedWa() || env.WA_NUMBER || DEFAULT_WA, `Hola For Winners${name ? ", soy " + name : ""}. Hice la cotización en la web (aprox. $${q.min}–$${q.max}) y quiero una proforma personalizada.\n\n${q.lines.join("\n")}`);
    return json({ min: q.min, max: q.max, lines: q.lines, waUrl: wa });
  }

  // Reseñas: datos del formulario, envío (queda pendiente), aprobadas para la web y reseñas de Google.
  if (p === "/api/reviews/form" && request.method === "GET") return json(await reviewsConfig(env));
  if (p === "/api/reviews" && request.method === "GET") return json(await publicReviews(env));
  if (p === "/api/reviews/google" && request.method === "GET") {
    if (await limited(env, request, "google")) return tooMany();
    return json(await googleReviews(env));
  }
  if (p === "/api/reviews" && request.method === "POST") {
    if (await limited(env, request, "reviewTry")) return tooMany();
    const b = await body(request);
    if (b.website) return json({ ok: true }); // honeypot anti-bots
    // Máximo 3 reseñas guardadas por hora y 6 por día desde la misma IP (los intentos con errores no cuentan aquí).
    const r = await submitReview(env, b, () => limited(env, request, "review"));
    if (r.limited) return json({ error: "Ya recibimos varias reseñas desde tu conexión. Si necesitas cambiar algo, escríbenos por WhatsApp." }, 429);
    if (r.error) return bad(r.error);
    ctx.waitUntil(notifyReview(env, r.review));
    return json({ ok: true, name: r.review.name.split(" ")[0], googleReviewUrl: env.GOOGLE_REVIEW_URL || "" });
  }

  return json({ error: "No encontrado" }, 404);
}

const answersOf = b => (Array.isArray(b.answers) ? b.answers.filter(x => x && typeof x.id === "string") : []);
const waFor = (env, result) => waLink(publishedWa() || env.WA_NUMBER || DEFAULT_WA, result.cta.wa + summaryLine(result));

async function limited(env, request, action) {
  if (!env.DB) return false;
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const now = Math.floor(Date.now() / 1000);
  try {
    for (const [win, max] of LIMITS[action]) {
      const k = `${action}:${win}:${ip}`;
      const row = await env.DB.prepare(
        "INSERT INTO rate_limits (k, n, reset_at) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN reset_at <= ?3 THEN 1 ELSE n + 1 END, reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END RETURNING n"
      ).bind(k, now + win, now).first();
      if (row && row.n > max) return true;
    }
  } catch (e) { console.error("rate limit", e); }
  return false;
}

async function body(request) {
  try {
    const text = await request.text();
    if (text.length > 200000) return {};
    return JSON.parse(text) || {};
  } catch { return {}; }
}

// Nombre y apellido, celular ecuatoriano de 10 dígitos (09…), correo verificable y aceptación de datos.
async function checkContact(c = {}) {
  const name = String(c.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const digits = String(c.phone || "").replace(/\D/g, "");
  if (name.split(" ").filter(w => w.length >= 2).length < 2) return { error: "Escribe tu nombre y apellido" };
  if (!/^09\d{8}$/.test(digits)) return { error: "El celular debe tener 10 dígitos y empezar con 09" };
  const mail = await checkEmail(c.email);
  if (!mail.ok) return { error: mail.reason || "El correo no es válido" };
  if (!c.consent) return { error: "Debes aceptar el tratamiento de datos" };
  return { name, email: mail.email, phone: normalizePhone(digits) };
}

async function saveAttempt(env, id, result, contact) {
  if (!env.DB) return;
  const score = result.kind === "vocational" ? null : result.pct;
  const note = `${result.title} (${result.label}): ${summaryLine(result)}`;
  try {
    await env.DB.prepare("INSERT INTO assessments (id, quiz, level, full_name, email, phone, score_pct, result_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, result.quiz, result.level, contact.name, contact.email, contact.phone, score, JSON.stringify(result)).run();
    await env.DB.prepare("INSERT INTO inquiries (full_name, email, phone, interested_course, message) VALUES (?, ?, ?, ?, ?)")
      .bind(contact.name, contact.email, contact.phone, result.cta.service, note).run();
  } catch (e) { console.error("save attempt", e); }
}

// Aviso interno opcional al equipo de For Winners (el estudiante no recibe envíos: descarga su informe).
async function notifyAdmin(env, result, contact) {
  if (!env.ADMIN_EMAIL) return;
  const summary = summaryLine(result);
  await sendEmail(env, {
    to: env.ADMIN_EMAIL, subject: `Lead ${result.cta.service}: ${contact.name} · ${summary}`,
    html: adminHtml({ Nombre: contact.name, Correo: contact.email, WhatsApp: contact.phone, Prueba: `${result.title} · ${result.label}`, Resultado: summary, Prioridades: (result.weak || []).join(", ") },
      `<p><a href="${waLink(contact.phone, `Hola ${contact.name.split(" ")[0]}, te escribimos de For Winners por tu resultado en ${result.title}.`)}">Escribirle por WhatsApp</a></p>`),
  });
}
