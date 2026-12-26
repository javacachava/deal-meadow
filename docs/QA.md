# QA — Deal Meadow / revisión local

> Registro histórico de la revisión del prototipo. Menciona maquetas estáticas, capturas y pruebas de revisión que pertenecen al repositorio de portafolio y no se incluyen aquí; las pruebas de este repositorio están en `tests/` y se describen en el README.

30 de noviembre de 2026. `tests/ui.mjs` verificó en Chromium, con movimiento reducido, los anchos 360, 390, 430, 768, 1440 y 1920: ausencia de desbordamiento horizontal de página y errores JavaScript, cinco etapas, búsqueda, creación de oportunidad, cambio a Won y persistencia tras recarga; creación de contacto, tarea y cotización y marcado de tarea. Las capturas de la vista inicial están en `captures/`. El tablero permite desplazamiento horizontal dentro de su contenedor.

Chromium sin JavaScript mostró la alternativa informativa y ocultó la interfaz interactiva. Firefox móvil a 390 px abrió el tablero con sus cinco etapas. Axe-core en Chromium 390 y 1440 sobre Quotes no detectó violaciones automáticas; una revisión adicional de las cinco vistas en Chromium 390 tampoco detectó violaciones. Estas comprobaciones automáticas no certifican conformidad de accesibilidad.

En esta revisión de la maqueta estática quedaron pendientes lector de pantalla, dispositivos físicos y WebKit, bloqueado en este entorno por falta de `libmanette-0.2-0`. La maqueta guarda datos ficticios en el navegador; la aplicación conectada posterior se verifica por separado más abajo.

`tests/extra.mjs` comprobó Tab hasta el enlace de salto, navegación y apertura de diálogo con Enter, cierre con Escape y una captura real del tablero. Una ejecución local alcanzó `networkidle` en 593 ms: es una medición puntual de este entorno, no un benchmark ni una garantía de rendimiento.

Actualización: iconos SVG de Lucide con licencia en `assets/icons/LICENSE.txt`. `node tests/layout.mjs` comprobó en seis anchos el cambio tablero/lista, búsqueda, filtro y cambio de etapa; axe en lista a 390 y 1440 no detectó infracciones. `node tests/records.mjs` comprobó editar y eliminar contactos, tareas y cotizaciones, persistencia y axe a 390. `tests/ui.mjs` volvió a pasar en seis anchos y Firefox móvil. Los datos siguen siendo ficticios y locales.

Propuesta de color: `propuesta-textura.html` usa una paleta de pino, salvia, crema, tierra y azul grisáceo, y un símbolo propuesto separado (`assets/deal-meadow-marca-propuesta.png` y su SVG fuente). Chromium 360, 390, 430, 768, 1440 y 1920: sin desbordamiento ni excepciones en la navegación probada; el logo cargó y el tablero/lista funcionó. Axe en la portada de la propuesta a 390 y 1440 no detectó infracciones automáticas. La herramienta de generación de imágenes no estaba disponible; el símbolo se dibujó y se rasterizó localmente. La versión original permanece intacta y los datos de la propuesta se guardan con una clave separada.

## Portada aprobada · 1 diciembre 2026

`CHROMIUM_PATH=/usr/bin/google-chrome node tests/ui.mjs` pasó seis anchuras, navegación, tablero, filtros, edición, movimiento de etapa, fallback sin JS y Firefox móvil sobre la portada con textura. La aplicación conectada se prueba por separado; ver `app/README.md`.

## Aplicación conectada local · 1 diciembre 2026

`npm test` aprobó autenticación OIDC, permisos de vendedor y lector, aislamiento por organización, persistencia, CSV transaccional y PDF. `tests/browser.cjs` y `tests/browser-workspaces.cjs` verificaron acceso, creación de oportunidad, espacios, roles y notas. `tests/refresh.cjs` verificó renovación concurrente sin exponer tokens en la sesión del navegador. `tests/accessibility.cjs` pasó axe y comprobó desbordamiento en siete vistas a 390 y 1440 px. `npm run typecheck` y la compilación también pasaron. Son pruebas locales con datos ficticios, no una certificación de seguridad o accesibilidad ni una validación de producción.

