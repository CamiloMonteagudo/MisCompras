import {
  Categoria,
  Descuentos,
  Comercio,
  DatosCompras,
  ElementoLista,
  ListaCompra,
  Lote,
  FORMAS_PRECIO,
  FormaPrecio,
  Producto,
  UNIDADES_PESO,
  UNIDADES_VOLUMEN,
  MedidasProducto,
} from './modelos';

export const nuevoId = (): string => crypto.randomUUID();

/** Minúsculas y sin tildes, para comparar y buscar nombres. */
export const normalizar = (texto: string): string =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

export const ordenEs = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });

const dosCifras = (n: number) => String(n).padStart(2, '0');

export const fechaIso = (d: Date): string =>
  `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;

export const hoyIso = (): string => fechaIso(new Date());

/** Días desde hoy hasta la fecha (negativo si ya pasó). */
export function diasHasta(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number);
  const hoy = new Date();
  const inicioHoy = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((Date.UTC(a, m - 1, d) - inicioHoy) / 86_400_000);
}

export const aCentimos = (euros: number): number => Math.round(euros * 100);
export const aEuros = (centimos: number): number => centimos / 100;

export function datosIniciales(): DatosCompras {
  return { version: 1, comercios: [], categorias: [], productos: [], listas: [] };
}

/** Texto de un error para mostrarlo. */
export function mensajeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ---------------------------------------------------------------------------
// Productos: descripción y precios de referencia
// ---------------------------------------------------------------------------

const formatoNumero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });

/** Sufijo del precio según su forma: «/Ud», «/Kg», «/Lt» (el precio del producto, ninguno). */
export const SUFIJO_FORMA: Record<FormaPrecio, string> = { precio: '', unidad: '/Ud', peso: '/Kg', volumen: '/Lt' };

/** «8 ud · 200 g» (solo lo que tiene el producto); con precio por unidad, kilo o litro, «Por kilo»… */
export function describirFormato(p: Producto): string {
  if (p.forma === 'unidad') return 'Por unidad';
  if (p.forma === 'peso') return 'Por peso';
  if (p.forma === 'volumen') return 'Por volumen';
  const partes: string[] = [];
  if (p.cantidad) partes.push(`${p.cantidad} ud`);
  if (p.peso) partes.push(`${formatoNumero.format(p.peso)} ${p.unidadPeso}`);
  if (p.volumen) partes.push(`${formatoNumero.format(p.volumen)} ${p.unidadVolumen}`);
  return partes.join(' · ');
}

/** Cómo se escriben las unidades de peso y volumen en los formularios y en las listas. */
export const TEXTO_UNIDAD: Record<Producto['unidadPeso'] | Producto['unidadVolumen'], string> = {
  kg: 'Kg',
  g: 'Gr',
  l: 'Lt',
  ml: 'mL',
};

// ---------------------------------------------------------------------------
// Descuentos
// ---------------------------------------------------------------------------

/**
 * Importe de comprar `unidades` productos (céntimos): sin descuentos y con ellos. Primero el lote (cada
 * `lleva` se pagan `paga`); luego, de las que se pagan, la «2ª unidad» por parejas; al final, el porcentaje.
 * P. ej. 3 a 12,34 € con «2 x 3» y la 2ª al 50 %: se pagan 2, una entera y otra a mitad (18,51 €).
 */
export function importeCompra(
  p: Pick<Producto, 'precio'>,
  unidades: number,
  lote: Lote | null,
  d: Descuentos | null,
): { sinDescuento: number; importe: number } {
  // Las que se pagan tras el lote.
  let n = lote ? Math.floor(unidades / lote.lleva) * lote.paga + (unidades % lote.lleva) : unidades;
  let total = 0;
  if (d?.segunda != null) {
    total += Math.floor(n / 2) * p.precio * (1 + d.segunda / 100);
    n %= 2;
  }
  total += n * p.precio;
  if (d?.porcentaje != null) total *= 1 - d.porcentaje / 100;
  // Con kilos o litros (2,01 Kg) el precio sin descuento también se redondea al céntimo.
  return { sinDescuento: Math.round(p.precio * unidades), importe: Math.round(total) };
}

/** Factor de cada unidad de peso o volumen al kilo o al litro. */
export const FACTOR_MEDIDA: Record<'kg' | 'g' | 'l' | 'ml', number> = { kg: 1, g: 0.001, l: 1, ml: 0.001 };

/**
 * Cantidad que se compra en la unidad del precio: con precio por kilo o por litro, los kilos o litros (de la
 * medida, 1 si no hay); si no, las unidades.
 */
export function cantidadCompra(
  forma: FormaPrecio,
  e: Pick<ElementoLista, 'unidades' | 'medida' | 'unidadMedida'>,
): number {
  if (forma !== 'peso' && forma !== 'volumen') return e.unidades;
  const unidad = e.unidadMedida ?? (forma === 'peso' ? 'kg' : 'l');
  return (e.medida ?? 1) * FACTOR_MEDIDA[unidad];
}

/** Unidades mínimas de una compra según sus descuentos: las del lote, 2 con «2ª unidad»; si no, 1. */
export function minimoUnidades(e: Pick<ElementoLista, 'lote' | 'descuentos'>): number {
  return Math.max(e.lote?.lleva ?? 1, e.descuentos?.segunda != null ? 2 : 1);
}

/** El lote si es válido: enteros con `lleva` > `paga` ≥ 1; si no, null. */
export function loteValido(v: unknown): Lote | null {
  if (typeof v !== 'object' || v === null) return null;
  const { lleva, paga } = v as Record<string, unknown>;
  return Number.isInteger(lleva) && Number.isInteger(paga) && (paga as number) >= 1 && (lleva as number) > (paga as number)
    ? { lleva: lleva as number, paga: paga as number }
    : null;
}

/** Etiquetas cortas de los descuentos de una compra: «3 por 2», «−20 %», «2ª al 50 %». */
export function describirDescuentos(d: Descuentos | null, lote: Lote | null = null): string[] {
  const etiquetas: string[] = [];
  if (lote) etiquetas.push(`${lote.lleva} por ${lote.paga}`);
  if (d?.porcentaje != null) etiquetas.push(`−${formatoNumero.format(d.porcentaje)} %`);
  if (d?.segunda != null) etiquetas.push(d.segunda === 0 ? '2×1' : `2ª al ${formatoNumero.format(d.segunda)} %`);
  return etiquetas;
}

/** Los descuentos válidos (de una copia, del almacén o del formulario); null si no hay ninguno. */
export function descuentosValidos(v: unknown): Descuentos | null {
  if (typeof v !== 'object' || v === null) return null;
  const d = v as Record<string, unknown>;
  const porcentaje = (x: unknown, min: number, max: number) =>
    typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null;
  const r: Descuentos = {
    porcentaje: porcentaje(d['porcentaje'], 0.01, 100),
    segunda: porcentaje(d['segunda'], 0, 99.99),
  };
  return r.porcentaje == null && r.segunda == null ? null : r;
}

const KILOS: Record<Producto['unidadPeso'], number> = { g: 0.001, kg: 1 };
const LITROS: Record<Producto['unidadVolumen'], number> = { ml: 0.001, l: 1 };

/**
 * Precios de referencia para comparar productos (en céntimos, sin redondear): por unidad, por kilo y
 * por litro. null si falta la medida o el precio es 0.
 */
export function preciosReferencia(
  p: Pick<Producto, 'precio' | 'cantidad' | 'peso' | 'unidadPeso' | 'volumen' | 'unidadVolumen'>,
): { unidad: number | null; kilo: number | null; litro: number | null } {
  const precio = p.precio;
  if (!precio) return { unidad: null, kilo: null, litro: null };
  return {
    unidad: p.cantidad ? precio / p.cantidad : null,
    kilo: p.peso ? precio / (p.peso * KILOS[p.unidadPeso]) : null,
    litro: p.volumen ? precio / (p.volumen * LITROS[p.unidadVolumen]) : null,
  };
}

/**
 * Medidas del producto con su precio de referencia (sin descuentos): «2 Ud» 0,17 €/Ud, «300 Gr»
 * 12,34 €/Kg, «1,5 Lt» 0,76 €/Lt. Solo las definidas (no 0); las unidades, solo si son más de 1.
 */
export function medidasConPrecio(
  p: Pick<Producto, 'precio' | 'cantidad' | 'peso' | 'unidadPeso' | 'volumen' | 'unidadVolumen'>,
): { medida: string; precio: number | null; por: string }[] {
  const r = preciosReferencia(p);
  const partes: { medida: string; precio: number | null; por: string }[] = [];
  if (p.cantidad && p.cantidad > 1) partes.push({ medida: `${formatoNumero.format(p.cantidad)} Ud`, precio: r.unidad, por: 'Ud' });
  if (p.peso) partes.push({ medida: `${formatoNumero.format(p.peso)} ${TEXTO_UNIDAD[p.unidadPeso]}`, precio: r.kilo, por: 'Kg' });
  if (p.volumen) partes.push({ medida: `${formatoNumero.format(p.volumen)} ${TEXTO_UNIDAD[p.unidadVolumen]}`, precio: r.litro, por: 'Lt' });
  return partes;
}

/** Criterios para ordenar productos: por nombre o por un precio de referencia (de menor a mayor). */
export type OrdenProductos = 'nombre' | 'unidad' | 'kilo' | 'litro';

export const ORDENES_PRODUCTOS: { valor: OrdenProductos; texto: string }[] = [
  { valor: 'nombre', texto: 'Nombre' },
  { valor: 'unidad', texto: 'Precio por unidad' },
  { valor: 'kilo', texto: 'Precio por kilo' },
  { valor: 'litro', texto: 'Precio por litro' },
];

/**
 * Los productos ordenados por nombre o por el precio de referencia elegido, de menor a mayor. Los que
 * no tienen esa medida (cantidad, peso o volumen) van al final (por nombre).
 */
export function ordenarProductos<T extends Producto>(productos: readonly T[], orden: OrdenProductos): T[] {
  const porNombre = (a: T, b: T) => ordenEs(a.nombre, b.nombre);
  if (orden === 'nombre') return [...productos].sort(porNombre);
  const valor = (p: T): number | null => preciosReferencia(p)[orden];
  return [...productos].sort((a, b) => {
    const va = valor(a);
    const vb = valor(b);
    if (va == null || vb == null) return va == null && vb == null ? porNombre(a, b) : va == null ? 1 : -1;
    return va - vb || porNombre(a, b);
  });
}

// ---------------------------------------------------------------------------
// Validación de datos leídos del almacenamiento o de una copia de seguridad
// ---------------------------------------------------------------------------

const esTexto = (v: unknown): v is string => typeof v === 'string';
const esEntero = (v: unknown): v is number => Number.isInteger(v);

/** Peso o volumen a comprar de un elemento (null si no hay o no es válido). */
function medidaElemento(e: Record<string, unknown>): Pick<ElementoLista, 'medida' | 'unidadMedida'> {
  const medida = e['medida'];
  const unidad = e['unidadMedida'];
  return typeof medida === 'number' && Number.isFinite(medida) && medida > 0 && ['kg', 'g', 'l', 'ml'].includes(unidad as string)
    ? { medida, unidadMedida: unidad as ElementoLista['unidadMedida'] }
    : { medida: null, unidadMedida: null };
}

/** Medidas guardadas al pagar un elemento (null si no hay o no son válidas). */
function medidasValidas(v: unknown): MedidasProducto | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>;
  const positivo = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : null);
  return {
    cantidad: positivo(m['cantidad']),
    peso: positivo(m['peso']),
    unidadPeso: UNIDADES_PESO.includes(m['unidadPeso'] as never) ? (m['unidadPeso'] as Producto['unidadPeso']) : 'kg',
    volumen: positivo(m['volumen']),
    unidadVolumen: UNIDADES_VOLUMEN.includes(m['unidadVolumen'] as never)
      ? (m['unidadVolumen'] as Producto['unidadVolumen'])
      : 'l',
    forma: FORMAS_PRECIO.includes(m['forma'] as never) ? (m['forma'] as FormaPrecio) : 'precio',
  };
}
const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const esFecha = (v: unknown): v is string => esTexto(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const texto = (v: unknown): string => (esTexto(v) ? v : '');

function lista(valor: unknown, nombre: string): Record<string, unknown>[] {
  if (!Array.isArray(valor)) throw new Error(`Falta la lista de ${nombre}.`);
  valor.forEach((x, i) => {
    if (typeof x !== 'object' || x === null) throw new Error(`El elemento ${i + 1} de ${nombre} no es válido.`);
  });
  return valor as Record<string, unknown>[];
}

function exigir(condicion: boolean, nombre: string, i: number): void {
  if (!condicion) throw new Error(`El elemento ${i + 1} de ${nombre} no es válido.`);
}

/**
 * Comprueba que un objeto tiene la forma de DatosCompras y devuelve una copia limpia (solo los
 * campos conocidos, con valores por defecto en los opcionales). Lanza un error descriptivo si no.
 */
export function validarDatos(valor: unknown): DatosCompras {
  if (typeof valor !== 'object' || valor === null) throw new Error('El contenido no es una copia de Mis Compras.');
  const d = valor as Record<string, unknown>;
  if (d['version'] !== 1) throw new Error('Versión de datos no reconocida.');

  const comercios: Comercio[] = lista(d['comercios'], 'comercios').map((c, i) => {
    exigir(esTexto(c['id']) && esTexto(c['nombre']), 'comercios', i);
    return {
      id: c['id'] as string,
      nombre: c['nombre'] as string,
      direccion: texto(c['direccion']),
      notas: texto(c['notas']),
      creadoEn: texto(c['creadoEn']) || new Date().toISOString(),
    };
  });
  const idsComercio = new Set(comercios.map((c) => c.id));

  // Opcional: las copias de antes de las categorías no las tienen.
  const categorias: Categoria[] = (d['categorias'] === undefined ? [] : lista(d['categorias'], 'categorías')).map((c, i) => {
    exigir(esTexto(c['id']) && esTexto(c['nombre']), 'categorías', i);
    const subcategorias = c['subcategorias'] === undefined ? [] : lista(c['subcategorias'], `subcategorías de «${c['nombre']}»`);
    return {
      id: c['id'] as string,
      nombre: c['nombre'] as string,
      subcategorias: subcategorias
        .filter((s) => esTexto(s['id']) && esTexto(s['nombre']))
        .map((s) => ({ id: s['id'] as string, nombre: s['nombre'] as string })),
    };
  });
  const categoriasPorId = new Map(categorias.map((c) => [c.id, c]));
  /** Comercio para los productos que no tienen uno válido (datos de antes de ser obligatorio). */
  let sinComercio: Comercio | null = null;
  const comercioPara = (id: string): string => {
    if (idsComercio.has(id)) return id;
    sinComercio ??= { id: 'sin-comercio', nombre: 'Sin comercio', direccion: '', notas: '', creadoEn: new Date().toISOString() };
    return sinComercio.id;
  };

  /** Descuentos que tenían los productos antes de ser de cada compra, con su periodo (para pasarlos a las listas). */
  const descuentosAntiguos = new Map<string, { descuentos: Descuentos; desde: string | null; hasta: string | null }>();

  const productos: Producto[] = lista(d['productos'], 'productos').map((p, i) => {
    exigir(
      esTexto(p['id']) && esTexto(p['nombre']) &&
        (p['cantidad'] == null || (esEntero(p['cantidad']) && (p['cantidad'] as number) >= 1)) &&
        (p['precio'] == null || esEntero(p['precio'])) &&
        (p['peso'] == null || esNumero(p['peso'])) &&
        (p['volumen'] == null || esNumero(p['volumen'])) &&
        (p['fechaIncorporacion'] == null || esFecha(p['fechaIncorporacion'])) &&
        (p['fechaCaducidad'] == null || esFecha(p['fechaCaducidad'])),
      'productos',
      i,
    );
    const descuentos = descuentosValidos(p['descuentos']);
    // Datos de antes: la fecha de incorporación era el inicio del descuento; ahora es la del alta.
    const antiguo = 'descuentos' in p || 'fechaCaducidad' in p;
    if (descuentos) {
      descuentosAntiguos.set(p['id'] as string, {
        descuentos,
        desde: (p['fechaIncorporacion'] as string | null | undefined) ?? null,
        hasta: (p['fechaCaducidad'] as string | null | undefined) ?? null,
      });
    }
    const creadoEn = texto(p['creadoEn']) || new Date().toISOString();
    let cantidad = (p['cantidad'] as number | null | undefined) ?? null;
    const peso = (p['peso'] as number | null | undefined) ?? null;
    let volumen = (p['volumen'] as number | null | undefined) ?? null;
    let unidadVolumen: Producto['unidadVolumen'] = UNIDADES_VOLUMEN.includes(p['unidadVolumen'] as never)
      ? (p['unidadVolumen'] as Producto['unidadVolumen'])
      : 'l';
    // Los centilitros de antes pasan a mililitros.
    if (p['unidadVolumen'] === 'cl') {
      unidadVolumen = 'ml';
      if (volumen != null) volumen = Math.round(volumen * 10 * 1000) / 1000;
    }
    // La forma del precio; los de antes, por precio.
    const forma: FormaPrecio = FORMAS_PRECIO.includes(p['forma'] as never) ? (p['forma'] as FormaPrecio) : 'precio';
    // Datos de antes del método de precio: con «2ª unidad» o «N por…» la cantidad eran las unidades del
    // descuento y el precio, el de una; ahora la cantidad es la del paquete, que se desconoce (1).
    if (!('metodoPrecio' in p) && !('forma' in p)) {
      if ((p['descuentos'] as Record<string, unknown> | null)?.['lote'] || descuentos?.segunda != null) cantidad = 1;
    }
    return {
      id: p['id'] as string,
      nombre: p['nombre'] as string,
      comercioId: comercioPara(texto(p['comercioId'])),
      ...categoriaValida(texto(p['categoriaId']), texto(p['subcategoriaId'])),
      cantidad,
      // Precio obligatorio: los productos de antes sin precio quedan a 0.
      precio: (p['precio'] as number | null | undefined) ?? 0,
      forma,
      peso,
      unidadPeso: UNIDADES_PESO.includes(p['unidadPeso'] as never) ? (p['unidadPeso'] as Producto['unidadPeso']) : 'kg',
      volumen,
      unidadVolumen,
      fechaIncorporacion:
        !antiguo && esFecha(p['fechaIncorporacion']) ? p['fechaIncorporacion'] : fechaIso(new Date(creadoEn)),
      creadoEn,
    };
  });
  if (sinComercio) comercios.push(sinComercio);
  const idsProducto = new Set(productos.map((p) => p.id));

  const listas: ListaCompra[] = lista(d['listas'], 'listas').map((l, i) => {
    exigir(esTexto(l['id']) && esTexto(l['nombre']) && esFecha(l['fecha']), 'listas', i);
    const elementos: ElementoLista[] = lista(l['elementos'], `elementos de la lista «${l['nombre']}»`)
      .filter((e) => idsProducto.has(texto(e['productoId'])))
      .map((e) => ({
        id: texto(e['id']) || nuevoId(),
        productoId: e['productoId'] as string,
        lote: loteValido(e['lote']),
        descuentos: descuentosElemento(e, l),
        unidades: esEntero(e['unidades']) && (e['unidades'] as number) >= 1 ? (e['unidades'] as number) : 1,
        comprado: e['comprado'] === true || esEntero(e['precioPagado']),
        precioPagado: esEntero(e['precioPagado']) && (e['precioPagado'] as number) >= 0 ? (e['precioPagado'] as number) : null,
        medidasPagadas: esEntero(e['precioPagado']) ? medidasValidas(e['medidasPagadas']) : null,
        ...medidaElemento(e),
      }))
      // Los descuentos fijan la cantidad mínima.
      .map((e) => ({ ...e, unidades: Math.max(e.unidades, minimoUnidades(e)) }));
    return {
      id: l['id'] as string,
      nombre: l['nombre'] as string,
      fecha: l['fecha'] as string,
      notas: texto(l['notas']),
      cerrada: l['cerrada'] === true,
      elementos,
      creadaEn: texto(l['creadaEn']) || new Date().toISOString(),
    };
  });

  return { version: 1, comercios, categorias, productos, listas };

  /**
   * Descuentos de un elemento. En datos de antes (sin descuentos propios), en las listas pendientes se
   * copian los que tenía el producto si se aplicaban en la fecha de la lista.
   */
  function descuentosElemento(e: Record<string, unknown>, l: Record<string, unknown>): Descuentos | null {
    if ('descuentos' in e) return descuentosValidos(e['descuentos']);
    const a = descuentosAntiguos.get(texto(e['productoId']));
    const fecha = l['fecha'] as string;
    if (!a || l['cerrada'] === true) return null;
    return (!a.desde || fecha >= a.desde) && (!a.hasta || fecha <= a.hasta) ? a.descuentos : null;
  }

  /** La categoría y subcategoría del producto si existen (la subcategoría, solo dentro de su categoría). */
  function categoriaValida(categoriaId: string, subcategoriaId: string) {
    const c = categoriasPorId.get(categoriaId);
    if (!c) return { categoriaId: null, subcategoriaId: null };
    return { categoriaId: c.id, subcategoriaId: c.subcategorias.some((s) => s.id === subcategoriaId) ? subcategoriaId : null };
  }
}
