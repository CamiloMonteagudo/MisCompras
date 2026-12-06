// Modelos de datos de Mis Compras. Los importes se guardan en céntimos (enteros) y las fechas
// como texto ISO «aaaa-mm-dd».

export type UnidadPeso = 'g' | 'kg';
export type UnidadVolumen = 'ml' | 'cl' | 'l';

export const UNIDADES_PESO: UnidadPeso[] = ['g', 'kg'];
export const UNIDADES_VOLUMEN: UnidadVolumen[] = ['ml', 'cl', 'l'];

/** Un comercio (supermercado, mercado, tienda online…): agrupa los productos que se compran en él. */
export interface Comercio {
  id: string;
  nombre: string;
  direccion: string;
  notas: string;
  creadoEn: string;
}

/** Subcategoría: pertenece a una sola categoría. */
export interface Subcategoria {
  id: string;
  nombre: string;
}

/** Categoría de productos (Carnes, Lácteos…), con sus subcategorías (Pollo, Cerdo…). */
export interface Categoria {
  id: string;
  nombre: string;
  subcategorias: Subcategoria[];
}

/**
 * Descuentos de un producto; se pueden combinar (los que no se usan, null):
 * - `porcentaje`: el precio baja ese porcentaje (20 → «Descuento del 20 %»).
 * - `segunda`: la segunda unidad cuesta ese porcentaje del precio (50 → «2ª unidad al 50 %»; 0 → 2×1).
 * - `lote`: se llevan `lleva` unidades por el precio de `paga` («3 por 2»).
 * Con `segunda` o `lote`, la cantidad del producto son las unidades que exige el descuento.
 */
export interface Descuentos {
  porcentaje: number | null;
  segunda: number | null;
  lote: { lleva: number; paga: number } | null;
}

/**
 * Ficha de un producto tal como se compra en un comercio. El mismo artículo en otro formato es
 * otra ficha: «Croquetas, 1 unidad, 0,20 €» y «Croquetas, 8 unidades, 1 €».
 */
export interface Producto {
  id: string;
  nombre: string;
  /** Comercio al que pertenece (uno solo): los productos se crean dentro de su comercio. */
  comercioId: string;
  /** Categoría (opcional). */
  categoriaId: string | null;
  /** Subcategoría (opcional; solo si hay categoría, y de esa categoría). */
  subcategoriaId: string | null;
  /**
   * Unidades que forman el producto (p. ej. 8 croquetas en el paquete). Entero ≥ 1, o null si no se indica.
   * Cantidad, peso y volumen son opcionales, pero hace falta al menos uno (para el precio de referencia).
   */
  cantidad: number | null;
  /**
   * Precio en céntimos (obligatorio): del producto completo o, con descuentos de «2ª unidad» o
   * «N por…», de una unidad.
   */
  precio: number;
  /**
   * Descuentos (opcionales): el precio con descuentos es el que se usa en listas y comparaciones, solo si
   * la compra cae entre `fechaIncorporacion` y `fechaCaducidad`.
   */
  descuentos: Descuentos | null;
  /** Peso neto (null si no aplica), en `unidadPeso`. */
  peso: number | null;
  unidadPeso: UnidadPeso;
  /** Volumen (null si no aplica), en `unidadVolumen`. */
  volumen: number | null;
  unidadVolumen: UnidadVolumen;
  /** Desde cuándo se aplican los descuentos (incluido); null: sin límite. */
  fechaIncorporacion: string | null;
  /** Hasta cuándo se aplican los descuentos (incluido); null: sin límite. */
  fechaCaducidad: string | null;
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
  categorias: Categoria[];
  productos: Producto[];
  listas: ListaCompra[];
}

export type DatosComercio = Pick<Comercio, 'nombre' | 'direccion' | 'notas'>;
export type DatosProducto = Omit<Producto, 'id' | 'creadoEn'>;
export type DatosLista = Pick<ListaCompra, 'nombre' | 'fecha' | 'notas'>;
