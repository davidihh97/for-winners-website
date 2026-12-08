// Reseñas de clientes: formulario público (/resena), sección en la web y, si se activa, reseñas de Google.
// - Las reseñas del sitio se guardan en D1 (tabla reviews) y entran como "pendientes": se aprueban en el panel
//   (admin.forwinnersec.com/resenas). La web solo recibe las aprobadas y nunca el correo ni el servicio.
// - Reseñas de Google (Places API New): se piden desde el servidor (la clave nunca llega al navegador) y NO se guardan:
//   los términos de Google Maps Platform prohíben almacenar o copiar reseñas. Solo se cuenta cuántas consultas se hacen al mes.

import { checkEmail } from "./email-check.js";
import { sendEmail, adminHtml } from "./notify.js";

export const DEFAULT_SERVICES = [
  "Preuniversitario",
  "Simuladores de admisión",
  "Test vocacional",
  "Nivelación escolar",
  "Tareas dirigidas",
  "Inglés",
  "Asesoría académica (tesis)",
  "Computación e IA",
];

const MONTH = /^(19|20)\d{2}-(0[1-9]|1[0-2])$/;

export const REVIEWS_SCHEMA = [
  "CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, service TEXT, rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL, service_month TEXT, shown_month TEXT, consent INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')), is_test INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT)",
  "CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status, shown_month)",
];

const on = v => String(v || "").toLowerCase() === "true";

/** Configuración que el panel guarda en content.key = 'reviews_config' ({ services: [...] }). */
export async function reviewsConfig(env) {
  let services = DEFAULT_SERVICES;
  try {
    const row = env.DB && (await env.DB.prepare("SELECT value FROM content WHERE key = 'reviews_config'").first());
    const v = row ? JSON.parse(row.value) : null;
    if (v && Array.isArray(v.services) && v.services.filter(Boolean).length) services = v.services.map(s => String(s).trim()).filter(Boolean).slice(0, 40);
  } catch (e) { if (!/no such table/i.test(String(e))) console.error("reviews config", e); }
  return { services, googleReviewUrl: env.GOOGLE_REVIEW_URL || "", google: googleEnabled(env) };
}

/** Valida y guarda una reseña nueva como pendiente. Devuelve { error } o { ok, review }. */
export async function submitReview(env, b, isLimited = async () => false) {
  const name = String(b.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (name.length < 3 || !/\p{L}/u.test(name)) return { error: "Escribe tu nombre" };
  const mail = await checkEmail(b.email);
  if (!mail.ok) return { error: mail.reason || "El correo no es válido" };
  const { services } = await reviewsConfig(env);
  const service = String(b.service || "").trim();
  if (!services.includes(service)) return { error: "Elige el servicio que contrataste" };
  const rating = Number(b.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Elige una calificación de 1 a 5 estrellas" };
  const text = String(b.body || "").trim().replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n");
  if (text.length < 20) return { error: "La reseña debe tener al menos 20 caracteres" };
  if (text.length > 1500) return { error: "La reseña puede tener hasta 1500 caracteres" };
  const month = String(b.month || "");
  if (!MONTH.test(month)) return { error: "Indica el mes y el año del servicio" };
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  if (month > thisMonth || month < "2010-01") return { error: "El mes del servicio no es válido" };
  if (b.consent !== true) return { error: "Debes autorizar la publicación de tu nombre y reseña" };
  const review = { name, email: mail.email, service, rating, body: text, month };
  if (await isLimited()) return { limited: true };
  await env.DB.prepare("INSERT INTO reviews (name, email, service, rating, body, service_month, shown_month, consent) VALUES (?, ?, ?, ?, ?, ?, ?, 1)")
    .bind(name, mail.email, service, rating, text, month, month).run();
  return { ok: true, review };
}

export function notifyReview(env, r) {
  if (!env.ADMIN_EMAIL) return Promise.resolve();
  const stars = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
  return sendEmail(env, {
    to: env.ADMIN_EMAIL,
    subject: `Nueva reseña (${r.rating}★) de ${r.name}`,
    html: adminHtml({ Nombre: r.name, Correo: r.email, Servicio: r.service, Calificación: stars, "Mes del servicio": r.month, Reseña: r.body },
      `<p>Está pendiente. Apruébala o recházala en <a href="https://admin.forwinnersec.com/resenas">admin.forwinnersec.com/resenas</a>.</p>`),
  });
}

/** Reseñas aprobadas del sitio: solo los datos que también muestra Google (nombre, estrellas, texto y fecha). */
let pubCache = { at: 0, value: null };
export async function publicReviews(env) {
  if (pubCache.value && Date.now() - pubCache.at < 30_000) return pubCache.value;
  const { results } = await env.DB.prepare(
    "SELECT name, rating, body, shown_month FROM reviews WHERE status = 'approved' ORDER BY shown_month DESC, id DESC LIMIT 200"
  ).all();
  const items = results.map(r => ({ source: "site", name: r.name, rating: r.rating, text: r.body, date: r.shown_month }));
  const count = items.length;
  const avg = count ? Math.round((items.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
  const value = { items, stats: { avg, count }, google: googleEnabled(env) };
  pubCache = { at: Date.now(), value };
  return value;
}
export const clearReviewsCache = () => { pubCache = { at: 0, value: null }; };

/* ===================== Google (Places API New) ===================== */

export const googleEnabled = env => on(env.ENABLE_GOOGLE_REVIEWS) && !!env.GOOGLE_PLACE_ID && !!env.GOOGLE_PLACES_API_KEY;

/**
 * Reseñas de Google en vivo (máximo 5, las elige Google: la API New no permite ordenarlas ni pedir más).
 * Cada consulta usa el SKU "Place Details Enterprise + Atmosphere" (1.000 gratis al mes).
 * Para no pasar del gratis hay un tope mensual (GOOGLE_MONTHLY_CAP, 900 por defecto): al llegar, la web
 * muestra solo las reseñas del sitio hasta el mes siguiente.
 */
export async function googleReviews(env) {
  if (!googleEnabled(env)) return { enabled: false };
  const cap = Number(env.GOOGLE_MONTHLY_CAP) || 900;
  const d = new Date();
  const k = `gplaces:${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
  const row = await env.DB.prepare(
    "INSERT INTO rate_limits (k, n, reset_at) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n"
  ).bind(k, Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000)).first();
  if (row && row.n > cap) return { enabled: true, items: [], capped: true };

  const id = encodeURIComponent(env.GOOGLE_PLACE_ID);
  const res = await fetch(`https://places.googleapis.com/v1/places/${id}?languageCode=es&regionCode=EC`, {
    headers: {
      "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY,
      "X-Goog-FieldMask": "rating,userRatingCount,googleMapsUri,reviews",
    },
  });
  if (!res.ok) {
    console.error("google places", res.status, (await res.text()).slice(0, 300));
    return { enabled: true, items: [], error: true };
  }
  const p = await res.json();
  const items = (p.reviews || []).map(r => ({
    source: "google",
    name: r.authorAttribution?.displayName || "Usuario de Google",
    authorUri: r.authorAttribution?.uri || "",
    photo: r.authorAttribution?.photoUri || "",
    rating: r.rating || 0,
    text: r.text?.text || r.originalText?.text || "",
    date: r.publishTime || "",
    relative: r.relativePublishTimeDescription || "",
    uri: r.googleMapsUri || p.googleMapsUri || "",
  })).filter(r => r.rating);
  return {
    enabled: true,
    items,
    place: { rating: p.rating || 0, count: p.userRatingCount || 0, uri: p.googleMapsUri || env.GOOGLE_REVIEW_URL || "" },
  };
}
