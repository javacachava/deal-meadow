# Sistema visual — Deal Meadow

Propuesta de identidad de CRM, pendiente de aprobación. Conserva la geometría original de `logo.svg`: símbolo de ramas entrelazadas con fondo salvia. `assets/isotipo.svg`, `assets/logo-dark.svg` y `assets/logo-light.svg` derivan del mismo trazo en monocromo; `assets/favicon.svg` conserva la marca con fondo. No se afirma registro de marca.

- Pino `#294837`, salvia `#DCE7D9`, acento `#89AB8A`, fondo `#F8F9F5`, texto `#172A20`, panel blanco; grises verdes más oscuros para texto secundario legible.
- Manrope para titulares e Inter para interfaz, instaladas localmente con licencias SIL OFL en `assets/MANROPE-LICENSE.txt` y `assets/INTER-LICENSE.txt`.
- Navegación lateral en escritorio y horizontal en móvil; paneles claros, datos primero, bordes suaves y espaciado consistente. El tablero se desplaza dentro de su contenedor en pantallas estrechas.
- Botones y campos con foco visible, etiquetas accesibles, diálogos nativos, selector de etapa operable con teclado y soporte de `prefers-reduced-motion`. Las métricas son calculadas desde los datos locales de demostración; no representan resultados comerciales reales.

## Revisión visual · 1 diciembre 2026

La dirección con textura aprobada por el propietario es ahora la portada de revisión (`index.html`); el diseño previo se conserva en `index-review-before-texture.html`. El prototipo estático mantiene datos ficticios separados de la aplicación local conectada en `app/`.

## CRM conectado: dirección funcional · 2 diciembre 2026

La nueva indicación del usuario sustituye el tratamiento con textura para la aplicación conectada, conservando el símbolo aprobado. Paleta de interfaz: bosque `#142D25`, esmeralda `#32745B`, salvia `#DCE9DF`, marfil `#F5F6F3` y grafito `#202622`. Manrope e Inter siguen locales y con sus licencias existentes. Navegación plegable en escritorio, controles móviles, datos visibles antes de decoración, líneas y sombras discretas; el movimiento respeta `prefers-reduced-motion`. La propuesta estática anterior conserva su propio diseño y datos separados.

Patrones estudiados, sin copiar código ni recursos: [navegación de Attio](https://attio.com/help/reference/attio-101/introduction-to-navigating-attio), [tableros de Attio](https://attio.com/help/reference/managing-your-data/views/create-and-manage-kanban-views), [tablas de Attio](https://attio.com/help/reference/managing-your-data/views/create-and-manage-table-views) y [pipeline de Pipedrive](https://support.pipedrive.com/en/article/pipeline-view). Se adaptaron navegación compacta, búsqueda, filtros, totales por etapa y movimiento de tarjetas al modelo local existente.

## Funcionalidad comercial · 2 diciembre 2026

Como referencias funcionales adicionales se consultaron [la conversión de prospectos de Pipedrive](https://support.pipedrive.com/en/article/when-should-a-lead-become-a-deal), [las tareas de Attio](https://attio.com/help/reference/productivity-collaborating/tasks), [los flujos de Attio](https://attio.com/help/reference/automations/workflows/overview-of-workflows) y [las cotizaciones de HubSpot](https://knowledge.hubspot.com/quotes/create-and-send-quotes). Se adaptaron únicamente conceptos funcionales a la demo propia: no se copiaron imágenes, texto de producto ni código de estos servicios. Las funciones efectivas y sus límites se detallan en `app/README.md`.
