# Especificación del producto: Deal Meadow — CRM

> Extracto del plan maestro. Describe la versión de producción objetivo. El prototipo implementa solo una parte; consulte la sección *Estado* del README.

**Slug:** `deal-meadow`. **Prioridad:** comercial. **Usuarios:** propietario y equipo de ventas. **MVP:** gestión de oportunidades desde contacto hasta cierre, no ERP.

- Onboarding de organización y miembro; administrador, vendedor y lector. Empresas/contactos, oportunidades Kanban con etapas New/Contacted/Proposal/Won/Lost; tareas con fechas; notas; historial; cotización PDF descargable; métricas por período (valor abierto, ganadas, conversión con denominador documentado). Búsqueda, filtros y CSV de contactos con validación.
- Pantallas: login, dashboard, pipeline, detalle de oportunidad, clientes, tareas, cotizaciones, usuarios, ajustes. Diseño responsive; alternativa al drag-and-drop mediante selector de etapa.
- Arquitectura: Next.js/TypeScript + Tailwind/shadcn; NestJS modular + Prisma/PostgreSQL; Auth.js con proveedor OIDC y BFF server-side (token de acceso para API, nunca localStorage); API valida issuer, audience y firma, RBAC y pertenencia a organización. Recharts; Vitest y Playwright. Para desarrollo local usar realm OIDC de prueba independiente; no depende de terminar Copper Threshold.
- Módulos/datos: Organization, Membership, Company, Contact, Deal, Stage, Activity, Task, Quote, QuoteLine, AuditEvent. `org_id` en entidades de negocio; claves e índices que impidan relaciones entre organizaciones. Dinero decimal/moneda explícita. Endpoints `/companies`, `/contacts`, `/deals`, `/deals/:id/stage`, `/tasks`, `/quotes`, `/metrics`.
- Identidad: `#294837` pino, `#DCE7D9` salvia, `#89AB8A` acento, `#F8F9F5` fondo, `#172A20` texto; Manrope + Inter. Símbolo de dos ramas geométricas entrelazadas; paneles compactos, tablas claras, esquinas moderadas, datos antes que decoración.
- Aceptación: crear dos organizaciones; vendedor crea contacto y oportunidad, avanza etapa, genera PDF consistente con líneas, cierre actualiza métrica; lector no modifica; acceso cruzado devuelve 403/404; recarga conserva estado; CSV inválido no corrompe datos.
- Fuera de alcance: email masivo, contabilidad, facturación fiscal, telefonía, IA predictiva, sincronización externa.