## WebKit automatizado · 1 diciembre 2026

`tests/webkit-front.mjs` comprobó búsqueda sin resultados en el pipeline en 390 y 1440 px, ausencia de desbordamiento y errores de página, y axe en 390 sin infracciones automáticas. `tests/webkit-depth.mjs` comprobó una alternativa visible sin JavaScript en 390. El navegador WebKit de Playwright se ejecutó con bibliotecas aisladas en `/tmp`; ver `09-qa/validacion-webkit.md`. Son pruebas puntuales en WebKit automatizado, no una prueba de Safari en dispositivo físico ni una certificación.

## CRM conectado sin JavaScript · 1 diciembre 2026

Se corrigió el texto de la alternativa sin JS de la aplicación conectada: las modificaciones sí pasan por el servidor y la base de datos locales. El logotipo retorna a la raíz de la aplicación y la alternativa ofrece cerrar sesión. `node app/tests/static-fallback.cjs` comprobó el texto, inició sesión de prueba de solo lectura, abrió la alternativa sin JS con esa sesión y llegó al formulario de salida generado por Auth.js sin modificar registros. No se probaron credenciales reales ni se certificó seguridad de producción.

## Eliminación de oportunidad · 1 diciembre 2026

La API desvincula y conserva notas y cotizaciones del mismo espacio al eliminar una oportunidad, registrando la eliminación en la misma transacción. `npm test` comprobó la conservación de una nota y una cotización, restricciones de lector, aislamiento entre espacios y auditoría con datos ficticios. `node tests/browser-workspaces.cjs` comprobó cancelación, error de red simulado y confirmación desde la interfaz, ausencia del control para lectores y conservación de la nota en actividad. `npm run typecheck` volvió a pasar. Estas pruebas locales no sustituyen una auditoría integral de seguridad ni una prueba de concurrencia en producción.

## CRM local bilingüe · 1 diciembre 2026

Se añadió la entrada y el espacio en español, traducción de controles, estados y cotizaciones PDF, y navegación que conserva la vista y el espacio al cambiar de idioma. En móvil se recuperó el selector de espacio y se muestran todas las secciones. `tests/browser-spanish.cjs` creó y eliminó un espacio aislado de prueba; comprobó siete anchuras de 320 a 1920 px, login de prueba, miembros, roles, creación y cambio de etapa, notas, PDF en español con importes, cambio de idioma, eliminación y permisos de lector. Axe no detectó infracciones automáticas en tres vistas a 390/1440. Firefox y WebKit automatizados comprobaron login y cambio de idioma móvil. `npm test` verificó además el PDF español en la API; `tests/browser-workspaces.cjs`, `tests/accessibility.cjs`, `tests/static-fallback.cjs`, `npm run typecheck` y `tests/test_deal_translation.py` pasaron. Capturas ficticias en `app/captures/spanish-390.webp` y `app/captures/spanish-1440.webp`.

El formulario del proveedor de identidad local puede permanecer en inglés y las notas o actividades guardadas conservan el texto original; la traducción necesita revisión editorial. Estas pruebas no certifican accesibilidad o seguridad ni equivalen a producción, y no autorizan el uso de datos reales.

## Propuesta visual bilingüe · 1 diciembre 2026

`tests/deal-review-language.mjs` verificó en español siete anchos de 320 a 1920 px, cinco vistas y navegación móvil; axe automático no detectó infracciones en las vistas ni en los cuatro diálogos a 390 y 1440. En Chromium comprobó creación y cambio de etapa, métricas, búsqueda y filtros, contactos, tareas y cotizaciones locales, conservación de vista y datos al cambiar idioma, alternativa sin JavaScript, propuesta anterior y aviso ante almacenamiento bloqueado. Firefox y WebKit automatizados verificaron tablero, cambio de etapa e idioma. El recorrido instrumentado no realizó solicitudes externas. `tests/test_deal_review_translation.py` comprobó generación reproducible y rechazo de textos o etiquetas sin traducir. Capturas en `captures/review-spanish-390.webp` y `captures/review-spanish-1440.webp`.

La propuesta usa almacenamiento independiente del CRM conectado y no autentica, sincroniza, envía datos ni genera PDF; el backend local se documenta por separado en `app/README.md`. Faltan revisión editorial, lector de pantalla y dispositivos físicos.

