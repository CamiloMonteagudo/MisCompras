import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ALMACEN, exportarArchivo, importarArchivo } from './almacen';
import {
  Comercio,
  DatosComercio,
  DatosCompras,
  DatosLista,
  DatosProducto,
  ElementoLista,
  ListaCompra,
  Producto,
} from './modelos';
import { datosIniciales, hoyIso, mensajeError, normalizar, nuevoId, ordenEs, validarDatos } from './utilidades';

/** Un elemento de una lista con su producto y su comercio ya resueltos. */
export interface ElementoDetallado extends ElementoLista {
  producto: Producto;
  comercio: Comercio | null;
  /** Precio de las unidades a comprar (céntimos); null si el producto no tiene precio. */
  subtotal: number | null;
}

/** Totales de una lista (céntimos). Los elementos sin precio no suman. */
export interface ResumenLista {
  lista: ListaCompra;
  total: number;
  comprado: number;
  elementos: number;
  comprados: number;
  sinPrecio: number;
}

/**
 * Estado único de la aplicación: comercios, productos y listas de la compra. Cada cambio se aplica
 * al momento y se guarda en el almacén (de momento, el navegador).
 */
@Injectable({ providedIn: 'root' })
export class DatosStore {
  private readonly almacen = inject(ALMACEN);
  private readonly datos = signal<DatosCompras>(datosIniciales());

  readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  readonly errorCarga = signal<string | null>(null);
  readonly errorGuardado = signal<string | null>(null);

