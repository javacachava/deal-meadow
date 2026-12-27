# Hoja de ruta de Deal Meadow

Este documento ordena el trabajo que separa la aplicación local conectada de una versión que pueda usarse con datos reales. Es una propuesta: nada de lo que figura como pendiente está implementado. Cada fase tiene un objetivo, entregables y un **criterio de salida verificable**; una fase no se da por cerrada hasta que su criterio pasa en CI o queda documentado con evidencia.

```mermaid
flowchart LR
  F0["Fase 0<br/>Aplicación local conectada<br/>(hecha)"]
  F1["Fase 1<br/>Base de calidad"]
  F2["Fase 2<br/>API modular"]
  F3["Fase 3<br/>Identidad de producción"]
  F4["Fase 4<br/>Integridad de datos"]
  F5["Fase 5<br/>Producto"]
  F6["Fase 6<br/>Operación y despliegue"]
  F0 --> F1 --> F2
  F2 --> F3
  F2 --> F4
  F2 --> F5
  F3 --> F6
  F4 --> F6
```

## Fase 0. Aplicación local conectada (hecha)

Interfaz, servidor intermedio, API, base de datos con aislamiento por organización, identidad OIDC, cotizaciones con PDF, automatizaciones, reportes, importación CSV, pruebas de integración y de interfaz. Está descrita en el [README](../README.md) y en la [arquitectura](ARCHITECTURE.md).

## Fase 1. Base de calidad

**Objetivo:** poder cambiar el código con confianza antes de reestructurarlo.

- ESLint con las reglas de TypeScript y de Next.js, ejecutado en CI.
- Pruebas unitarias de `quoteAmounts` con casos de redondeo y de los cálculos de métricas ([ADR 0004](adr/0004-dinero-cotizaciones-y-concurrencia.md)).
- Prueba de concurrencia: dos aceptaciones y un cambio de etapa simultáneos sobre la misma oportunidad, sin interbloqueo y con un resultado coherente.
- Prueba que intente crear en la base de datos una relación entre organizaciones y compruebe que se rechaza ([ADR 0003](adr/0003-aislamiento-por-organizacion-con-claves-compuestas.md)).
- Escenarios de contrato que se ejecuten contra la API real y contra la emulación del navegador y comparen estados y totales ([ADR 0001](adr/0001-dos-ediciones-aplicacion-conectada-y-navegador.md)).
- Informe de cobertura publicado como artefacto de CI, sin umbral obligatorio todavía.

**Criterio de salida:** CI ejecuta lint, comprobación de tipos, pruebas unitarias, integración y recorridos de interfaz en cada cambio, y las pruebas de concurrencia y de contrato pasan diez veces seguidas sin intermitencias.

## Fase 2. API modular

**Objetivo:** que la autorización y la validación sean propiedades comprobables, no una convención ([ADR 0005](adr/0005-modularizacion-de-la-api-nestjs.md)).

- Módulos por dominio, guarda global de autenticación con denegación por defecto, guardas de pertenencia y rol, *pipe* de validación con Zod.
- Migración por colecciones detrás de las mismas URL; el controlador comodín desaparece al final.
- Prueba que enumera las rutas registradas y falla si alguna no declara guarda de organización ni roles.
- Matriz de autorización: cada ruta con cada rol y con un usuario de otra organización, con el código esperado.

**Criterio de salida:** ninguna ruta sin guarda declarada, matriz completa en verde, y las pruebas de integración de la fase 1 sin modificar.

## Fase 3. Identidad de producción

**Objetivo:** un inicio de sesión que resista un entorno público ([ADR 0002](adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)).

- Decisión documentada entre mantener Auth.js 5 o migrar a Better Auth, con los tres criterios del ADR.
- *Realm* de producción: TLS exigido, concesión por contraseña desactivada, detección de fuerza bruta, segundo factor, URI de redirección exactas y secretos fuera del repositorio.
- Emisor de pruebas con claves propias para las pruebas de la API, de modo que no dependan de la concesión por contraseña.
- Consola de administración de Keycloak en otro nombre de host o red.
- Política de duración de tokens y, si se necesita revocación inmediata, sesión con almacén en el servidor.

**Criterio de salida:** una comprobación automática falla si el *realm* de producción tiene la concesión por contraseña o `sslRequired` desactivado; las pruebas de renovación y de sesión pasan con la biblioteca elegida; una prueba demuestra el bloqueo tras el umbral de intentos fallidos.

