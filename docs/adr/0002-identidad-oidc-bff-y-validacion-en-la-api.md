# ADR 0002: Identidad con OIDC, servidor intermedio en Next.js y validación en la API

- **Estado:** Aceptada. El servidor intermedio y la validación en la API están implementados en local; el endurecimiento para producción y la decisión sobre la biblioteca de sesión están propuestos.
- **Fecha:** 2026-12-26

## Contexto

El CRM maneja datos de clientes de varias organizaciones. La especificación exige que el token de acceso llegue a la API sin pasar nunca por `localStorage` ni quedar al alcance del código que corre en la página, y que la API valide emisor, audiencia y firma, además del rol y la pertenencia.

El borrador del IETF sobre OAuth 2.0 para aplicaciones en el navegador describe el patrón de servidor intermedio (BFF): actúa como cliente OAuth confidencial, guarda los tokens de acceso y de actualización en una sesión por cookie sin exponerlos a la aplicación del navegador y reenvía las solicitudes añadiendo el token. El mismo documento afirma que esta arquitectura "is strongly recommended for business applications, sensitive applications, and applications that handle personal data" (sección 6.1) y recomienda evaluar primero un BFF completo antes que un intermediario que solo gestione tokens (sección 6.2).

Hay un hecho que condiciona la elección de biblioteca: según la documentación de Auth.js, el proyecto "is now part of Better Auth". La misma página dice que, si la configuración actual funciona, no hay urgencia por migrar, que el equipo de Better Auth sigue atendiendo parches de seguridad y problemas críticos de Auth.js y que, para un proyecto nuevo o con dificultades, recomienda con firmeza Better Auth. Deal Meadow usa `next-auth 5.0.0-beta.32`, una versión beta.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **BFF en Next.js con Auth.js 5 y Keycloak; la API valida el token por su cuenta (hoy)** | Ya implementado y probado, incluida la renovación concurrente; la API no depende de la biblioteca de sesión | Versión beta de una biblioteca que su propio equipo desaconseja para proyectos nuevos |
| BFF con Better Auth y su complemento de OAuth genérico, con Keycloak como proveedor | Recomendado por el proyecto Auth.js para proyectos nuevos; el complemento admite cualquier proveedor OIDC y activa PKCE y la validación del emisor por defecto | Hay que reescribir la integración, la renovación de tokens y las pruebas de sesión; revisar dónde guarda la sesión |
| BFF propio sobre una biblioteca cliente de OIDC | Control total, sin dependencia beta | La sesión, la protección contra CSRF, la rotación y la renovación pasan a ser código propio y a necesitar su propia revisión de seguridad |
| Aplicación de una sola página con tokens en el navegador | Menos piezas | Los tokens quedan al alcance de cualquier script de la página; contradice la especificación y la recomendación del IETF |

## Decisión

