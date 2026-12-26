# ADR 0003: Aislamiento por organización con claves compuestas y seguridad por filas como segunda barrera

- **Estado:** Aceptada. Las claves compuestas están implementadas; la seguridad por filas de PostgreSQL y el cierre de las brechas del modelo están propuestos.
- **Fecha:** 2026-12-26

## Contexto

Varias organizaciones comparten una instalación y una base de datos. Un fallo de aislamiento no es un error de presentación: es que una empresa lea o modifique los clientes de otra. [OWASP API1:2023](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/) lo describe como la manipulación del identificador de un objeto que viaja en la petición, y señala que ese identificador puede ser un entero secuencial, un UUID o una cadena, de modo que cambiar el tipo de identificador no lo evita. Una comprobación escrita a mano en cada consulta falla con que se olvide una sola vez.

Hacen falta dos cosas: que el diseño haga imposible el cruce entre organizaciones y que, si una consulta se escribe mal, la base de datos lo detenga.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **Claves primarias y foráneas compuestas `(orgId, id)` (hoy)** | La base de datos rechaza cualquier relación entre organizaciones; no depende de configuración de sesión; funciona con el cliente de datos habitual | No impide que una consulta lea filas ajenas si olvida filtrar por `orgId`; todas las claves foráneas llevan una columna más |
| Filtrar por `orgId` solo en el código | Sencillo | Una sola consulta sin filtro es una fuga; es justo el tipo de fallo que describe OWASP API1 |
| Seguridad por filas de PostgreSQL con una política por tabla | Segunda barrera en la base de datos: una consulta sin filtro devuelve cero filas | Hay que fijar la organización en cada transacción; el propietario de las tablas y los roles con `BYPASSRLS` la omiten; exige disciplina con el rol de conexión |
| Un esquema o una base de datos por organización | Aislamiento fuerte | Cada migración se repite por organización y las conexiones se multiplican; desproporcionado para pocas organizaciones pequeñas |

## Decisión

1. **Claves compuestas, ya implementadas.** Toda entidad de negocio tiene clave primaria `(orgId, id)`, y las claves foráneas incluyen `orgId` (`(orgId, companyId) → (orgId, id)`, y así en el resto). Con eso una fila de una organización no puede referenciar una fila de otra. Los nombres únicos son únicos por organización (`@@unique([orgId, name])`, `@@unique([orgId, quoteNumber])`, `@@unique([orgId, month])`).
2. **La pertenencia se resuelve antes de tocar los datos.** La identidad de la persona (el `sub` del token) y la organización elegida se contrastan con `Membership` (`@@id([orgId, subject])`). Sin pertenencia, 403; un registro de otra organización responde 404, para no confirmar que existe.
3. **Propuesta, fase 4: seguridad por filas como segunda barrera.** En PostgreSQL, si una tabla tiene seguridad por filas activada y no existe ninguna política, se aplica una política de denegación por defecto: no se ve ni se modifica ninguna fila. Los superusuarios y los roles con el atributo `BYPASSRLS` siempre la omiten, y el propietario de la tabla normalmente también, salvo que se use `ALTER TABLE … FORCE ROW LEVEL SECURITY`. El diseño propuesto:
   - La aplicación se conecta con un rol sin `BYPASSRLS` que no sea propietario de las tablas; las migraciones usan otro rol.
   - Cada tabla de negocio activa y fuerza la seguridad por filas, con una política `USING ("orgId" = current_setting('app.org_id')::uuid)` y `WITH CHECK` equivalente.
   - Cada transacción fija la organización con `set_config('app.org_id', …, true)`; con el tercer argumento verdadero, el valor solo vale durante esa transacción y no se filtra a otra petición que reutilice la conexión.
   - Un ayudante único abre la transacción, fija la organización y entrega el cliente de datos. Ningún código accede a los datos fuera de él.
4. **Propuesta, fase 4: cerrar las brechas del modelo** anotadas en la [arquitectura](../ARCHITECTURE.md#63-invariantes-y-brechas-del-modelo): clave foránea compuesta de los responsables (`ownerSubject`) hacia `Membership`, enumerados o restricciones `CHECK` para los estados que hoy son cadenas, claves foráneas en `AutomationRun`, y una tabla de perfiles (nombre, correo) enlazada al `sub` si hacen falta invitaciones.
5. **Prueba de propiedad por colección.** Para cada colección y cada método, una prueba con un usuario de otra organización debe recibir 403 o 404. Hoy las pruebas cubren oportunidades y prospectos, entre otros; el recorrido sistemático de todas las colecciones es trabajo de la fase 2.

## Consecuencias

- El aislamiento básico no depende de que alguien recuerde un filtro: lo impone el esquema. La seguridad por filas añadiría una segunda línea, a costa de una transacción por petición y de cuidar el rol de conexión.
- Las claves compuestas hacen más verbosas las consultas y los índices; es un costo aceptado.
- La seguridad por filas no sustituye la autorización por rol (un lector de la misma organización sigue sin poder escribir): protege entre organizaciones, no dentro de una.

## Verificación

- `tests/integration.ts` y `tests/integral-integration.ts`: un usuario de otra organización recibe 403 sin pertenencia y 404 ante registros ajenos, por ejemplo en oportunidades y prospectos.
- Pendiente: una prueba que intente crear directamente en la base de datos una relación entre organizaciones y compruebe que se rechaza; y, en la fase 4, una prueba que se conecte con el rol de la aplicación sin fijar la organización y compruebe que no ve ninguna fila.

## Referencias

- OWASP, [API1:2023 Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/).
- PostgreSQL, [Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) y [funciones de administración del sistema](https://www.postgresql.org/docs/current/functions-admin.html) (`set_config`).
- Prisma, [modelos e identificadores compuestos](https://www.prisma.io/docs/orm/prisma-schema/data-model/models).
