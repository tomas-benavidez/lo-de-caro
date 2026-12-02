-- ============================================================================
-- Migración 03: Endurecimiento de RLS y Permisos (Cero acceso anon, solo authenticated)
-- Proyecto: Lo de Caro
-- ============================================================================

DO $$
DECLARE
  v_tabla TEXT;
  v_tablas TEXT[] := ARRAY[
    'materias_primas',
    'productos',
    'receta_ingredientes',
    'lotes_produccion',
    'clientes',
    'ventas',
    'venta_items',
    'gastos',
    'configuracion',
    'pagos_clientes'
  ];
BEGIN
  FOREACH v_tabla IN ARRAY v_tablas
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_tabla);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'Permitir todo en ' || v_tabla, v_tabla);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'acceso_autenticado_' || v_tabla, v_tabla);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon;', v_tabla);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', v_tabla);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);',
      'acceso_autenticado_' || v_tabla,
      v_tabla
    );
  END LOOP;
END $$;
