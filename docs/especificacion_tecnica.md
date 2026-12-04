# Especificación Técnica y Arquitectura - MVP "Lo de Caro"

Este documento establece la arquitectura técnica, el stack tecnológico, el modelo de datos en PostgreSQL y el esquema de despliegue para el MVP de **"Lo de Caro"**.

---

## 1. Stack Tecnológico

| Capa | Tecnología | Justificación y Rol |
| :--- | :--- | :--- |
| **Build Tool / Bundler** | **Vite** | Dev server ultra rápido con ESM nativo. Genera un bundle estático optimizado (`dist/`). |
| **Frontend UI** | **React 18/19 + TypeScript** | Interfaz declarativa, tipado estricto de entidades de dominio y componentes modulares. |
| **Estilos** | **Tailwind CSS** | Utility-first CSS, mobile-first responsivo y paleta de marca personalizada. |
| **PWA Engine** | **vite-plugin-pwa** | Permite instalar la web como app nativa en el celular (Service Workers + Web App Manifest). |
| **Hosting & Edge API** | **Cloudflare Pages + Functions** | CDN global sin servidores, costo $0 de por vida, 0ms de arranque en frío. La carpeta `/functions` expone la API backend. |
| **Base de Datos & Auth** | **Supabase (PostgreSQL)** | Base de datos relacional con integridad transaccional (ACID), migraciones SQL y autenticación. |
| **Testing de Dominio** | **Vitest** | Pruebas unitarias ultrarrápidas de la lógica de negocio y cálculos financieros. |

---

## 2. Mapa Arquitectónico (Separación de Capas)

```
[ Celular de Caro (PWA) ]
        │
        │ HTTP / JSON
        ▼
[ Cloudflare Pages (Frontend Estático) ]
        │
        │ Llamadas a /api/...
        ▼
[ Cloudflare Pages Functions (/functions) ]  ───► Capa de Controladores / Backend
        │
        │ Conexión PostgreSQL / PostgREST (Service Role / JWT)
        ▼
[ Supabase (PostgreSQL) ]                   ───► Capa de Persistencia y Transacciones
```

---

## 3. Modelo de Base de Datos (Esquema SQL de Postgres)

> **Convenciones generales:** Todos los defaults de `fecha` utilizan fecha local de Argentina `(NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date`. Las cantidades físicas y stocks utilizan `NUMERIC(12, 4)` para soportar con exactitud `kg`/`l` y fracciones pequeñas; los importes monetarios y saldos utilizan `NUMERIC(12, 2)`.

### A. Tabla `materias_primas`
```sql
CREATE TABLE materias_primas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(100) NOT NULL,
    unidad_medida VARCHAR(10) NOT NULL CHECK (unidad_medida IN ('g', 'ml', 'u', 'kg', 'l')),
    costo_unitario NUMERIC(12, 4) NOT NULL DEFAULT 0, -- Costo por g, ml, u, kg o l
    stock_actual NUMERIC(12, 4) NOT NULL DEFAULT 0,
    stock_minimo NUMERIC(12, 4) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

### B. Tabla `productos`
```sql
CREATE TABLE productos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(100) NOT NULL,
    categoria VARCHAR(50) NOT NULL CONSTRAINT productos_categoria_check CHECK (btrim(categoria) <> '' AND char_length(btrim(categoria)) <= 50),
    unidad_venta VARCHAR(20) NOT NULL CONSTRAINT productos_unidad_venta_check CHECK (unidad_venta IN ('Porcion', 'Docena', 'Media Docena', 'Kilo', 'Unidad', 'Bandeja', 'Caja')),
    precio_lista NUMERIC(12, 2) NOT NULL DEFAULT 0,
    stock_actual NUMERIC(12, 4) NOT NULL DEFAULT 0, -- Unidades terminadas en freezer
    stock_minimo NUMERIC(12, 4) NOT NULL DEFAULT 5,
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

