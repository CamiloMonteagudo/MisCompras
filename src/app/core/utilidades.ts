import {
  Categoria,
  Comercio,
  DatosCompras,
  ElementoLista,
  ListaCompra,
  Producto,
  UNIDADES_PESO,
  UNIDADES_VOLUMEN,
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

/** «8 ud · 200 g» (solo lo que tiene el producto). */
export function describirFormato(p: Producto): string {
  const partes: string[] = [];
  if (p.cantidad > 1) partes.push(`${p.cantidad} ud`);
  if (p.peso) partes.push(`${formatoNumero.format(p.peso)} ${p.unidadPeso}`);
  if (p.volumen) partes.push(`${formatoNumero.format(p.volumen)} ${p.unidadVolumen}`);
  return partes.join(' · ');
}

const KILOS: Record<Producto['unidadPeso'], number> = { g: 0.001, kg: 1 };
const LITROS: Record<Producto['unidadVolumen'], number> = { ml: 0.001, cl: 0.01, l: 1 };

/**
 * Precios de referencia para comparar productos (en céntimos, sin redondear): por unidad (si trae
 * varias), por kilo y por litro. null si falta la medida o el precio es 0.
 */
export function preciosReferencia(
  p: Pick<Producto, 'precio' | 'cantidad' | 'peso' | 'unidadPeso' | 'volumen' | 'unidadVolumen'>,
): { unidad: number | null; kilo: number | null; litro: number | null } {
  if (!p.precio) return { unidad: null, kilo: null, litro: null };
  return {
    unidad: p.cantidad > 1 ? p.precio / p.cantidad : null,
    kilo: p.peso ? p.precio / (p.peso * KILOS[p.unidadPeso]) : null,
    litro: p.volumen ? p.precio / (p.volumen * LITROS[p.unidadVolumen]) : null,
  };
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
 * Los productos ordenados por nombre o por el precio de referencia elegido, de menor a mayor. Por
 * unidad, el que trae una sola cuenta con su precio. Los que no tienen esa medida van al final (por nombre).
 */
export function ordenarProductos<T extends Producto>(productos: readonly T[], orden: OrdenProductos): T[] {
  const porNombre = (a: T, b: T) => ordenEs(a.nombre, b.nombre);
  if (orden === 'nombre') return [...productos].sort(porNombre);
  const valor = (p: T): number | null => {
    const r = preciosReferencia(p);
    return orden === 'unidad' ? (r.unidad ?? (p.precio || null)) : r[orden];
  };
  return [...productos].sort((a, b) => {
    const va = valor(a);
    const vb = valor(b);
    if (va == null || vb == null) return va == null && vb == null ? porNombre(a, b) : va == null ? 1 : -1;
    return va - vb || porNombre(a, b);
  });
}

export type EstadoCaducidad = 'caducado' | 'proximo' | 'vigente' | null;

/** Días de antelación con que se avisa de que un producto va a caducar. */
export const DIAS_AVISO_CADUCIDAD = 7;

export function estadoCaducidad(p: Pick<Producto, 'fechaCaducidad'>): EstadoCaducidad {
  if (!p.fechaCaducidad) return null;
  const dias = diasHasta(p.fechaCaducidad);
  return dias < 0 ? 'caducado' : dias <= DIAS_AVISO_CADUCIDAD ? 'proximo' : 'vigente';
}

// ---------------------------------------------------------------------------
// Validación de datos leídos del almacenamiento o de una copia de seguridad
// ---------------------------------------------------------------------------

const esTexto = (v: unknown): v is string => typeof v === 'string';
const esEntero = (v: unknown): v is number => Number.isInteger(v);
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

  const productos: Producto[] = lista(d['productos'], 'productos').map((p, i) => {
    exigir(
      esTexto(p['id']) && esTexto(p['nombre']) && esEntero(p['cantidad']) && (p['cantidad'] as number) >= 1 &&
        (p['precio'] == null || esEntero(p['precio'])) &&
        (p['peso'] == null || esNumero(p['peso'])) &&
        (p['volumen'] == null || esNumero(p['volumen'])) &&
        esFecha(p['fechaIncorporacion']) &&
        (p['fechaCaducidad'] == null || esFecha(p['fechaCaducidad'])),
      'productos',
      i,
    );
    return {
      id: p['id'] as string,
      nombre: p['nombre'] as string,
      comercioId: comercioPara(texto(p['comercioId'])),
      ...categoriaValida(texto(p['categoriaId']), texto(p['subcategoriaId'])),
      cantidad: p['cantidad'] as number,
      // Precio obligatorio: los productos de antes sin precio quedan a 0.
      precio: (p['precio'] as number | null | undefined) ?? 0,
      peso: (p['peso'] as number | null | undefined) ?? null,
      unidadPeso: UNIDADES_PESO.includes(p['unidadPeso'] as never) ? (p['unidadPeso'] as Producto['unidadPeso']) : 'kg',
      volumen: (p['volumen'] as number | null | undefined) ?? null,
      unidadVolumen: UNIDADES_VOLUMEN.includes(p['unidadVolumen'] as never)
        ? (p['unidadVolumen'] as Producto['unidadVolumen'])
        : 'l',
      fechaIncorporacion: p['fechaIncorporacion'] as string,
      fechaCaducidad: (p['fechaCaducidad'] as string | null | undefined) ?? null,
      creadoEn: texto(p['creadoEn']) || new Date().toISOString(),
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
        unidades: esEntero(e['unidades']) && (e['unidades'] as number) >= 1 ? (e['unidades'] as number) : 1,
        comprado: e['comprado'] === true,
      }));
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

  /** La categoría y subcategoría del producto si existen (la subcategoría, solo dentro de su categoría). */
  function categoriaValida(categoriaId: string, subcategoriaId: string) {
    const c = categoriasPorId.get(categoriaId);
    if (!c) return { categoriaId: null, subcategoriaId: null };
    return { categoriaId: c.id, subcategoriaId: c.subcategorias.some((s) => s.id === subcategoriaId) ? subcategoriaId : null };
  }
}
