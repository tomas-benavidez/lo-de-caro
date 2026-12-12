<p align="center">
  <img src="public/logos/png%20rojo.svg" alt="Logo Lo de Caro" width="220" />
</p>

<h1 align="center">Lo de Caro — Sistema de Gestión Gastronómica (PWA)</h1>

<p align="center">
  <strong>Del Excel manual a una PWA instalable para costeo real, inventario en dos pasos, mostrador y finanzas de un emprendimiento de comida casera freezada.</strong>
</p>

<p align="center">
  React 19 · TypeScript · Tailwind CSS · Vite PWA · Supabase (PostgreSQL + RLS + RPCs) · Vitest
</p>

---

## Qué problema resuelve

**Lo de Caro** es un emprendimiento real de comida casera freezada (pastas artesanales, empanadas, tartas y salsas). Antes de este proyecto, la gestión diaria convivía entre un libro de Excel (`Resumen Meses`) y anotaciones sueltas que no podían resolver tres dolores críticos del obrador:

1. **Inflación invisible en recetas:** cuando subía un insumo en el mayorista, actualizar manualmente el costo por porción de cada plato era inviable, ocultando pérdidas de margen.
2. **Desconexión entre alacena y freezer:** descontar ingredientes al momento de la venta no reflejaba la realidad de un negocio que cocina por tandas para stockear el freezer.
3. **Fricción operativa desde el celular:** el trabajo real ocurre en la cocina o detrás del mostrador; cargar gastos, tandas o ventas fiadas requería una herramienta rápida, táctil y resistente a interrupciones (como cambiar a WhatsApp en medio de una carga).

Hoy la aplicación está en uso diario como **PWA instalable (mobile-first)**, respaldada por transacciones atómicas en PostgreSQL, autenticación estricta y una identidad visual cálida diseñada a medida.

---

## El estudio previo y el trabajo con el cliente

Este proyecto no arrancó escribiendo componentes: empezó con un proceso estructurado de descubrimiento gastronómico, contable y de producto, documentado paso a paso en [`docs/`](docs/).

| Etapa | Qué se hizo | Documento de respaldo |
| :--- | :--- | :--- |
| **1. Estudio de costos gastronómicos** | Análisis formal de estructura de costos (fijos vs. variables, materia prima directa/indirecta, CIP, costo de oportunidad, sueldo propio, vida útil de equipamiento y simulación de 500 unidades/mes). | [`docs/gestion_costos_gastronomia.md`](docs/gestion_costos_gastronomia.md) |
| **2. Entrevistas y refinamiento de dominio** | Ronda iterativa de preguntas y respuestas sobre operación real: asignación fija mensual de costos, producción por lotes en dos pasos, recetas directas editables y separación de equipamiento vs. costo del plato. | [`docs/preguntas_respuestas.md`](docs/preguntas_respuestas.md) |
| **3. Cuestionarios de validación con el cliente** | Validación no técnica de reglas clave: uso de unidades estándar (`g`/`ml`/`u`), alertas visuales de margen sin cambiar precios automáticamente, registro de mermas y prioridades del Día 1. | [`docs/cuestionario_cliente.md`](docs/cuestionario_cliente.md)<br>[`docs/cuestionario_cliente_final.md`](docs/cuestionario_cliente_final.md) |
| **4. Voz directa del cliente (Audio → Alcance)** | Transcripción textual de los pedidos de Caro: solapas por receta con costo por porción, alertas de stock mínimo, vínculo directo entre compras y materia prima, y planificador de meta mensual (inspirado en su hoja `Resumen Meses`). | [`docs/anotaciones_cliente_MVP.md`](docs/anotaciones_cliente_MVP.md) |
| **5. Convergencia a MVP Lean (YAGNI)** | Recorte consciente de la especificación amplia de negocio hacia un circuito operativo de 4 pasos de alto impacto y mínima fricción diaria. | [`docs/especificacion_negocio.md`](docs/especificacion_negocio.md)<br>[`docs/especificacion_MVP.md`](docs/especificacion_MVP.md) |

### Decisiones clave que surgieron del descubrimiento

