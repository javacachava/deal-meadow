# ADR 0001: Dos ediciones, la aplicación conectada y la edición para navegador

- **Estado:** Aceptada; implementada. La verificación cruzada entre ediciones está propuesta, no implementada.
- **Fecha:** 2026-12-26

## Contexto

Deal Meadow necesita enseñarse de dos maneras distintas. Para demostrar el trabajo de servidor hace falta la pila completa: interfaz Next.js, API NestJS, PostgreSQL y un proveedor de identidad OIDC. Para que una persona que visita el sitio personal pueda probar el recorrido sin instalar nada, el sitio es estático (Cloudflare Pages, sin funciones de servidor) y no puede alojar esa pila.

Publicar la aplicación conectada tampoco es neutral: exigiría alojar un servidor y un proveedor de identidad, abrir el registro o repartir cuentas, controlar el abuso y asumir que cualquiera puede escribir datos en una base real, justo lo que el prototipo evita al declarar que solo admite datos ficticios.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **Dos ediciones: aplicación conectada como fuente de la verdad y edición para navegador que reutiliza la interfaz y emula la API** | Cada audiencia ve lo que necesita; la interfaz es una sola; la edición pública no necesita servidor, cuentas ni base de datos | Las reglas de negocio existen dos veces y pueden divergir; la edición no demuestra identidad ni aislamiento reales |
| Solo capturas y vídeo de la aplicación conectada | Honesto y sin mantenimiento | No se puede probar; una captura no distingue un recorrido real de uno preparado |
| Publicar la aplicación conectada | Un solo producto, sin duplicación | Alojamiento, proveedor de identidad público, abuso y costes; datos reales posibles en un prototipo que no está preparado para ellos |
| Abandonar el servidor y quedarse con la edición para navegador | Una sola base de código | Se pierde la evidencia de diseño de servidor, modelo de datos y seguridad |

## Decisión

1. **La aplicación conectada es la fuente de la verdad.** Las reglas de negocio, el modelo de datos y los códigos de respuesta se definen en la API y en el esquema de Prisma. La edición para navegador las reproduce, nunca al revés.
2. **La interfaz es una sola.** La edición para navegador copia los archivos de `public/` (hojas de estilo, `workspace.js`, `integral-ui.js`, logotipo y recursos) y genera las páginas de entrada desde `workspace.html` y `workspace.es.html`. No mantiene una segunda interfaz.
3. **La API se emula en un único módulo** que se carga antes que la interfaz y atiende las rutas `/api/*` con los datos guardados en `localStorage`. Ese módulo y su compilación para el sitio viven en el proyecto del sitio personal y no forman parte de este repositorio.
4. **Ninguna edición se presenta como producto.** El README de cada una declara qué es real y qué es simulado; la edición para navegador no se describe como una integración con identidad, base de datos o servidor.
5. **Propuesta, no implementada:** un conjunto de escenarios de contrato (crear una oportunidad, cambiar de etapa, cotizar con descuento e impuesto, aceptar, importar un CSV inválido, acceso de un lector) que se ejecute contra la API real y contra la emulación y compare estados y totales. Mientras no exista, cada cambio de reglas en la API exige revisar a mano el módulo de emulación.

## Consecuencias

- La duplicación de reglas es una deuda conocida, anotada en la [arquitectura](../ARCHITECTURE.md#9-riesgos-y-deuda-técnica). El riesgo más probable es un cálculo de cotización o una regla de etapa que cambie en la API y no en la emulación.
- La edición para navegador no puede demostrar aislamiento entre organizaciones, roles ni sesión, porque no hay servidor que los imponga. Esa evidencia está en las pruebas de integración de este repositorio.
- El mismo código de interfaz corre con y sin servidor, lo que obliga a que la interfaz hable solo a través de rutas `/api/*` y no conozca detalles de Next.js.

## Verificación

- Este repositorio: las pruebas de integración de la API y los recorridos de interfaz contra la aplicación conectada.
- Proyecto del sitio: dos guiones propios verifican la emulación de la API y la edición completa en el navegador. No se incluyen aquí.
- Pendiente: los escenarios de contrato de la decisión 5.

## Referencias

- [Arquitectura](../ARCHITECTURE.md) y [especificación](../SPEC.md).
- [Hoja de ruta](../ROADMAP.md), fase 1.
