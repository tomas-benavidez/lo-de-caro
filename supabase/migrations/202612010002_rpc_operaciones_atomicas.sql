-- ============================================================================
-- Migración 02: 14 RPCs Atómicas PL/pgSQL (SECURITY INVOKER, Deadlock-Free)
-- Proyecto: Lo de Caro
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. registrar_venta
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_venta(
  p_fecha DATE,
  p_cliente_id UUID,
  p_estado_pago TEXT,
  p_metodo_pago TEXT,
  p_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_fecha DATE;
  v_metodo TEXT;
  v_venta_id UUID;
  v_total NUMERIC(12, 2);
  v_elem JSONB;
  v_prod_id UUID;
  v_cant NUMERIC;
  v_precio NUMERIC;
  v_prod_ids UUID[] := ARRAY[]::UUID[];
  v_locked_count INT := 0;
  v_distinct_count INT := 0;
  v_prod_row RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_estado_pago IS NULL OR p_estado_pago NOT IN ('Pagado', 'Pendiente', 'Regalo') THEN
    RAISE EXCEPTION 'Estado de pago inválido. Debe ser Pagado, Pendiente o Regalo.';
  END IF;

  v_metodo := COALESCE(NULLIF(btrim(p_metodo_pago), ''), 'Efectivo');
  IF v_metodo NOT IN ('Efectivo', 'Transferencia') THEN
    RAISE EXCEPTION 'Método de pago inválido. Debe ser Efectivo o Transferencia.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Debe incluir al menos un producto en la venta.';
  END IF;

  IF p_estado_pago = 'Pendiente' AND p_cliente_id IS NULL THEN
    RAISE EXCEPTION 'Una venta en cuenta corriente (Pendiente) requiere seleccionar un cliente.';
  END IF;

  -- Validar cada ítem antes de bloquear filas
  FOR v_elem IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    BEGIN
      v_prod_id := NULLIF(btrim(COALESCE(v_elem->>'producto_id', v_elem->>'productoId', '')), '')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Identificador de producto inválido en los ítems de la venta.';
    END;

    IF v_prod_id IS NULL THEN
      RAISE EXCEPTION 'Cada ítem debe tener un producto seleccionado.';
    END IF;

    BEGIN
      v_cant := ROUND((v_elem->>'cantidad')::numeric, 4);
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'La cantidad de cada ítem debe ser numérica y mayor a cero.';
    END;

    IF v_cant IS NULL OR v_cant <= 0 THEN
      RAISE EXCEPTION 'La cantidad de cada ítem debe ser mayor a cero.';
    END IF;

    IF (v_elem ? 'precio_unitario') AND NULLIF(btrim(v_elem->>'precio_unitario'), '') IS NOT NULL THEN
      BEGIN
        v_precio := ROUND((v_elem->>'precio_unitario')::numeric, 2);
      EXCEPTION WHEN others THEN
        RAISE EXCEPTION 'El precio unitario de cada ítem debe ser un número válido.';
      END;
      IF v_precio < 0 THEN
        RAISE EXCEPTION 'El precio unitario no puede ser negativo.';
      END IF;
    END IF;

    v_prod_ids := array_append(v_prod_ids, v_prod_id);
  END LOOP;

  SELECT COUNT(DISTINCT id) INTO v_distinct_count FROM unnest(v_prod_ids) AS id;

  -- Bloquear cliente si aplica
  IF p_cliente_id IS NOT NULL THEN
    PERFORM 1 FROM public.clientes WHERE id = p_cliente_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'El cliente seleccionado no existe.';
    END IF;
  END IF;

  -- Bloquear productos ordenados por id para evitar deadlocks
  FOR v_prod_row IN
    SELECT id FROM public.productos WHERE id = ANY(v_prod_ids) ORDER BY id FOR UPDATE
  LOOP
    v_locked_count := v_locked_count + 1;
  END LOOP;

  IF v_locked_count <> v_distinct_count THEN
    RAISE EXCEPTION 'Uno o más productos seleccionados no existen.';
  END IF;

  v_fecha := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date);

  -- Calcular total usando precios explícitos o fallback a precio_lista
  SELECT CASE
    WHEN p_estado_pago = 'Regalo' THEN 0::NUMERIC(12, 2)
    ELSE COALESCE(ROUND(SUM(ROUND(item.cantidad * item.precio_unit, 2)), 2), 0::NUMERIC(12, 2))
  END
  INTO v_total
  FROM (
    SELECT
      ROUND((e->>'cantidad')::numeric, 4) AS cantidad,
      COALESCE(
        ROUND(NULLIF(btrim(e->>'precio_unitario'), '')::numeric, 2),
        p.precio_lista
      ) AS precio_unit
    FROM jsonb_array_elements(p_items) AS e
    JOIN public.productos p
      ON p.id = COALESCE(e->>'producto_id', e->>'productoId')::uuid
  ) AS item;

  INSERT INTO public.ventas (
    fecha,
    cliente_id,
    total,
    estado_pago,
    metodo_pago,
    es_cuenta_corriente
  )
  VALUES (
    v_fecha,
    p_cliente_id,
    v_total,
    p_estado_pago,
    v_metodo,
    (p_estado_pago = 'Pendiente')
  )
  RETURNING id INTO v_venta_id;

  INSERT INTO public.venta_items (
    venta_id,
    producto_id,
    cantidad,
    precio_unitario,
    subtotal
  )
  SELECT
    v_venta_id,
    p.id,
    ROUND((e->>'cantidad')::numeric, 4),
    COALESCE(ROUND(NULLIF(btrim(e->>'precio_unitario'), '')::numeric, 2), p.precio_lista),
    ROUND(
      ROUND((e->>'cantidad')::numeric, 4) *
      COALESCE(ROUND(NULLIF(btrim(e->>'precio_unitario'), '')::numeric, 2), p.precio_lista),
      2
    )
  FROM jsonb_array_elements(p_items) AS e
  JOIN public.productos p
    ON p.id = COALESCE(e->>'producto_id', e->>'productoId')::uuid;

  -- Descontar stock agregado por producto en orden determinístico
  FOR v_prod_row IN
    SELECT
      COALESCE(e->>'producto_id', e->>'productoId')::uuid AS producto_id,
      ROUND(SUM(ROUND((e->>'cantidad')::numeric, 4)), 4) AS total_cantidad
    FROM jsonb_array_elements(p_items) AS e
    GROUP BY 1
    ORDER BY 1
  LOOP
    UPDATE public.productos
    SET stock_actual = ROUND(stock_actual - v_prod_row.total_cantidad, 4),
        updated_at = NOW()
    WHERE id = v_prod_row.producto_id;
  END LOOP;

  -- Incrementar saldo pendiente si es cuenta corriente
  IF p_estado_pago = 'Pendiente' AND p_cliente_id IS NOT NULL THEN
    UPDATE public.clientes
    SET saldo_pendiente = ROUND(saldo_pendiente + v_total, 2)
    WHERE id = p_cliente_id;
  END IF;

  RETURN v_venta_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. anular_venta
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.anular_venta(
  p_venta_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_venta RECORD;
  v_item RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_venta_id IS NULL THEN
    RAISE EXCEPTION 'Debe indicar la venta a anular.';
  END IF;

  SELECT * INTO v_venta
  FROM public.ventas
  WHERE id = p_venta_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La venta no existe o ya fue anulada.';
  END IF;

  IF v_venta.es_cuenta_corriente AND v_venta.estado_pago = 'Pagado' THEN
    RAISE EXCEPTION 'Esta venta ya fue saldada desde Cuenta Corriente. Anulá o editá el cobro primero.';
  END IF;

  -- Bloquear productos en orden determinístico y restituir stock
  PERFORM 1
  FROM public.productos
  WHERE id IN (SELECT DISTINCT producto_id FROM public.venta_items WHERE venta_id = p_venta_id)
  ORDER BY id
  FOR UPDATE;

  FOR v_item IN
    SELECT producto_id, ROUND(SUM(cantidad), 4) AS total_cantidad
    FROM public.venta_items
    WHERE venta_id = p_venta_id
    GROUP BY producto_id
    ORDER BY producto_id
  LOOP
    UPDATE public.productos
    SET stock_actual = ROUND(stock_actual + v_item.total_cantidad, 4),
        updated_at = NOW()
    WHERE id = v_item.producto_id;
  END LOOP;

  -- Revertir deuda si estaba Pendiente
  IF v_venta.estado_pago = 'Pendiente' AND v_venta.cliente_id IS NOT NULL THEN
    PERFORM 1 FROM public.clientes WHERE id = v_venta.cliente_id FOR UPDATE;
    IF FOUND THEN
      UPDATE public.clientes
      SET saldo_pendiente = GREATEST(0, ROUND(saldo_pendiente - v_venta.total, 2))
      WHERE id = v_venta.cliente_id;
    END IF;
  END IF;

  DELETE FROM public.ventas WHERE id = p_venta_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. editar_venta
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.editar_venta(
  p_venta_id UUID,
  p_fecha DATE,
  p_cliente_id UUID,
  p_estado_pago TEXT,
  p_metodo_pago TEXT,
  p_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_old RECORD;
  v_fecha DATE;
  v_metodo TEXT;
  v_elem JSONB;
  v_prod_id UUID;
  v_cant NUMERIC;
  v_precio NUMERIC;
  v_new_prod_ids UUID[] := ARRAY[]::UUID[];
  v_all_prod_ids UUID[] := ARRAY[]::UUID[];
  v_distinct_new_count INT := 0;
  v_locked_new_count INT := 0;
  v_new_total NUMERIC(12, 2);
  v_old_deuda NUMERIC(12, 2);
  v_new_deuda NUMERIC(12, 2);
  v_new_es_cc BOOLEAN;
  v_delta_row RECORD;
  v_cli_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_venta_id IS NULL THEN
    RAISE EXCEPTION 'Debe indicar la venta a editar.';
  END IF;

  IF p_estado_pago IS NULL OR p_estado_pago NOT IN ('Pagado', 'Pendiente', 'Regalo') THEN
    RAISE EXCEPTION 'Estado de pago inválido. Debe ser Pagado, Pendiente o Regalo.';
  END IF;

  v_metodo := COALESCE(NULLIF(btrim(p_metodo_pago), ''), 'Efectivo');
  IF v_metodo NOT IN ('Efectivo', 'Transferencia') THEN
    RAISE EXCEPTION 'Método de pago inválido. Debe ser Efectivo o Transferencia.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Debe incluir al menos un producto en la venta.';
  END IF;

  IF p_estado_pago = 'Pendiente' AND p_cliente_id IS NULL THEN
    RAISE EXCEPTION 'Una venta en cuenta corriente (Pendiente) requiere seleccionar un cliente.';
  END IF;

  SELECT * INTO v_old
  FROM public.ventas
  WHERE id = p_venta_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La venta no existe o fue eliminada.';
  END IF;

  -- Validar nuevos ítems
  FOR v_elem IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    BEGIN
      v_prod_id := NULLIF(btrim(COALESCE(v_elem->>'producto_id', v_elem->>'productoId', '')), '')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Identificador de producto inválido en los ítems de la venta.';
    END;

    IF v_prod_id IS NULL THEN
      RAISE EXCEPTION 'Cada ítem debe tener un producto seleccionado.';
    END IF;

    BEGIN
      v_cant := ROUND((v_elem->>'cantidad')::numeric, 4);
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'La cantidad de cada ítem debe ser numérica y mayor a cero.';
    END;

    IF v_cant IS NULL OR v_cant <= 0 THEN
      RAISE EXCEPTION 'La cantidad de cada ítem debe ser mayor a cero.';
    END IF;

    IF (v_elem ? 'precio_unitario') AND NULLIF(btrim(v_elem->>'precio_unitario'), '') IS NOT NULL THEN
      BEGIN
        v_precio := ROUND((v_elem->>'precio_unitario')::numeric, 2);
      EXCEPTION WHEN others THEN
        RAISE EXCEPTION 'El precio unitario de cada ítem debe ser un número válido.';
      END;
      IF v_precio < 0 THEN
        RAISE EXCEPTION 'El precio unitario no puede ser negativo.';
      END IF;
    END IF;

    v_new_prod_ids := array_append(v_new_prod_ids, v_prod_id);
  END LOOP;

  SELECT COUNT(DISTINCT id) INTO v_distinct_new_count FROM unnest(v_new_prod_ids) AS id;

  -- Bloquear unión de productos viejos y nuevos ordenados por id
  SELECT ARRAY(
    SELECT DISTINCT pid
    FROM (
      SELECT producto_id AS pid FROM public.venta_items WHERE venta_id = p_venta_id
      UNION ALL
      SELECT unnest(v_new_prod_ids) AS pid
    ) u
    ORDER BY pid
  ) INTO v_all_prod_ids;

  PERFORM 1 FROM public.productos WHERE id = ANY(v_all_prod_ids) ORDER BY id FOR UPDATE;

  SELECT COUNT(*) INTO v_locked_new_count
  FROM public.productos
  WHERE id = ANY(v_new_prod_ids);

  IF v_locked_new_count <> v_distinct_new_count THEN
    RAISE EXCEPTION 'Uno o más productos seleccionados no existen.';
  END IF;

  -- Calcular nuevo total
  SELECT CASE
    WHEN p_estado_pago = 'Regalo' THEN 0::NUMERIC(12, 2)
    ELSE COALESCE(ROUND(SUM(ROUND(item.cantidad * item.precio_unit, 2)), 2), 0::NUMERIC(12, 2))
  END
  INTO v_new_total
  FROM (
    SELECT
      ROUND((e->>'cantidad')::numeric, 4) AS cantidad,
      COALESCE(
        ROUND(NULLIF(btrim(e->>'precio_unitario'), '')::numeric, 2),
        p.precio_lista
      ) AS precio_unit
    FROM jsonb_array_elements(p_items) AS e
    JOIN public.productos p
      ON p.id = COALESCE(e->>'producto_id', e->>'productoId')::uuid
  ) AS item;

  -- Proteger ventas ya saldadas desde Cuenta Corriente contra cambios de monto/estado/cliente
  IF v_old.es_cuenta_corriente AND v_old.estado_pago = 'Pagado' THEN
    IF v_new_total <> v_old.total
       OR p_estado_pago <> v_old.estado_pago
       OR p_cliente_id IS DISTINCT FROM v_old.cliente_id THEN
      RAISE EXCEPTION 'Esta venta ya fue saldada desde Cuenta Corriente. Anulá o editá el cobro primero.';
    END IF;
  END IF;

  -- Bloquear clientes involucrados en orden determinístico
  FOR v_cli_id IN
    SELECT DISTINCT cid
    FROM (
      SELECT v_old.cliente_id AS cid
      UNION ALL
      SELECT p_cliente_id AS cid
    ) c
    WHERE cid IS NOT NULL
    ORDER BY cid
  LOOP
    PERFORM 1 FROM public.clientes WHERE id = v_cli_id FOR UPDATE;
    IF NOT FOUND AND v_cli_id = p_cliente_id THEN
      RAISE EXCEPTION 'El cliente seleccionado no existe.';
    END IF;
  END LOOP;

  -- Aplicar delta neto de stock (old_qty - new_qty) por producto
  FOR v_delta_row IN
    WITH old_qty AS (
      SELECT producto_id, SUM(cantidad) AS qty
      FROM public.venta_items
      WHERE venta_id = p_venta_id
      GROUP BY producto_id
    ),
    new_qty AS (
      SELECT
        COALESCE(e->>'producto_id', e->>'productoId')::uuid AS producto_id,
        SUM(ROUND((e->>'cantidad')::numeric, 4)) AS qty
      FROM jsonb_array_elements(p_items) AS e
      GROUP BY 1
    ),
    combined AS (
      SELECT
        COALESCE(o.producto_id, n.producto_id) AS producto_id,
        ROUND(COALESCE(o.qty, 0) - COALESCE(n.qty, 0), 4) AS delta
      FROM old_qty o
      FULL OUTER JOIN new_qty n ON n.producto_id = o.producto_id
    )
    SELECT producto_id, delta
    FROM combined
    WHERE delta <> 0
    ORDER BY producto_id
  LOOP
    UPDATE public.productos
    SET stock_actual = ROUND(stock_actual + v_delta_row.delta, 4),
        updated_at = NOW()
    WHERE id = v_delta_row.producto_id;
  END LOOP;

  -- Reconciliar saldo_pendiente en las 9 transiciones y cambios de cliente
  v_old_deuda := CASE WHEN v_old.estado_pago = 'Pendiente' AND v_old.cliente_id IS NOT NULL THEN v_old.total ELSE 0 END;
  v_new_deuda := CASE WHEN p_estado_pago = 'Pendiente' AND p_cliente_id IS NOT NULL THEN v_new_total ELSE 0 END;

  IF v_old.cliente_id IS NOT DISTINCT FROM p_cliente_id THEN
    IF p_cliente_id IS NOT NULL AND v_new_deuda <> v_old_deuda THEN
      UPDATE public.clientes
      SET saldo_pendiente = GREATEST(0, ROUND(saldo_pendiente + (v_new_deuda - v_old_deuda), 2))
      WHERE id = p_cliente_id;
    END IF;
  ELSE
    IF v_old.cliente_id IS NOT NULL AND v_old_deuda > 0 THEN
      UPDATE public.clientes
      SET saldo_pendiente = GREATEST(0, ROUND(saldo_pendiente - v_old_deuda, 2))
      WHERE id = v_old.cliente_id;
    END IF;
    IF p_cliente_id IS NOT NULL AND v_new_deuda > 0 THEN
      UPDATE public.clientes
      SET saldo_pendiente = ROUND(saldo_pendiente + v_new_deuda, 2)
      WHERE id = p_cliente_id;
    END IF;
  END IF;

  v_new_es_cc := CASE
    WHEN p_estado_pago = 'Pendiente' THEN TRUE
    WHEN v_old.es_cuenta_corriente AND v_old.estado_pago = 'Pagado' THEN TRUE
    ELSE FALSE
  END;

  v_fecha := COALESCE(p_fecha, v_old.fecha);

  -- Reemplazar ítems y actualizar cabecera de venta
  DELETE FROM public.venta_items WHERE venta_id = p_venta_id;

  INSERT INTO public.venta_items (
    venta_id,
    producto_id,
    cantidad,
    precio_unitario,
    subtotal
  )
  SELECT
    p_venta_id,
    p.id,
    ROUND((e->>'cantidad')::numeric, 4),
    COALESCE(ROUND(NULLIF(btrim(e->>'precio_unitario'), '')::numeric, 2), p.precio_lista),
    ROUND(
      ROUND((e->>'cantidad')::numeric, 4) *
      COALESCE(ROUND(NULLIF(btrim(e->>'precio_unitario'), '')::numeric, 2), p.precio_lista),
      2
    )
  FROM jsonb_array_elements(p_items) AS e
  JOIN public.productos p
    ON p.id = COALESCE(e->>'producto_id', e->>'productoId')::uuid;

  UPDATE public.ventas
  SET fecha = v_fecha,
      cliente_id = p_cliente_id,
      total = v_new_total,
      estado_pago = p_estado_pago,
      metodo_pago = v_metodo,
      es_cuenta_corriente = v_new_es_cc
  WHERE id = p_venta_id;

  RETURN p_venta_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. cobrar_deuda_cliente
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cobrar_deuda_cliente(
  p_cliente_id UUID,
  p_monto NUMERIC,
  p_metodo_pago TEXT,
  p_fecha DATE DEFAULT NULL,
  p_observaciones TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_cliente RECORD;
  v_monto NUMERIC(12, 2);
  v_metodo TEXT;
  v_fecha DATE;
  v_obs TEXT;
  v_nuevo_saldo NUMERIC(12, 2);
  v_pago_id UUID;
  v_total_pendientes NUMERIC(12, 2);
  v_remanente NUMERIC(12, 2);
  v_venta RECORD;
  v_saldadas_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_cliente_id IS NULL THEN
    RAISE EXCEPTION 'Debe seleccionar un cliente.';
  END IF;

  v_monto := ROUND(COALESCE(p_monto, 0), 2);
  IF v_monto <= 0 THEN
    RAISE EXCEPTION 'El monto a abonar debe ser mayor a cero.';
  END IF;

  v_metodo := COALESCE(NULLIF(btrim(p_metodo_pago), ''), 'Efectivo');
  IF v_metodo NOT IN ('Efectivo', 'Transferencia') THEN
    RAISE EXCEPTION 'Método de pago inválido. Debe ser Efectivo o Transferencia.';
  END IF;

  SELECT * INTO v_cliente
  FROM public.clientes
  WHERE id = p_cliente_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El cliente seleccionado no existe.';
  END IF;

  IF v_monto > v_cliente.saldo_pendiente THEN
    RAISE EXCEPTION 'El monto a cobrar ($%) supera la deuda pendiente del cliente ($%).', v_monto, v_cliente.saldo_pendiente;
  END IF;

  v_fecha := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date);
  v_obs := NULLIF(btrim(COALESCE(p_observaciones, '')), '');
  v_nuevo_saldo := GREATEST(0, ROUND(v_cliente.saldo_pendiente - v_monto, 2));

  INSERT INTO public.pagos_clientes (
    cliente_id,
    fecha,
    monto,
    metodo_pago,
    observaciones
  )
  VALUES (
    p_cliente_id,
    v_fecha,
    v_monto,
    v_metodo,
    v_obs
  )
  RETURNING id INTO v_pago_id;

  UPDATE public.clientes
  SET saldo_pendiente = v_nuevo_saldo
  WHERE id = p_cliente_id;

  -- Liquidación FIFO cronológica estricta
  SELECT COALESCE(SUM(total), 0) INTO v_total_pendientes
  FROM public.ventas
  WHERE cliente_id = p_cliente_id
    AND estado_pago = 'Pendiente';

  v_remanente := CASE
    WHEN v_nuevo_saldo = 0 THEN v_total_pendientes
    ELSE GREATEST(0, ROUND(v_total_pendientes - v_nuevo_saldo, 2))
  END;

  FOR v_venta IN
    SELECT id, total
    FROM public.ventas
    WHERE cliente_id = p_cliente_id
      AND estado_pago = 'Pendiente'
    ORDER BY fecha ASC, created_at ASC, id ASC
    FOR UPDATE
  LOOP
    EXIT WHEN v_remanente <= 0;
    IF v_remanente >= v_venta.total THEN
      UPDATE public.ventas
      SET estado_pago = 'Pagado',
          metodo_pago = v_metodo,
          es_cuenta_corriente = TRUE
      WHERE id = v_venta.id;

      v_remanente := ROUND(v_remanente - v_venta.total, 2);
      v_saldadas_ids := array_append(v_saldadas_ids, v_venta.id);
    ELSE
      -- Estricto FIFO: cortar al primer comprobante no cubierto totalmente
      EXIT;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'pago_id', v_pago_id,
    'saldo_pendiente', v_nuevo_saldo,
    'ventas_saldadas_ids', to_jsonb(v_saldadas_ids)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. editar_pago_cliente
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.editar_pago_cliente(
  p_pago_id UUID,
  p_fecha DATE,
  p_monto NUMERIC,
  p_metodo_pago TEXT,
  p_observaciones TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_pago RECORD;
  v_cliente RECORD;
  v_nuevo_monto NUMERIC(12, 2);
  v_metodo TEXT;
  v_fecha DATE;
  v_obs TEXT;
  v_delta_saldo NUMERIC(12, 2);
  v_nuevo_saldo NUMERIC(12, 2);
  v_total_pendientes NUMERIC(12, 2);
  v_remanente NUMERIC(12, 2);
  v_venta RECORD;
  v_saldadas_ids UUID[] := ARRAY[]::UUID[];
  v_reabiertas_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_pago_id IS NULL THEN
    RAISE EXCEPTION 'Debe indicar el cobro a editar.';
  END IF;

  v_nuevo_monto := ROUND(COALESCE(p_monto, 0), 2);
  IF v_nuevo_monto <= 0 THEN
    RAISE EXCEPTION 'El monto del cobro debe ser mayor a cero.';
  END IF;

  v_metodo := COALESCE(NULLIF(btrim(p_metodo_pago), ''), 'Efectivo');
  IF v_metodo NOT IN ('Efectivo', 'Transferencia') THEN
    RAISE EXCEPTION 'Método de pago inválido. Debe ser Efectivo o Transferencia.';
  END IF;

  SELECT * INTO v_pago
  FROM public.pagos_clientes
  WHERE id = p_pago_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El cobro no existe o fue eliminado.';
  END IF;

  IF v_pago.cliente_id IS NULL THEN
    RAISE EXCEPTION 'No se puede editar un cobro cuyo cliente ya fue eliminado.';
  END IF;

  SELECT * INTO v_cliente
  FROM public.clientes
  WHERE id = v_pago.cliente_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El cliente asociado al cobro ya no existe.';
  END IF;

  v_delta_saldo := ROUND(v_pago.monto - v_nuevo_monto, 2);
  IF v_cliente.saldo_pendiente + v_delta_saldo < 0 THEN
    RAISE EXCEPTION 'El nuevo monto ($%) supera la deuda total del cliente.', v_nuevo_monto;
  END IF;

  v_nuevo_saldo := GREATEST(0, ROUND(v_cliente.saldo_pendiente + v_delta_saldo, 2));
  v_fecha := COALESCE(p_fecha, v_pago.fecha);
  v_obs := NULLIF(btrim(COALESCE(p_observaciones, '')), '');

  UPDATE public.pagos_clientes
  SET fecha = v_fecha,
      monto = v_nuevo_monto,
      metodo_pago = v_metodo,
      observaciones = v_obs
  WHERE id = p_pago_id;

  UPDATE public.clientes
  SET saldo_pendiente = v_nuevo_saldo
  WHERE id = v_pago.cliente_id;

  -- Reconciliar ventas de cuenta corriente
  SELECT COALESCE(SUM(total), 0) INTO v_total_pendientes
  FROM public.ventas
  WHERE cliente_id = v_pago.cliente_id
    AND estado_pago = 'Pendiente';

  IF v_delta_saldo < 0 THEN
    -- El pago aumentó -> el saldo bajó: intentar saldar más ventas en orden FIFO
    v_remanente := CASE
      WHEN v_nuevo_saldo = 0 THEN v_total_pendientes
      ELSE GREATEST(0, ROUND(v_total_pendientes - v_nuevo_saldo, 2))
    END;

    FOR v_venta IN
      SELECT id, total
      FROM public.ventas
      WHERE cliente_id = v_pago.cliente_id
        AND estado_pago = 'Pendiente'
      ORDER BY fecha ASC, created_at ASC, id ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_remanente <= 0;
      IF v_remanente >= v_venta.total THEN
        UPDATE public.ventas
        SET estado_pago = 'Pagado',
            metodo_pago = v_metodo,
            es_cuenta_corriente = TRUE
        WHERE id = v_venta.id;

        v_remanente := ROUND(v_remanente - v_venta.total, 2);
        v_saldadas_ids := array_append(v_saldadas_ids, v_venta.id);
      ELSE
        EXIT;
      END IF;
    END LOOP;
  ELSIF v_delta_saldo > 0 THEN
    -- El pago se redujo -> el saldo subió: reabrir en orden LIFO inverso si faltan comprobantes pendientes
    FOR v_venta IN
      SELECT id, total
      FROM public.ventas
      WHERE cliente_id = v_pago.cliente_id
        AND es_cuenta_corriente = TRUE
        AND estado_pago = 'Pagado'
      ORDER BY fecha DESC, created_at DESC, id DESC
      FOR UPDATE
    LOOP
      EXIT WHEN v_total_pendientes >= v_nuevo_saldo;
      UPDATE public.ventas
      SET estado_pago = 'Pendiente'
      WHERE id = v_venta.id;

      v_total_pendientes := ROUND(v_total_pendientes + v_venta.total, 2);
      v_reabiertas_ids := array_append(v_reabiertas_ids, v_venta.id);
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'pago_id', p_pago_id,
    'cliente_id', v_pago.cliente_id,
    'saldo_pendiente', v_nuevo_saldo,
    'ventas_saldadas_ids', to_jsonb(v_saldadas_ids),
    'ventas_reabiertas_ids', to_jsonb(v_reabiertas_ids)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. eliminar_pago_cliente
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.eliminar_pago_cliente(
  p_pago_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_pago RECORD;
  v_cliente RECORD;
  v_nuevo_saldo NUMERIC(12, 2) := 0;
  v_total_pendientes NUMERIC(12, 2);
  v_venta RECORD;
  v_reabiertas_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_pago_id IS NULL THEN
    RAISE EXCEPTION 'Debe indicar el cobro a eliminar.';
  END IF;

  SELECT * INTO v_pago
  FROM public.pagos_clientes
  WHERE id = p_pago_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El cobro no existe o ya fue eliminado.';
  END IF;

  IF v_pago.cliente_id IS NOT NULL THEN
    SELECT * INTO v_cliente
    FROM public.clientes
    WHERE id = v_pago.cliente_id
    FOR UPDATE;

    IF FOUND THEN
      v_nuevo_saldo := ROUND(v_cliente.saldo_pendiente + v_pago.monto, 2);

      UPDATE public.clientes
      SET saldo_pendiente = v_nuevo_saldo
      WHERE id = v_pago.cliente_id;

      SELECT COALESCE(SUM(total), 0) INTO v_total_pendientes
      FROM public.ventas
      WHERE cliente_id = v_pago.cliente_id
        AND estado_pago = 'Pendiente';

      FOR v_venta IN
        SELECT id, total
        FROM public.ventas
        WHERE cliente_id = v_pago.cliente_id
          AND es_cuenta_corriente = TRUE
          AND estado_pago = 'Pagado'
        ORDER BY fecha DESC, created_at DESC, id DESC
        FOR UPDATE
      LOOP
        EXIT WHEN v_total_pendientes >= v_nuevo_saldo;
        UPDATE public.ventas
        SET estado_pago = 'Pendiente'
        WHERE id = v_venta.id;

        v_total_pendientes := ROUND(v_total_pendientes + v_venta.total, 2);
        v_reabiertas_ids := array_append(v_reabiertas_ids, v_venta.id);
      END LOOP;
    END IF;
  END IF;

  DELETE FROM public.pagos_clientes WHERE id = p_pago_id;

  RETURN jsonb_build_object(
    'pago_id', p_pago_id,
    'cliente_id', v_pago.cliente_id,
    'saldo_pendiente', v_nuevo_saldo,
    'ventas_reabiertas_ids', to_jsonb(v_reabiertas_ids)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. registrar_produccion
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_produccion(
  p_producto_id UUID,
  p_cantidad NUMERIC,
  p_fecha DATE DEFAULT NULL,
  p_observaciones TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_cantidad NUMERIC(12, 4);
  v_fecha DATE;
  v_obs TEXT;
  v_ing RECORD;
  v_consumo NUMERIC(12, 4);
  v_snapshot JSONB := '[]'::jsonb;
  v_lote_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_producto_id IS NULL THEN
    RAISE EXCEPTION 'Debe especificar un producto válido.';
  END IF;

  v_cantidad := ROUND(COALESCE(p_cantidad, 0), 4);
  IF v_cantidad <= 0 THEN
    RAISE EXCEPTION 'La cantidad elaborada debe ser mayor a cero.';
  END IF;

  PERFORM 1 FROM public.productos WHERE id = p_producto_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El producto seleccionado no existe.';
  END IF;

  -- Bloquear materias primas de la receta en orden determinístico
  PERFORM 1
  FROM public.materias_primas mp
  JOIN public.receta_ingredientes ri ON ri.materia_prima_id = mp.id
  WHERE ri.producto_id = p_producto_id
  ORDER BY mp.id
  FOR UPDATE;

  FOR v_ing IN
    SELECT ri.materia_prima_id, ROUND(ri.cantidad, 4) AS cantidad_por_unidad
    FROM public.receta_ingredientes ri
    WHERE ri.producto_id = p_producto_id
    ORDER BY ri.materia_prima_id
  LOOP
    v_consumo := ROUND(v_ing.cantidad_por_unidad * v_cantidad, 4);

    IF v_consumo > 0 THEN
      UPDATE public.materias_primas
      SET stock_actual = ROUND(stock_actual - v_consumo, 4),
          updated_at = NOW()
      WHERE id = v_ing.materia_prima_id;
    END IF;

    v_snapshot := v_snapshot || jsonb_build_array(
      jsonb_build_object(
        'materia_prima_id', v_ing.materia_prima_id,
        'cantidad_por_unidad', v_ing.cantidad_por_unidad,
        'cantidad_total', v_consumo
      )
    );
  END LOOP;

  UPDATE public.productos
  SET stock_actual = ROUND(stock_actual + v_cantidad, 4),
      updated_at = NOW()
  WHERE id = p_producto_id;

  v_fecha := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date);
  v_obs := NULLIF(btrim(COALESCE(p_observaciones, '')), '');

  INSERT INTO public.lotes_produccion (
    fecha,
    producto_id,
    cantidad_elaborada,
    observaciones,
    consumos_snapshot
  )
  VALUES (
    v_fecha,
    p_producto_id,
    v_cantidad,
    v_obs,
    v_snapshot
  )
  RETURNING id INTO v_lote_id;

  RETURN v_lote_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. eliminar_lote
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.eliminar_lote(
  p_lote_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_lote RECORD;
  v_prod RECORD;
  v_mp_ids UUID[];
  v_cons RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_lote_id IS NULL THEN
    RAISE EXCEPTION 'Debe indicar el lote de producción a anular.';
  END IF;

  SELECT * INTO v_lote
  FROM public.lotes_produccion
  WHERE id = p_lote_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El lote de producción no existe o ya fue eliminado.';
  END IF;

  SELECT * INTO v_prod
  FROM public.productos
  WHERE id = v_lote.producto_id
  FOR UPDATE;

  IF FOUND AND v_prod.stock_actual < v_lote.cantidad_elaborada THEN
    RAISE EXCEPTION 'No se puede anular el lote: el stock actual en freezer (%) es menor a la cantidad elaborada (%). Ya se registraron ventas o ajustes de este producto.',
      v_prod.stock_actual, v_lote.cantidad_elaborada;
  END IF;

  IF v_lote.consumos_snapshot IS NOT NULL AND jsonb_typeof(v_lote.consumos_snapshot) = 'array' THEN
    SELECT ARRAY(
      SELECT DISTINCT (e->>'materia_prima_id')::uuid
      FROM jsonb_array_elements(v_lote.consumos_snapshot) AS e
      WHERE (e->>'materia_prima_id') IS NOT NULL
      ORDER BY 1
    ) INTO v_mp_ids;

    IF v_mp_ids IS NOT NULL AND array_length(v_mp_ids, 1) > 0 THEN
      PERFORM 1 FROM public.materias_primas WHERE id = ANY(v_mp_ids) ORDER BY id FOR UPDATE;
    END IF;

    FOR v_cons IN
      SELECT
        (e->>'materia_prima_id')::uuid AS materia_prima_id,
        ROUND(SUM((e->>'cantidad_total')::numeric), 4) AS cantidad_total
      FROM jsonb_array_elements(v_lote.consumos_snapshot) AS e
      WHERE (e->>'materia_prima_id') IS NOT NULL
      GROUP BY 1
      ORDER BY 1
    LOOP
      IF v_cons.cantidad_total > 0 THEN
        UPDATE public.materias_primas
        SET stock_actual = ROUND(stock_actual + v_cons.cantidad_total, 4),
            updated_at = NOW()
        WHERE id = v_cons.materia_prima_id;
      END IF;
    END LOOP;
  ELSE
    -- Fallback para lotes históricos previos a consumos_snapshot
    PERFORM 1
    FROM public.materias_primas mp
    JOIN public.receta_ingredientes ri ON ri.materia_prima_id = mp.id
    WHERE ri.producto_id = v_lote.producto_id
    ORDER BY mp.id
    FOR UPDATE;

    FOR v_cons IN
      SELECT
        ri.materia_prima_id,
        ROUND(ri.cantidad * v_lote.cantidad_elaborada, 4) AS cantidad_total
      FROM public.receta_ingredientes ri
      WHERE ri.producto_id = v_lote.producto_id
      ORDER BY ri.materia_prima_id
    LOOP
      IF v_cons.cantidad_total > 0 THEN
        UPDATE public.materias_primas
        SET stock_actual = ROUND(stock_actual + v_cons.cantidad_total, 4),
            updated_at = NOW()
        WHERE id = v_cons.materia_prima_id;
      END IF;
    END LOOP;
  END IF;

  IF v_prod.id IS NOT NULL THEN
    UPDATE public.productos
    SET stock_actual = GREATEST(0, ROUND(stock_actual - v_lote.cantidad_elaborada, 4)),
        updated_at = NOW()
    WHERE id = v_lote.producto_id;
  END IF;

  DELETE FROM public.lotes_produccion WHERE id = p_lote_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. editar_lote
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.editar_lote(
  p_lote_id UUID,
  p_producto_id UUID,
  p_cantidad NUMERIC,
  p_fecha DATE,
  p_observaciones TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_lote RECORD;
  v_nueva_cantidad NUMERIC(12, 4);
  v_fecha DATE;
  v_obs TEXT;
  v_old_prod RECORD;
  v_new_prod RECORD;
  v_delta_prod NUMERIC(12, 4);
  v_mp_ids UUID[];
  v_delta_row RECORD;
  v_nuevo_snapshot JSONB := '[]'::jsonb;
  v_snap_row RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_lote_id IS NULL THEN
    RAISE EXCEPTION 'Debe indicar el lote de producción a editar.';
  END IF;

  IF p_producto_id IS NULL THEN
    RAISE EXCEPTION 'Debe especificar un producto válido.';
  END IF;

  v_nueva_cantidad := ROUND(COALESCE(p_cantidad, 0), 4);
  IF v_nueva_cantidad <= 0 THEN
    RAISE EXCEPTION 'La cantidad elaborada debe ser mayor a cero.';
  END IF;

  SELECT * INTO v_lote
  FROM public.lotes_produccion
  WHERE id = p_lote_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El lote de producción no existe o fue eliminado.';
  END IF;

  v_fecha := COALESCE(p_fecha, v_lote.fecha);
  v_obs := NULLIF(btrim(COALESCE(p_observaciones, '')), '');

  IF p_producto_id = v_lote.producto_id THEN
    -- Mismo producto: preservar cantidad_por_unidad original del snapshot (o receta si legacy)
    SELECT * INTO v_old_prod
    FROM public.productos
    WHERE id = v_lote.producto_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El producto del lote ya no existe.';
    END IF;

    v_delta_prod := ROUND(v_nueva_cantidad - v_lote.cantidad_elaborada, 4);
    IF v_old_prod.stock_actual + v_delta_prod < 0 THEN
      RAISE EXCEPTION 'No se puede reducir el lote: el stock actual en freezer (%) es menor al descuento requerido (%).',
        v_old_prod.stock_actual, ABS(v_delta_prod);
    END IF;

    IF v_lote.consumos_snapshot IS NOT NULL AND jsonb_typeof(v_lote.consumos_snapshot) = 'array' THEN
      SELECT ARRAY(
        SELECT DISTINCT (e->>'materia_prima_id')::uuid
        FROM jsonb_array_elements(v_lote.consumos_snapshot) AS e
        WHERE (e->>'materia_prima_id') IS NOT NULL
        ORDER BY 1
      ) INTO v_mp_ids;

      IF v_mp_ids IS NOT NULL AND array_length(v_mp_ids, 1) > 0 THEN
        PERFORM 1 FROM public.materias_primas WHERE id = ANY(v_mp_ids) ORDER BY id FOR UPDATE;
      END IF;

      FOR v_snap_row IN
        SELECT
          (e->>'materia_prima_id')::uuid AS materia_prima_id,
          COALESCE(
            NULLIF(btrim(e->>'cantidad_por_unidad'), '')::numeric,
            CASE WHEN v_lote.cantidad_elaborada > 0 THEN ROUND((e->>'cantidad_total')::numeric / v_lote.cantidad_elaborada, 4) ELSE 0 END
          ) AS por_unidad,
          ROUND(SUM((e->>'cantidad_total')::numeric), 4) AS old_total
        FROM jsonb_array_elements(v_lote.consumos_snapshot) AS e
        WHERE (e->>'materia_prima_id') IS NOT NULL
        GROUP BY 1, 2
        ORDER BY 1
      LOOP
        DECLARE
          v_new_total NUMERIC(12, 4);
          v_net_mp NUMERIC(12, 4);
        BEGIN
          v_new_total := ROUND(v_snap_row.por_unidad * v_nueva_cantidad, 4);
          v_net_mp := ROUND(v_snap_row.old_total - v_new_total, 4);

          IF v_net_mp <> 0 THEN
            UPDATE public.materias_primas
            SET stock_actual = ROUND(stock_actual + v_net_mp, 4),
                updated_at = NOW()
            WHERE id = v_snap_row.materia_prima_id;
          END IF;

          v_nuevo_snapshot := v_nuevo_snapshot || jsonb_build_array(
            jsonb_build_object(
              'materia_prima_id', v_snap_row.materia_prima_id,
              'cantidad_por_unidad', ROUND(v_snap_row.por_unidad, 4),
              'cantidad_total', v_new_total
            )
          );
        END;
      END LOOP;
    ELSE
      -- Lote legacy sin snapshot: usar receta actual como referencia
      PERFORM 1
      FROM public.materias_primas mp
      JOIN public.receta_ingredientes ri ON ri.materia_prima_id = mp.id
      WHERE ri.producto_id = v_lote.producto_id
      ORDER BY mp.id
      FOR UPDATE;

      FOR v_snap_row IN
        SELECT
          ri.materia_prima_id,
          ROUND(ri.cantidad, 4) AS por_unidad,
          ROUND(ri.cantidad * v_lote.cantidad_elaborada, 4) AS old_total
        FROM public.receta_ingredientes ri
        WHERE ri.producto_id = v_lote.producto_id
        ORDER BY ri.materia_prima_id
      LOOP
        DECLARE
          v_new_total NUMERIC(12, 4);
          v_net_mp NUMERIC(12, 4);
        BEGIN
          v_new_total := ROUND(v_snap_row.por_unidad * v_nueva_cantidad, 4);
          v_net_mp := ROUND(v_snap_row.old_total - v_new_total, 4);

          IF v_net_mp <> 0 THEN
            UPDATE public.materias_primas
            SET stock_actual = ROUND(stock_actual + v_net_mp, 4),
                updated_at = NOW()
            WHERE id = v_snap_row.materia_prima_id;
          END IF;

          v_nuevo_snapshot := v_nuevo_snapshot || jsonb_build_array(
            jsonb_build_object(
              'materia_prima_id', v_snap_row.materia_prima_id,
              'cantidad_por_unidad', v_snap_row.por_unidad,
              'cantidad_total', v_new_total
            )
          );
        END;
      END LOOP;
    END IF;

    UPDATE public.productos
    SET stock_actual = ROUND(stock_actual + v_delta_prod, 4),
        updated_at = NOW()
    WHERE id = v_lote.producto_id;
  ELSE
    -- Cambio de producto: bloquear ambos productos ordenados por id
    IF v_lote.producto_id < p_producto_id THEN
      SELECT * INTO v_old_prod FROM public.productos WHERE id = v_lote.producto_id FOR UPDATE;
      SELECT * INTO v_new_prod FROM public.productos WHERE id = p_producto_id FOR UPDATE;
    ELSE
      SELECT * INTO v_new_prod FROM public.productos WHERE id = p_producto_id FOR UPDATE;
      SELECT * INTO v_old_prod FROM public.productos WHERE id = v_lote.producto_id FOR UPDATE;
    END IF;

    IF v_new_prod.id IS NULL THEN
      RAISE EXCEPTION 'El nuevo producto seleccionado no existe.';
    END IF;

    IF v_old_prod.id IS NOT NULL AND v_old_prod.stock_actual < v_lote.cantidad_elaborada THEN
      RAISE EXCEPTION 'No se puede cambiar el producto del lote: el stock actual en freezer (%) es menor a la cantidad elaborada originalmente (%).',
        v_old_prod.stock_actual, v_lote.cantidad_elaborada;
    END IF;

    -- Bloquear todas las materias primas involucradas (snapshot anterior + receta nueva)
    SELECT ARRAY(
      SELECT DISTINCT mp_id
      FROM (
        SELECT (e->>'materia_prima_id')::uuid AS mp_id
        FROM jsonb_array_elements(COALESCE(v_lote.consumos_snapshot, '[]'::jsonb)) AS e
        WHERE v_lote.consumos_snapshot IS NOT NULL
          AND jsonb_typeof(v_lote.consumos_snapshot) = 'array'
          AND (e->>'materia_prima_id') IS NOT NULL
        UNION ALL
        SELECT ri.materia_prima_id AS mp_id
        FROM public.receta_ingredientes ri
        WHERE v_lote.consumos_snapshot IS NULL
          AND ri.producto_id = v_lote.producto_id
        UNION ALL
        SELECT ri.materia_prima_id AS mp_id
        FROM public.receta_ingredientes ri
        WHERE ri.producto_id = p_producto_id
      ) u
      ORDER BY mp_id
    ) INTO v_mp_ids;

    IF v_mp_ids IS NOT NULL AND array_length(v_mp_ids, 1) > 0 THEN
      PERFORM 1 FROM public.materias_primas WHERE id = ANY(v_mp_ids) ORDER BY id FOR UPDATE;
    END IF;

    -- Aplicar delta neto (old_total - new_total) por materia prima
    FOR v_delta_row IN
      WITH old_cons AS (
        SELECT
          (e->>'materia_prima_id')::uuid AS materia_prima_id,
          ROUND(SUM((e->>'cantidad_total')::numeric), 4) AS qty
        FROM jsonb_array_elements(COALESCE(v_lote.consumos_snapshot, '[]'::jsonb)) AS e
        WHERE v_lote.consumos_snapshot IS NOT NULL
          AND jsonb_typeof(v_lote.consumos_snapshot) = 'array'
          AND (e->>'materia_prima_id') IS NOT NULL
        GROUP BY 1
        UNION ALL
        SELECT
          ri.materia_prima_id,
          ROUND(ri.cantidad * v_lote.cantidad_elaborada, 4) AS qty
        FROM public.receta_ingredientes ri
        WHERE v_lote.consumos_snapshot IS NULL
          AND ri.producto_id = v_lote.producto_id
      ),
      new_cons AS (
        SELECT
          ri.materia_prima_id,
          ROUND(ri.cantidad * v_nueva_cantidad, 4) AS qty
        FROM public.receta_ingredientes ri
        WHERE ri.producto_id = p_producto_id
      ),
      combined AS (
        SELECT
          COALESCE(o.materia_prima_id, n.materia_prima_id) AS materia_prima_id,
          ROUND(COALESCE(o.qty, 0) - COALESCE(n.qty, 0), 4) AS delta
        FROM old_cons o
        FULL OUTER JOIN new_cons n ON n.materia_prima_id = o.materia_prima_id
      )
      SELECT materia_prima_id, ROUND(SUM(delta), 4) AS delta
      FROM combined
      GROUP BY materia_prima_id
      HAVING ROUND(SUM(delta), 4) <> 0
      ORDER BY materia_prima_id
    LOOP
      UPDATE public.materias_primas
      SET stock_actual = ROUND(stock_actual + v_delta_row.delta, 4),
          updated_at = NOW()
      WHERE id = v_delta_row.materia_prima_id;
    END LOOP;

    -- Construir nuevo snapshot desde receta del nuevo producto
    FOR v_snap_row IN
      SELECT
        ri.materia_prima_id,
        ROUND(ri.cantidad, 4) AS por_unidad,
        ROUND(ri.cantidad * v_nueva_cantidad, 4) AS total
      FROM public.receta_ingredientes ri
      WHERE ri.producto_id = p_producto_id
      ORDER BY ri.materia_prima_id
    LOOP
      v_nuevo_snapshot := v_nuevo_snapshot || jsonb_build_array(
        jsonb_build_object(
          'materia_prima_id', v_snap_row.materia_prima_id,
          'cantidad_por_unidad', v_snap_row.por_unidad,
          'cantidad_total', v_snap_row.total
        )
      );
    END LOOP;

    IF v_old_prod.id IS NOT NULL THEN
      UPDATE public.productos
      SET stock_actual = GREATEST(0, ROUND(stock_actual - v_lote.cantidad_elaborada, 4)),
          updated_at = NOW()
      WHERE id = v_lote.producto_id;
    END IF;

    UPDATE public.productos
    SET stock_actual = ROUND(stock_actual + v_nueva_cantidad, 4),
        updated_at = NOW()
    WHERE id = p_producto_id;
  END IF;

  UPDATE public.lotes_produccion
  SET producto_id = p_producto_id,
      cantidad_elaborada = v_nueva_cantidad,
      fecha = v_fecha,
      observaciones = v_obs,
      consumos_snapshot = v_nuevo_snapshot
  WHERE id = p_lote_id;

  RETURN p_lote_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. guardar_receta
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guardar_receta(
  p_producto_id UUID,
  p_nombre TEXT,
  p_categoria TEXT,
  p_unidad_venta TEXT,
  p_precio_lista NUMERIC,
  p_stock_minimo NUMERIC,
  p_stock_actual NUMERIC DEFAULT NULL,
  p_activo BOOLEAN DEFAULT TRUE,
  p_ingredientes JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_nombre TEXT;
  v_precio NUMERIC(12, 2);
  v_stock_min NUMERIC(12, 4);
  v_stock_act NUMERIC(12, 4);
  v_ingredientes JSONB;
  v_elem JSONB;
  v_mp_id UUID;
  v_cant NUMERIC;
  v_mp_ids UUID[] := ARRAY[]::UUID[];
  v_distinct_count INT := 0;
  v_existing_count INT := 0;
  v_prod_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  v_nombre := LEFT(btrim(COALESCE(p_nombre, '')), 100);
  IF v_nombre = '' THEN
    RAISE EXCEPTION 'El nombre del producto es obligatorio.';
  END IF;

  IF p_categoria IS NULL OR p_categoria NOT IN ('Pastas Rellenas', 'Pastas Lisas', 'Empanadas', 'Tartas', 'Salsas') THEN
    RAISE EXCEPTION 'Categoría de producto inválida.';
  END IF;

  IF p_unidad_venta IS NULL OR p_unidad_venta NOT IN ('Porcion', 'Docena', 'Kilo', 'Unidad') THEN
    RAISE EXCEPTION 'Unidad de venta inválida.';
  END IF;

  v_precio := ROUND(COALESCE(p_precio_lista, 0), 2);
  IF v_precio < 0 THEN
    RAISE EXCEPTION 'El precio de lista no puede ser negativo.';
  END IF;

  v_stock_min := ROUND(COALESCE(p_stock_minimo, 5), 4);
  IF v_stock_min < 0 THEN
    RAISE EXCEPTION 'El stock mínimo no puede ser negativo.';
  END IF;

  IF p_stock_actual IS NOT NULL THEN
    v_stock_act := ROUND(p_stock_actual, 4);
    IF v_stock_act < 0 THEN
      RAISE EXCEPTION 'El stock actual no puede ser negativo.';
    END IF;
  END IF;

  v_ingredientes := COALESCE(p_ingredientes, '[]'::jsonb);
  IF jsonb_typeof(v_ingredientes) <> 'array' THEN
    RAISE EXCEPTION 'El formato de ingredientes debe ser un arreglo JSON válido.';
  END IF;

  -- Validar ingredientes y recolectar materias primas
  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_ingredientes)
  LOOP
    BEGIN
      v_mp_id := NULLIF(btrim(COALESCE(v_elem->>'materia_prima_id', v_elem->>'materiaPrimaId', '')), '')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Identificador de materia prima inválido en la receta.';
    END;

    BEGIN
      v_cant := ROUND((v_elem->>'cantidad')::numeric, 4);
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'La cantidad de cada ingrediente debe ser numérica.';
    END;

    IF v_mp_id IS NOT NULL AND v_cant IS NOT NULL AND v_cant > 0 THEN
      v_mp_ids := array_append(v_mp_ids, v_mp_id);
    END IF;
  END LOOP;

  IF array_length(v_mp_ids, 1) > 0 THEN
    SELECT COUNT(DISTINCT id) INTO v_distinct_count FROM unnest(v_mp_ids) AS id;
    SELECT COUNT(*) INTO v_existing_count FROM public.materias_primas WHERE id = ANY(v_mp_ids);
    IF v_existing_count <> v_distinct_count THEN
      RAISE EXCEPTION 'Una o más materias primas de la receta no existen.';
    END IF;
  END IF;

  IF p_producto_id IS NULL THEN
    INSERT INTO public.productos (
      nombre,
      categoria,
      unidad_venta,
      precio_lista,
      stock_actual,
      stock_minimo,
      activo
    )
    VALUES (
      v_nombre,
      p_categoria,
      p_unidad_venta,
      v_precio,
      COALESCE(v_stock_act, 0),
      v_stock_min,
      COALESCE(p_activo, TRUE)
    )
    RETURNING id INTO v_prod_id;
  ELSE
    PERFORM 1 FROM public.productos WHERE id = p_producto_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'El producto a editar no existe.';
    END IF;

    -- Si p_stock_actual IS NULL, conserva el stock actual en freezer intacto
    UPDATE public.productos
    SET nombre = v_nombre,
        categoria = p_categoria,
        unidad_venta = p_unidad_venta,
        precio_lista = v_precio,
        stock_actual = COALESCE(v_stock_act, stock_actual),
        stock_minimo = v_stock_min,
        activo = COALESCE(p_activo, activo),
        updated_at = NOW()
    WHERE id = p_producto_id;

    DELETE FROM public.receta_ingredientes WHERE producto_id = p_producto_id;
    v_prod_id := p_producto_id;
  END IF;

  IF array_length(v_mp_ids, 1) > 0 THEN
    INSERT INTO public.receta_ingredientes (
      producto_id,
      materia_prima_id,
      cantidad
    )
    SELECT
      v_prod_id,
      COALESCE(e->>'materia_prima_id', e->>'materiaPrimaId')::uuid AS materia_prima_id,
      ROUND(SUM(ROUND((e->>'cantidad')::numeric, 4)), 4) AS cantidad
    FROM jsonb_array_elements(v_ingredientes) AS e
    WHERE NULLIF(btrim(COALESCE(e->>'materia_prima_id', e->>'materiaPrimaId', '')), '') IS NOT NULL
      AND ROUND((e->>'cantidad')::numeric, 4) > 0
    GROUP BY 2;
  END IF;

  RETURN v_prod_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. registrar_gasto
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_gasto(
  p_fecha DATE,
  p_concepto TEXT,
  p_categoria TEXT,
  p_monto NUMERIC,
  p_metodo_pago TEXT,
  p_materia_prima_id UUID DEFAULT NULL,
  p_cantidad_comprada NUMERIC DEFAULT NULL,
  p_actualizar_costo BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_concepto TEXT;
  v_monto NUMERIC(12, 2);
  v_metodo TEXT;
  v_fecha DATE;
  v_mp RECORD;
  v_cantidad NUMERIC(12, 4) := NULL;
  v_costo_previo NUMERIC(12, 4) := NULL;
  v_costo_nuevo NUMERIC(12, 4) := NULL;
  v_actualizar BOOLEAN := FALSE;
  v_gasto_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  v_concepto := LEFT(btrim(COALESCE(p_concepto, '')), 200);
  IF v_concepto = '' THEN
    RAISE EXCEPTION 'El concepto del gasto es obligatorio.';
  END IF;

  IF p_categoria IS NULL OR p_categoria NOT IN ('Materia Prima', 'Packaging', 'Servicios', 'Equipamiento', 'Otros') THEN
    RAISE EXCEPTION 'La categoría seleccionada no es válida.';
  END IF;

  v_monto := ROUND(COALESCE(p_monto, 0), 2);
  IF v_monto <= 0 THEN
    RAISE EXCEPTION 'El monto debe ser un número mayor a 0.';
  END IF;

  v_metodo := COALESCE(NULLIF(btrim(p_metodo_pago), ''), 'Efectivo');
  IF v_metodo NOT IN ('Efectivo', 'Transferencia') THEN
    RAISE EXCEPTION 'Método de pago inválido. Debe ser Efectivo o Transferencia.';
  END IF;

  v_fecha := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date);

  IF p_materia_prima_id IS NOT NULL THEN
    v_cantidad := ROUND(COALESCE(p_cantidad_comprada, 0), 4);
    IF v_cantidad <= 0 THEN
      RAISE EXCEPTION 'La cantidad comprada de materia prima debe ser mayor a 0.';
    END IF;

    SELECT * INTO v_mp
    FROM public.materias_primas
    WHERE id = p_materia_prima_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La materia prima seleccionada no existe.';
    END IF;

    v_costo_previo := ROUND(v_mp.costo_unitario, 4);
    v_costo_nuevo := ROUND(v_monto / v_cantidad, 4);
    v_actualizar := COALESCE(p_actualizar_costo, FALSE);

    UPDATE public.materias_primas
    SET stock_actual = ROUND(stock_actual + v_cantidad, 4),
        costo_unitario = CASE WHEN v_actualizar THEN v_costo_nuevo ELSE costo_unitario END,
        updated_at = NOW()
    WHERE id = p_materia_prima_id;
  END IF;

  INSERT INTO public.gastos (
    fecha,
    concepto,
    categoria,
    monto,
    metodo_pago,
    materia_prima_id,
    cantidad_comprada,
    actualizar_costo_unitario,
    costo_unitario_previo,
    costo_unitario_nuevo
  )
  VALUES (
    v_fecha,
    v_concepto,
    p_categoria,
    v_monto,
    v_metodo,
    p_materia_prima_id,
    v_cantidad,
    v_actualizar,
    v_costo_previo,
    v_costo_nuevo
  )
  RETURNING id INTO v_gasto_id;

  RETURN v_gasto_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. eliminar_gasto
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.eliminar_gasto(
  p_gasto_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_gasto RECORD;
  v_mp RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_gasto_id IS NULL THEN
    RAISE EXCEPTION 'Debe indicar el gasto a eliminar.';
  END IF;

  SELECT * INTO v_gasto
  FROM public.gastos
  WHERE id = p_gasto_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El gasto no existe o ya fue eliminado.';
  END IF;

  IF v_gasto.materia_prima_id IS NOT NULL THEN
    SELECT * INTO v_mp
    FROM public.materias_primas
    WHERE id = v_gasto.materia_prima_id
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.materias_primas
      SET stock_actual = GREATEST(0, ROUND(stock_actual - COALESCE(v_gasto.cantidad_comprada, 0), 4)),
          costo_unitario = CASE
            WHEN v_gasto.actualizar_costo_unitario
                 AND v_gasto.costo_unitario_previo IS NOT NULL
                 AND v_gasto.costo_unitario_nuevo IS NOT NULL
                 AND v_mp.costo_unitario = v_gasto.costo_unitario_nuevo
            THEN v_gasto.costo_unitario_previo
            ELSE costo_unitario
          END,
          updated_at = NOW()
      WHERE id = v_gasto.materia_prima_id;
    END IF;
  END IF;

  DELETE FROM public.gastos WHERE id = p_gasto_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 13. editar_gasto
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.editar_gasto(
  p_gasto_id UUID,
  p_fecha DATE,
  p_concepto TEXT,
  p_categoria TEXT,
  p_monto NUMERIC,
  p_metodo_pago TEXT,
  p_materia_prima_id UUID DEFAULT NULL,
  p_cantidad_comprada NUMERIC DEFAULT NULL,
  p_actualizar_costo BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_old RECORD;
  v_concepto TEXT;
  v_monto NUMERIC(12, 2);
  v_metodo TEXT;
  v_fecha DATE;
  v_cantidad_new NUMERIC(12, 4) := NULL;
  v_actualizar_new BOOLEAN := FALSE;
  v_costo_nuevo_new NUMERIC(12, 4) := NULL;
  v_costo_previo_new NUMERIC(12, 4) := NULL;
  v_mp_id UUID;
  v_old_mp RECORD;
  v_new_mp RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_gasto_id IS NULL THEN
    RAISE EXCEPTION 'Debe indicar el gasto a editar.';
  END IF;

  v_concepto := LEFT(btrim(COALESCE(p_concepto, '')), 200);
  IF v_concepto = '' THEN
    RAISE EXCEPTION 'El concepto del gasto es obligatorio.';
  END IF;

  IF p_categoria IS NULL OR p_categoria NOT IN ('Materia Prima', 'Packaging', 'Servicios', 'Equipamiento', 'Otros') THEN
    RAISE EXCEPTION 'La categoría seleccionada no es válida.';
  END IF;

  v_monto := ROUND(COALESCE(p_monto, 0), 2);
  IF v_monto <= 0 THEN
    RAISE EXCEPTION 'El monto debe ser un número mayor a 0.';
  END IF;

  v_metodo := COALESCE(NULLIF(btrim(p_metodo_pago), ''), 'Efectivo');
  IF v_metodo NOT IN ('Efectivo', 'Transferencia') THEN
    RAISE EXCEPTION 'Método de pago inválido. Debe ser Efectivo o Transferencia.';
  END IF;

  IF p_materia_prima_id IS NOT NULL THEN
    v_cantidad_new := ROUND(COALESCE(p_cantidad_comprada, 0), 4);
    IF v_cantidad_new <= 0 THEN
      RAISE EXCEPTION 'La cantidad comprada de materia prima debe ser mayor a 0.';
    END IF;
    v_actualizar_new := COALESCE(p_actualizar_costo, FALSE);
    v_costo_nuevo_new := ROUND(v_monto / v_cantidad_new, 4);
  END IF;

  SELECT * INTO v_old
  FROM public.gastos
  WHERE id = p_gasto_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El gasto no existe o fue eliminado.';
  END IF;

  v_fecha := COALESCE(p_fecha, v_old.fecha);

  -- Bloquear materias primas involucradas en orden determinístico
  FOR v_mp_id IN
    SELECT DISTINCT mpid
    FROM (
      SELECT v_old.materia_prima_id AS mpid
      UNION ALL
      SELECT p_materia_prima_id AS mpid
    ) t
    WHERE mpid IS NOT NULL
    ORDER BY mpid
  LOOP
    PERFORM 1 FROM public.materias_primas WHERE id = v_mp_id FOR UPDATE;
    IF NOT FOUND AND v_mp_id = p_materia_prima_id THEN
      RAISE EXCEPTION 'La materia prima seleccionada no existe.';
    END IF;
  END LOOP;

  -- Transiciones de vinculación con materia prima
  IF v_old.materia_prima_id IS NOT NULL AND p_materia_prima_id = v_old.materia_prima_id THEN
    -- Caso 1: Misma materia prima (delta neto de stock y reconciliación inteligente de costo)
    SELECT * INTO v_old_mp FROM public.materias_primas WHERE id = v_old.materia_prima_id;

    IF FOUND THEN
      IF v_actualizar_new THEN
        IF v_old.actualizar_costo_unitario
           AND v_old.costo_unitario_previo IS NOT NULL
           AND v_old.costo_unitario_nuevo IS NOT NULL
           AND v_old_mp.costo_unitario = v_old.costo_unitario_nuevo THEN
          v_costo_previo_new := v_old.costo_unitario_previo;
        ELSE
          v_costo_previo_new := v_old_mp.costo_unitario;
        END IF;
      ELSE
        v_costo_previo_new := NULL;
      END IF;

      UPDATE public.materias_primas
      SET stock_actual = GREATEST(0, ROUND(stock_actual + (v_cantidad_new - COALESCE(v_old.cantidad_comprada, 0)), 4)),
          costo_unitario = CASE
            WHEN v_actualizar_new THEN v_costo_nuevo_new
            WHEN v_old.actualizar_costo_unitario
                 AND v_old.costo_unitario_previo IS NOT NULL
                 AND v_old.costo_unitario_nuevo IS NOT NULL
                 AND v_old_mp.costo_unitario = v_old.costo_unitario_nuevo
            THEN v_old.costo_unitario_previo
            ELSE costo_unitario
          END,
          updated_at = NOW()
      WHERE id = v_old.materia_prima_id;
    END IF;
  ELSE
    -- Caso 2 & 3: Si existía una MP previa distinta o se desvincula, revertir la previa
    IF v_old.materia_prima_id IS NOT NULL THEN
      SELECT * INTO v_old_mp FROM public.materias_primas WHERE id = v_old.materia_prima_id;
      IF FOUND THEN
        UPDATE public.materias_primas
        SET stock_actual = GREATEST(0, ROUND(stock_actual - COALESCE(v_old.cantidad_comprada, 0), 4)),
            costo_unitario = CASE
              WHEN v_old.actualizar_costo_unitario
                   AND v_old.costo_unitario_previo IS NOT NULL
                   AND v_old.costo_unitario_nuevo IS NOT NULL
                   AND v_old_mp.costo_unitario = v_old.costo_unitario_nuevo
              THEN v_old.costo_unitario_previo
              ELSE costo_unitario
            END,
            updated_at = NOW()
        WHERE id = v_old.materia_prima_id;
      END IF;
    END IF;

    -- Si hay nueva MP vinculada (sin MP previa o MP B distinta), aplicar ingreso y costo
    IF p_materia_prima_id IS NOT NULL THEN
      SELECT * INTO v_new_mp FROM public.materias_primas WHERE id = p_materia_prima_id;
      v_costo_previo_new := ROUND(v_new_mp.costo_unitario, 4);

      UPDATE public.materias_primas
      SET stock_actual = ROUND(stock_actual + v_cantidad_new, 4),
          costo_unitario = CASE WHEN v_actualizar_new THEN v_costo_nuevo_new ELSE costo_unitario END,
          updated_at = NOW()
      WHERE id = p_materia_prima_id;
    END IF;
  END IF;

  UPDATE public.gastos
  SET fecha = v_fecha,
      concepto = v_concepto,
      categoria = p_categoria,
      monto = v_monto,
      metodo_pago = v_metodo,
      materia_prima_id = p_materia_prima_id,
      cantidad_comprada = v_cantidad_new,
      actualizar_costo_unitario = v_actualizar_new,
      costo_unitario_previo = v_costo_previo_new,
      costo_unitario_nuevo = v_costo_nuevo_new
  WHERE id = p_gasto_id;

  RETURN p_gasto_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 14. actualizar_materia_prima
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.actualizar_materia_prima(
  p_materia_prima_id UUID,
  p_nombre TEXT,
  p_unidad_medida TEXT,
  p_costo_unitario NUMERIC,
  p_stock_actual NUMERIC,
  p_stock_minimo NUMERIC
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_mp RECORD;
  v_nombre TEXT;
  v_costo NUMERIC(12, 4);
  v_stock_act NUMERIC(12, 4);
  v_stock_min NUMERIC(12, 4);
  v_factor NUMERIC;
  v_en_recetas BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesión no autenticada.';
  END IF;

  IF p_materia_prima_id IS NULL THEN
    RAISE EXCEPTION 'Debe especificar la materia prima a actualizar.';
  END IF;

  v_nombre := LEFT(btrim(COALESCE(p_nombre, '')), 100);
  IF v_nombre = '' THEN
    RAISE EXCEPTION 'El nombre de la materia prima es obligatorio.';
  END IF;

  IF p_unidad_medida IS NULL OR p_unidad_medida NOT IN ('g', 'ml', 'u', 'kg', 'l') THEN
    RAISE EXCEPTION 'Unidad de medida inválida. Debe ser g, ml, u, kg o l.';
  END IF;

  v_costo := ROUND(COALESCE(p_costo_unitario, 0), 4);
  v_stock_act := ROUND(COALESCE(p_stock_actual, 0), 4);
  v_stock_min := ROUND(COALESCE(p_stock_minimo, 0), 4);

  IF v_costo < 0 OR v_stock_act < 0 OR v_stock_min < 0 THEN
    RAISE EXCEPTION 'El costo y los niveles de stock no pueden ser negativos.';
  END IF;

  SELECT * INTO v_mp
  FROM public.materias_primas
  WHERE id = p_materia_prima_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La materia prima no existe.';
  END IF;

  IF p_unidad_medida <> v_mp.unidad_medida THEN
    v_factor := CASE
      WHEN v_mp.unidad_medida = 'kg' AND p_unidad_medida = 'g' THEN 1000.0
      WHEN v_mp.unidad_medida = 'g'  AND p_unidad_medida = 'kg' THEN 0.001
      WHEN v_mp.unidad_medida = 'l'  AND p_unidad_medida = 'ml' THEN 1000.0
      WHEN v_mp.unidad_medida = 'ml' AND p_unidad_medida = 'l' THEN 0.001
      ELSE NULL
    END;

    SELECT EXISTS (
      SELECT 1 FROM public.receta_ingredientes WHERE materia_prima_id = p_materia_prima_id
    ) INTO v_en_recetas;

    IF v_factor IS NULL AND v_en_recetas THEN
      RAISE EXCEPTION 'No se puede cambiar la unidad de "%" a "%" porque esta materia prima se utiliza en una o más recetas y las unidades no son compatibles.',
        v_mp.unidad_medida, p_unidad_medida;
    END IF;

    IF v_factor IS NOT NULL AND v_en_recetas THEN
      PERFORM 1
      FROM public.receta_ingredientes
      WHERE materia_prima_id = p_materia_prima_id
      ORDER BY id
      FOR UPDATE;

      UPDATE public.receta_ingredientes
      SET cantidad = GREATEST(0.0001, ROUND(cantidad * v_factor, 4))
      WHERE materia_prima_id = p_materia_prima_id;
    END IF;
  END IF;

  UPDATE public.materias_primas
  SET nombre = v_nombre,
      unidad_medida = p_unidad_medida,
      costo_unitario = v_costo,
      stock_actual = v_stock_act,
      stock_minimo = v_stock_min,
      updated_at = NOW()
  WHERE id = p_materia_prima_id;

  RETURN p_materia_prima_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- Permisos explícitos de ejecución sobre las 14 RPCs
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.registrar_venta(DATE, UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_venta(DATE, UUID, TEXT, TEXT, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.anular_venta(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.anular_venta(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.editar_venta(UUID, DATE, UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.editar_venta(UUID, DATE, UUID, TEXT, TEXT, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.cobrar_deuda_cliente(UUID, NUMERIC, TEXT, DATE, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cobrar_deuda_cliente(UUID, NUMERIC, TEXT, DATE, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.editar_pago_cliente(UUID, DATE, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.editar_pago_cliente(UUID, DATE, NUMERIC, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.eliminar_pago_cliente(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eliminar_pago_cliente(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.registrar_produccion(UUID, NUMERIC, DATE, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_produccion(UUID, NUMERIC, DATE, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.eliminar_lote(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eliminar_lote(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.editar_lote(UUID, UUID, NUMERIC, DATE, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.editar_lote(UUID, UUID, NUMERIC, DATE, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.guardar_receta(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, BOOLEAN, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_receta(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, BOOLEAN, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.registrar_gasto(DATE, TEXT, TEXT, NUMERIC, TEXT, UUID, NUMERIC, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_gasto(DATE, TEXT, TEXT, NUMERIC, TEXT, UUID, NUMERIC, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.eliminar_gasto(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eliminar_gasto(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.editar_gasto(UUID, DATE, TEXT, TEXT, NUMERIC, TEXT, UUID, NUMERIC, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.editar_gasto(UUID, DATE, TEXT, TEXT, NUMERIC, TEXT, UUID, NUMERIC, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.actualizar_materia_prima(UUID, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.actualizar_materia_prima(UUID, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) TO authenticated;
