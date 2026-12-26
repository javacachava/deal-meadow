# ADR 0005: Modularización de la API NestJS con guardas y *pipes*

- **Estado:** Propuesta. La API funciona hoy como un único controlador; esta decisión define la estructura a la que migrar.
- **Fecha:** 2026-12-26

## Contexto

La especificación pide una API "NestJS modular". La implementación actual es funcional y está probada, pero tiene un único `ApiController` con una ruta comodín (`@All('*path')`) que enruta a mano: identifica la colección y el método leyendo el camino, comprueba el rol con condiciones dentro de las rutas y valida cada cuerpo con esquemas Zod declarados en el mismo archivo. `server/main.ts` y `server/integral.ts` concentran la autenticación, la autorización, la validación, las reglas y el acceso a datos.

Eso tiene una consecuencia de seguridad concreta: cada ruta nueva debe recordar repetir la comprobación de pertenencia, de rol y de validación. Un olvido no falla al compilar ni al arrancar, y abre un hueco silencioso, justo el tipo de defecto que describe [OWASP API1:2023](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/).

La documentación de NestJS define las piezas que resuelven esto. Las **guardas** determinan si una petición será atendida por el manejador de la ruta según condiciones presentes en tiempo de ejecución, como permisos, roles o listas de control de acceso, lo que suele llamarse autorización; el *middleware*, en cambio, es «context-blind» por naturaleza: no sabe qué manejador se ejecutará. Los **pipes** tienen dos usos típicos, la transformación y la validación de los datos de entrada, y se ejecutan inmediatamente antes de invocar el método. Los **módulos** son la forma recomendada de organizar los componentes: cada uno encapsula un conjunto de capacidades relacionadas y solo expone sus proveedores exportados.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **Módulos por dominio con guardas globales de denegación por defecto y *pipes* de validación** | La autorización y la validación dejan de depender de la memoria de cada autor; cada módulo se prueba y se lee por separado | Es una refactorización grande de dos archivos densos; hay que mover transacciones y reglas sin cambiar el comportamiento |
| Mantener el controlador único y extraer funciones auxiliares | Cambio pequeño y barato | La seguridad sigue dependiendo de recordar la comprobación en cada ruta |
| Reescribir la API sobre un marco más ligero | Menos conceptos | Se pierde la estructura de inyección de dependencias y de pruebas que NestJS ya ofrece, para resolver un problema de organización que NestJS ya resuelve |

## Decisión

1. **Un módulo por dominio:** organizaciones y membresías, empresas, contactos, oportunidades, tareas y actividades, cotizaciones y PDF, prospectos, catálogo, automatizaciones, metas y reportes, importación CSV y auditoría. Cada módulo tiene su controlador, su servicio de dominio y sus esquemas de entrada.
2. **Autenticación como guarda global.** Una guarda registrada con `APP_GUARD` verifica el token (firma, emisor, audiencia) y deja al sujeto en la petición. La documentación de NestJS indica que una guarda registrada así es global sea cual sea el módulo en el que se declare. Las rutas públicas, si existieran, se marcan con un decorador explícito `@Public()`; por defecto todo está protegido.
3. **Pertenencia y rol como guardas declarativas.** Una guarda de organización resuelve la membresía del sujeto en la organización pedida y una guarda de roles lee el decorador `@Roles('admin')` de la ruta. El lector queda excluido de los métodos de escritura por una regla global, no por condiciones repartidas.
4. **Validación con un *pipe* de Zod.** Cada ruta declara el esquema de su cuerpo y de sus parámetros; el *pipe* rechaza con 400 lo que no encaja antes de que llegue al servicio. Los esquemas existentes se reutilizan.
5. **Las transacciones y los bloqueos se mueven sin cambios.** Los servicios conservan `SELECT … FOR UPDATE`, el orden de bloqueo del [ADR 0004](0004-dinero-cotizaciones-y-concurrencia.md) y la escritura de auditoría dentro de la misma transacción.
6. **Migración incremental detrás de las mismas URL.** Se migra una colección por vez, empezando por las de menor riesgo (productos, metas), con las pruebas de integración existentes como red de seguridad. El controlador comodín se reduce en cada paso hasta desaparecer. No se cambia ningún contrato público.
7. **Criterios de salida.** Una prueba enumera todas las rutas registradas y falla si alguna carece de guarda de organización o de decorador de roles (salvo las marcadas como públicas); una matriz de autorización ejecuta cada ruta con cada rol y con un usuario de otra organización y compara el código esperado; ninguna regla de negocio vive en un controlador.

## Consecuencias

- La seguridad pasa de ser una convención a ser una propiedad comprobable: una ruta sin guarda se detecta en CI.
- La refactorización toca el código más delicado del proyecto. Por eso se hace después de ampliar las pruebas (fase 1 de la [hoja de ruta](../ROADMAP.md)) y por colecciones, no de golpe.
- La API gana archivos y conceptos (módulos, decoradores, guardas) a cambio de dejar de tener dos archivos de gran tamaño.
- Los esquemas Zod compartidos pueden alimentar una especificación OpenAPI en una fase posterior; no es parte de esta decisión.

## Verificación

- Hoy: las pruebas de integración y de interfaz ejercen el comportamiento externo; `tests/guards.cjs` comprueba el rechazo sin sesión y con un token malformado.
- Pendiente, fase 2: la prueba de enumeración de rutas y la matriz de autorización de la decisión 7.

## Referencias

- NestJS, [Modules](https://docs.nestjs.com/modules), [Guards](https://docs.nestjs.com/guards) y [Pipes](https://docs.nestjs.com/pipes).
- OWASP, [API1:2023 Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/).
- [Arquitectura](../ARCHITECTURE.md#9-riesgos-y-deuda-técnica).
