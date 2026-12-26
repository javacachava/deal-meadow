# ADR 0004: Dinero, cotizaciones y concurrencia

- **Estado:** Aceptada; implementada. La prueba unitaria del cálculo, la comprobación de la jerarquía de bloqueos y el control de versión en ediciones no críticas están propuestos.
- **Fecha:** 2026-12-26

## Contexto

Una cotización es un documento que una persona entrega a un cliente. El total que ve en pantalla, el que contiene el PDF y el que se registra al aceptarla deben ser el mismo, hasta el último centavo. Además, dos personas pueden actuar a la vez sobre la misma oportunidad o la misma cotización (una cambia la etapa mientras otra acepta una cotización vinculada), y el sistema debe numerar las cotizaciones por organización sin saltos.

## Opciones consideradas

**Representación del dinero**

| Opción | A favor | En contra |
|---|---|---|
| **Decimales exactos en la base de datos y en el código (`numeric` y `Prisma.Decimal`)** | La documentación de PostgreSQL define `numeric` y `decimal` como exactos, con la precisión que se declare | Más verboso que usar números nativos |
| Números de punto flotante (`real`, `double precision`, `number`) | Nativos y rápidos | PostgreSQL los define como de precisión variable e inexactos; los errores de redondeo aparecen en las sumas |
| Enteros en la unidad mínima (centavos) | Exactos y simples | La cantidad y el porcentaje no son enteros; obliga a convertir en cada borde |

**Numeración de cotizaciones**

| Opción | A favor | En contra |
|---|---|---|
| **Contador en la fila de la organización, incrementado dentro de la transacción** | Sin saltos: si la transacción se revierte, el número no se consume | Serializa la creación de cotizaciones de una misma organización |
| Secuencia de PostgreSQL | Barata y sin bloqueos | La documentación indica que `nextval` y `setval` no se revierten nunca, de modo que una secuencia no sirve cuando se necesita una asignación sin saltos |
| Identificador aleatorio sin número correlativo | Sin contención | Un cliente espera referencias correlativas en sus documentos |

**Concurrencia**

| Opción | A favor | En contra |
|---|---|---|
| **Bloqueo pesimista de fila (`SELECT … FOR UPDATE`) en transacciones cortas** | Simple de razonar; según la documentación, un bloqueo de fila solo bloquea a quienes escriben o bloquean esa misma fila, no a quienes leen | Hay que fijar un orden de bloqueo para evitar interbloqueos |
| Control optimista con una columna de versión | No retiene bloqueos | Exige reintentos y conflictos visibles en la interfaz |
| Aislamiento serializable con reintentos | Máxima garantía sin escribir bloqueos | Reintentos obligatorios en todas las rutas; más difícil de depurar |

## Decisión

1. **Dinero exacto de extremo a extremo.** Los importes son `Decimal(14,2)` y las cantidades `Decimal(12,2)`; los porcentajes, `Decimal(5,2)`. Cada oportunidad y cada cotización declaran su moneda; no hay conversión entre monedas. En el código, los importes se calculan con `Prisma.Decimal` y nunca con `number`.
2. **Una sola función de cálculo.** `quoteAmounts` es la única fuente de los totales y la comparten la vista previa, el PDF y la aceptación. El orden es fijo: importe de cada línea = cantidad × precio unitario redondeado a dos decimales (mitad hacia arriba); subtotal = suma de las líneas; descuento = subtotal × porcentaje ÷ 100, redondeado; base imponible = subtotal − descuento; impuesto = base × porcentaje ÷ 100, redondeado; total = base + impuesto.
3. **Numeración sin saltos.** `Organization.quoteCounter` se incrementa en la misma transacción que crea la cotización. Es el patrón que la documentación de PostgreSQL describe para una asignación sin saltos, con su coste: serializa la creación de cotizaciones por organización, y la propia documentación advierte de que es más caro que una secuencia cuando muchas transacciones piden números a la vez. Se acepta porque el volumen de cotizaciones por organización es bajo y la correlatividad es un requisito de negocio.
4. **Bloqueo de fila en toda operación que lee y escribe el mismo registro.** Cambiar la etapa, crear o editar una cotización, aceptar, rechazar, convertir un prospecto, fusionar contactos y borrar abren una transacción y bloquean con `SELECT … FOR UPDATE` los registros que van a modificar. Las auditorías y las automatizaciones se escriben en esa misma transacción.
5. **Orden de bloqueo.** La documentación de PostgreSQL indica que la mejor defensa contra los interbloqueos es adquirir los bloqueos sobre varios objetos siempre en el mismo orden. Se fija este: primero las oportunidades, en orden de identificador cuando son varias, y después la cotización. Crear o editar una cotización bloquea las oportunidades implicadas ordenadas; aceptar bloquea la oportunidad vinculada y luego la cotización. Rechazar solo bloquea la cotización.
6. **Aceptar es idempotente y rechazar es excluyente.** Aceptar una cotización ya aceptada devuelve la misma sin cambios; una cotización rechazada no puede aceptarse y una aceptada no puede rechazarse (409). Aceptar una cotización vinculada fija la oportunidad como ganada con el total final.
7. **Propuesta, fase 1:** pruebas unitarias de `quoteAmounts` con casos de redondeo (mitades, descuentos que dejan fracciones, impuesto cero), una prueba que ejecute dos aceptaciones y un cambio de etapa en paralelo sobre la misma oportunidad y compruebe que no hay interbloqueo, y una comprobación automática de que el PDF y la aceptación llaman a la misma función.
8. **Propuesta, fase 5:** control optimista con una columna de versión en las ediciones de campos no críticos (contacto, empresa), de modo que la persona que guarda sobre datos cambiados reciba un conflicto en lugar de sobrescribir en silencio.

## Consecuencias

- Los totales son idénticos en pantalla, PDF y registro; el redondeo por línea puede diferir en centavos de redondear solo el total, y eso es una regla explícita, no un efecto secundario.
- La creación concurrente de cotizaciones de una misma organización hace cola. No afecta a otras organizaciones.
- Las transacciones deben mantenerse cortas: no se hace trabajo externo (por ejemplo, generar el PDF) mientras se mantienen bloqueos.
- El orden de bloqueo es una convención que hoy solo se sostiene por revisión; la prueba paralela de la propuesta 7 la volvería comprobable.

## Verificación

- `tests/integral-integration.ts`: numeración correlativa de cotizaciones, descuento e impuesto, aceptación, respuestas 409 y totales del PDF (texto extraído con `pdftotext`). `tests/integration.ts` también descarga y verifica un PDF.
- `tests/browser-integral.cjs`: recorrido de cotización con descuento e impuesto y comprobación del PDF desde la interfaz.
- Pendiente: las pruebas de la propuesta 7.

## Referencias

- PostgreSQL, [tipos numéricos](https://www.postgresql.org/docs/current/datatype-numeric.html), [bloqueo explícito](https://www.postgresql.org/docs/current/explicit-locking.html) (bloqueos de fila y evitación de interbloqueos) y [CREATE SEQUENCE](https://www.postgresql.org/docs/current/sql-createsequence.html) (asignación sin saltos).
- [Arquitectura](../ARCHITECTURE.md#43-aceptación-de-una-cotización).