- **Inventario en dos pasos (Alacena → Cocina → Freezer → Mostrador):** en comida congelada primero se cocina una tanda (descontando insumos crudos y sumando producto terminado al freezer) y luego se vende desde el stock del freezer.
- **Alertas de margen, nunca precios automáticos:** si sube la muzzarella o la carne, el sistema recalcula el costo en cascada y alerta si el margen cae por debajo del umbral saludable, pero **Caro siempre decide cuándo y cuánto ajustar el precio de venta**.
- **De la visión amplia al MVP Lean (y evolución real):** en la primera versión se postergaron el `% de merma por cocción`, la amortización formal de activos y la calculadora de catering para priorizar el flujo diario. Con el uso real, se incorporaron mejoras de alto valor cotidiano como la **calculadora de recetas por tanda** (`CalculadoraTandaReceta`), categorías abiertas, alta rápida de insumos dentro de la receta y costo fijo configurable por porción.

---

## Circuito operativo y módulos implementados

```mermaid
flowchart LR
    A["1. Compra / Gasto<br/>(Alacena o Operativo)"] -->|Actualiza stock y costo unitario| B["2. Insumos<br/>(Stock mínimo y trazabilidad)"]
    B -->|Prorrateo y costeo en cascada| C["3. Recetas<br/>(Por porción o por tanda)"]
    C -->|Descuenta insumos / Suma freezer| D["4. Producción / Cocina<br/>(Lotes + ajuste manual)"]
    D -->|Descuenta freezer| E["5. Ventas y Mostrador<br/>(Contado, Fiado, Regalo + WhatsApp)"]
    A --> F["6. Finanzas<br/>(Balance mensual, meta y ranking)"]
    E --> F
```

| Módulo | Capacidades principales |
| :--- | :--- |
| **Insumos** | Catálogo en unidades base (`g`, `ml`, `u`) con soporte de carga/conversión (`kg ↔ g`, `l ↔ ml`), alertas de reposición según stock mínimo, historial de compras vinculadas a gastos y edición segura. |
| **Recetas** | Ficha técnica con costo en cascada de ingredientes + costo fijo configurable por porción, semáforo de rentabilidad (`Saludable >= 30%`, `Advertencia < 30%`, `Pérdida <= 0%`), **calculadora por tanda** (directa o por rendimiento en piezas con precisión de 4 decimales), duplicación de recetas, categorías abiertas, unidades flexibles (`Porción`, `Docena`, `Media Docena`, `Kilo`, `Unidad`, `Bandeja`, `Caja`) y alta rápida de insumos sin salir del modal. |
| **Producción / Cocina** | Registro de lotes con proyección previa de ingredientes disponibles y descuento automático en alacena (con `consumos_snapshot` para editar o anular lotes devolviendo insumos exactos), además de ajuste manual de freezer (`Consumo personal`, `Regalo / Degustación`, `Merma / Rotura`, `Ajuste de inventario`). |
| **Ventas** | Registro ágil de ventas al mostrador con precio editable por ítem, estados `Pagado`, `Pendiente` (fiado en cuenta corriente) y `Regalo` (`$0`), cálculo de deuda total *"en la calle"*, cobranzas con amortización **FIFO estricta** por comprobante, edición/anulación de ventas y pagos, y enlace directo a WhatsApp del cliente. |
| **Gastos** | Libro diario clasificado (`Materia Prima`, `Packaging`, `Servicios / Operativo`, `Equipamiento`, `Otros`) con método de pago (`Efectivo` / `Transferencia`). Si el gasto corresponde a materia prima, actualiza stock y costo unitario de forma atómica. |
| **Finanzas** | Cierre por período mensual (`YYYY-MM` o histórico completo) en horario `America/Argentina/Buenos_Aires` (`UTC-3`), ganancia neta (`Ventas Cobradas - Gastos`), ticket promedio, desglose porcentual de egresos, ranking de productos más vendidos y **planificador de meta mensual editable** que estima la facturación diaria y mensual necesaria. |

---

## Identidad visual y diseño de marca (*Warm Tactile Minimalism*)

La estética de la aplicación parte del [`docs/manual_marca.md`](docs/manual_marca.md) y su bajada de interfaz en [`docs/especificacion_diseno_marca.md`](docs/especificacion_diseno_marca.md). Lejos de un panel corporativo frío, la interfaz busca reflejar el **obrador digital de Caro**: cálido, legible a distancia en la cocina y pensado para operar con una mano desde el celular.

<p align="center">
  <img src="public/personajes/personaje_principal.png" alt="Ilustración principal de Lo de Caro" width="180" />
</p>

### Paleta oficial y modo oscuro cálido

