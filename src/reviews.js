// Reseñas de clientes: formulario público (/resena) y sección en la web. Todo gratis (Cloudflare Workers + D1).
// - Las reseñas del sitio se guardan en D1 (tabla reviews) y entran como "pendientes": se aprueban en el panel
//   (admin.forwinnersec.com/resenas). La web solo recibe las aprobadas y nunca el correo ni el servicio.
// - Google: solo un enlace gratuito (GOOGLE_REVIEW_URL) para que el cliente deje también su reseña allá.
//   No se usa la API de Google Places porque exige una cuenta de facturación con tarjeta.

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
  "CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, service TEXT, rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL, service_month TEXT, shown_month TEXT, consent INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')), is_test INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT, photo BLOB, photo_mime TEXT, photo_at TEXT)",
  "CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status, shown_month)",
];

// Fotos de los clientes: columnas photo, photo_mime y photo_at. Si la tabla es anterior, se agregan solas (sin migración).
let photoCols = null;
export function ensurePhotoColumns(env) {
  photoCols ||= (async () => {
    for (const c of ["photo BLOB", "photo_mime TEXT", "photo_at TEXT"]) {
      try { await env.DB.prepare(`ALTER TABLE reviews ADD COLUMN ${c}`).run(); }
      catch (e) { if (!/duplicate column/i.test(String(e))) { photoCols = null; throw e; } }
    }
  })();
  return photoCols;
}

const PHOTO_MAX = 200_000; // bytes (el navegador la reduce a 320×320 antes de enviarla)
/** Foto opcional en data URL (jpeg, png o webp). Devuelve null, { bytes, mime } o { error }. */
function parsePhoto(raw) {
  if (!raw) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(raw));
  if (!m) return { error: "La foto no es válida. Usa una imagen JPG o PNG." };
  let bin;
  try { bin = atob(m[2]); } catch { return { error: "La foto no es válida." }; }
  if (bin.length > PHOTO_MAX) return { error: "La foto es demasiado pesada." };
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  const sig = { "image/jpeg": [0xff, 0xd8, 0xff], "image/png": [0x89, 0x50, 0x4e, 0x47], "image/webp": [0x52, 0x49, 0x46, 0x46] }[m[1]];
  if (!sig.every((b, i) => bytes[i] === b)) return { error: "La foto no es válida." };
  return { bytes, mime: m[1] };
}

/** Configuración que el panel guarda en content.key = 'reviews_config' ({ services: [...] }). */
export async function reviewsConfig(env) {
  let services = DEFAULT_SERVICES;
  try {
    const row = env.DB && (await env.DB.prepare("SELECT value FROM content WHERE key = 'reviews_config'").first());
    const v = row ? JSON.parse(row.value) : null;
    if (v && Array.isArray(v.services) && v.services.filter(Boolean).length) services = v.services.map(s => String(s).trim()).filter(Boolean).slice(0, 40);
  } catch (e) { if (!/no such table/i.test(String(e))) console.error("reviews config", e); }
  return { services, googleReviewUrl: env.GOOGLE_REVIEW_URL || "" };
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
  const photo = parsePhoto(b.photo);
  if (photo?.error) return photo;
  const review = { name, email: mail.email, service, rating, body: text, month, photo: !!photo };
  if (await isLimited()) return { limited: true };
  await ensurePhotoColumns(env);
  await env.DB.prepare("INSERT INTO reviews (name, email, service, rating, body, service_month, shown_month, consent, photo, photo_mime, photo_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, CASE WHEN ? IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END)")
    .bind(name, mail.email, service, rating, text, month, month, photo ? photo.bytes : null, photo ? photo.mime : null, photo ? 1 : null).run();
  return { ok: true, review };
}

export function notifyReview(env, r) {
  if (!env.ADMIN_EMAIL) return Promise.resolve();
  const stars = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
  return sendEmail(env, {
    to: env.ADMIN_EMAIL,
    subject: `Nueva reseña (${r.rating}★) de ${r.name}`,
    html: adminHtml({ Nombre: r.name, Correo: r.email, Servicio: r.service, Calificación: stars, "Mes del servicio": r.month, Foto: r.photo ? "Sí" : "No", Reseña: r.body },
      `<p>Está pendiente. Apruébala o recházala en <a href="https://admin.forwinnersec.com/resenas">admin.forwinnersec.com/resenas</a>.</p>`),
  });
}

/** Reseñas aprobadas: solo nombre, estrellas, fecha y texto (nunca el correo ni el servicio). */
let pubCache = { at: 0, value: null };
export async function publicReviews(env) {
  if (pubCache.value && Date.now() - pubCache.at < 30_000) return pubCache.value;
  await ensurePhotoColumns(env);
  const { results } = await env.DB.prepare(
    "SELECT id, name, rating, body, shown_month, photo_at FROM reviews WHERE status = 'approved' ORDER BY shown_month DESC, id DESC LIMIT 200"
  ).all();
  const items = results.map(r => ({
    source: "site", name: r.name, rating: r.rating, text: r.body, date: r.shown_month,
    photo: r.photo_at ? `/api/reviews/photo/${r.id}?v=${encodeURIComponent(r.photo_at)}` : "",
  }));
  const count = items.length;
  const avg = count ? Math.round((items.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
  const value = { items, stats: { avg, count }, googleReviewUrl: env.GOOGLE_REVIEW_URL || "" };
  pubCache = { at: Date.now(), value };
  return value;
}
/** Foto de una reseña APROBADA (las pendientes solo se ven en el panel). */
export async function reviewPhoto(env, id) {
  await ensurePhotoColumns(env);
  const row = await env.DB.prepare("SELECT photo, photo_mime FROM reviews WHERE id = ? AND status = 'approved' AND photo IS NOT NULL").bind(id).first();
  if (!row) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(row.photo), { headers: { "Content-Type": row.photo_mime || "image/jpeg", "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" } });
}

export const clearReviewsCache = () => { pubCache = { at: 0, value: null }; };