  readonly comercios = computed(() => [...this.datos().comercios].sort((a, b) => ordenEs(a.nombre, b.nombre)));
  readonly productos = computed(() => [...this.datos().productos].sort((a, b) => ordenEs(a.nombre, b.nombre)));
  /** Las listas, de la más reciente a la más antigua (por fecha prevista). */
  readonly listas = computed(() =>
    [...this.datos().listas].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadaEn.localeCompare(a.creadaEn)),
  );
  readonly listasAbiertas = computed(() => this.listas().filter((l) => !l.cerrada));

  private readonly comerciosPorId = computed(() => new Map(this.datos().comercios.map((c) => [c.id, c])));
  private readonly productosPorId = computed(() => new Map(this.datos().productos.map((p) => [p.id, p])));

  /** Número de productos de cada comercio. */
  readonly productosPorComercio = computed(() => {
    const n = new Map<string, number>();
    for (const p of this.datos().productos) n.set(p.comercioId, (n.get(p.comercioId) ?? 0) + 1);
    return n;
  });

  /** Número de listas en que aparece cada producto. */
  readonly listasPorProducto = computed(() => {
    const n = new Map<string, number>();
    for (const l of this.datos().listas) {
      for (const id of new Set(l.elementos.map((e) => e.productoId))) n.set(id, (n.get(id) ?? 0) + 1);
    }
    return n;
  });

  readonly resumenes = computed(() => new Map(this.listas().map((l) => [l.id, this.resumir(l)])));

  /** Guardados en cola, en orden. */
  private guardando: Promise<void> = Promise.resolve();
  /** Los datos tal como se leyeron del almacén: no hace falta volver a guardarlos. */
  private leidos: DatosCompras | null = null;

  constructor() {
    void this.cargar();
    this.almacen.alCambiarFuera(() => void this.cargar());
    effect(() => {
      const datos = this.datos();
      if (datos === this.leidos || this.estado() !== 'listo') return;
      this.guardando = this.guardando
        .then(() => this.almacen.guardar(datos))
        .then(() => this.errorGuardado.set(null))
        .catch((e) => this.errorGuardado.set(mensajeError(e)));
    });
  }

  private async cargar(): Promise<void> {
    try {
      const guardados = await this.almacen.cargar();
      this.leidos = guardados ? validarDatos(guardados) : datosIniciales();
      this.datos.set(this.leidos);
      this.estado.set('listo');
    } catch (e) {
      this.errorCarga.set(mensajeError(e));
      this.estado.set('error');
    }
  }

  private cambiar(f: (d: DatosCompras) => DatosCompras): void {
    this.datos.update(f);
  }

  // -------------------------------------------------------------------------
  // Comercios
  // -------------------------------------------------------------------------

  comercio(id: string): Comercio | null {
    return this.comerciosPorId().get(id) ?? null;
  }

  existeNombreComercio(nombre: string, excepto?: string): boolean {
    const n = normalizar(nombre);
    return this.datos().comercios.some((c) => c.id !== excepto && normalizar(c.nombre) === n);
  }

  crearComercio(datos: DatosComercio): Comercio {
    const comercio: Comercio = { id: nuevoId(), ...limpiarComercio(datos), creadoEn: new Date().toISOString() };
    this.cambiar((d) => ({ ...d, comercios: [...d.comercios, comercio] }));
    return comercio;
  }

  actualizarComercio(id: string, datos: DatosComercio): void {
    this.cambiar((d) => ({
      ...d,
      comercios: d.comercios.map((c) => (c.id === id ? { ...c, ...limpiarComercio(datos) } : c)),
    }));
  }

  /** Borra el comercio con sus productos, que se quitan también de las listas. */
  borrarComercio(id: string): void {
    this.cambiar((d) => {
      const borrados = new Set(d.productos.filter((p) => p.comercioId === id).map((p) => p.id));
      return {
        ...d,
        comercios: d.comercios.filter((c) => c.id !== id),
        productos: d.productos.filter((p) => !borrados.has(p.id)),
        listas: d.listas.map((l) =>
          l.elementos.some((e) => borrados.has(e.productoId))
            ? { ...l, elementos: l.elementos.filter((e) => !borrados.has(e.productoId)) }
            : l,
        ),
      };
    });
  }

  /** Los productos de un comercio (por nombre). */
  productosDe(comercioId: string): Producto[] {
    return this.productos().filter((p) => p.comercioId === comercioId);
  }

  /** Listas en que aparece algún producto del comercio. */
  listasConComercio(comercioId: string): number {
    const ids = new Set(this.productosDe(comercioId).map((p) => p.id));
    return this.datos().listas.filter((l) => l.elementos.some((e) => ids.has(e.productoId))).length;
  }

  // -------------------------------------------------------------------------
  // Productos
  // -------------------------------------------------------------------------

  producto(id: string): Producto | null {
    return this.productosPorId().get(id) ?? null;
  }

  crearProducto(datos: DatosProducto): Producto {
    const producto: Producto = { id: nuevoId(), ...limpiarProducto(datos), creadoEn: new Date().toISOString() };
    this.cambiar((d) => ({ ...d, productos: [...d.productos, producto] }));
    return producto;
  }

  actualizarProducto(id: string, datos: DatosProducto): void {
    this.cambiar((d) => ({
      ...d,
      productos: d.productos.map((p) => (p.id === id ? { ...p, ...limpiarProducto(datos) } : p)),
    }));
  }

  /** Borra el producto y lo quita de las listas en que aparece. */
  borrarProducto(id: string): void {
    this.cambiar((d) => ({
      ...d,
      productos: d.productos.filter((p) => p.id !== id),
      listas: d.listas.map((l) =>
        l.elementos.some((e) => e.productoId === id)
          ? { ...l, elementos: l.elementos.filter((e) => e.productoId !== id) }
          : l,
      ),
    }));
  }

  // -------------------------------------------------------------------------
  // Listas de la compra
  // -------------------------------------------------------------------------

  lista(id: string): ListaCompra | null {
    return this.datos().listas.find((l) => l.id === id) ?? null;
  }

  crearLista(datos: DatosLista, elementos: ElementoLista[] = []): ListaCompra {
    const lista: ListaCompra = {
      id: nuevoId(),
      nombre: datos.nombre.trim(),
      fecha: datos.fecha || hoyIso(),
      notas: datos.notas.trim(),
      cerrada: false,
      elementos,
      creadaEn: new Date().toISOString(),
    };
    this.cambiar((d) => ({ ...d, listas: [...d.listas, lista] }));
    return lista;
  }

  actualizarLista(id: string, datos: DatosLista): void {
    this.cambiarLista(id, (l) => ({ ...l, nombre: datos.nombre.trim(), fecha: datos.fecha, notas: datos.notas.trim() }));
  }

  borrarLista(id: string): void {
    this.cambiar((d) => ({ ...d, listas: d.listas.filter((l) => l.id !== id) }));
  }

  /** Lista nueva con los mismos productos y unidades (sin marcar como comprados). */
  duplicarLista(id: string, datos: DatosLista): ListaCompra {
    const origen = this.lista(id)!;
    return this.crearLista(
      datos,
      origen.elementos.map((e) => ({ ...e, id: nuevoId(), comprado: false })),
    );
  }

  cerrarLista(id: string, cerrada: boolean): void {
    this.cambiarLista(id, (l) => ({ ...l, cerrada }));
  }

  /**
   * Deja en la lista exactamente estos productos: añade los nuevos (1 unidad) y quita los que ya no
   * están; los que siguen conservan sus unidades y si están comprados.
   */
  asignarProductos(listaId: string, productoIds: Set<string>): void {
    this.cambiarLista(listaId, (l) => {
      const actuales = new Set(l.elementos.map((e) => e.productoId));
      const nuevos = [...productoIds].filter((id) => !actuales.has(id));
      return {
        ...l,
        elementos: [
          ...l.elementos.filter((e) => productoIds.has(e.productoId)),
          ...nuevos.map((productoId) => ({ id: nuevoId(), productoId, unidades: 1, comprado: false })),
        ],
      };
    });
  }

  /** Añade el producto a la lista; si ya estaba, suma las unidades. */
  anadirALista(listaId: string, productoId: string, unidades = 1): void {
    this.cambiarLista(listaId, (l) => {
      const existente = l.elementos.find((e) => e.productoId === productoId);
      return {
        ...l,
        elementos: existente
          ? l.elementos.map((e) => (e === existente ? { ...e, unidades: e.unidades + unidades } : e))
          : [...l.elementos, { id: nuevoId(), productoId, unidades, comprado: false }],
      };
    });
  }

  cambiarUnidades(listaId: string, elementoId: string, unidades: number): void {
    if (!Number.isInteger(unidades) || unidades < 1) return;
    this.cambiarElemento(listaId, elementoId, (e) => ({ ...e, unidades }));
  }

  marcarComprado(listaId: string, elementoId: string, comprado: boolean): void {
    this.cambiarElemento(listaId, elementoId, (e) => ({ ...e, comprado }));
  }

  quitarDeLista(listaId: string, elementoId: string): void {
    this.cambiarLista(listaId, (l) => ({ ...l, elementos: l.elementos.filter((e) => e.id !== elementoId) }));
  }

  /** Los elementos de la lista con su producto y comercio (en el orden en que se añadieron). */
  elementosDe(lista: ListaCompra): ElementoDetallado[] {
    return lista.elementos.flatMap((e) => {
      const producto = this.producto(e.productoId);
      if (!producto) return [];
      const subtotal = producto.precio == null ? null : producto.precio * e.unidades;
      return [{ ...e, producto, comercio: this.comercio(producto.comercioId), subtotal }];
    });
  }

  private resumir(lista: ListaCompra): ResumenLista {
    const r: ResumenLista = { lista, total: 0, comprado: 0, elementos: 0, comprados: 0, sinPrecio: 0 };
    for (const e of this.elementosDe(lista)) {
      r.elementos++;
      if (e.comprado) r.comprados++;
      if (e.subtotal == null) r.sinPrecio++;
      else {
        r.total += e.subtotal;
        if (e.comprado) r.comprado += e.subtotal;
      }
    }
    return r;
  }

  private cambiarLista(id: string, f: (l: ListaCompra) => ListaCompra): void {
    this.cambiar((d) => ({ ...d, listas: d.listas.map((l) => (l.id === id ? f(l) : l)) }));
  }

  private cambiarElemento(listaId: string, elementoId: string, f: (e: ElementoLista) => ElementoLista): void {
    this.cambiarLista(listaId, (l) => ({ ...l, elementos: l.elementos.map((e) => (e.id === elementoId ? f(e) : e)) }));
  }

  // -------------------------------------------------------------------------
  // Copias de seguridad
  // -------------------------------------------------------------------------

  exportarCopia(): void {
    exportarArchivo(this.datos());
  }

  /** Pide un archivo y lo valida; null si se cancela. Lanza un error si no es una copia válida. */
  async leerCopia(): Promise<DatosCompras | null> {
    const contenido = await importarArchivo();
    return contenido === null ? null : validarDatos(contenido);
  }

  reemplazarDatos(datos: DatosCompras): void {
    this.datos.set(datos);
  }
}

const limpiarComercio = (d: DatosComercio): DatosComercio => ({
  nombre: d.nombre.trim(),
  direccion: d.direccion.trim(),
  notas: d.notas.trim(),
});

const limpiarProducto = (d: DatosProducto): DatosProducto => ({
  ...d,
  nombre: d.nombre.trim(),
  unidad: d.unidad.trim().toLowerCase(),
  notas: d.notas.trim(),
});