| Token | Color | Rol en la interfaz |
| :--- | :--- | :--- |
| **Beige Base** | `#F8F7E1` | Lienzo claro principal (evita el blanco clínico `#FFFFFF`). |
| **Madera de Canela** | `#A6613A` / `#D98E62` | Color estructural, encabezados, bordes cálidos e identidad artesanal. |
| **Mermelada de Tomate** | `#C13828` / `#F06454` | Llamados a la acción primarios (CTA) y estados activos. |
| **Hoja de Otoño** | `#E56B31` | Alertas de reposición y advertencias de margen. |
| **Crema de Lima** | `#C0D873` | Indicadores de stock óptimo, márgenes saludables y confirmaciones. |
| **Modo Oscuro Cálido** | `#181513` / `#24201D` | Superficies oscuras con subtono cálido sin parpadeo inicial (*no-FOUC*). |

### Principios de UX implementados

- **Tipografía:** `Rubik` para titulares, precios y KPIs de lectura rápida; `Montserrat` para formularios, tablas y carga operativa.
- **Anti-patrón cero "cards sobre cards":** listas limpias con divisores sutiles y jerarquía directa; recursos gráficos propios alojados en [`public/logos/`](public/logos/), [`public/backgrounds/`](public/backgrounds/) y [`public/personajes/`](public/personajes/).
- **5 estados interactivos obligatorios:** cada botón, input, selector o tarjeta interactiva implementa explícitamente `Default`, `Hover`, `Active`, `Focus (:focus-visible)` y `Disabled`.
- **Resiliencia móvil en cocina y mostrador:** selector buscable (`SelectorBuscable`) con *bottom-sheet* en mobile, barra de navegación inferior fija en pantallas chicas y persistencia automática de borradores en `localStorage` (`useBorradorFormulario`) para que cambiar de pestaña o responder un WhatsApp jamás borre un formulario a medio cargar.

---

## Arquitectura técnica y decisiones de ingeniería

### Stack tecnológico

| Capa | Tecnología | Por qué se eligió |
| :--- | :--- | :--- |
| **Frontend** | React 19 + TypeScript (`strict: true`) | Tipado estricto de todo el dominio en español sin `any`, fácil mantenimiento y componentes modulares. |
| **Estilos** | Tailwind CSS 3.4 (`darkMode: 'class'`) | Tokens de marca centralizados en [`tailwind.config.js`](tailwind.config.js) y diseño *mobile-first* sin CSS redundante. |
| **Bundler & PWA** | Vite 6 + `vite-plugin-pwa` | Compilación estática veloz e instalable en celular con actualización controlada por el usuario (`registerType: "prompt"`). |
| **Backend & DB** | Supabase (PostgreSQL + Auth + RLS + RPCs) | Infraestructura gestionada de bajo costo operativo con integridad transaccional real en base de datos. |
| **Hosting** | Cloudflare Pages | Distribución estática global en CDN para la PWA. |
| **Testing** | Vitest + Testing Library + `happy-dom` | Validación rápida de cálculos de costos, repositorios mockeados y flujos de modales/formularios. |

### Estructura implementada del proyecto

```text
├── docs/                       # Estudio de costos, entrevistas, specs de negocio/marca y bitácora
├── public/                     # Logos (.svg/.png), fondos por sección, íconos PWA e ilustraciones
├── specs/                      # Especificaciones SDD formales (001 a 006)
├── odd/tasks/                  # Seguimiento de iteraciones posteriores (rediseño, estabilidad, UI/UX)
├── supabase/migrations/        # 4 migraciones SQL versionadas (esquema, 14 RPCs atómicas, RLS, recetas)
├── tests/                      # 24 archivos de prueba (domain, infrastructure, presentation)
└── src/
    ├── App.tsx                 # Gatekeeper de autenticación: no monta datos sin sesión válida
    ├── domain/                 # Modelos, reglas puras (costos, producción, ventas, gastos, finanzas) y fechas UTC-3
    ├── infrastructure/         # Cliente Supabase fail-fast y 8 repositorios de acceso a datos/RPCs
    └── presentation/           # 8 hooks (auth, tema, borradores, módulos) y 25 componentes UI
```

### Decisiones técnicas destacadas

