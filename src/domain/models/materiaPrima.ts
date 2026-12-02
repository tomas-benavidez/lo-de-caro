export type UnidadMedida = 'g' | 'ml' | 'u' | 'kg' | 'l';

export interface MateriaPrima {
  id: string;
  nombre: string;
  unidadMedida: UnidadMedida;
  costoUnitario: number; // Precio por gramo, mililitro, unidad, kilogramo o litro (g, ml, u, kg, l)
  stockActual: number;
  stockMinimo: number;
  fechaCreacion?: string;
  fechaActualizacion?: string;
}
