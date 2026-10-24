// Modelos de datos de Mis Compras. Los importes se guardan en céntimos (enteros) y las fechas
// como texto ISO «aaaa-mm-dd».

export type UnidadPeso = 'g' | 'kg';
export type UnidadVolumen = 'ml' | 'cl' | 'l';

export const UNIDADES_PESO: UnidadPeso[] = ['g', 'kg'];
export const UNIDADES_VOLUMEN: UnidadVolumen[] = ['ml', 'cl', 'l'];

/** Presentaciones propuestas para el campo «Unidad» (se puede escribir cualquier otra). */
export const PRESENTACIONES = [
  'unidad',
  'paquete',
  'caja',
  'bolsa',
  'bandeja',
  'botella',
  'lata',
  'bote',
  'brick',
  'tarro',
  'malla',
  'saco',
  'granel',
];

/** Un comercio (supermercado, mercado, tienda online…): agrupa los productos que se compran en él. */
export interface Comercio {
  id: string;
  nombre: string;
  direccion: string;
  notas: string;
  creadoEn: string;
}

/**
 * Ficha de un producto tal como se compra en un comercio. El mismo artículo en otro formato es
 * otra ficha: «Croquetas, 1 unidad, 0,20 €» y «Croquetas, 8 unidades, 1 €».
 */
export interface Producto {
  id: string;
  nombre: string;
  /** Comercio donde se compra (de momento, uno solo); null si aún no se ha indicado. */
  comercioId: string | null;
  /** Presentación: unidad, paquete, caja, botella… */
  unidad: string;
  /** Unidades que forman el producto (p. ej. 8 croquetas en el paquete). Entero ≥ 1. */
  cantidad: number;
  /** Precio del producto completo, en céntimos; null si no se conoce. */
  precio: number | null;
  /** Peso neto (null si no aplica), en `unidadPeso`. */
  peso: number | null;
  unidadPeso: UnidadPeso;
  /** Volumen (null si no aplica), en `unidadVolumen`. */
  volumen: number | null;
  unidadVolumen: UnidadVolumen;
  fechaIncorporacion: string;
  fechaCaducidad: string | null;
  notas: string;
  creadoEn: string;
}

/** Un producto dentro de una lista de la compra. */
export interface ElementoLista {
  id: string;
  productoId: string;
  /** Cuántos productos comprar (p. ej. 2 paquetes de 8 croquetas). Entero ≥ 1. */
  unidades: number;
  comprado: boolean;
}

export interface ListaCompra {
  id: string;
  nombre: string;
  /** Fecha prevista de la compra. */
  fecha: string;
  notas: string;
  /** Compra hecha: la lista queda en el historial. */
  cerrada: boolean;
  elementos: ElementoLista[];
  creadaEn: string;
}

export interface DatosCompras {
  version: 1;
  comercios: Comercio[];
  productos: Producto[];
  listas: ListaCompra[];
}

export type DatosComercio = Pick<Comercio, 'nombre' | 'direccion' | 'notas'>;
export type DatosProducto = Omit<Producto, 'id' | 'creadoEn'>;
export type DatosLista = Pick<ListaCompra, 'nombre' | 'fecha' | 'notas'>;
