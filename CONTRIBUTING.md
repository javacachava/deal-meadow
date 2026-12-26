# Guía de contribución

Gracias por el interés en Deal Meadow. Este repositorio es un prototipo de portafolio; las contribuciones
son bienvenidas si respetan los criterios siguientes.

## Preparar el entorno

```sh
nvm use                 # Node 24, según .nvmrc
cp .env.example .env
npm ci
docker compose up -d     # PostgreSQL 18 y Keycloak 26.4 con el realm de desarrollo
npx prisma generate
npx prisma migrate deploy
npx tsx prisma/seed.ts
npm run api              # API en http://127.0.0.1:3101
npm run dev              # interfaz en http://localhost:3100 (otra terminal)
```

## Antes de abrir un pull request

1. `npm run typecheck`
2. `npm run build`
3. `bash tests/isolated-integration.sh` (integración de la API con una base temporal; necesita Docker y `pdftotext`).
4. Los recorridos de interfaz de `tests/*.cjs` que afecte el cambio, con la API y la interfaz en marcha.
5. Si el cambio altera una regla de negocio, revisar también la edición para navegador ([ADR 0001](docs/adr/0001-dos-ediciones-aplicacion-conectada-y-navegador.md)).
6. Actualizar la documentación y el [registro de cambios](CHANGELOG.md) si el cambio es visible.

Este proyecto todavía no tiene `npm run lint`; añadirlo es parte de la fase 1 de la [hoja de ruta](docs/ROADMAP.md).

## Convenciones

- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).
- **Ramas:** `feat/<tema>`, `fix/<tema>`, `docs/<tema>`.
- **Accesibilidad:** la interfaz debe seguir cumpliendo WCAG 2.2 nivel AA; las pruebas incluyen axe.
- **Datos:** nunca se incluyen datos personales reales, credenciales ni material con licencia incompatible.
- **Decisiones de arquitectura:** un cambio que altere la arquitectura se acompaña de un ADR en `docs/adr/`.