1. **Se mantiene el patrón BFF.** El servidor de Next.js es el cliente confidencial de Keycloak. El navegador solo recibe una cookie de sesión; `/api/auth/session` devuelve únicamente la expiración.
2. **La API valida el token por sí misma.** Verifica la firma con las claves públicas del proveedor (JWKS remoto), el emisor y la audiencia `deal-meadow` con `jose`, y toma `sub` como identidad. El BFF solo sugiere el espacio activo con `x-org-id`, y la API lo acepta únicamente si existe una membresía de ese sujeto en esa organización.
3. **El BFF no es una puerta abierta.** Solo reenvía una lista cerrada de colecciones, exige que `Origin` coincida con el de la aplicación en cualquier método distinto de GET y HEAD, y comprueba la pertenencia al espacio antes de reenviar. La cookie `dm-org` que recuerda el espacio es `HttpOnly` y `SameSite=Lax`.
4. **Auth.js 5 se mantiene fijado en la versión exacta mientras la aplicación sea un prototipo.** La decisión de migrar a Better Auth se toma al empezar la fase 3 de la [hoja de ruta](../ROADMAP.md) con tres criterios: si Auth.js sigue en beta, si hace falta un almacén de sesiones revocables o límite de tasa en el BFF, y el coste de la migración medido con las pruebas de renovación y de sesión que ya existen. Si el proyecto fuera nuevo, se empezaría con Better Auth. La API y el modelo de datos no cambian en ningún caso, porque dependen del token OIDC y no de la biblioteca.
5. **Sesión.** Auth.js usa por defecto una sesión en un JWT cifrado dentro de una cookie `HttpOnly` cuando no hay base de datos configurada. Su documentación advierte que lo guardado en un JWT cifrado puede quedar comprometido en algún momento y recomienda una clave de alta entropía. Por eso: tokens de acceso de vida corta, `AUTH_SECRET` propio de cada entorno y, si se necesita revocar sesiones de inmediato, una sesión con almacén en el servidor.
6. **Endurecimiento de Keycloak para producción.** El *realm* actual (`realm.json`) es de desarrollo y se arranca con `start-dev`, modo que la documentación de Keycloak indica evitar estrictamente en producción por sus valores predeterminados inseguros. Antes de cualquier despliegue: HTTPS en todo el tráfico y proxy inverso; nombre de host público fijado y consola de administración en otro nombre de host o red; TLS exigido en el *realm* (hoy `sslRequired: none`); detección de fuerza bruta activada (Keycloak puede bloquear la cuenta de forma permanente o temporal al superar un umbral de fallos); segundo factor de autenticación; URI de redirección exactas; secreto del cliente fuera del repositorio.
7. **Desactivar la concesión por contraseña.** El cliente `deal-meadow` tiene `directAccessGrantsEnabled` para que las pruebas obtengan tokens de las cuentas `seller`, `viewer` y `other`. RFC 9700 (sección 2.4) dice que esa concesión "MUST NOT be used" porque expone las credenciales de la persona al cliente y no está diseñada para funcionar con autenticación de dos factores. Es aceptable solo en este *realm* de desarrollo. En producción las pruebas de la API deben usar tokens firmados por un emisor de pruebas con sus propias claves, y el flujo de código real queda para las pruebas de navegador.

## Consecuencias

- Cada petición del navegador cuesta una llamada adicional a `/organizations` en el BFF para resolver el espacio, además de la comprobación de la API. Es una defensa en profundidad que se medirá antes de optimizarla.
- La beta de Auth.js es un riesgo aceptado y fechado: se resuelve en la fase 3, no se ignora.
- Cambiar la biblioteca de sesión no toca la API ni los datos; solo el BFF y las pruebas de sesión.
- El *realm* de desarrollo y sus cuentas de prueba no pueden reutilizarse fuera del equipo local.

## Verificación

- `tests/refresh.cjs`: verifica la renovación con peticiones concurrentes y que la sesión expuesta al navegador no incluya tokens.
- `tests/guards.cjs`: la API rechaza peticiones sin sesión y con un token malformado.
- `tests/integration.ts`: roles y pertenencia contra Keycloak (403 sin pertenencia y 404 para registros de otra organización).
- Pendiente, fase 3: pruebas con un emisor de pruebas, comprobación automática de que `realm.json` de producción no tenga la concesión por contraseña y prueba de límite de intentos.

## Referencias

- IETF, [OAuth 2.0 for Browser-Based Applications](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-browser-based-apps), secciones 6.1 y 6.2 (borrador).
- [RFC 9700, Best Current Practice for OAuth 2.0 Security](https://www.rfc-editor.org/rfc/rfc9700.html), sección 2.4.
- Auth.js, [Migrate to Better Auth](https://authjs.dev/getting-started/migrate-to-better-auth) y [Session strategies](https://authjs.dev/concepts/session-strategies).
- Better Auth, [Generic OAuth](https://www.better-auth.com/docs/plugins/generic-oauth).
- Keycloak, [Configuring Keycloak for production](https://www.keycloak.org/server/configuration-production), [Running Keycloak in a container](https://www.keycloak.org/server/containers) y la sección *Brute force attacks* de la [guía de administración del servidor](https://www.keycloak.org/docs/latest/server_admin/).
