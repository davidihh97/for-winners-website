// Ganchos de la portada (uno al azar en cada visita). Para cambiar textos o fotos, edita aquí.

// Temporada de admisión: hasta esta fecha la portada SIEMPRE abre con el preuniversitario
// (salvo que lo ocultes desde el panel) y el servicio lleva la etiqueta «Inscripciones abiertas».
// Después vuelve sola a mostrar un servicio al azar. Cámbiala en cada temporada.
export const PRE_SEASON = { until: "2027-03-07", tag: "Inscripciones abiertas" };
export const inPreSeason = (now = new Date()) => now <= new Date(PRE_SEASON.until + "T23:59:59");

export const HEROES = [
  { k: "pre", label: "Preuniversitario 2027", hook: "Tu cupo empieza hoy.", lead: "Presencial en Ibarra para la UTN, la Central, la UPEC y Yachay Tech. Virtual para todas las universidades públicas del Ecuador.",
    facts: ["Inscripciones abiertas", "Presencial en Ibarra o virtual", "Exámenes de admisión: enero a marzo 2027"], cta: ["preuniversitario.html", "Ver cursos"], alt: ["preuniversitario.html#cronogramas", "Buscar mi universidad"], img: "media/preuniversitario.jpg", alt_img: "Estudiantes rindiendo un examen" },
  { k: "sim", label: "Simuladores de admisión · gratis", hook: "¿Cuánto te falta para tu cupo?", lead: "Mídete en 30 minutos con la estructura y el ritmo del examen real de la Central, la UPEC, Yachay Tech o la UTN.",
    facts: ["Preguntas básicas y avanzadas", "Resultado por sección", "Informe en PDF"], cta: ["simuladores.html", "Hacer un simulador"], alt: ["practica.html", "Practicar por tema"], img: "media/simuladores.jpg", alt_img: "Cronómetro sobre una hoja de examen" },
  { k: "voc", label: "Test vocacional · gratis", hook: "¿Qué carrera es para ti?", lead: "Tus intereses, tu forma de ser y lo que buscas en un trabajo, comparados con 86 carreras de pregrado del Ecuador.",
    facts: ["61 preguntas · 10 minutos", "Resultado al instante", "Informe de 5 páginas"], cta: ["test-vocacional.html", "Hacer el test"], img: "media/test-vocacional.jpg", alt_img: "Joven pensando en su futuro junto a una ventana" },
  { k: "diag", label: "Diagnóstico académico · gratis", hook: "Descubre qué te falta reforzar.", lead: "Matemática, Física, Química o Lengua: en 12 preguntas ves tu nivel tema por tema.",
    facts: ["Escuela, colegio o universidad", "Resultado por tema", "Informe en PDF"], cta: ["diagnostico.html", "Empezar diagnóstico"], alt: ["nivelacion.html", "Ver nivelación"], img: "media/diagnostico.jpg", alt_img: "Estudiante resolviendo un ejercicio con regla" },
  { k: "eng", label: "Inglés · A1 a C1", hook: "Del primer saludo a la certificación.", lead: "Clases por niveles con enfoque Cambridge y práctica gratis de grammar, writing y reading.",
    facts: ["5 niveles", "Prueba de nivel", "Práctica con resultado al instante"], cta: ["ingles.html", "Ver niveles"], alt: ["ingles.html#practica", "Practicar gratis"], img: "media/ingles.jpg", alt_img: "Dos jóvenes conversando en inglés" },
  { k: "niv", label: "Nivelación y tareas dirigidas", hook: "Ponte al día, a tu ritmo.", lead: "Matemáticas, Física e Inglés con un profesor solo para ti, en primaria, bachillerato y universidad.",
    facts: ["Desde $6 la hora", "Clases individuales", "Paquetes de horas"], cta: ["nivelacion.html", "Ver precios"], img: "media/nivelacion.jpg", alt_img: "Tutor explicando un ejercicio de matemáticas" },
  { k: "ase", label: "Asesoría académica", hook: "Tu tesis, con alguien que ya sabe el camino.", lead: "Tesis, monografías, ensayos y artículos: te acompañamos del tema a la defensa. Presencial en Ibarra o en línea.",
    facts: ["Del tema a la defensa", "Normas APA 7", "Guía gratis en PDF"], cta: ["asesoria.html", "Ver asesoría"], alt: ["asesoria.html#guia", "Descargar guía"], img: "media/asesoria.jpg", alt_img: "Estudiante revisando su tesis" },
  { k: "comp", label: "Computación e IA", hook: "La tecnología, a tu favor.", lead: "Word, Excel, Google y herramientas de inteligencia artificial para tus tareas, tu tesis o tu trabajo.",
    facts: ["Niños, jóvenes y adultos", "Clases prácticas", "Uso responsable de la IA"], cta: ["computacion.html", "Ver módulos"], img: "media/computacion.jpg", alt_img: "Manos escribiendo en una laptop" },
];
