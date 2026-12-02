export interface Cliente {
  id: string;
  nombreApellido: string;
  telefono?: string | null;
  saldoPendiente: number;
  fechaCreacion?: string;
}

export interface NuevoClienteInput {
  nombreApellido: string;
  telefono?: string | null;
}

export interface PagoCliente {
  id: string;
  clienteId: string | null;
  nombreCliente?: string;
  fecha: string;
  monto: number;
  metodoPago: 'Efectivo' | 'Transferencia';
  observaciones?: string;
  fechaCreacion?: string;
}

export interface RegistroPagoClienteInput {
  clienteId: string;
  monto: number;
  metodoPago: 'Efectivo' | 'Transferencia';
  fecha?: string;
  observaciones?: string;
}

export interface EditarPagoClienteInput {
  fecha?: string;
  monto: number;
  metodoPago: 'Efectivo' | 'Transferencia';
  observaciones?: string;
}
