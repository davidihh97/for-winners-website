# Reseñas de clientes

## Cómo funciona
- **Formulario:** `forwinnersec.com/resena`. Este enlace es el que compartes con tus clientes.
  - Pide nombre, correo, servicio, estrellas, reseña, mes y año del servicio, y la autorización para publicar.
  - Antispam: un campo oculto (honeypot) y un límite por IP. Se aceptan hasta 30 intentos por hora y se guardan como máximo 3 reseñas por hora y 6 por día.
- **Al recibirla:** la reseña se guarda en D1 (tabla `reviews`) como **pendiente**. Si configuraste `ADMIN_EMAIL`, te llega un aviso por correo.
- **Moderación:** en `admin.forwinnersec.com/resenas` (también entra desde `forwinnersec.com/admin/resenas`). Solo la ve el usuario administrador.
  - Puedes aprobar, rechazar, eliminar y editar todos los campos.
  - El botón «Servicios del formulario» edita la lista desplegable del formulario.
- **En la web:** la sección aparece en la portada y en `/resena`.
  - Cada reseña se muestra con los mismos datos que da Google: nombre, estrellas, fecha (mes y año) y texto. El correo y el servicio nunca se publican.
  - La fecha que se muestra es, por defecto, el mes del servicio que indicó el cliente. Se corrige en el panel.
  - Arriba se ven el promedio y el total.

## Datos de prueba
Son 7 reseñas: 6 aprobadas y 1 pendiente. Su nombre empieza con «Prueba ·» y están marcadas con `is_test = 1`.

Para cargarlas:
```bash
npx wrangler d1 execute for-winners-db --remote --file=docs/resenas-prueba.sql
```

Para borrarlas todas:
```bash
npx wrangler d1 execute for-winners-db --remote --command="DELETE FROM reviews WHERE is_test = 1"
```

## Google (gratis, sin API)
No se usa la API de Google Places: aunque tiene un cupo gratuito, Google exige una cuenta de facturación con tarjeta.

Lo que sí está, sin costo:
- **`GOOGLE_REVIEW_URL`:** es el enlace para que el cliente deje su reseña en Google. Aparece en dos lugares:
  - En el botón «¿Nos dejas también tu reseña en Google?», después de enviar la reseña en `/resena`.
  - En la sección de reseñas, como «Déjanos también tu reseña en Google».
- **Cómo obtenerlo:**
  - Opción 1: en tu Perfil de Empresa de Google, pulsa **«Pedir reseñas»** y copia el enlace `g.page/r/…`.
  - Opción 2: usa `https://search.google.com/local/writereview?placeid=TU_PLACE_ID`.
- **Configurarlo:** en `wrangler.jsonc` → `vars` → `GOOGLE_REVIEW_URL`, y luego publica:
  ```bash
  npx wrangler deploy
  ```

Si en el futuro quieres mostrar automáticamente las reseñas de Google en la web, hay widgets de terceros con plan gratuito, por ejemplo Trustindex o Elfsight.
- Llevan la marca del proveedor y tienen límites en su plan gratis.
- Se pegan como «sección con HTML personalizado» desde el Editor de la web del panel, sin tocar código.
