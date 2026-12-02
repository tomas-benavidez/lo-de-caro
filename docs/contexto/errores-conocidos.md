# Bitácora de Errores Conocidos y Lecciones Aprendidas

Este documento es el registro vivo de trampas técnicas, errores encontrados y lecciones aprendidas durante el desarrollo de **"Lo de Caro"**. Su objetivo es servir como memoria antirregresiones para el equipo de desarrollo y los subagentes.

---

## Formato de Registro
Cada entrada debe documentar:
* **Fecha / Tarea:** Identificador de la tarea o momento en que ocurrió.
* **Síntoma / Error:** Qué falló o qué comportamiento inesperado se observó.
* **Causa Raíz:** Por qué ocurrió técnicamente.
* **Solución Aplicada:** Cómo se corrigió.
* **Regla Antirregresión:** Qué debemos chequear o evitar a futuro para que no vuelva a pasar.

---

## Entradas Registradas

### [2026-10-09] Conexión MCP de Supabase en CLI
* **Síntoma:** Error `HTTP 401 Unauthorized` al intentar conectar el endpoint de Supabase MCP por URL directa.
* **Causa Raíz:** El endpoint de `mcp.supabase.com/mcp` asume por defecto un flujo OAuth con navegador web interactivo, el cual no está disponible en la terminal pura (`agy`).
* **Solución Aplicada:** Se generó un Personal Access Token (PAT) con permisos de escritura en la cuenta de Supabase y se configuró como cabecera `Authorization: Bearer sbp_...` en `~/.gemini/config/mcp_config.json`.
* **Regla Antirregresión:** Para cualquier integración con Supabase en entornos de consola/CI/CD, utilizar cabeceras de autorización con PAT en lugar de depender de redirecciones OAuth del navegador.

### [2026-10-12] Ventas Pendientes no saldadas ante Pagos Parciales en Cuotas
* **Fecha / Tarea:** Tarea 1 - Cierre MVP / Módulo de Cobranzas y Finanzas.
* **Síntoma / Error:** Cuando un cliente abonaba una venta fiada/pendiente en pagos fraccionados (ejemplo: 2 pagos de $5.000 para una venta de $10.000), el saldo de la cuenta corriente del cliente llegaba a $0, pero la venta permanecía indefinidamente en estado `Pendiente` en el historial de ventas recientes y nunca sumaba al `totalCobrado` de Finanzas ni en el resumen financiero de mostrador.
* **Causa Raíz:** El método `saldarVentasPendientes` de `VentaRepositorio` comparaba únicamente el monto aislado del pago individual (`monto`) contra el total de cada venta (`remanente >= totalVenta`). En pagos parciales donde cada cuota era menor al importe total de la venta, la condición jamás se cumplía de forma aislada, ignorando la deuda acumulada real y el saldo resultante del cliente.
* **Solución Aplicada:** 
  1. Se actualizó `saldarVentasPendientes` para recibir opcionalmente `saldoClienteActual` o consultarlo directamente desde la entidad `clientes`.
  2. Si el saldo restante del cliente es $0, todas las ventas pendientes asociadas se liquidan automáticamente a estado `Pagado` (`Cobrado`).
  3. Si el cliente mantiene deuda parcial, el remanente disponible para saldar ventas cronológicas se calcula como `totalDeudaVentas - saldoCliente`, garantizando que la acumulación de pagos cubra las ventas más antiguas a medida que se completan.
  4. En `useVentasCobranzas.ts`, `cobrarDeudaCliente` inyecta inmediatamente el nuevo `saldoPendiente` resultante y recarga el listado de ventas para que `resumenVentas.totalCobrado` y la solapa de Finanzas sincronicen al instante.
  5. Se implementó una cláusula de interrupción estricta (`break`) si el dinero remanente no alcanza a cubrir la venta cronológica más antigua analizada. Esto previene que una cuota parcial saltee la deuda más vieja para saldar indebidamente ventas más recientes de menor importe.
* **Regla Antirregresión:** Todo proceso de amortización de deuda o cuenta corriente debe verificar la relación global entre el saldo contable remanente del cliente y la suma de sus comprobantes pendientes, en lugar de evaluar únicamente el monto atómico de cada pago por separado. Además, el algoritmo FIFO debe interrumpirse con `break` si un comprobante no es cubierto en su totalidad, evitando salteos cronológicos de comprobantes. Pruebas unitarias deben incluir expresamente escenarios de pagos en múltiples cuotas y verificación de orden FIFO estricto.

