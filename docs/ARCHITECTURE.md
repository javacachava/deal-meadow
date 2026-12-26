# Arquitectura de Deal Meadow

Este documento describe lo que **existe hoy** (una aplicación local conectada) y lo que se **propone** para una versión de producción. Cada sección lo indica. Sigue una estructura inspirada en [arc42](https://arc42.org/) y en los niveles de contexto y contenedores del [modelo C4](https://c4model.com/). Las decisiones con alternativas están en [adr/](adr) y las fases hacia producción, en [ROADMAP.md](ROADMAP.md).

## 1. Alcance y requisitos que guían el diseño

Deal Meadow es un CRM de ventas para un propietario y su equipo: gestiona el recorrido desde el contacto hasta el cierre, no es un sistema de gestión empresarial. La [especificación](SPEC.md) fija el alcance; estos son los requisitos que condicionan la arquitectura:

| Requisito | Consecuencia de diseño |
|---|---|
| Varias organizaciones en la misma instalación sin que una vea a otra | Toda entidad de negocio lleva `orgId` en su clave primaria y en sus claves foráneas ([ADR 0003](adr/0003-aislamiento-por-organizacion-con-claves-compuestas.md)). |
| El token de acceso nunca debe llegar al navegador | Servidor intermedio (BFF) con sesión en el servidor ([ADR 0002](adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)). |
| Importes que cuadran en pantalla, PDF y aceptación | Decimales exactos, redondeo por línea y una sola función de cálculo ([ADR 0004](adr/0004-dinero-cotizaciones-y-concurrencia.md)). |
| Dos personas pueden editar lo mismo a la vez | Transacciones con bloqueo de fila ([ADR 0004](adr/0004-dinero-cotizaciones-y-concurrencia.md)). |
| Un lector no modifica nada y solo el administrador configura | Autorización por rol en el servidor, nunca solo en la interfaz ([ADR 0005](adr/0005-modularizacion-de-la-api-nestjs.md)). |
| Poder mostrarse sin infraestructura | Edición para navegador que emula la API ([ADR 0001](adr/0001-dos-ediciones-aplicacion-conectada-y-navegador.md)). |

Fuera de alcance: correo masivo, contabilidad, facturación fiscal, telefonía, inteligencia artificial predictiva y sincronización externa.

## 2. Contexto (nivel 1)

```mermaid
flowchart LR
  admin["Administrador"]
  seller["Vendedor"]
  viewer["Lector"]
  dm["Deal Meadow<br/>CRM de ventas con espacios por organización"]
  idp["Keycloak<br/>proveedor OIDC"]
  admin --> dm
  seller --> dm
  viewer --> dm
  dm -- "autentica a las personas" --> idp
```

Las personas pertenecen a una o varias organizaciones y tienen un rol en cada una. No hay integraciones con servicios de terceros: el sistema no envía correo, no sincroniza calendarios y no se conecta a otros CRM.

## 3. Contenedores (nivel 2)

```mermaid
flowchart TB
  browser["Navegador<br/>interfaz en JavaScript sin tokens"]
  subgraph app ["Aplicación"]
    next["Next.js 15.5 con Auth.js<br/>BFF: sesión, proxy y cookie de espacio"]
    api["API NestJS 11<br/>autorización, reglas y transacciones"]
  end
  db[("PostgreSQL 18<br/>datos con claves compuestas")]
  kc["Keycloak 26.4<br/>OIDC"]
  browser -- "HTTP con cookie de sesión" --> next
  next -- "Bearer con el token de acceso y x-org-id" --> api
  api -- "Prisma 6.19" --> db
  next -- "código de autorización y renovación" --> kc
  api -. "JWKS para verificar la firma" .-> kc
```

| Contenedor | Responsabilidad | Tecnología | Dirección local |
|---|---|---|---|
| Interfaz del CRM | Vistas, formularios, tablero con arrastre o selector, importación CSV, descarga de PDF | `public/workspace.js`, `public/integral-ui.js` y hojas de estilo propias, servidas por Next.js | `http://localhost:3100` |
| Servidor intermedio (BFF) | Sesión OIDC, almacenamiento de tokens en el servidor, lista cerrada de colecciones, comprobación de origen en las escrituras, elección del espacio activo | Next.js 15.5, React 19, Auth.js 5 (beta) | `127.0.0.1:3100` |
| API | Verificar el token, la pertenencia y el rol; validar cuerpos con Zod; aplicar reglas de negocio dentro de transacciones | NestJS 11, `jose` 5, Zod 4, pdfkit, csv-parse | `127.0.0.1:3101` |
| Base de datos | Datos del CRM con claves compuestas por organización | PostgreSQL 18, Prisma 6.19 | `127.0.0.1:55432` |
| Proveedor de identidad | Inicio de sesión, emisión y renovación de tokens | Keycloak 26.4 con el *realm* `deal-meadow` | `127.0.0.1:8181` |

Todos los puertos se publican solo en `127.0.0.1` (ver [compose.yml](../compose.yml)): publicar un puerto sin dirección lo enlaza a todas las interfaces.

## 4. Flujos principales

### 4.1 Inicio de sesión y primera petición

```mermaid
sequenceDiagram
  autonumber
  actor U as Persona
  participant B as Navegador
  participant N as Next.js BFF
  participant K as Keycloak
  participant A as API NestJS
  participant D as PostgreSQL
  U->>B: Abre la aplicación
  B->>N: GET /
  N-->>B: Redirige al proveedor de identidad
  B->>K: Solicitud de autorización
  K-->>B: Formulario de acceso
  U->>K: Credenciales
  K-->>B: Redirige con el código de autorización
  B->>N: GET /api/auth/callback/keycloak con el código
  N->>K: Intercambia el código con el secreto del cliente
  K-->>N: Tokens de acceso y de renovación
  Note over N: Guarda los tokens en la cookie cifrada de Auth.js. La sesión que ve el navegador solo contiene la expiración
  N-->>B: Cookie de sesión y redirección
  B->>N: GET /api/deals
  N->>A: GET /organizations con Bearer
  A->>K: Obtiene las claves públicas (JWKS) si no las tiene en memoria
  A->>D: Membresías del sujeto
  D-->>A: Organizaciones y roles
  A-->>N: Lista de membresías
  Note over N: Elige el espacio de la cookie dm-org si el sujeto pertenece a él, o el primero
  N->>A: GET /deals con Bearer y x-org-id
  A->>A: Verifica firma, emisor y audiencia
  A->>D: Membresía por organización y sujeto, y consulta con orgId
  D-->>A: Registros de esa organización
  A-->>N: JSON
  N-->>B: JSON
```

Cada petición pasa por **dos comprobaciones de pertenencia**: el BFF consulta `/organizations` para decidir el espacio y la API vuelve a comprobar la pertenencia por su cuenta. Es defensa en profundidad, pero cuesta una llamada adicional por petición (ver [riesgos](#9-riesgos-y-deuda-técnica)).

### 4.2 Cambio de etapa con automatizaciones

```mermaid
sequenceDiagram
  autonumber
  participant B as Navegador
  participant N as BFF
  participant A as API
  participant D as PostgreSQL
  B->>N: PATCH /deals/id/stage con la etapa nueva
  N->>A: Reenvía con Bearer y x-org-id
  A->>A: Rol distinto de lector y cuerpo válido (Zod)
  A->>D: Abre la transacción
  A->>D: SELECT de la oportunidad FOR UPDATE
  A->>D: Actualiza la etapa y fija o limpia closedAt
  A->>D: Reglas activas para la etapa de entrada
  A->>D: Crea la tarea y registra la ejecución de la regla
  A->>D: Escribe el evento de auditoría
  A->>D: Confirma la transacción
  A-->>B: Oportunidad actualizada
```

La API acepta cualquier valor del enumerado `Stage`: no hay un grafo de transiciones permitidas (se documenta como brecha en la [hoja de ruta](ROADMAP.md)). `closedAt` se fija al entrar en `Won` o `Lost` y se limpia al salir.

### 4.3 Aceptación de una cotización

```mermaid
sequenceDiagram
  autonumber
  participant B as Navegador
  participant A as API
  participant D as PostgreSQL
  B->>A: POST /quotes/id/accept (a través del BFF)
  A->>D: Abre la transacción
  A->>D: Bloquea la oportunidad vinculada (FOR UPDATE)
  A->>D: Bloquea la cotización (FOR UPDATE)
  alt La cotización ya estaba aceptada
    A-->>B: Devuelve la misma cotización sin cambios
  else La cotización fue rechazada
    A-->>B: 409 No se puede aceptar una cotización rechazada
  else Borrador
    A->>A: Calcula subtotal, descuento e impuesto con redondeo por línea
    A->>D: Estado Accepted
    A->>D: Si hay oportunidad vinculada, pasa a Won con el total final
    A->>D: Evento de auditoría quote.accept
    A-->>B: Cotización aceptada
  end
```

El PDF y la aceptación llaman a la misma función de cálculo, de modo que el total que se descarga es el que se registra.

## 5. Estados

```mermaid
stateDiagram-v2
  direction LR
  [*] --> New
  New --> Contacted
  Contacted --> Proposal
  Proposal --> Won
  Proposal --> Lost
  Contacted --> Lost
  New --> Lost
```

Etapas de una oportunidad y su recorrido habitual. La API no impone este grafo: acepta cualquier valor del enumerado `Stage` en cualquier momento.

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Accepted : aceptar
  Draft --> Rejected : rechazar
  Accepted --> Accepted : aceptar de nuevo, sin cambios
```

Estados de una cotización. Una cotización rechazada no puede aceptarse y una aceptada no puede rechazarse (409 en ambos casos).

```mermaid
stateDiagram-v2
  [*] --> Abierto
  Abierto --> Abierto : cambiar entre New, Qualified, Nurturing y Disqualified
  Abierto --> Converted : convertir, una sola vez
  Converted --> [*]
```

Estados de un prospecto. Mientras está abierto, la API admite los cuatro valores `New`, `Qualified`, `Nurturing` y `Disqualified` sin restringir el orden. `Converted` solo se alcanza con la acción de convertir, que crea la oportunidad y vincula o crea el contacto en una sola transacción; un segundo intento no crea otra oportunidad.

## 6. Modelo de datos

El modelo completo está en [prisma/schema.prisma](../prisma/schema.prisma). Toda entidad de negocio tiene clave primaria `(orgId, id)`; las claves foráneas entre entidades también incluyen `orgId`, de manera que una fila de una organización no puede apuntar a una fila de otra.

### 6.1 Núcleo comercial

```mermaid
erDiagram
  Organization ||--o{ Membership : "tiene miembros"
  Organization ||--o{ Company : "contiene"
  Company ||--o{ Contact : "emplea"
  Company ||--o{ Deal : "negocia"
  Company ||--o{ Lead : "origina"
  Contact o|--o{ Lead : "se vincula"
  Deal o|--o{ Lead : "convierte"
  Deal o|--o{ Task : "genera"
  Deal o|--o{ Activity : "registra"
  Organization {
    string id PK
    string name
    int quoteCounter "contador de cotizaciones"
  }
  Membership {
    string orgId PK,FK
    string subject PK "sub del token OIDC"
    enum role "admin, seller o viewer"
  }
  Company {
    string orgId PK,FK
    string id PK
    string name UK "único por organización"
  }
  Contact {
    string orgId PK,FK
    string id PK
    string companyId FK
    string name
    string email
  }
  Deal {
    string orgId PK,FK
    string id PK
    string companyId FK
    decimal value "14 dígitos, 2 decimales"
    string currency
    enum stage "New, Contacted, Proposal, Won o Lost"
    datetime closedAt
    string ownerSubject "validado en código"
  }
  Lead {
    string orgId PK,FK
    string id PK
    string companyId FK
    string contactId FK
    string convertedDealId FK
    string status
    int score
  }
  Task {
    string orgId PK,FK
    string id PK
    string dealId FK
    string kind "FollowUp, Call o Meeting"
    string priority
    string recurrence
  }
  Activity {
    string orgId PK,FK
    string id PK
    string dealId FK
    string kind
    string text
  }
```

### 6.2 Cotizaciones, automatización y auditoría

```mermaid
erDiagram
  Organization ||--o{ Quote : "emite"
  Company ||--o{ Quote : "recibe"
  Deal o|--o{ Quote : "se vincula"
  Quote ||--|{ QuoteLine : "contiene"
  Organization ||--o{ Product : "ofrece"
  Organization ||--o{ AutomationRule : "configura"
  AutomationRule ||--o{ AutomationRun : "ejecuta"
  Organization ||--o{ SalesGoal : "define"
  Organization ||--o{ AuditEvent : "registra"
  Quote {
    string orgId PK,FK
    string id PK
    string companyId FK
    string dealId FK
    int quoteNumber UK "único por organización"
    string status "Draft, Accepted o Rejected"
    decimal discountPercent
    decimal taxPercent
  }
  QuoteLine {
    string orgId PK,FK
    string id PK
    string quoteId FK
    decimal quantity
    decimal unitPrice
  }
  Product {
    string orgId PK,FK
    string id PK
    string name UK
    decimal price
    boolean active
  }
  AutomationRule {
    string orgId PK,FK
    string id PK
    enum triggerStage
    string taskTitle
    boolean enabled
  }
  AutomationRun {
    string orgId PK,FK
    string id PK
    string ruleId FK
    string dealId "sin clave foránea"
    string taskId "sin clave foránea"
  }
  SalesGoal {
    string orgId PK,FK
    string id PK
    string month UK "único por organización"
    decimal target
  }
  AuditEvent {
    string orgId PK,FK
    string id PK
    string subject
    string action
    string entityId
  }
```

### 6.3 Invariantes y brechas del modelo

| Invariante o brecha | Estado |
|---|---|
| Ninguna relación cruza organizaciones (claves foráneas compuestas) | Garantizada por la base de datos |
| Número de cotización único y correlativo por organización | `@@unique([orgId, quoteNumber])` y contador incrementado en la transacción |
| Nombre de empresa y de producto únicos por organización; una meta por mes y organización | Restricciones únicas compuestas |
| `ownerSubject` de oportunidades, tareas y prospectos apunta a un miembro | Solo lo valida el código (`validateOwner`); no hay clave foránea a `Membership(orgId, subject)` |
| `status` de cotización y de prospecto, y `kind`, `priority` y `recurrence` de tareas | Cadenas validadas con Zod; no hay enumerados ni `CHECK` en la base de datos |
| `AutomationRun.dealId` y `taskId` | Sin clave foránea: una ejecución puede quedar apuntando a un registro borrado |
| No hay tabla de usuarios | La identidad es el `sub` del token. No hay nombre ni correo del miembro y el alta exige conocer el sujeto OIDC |

Las propuestas para cerrar estas brechas están en la [hoja de ruta](ROADMAP.md).

## 7. Seguridad

Controles actuales y lo que falta, por amenaza:

| Amenaza | Control actual | Brecha o siguiente paso |
|---|---|---|
| Acceso a registros de otra organización manipulando un identificador. [OWASP API1:2023](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/) lo describe como la manipulación del identificador de un objeto en la petición | Claves compuestas; toda consulta lleva el `orgId` de la pertenencia verificada; un registro ajeno responde 404 | Seguridad por filas de PostgreSQL como segunda barrera y una prueba de propiedad por cada colección ([ADR 0003](adr/0003-aislamiento-por-organizacion-con-claves-compuestas.md)) |
| Función de administración usada por un lector | Comprobación de rol en la API: el lector recibe 403 en cualquier método distinto de GET y HEAD; usuarios, auditoría, automatizaciones y metas son solo del administrador | Guardas declarativas para que la comprobación no dependa de recordarla en cada ruta ([ADR 0005](adr/0005-modularizacion-de-la-api-nestjs.md)) |
| Robo de tokens desde el navegador | Los tokens viven en la cookie cifrada de Auth.js y solo los lee el servidor; `/api/auth/session` expone solo la expiración | La propia documentación de Auth.js advierte que un JWT cifrado puede quedar comprometido en el futuro; tokens de acceso de vida corta y evaluar la sesión en base de datos ([ADR 0002](adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)) |
| Peticiones desde otro sitio (CSRF) | El BFF exige que `Origin` coincida con el de la aplicación en todo método distinto de GET y HEAD; la cookie `dm-org` es `HttpOnly`, `SameSite=Lax` y `Secure` cuando `AUTH_URL` es HTTPS | Añadir una cabecera personalizada obligatoria y revisar las cookies de Auth.js al desplegar |
| Credenciales adivinadas | El *realm* de desarrollo no tiene protección contra fuerza bruta | Activar la detección de fuerza bruta de Keycloak, que puede bloquear la cuenta de forma permanente o temporal al superar un umbral de fallos, y MFA |
| Concesión por contraseña | `directAccessGrantsEnabled` está activo en `realm.json` solo para las pruebas locales. [RFC 9700 §2.4](https://www.rfc-editor.org/rfc/rfc9700.html#section-2.4) dice que no debe usarse | Desactivarla en producción y reemplazar el acceso de las pruebas ([ADR 0002](adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)) |
| Servicios expuestos | Puertos de PostgreSQL y Keycloak enlazados a `127.0.0.1` | En producción: red privada, proxy inverso con TLS y consola de administración en otro nombre de host |
| Inyección SQL | Prisma parametrizado; el SQL crudo usa plantillas etiquetadas con conversión de tipos y no hay `queryRawUnsafe` | Mantener esa regla con una comprobación automática |
| Entrada inválida | Zod en cada cuerpo; el CSV se valida completo antes de abrir la transacción, con máximo de 1000 filas y 200 000 caracteres | Límite de tamaño del cuerpo en el proxy y límites de tasa |
| Dependencias vulnerables | `npm audit` y Dependabot | Auth.js 5 sigue en beta ([ADR 0002](adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)) |
| Alteración de la auditoría | Eventos escritos en la misma transacción que el cambio | Política de retención y protección contra edición |
| Agotamiento de recursos | Sin límites de tasa ni de tamaño en la API | Límites por persona y por organización |

## 8. Despliegue

**Hoy (local):** `docker compose up -d` levanta PostgreSQL y Keycloak enlazados a `127.0.0.1`; la API y Next.js se ejecutan con `npm run api` y `npm run dev`. El *realm* se importa desde `realm.json`.

**Objetivo de producción (propuesta, no implementado):**

```mermaid
flowchart TB
  user["Navegador"]
  subgraph edge ["Borde"]
    proxy["Proxy inverso con TLS"]
  end
  subgraph priv ["Red privada"]
    next["Next.js (BFF)"]
    api["API NestJS"]
    db[("PostgreSQL gestionado<br/>copias y restauración probadas")]
    kc["Keycloak<br/>hostname público solo para el inicio de sesión"]
    kcdb[("PostgreSQL de Keycloak")]
  end
  admin["Consola de administración de Keycloak<br/>otro hostname o acceso por VPN"]
  user --> proxy
  proxy --> next
  proxy --> kc
  next --> api
  api --> db
  next --> kc
  kc --> kcdb
  admin -.-> kc
```

La [guía de producción de Keycloak](https://www.keycloak.org/server/configuration-production) exige HTTPS para todo el tráfico, recomienda un proxy inverso y aconseja exponer la API de administración y su consola en un nombre de host distinto del de los inicios de sesión. El modo `start-dev` que usa `compose.yml` debe evitarse estrictamente en producción porque tiene valores predeterminados inseguros, según la [documentación de contenedores](https://www.keycloak.org/server/containers).

## 9. Riesgos y deuda técnica

| Riesgo | Efecto | Mitigación propuesta |
|---|---|---|
| API en un solo controlador con enrutamiento manual | Cada ruta nueva repite autorización y validación; un olvido abre un hueco | Módulos, guardas y *pipes* ([ADR 0005](adr/0005-modularizacion-de-la-api-nestjs.md)) |
| Dos comprobaciones de pertenencia por petición | Una llamada extra por petición | Medir y, si pesa, resolver la pertenencia una vez con una caché corta o dejar solo la comprobación de la API |
| Auth.js 5 en beta | Cambios incompatibles entre versiones | Fijar la versión y evaluar Better Auth o un BFF propio ([ADR 0002](adr/0002-identidad-oidc-bff-y-validacion-en-la-api.md)) |
| Reglas duplicadas en la edición para navegador | Las dos ediciones pueden divergir | Pruebas de contrato compartidas ([ADR 0001](adr/0001-dos-ediciones-aplicacion-conectada-y-navegador.md)) |
| Interfaz en JavaScript sin tipos | Más difícil de mantener y de probar | Migrar por vistas a componentes React tipados |
| Sin pruebas unitarias ni lint | La regresión se detecta tarde y solo con servicios completos | Pruebas unitarias del dominio y ESLint en CI |
| Estados como cadenas | Valores inválidos posibles fuera de la API | Enumerados o `CHECK` en la base de datos |

## 10. Trazabilidad con la especificación

| Criterio de aceptación de la [especificación](SPEC.md) | Evidencia |
|---|---|
| Dos organizaciones aisladas | `tests/integration.ts` (acceso cruzado: 403 sin pertenencia, 404 para un registro ajeno) y `tests/integral-integration.ts` |
| El vendedor crea contacto y oportunidad, avanza la etapa y el cierre actualiza la métrica | `tests/integration.ts` y `tests/browser-modern.cjs` |
| PDF consistente con las líneas | `tests/integration.ts` y `tests/integral-integration.ts` (texto extraído con `pdftotext`) |
| El lector no modifica | `tests/integration.ts` (403 en escrituras y borrados) |
| La recarga conserva el estado | `tests/browser.cjs` y `tests/browser-modern.cjs` |
| Un CSV inválido no corrompe datos | `tests/integration.ts` |
| Alternativa al arrastre y alternativa sin JavaScript | `tests/browser-modern.cjs` y `tests/static-fallback.cjs` |

Esta tabla enumera dónde se prueba cada criterio; no sustituye la lectura de las pruebas ni la revisión de un tercero.

## 11. Glosario

| Término | Significado |
|---|---|
| BFF | Servidor intermedio entre el navegador y la API que guarda la sesión y los tokens |
| OIDC | OpenID Connect, capa de identidad sobre OAuth 2.0 |
| JWKS | Conjunto de claves públicas con las que la API verifica la firma de los tokens |
| `sub` | Identificador estable de la persona en el token; aquí es la identidad del miembro |
| Espacio | Una organización a la que pertenece una persona |
| ADR | Registro de una decisión de arquitectura |