La versión inglesa volvió a pasar `tests/ui.mjs`, `tests/records.mjs`, `tests/layout.mjs` y `tests/extra.mjs`: seis anchos, CRUD de demostración, lista/tablero y teclado. Las capturas de la propuesta se actualizaron desde el navegador.

`tests/deal-review-case-links.mjs` y `tests/deal-case-links.mjs` comprobaron las fichas de ambas versiones y el CRM conectado en los idiomas correspondientes. Se regeneraron las portadas; `npm run check` terminó sin errores ni avisos, `npm run build` generó 94 páginas y `tests/static-build.mjs` verificó la salida compilada.

## Actualización y regresión de dependencias · 2 diciembre 2026

`npm audit --audit-level=high` detectó 10 vulnerabilidades en el árbol anterior (2 críticas, 6 altas y 2 moderadas). Tras actualizar Auth.js, Zod y csv-parse y aplicar overrides puntuales de PostCSS y dependencias del CLI Prisma, `npm audit` informó 0 vulnerabilidades. `npm ci --dry-run`, `prisma validate`, `migrate status`, `prisma generate`, typecheck y build pasaron; se mantuvo Prisma 6 y la migración existente. Los overrides mayores de Prisma se validaron para estos recorridos, no para todos los usos de esas dependencias.

`tests/isolated-integration.sh` creó y eliminó una base temporal y pasó OIDC, roles, aislamiento, límites de validación, CSV, PDF y operaciones; también se comprobó que la cabecera `__proto__` en csv-parse conserva el prototipo. `tests/guards.cjs`, `tests/refresh.cjs` y `tests/static-fallback.cjs` pasaron. `tests/browser-spanish.cjs` pasó siete anchos, navegación, roles y PDF, Firefox/WebKit y limpieza del espacio temporal. La base existente se conservó; la prueba del navegador creó y borró únicamente su propio espacio de prueba. Esto no es una auditoría integral de seguridad.

## Rediseño funcional del CRM conectado · 2 diciembre 2026

Fase de análisis: se revisaron la especificación, la identidad existente, la aplicación conectada y los patrones de navegación y tablero enlazados en `DESIGN-SYSTEM.md`. Fase de implementación: interfaz compacta, inicio de sesión, barra plegable, métricas y barras por etapa, tablero con arrastre y selector alternativo, tabla/perfil de contactos, lista/tablero/calendario de tareas, búsqueda y cotización multilínea con total decimal y PDF. El servidor y las restricciones de acceso por organización siguen siendo los existentes. El resumen de tareas pendientes abarca todo el espacio; las métricas de oportunidades usan el período seleccionado.

`app/tests/browser-modern.cjs` creó dos espacios temporales, llenó ejemplos ficticios y eliminó exclusivamente esos espacios al terminar. Verificó arrastre y selector persistentes tras recarga, búsqueda y comandos, asociación de contacto y empresa, filtro/orden, tareas y calendario, cotización de dos líneas con redondeo por línea y coincidencia con PDF, barra plegable, rol lector, aislamiento de la vista y búsqueda ante un fallo al cambiar de espacio, idiomas, movimiento reducido, errores JS y cinco vistas en 320, 390, 768, 1440 y 1920 px. Axe en resumen, contactos y calendario no informó infracciones automáticas. Las capturas de `captures/deal-meadow-app-*` se tomaron durante esa prueba con entidades ficticias identificadas como tales.

`app/tests/browser-spanish.cjs` volvió a pasar en siete anchos, roles, persistencia, PDF, cambio de idioma y alternativa sin JS; Firefox y WebKit automatizados pasaron el recorrido móvil de sesión e idioma. `npm run typecheck` y `DEAL_MEADOW_BUILD_DIR=.next-build npm run build` pasaron sin detener el servidor local. La generación española y los enlaces ES/EN del caso se verificaron. Faltan pruebas con lector de pantalla y dispositivos físicos, auditoría integral de seguridad y configuración de producción; las comprobaciones automáticas no certifican accesibilidad o seguridad.

