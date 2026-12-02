-- ============================================================================
-- Migración 01: Evolución del Esquema de Negocio (Aditiva, Idempotente, Zero-Data-Loss)
-- Proyecto: Lo de Caro
-- ============================================================================

-- 1. Defaults de fecha local Argentina (America/Argentina/Buenos_Aires)
ALTER TABLE public.ventas
  ALTER COLUMN fecha SET DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;

ALTER TABLE public.lotes_produccion
  ALTER COLUMN fecha SET DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;

ALTER TABLE public.gastos
  ALTER COLUMN fecha SET DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;

-- 2. Ampliar precisión numérica sin pérdida a NUMERIC(12, 4) para soportar kg/l y gramos pequeños
ALTER TABLE public.materias_primas
  ALTER COLUMN stock_actual TYPE NUMERIC(12, 4) USING stock_actual::NUMERIC(12, 4),
  ALTER COLUMN stock_minimo TYPE NUMERIC(12, 4) USING stock_minimo::NUMERIC(12, 4);

ALTER TABLE public.productos
  ALTER COLUMN stock_actual TYPE NUMERIC(12, 4) USING stock_actual::NUMERIC(12, 4),
  ALTER COLUMN stock_minimo TYPE NUMERIC(12, 4) USING stock_minimo::NUMERIC(12, 4);

ALTER TABLE public.receta_ingredientes
  ALTER COLUMN cantidad TYPE NUMERIC(12, 4) USING cantidad::NUMERIC(12, 4);

ALTER TABLE public.lotes_produccion
  ALTER COLUMN cantidad_elaborada TYPE NUMERIC(12, 4) USING cantidad_elaborada::NUMERIC(12, 4);

ALTER TABLE public.venta_items
  ALTER COLUMN cantidad TYPE NUMERIC(12, 4) USING cantidad::NUMERIC(12, 4);

-- 3. Columnas aditivas en ventas + backfill de cuenta corriente
ALTER TABLE public.ventas
  ADD COLUMN IF NOT EXISTS metodo_pago VARCHAR(20) NOT NULL DEFAULT 'Efectivo',
  ADD COLUMN IF NOT EXISTS es_cuenta_corriente BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.ventas
  DROP CONSTRAINT IF EXISTS ventas_metodo_pago_check;

ALTER TABLE public.ventas
  ADD CONSTRAINT ventas_metodo_pago_check
  CHECK (metodo_pago IN ('Efectivo', 'Transferencia'));

UPDATE public.ventas
SET es_cuenta_corriente = TRUE
WHERE estado_pago = 'Pendiente'
  AND es_cuenta_corriente = FALSE;

-- 4. Nueva tabla public.pagos_clientes (libro mayor de cobranzas en fecha real)
CREATE TABLE IF NOT EXISTS public.pagos_clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID REFERENCES public.clientes(id) ON DELETE SET NULL,
  fecha DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date,
  monto NUMERIC(12, 2) NOT NULL CHECK (monto > 0),
  metodo_pago VARCHAR(20) NOT NULL DEFAULT 'Efectivo' CHECK (metodo_pago IN ('Efectivo', 'Transferencia')),
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Columnas estructuradas en gastos + backfill seguro desde etiquetas <!--meta:...-->
ALTER TABLE public.gastos
  ADD COLUMN IF NOT EXISTS metodo_pago VARCHAR(20) NOT NULL DEFAULT 'Efectivo',
  ADD COLUMN IF NOT EXISTS materia_prima_id UUID REFERENCES public.materias_primas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cantidad_comprada NUMERIC(12, 4),
  ADD COLUMN IF NOT EXISTS actualizar_costo_unitario BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS costo_unitario_previo NUMERIC(12, 4),
  ADD COLUMN IF NOT EXISTS costo_unitario_nuevo NUMERIC(12, 4);

ALTER TABLE public.gastos
  DROP CONSTRAINT IF EXISTS gastos_metodo_pago_check;

ALTER TABLE public.gastos
  ADD CONSTRAINT gastos_metodo_pago_check
  CHECK (metodo_pago IN ('Efectivo', 'Transferencia'));

ALTER TABLE public.gastos
  DROP CONSTRAINT IF EXISTS gastos_cantidad_comprada_check;

ALTER TABLE public.gastos
  ADD CONSTRAINT gastos_cantidad_comprada_check
  CHECK (cantidad_comprada IS NULL OR cantidad_comprada > 0);

DO $$
DECLARE
  v_row RECORD;
  v_json_text TEXT;
  v_meta JSONB;
  v_concepto_limpio TEXT;
  v_metodo VARCHAR(20);
  v_mp_uuid UUID;
  v_cantidad NUMERIC(12, 4);
  v_costo_nuevo NUMERIC(12, 4);
  v_costo_previo NUMERIC(12, 4);
  v_actualizar_costo BOOLEAN;
