# Correcciones Críticas, Persistencia Móvil y Edición Total — Lo de Caro

- **Rama**: `new-visual`
- **Estado**: Completado localmente y verificado (`55e19dc`); migraciones `02` y `03` pendientes de ejecución manual en Supabase Dashboard SQL Editor antes de desplegar.
- **Alcance diferido**: Rediseño UX de carga de recetas y optimización `.webp` de fondos.

## Specs

- **S1**: "solucionar esos tres problemas criticos desde ahora dandole prioridad para luego pasar a correccion de errores menores." (Blindaje RLS en Supabase, RPCs atómicas y migración aditiva sin pérdida de datos, salida de datos de negocio de `localStorage`, precisión `NUMERIC(12,4)`, fechas locales `UTC-3`, KPI `Total Facturado` real, errores no destructivos).
- **S2**: "todo lo que se ahce tiene que ser editable desde el panel. es algo que esta molestando al cliente." (Edición completa desde el panel de Lotes de Producción, Ventas, Gastos, Cobros de Deuda y conversión atómica de unidades en Materias Primas).
- **S3**: "ademas los formularios se borran si se sale de la pestaña o cuando lo usa en el celular y sale de la pagina apra contestar un wsp se le borra todo lo que ya tenia, eso tenemos que modificarlo" (Estabilidad Auth/modales, `registerType: "prompt"` PWA con banner, y hook `useBorradorFormulario` + persistencia de modal activo).
- **S4**: Higiene `new-visual` (clases Tailwind v3, doble `+`, íconos PWA cuadrados, limpieza de `Montserrat_Alternates.zip`, `.env.example`) y suite de regresión frontend con `happy-dom` + React Testing Library.

## Tasks

- [x] **T1 (Wave 1A)** — Migraciones SQL aditivas, 14 RPCs atómicas, RLS autenticado, `.env.example` y `docs/especificacion_tecnica.md` | Specs: `S1, S2` | Ruta: `delegated (db-migrations)` | Commit: `321b2e3`
- [x] **T2 (Wave 1B)** — Estabilidad Auth/modales, `useBorradorFormulario`, fechas `UTC-3`, PWA prompt + íconos cuadrados y limpieza de zip | Specs: `S1, S3, S4` | Ruta: `delegated (fe-estabilidad)` | Commit: `a15db02`
- [~] **T3 (Wave 1 Live DB)** — Pre-flight SQL OK (`0` discrepancias); Migración 01 aplicada y verificada (`20261202021010`); **Migraciones 02 y 03 pendientes de ejecución por el usuario en Supabase SQL Editor** (el cliente MCP CLI cancela confirmaciones de DDL con `DELETE`/`DROP`/`REVOKE`) | Specs: `S1, S2` | Ruta: `coordinator (supabase MCP)` | Commit: _N/A (migración live parcial)_
- [x] **T4 (Wave 2)** — Modelos de dominio, servicios y migración de repositorios a RPCs atómicas + `pagos_clientes` + `configuracion` | Specs: `S1, S2` | Ruta: `delegated (backend-repos)` | Commit: `20440eb`
- [x] **T5 (Wave 3)** — Edición total en UI (Lotes, Ventas, Gastos, Cobros), KPI `Total Facturado`, errores no destructivos y polish Tailwind v3 | Specs: `S1, S2, S3, S4` | Ruta: `delegated (fe-edicion)` | Commit: `8234aac`
- [x] **T6 (Wave 4 & Cierre)** — Tests de regresión frontend (`happy-dom` + RTL), auditoría independiente (`verifier`) y bitácora de errores conocidos | Specs: `S1, S2, S3, S4` | Ruta: `delegated (qa-tests, verifier)` | Commit: `55e19dc`

## Log

- **L1**: Usuario (2026-12-01): "Necesito armar un plan para solucionar esos tres problemas criticos desde ahora dandole prioridad para luego pasar a correccion de errores menores. como por ejemplo, se que todo lo que se ahce tiene que ser editable desde el panel. es algo que esta molestando al cliente. ademas los formularios se borran si se sale de la pestaña o cuando lo usa en el celular y sale de la pagina apra contestar un wsp se le borra todo lo que ya tenia, eso tenemos que modificarlo otra cosa que tenemos que ver como hacer pero tiene que ser mas intuitrivo el tema de la carga de las recetas, es engorroso hacerlo asi como esta. pero esto lo dejamos para futuiras features o fix vamos con el plan para esos problemas que viste desde ahora que son criticos, si tenes alguna recomendacion adicional podemos agregarla al plan para lueego si pasar a la ejecucion." → Aprobado con `/swarm adelante con el plan de accion`.
- **L2**: Cierre local verificado (2026-12-01): Commits en `new-visual` `321b2e3` (T1 migraciones), `a15db02` (T2 estabilidad/borradores/PWA), `20440eb` (T4 dominio/repos RPC), `8234aac` (T5 edición total/UI/Tailwind v3), `55e19dc` (T6 tests `happy-dom` + RTL). Migración `01` (`20261202021010`) aplicada y verificada en Supabase live; migraciones `02` y `03` listas en `supabase/migrations/` para ejecución manual en Supabase SQL Editor. Verifier aprobó (`19/19` archivos, `197/197` tests, `tsc --noEmit` 0 errores, `vite build` OK).
