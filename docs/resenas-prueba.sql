-- Reseñas de PRUEBA (is_test = 1) para ver cómo se ve la sección.
-- Cargar:  npx wrangler d1 execute for-winners-db --remote --file=docs/resenas-prueba.sql
-- Borrar:  npx wrangler d1 execute for-winners-db --remote --command="DELETE FROM reviews WHERE is_test = 1"
INSERT INTO reviews (name, email, service, rating, body, service_month, shown_month, status, is_test) VALUES
('Camila Andrade (prueba)', 'camila.prueba@example.com', 'Preuniversitario', 5, 'Los simulacros eran iguales al examen real. Llegué tranquila y aprobé en la primera convocatoria. Los profes siempre resolvían mis dudas, incluso por WhatsApp.', '2026-08', '2026-08', 'approved', 1),
('Mateo Rosero (prueba)', 'mateo.prueba@example.com', 'Nivelación escolar', 5, 'Tenía problemas con Física y en dos meses subí mis notas. Explican con paciencia y con muchos ejercicios.', '2026-05', '2026-05', 'approved', 1),
('Daniela Vaca (prueba)', 'daniela.prueba@example.com', 'Inglés', 4, 'Muy buenas clases de inglés, grupos pequeños y mucha práctica de conversación. Me hubiera gustado tener más horarios en la tarde.', '2026-02', '2026-02', 'approved', 1),
('Sebastián Ortiz (prueba)', 'sebastian.prueba@example.com', 'Asesoría académica (tesis)', 5, 'Me ayudaron a ordenar mi tesis con normas APA 7 y a preparar la defensa. Pasé con muy buena nota.', '2025-11', '2025-11', 'approved', 1),
('Valentina Guerrero (prueba)', 'valentina.prueba@example.com', 'Test vocacional', 5, 'El test vocacional y la orientación me ayudaron a decidirme por Ingeniería Ambiental. Súper recomendado.', '2025-07', '2025-07', 'approved', 1),
('Joel Benavides (prueba)', 'joel.prueba@example.com', 'Computación e IA', 4, 'Aprendí Excel desde cero y ahora lo uso en mi trabajo todos los días. Clases prácticas y bien explicadas.', '2025-03', '2025-03', 'approved', 1),
('Ana Pozo (prueba)', 'ana.prueba@example.com', 'Preuniversitario', 5, 'Esta reseña de prueba está PENDIENTE: la ves en el panel, no en la web, hasta que la apruebes.', '2026-10', '2026-10', 'pending', 1);
