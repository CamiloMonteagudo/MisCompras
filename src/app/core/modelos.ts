// Modelos de datos de Mis Compras. Los importes se guardan en céntimos (enteros) y las fechas
// como texto ISO «aaaa-mm-dd».

export type UnidadPeso = 'g' | 'kg';
export type UnidadVolumen = 'ml' | 'l';
/** Medidas con las que se relaciona el precio: unidades, peso o volumen. */
export type MetodoPrecio = 'unidad' | 'peso' | 'volumen';
/**
 * Forma de definir el precio del producto:
 * - 'precio': el precio del producto (un paquete), con sus medidas opcionales.
 * - 'unidad': el precio de una unidad (sin más datos).
 * - 'peso': el precio de un kilo; en la lista se indica el peso que se compra.
 * - 'volumen': el precio de un litro; en la lista se indica el volumen que se compra.
 */
export type FormaPrecio = 'precio' | MetodoPrecio;
export const FORMAS_PRECIO: FormaPrecio[] = ['precio', 'unidad', 'peso', 'volumen'];

export const UNIDADES_PESO: UnidadPeso[] = ['kg', 'g'];
export const UNIDADES_VOLUMEN: UnidadVolumen[] = ['l', 'ml'];
export const METODOS_PRECIO: MetodoPrecio[] = ['unidad', 'peso', 'volumen'];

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
 * Descuentos de un producto en una compra; se pueden combinar (los que no se usan, null):
 * - `porcentaje`: el precio baja ese porcentaje (20 → «Descuento del 20 %»).
 * - `segunda`: la segunda unidad cuesta ese porcentaje del precio (50 → «2ª unidad al 50 %»; 0 → 2×1).
 * La 2ª unidad se aplica por parejas sobre las unidades compradas.
 */
export interface Descuentos {
  porcentaje: number | null;
  segunda: number | null;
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
   * Con el método 'unidad' es obligatoria; con los otros, opcional.
   */
  cantidad: number | null;
  /** Precio en céntimos (obligatorio) del producto (un paquete), sin descuentos. */
  precio: number;
  /**
   * Forma de definir el precio: 'precio' (el del producto) o el de una unidad, un kilo o un litro (con 1 ud,
   * 1 Kg o 1 Lt como medida).
   */
  forma: FormaPrecio;
  /** Peso neto (null si no aplica), en `unidadPeso`. */
  peso: number | null;
  unidadPeso: UnidadPeso;
  /** Volumen (null si no aplica), en `unidadVolumen`. */
  volumen: number | null;
  unidadVolumen: UnidadVolumen;
  /** Cuándo se incorporó al catálogo (aaaa-mm-dd): se pone sola al crearlo y no se edita. */
  fechaIncorporacion: string;
  creadoEn: string;
}

/** Descuento por lote de una compra: se llevan `lleva` productos por el precio de `paga` («3 por 2»). */
export interface Lote {
  lleva: number;
  paga: number;
}

/** Un producto dentro de una lista de la compra. */
export interface ElementoLista {
  id: string;
  productoId: string;
  /** Cuántos productos comprar (p. ej. 2 paquetes de 8 croquetas). Entero ≥ 1 (≥ `lote.lleva`; ≥ 2 con «2ª unidad»). */
  unidades: number;
  /**
   * Descuento por lote en esta compra (null si no hay): cada grupo de `lleva` se paga como `paga`; los
   * que sobran, a precio normal (3 por 2: 3 → 2, 4 → 3, 6 → 4).
   */
  lote: Lote | null;
  /** Descuentos de esta compra (porcentaje y 2ª unidad; null si no hay): se aplican tras el lote. */
  descuentos: Descuentos | null;
  /** Seleccionado para comprar (en el carrito). */
  comprado: boolean;
  /**
   * Precio (céntimos) con que se pagó: null si aún no se ha pagado. Al pagarlo se congela el precio del
   * producto; desde entonces no se puede quitar de la lista, desmarcar ni cambiar su cantidad o descuentos.
   */
  precioPagado: number | null;
  /**
   * Medidas del producto (unidades, peso y volumen) cuando se pagó, para seguir la evolución de los precios
   * aunque luego cambie la ficha. null si aún no se ha pagado (o si se pagó antes de guardarlas).
   */
  medidasPagadas: MedidasProducto | null;
  /**
   * Peso o volumen a comprar (en `unidadMedida`) de un producto por peso o por volumen; con los demás, null
   * (se compran `unidades`).
   */
  medida: number | null;
  unidadMedida: UnidadPeso | UnidadVolumen | null;
}

/** Medidas de un producto: unidades que trae, peso y volumen (con sus unidades). */
export type MedidasProducto = Pick<Producto, 'cantidad' | 'peso' | 'unidadPeso' | 'volumen' | 'unidadVolumen'> & {
  /** Forma del precio cuando se pagó (los pagados antes de guardarla: 'precio'). */
  forma?: FormaPrecio;
};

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
export type DatosProducto = Omit<Producto, 'id' | 'creadoEn' | 'fechaIncorporacion'>;
export type DatosLista = Pick<ListaCompra, 'nombre' | 'fecha' | 'notas'>;