BEGIN
  FOR v_row IN
    SELECT id, concepto
    FROM public.gastos
    WHERE concepto ~ '<!--meta:.*-->'
    ORDER BY id
    FOR UPDATE
  LOOP
    v_json_text := substring(v_row.concepto FROM '<!--meta:(.*?)-->');
    v_concepto_limpio := COALESCE(
      NULLIF(btrim(regexp_replace(v_row.concepto, '\s*<!--meta:.*?-->\s*', ' ', 'g')), ''),
      'Gasto'
    );
    v_concepto_limpio := LEFT(v_concepto_limpio, 200);

    v_metodo := 'Efectivo';
    v_mp_uuid := NULL;
    v_cantidad := NULL;
    v_costo_nuevo := NULL;
    v_costo_previo := NULL;
    v_actualizar_costo := FALSE;

    IF v_json_text IS NOT NULL THEN
      BEGIN
        v_meta := v_json_text::jsonb;

        IF v_meta->>'m' = 'T' THEN
          v_metodo := 'Transferencia';
        END IF;

        IF (v_meta ? 'id') AND NULLIF(btrim(v_meta->>'id'), '') IS NOT NULL THEN
          BEGIN
            v_mp_uuid := (btrim(v_meta->>'id'))::uuid;
            IF NOT EXISTS (SELECT 1 FROM public.materias_primas mp WHERE mp.id = v_mp_uuid) THEN
              v_mp_uuid := NULL;
            END IF;
          EXCEPTION WHEN others THEN
            v_mp_uuid := NULL;
          END;
        END IF;

        IF (v_meta ? 'c') AND NULLIF(btrim(v_meta->>'c'), '') IS NOT NULL THEN
          IF (v_meta->>'c')::numeric > 0 THEN
            v_cantidad := ROUND((v_meta->>'c')::numeric, 4);
          END IF;
        END IF;

        IF (v_meta ? 'nc') AND NULLIF(btrim(v_meta->>'nc'), '') IS NOT NULL THEN
          v_costo_nuevo := ROUND((v_meta->>'nc')::numeric, 4);
          v_actualizar_costo := TRUE;
        END IF;

        IF (v_meta ? 'cp') AND NULLIF(btrim(v_meta->>'cp'), '') IS NOT NULL THEN
          v_costo_previo := ROUND((v_meta->>'cp')::numeric, 4);
        END IF;
      EXCEPTION WHEN others THEN
        -- Conservar valores por defecto y limpiar la etiqueta sin abortar la migración
        NULL;
      END;
    END IF;

    UPDATE public.gastos
    SET
      concepto = v_concepto_limpio,
      metodo_pago = v_metodo,
      materia_prima_id = v_mp_uuid,
      cantidad_comprada = v_cantidad,
      actualizar_costo_unitario = v_actualizar_costo,
      costo_unitario_previo = v_costo_previo,
      costo_unitario_nuevo = v_costo_nuevo
    WHERE id = v_row.id;
  END LOOP;
END $$;

-- 6. Snapshot de consumos en lotes_produccion
ALTER TABLE public.lotes_produccion
  ADD COLUMN IF NOT EXISTS consumos_snapshot JSONB;

-- 7. Nueva tabla public.configuracion + valores iniciales idempotentes
CREATE TABLE IF NOT EXISTS public.configuracion (
  clave TEXT PRIMARY KEY,
  valor JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.configuracion (clave, valor)
VALUES
  ('gasto_fijo_porcion', '0'::jsonb),
  ('meta_mensual_default', '300000'::jsonb),
  ('metas_mensuales', '{}'::jsonb)
ON CONFLICT (clave) DO NOTHING;

-- 8. Índices secundarios sobre FKs y columnas de fecha (12 índices)
CREATE INDEX IF NOT EXISTS idx_ventas_fecha ON public.ventas (fecha DESC);
CREATE INDEX IF NOT EXISTS idx_ventas_cliente_id ON public.ventas (cliente_id);
CREATE INDEX IF NOT EXISTS idx_ventas_estado_pago ON public.ventas (estado_pago);

CREATE INDEX IF NOT EXISTS idx_venta_items_venta_id ON public.venta_items (venta_id);
CREATE INDEX IF NOT EXISTS idx_venta_items_producto_id ON public.venta_items (producto_id);

CREATE INDEX IF NOT EXISTS idx_lotes_produccion_fecha ON public.lotes_produccion (fecha DESC);
CREATE INDEX IF NOT EXISTS idx_lotes_produccion_producto_id ON public.lotes_produccion (producto_id);

CREATE INDEX IF NOT EXISTS idx_gastos_fecha ON public.gastos (fecha DESC);
CREATE INDEX IF NOT EXISTS idx_gastos_materia_prima_id ON public.gastos (materia_prima_id);

CREATE INDEX IF NOT EXISTS idx_pagos_clientes_cliente_id ON public.pagos_clientes (cliente_id);
CREATE INDEX IF NOT EXISTS idx_pagos_clientes_fecha ON public.pagos_clientes (fecha DESC);

CREATE INDEX IF NOT EXISTS idx_receta_ingredientes_materia_prima_id ON public.receta_ingredientes (materia_prima_id);
