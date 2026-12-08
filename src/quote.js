// Cotizador de asesoría académica (asesoria.html#cotizar).
// El cliente responde preguntas; el precio aproximado se calcula AQUÍ (no en el navegador) y solo se entrega
// después de dejar su celular y aceptar el tratamiento de datos. El contacto queda en «Interesados» del panel.
//
// PRECIOS: valores de referencia en USD. Ajústalos a tus tarifas reales en PRICES.
// Precio = base del tipo de trabajo × (porcentaje de etapas elegidas) × nivel × urgencia + extras; se muestra como rango.

export const PRICES = {
  // Acompañamiento completo (todas las etapas) por tipo de trabajo.
  base: { ensayo: 40, monografia: 70, articulo: 150, anteproyecto: 60, tesis: 280, tesis_maestria: 450 },
  // Peso de cada etapa sobre el acompañamiento completo (suman 1).
  stages: { tema: 0.12, marco: 0.25, metodo: 0.2, resultados: 0.23, conclusiones: 0.1, revision: 0.1 },
  level: { colegio: 0.75, tecnologia: 0.85, grado: 1, maestria: 1.3 },
  urgency: { holgado: 1, normal: 1.12, urgente: 1.35 },
  extras: { estadistica: 70, encuesta: 30, apa: 25, defensa: 40, antiplagio: 15 },
  spread: 0.15, // ± del rango mostrado
  min: 25, // precio mínimo de cualquier cotización
};

// Trabajos que no tienen todas las etapas de una tesis: solo se cobra el acompañamiento completo de ese trabajo.
const SIMPLE = new Set(["ensayo", "monografia", "anteproyecto"]);

export const QUOTE_FORM = [
  { id: "tipo", q: "¿Qué trabajo necesitas?", type: "one", options: [
    ["tesis", "Tesis o trabajo de titulación"], ["tesis_maestria", "Tesis de maestría"], ["anteproyecto", "Anteproyecto o perfil de tesis"],
    ["articulo", "Artículo científico"], ["monografia", "Monografía o proyecto de aula"], ["ensayo", "Ensayo o informe"]] },
  { id: "nivel", q: "¿En qué nivel estudias?", type: "one", options: [
    ["colegio", "Colegio (proyecto de grado)"], ["tecnologia", "Instituto o tecnología"], ["grado", "Universidad (tercer nivel)"], ["maestria", "Maestría (cuarto nivel)"]] },
  { id: "etapas", q: "¿En qué partes necesitas acompañamiento?", hint: "Elige todas las que necesites.", type: "many", skipIf: { tipo: [...SIMPLE] }, options: [
    ["tema", "Tema, problema y objetivos"], ["marco", "Marco teórico y antecedentes"], ["metodo", "Metodología"],
    ["resultados", "Resultados y discusión"], ["conclusiones", "Conclusiones y recomendaciones"], ["revision", "Revisión final y correcciones del tutor"]] },
  { id: "extras", q: "¿Necesitas algo más?", hint: "Opcional. Puedes elegir varias o ninguna.", type: "many", optional: true, options: [
    ["estadistica", "Análisis estadístico (SPSS, Excel o R)"], ["encuesta", "Diseño y validación de encuesta"], ["apa", "Formato APA 7 y normas de tu universidad"],
    ["defensa", "Preparación de la defensa (diapositivas y simulacro)"], ["antiplagio", "Revisión de similitud (antiplagio)"]] },
  { id: "plazo", q: "¿Para cuándo lo necesitas?", type: "one", options: [
    ["holgado", "En más de 2 meses"], ["normal", "Entre 1 y 2 meses"], ["urgente", "En menos de 1 mes"]] },
  { id: "modalidad", q: "¿Cómo prefieres las asesorías?", type: "one", options: [
    ["presencial", "Presencial en Ibarra"], ["linea", "En línea"], ["mixta", "Mixta"]] },
];

const label = (id, v) => (QUOTE_FORM.find(f => f.id === id)?.options.find(o => o[0] === v) || [, v])[1];
const round5 = n => Math.max(PRICES.min, Math.round(n / 5) * 5);

/** Valida las respuestas y calcula el rango. Devuelve { error } o { min, max, summary, lines }. */
export function quote(a = {}) {
  const one = (id) => { const f = QUOTE_FORM.find(x => x.id === id); return f.options.some(o => o[0] === a[id]) ? a[id] : null; };
  const many = (id) => { const f = QUOTE_FORM.find(x => x.id === id); return [...new Set((Array.isArray(a[id]) ? a[id] : []).filter(v => f.options.some(o => o[0] === v)))]; };
  const tipo = one("tipo"), nivel = one("nivel"), plazo = one("plazo"), modalidad = one("modalidad");
  if (!tipo || !nivel || !plazo || !modalidad) return { error: "Responde todas las preguntas" };
  const simple = SIMPLE.has(tipo);
  const etapas = simple ? [] : many("etapas");
  if (!simple && !etapas.length) return { error: "Elige al menos una parte del trabajo" };
  const extras = many("extras");

  const share = simple ? 1 : etapas.reduce((s, e) => s + PRICES.stages[e], 0);
  const core = PRICES.base[tipo] * share * PRICES.level[nivel] * PRICES.urgency[plazo];
  const add = extras.reduce((s, e) => s + PRICES.extras[e], 0);
  const mid = core + add;
  const min = round5(mid * (1 - PRICES.spread)), max = Math.max(min + 10, round5(mid * (1 + PRICES.spread)));

  const lines = [
    `Trabajo: ${label("tipo", tipo)}`,
    `Nivel: ${label("nivel", nivel)}`,
    ...(simple ? [] : [`Acompañamiento en: ${etapas.map(e => label("etapas", e)).join("; ")}`]),
    ...(extras.length ? [`Extras: ${extras.map(e => label("extras", e)).join("; ")}`] : []),
    `Plazo: ${label("plazo", plazo)}`,
    `Modalidad: ${label("modalidad", modalidad)}`,
  ];
  return { min, max, lines, summary: `${label("tipo", tipo)} · ${label("nivel", nivel)} · $${min}–$${max}` };
}

/** Lo que necesita el navegador para mostrar las preguntas (sin precios). */
export const quoteForm = () => QUOTE_FORM.map(({ id, q, hint, type, options, optional, skipIf }) => ({ id, q, hint, type, optional: !!optional, skipIf, options: options.map(([value, text]) => ({ value, text })) }));
