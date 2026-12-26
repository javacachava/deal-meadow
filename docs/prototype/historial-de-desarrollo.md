# Historial de desarrollo de la aplicación local

> Registro cronológico conservado tal como se escribió durante el desarrollo de la aplicación local. Describe decisiones y verificaciones fechadas. Algunas rutas que menciona (capturas, la propuesta visual estática y los guiones del sitio personal) no forman parte de este repositorio. Para el estado actual, véase el [README](../../README.md) y la [arquitectura](../ARCHITECTURE.md).


Aplicación independiente para probar el recorrido de CRM con datos ficticios. Utiliza Next.js/Auth.js, NestJS, Prisma/PostgreSQL y Keycloak local. No está lista para producción ni publicada; no usar datos reales. La propuesta visual anterior sigue disponible en `../propuesta-textura.html` y guarda sus propios datos en el navegador.

## Iniciar

```sh
cp .env.example .env
npm install
docker compose up -d
npx prisma migrate deploy
npx prisma generate
npx tsx prisma/seed.ts
npm run api
# En otra terminal:
npm run dev
```

Abre http://localhost:3100/ cuando Keycloak termine de iniciar. Cuentas de prueba `admin`, `seller`, `viewer` y `other`; contraseña `demo-local`. Son exclusivamente locales. PostgreSQL y Keycloak se enlazan a la interfaz loopback. El volumen PostgreSQL persiste; el realm de Keycloak es de desarrollo, se importa al recrear el contenedor y no debe utilizarse como configuración de producción.

Para iniciar en español abre http://localhost:3100/?lang=es; el selector permite cambiar entre español e inglés conservando el espacio y la vista. Las etiquetas de las etapas se traducen sin alterar sus valores en la API, y las cotizaciones descargadas desde la interfaz española incluyen sus encabezados en español. El proveedor local de identidad puede seguir mostrando su propio formulario en inglés; las notas y actividades almacenadas conservan el texto original. El selector de espacio y la creación de espacios están disponibles en móvil. `python3 tools/build-spanish.py` regenera la interfaz española desde el texto inglés y comprueba traducciones de textos y etiquetas accesibles; la traducción requiere revisión editorial.

`npm test` ejecuta la integración contra los servicios locales iniciados; `node tests/browser.cjs` prueba acceso y persistencia en Chrome local; `node tests/browser-workspaces.cjs` comprueba espacios, notas, roles y permisos desde la interfaz; `node tests/refresh.cjs` verifica la renovación concurrente y que la sesión expuesta al navegador no incluya tokens; `npm run typecheck` valida TypeScript.

`node tests/browser-spanish.cjs` prueba el recorrido bilingüe en un espacio temporal que elimina al finalizar. Para WebKit en este entorno, ejecutar con `WEBKIT_EXECUTABLE_PATH` apuntando al wrapper preparado mediante `scripts/setup-webkit-test.sh` en la raíz del sitio. Las cuentas y los servicios deben estar activos; se usan solo datos ficticios.

## Alcance y límites

La API verifica firma, emisor y audiencia del token OIDC; comprueba pertenencia y rol por organización; las relaciones de negocio usan claves compuestas por organización. Incluye compañías, contactos, oportunidades, tareas, actividades, cotizaciones con líneas y PDF, métricas y CSV validado en transacción. La conversión se calcula como ganadas / (ganadas + perdidas) y el período filtra por fecha de creación. El BFF conserva el token en la sesión cifrada HttpOnly, no en `localStorage`.

La interfaz implementa inicio de sesión, selección y creación de espacios, miembros por sujeto OIDC, ajustes, detalle con notas, métricas por período, importación CSV y descarga PDF. Al eliminar una oportunidad con confirmación, la API conserva sus notas y cotizaciones en el mismo espacio y elimina su vínculo con la oportunidad en una transacción; el lector no puede realizar esta acción. La sesión renueva el token automáticamente; la coordinación de renovaciones simultáneas funciona en memoria para un único proceso local y necesitaría otro diseño para varias instancias. Faltan auditoría integral de seguridad, políticas y configuración de producción, pruebas en dispositivos físicos y despliegue. No confundir las pruebas de este entorno con certificación ni producto listo para uso real.

La alternativa sin JavaScript informa que el servidor y la base de datos son locales y ofrece cerrar sesión. `node tests/static-fallback.cjs` la verifica con una sesión de prueba de solo lectura; requiere los servicios locales activos.

## Dependencias y verificación aislada · 2 diciembre 2026

Se actualizaron Auth.js a `5.0.0-beta.32`, Zod a `4.6.7` y csv-parse a `7.0.3`; se fijaron versiones corregidas de PostCSS (`8.5.34`) y dependencias del CLI Prisma 6 (`deepmerge-ts` 8 y `effect` 3.22.1) mediante overrides. `npm audit --audit-level=high` no reportó vulnerabilidades al momento de la prueba. Los overrides de Prisma exceden el rango original declarado y deben revisarse al actualizar Prisma; se verificaron validación, generación, migración y recorridos de esta demo, no todos los usos posibles de las librerías.