1. **Integridad atómica en PostgreSQL (`14` funciones RPC PL/pgSQL):** operaciones críticas como [`registrar_venta`](supabase/migrations/202612010002_rpc_operaciones_atomicas.sql#L9), [`editar_venta`](supabase/migrations/202612010002_rpc_operaciones_atomicas.sql#L272), [`cobrar_deuda_cliente`](supabase/migrations/202612010002_rpc_operaciones_atomicas.sql#L546), [`registrar_produccion`](supabase/migrations/202612010002_rpc_operaciones_atomicas.sql#L913), [`guardar_receta`](supabase/migrations/202612030001_recetas_categorias_y_unidades_flexibles.sql#L36) y [`registrar_gasto`](supabase/migrations/202612010002_rpc_operaciones_atomicas.sql#L1588) ejecutan validaciones, bloqueos `FOR UPDATE` y múltiples actualizaciones dentro de una única transacción (`SECURITY INVOKER`, `auth.uid() IS NOT NULL`), evitando stocks inconsistentes ante cortes de red.
2. **Endurecimiento de seguridad (RLS + Auth Gatekeeper):** la migración [`202612010003_endurecer_rls_y_permisos.sql`](supabase/migrations/202612010003_endurecer_rls_y_permisos.sql) revoca permisos a `PUBLIC` y `anon`, restringiendo el CRUD al rol `authenticated`. En el cliente, [`src/App.tsx`](src/App.tsx) bloquea el montaje de [`PanelPrincipal`](src/presentation/components/PanelPrincipal.tsx) hasta verificar sesión válida, y [`src/infrastructure/supabase/cliente.ts`](src/infrastructure/supabase/cliente.ts) falla explícitamente si faltan variables de entorno (cero secretos hardcodeados).
3. **PWA resiliente sin recargas destructivas:** en [`vite.config.ts`](vite.config.ts) se usa `registerType: "prompt"` junto con [`BannerActualizacionPwa`](src/presentation/components/BannerActualizacionPwa.tsx) (chequeo al volver a primer plano, foco o reconexión con enfriamiento de 30s) para que un deploy nuevo nunca reinicie una carga en curso.
4. **Fechas locales en `UTC-3`:** [`src/domain/utils/fechas.ts`](src/domain/utils/fechas.ts) formatea fechas en `America/Argentina/Buenos_Aires` para evitar el corrimiento de día después de las 21:00 hs al trabajar en UTC.
5. **Bitácora antirregresiones:** las trampas técnicas resueltas durante el desarrollo (amortización FIFO parcial, políticas RLS permisivas, pérdida de formularios al pasar a WhatsApp) están documentadas en [`docs/contexto/errores-conocidos.md`](docs/contexto/errores-conocidos.md).

---

## Puesta en marcha local

### 1. Requisitos previos
- **Node.js** (v20+ recomendado) y **npm**
- Un proyecto en **Supabase** (con un usuario creado en Supabase Auth para operar el panel)

### 2. Instalación y variables de entorno

```bash
git clone https://github.com/tomas-benavidez/lo-de-caro.git
cd lo-de-caro
npm install
cp .env.example .env
```

Completá `.env` con las credenciales de tu proyecto Supabase (el proyecto nunca incluye valores por defecto ni claves en el código fuente):

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key-aqui
```

### 3. Base de datos (Supabase)

Ejecutá las migraciones de [`supabase/migrations/`](supabase/migrations/) en orden cronológico desde el SQL Editor de Supabase o mediante Supabase CLI:

1. [`202612010001_evolucion_esquema_negocio.sql`](supabase/migrations/202612010001_evolucion_esquema_negocio.sql)
2. [`202612010002_rpc_operaciones_atomicas.sql`](supabase/migrations/202612010002_rpc_operaciones_atomicas.sql)
3. [`202612010003_endurecer_rls_y_permisos.sql`](supabase/migrations/202612010003_endurecer_rls_y_permisos.sql)
4. [`202612030001_recetas_categorias_y_unidades_flexibles.sql`](supabase/migrations/202612030001_recetas_categorias_y_unidades_flexibles.sql)

### 4. Comandos disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia el servidor de desarrollo Vite. |
| `npm run build` | Ejecuta el chequeo estricto de TypeScript (`tsc`) y genera el bundle de producción en `dist/`. |
| `npm run preview` | Sirve localmente la compilación de producción. |
| `npm test` | Ejecuta la suite de pruebas con Vitest (`tests/domain`, `tests/infrastructure`, `tests/presentation`). |
| `npm run test:watch` | Corre Vitest en modo observador durante el desarrollo. |

---

## Estado del proyecto y próximos pasos

- **Estado:** Aplicación funcional en uso real para la gestión diaria de *Lo de Caro*.
- **Próximamente en este README:** Incorporación de capturas de pantalla de demostración (con datos ficticios de muestra) para mostrar el flujo en desktop y mobile en modo claro y oscuro.

---

## Autor

**Tomás Benavidez**