## Fase 4. Integridad de datos

**Objetivo:** que la base de datos defienda por sí misma lo que el código promete ([ADR 0003](adr/0003-aislamiento-por-organizacion-con-claves-compuestas.md)).

- Seguridad por filas en las tablas de negocio, con un rol de aplicación sin `BYPASSRLS` y la organización fijada por transacción.
- Clave foránea compuesta de los responsables hacia `Membership`, enumerados o restricciones `CHECK` en los estados y claves foráneas en `AutomationRun`.
- Tabla de perfiles enlazada al `sub` si se adoptan invitaciones por nombre o correo.
- Política de retención de la auditoría y protección contra su edición.
- Copias de seguridad automáticas y una **restauración ensayada** en un entorno limpio, con su tiempo medido.
- Migraciones revisadas y aplicadas por un rol distinto del de la aplicación.

**Criterio de salida:** una conexión con el rol de la aplicación sin organización fijada no ve ninguna fila; la restauración desde copia se ejecuta de principio a fin y sus pasos quedan documentados; las migraciones se aplican en CI sobre una base vacía y sobre una copia de datos de muestra.

## Fase 5. Producto

**Objetivo:** cerrar las limitaciones que hoy declara la aplicación y las que aparezcan al usarla con datos reales.

- Control optimista con columna de versión en las ediciones de campos no críticos ([ADR 0004](adr/0004-dinero-cotizaciones-y-concurrencia.md)).
- Reglas de transición de etapas configurables por organización y motivo de pérdida obligatorio al marcar una oportunidad como perdida.
- Embudos con etapas personalizadas y campos personalizados.
- Archivos adjuntos con validación de tipo y tamaño y análisis antes de aceptarlos.
- Panel de restauración de registros borrados.
- Revisión de accesibilidad con lector de pantalla y dispositivos físicos.

**Criterio de salida:** cada elemento tiene su prueba de aceptación en el recorrido de interfaz y no introduce regresiones en la matriz de autorización.

## Fase 6. Operación y despliegue

**Objetivo:** ejecutarlo, observarlo y recuperarlo.

- Imágenes de contenedor reproducibles con usuario sin privilegios y sistema de archivos de solo lectura, y análisis de vulnerabilidades en CI.
- Proxy inverso con TLS, cabeceras de seguridad (incluida una política de seguridad de contenido), límites de tasa y de tamaño de cuerpo por persona y por organización.
- Gestión de secretos por entorno; ningún secreto en variables versionadas.
- Registros estructurados, métricas y trazas con alertas sobre errores, latencia y saturación; comprobaciones de salud en la API y en el BFF.
- Despliegue con retroceso probado y un procedimiento de respuesta a incidentes.
- Revisión de seguridad por una persona ajena al desarrollo.

**Criterio de salida:** un despliegue completo en un entorno de pruebas, con una restauración y un retroceso ensayados, y los resultados de la revisión de seguridad con sus hallazgos resueltos o aceptados por escrito.

## Preguntas abiertas

| Pregunta | Quién decide | Por qué importa |
|---|---|---|
| ¿Dónde se alojará y qué proveedor de identidad se usará (Keycloak propio o gestionado)? | Propietario | Condiciona la fase 3 y el coste de la fase 6 |
| ¿Auth.js 5 o Better Auth? | Propietario, con los criterios del [ADR 0002](adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md) | Cambia el BFF, no la API ni los datos |
| ¿Cómo se invita a un miembro nuevo: por sujeto OIDC, por correo o por enlace? | Propietario | Hoy el alta exige conocer el `sub`; el correo transaccional hoy queda fuera de alcance |
| ¿Cuánto tiempo se conservan la auditoría y los registros borrados? | Propietario, con asesoría legal | Define la retención de la fase 4 |
| ¿Se necesita más de una moneda por organización? | Propietario | Hoy cada documento declara una moneda y no hay conversión |
| ¿Qué licencia tendrá el código? | Propietario | Resuelto el 27 de diciembre de 2026: licencia MIT (archivo `LICENSE`) |

## Fuera de alcance

Correo masivo, contabilidad, facturación fiscal, telefonía, inteligencia artificial predictiva y sincronización con sistemas externos, según la [especificación](SPEC.md).