`tests/isolated-integration.sh` crea una base temporal con nombre único, aplica la migración y ejecuta la API y las pruebas de integración con fixtures; al terminar la elimina sin modificar la base del espacio existente. `tests/guards.cjs` comprueba rechazo sin sesión y con token malformado. Sigue pendiente una revisión integral de seguridad y configuración de producción.

## Interfaz funcional renovada · 2 diciembre 2026

La interfaz del CRM utiliza `public/crm-modern.css` sobre la hoja base y mantiene los logotipos y fuentes locales. En el resumen, las barras muestran el recuento real por etapa para el período filtrado; el contador de tareas pendientes abarca todo el espacio. En oportunidades se puede arrastrar una tarjeta o cambiar su etapa con el selector. Contactos ofrece búsqueda, orden y perfil con oportunidades de la misma empresa. Tareas tiene lista, tablero de pendiente/completada y calendario de fechas. El total de cotización redondea cada línea a centavos, como el PDF del servidor. Ctrl/⌘ K abre búsqueda y comandos para el espacio activo; opera sobre registros ya cargados y no busca en otros espacios.

`node tests/browser-modern.cjs` inicia sesión local, crea dos espacios aislados con datos ficticios, verifica estos recorridos y roles, simula un fallo al cambiar de espacio y elimina ambos espacios al terminar. Guarda capturas en `../captures/deal-meadow-app-*`. Requiere los servicios locales y `pdftotext`; no toca los registros de otros espacios. La aplicación sigue siendo una demo local, sin preparación ni auditoría completas para producción.

Al cambiar de espacio se limpia inmediatamente la vista anterior; las respuestas que lleguen tarde de otro espacio se descartan y los controles de escritura permanecen deshabilitados hasta confirmar el rol.

## Recorrido comercial ampliado · 2 diciembre 2026

La aplicación conserva PostgreSQL, NestJS y los roles y sesiones existentes. La migración `20261202150000_crm_integral` es aditiva; antes de aplicarla a la base local se creó una copia privada en `.local-backups/`, carpeta excluida por `.gitignore`. No se añadieron clientes reales ni se reinició el volumen.

El usuario puede registrar y calificar un prospecto, convertirlo una sola vez en una oportunidad, crear un producto o servicio y copiarlo a una cotización con descuentos, impuestos, condiciones y fecha de validez. El PDF y la vista previa usan el mismo redondeo por línea; la aceptación es una simulación local. Si la cotización está vinculada, aceptar actualiza el valor de la oportunidad al total final y la marca como ganada, de modo que los indicadores reflejan la operación. Duplicar una cotización crea un borrador nuevo con su propio número; no se envía ningún correo.

Empresas, perfiles de contactos, detección/fusión de duplicados por empresa y correo (completa campos vacíos y rechaza datos contradictorios), importación/exportación CSV, comunicaciones locales, lista/tablero/calendario, prioridades y recurrencia de tareas, mapa de relaciones y reportes se alimentan del espacio activo. El resumen y los reportes filtran oportunidades por fecha de creación y responsable; la previsión suma el valor ponderado solo de oportunidades abiertas que tengan probabilidad definida. La meta mensual es del espacio completo. La bandeja señala oportunidades abiertas sin actividad registrada según un umbral configurable que se guarda solo en el navegador para el usuario y espacio actuales. Las líneas de cotizaciones aceptadas se muestran como subtotales antes de descuentos e impuestos, en todo el espacio. Las vistas de pipeline guardadas son preferencias en el navegador, separadas por usuario y espacio, no datos comerciales sincronizados.

Las reglas configurables soportan un disparador concreto —entrada de una oportunidad a una etapa— y crean una tarea local; sus ejecuciones se registran en la misma transacción. Las tareas recurrentes crean la siguiente ocurrencia al completar la anterior, una sola vez. Los miembros con rol lector no modifican datos; solo administradores configuran reglas, metas y accesos. El alta de miembros necesita un sujeto OIDC existente.

Límites actuales: hay un solo pipeline con cinco etapas fijas; no hay flujos con etapas personalizadas, subida de archivos, campos arbitrarios, correo enviado, reuniones sincronizadas, enlaces públicos, notificaciones externas, panel de restauración, tema oscuro ni integraciones externas. El mapa visualiza vínculos existentes de empresas, contactos, prospectos y oportunidades. Los reportes y reglas no son una suite de BI o un motor general de automatización. Las acciones de aceptación/rechazo y los borradores de correo son solo locales; esta demo no está lista para producción.

`bash tests/isolated-integration.sh` crea y destruye una base temporal y ejecuta tanto la regresión anterior como `tests/integral-integration.ts`. `node tests/browser-integral.cjs` crea y elimina únicamente un espacio temporal ficticio; cubre el recorrido completo, cálculo y PDF, automatizaciones, vista guardada, roles, fusión e importación/exportación CSV y anchos adaptables. Las capturas `../captures/deal-meadow-integral-*` son registros ficticios de esa prueba. Requiere los servicios locales activos y `pdftotext`.