### C. Tabla `receta_ingredientes` (Relación Producto ↔ Materia Prima)
```sql
CREATE TABLE receta_ingredientes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    materia_prima_id UUID NOT NULL REFERENCES materias_primas(id) ON DELETE RESTRICT,
    cantidad NUMERIC(12, 4) NOT NULL, -- Cantidad requerida para 1 unidad de venta
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (producto_id, materia_prima_id)
);
```

### D. Tabla `lotes_produccion`
```sql
CREATE TABLE lotes_produccion (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fecha DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date,
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
    cantidad_elaborada NUMERIC(12, 4) NOT NULL,
    observaciones TEXT,
    consumos_snapshot JSONB, -- [{"materia_prima_id":"uuid","cantidad_por_unidad":0.25,"cantidad_total":2.5}]
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### E. Tabla `clientes`
```sql
CREATE TABLE clientes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre_apellido VARCHAR(150) NOT NULL,
    telefono VARCHAR(50),
    saldo_pendiente NUMERIC(12, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### F. Tablas `ventas`, `venta_items` y `pagos_clientes`
```sql
CREATE TABLE ventas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fecha DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date,
    cliente_id UUID REFERENCES clientes(id) ON DELETE SET NULL,
    total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    estado_pago VARCHAR(20) NOT NULL CHECK (estado_pago IN ('Pagado', 'Pendiente', 'Regalo')),
    metodo_pago VARCHAR(20) NOT NULL DEFAULT 'Efectivo' CHECK (metodo_pago IN ('Efectivo', 'Transferencia')),
    es_cuenta_corriente BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE venta_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venta_id UUID NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
    cantidad NUMERIC(12, 4) NOT NULL,
    precio_unitario NUMERIC(12, 2) NOT NULL,
    subtotal NUMERIC(12, 2) NOT NULL
);

CREATE TABLE pagos_clientes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cliente_id UUID REFERENCES clientes(id) ON DELETE SET NULL,
    fecha DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date,
    monto NUMERIC(12, 2) NOT NULL CHECK (monto > 0),
    metodo_pago VARCHAR(20) NOT NULL DEFAULT 'Efectivo' CHECK (metodo_pago IN ('Efectivo', 'Transferencia')),
    observaciones TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### G. Tabla `gastos`
```sql
CREATE TABLE gastos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fecha DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date,
    concepto VARCHAR(200) NOT NULL,
    categoria VARCHAR(50) NOT NULL CHECK (categoria IN ('Materia Prima', 'Packaging', 'Servicios', 'Equipamiento', 'Otros')),
    monto NUMERIC(12, 2) NOT NULL,
    metodo_pago VARCHAR(20) NOT NULL DEFAULT 'Efectivo' CHECK (metodo_pago IN ('Efectivo', 'Transferencia')),
    materia_prima_id UUID REFERENCES materias_primas(id) ON DELETE SET NULL,
    cantidad_comprada NUMERIC(12, 4) CHECK (cantidad_comprada IS NULL OR cantidad_comprada > 0),
    actualizar_costo_unitario BOOLEAN NOT NULL DEFAULT FALSE,
    costo_unitario_previo NUMERIC(12, 4),
    costo_unitario_nuevo NUMERIC(12, 4),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### H. Tabla `configuracion`
```sql
CREATE TABLE configuracion (
    clave TEXT PRIMARY KEY,
    valor JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Claves iniciales: 'gasto_fijo_porcion' (0), 'meta_mensual_default' (300000), 'metas_mensuales' ({})
```

### I. Índices Secundarios
Se mantienen 12 índices sobre claves foráneas y columnas `fecha` para consultas de tablero, cobranzas e inventario:
- `ventas(fecha DESC)`, `ventas(cliente_id)`, `ventas(estado_pago)`
- `venta_items(venta_id)`, `venta_items(producto_id)`
- `lotes_produccion(fecha DESC)`, `lotes_produccion(producto_id)`
- `gastos(fecha DESC)`, `gastos(materia_prima_id)`
- `pagos_clientes(cliente_id)`, `pagos_clientes(fecha DESC)`
- `receta_ingredientes(materia_prima_id)`

---

## 4. Transaccionalidad Crítica (Funciones PostgreSQL / RPC)

Para eliminar condiciones de carrera y rollbacks manuales en el cliente, todas las operaciones multi-tabla se ejecutan en PostgreSQL mediante 14 funciones atómicas (`LANGUAGE plpgsql SECURITY INVOKER SET search_path = public`), con verificación explícita de sesión (`auth.uid() IS NOT NULL`), bloqueo determinístico `ORDER BY id FOR UPDATE` y permisos `GRANT EXECUTE ... TO authenticated` (revocados para `PUBLIC` y `anon`):

1. **`registrar_venta(p_fecha, p_cliente_id, p_estado_pago, p_metodo_pago, p_items) -> UUID`**: Inserta `ventas` + `venta_items`, descuenta `productos.stock_actual` agrupado por producto e incrementa `clientes.saldo_pendiente` si `estado_pago = 'Pendiente'`.
2. **`anular_venta(p_venta_id) -> VOID`**: Restituye `productos.stock_actual`, revierte `clientes.saldo_pendiente` si estaba `Pendiente` y elimina la venta (bloqueando anulación directa si ya fue saldada desde Cuenta Corriente).
3. **`editar_venta(p_venta_id, p_fecha, p_cliente_id, p_estado_pago, p_metodo_pago, p_items) -> UUID`**: Aplica delta neto de stock por producto, reconcilia `saldo_pendiente` entre las 9 transiciones de estado y cambios de cliente, y reemplaza `venta_items`.
4. **`cobrar_deuda_cliente(p_cliente_id, p_monto, p_metodo_pago, p_fecha, p_observaciones) -> JSONB`**: Registra el abono en `pagos_clientes` en su fecha real, descuenta `clientes.saldo_pendiente` y liquida ventas pendientes en orden FIFO estricto.
5. **`editar_pago_cliente(p_pago_id, p_fecha, p_monto, p_metodo_pago, p_observaciones) -> JSONB`**: Ajusta el pago y reconcilia `saldo_pendiente` y estados de ventas de cuenta corriente (FIFO si sube el pago, LIFO inverso si baja).
6. **`eliminar_pago_cliente(p_pago_id) -> JSONB`**: Restaura el saldo adeudado del cliente, reabre ventas cubiertas en orden LIFO inverso si corresponde y elimina el pago.
7. **`registrar_produccion(p_producto_id, p_cantidad, p_fecha, p_observaciones) -> UUID`**: Descuenta materias primas según `receta_ingredientes`, guarda `consumos_snapshot` JSONB en `lotes_produccion` e incrementa `productos.stock_actual`.
8. **`eliminar_lote(p_lote_id) -> VOID`**: Valida que `productos.stock_actual >= cantidad_elaborada`, restituye materias primas desde `consumos_snapshot` (con fallback a `receta_ingredientes` para lotes históricos), descuenta freezer y elimina el lote.
9. **`editar_lote(p_lote_id, p_producto_id, p_cantidad, p_fecha, p_observaciones) -> UUID`**: Soporta ajuste de cantidad (preservando `cantidad_por_unidad` del snapshot) y cambio de producto con deltas netos atómicos de materias primas y freezer.
10. **`guardar_receta(p_producto_id, p_nombre, p_categoria, p_unidad_venta, p_precio_lista, p_stock_minimo, p_stock_actual, p_activo, p_ingredientes) -> UUID`**: Crea o actualiza `productos` (normalizando `categoria` abierta no vacía de hasta 50 caracteres y validando `unidad_venta` en `'Porcion'`, `'Docena'`, `'Media Docena'`, `'Kilo'`, `'Unidad'`, `'Bandeja'`, `'Caja'`) y reemplaza `receta_ingredientes` consolidando duplicados; cuando `p_stock_actual IS NULL` en edición, deja intacto el stock del freezer.
11. **`registrar_gasto(p_fecha, p_concepto, p_categoria, p_monto, p_metodo_pago, p_materia_prima_id, p_cantidad_comprada, p_actualizar_costo) -> UUID`**: Inserta el gasto estructurado y, si vincula materia prima, suma stock y actualiza costo unitario guardando `costo_unitario_previo` y `costo_unitario_nuevo`.
12. **`eliminar_gasto(p_gasto_id) -> VOID`**: Si el gasto estaba vinculado a materia prima, descuenta la cantidad comprada y revierte `costo_unitario` solo si el costo actual coincide con `costo_unitario_nuevo`.
13. **`editar_gasto(p_gasto_id, p_fecha, p_concepto, p_categoria, p_monto, p_metodo_pago, p_materia_prima_id, p_cantidad_comprada, p_actualizar_costo) -> UUID`**: Resuelve atómicamente las 4 transiciones de vinculación con materia prima (sin vínculo ↔ vinculado, misma MP con delta neto, o cambio de MP A a MP B).
14. **`actualizar_materia_prima(p_materia_prima_id, p_nombre, p_unidad_medida, p_costo_unitario, p_stock_actual, p_stock_minimo) -> UUID`**: Actualiza la materia prima y, ante cambios de unidad compatibles (`kg <-> g`, `l <-> ml`), escala atómicamente `receta_ingredientes.cantidad`; bloquea cambios incompatibles cuando el insumo está en recetas.

---

## 5. Estructura de Carpetas (Clean / Hexagonal Architecture)

El código fuente del frontend y de la lógica de negocio se organiza siguiendo la separación de capas de la Arquitectura Limpia, manteniendo el núcleo de negocio completamente desacoplado del framework:

```
lo-de-caro/
├── docs/                             # Especificaciones y base de conocimiento viva
│   ├── contexto/                     # Errores conocidos, convenciones y decisiones
│   ├── especificacion_MVP.md         # Alcance funcional cerrado
│   ├── especificacion_tecnica.md     # Blueprint técnico y esquema SQL
│   └── manual_marca.md               # Tokens de diseño y colores
├── functions/                        # Backend Serverless en Cloudflare Pages
│   └── api/                          # Endpoints REST (/api/produccion, /api/ventas, etc.)
├── public/                           # Assets estáticos, íconos y manifest PWA
├── src/
│   ├── domain/                       # NÚCLEO PURO: Sin dependencias de React ni Supabase
│   │   ├── models/                   # Interfaces y tipos (MateriaPrima, Producto, Receta, Venta)
│   │   ├── services/                 # Reglas de negocio puras (calculadorCostos, validadorStock)
│   │   └── repositories/             # Interfaces de repositorios (puertos de salida)
│   ├── application/                  # CASOS DE USO: Orquestan el flujo de datos
│   │   ├── useCases/                 # registrarLoteProduccion, registrarVenta, calcularMetaMensual
│   │   └── dtos/                     # Tipos de entrada y salida para la UI
│   ├── infrastructure/               # ADAPTADORES EXTERNOS: Supabase, LocalStorage, Fetch
│   │   ├── supabase/                 # Cliente de Supabase, queries y llamadas RPC
│   │   └── repositories/             # Implementaciones concretas de los puertos del dominio
│   ├── presentation/                 # UI REACT (Componentes y Páginas)
│   │   ├── components/               # Componentes atómicos (Botones, Inputs, Cards con 5 estados)
│   │   ├── hooks/                    # Custom hooks para desacoplar lógica de render
│   │   ├── pages/                    # Vistas principales (MateriasPrimas, Recetas, Produccion, Ventas, Balance)
│   │   └── styles/                   # Configuración y extensiones de Tailwind
│   ├── App.tsx                       # Enrutador y layout principal
│   └── main.tsx                      # Punto de entrada de Vite
├── tests/                            # Pruebas unitarias de dominio con Vitest
│   ├── domain/                       # Tests de fórmulas de costos, recetas y stock
│   └── application/                  # Tests de los casos de uso en aislamiento
├── index.html                        # HTML base mobile-first
├── tailwind.config.js                # Paleta Lo de Caro y tokens de marca
├── vite.config.ts                    # Configuración de Vite + PWA plugin
└── package.json                      # Scripts y dependencias oficiales
```

---

## 6. Convenciones de Clean Code y Nombres en Español

1. **Lenguaje Ubicuo (Español Estricto):**
   * Todo identificador del dominio debe escribirse en **Español** para reflejar la realidad del negocio gastronómico.
   * Modelos: `MateriaPrima`, `Producto`, `RecetaIngrediente`, `LoteProduccion`, `Venta`, `Cliente`, `Gasto`.
   * Variables y funciones: `costoUnitario`, `stockActual`, `precioLista`, `registrarProduccion()`, `calcularMargenPorcion()`.
   * Parámetros y DTOs: `datosNuevaVenta`, `itemsSeleccionados`, `metaMensualRetiro`.

2. **Clean Code & Tipado Estricto:**
   * Prohibido el uso de `any` en TypeScript.
   * Funciones cortas con **Responsabilidad Única (SRP)**: no mezclar cálculos matemáticos de recetas con lógica de renderizado en React.
   * Código autodocumentado: nombres claros y autoexplicativos que no requieran comentarios obvios.

3. **5 Estados en Todo Control Interactivo:**
   * Botones, inputs y tarjetas clicables deben implementar visual y funcionalmente: `Default`, `Hover`, `Active`, `Focus` (`:focus-visible` de alto contraste) y `Disabled`.

---

## 7. Trazabilidad y Documentación Continua

* **Reporte de Cierre por Tarea:** Al finalizar cualquier tarea atómica, `@implementer` debe documentar el **CÓMO, POR QUÉ y PARA QUÉ** de la implementación.
* **Bitácora Antirregresiones:** Todo error técnico no trivial se registra en `docs/contexto/errores-conocidos.md` indicando síntoma, causa raíz y regla preventiva.
* **Memoria Persistente con Engram:** Al cierre de cada hito verificado, se guarda el estado en Engram (`mem_save`) bajo el tópico `lo-de-caro` para asegurar continuidad entre sesiones.

---

## 8. Módulo de Autenticación y Seguridad (SPEC-006)

### 8.1 Modelo de Seguridad y Gating de Rutas
Para proteger las fórmulas de costeo, márgenes y balance comercial privado:
- **Autenticación con Supabase Auth:** Gestión de sesión segura basada en JWT y `refresh_token` almacenados en almacenamiento seguro del navegador.
- **Sin Registro Público:** Prohibido el autoservicio de sign-up en frontend. La cuenta de administración se provisiona de forma estricta y directa en Supabase Auth (`auth.users`).
- **Gating a Nivel Raíz (`App.tsx`):**
  - Mientras se verifica el token persistido (`cargandoSesion`), se renderiza un splash con la identidad visual.
  - Si no hay sesión válida, se renderiza exclusivamente `PantallaLogin`.
  - El componente `PanelPrincipal` (y por ende los hooks `useMateriasPrimas`, `useProductosRecetas`, `useProduccion`, `useVentasCobranzas`, `useGastos`) **no se monta en el árbol de componentes**, imposibilitando cualquier fuga de datos por inspección de red previa a la autenticación.
- **Cierre de Sesión:** Botón accesible en la cabecera superior que revoca la sesión activa (`signOut()`) y retorna inmediatamente al login.

### 8.2 Endurecimiento de Row Level Security (RLS) y Permisos en PostgreSQL
- **Cero acceso anónimo (`anon`):** Todas las tablas (`materias_primas`, `productos`, `receta_ingredientes`, `lotes_produccion`, `clientes`, `ventas`, `venta_items`, `gastos`, `configuracion`, `pagos_clientes`) tienen RLS habilitado, permisos `REVOKE ALL ... FROM PUBLIC, anon` y eliminadas las políticas permisivas `Permitir todo en <tabla>`.
- **Políticas estrictas para `authenticated`:** Cada tabla define la política `acceso_autenticado_<tabla>` (`FOR ALL TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL)`) junto con `GRANT SELECT, INSERT, UPDATE, DELETE ... TO authenticated`.
- **RPCs con `SECURITY INVOKER`:** Las 14 funciones atómicas verifican `auth.uid() IS NOT NULL`, respetan las políticas RLS del usuario autenticado y solo conceden `EXECUTE` al rol `authenticated`.


