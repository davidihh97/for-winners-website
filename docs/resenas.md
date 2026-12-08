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

## Reseñas de Google (apagadas: `ENABLE_GOOGLE_REVIEWS = "false"`)

Lo que dice la documentación de Google (revisada el 8 de diciembre de 2026):
- **Cantidad:** Places API (New) devuelve **como máximo 5 reseñas** por negocio.
- **Orden:** no tiene opción para ordenarlas ni para pedir más; Google decide cuáles devuelve. La web las mezcla con las tuyas ordenadas por fecha.
- **Caché:** los términos **prohíben guardar o copiar reseñas** («copy and save business names, addresses, or user reviews»). Solo se puede guardar el Place ID.
  - Por eso no se guardan ni se actualizan cada 12–24 horas. Se piden a Google en el momento en que alguien ve la sección, así que siempre están al día.
  - Para no gastar, se piden solo cuando la sección aparece en pantalla, y hay un tope mensual (`GOOGLE_MONTHLY_CAP`, 900 por defecto). Al llegar al tope, la web muestra solo tus reseñas hasta el mes siguiente.
- **Costo:** pedir reseñas usa el SKU «Place Details Enterprise + Atmosphere», que tiene **1.000 consultas gratis al mes**. Google pide una cuenta de facturación con tarjeta aunque no te cobre.
- **Atribución, que ya está hecha:**
  - Foto, nombre y enlace al perfil del autor.
  - Enlace «Ver en Google Maps» a cada reseña.
  - El texto «Google Maps».
  - Fondo distinto al de tus reseñas.
  - Ninguna lleva correo.
- **Requisito de Google antes de activar:** el sitio debe tener **Términos de uso y Política de privacidad** públicos que incluyan los de Google. Hoy no existen; hay que crearlos antes de activar.

### Paso a paso

1. **Crear el proyecto y activar la facturación**
   1. Entra a https://console.cloud.google.com con tu cuenta de Google.
   2. Crea un proyecto, por ejemplo «For Winners web».
   3. Ve a **Facturación** y vincula una cuenta de facturación con tarjeta. Con el tope del sitio no pasarás del cupo gratis.
   4. Recomendado: en **Facturación → Presupuestos y alertas**, crea un presupuesto de 1 USD con aviso por correo.
2. **Activar la API:** ve a **APIs y servicios → Biblioteca**, busca **«Places API (New)»** y pulsa **Habilitar**.
3. **Crear la clave**
   1. Ve a **APIs y servicios → Credenciales → Crear credenciales → Clave de API**.
   2. Edita la clave. En **Restricciones de API**, elige «Restringir clave» y marca solo **Places API (New)**.
   3. En «Restricciones de aplicación» deja «Ninguna». La clave solo se usa desde el servidor de Cloudflare, cuyas IP cambian.
   4. Opcional, para más seguridad: en **APIs y servicios → Places API (New) → Cuotas**, baja el límite diario de solicitudes de Place Details a unas 40.
4. **Obtener tu Place ID**
   1. Abre el «Place ID Finder»: https://developers.google.com/maps/documentation/places/web-service/place-id
   2. Busca «For Winners Ibarra» y copia el ID. Empieza con `ChIJ…`.
5. **Enlace para que dejen reseña:** úsalo para `GOOGLE_REVIEW_URL`. Este puedes configurarlo desde ya.
   - Opción 1: en tu Perfil de Empresa de Google, pulsa **«Pedir reseñas»** y copia el enlace `g.page/r/…`.
   - Opción 2: usa `https://search.google.com/local/writereview?placeid=TU_PLACE_ID`.
6. **Configurar el sitio**
   1. En `wrangler.jsonc` (sección `vars`), escribe:
      ```jsonc
      "ENABLE_GOOGLE_REVIEWS": "false",          // "true" cuando quieras mostrarlas
      "GOOGLE_PLACE_ID": "ChIJ...",
      "GOOGLE_REVIEW_URL": "https://g.page/r/.../review"
      ```
   2. Guarda la clave como secreto. No va en ningún archivo:
      ```bash
      npx wrangler secret put GOOGLE_PLACES_API_KEY
      ```
   3. Publica:
      ```bash
      npx wrangler deploy
      ```
7. **Activar:** cuando tengas los términos y la política de privacidad y suficientes reseñas, cambia `ENABLE_GOOGLE_REVIEWS` a `"true"` y vuelve a ejecutar `npx wrangler deploy`.