Se verificó además la entrada del CRM con axe y a 320 px tras añadir el título del documento y corregir el contraste. La ficha integrada del portafolio pasó `npm run check` y `npm run build`; los enlaces de ambas versiones del caso se comprobaron en español e inglés. La carga de un nuevo espacio elimina los datos visibles anteriores y descarta respuestas atrasadas de otro espacio; la prueba cubre un error de carga sin mostrar registros del espacio previo.

## CRM comercial ampliado · 2 diciembre 2026

Se verificó primero la migración aditiva en una base temporal y se respaldó la base local antes de aplicarla, sin reiniciar el volumen ni borrar registros. `bash app/tests/isolated-integration.sh` volvió a aprobar la regresión OIDC y la prueba integral: conversión concurrente de prospecto sin duplicar, aislamiento, permisos, catálogo, cotización con descuentos e impuestos, PDF, aceptación concurrente y actualización del valor ganado, automatizaciones, recurrencia, metas, fusión y relaciones al cambiar la empresa de un contacto. La prueba crea y destruye su propia base temporal.

`node app/tests/browser-integral.cjs` creó y eliminó un espacio de prueba aislado; recorrió prospecto → oportunidad → cotización PDF → aceptación simulada → indicadores, reglas y tareas, filtros por responsable, vista guardada, detección de inactividad, mapa, comunicaciones locales, fusión de contactos, exportación e importación CSV, auditoría y lector. Se probaron quince módulos a 320, 390, 768, 1440 y 1920 px sin desbordamiento de página; axe no reportó infracciones automáticas en once módulos a 390 y 1440 ni en los diálogos de prospecto y cotización revisados. `app/tests/browser-modern.cjs`, la regresión ES/EN con Firefox y WebKit automatizados, traducción, typecheck y build del CRM también pasaron. Las capturas `captures/deal-meadow-integral-*` contienen exclusivamente datos ficticios del espacio de prueba.

Las pruebas automáticas no certifican accesibilidad, seguridad ni producción. El alcance sigue teniendo un pipeline de etapas fijas, una clase de regla de automatización y comunicaciones simuladas; no hay sincronización externa, correo enviado, archivos adjuntos ni interfaz pública de aceptación. Ver `app/README.md` para los límites completos.

## Edición en el navegador · 23 diciembre 2026

Se creó la edición que el sitio publica en `/demos/deal-meadow/`: la interfaz real del CRM con un servidor emulado en la página y datos en `localStorage`. Pruebas ejecutadas con Playwright en Chromium y Firefox sobre el servidor de desarrollo del kit:

- `tests/deal-static-backend.mjs` pasó 20 comprobaciones del servidor emulado: roles, aislamiento por espacio, importes en centavos con redondeo, cotizaciones, prospectos, tareas recurrentes, importación CSV y PDF. Una prueba de mutación inyectó 8 fallos en una copia temporal y los 8 fueron detectados.
- `tests/deal-static.mjs` pasó la carga con el espacio de muestra, el cambio de etapa, el alta y la baja de oportunidades, la persistencia tras recargar y en una segunda pestaña, la aceptación de una cotización (la oportunidad pasa a Won y los totales se actualizan), la descarga del PDF, los roles de vendedor y de solo lectura, el reinicio de datos, el español y el inglés con los mismos datos, el almacenamiento bloqueado y la ausencia de peticiones a `/api/`. También comprobó que no hay desbordamiento horizontal y que axe no reporta infracciones a 1440 y 390 px en cinco vistas, en español y en inglés. Firefox pasó la carga, el alta, la recarga y el PDF.
- axe encontró una infracción real (`scrollable-region-focusable`) en `#activity-list`. Se corrigió en `app/public/workspace.html` con rol de región, etiqueta y `tabindex="0"`, y se añadió `Recent activity` al diccionario de `app/tools/build-spanish.py` para regenerar `workspace.es.html`. La corrección también beneficia a la aplicación conectada.

No se probó WebKit (a este equipo le falta `libmanette-0.2.so.0`), ni un móvil físico, ni un lector de pantalla, ni el rendimiento. El PDF lo genera el navegador y no coincide con el del servidor. No hay concurrencia entre usuarios. Estas pruebas no certifican accesibilidad, seguridad ni producción.
