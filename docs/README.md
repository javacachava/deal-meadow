# Documentación de Deal Meadow

Este índice sigue el esquema de [Diátaxis](https://diataxis.fr/): explicación, referencia y guías separadas. Empiece por [ARCHITECTURE.md](ARCHITECTURE.md).

## Arquitectura y plan

- [Arquitectura de Deal Meadow](ARCHITECTURE.md)
- [Hoja de ruta de Deal Meadow](ROADMAP.md)
- [Especificación del producto: Deal Meadow — CRM](SPEC.md)

## Decisiones de arquitectura (ADR)

- [ADR 0001: Dos ediciones, la aplicación conectada y la edición para navegador](adr/0001-dos-ediciones-aplicacion-conectada-y-navegador.md)
- [ADR 0002: Identidad con OIDC, servidor intermedio en Next.js y validación en la API](adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)
- [ADR 0003: Aislamiento por organización con claves compuestas y seguridad por filas como segunda barrera](adr/0003-aislamiento-por-organizacion-con-claves-compuestas.md)
- [ADR 0004: Dinero, cotizaciones y concurrencia](adr/0004-dinero-cotizaciones-y-concurrencia.md)
- [ADR 0005: Modularización de la API NestJS con guardas y *pipes*](adr/0005-modularizacion-de-la-api-nestjs.md)

## Prototipo actual

- [Historial de desarrollo de la aplicación local](prototype/historial-de-desarrollo.md)
- [QA — Deal Meadow / revisión local](QA.md)

## Identidad y diseño

- [Deal Meadow — identidad visual](design/BRAND.md)
- [Sistema visual — Deal Meadow](design/DESIGN-SYSTEM.md)