### [2026-12-01] Políticas RLS abiertas al rol `public` en Supabase
* **Fecha / Tarea:** Auditoría inicial y Fase 0 (`new-visual` / `202612010003_endurecer_rls_y_permisos.sql`).
* **Síntoma / Error:** Todas las tablas en `public` tenían `rls_enabled = true`, pero con políticas `"Permitir todo en <tabla>"` aplicadas al rol `public` (`USING (true) WITH CHECK (true)`), lo que permitía leer, modificar y borrar datos con la `anon key` sin autenticación.
* **Causa Raíz:** Se habilitó RLS en creación temprana de tablas usando políticas permisivas de desarrollo sin restringir el rol a `authenticated` ni revocar permisos a `anon`.
* **Solución Aplicada:** Se versionó `supabase/migrations/202612010003_endurecer_rls_y_permisos.sql` revocando permisos de `PUBLIC` y `anon`, otorgando CRUD solo a `authenticated` y exigiendo `auth.uid() IS NOT NULL`. Además, `AuthRepositorio.obtenerSesion()` valida JWT contra servidor (`getUser()`) con fallback ante errores transitorios de red.
* **Regla Antirregresión:** Nunca crear políticas RLS `TO public` con `USING (true)` ni asumir que activar RLS sin auditar `pg_policies` protege los datos. Auditar siempre `pg_policies` y `has_table_privilege('anon', ...)` tras cada migración.

### [2026-12-01] Formularios borrados al guardar, cambiar de pestaña o volver de WhatsApp en celular
* **Fecha / Tarea:** Estabilización de Formularios (Wave 1B / `a15db02`).
* **Síntoma / Error:** Los formularios de gastos, insumos, producción y ventas perdían todos los datos al apretar Guardar (si fallaba o había re-render), al cambiar de pestaña en el navegador o al pasar a WhatsApp en el celular y volver a la PWA.
* **Causa Raíz:** Cuatro causas combinadas: (1) `useAuth` creaba un objeto `usuario` nuevo en cada `TOKEN_REFRESHED` disparado por `visibilitychange`, provocando re-renders en `PanelPrincipal` que regeneraban callbacks `onCerrar`; (2) `ModalNuevoGasto` y `ModalNuevaMateriaPrima` incluían `[..., guardando, onCerrar]` en su `useEffect` de inicialización (y `ModalRegistroProduccion`/`ModalNuevaVenta` dependían del array `productos`), reseteando campos y poniendo `guardando=false` en pleno envío; (3) `vite-plugin-pwa` usaba `registerType: "autoUpdate"` recargando la página en seco tras un deploy; (4) los navegadores móviles descartan pestañas en segundo plano al abrir WhatsApp.
* **Solución Aplicada:** Estabilización por igualdad de `usuario` en `useAuth.ts`, separación de `Escape` e inicialización solo en transición `abierto: false -> true` en los 12 modales, cambio a `registerType: "prompt"` con `BannerActualizacionPwa`, y persistencia automática de borradores en `localStorage` (`useBorradorFormulario` + `lo_de_caro_ui_estado`) limpiada solo al cancelar, guardar con éxito o cerrar sesión.
* **Regla Antirregresión:** Nunca incluir `guardando`, callbacks inline (`onCerrar`) ni listas del padre en el `useEffect` de reset de un modal; usar siempre un ref de transición `abierto: false -> true`. Mantener `registerType: "prompt"` en la PWA.

### [2026-12-01] Cancelación automática de `supabase.apply_migration` en CLI ante confirmaciones DDL
* **Fecha / Tarea:** Rollout live de migraciones SQL (Wave 1 / `T3`).
* **Síntoma / Error:** `supabase.apply_migration` aplicó sin problemas la migración aditiva `01` (`evolucion_esquema_negocio`), pero devolvió `The client cancelled this confirmation 0.5 s after it was sent` al intentar ejecutar las migraciones `02` (RPCs con `DELETE`) y `03` (`DROP POLICY` / `REVOKE`).
* **Causa Raíz:** El servidor MCP de Supabase solicita confirmación interactiva (elicitation) cuando el SQL contiene sentencias consideradas destructivas (`DELETE`, `DROP`, `REVOKE`), y el cliente CLI cancela automáticamente esa solicitud al no tener UI de confirmación MCP.
* **Solución Aplicada:** Se versionaron las tres migraciones idempotentes en `supabase/migrations/` dejando la `01` aplicada y documentando la ejecución manual de `02` y `03` en el SQL Editor de Supabase Dashboard (o `supabase db push`) antes de desplegar el frontend.
* **Regla Antirregresión:** Cuando una migración contenga `DELETE`, `DROP` o `REVOKE` vía MCP en CLI, prever que el usuario deberá aplicarla desde Supabase Dashboard SQL Editor o CLI autenticada, y verificar posteriormente su estado con consultas de solo lectura (`execute_sql`).



