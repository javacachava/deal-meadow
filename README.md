# Deal Meadow

**CRM de ventas con espacios por organización: interfaz Next.js con Auth.js que actúa como servidor intermedio (BFF), API NestJS con Prisma y PostgreSQL, identidad OIDC con Keycloak, roles, oportunidades, cotizaciones con PDF, automatizaciones, reportes e importación CSV. Incluye un servidor y una base de datos reales, aunque solo para ejecución local con datos ficticios.**

El repositorio contiene la aplicación conectada, su modelo de datos con aislamiento por organización, las pruebas de integración y de interfaz, y la documentación de la versión de producción: arquitectura con diagramas, decisiones con alternativas y hoja de ruta con criterios de salida.

*English: a sales CRM with per-organization workspaces: a Next.js interface with Auth.js acting as a backend-for-frontend, a NestJS API with Prisma and PostgreSQL, and OIDC identity through Keycloak, with roles, deals, quotes with PDF output, automations, reports and CSV import. It includes a real server and database, although only for local runs with fictional data. The repository also documents the production design: architecture with diagrams, decision records and a roadmap.*

[![CI](https://github.com/javacachava/deal-meadow/actions/workflows/ci.yml/badge.svg)](https://github.com/javacachava/deal-meadow/actions/workflows/ci.yml)

[Edición para navegador](https://oliverascencio.com/demos/deal-meadow/) · [Arquitectura](docs/ARCHITECTURE.md) · [Hoja de ruta](docs/ROADMAP.md) · [Decisiones (ADR)](docs/adr) · [Índice de documentación](docs/README.md)

![Embudo de oportunidades de Deal Meadow con datos ficticios](docs/evidence/pipeline-1440.png)

## Estado

> **Aplicación local conectada, versión 0.1.0.** Deal Meadow tiene servidor, base de datos y proveedor de identidad reales, pero solo se ejecuta en el equipo de quien la prueba y con datos ficticios. No está preparada para producción: el *realm* de Keycloak es de desarrollo, no hay despliegue, copias de seguridad ni observabilidad, y la API todavía no tiene la estructura modular prevista. La versión publicada en el sitio personal es una **edición para navegador** que emula la API en la página y guarda los datos en `localStorage`; no usa este servidor.

| Área | Estado | Detalle |
|---|---|---|
| Inicio de sesión OIDC | Implementado (local) | Auth.js con el proveedor de Keycloak. El servidor de Next.js es el cliente; el navegador no recibe tokens y `/api/auth/session` solo expone la fecha de expiración. |
| Servidor intermedio (BFF) | Implementado | Un manejador de rutas reenvía las peticiones a la API con el token de acceso de la sesión del servidor, valida el origen en las escrituras y solo admite una lista cerrada de colecciones ([ADR 0002](docs/adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)). |
| Renovación de tokens | Implementado | Renovación única por sesión aunque lleguen peticiones concurrentes; una prueba lo verifica. |
| Espacios por organización | Implementado | Claves primarias y foráneas compuestas `(orgId, id)`: una relación entre organizaciones es imposible a nivel de base de datos ([ADR 0003](docs/adr/0003-aislamiento-por-organizacion-con-claves-compuestas.md)). |
| Roles | Implementado | `admin`, `seller` y `viewer`. El lector no escribe; solo el administrador gestiona miembros, reglas, metas y auditoría. Sin sesión, 401; sin pertenencia, 403; registro de otra organización, 404. |
| Empresas, contactos, oportunidades, tareas y actividades | Implementado | Oportunidades en cinco etapas fijas, con arrastre o selector, detección y fusión de duplicados, tareas con prioridad y recurrencia. |
| Prospectos, catálogo y metas | Implementado | Conversión única de prospecto a oportunidad, productos y servicios copiables a una cotización, metas por mes. |
| Cotizaciones con PDF | Implementado | Numeración correlativa por organización, descuentos e impuestos con decimales y redondeo por línea compartido entre el PDF y la aceptación ([ADR 0004](docs/adr/0004-dinero-cotizaciones-y-concurrencia.md)). |
| Automatizaciones | Implementado | Un disparador: entrada de una oportunidad a una etapa. Crea una tarea y registra la ejecución en la misma transacción. |
| Reportes y métricas | Implementado | Valor abierto, ganadas, perdidas y conversión con el denominador documentado (ganadas entre ganadas más perdidas). |
| Importación CSV | Implementado | Hasta 1000 filas y 200 000 caracteres, validadas completas antes de abrir la transacción. |
| Auditoría | Implementado | Eventos escritos dentro de la misma transacción que el cambio; consulta solo para administradores. |
| Interfaz | Parcial | JavaScript sin *framework* servido por Next.js (`public/workspace.js` y `public/integral-ui.js`). La especificación preveía componentes React, Tailwind, shadcn y Recharts. |
| API NestJS | Parcial | Un único controlador con enrutamiento manual: autorización, validación y reglas viven en archivos grandes. Falta la estructura de módulos, guardas y *pipes* ([ADR 0005](docs/adr/0005-modularizacion-de-la-api-nestjs.md)). |
| Pruebas | Parcial | Integración de la API contra PostgreSQL y Keycloak, ocho recorridos de interfaz con Playwright y axe y una prueba de rechazo sin sesión. Necesitan los servicios locales; en CI se levantan con Docker Compose. Sin pruebas unitarias ni lint. |
| Accesibilidad | Parcial | Verificada con axe y varios anchos de pantalla. Falta la revisión con lector de pantalla y dispositivos físicos. |
| Edición para navegador | Simulado | Misma interfaz con la API emulada en la página y datos en `localStorage`. Se compila para el sitio personal; su código no forma parte de este repositorio y sus reglas están duplicadas respecto de la API ([ADR 0001](docs/adr/0001-dos-ediciones-aplicacion-conectada-y-navegador.md)). |
| Producción: TLS, *realm* endurecido, secretos, despliegue, copias y observabilidad | Diseñado | Criterios en la [hoja de ruta](docs/ROADMAP.md) y en el [ADR 0002](docs/adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md). |
| Seguridad por filas en PostgreSQL como segunda barrera | Diseñado | Propuesta en el [ADR 0003](docs/adr/0003-aislamiento-por-organizacion-con-claves-compuestas.md). |
| Correo masivo, contabilidad, facturación fiscal, telefonía, inteligencia artificial predictiva y sincronización externa | Fuera de alcance | Excluidos desde la [especificación](docs/SPEC.md). |

## Qué incluye

- **Aislamiento entre organizaciones comprobado:** dos espacios, cuatro cuentas de prueba y pruebas de integración que verifican el acceso cruzado: 403 para quien no es miembro y 404 para un registro de otra organización, por ejemplo en oportunidades y prospectos.
- **Dinero tratado como dinero:** columnas `Decimal(14,2)`, moneda explícita, redondeo por línea y totales idénticos en pantalla, PDF y aceptación.
- **Concurrencia resuelta en la base de datos:** bloqueos de fila con `SELECT … FOR UPDATE` dentro de transacciones en las operaciones que leen y escriben el mismo registro (oportunidades, cotizaciones, prospectos y contactos).
- **Sesión sin tokens en el navegador:** el token de acceso vive en la cookie cifrada de Auth.js y solo lo lee el servidor.
- **Una interfaz bilingüe y accesible:** español e inglés con el mismo recorrido, alternativa al arrastre y alternativa sin JavaScript.
- **Diseño de producción documentado:** arquitectura con diagramas, modelo de datos, decisiones con alternativas y hoja de ruta.
- **Identidad propia:** pino, salvia y fondo claro, con Manrope e Inter alojadas en el mismo origen.

## Stack

| Capa | Prototipo (hoy) | Producción (objetivo) |
|---|---|---|
| Interfaz | Next.js 15.5, React 19 y TypeScript estricto; la interfaz del CRM es JavaScript propio | Igual, con la interfaz migrada a componentes React y accesibilidad revisada con lector de pantalla |
| Identidad | Auth.js 5 (beta) con Keycloak 26.4 en modo de desarrollo | OIDC con Keycloak (o un proveedor equivalente) detrás de TLS, sin concesión por contraseña, con protección contra fuerza bruta y MFA ([ADR 0002](docs/adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)) |
| API | NestJS 11 con un controlador y validación con Zod 4 | Módulos por dominio, guardas de autenticación y rol, *pipes* de validación ([ADR 0005](docs/adr/0005-modularizacion-de-la-api-nestjs.md)) |
| Datos | PostgreSQL 18 con Prisma 6.19 y claves compuestas por organización | Igual, con seguridad por filas como segunda barrera, copias verificadas y migraciones controladas |
| Documentos | PDF con pdfkit 0.17 | Igual |
| Pruebas | `tsx`, Playwright 1.65 y axe en Chromium (Firefox y WebKit en un recorrido) | Además pruebas unitarias del dominio y de contrato de la API |

## Empezar

Requisitos: Node 24 (`nvm use`), Docker con Compose y `pdftotext` (paquete `poppler-utils`, para verificar los PDF en las pruebas).

```sh
cp .env.example .env
npm ci
docker compose up -d          # PostgreSQL 18 y Keycloak 26.4 con el realm de desarrollo
npx prisma generate
npx prisma migrate deploy
npx tsx prisma/seed.ts        # datos ficticios de los dos espacios de muestra
npm run api                   # API en http://127.0.0.1:3101
npm run dev                   # interfaz en http://localhost:3100 (otra terminal)
```

Abra `http://localhost:3100/` cuando Keycloak termine de iniciar (`?lang=es` para el español). Las cuentas de prueba son `admin`, `seller`, `viewer` y `other`, todas con la contraseña `demo-local`. **Existen solo en el *realm* de desarrollo de este repositorio y nunca deben reutilizarse.** PostgreSQL y Keycloak se enlazan únicamente a `127.0.0.1`.

Variables de entorno (`.env.example` trae valores locales):

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión de Prisma a PostgreSQL (puerto local 55432). |
| `AUTH_SECRET` | Clave con la que Auth.js cifra la cookie de sesión. En producción debe ser un secreto largo, aleatorio y propio del entorno. |
| `AUTH_KEYCLOAK_ID` · `AUTH_KEYCLOAK_SECRET` · `AUTH_KEYCLOAK_ISSUER` | Cliente confidencial y emisor del proveedor OIDC. |
| `AUTH_URL` | Origen público de la interfaz. |
| `API_URL` | Dirección de la API que usa el servidor intermedio (por defecto `http://127.0.0.1:3101`). |
| `CHROMIUM_PATH` | Ejecutable de Chrome para los recorridos de interfaz (opcional). |

Verificación:

```sh
npm run typecheck
npm run build
npm test                          # integración de la API contra los servicios locales
bash tests/isolated-integration.sh  # base temporal con nombre único; se elimina al terminar
node tests/browser-workspaces.cjs   # y los demás recorridos de tests/*.cjs
```

## Estructura

```text
app/                  Rutas de Next.js: página de entrada, proxy BFF (/api/*) y selección de espacio
auth.ts               Auth.js con el proveedor OIDC de Keycloak y la renovación de tokens
server/               API NestJS: main.ts (autorización, reglas y rutas) e integral.ts (CRM ampliado)
prisma/               schema.prisma, migraciones y datos de muestra
public/               Interfaz del CRM (workspace.js, integral-ui.js), hojas de estilo y tipografías
tests/                Integración de la API y recorridos de interfaz con Playwright y axe
tools/                Generador de la página en español a partir de textos revisados
compose.yml           PostgreSQL 18 y Keycloak 26.4, enlazados a 127.0.0.1
realm.json            Realm de desarrollo de Keycloak (no usar en producción)
docs/                 Arquitectura, hoja de ruta, ADR, especificación, QA, diseño y evidencias
```

## Documentación

| Documento | Contenido |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Contexto, contenedores, flujos, estados, modelo de datos, seguridad y riesgos, con diagramas |
| [ROADMAP.md](docs/ROADMAP.md) | Fases hacia producción, criterios de salida y preguntas abiertas |
| [adr/](docs/adr) | Decisiones de arquitectura con alternativas y consecuencias |
| [SPEC.md](docs/SPEC.md) | Especificación del producto |
| [QA.md](docs/QA.md) | Registro histórico de verificaciones del prototipo |
| [design/](docs/design) | Identidad de marca y sistema visual |
| [prototype/](docs/prototype) | Historial cronológico del desarrollo de la aplicación local |

## Calidad y seguridad

- TypeScript estricto en la interfaz y en la API, compilación y pruebas en cada cambio (GitHub Actions con permisos de solo lectura y acciones fijadas por *commit*).
- `npm audit` y Dependabot semanal. Política de reporte en [SECURITY.md](SECURITY.md).
- El repositorio no contiene credenciales reales ni datos personales. Los valores de `.env.example`, `compose.yml` y `realm.json` son marcadores locales de desarrollo, y la [hoja de ruta](docs/ROADMAP.md) lista lo que debe cambiar antes de cualquier despliegue: TLS, secretos del entorno, concesión por contraseña desactivada, protección contra fuerza bruta y MFA.
- Las muestras deben ser ficticias: la aplicación no está pensada para información sensible.

## Licencia y créditos

El código y los textos propios se publican bajo licencia MIT (véase [LICENSE](LICENSE)). Manrope e Inter se distribuyen con licencia SIL OFL (textos en `public/assets`); Next.js, React, NestJS, Prisma y el resto de dependencias, bajo licencias de código abierto de cada proyecto.

Autoría: Oliver Ascencio · [oliverascencio.com](https://oliverascencio.com)
