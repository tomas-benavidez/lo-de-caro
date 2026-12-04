-- ============================================================================
-- Migración 04: Categorías Abiertas y Unidades de Venta Flexibles en Recetas
-- (Aditiva, Idempotente, Zero-Data-Loss)
-- Proyecto: Lo de Caro
-- ============================================================================

-- 1. Eliminar dinámicamente cualquier CHECK existente sobre categoria o unidad_venta en public.productos
DO $$
DECLARE
  v_constraint RECORD;
BEGIN
  FOR v_constraint IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = 'public.productos'::regclass
      AND c.contype = 'c'
      AND (
        pg_get_constraintdef(c.oid) ~* '\mcategoria\M'
        OR pg_get_constraintdef(c.oid) ~* '\munidad_venta\M'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.productos DROP CONSTRAINT IF EXISTS %I;', v_constraint.conname);
  END LOOP;
END $$;

-- 2. Agregar restricciones CHECK nombradas y flexibles en public.productos
ALTER TABLE public.productos
  ADD CONSTRAINT productos_categoria_check
  CHECK (btrim(categoria) <> '' AND char_length(btrim(categoria)) <= 50);

ALTER TABLE public.productos
  ADD CONSTRAINT productos_unidad_venta_check
  CHECK (unidad_venta IN ('Porcion', 'Docena', 'Media Docena', 'Kilo', 'Unidad', 'Bandeja', 'Caja'));

-- 3. Actualizar RPC public.guardar_receta con categoría abierta normalizada y 7 unidades de venta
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
  v_categoria TEXT;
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

  v_categoria := LEFT(btrim(COALESCE(p_categoria, '')), 50);
  IF v_categoria = '' THEN
    RAISE EXCEPTION 'La categoría del producto es obligatoria.';
  END IF;

  IF p_unidad_venta IS NULL OR p_unidad_venta NOT IN ('Porcion', 'Docena', 'Media Docena', 'Kilo', 'Unidad', 'Bandeja', 'Caja') THEN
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
      v_categoria,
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
        categoria = v_categoria,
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

REVOKE ALL ON FUNCTION public.guardar_receta(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, BOOLEAN, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_receta(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, BOOLEAN, JSONB) TO authenticated;
