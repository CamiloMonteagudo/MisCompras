import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Firestore, doc, onSnapshot, setDoc } from '@angular/fire/firestore';
import {
  serverTimestamp,
  type DocumentData,
  type DocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ALMACEN,
  CLAVE_DATOS,
  borrarDatosLocales,
  borrarDuenoLocal,
  claveDatosCuenta,
  exportarArchivo,
  guardarDatosLocales,
  guardarDuenoLocal,
  importarArchivo,
  leerDatosLocales,
  leerDuenoLocal,
} from './almacen';
import { AutenticacionService, Usuario } from './autenticacion.service';
import {
  Categoria,
  Comercio,
  DatosComercio,
  DatosCompras,
  DatosLista,
  DatosProducto,
  Descuentos,
  ElementoLista,
  ListaCompra,
  Lote,
  FormaPrecio,
  MedidasProducto,
  Producto,
  Subcategoria,
} from './modelos';
import { cantidadCompra, datosIniciales, hoyIso, importeCompra, mensajeError, minimoUnidades, normalizar, nuevoId, ordenEs, validarDatos } from './utilidades';

/** Un elemento de una lista con su producto y su comercio ya resueltos. */
export interface ElementoDetallado extends ElementoLista {
  producto: Producto;
  comercio: Comercio | null;
  /** Ya pagado (su precio está congelado). */
  pagado: boolean;
  /** Precio de un producto en esta compra (céntimos): el pagado o, si no, el actual del producto. */
  precio: number;
  /** Medidas del producto en esta compra: las de cuando se pagó o, si no, las actuales. */
  medidas: MedidasProducto;
  /** Forma del precio en esta compra: la de cuando se pagó o, si no, la actual. */
  forma: FormaPrecio;
  /** Lo que se compra en la unidad del precio: kilos o litros (por peso o volumen) o unidades. */
  cantidad: number;
  /** Importe de las unidades a comprar, con los descuentos de la compra (céntimos). */
  subtotal: number;
  /** Lo mismo sin ningún descuento (céntimos). */
  sinDescuento: number;
}

/** Totales de una lista (céntimos). */
export interface ResumenLista {
  lista: ListaCompra;
  total: number;
  comprado: number;
  elementos: number;
  comprados: number;
}

/** Estado de la copia en la nube (o del modo local, sin cuenta). */
export type EstadoSincronizacion = 'local' | 'conectando' | 'sincronizado' | 'guardando' | 'sin-conexion' | 'error';

/**
 * Estado único de la aplicación: comercios, productos y listas de la compra. Cada cambio se aplica
 * al momento. Sin cuenta se guarda en el navegador; con cuenta, en Firestore y en una copia local
 * por usuario (para que funcione sin conexión y no se mezclen cuentas).
 */
@Injectable({ providedIn: 'root' })
export class DatosStore {
  private readonly almacen = inject(ALMACEN);
  private readonly autenticacion = inject(AutenticacionService);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly datos = signal<DatosCompras>(datosIniciales());

  readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  readonly errorCarga = signal<string | null>(null);
  readonly errorGuardado = signal<string | null>(null);
  readonly sincronizacion = signal<EstadoSincronizacion>('local');
  readonly ultimaSincronizacion = signal<Date | null>(null);

  readonly comercios = computed(() => [...this.datos().comercios].sort((a, b) => ordenEs(a.nombre, b.nombre)));
  readonly productos = computed(() => [...this.datos().productos].sort((a, b) => ordenEs(a.nombre, b.nombre)));
  /** Las listas, de la más reciente a la más antigua (por fecha prevista). */
  readonly listas = computed(() =>
    [...this.datos().listas].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadaEn.localeCompare(a.creadaEn)),
  );
  readonly listasAbiertas = computed(() => this.listas().filter((l) => !l.cerrada));

  /** Categorías por nombre, con sus subcategorías también por nombre. */
  readonly categorias = computed(() =>
    [...this.datos().categorias]
      .sort((a, b) => ordenEs(a.nombre, b.nombre))
      .map((c) => ({ ...c, subcategorias: [...c.subcategorias].sort((a, b) => ordenEs(a.nombre, b.nombre)) })),
  );
  // Desde las ordenadas: así sus subcategorías también salen por nombre.
  private readonly categoriasPorId = computed(() => new Map(this.categorias().map((c) => [c.id, c])));

  /** Número de productos de cada categoría y de cada subcategoría (por su id). */
  readonly productosPorCategoria = computed(() => {
    const n = new Map<string, number>();
    for (const p of this.datos().productos) {
      for (const id of [p.categoriaId, p.subcategoriaId]) if (id) n.set(id, (n.get(id) ?? 0) + 1);
    }
    return n;
  });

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

  /**
   * Productos que se han pagado en alguna lista: no se pueden borrar ni cambiar de comercio (ni borrar su
   * comercio) mientras exista esa lista.
   */
  readonly productosPagados = computed(() => {
    const s = new Set<string>();
    for (const l of this.datos().listas) for (const e of l.elementos) if (e.precioPagado != null) s.add(e.productoId);
    return s;
  });

  /** Comercios con algún producto pagado. */
  readonly comerciosConPagados = computed(() => {
    const s = new Set<string>();
    for (const id of this.productosPagados()) {
      const p = this.producto(id);
      if (p) s.add(p.comercioId);
    }
    return s;
  });

  /** Listas en que se ha pagado el producto. */
  listasConPagoDe(productoIds: Iterable<string>): number {
    const ids = new Set(productoIds);
    return this.datos().listas.filter((l) => l.elementos.some((e) => e.precioPagado != null && ids.has(e.productoId)))
      .length;
  }

  readonly resumenes = computed(() => new Map(this.listas().map((l) => [l.id, this.resumir(l)])));

  /** Escrituras locales en cola, en orden. */
  private guardando: Promise<void> = Promise.resolve();
  /** Los datos tal como se leyeron del almacén: no hace falta volver a guardarlos. */
  private leidos: DatosCompras | null = null;

  /** Cambia cada vez que se pasa de local a una cuenta (o al revés): invalida respuestas antiguas. */
  private generacion = 0;
  private uidActual: string | null = null;
  private contextoIniciado = false;
  private hayCambiosPendientes = false;
  private teniaCacheCuenta = false;
  private migrando = false;
  private cancelarNube: Unsubscribe | null = null;
  private temporizadorGuardado?: ReturnType<typeof setTimeout>;
  private temporizadorCarga?: ReturnType<typeof setTimeout>;

  constructor() {
    // La sesión de Firebase se resuelve al arrancar (puede tardar unos milisegundos).
    effect(() => {
      const usuario = this.autenticacion.usuario();
      if (usuario === undefined) return;
      void this.cambiarContexto(usuario);
    });

    // En modo local, otra pestaña puede cambiar los datos.
    this.almacen.alCambiarFuera(() => {
      if (this.uidActual === null) void this.cargarLocal(this.generacion);
    });

    effect(() => {
      const datos = this.datos();
      if (datos === this.leidos || this.estado() !== 'listo') return;
      this.programarGuardado(datos);
    });
  }

  /** Vuelve a cargar los datos (por ejemplo, tras un error de conexión). */
  async reintentar(): Promise<void> {
    const usuario = this.autenticacion.usuario();
    if (usuario === undefined) return;
    await this.cambiarContexto(usuario, true);
  }

  /** Borra los datos locales ilegibles y empieza de cero (solo en modo local). */
  empezarDeCeroLocal(): void {
    if (this.uidActual !== null) return;
    borrarDatosLocales(CLAVE_DATOS);
    borrarDuenoLocal();
    const datos = datosIniciales();
    this.leidos = datos;
    this.datos.set(datos);
    this.errorCarga.set(null);
    this.estado.set('listo');
  }

  private async cambiarContexto(usuario: Usuario | null, forzar = false): Promise<void> {
    const uid = usuario?.uid ?? null;
    if (!forzar && this.contextoIniciado && uid === this.uidActual) return;

    // Si hay un cambio esperando el retardo de guardado, se envía antes de cambiar de contexto.
    this.volcarPendiente();

    const generacion = ++this.generacion;
    this.contextoIniciado = true;
    this.uidActual = uid;
    this.cerrarNube();
    clearTimeout(this.temporizadorGuardado);
    clearTimeout(this.temporizadorCarga);
    this.hayCambiosPendientes = false;
    this.teniaCacheCuenta = false;
    this.migrando = false;
    this.leidos = null;
    this.errorCarga.set(null);
    this.errorGuardado.set(null);
    this.ultimaSincronizacion.set(null);
    this.estado.set('cargando');

    if (uid === null) {
      this.sincronizacion.set('local');
      await this.cargarLocal(generacion);
      return;
    }

    this.sincronizacion.set('conectando');
    await this.cargarCuenta(uid, generacion);
  }

  private async cargarLocal(generacion: number): Promise<void> {
    try {
      const guardados = await this.almacen.cargar();
      if (generacion !== this.generacion) return;
      const datos = guardados ? validarDatos(guardados) : datosIniciales();
      this.leidos = datos;
      this.datos.set(datos);
      this.estado.set('listo');
    } catch (e) {
      if (generacion !== this.generacion) return;
      this.errorCarga.set(mensajeError(e));
      this.estado.set('error');
    }
  }

  private async cargarCuenta(uid: string, generacion: number): Promise<void> {
    if (!this.firestore) {
      this.errorCarga.set('La sincronización no está configurada.');
      this.estado.set('error');
      return;
    }

    // 1. Copia local de esta cuenta: se muestra al momento mientras llega Firestore.
    try {
      const guardados = leerDatosLocales(claveDatosCuenta(uid));
      if (guardados) {
        const datos = validarDatos(guardados);
        if (generacion !== this.generacion) return;
        this.teniaCacheCuenta = true;
        this.leidos = datos;
        this.datos.set(datos);
        this.estado.set('listo');
      }
    } catch {
      // Caché local ilegible: se ignora y manda Firestore.
    }
    if (generacion !== this.generacion) return;

    if (!this.teniaCacheCuenta) this.programarAvisoCarga(generacion);

    // 2. Firestore es la fuente de verdad. onSnapshot también avisa de los cambios de otros dispositivos.
    const referencia = doc(this.firestore, 'usuarios', uid, 'datos', 'app');
    this.cancelarNube = onSnapshot(
      referencia,
      { includeMetadataChanges: true },
      (instantanea) => void this.aplicarInstantanea(uid, generacion, instantanea),
      (e) => this.errorDeNube(uid, generacion, e),
    );
  }

  private programarAvisoCarga(generacion: number): void {
    clearTimeout(this.temporizadorCarga);
    this.temporizadorCarga = setTimeout(() => {
      if (generacion !== this.generacion || this.estado() !== 'cargando') return;
      this.estado.set('error');
      this.errorCarga.set(
        'No se pudieron cargar los datos de tu cuenta. Comprueba la conexión a Internet y vuelve a intentarlo.',
      );
    }, 12_000);
  }

  private async aplicarInstantanea(
    uid: string,
    generacion: number,
    instantanea: DocumentSnapshot<DocumentData>,
  ): Promise<void> {
    if (generacion !== this.generacion || uid !== this.uidActual) return;

    const desdeCache = instantanea.metadata.fromCache;
    const pendientes = instantanea.metadata.hasPendingWrites;

    if (desdeCache) {
      this.sincronizacion.set('sin-conexion');
    } else if (pendientes) {
      this.sincronizacion.set('guardando');
    } else {
      this.sincronizacion.set('sincronizado');
      this.ultimaSincronizacion.set(new Date());
    }

    if (instantanea.exists()) {
      clearTimeout(this.temporizadorCarga);
      // Mientras el usuario escribe (antes de enviar el cambio) no se pisan sus datos.
      if (this.hayCambiosPendientes) return;

      const datos = this.leerDocumento(instantanea);
      if (!datos) return;

      if (!iguales(datos, this.datos())) {
        this.leidos = datos;
        this.datos.set(datos);
      } else {
        this.leidos = datos;
      }
      this.guardarCache(uid, datos);
      this.estado.set('listo');
      this.errorCarga.set(null);
      this.reclamarDatosLocales(uid);
      return;
    }

    // El documento no existe. Desde la caché no se puede distinguir «no existe» de «aún no ha
    // llegado la respuesta del servidor»: se espera sin escribir nada (y si tarda, se avisa).
    if (desdeCache) return;

    // Confirmado por el servidor: es la primera vez de esta cuenta. Se suben los datos locales.
    clearTimeout(this.temporizadorCarga);
    if (this.migrando) return;
    this.migrando = true;
    try {
      const migrarLocal = !this.teniaCacheCuenta;
      const datos = migrarLocal ? this.datosLocalesParaMigrar(uid) : this.datos();
      this.leidos = datos;
      this.datos.set(datos);
      this.guardarCache(uid, datos);
      this.estado.set('listo');
      this.errorCarga.set(null);
      await this.escribirEnNube(uid, datos);
      // Los datos locales pasan a la cuenta: no se reutilizan para otra cuenta en este navegador.
      if (migrarLocal) {
        borrarDatosLocales(CLAVE_DATOS);
        borrarDuenoLocal();
      }
      if (generacion === this.generacion) {
        this.sincronizacion.set('sincronizado');
        this.ultimaSincronizacion.set(new Date());
      }
    } catch (e) {
      if (generacion === this.generacion) {
        this.errorGuardado.set(mensajeError(e));
        this.sincronizacion.set('error');
      }
    } finally {
      this.migrando = false;
    }
  }

  private leerDocumento(instantanea: DocumentSnapshot<DocumentData>): DatosCompras | null {
    try {
      return validarDatos((instantanea.data() as { datos?: unknown } | undefined)?.datos);
    } catch (e) {
      this.errorGuardado.set(`Los datos de la cuenta no son válidos: ${mensajeError(e)}`);
      return null;
    }
  }

  /** Datos del modo local que se suben la primera vez que se entra con una cuenta. */
  private datosLocalesParaMigrar(uid: string): DatosCompras {
    try {
      const dueno = leerDuenoLocal();
      if (dueno && dueno !== uid) return datosIniciales();
      const guardados = leerDatosLocales(CLAVE_DATOS);
      return guardados ? validarDatos(guardados) : datosIniciales();
    } catch {
      return datosIniciales();
    }
  }

  /** Los datos locales sin dueño pasan a ser de la primera cuenta que entra en este navegador. */
  private reclamarDatosLocales(uid: string): void {
    try {
      if (leerDuenoLocal()) return;
      if (leerDatosLocales(CLAVE_DATOS) !== null) guardarDuenoLocal(uid);
    } catch {
      // Sin almacenamiento local disponible no hay nada que reclamar.
    }
  }

  private async escribirEnNube(uid: string, datos: DatosCompras): Promise<void> {
    if (!this.firestore) throw new Error('La sincronización no está configurada.');
    const referencia = doc(this.firestore, 'usuarios', uid, 'datos', 'app');
    await setDoc(referencia, { datos, actualizadoEn: serverTimestamp() });
  }

  private errorDeNube(uid: string, generacion: number, error: unknown): void {
    if (generacion !== this.generacion || uid !== this.uidActual) return;
    clearTimeout(this.temporizadorCarga);
    const mensaje = mensajeError(error);
    if (this.estado() === 'cargando') {
      this.errorCarga.set(`No se pudieron cargar los datos de tu cuenta: ${mensaje}`);
      this.estado.set('error');
    } else {
      this.errorGuardado.set(`No se pudo sincronizar: ${mensaje}`);
      this.sincronizacion.set('error');
    }
  }

  private programarGuardado(datos: DatosCompras): void {
    this.hayCambiosPendientes = true;

    if (this.uidActual === null) {
      // Modo local: el almacenamiento del navegador es inmediato.
      this.leidos = datos;
      this.guardando = this.guardando
        .then(() => this.almacen.guardar(datos))
        .then(() => {
          this.errorGuardado.set(null);
          this.hayCambiosPendientes = false;
        })
        .catch((e) => {
          this.errorGuardado.set(mensajeError(e));
          this.hayCambiosPendientes = false;
        });
      return;
    }

    // La copia local se actualiza al momento; Firestore recibe los cambios agrupados.
    this.guardarCache(this.uidActual, datos);

    // Con cuenta: se agrupan los cambios seguidos para no escribir en Firestore en cada pulsación.
    clearTimeout(this.temporizadorGuardado);
    this.sincronizacion.set('guardando');
    this.temporizadorGuardado = setTimeout(() => {
      this.hayCambiosPendientes = false;
      const uid = this.uidActual;
      if (!uid || !this.firestore) return;

      this.leidos = datos;
      this.guardarCache(uid, datos);
      void this.escribirEnNube(uid, datos)
        .then(() => {
          if (uid !== this.uidActual) return;
          this.errorGuardado.set(null);
          this.sincronizacion.set('sincronizado');
          this.ultimaSincronizacion.set(new Date());
        })
        .catch((e) => {
          if (uid !== this.uidActual) return;
          this.errorGuardado.set(mensajeError(e));
          this.sincronizacion.set('error');
        });
    }, 700);
  }

  /** Envía ya el cambio que esperaba el retardo (al cerrar sesión o cambiar de cuenta). */
  private volcarPendiente(): void {
    if (!this.hayCambiosPendientes) return;
    clearTimeout(this.temporizadorGuardado);
    this.hayCambiosPendientes = false;
    const datos = this.datos();

    if (this.uidActual === null) {
      void this.almacen.guardar(datos).catch((e) => this.errorGuardado.set(mensajeError(e)));
      return;
    }

    if (!this.firestore) return;
    this.guardarCache(this.uidActual, datos);
    void this.escribirEnNube(this.uidActual, datos).catch((e) => this.errorGuardado.set(mensajeError(e)));
  }

  private guardarCache(uid: string, datos: DatosCompras): void {
    try {
      guardarDatosLocales(claveDatosCuenta(uid), datos);
    } catch {
      // localStorage lleno o no disponible: Firestore sigue siendo la fuente de verdad.
    }
  }

  private cerrarNube(): void {
    this.cancelarNube?.();
    this.cancelarNube = null;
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
    if (this.comerciosConPagados().has(id)) return;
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
  // Categorías y subcategorías
  // -------------------------------------------------------------------------

  categoria(id: string | null): Categoria | null {
    return (id && this.categoriasPorId().get(id)) || null;
  }

  subcategoria(categoriaId: string | null, id: string | null): Subcategoria | null {
    return this.categoria(categoriaId)?.subcategorias.find((s) => s.id === id) ?? null;
  }

  /** «Carnes › Pollo», «Carnes» o '' (sin categoría). */
  rutaCategoria(p: Pick<Producto, 'categoriaId' | 'subcategoriaId'>): string {
    const c = this.categoria(p.categoriaId);
    if (!c) return '';
    const s = this.subcategoria(p.categoriaId, p.subcategoriaId);
    return s ? `${c.nombre} › ${s.nombre}` : c.nombre;
  }

  /** Categoría con ese nombre (sin distinguir mayúsculas ni tildes), si existe. */
  buscarCategoria(nombre: string, excepto?: string): Categoria | null {
    const n = normalizar(nombre);
    return this.datos().categorias.find((c) => c.id !== excepto && normalizar(c.nombre) === n) ?? null;
  }

  buscarSubcategoria(categoriaId: string, nombre: string, excepto?: string): Subcategoria | null {
    const n = normalizar(nombre);
    return this.categoria(categoriaId)?.subcategorias.find((s) => s.id !== excepto && normalizar(s.nombre) === n) ?? null;
  }

  crearCategoria(nombre: string): Categoria {
    const categoria: Categoria = { id: nuevoId(), nombre: nombre.trim(), subcategorias: [] };
    this.cambiar((d) => ({ ...d, categorias: [...d.categorias, categoria] }));
    return categoria;
  }

  renombrarCategoria(id: string, nombre: string): void {
    this.cambiarCategoria(id, (c) => ({ ...c, nombre: nombre.trim() }));
  }

  /** Borra la categoría con sus subcategorías; sus productos quedan sin categoría. */
  borrarCategoria(id: string): void {
    this.cambiar((d) => ({
      ...d,
      categorias: d.categorias.filter((c) => c.id !== id),
      productos: d.productos.map((p) => (p.categoriaId === id ? { ...p, categoriaId: null, subcategoriaId: null } : p)),
    }));
  }

  crearSubcategoria(categoriaId: string, nombre: string): Subcategoria {
    const sub: Subcategoria = { id: nuevoId(), nombre: nombre.trim() };
    this.cambiarCategoria(categoriaId, (c) => ({ ...c, subcategorias: [...c.subcategorias, sub] }));
    return sub;
  }

  renombrarSubcategoria(categoriaId: string, id: string, nombre: string): void {
    this.cambiarCategoria(categoriaId, (c) => ({
      ...c,
      subcategorias: c.subcategorias.map((s) => (s.id === id ? { ...s, nombre: nombre.trim() } : s)),
    }));
  }

  /** Borra la subcategoría; sus productos se quedan solo con la categoría. */
  borrarSubcategoria(categoriaId: string, id: string): void {
    this.cambiar((d) => ({
      ...d,
      categorias: d.categorias.map((c) =>
        c.id === categoriaId ? { ...c, subcategorias: c.subcategorias.filter((s) => s.id !== id) } : c,
      ),
      productos: d.productos.map((p) => (p.subcategoriaId === id ? { ...p, subcategoriaId: null } : p)),
    }));
  }

  private cambiarCategoria(id: string, f: (c: Categoria) => Categoria): void {
    this.cambiar((d) => ({ ...d, categorias: d.categorias.map((c) => (c.id === id ? f(c) : c)) }));
  }

  // -------------------------------------------------------------------------
  // Productos
  // -------------------------------------------------------------------------

  producto(id: string): Producto | null {
    return this.productosPorId().get(id) ?? null;
  }

  crearProducto(datos: DatosProducto): Producto {
    // La fecha de incorporación se pone sola al crearlo.
    const producto: Producto = {
      id: nuevoId(),
      ...limpiarProducto(datos),
      fechaIncorporacion: hoyIso(),
      creadoEn: new Date().toISOString(),
    };
    this.cambiar((d) => ({ ...d, productos: [...d.productos, producto] }));
    return producto;
  }

  actualizarProducto(id: string, datos: DatosProducto): void {
    this.cambiar((d) => ({
      ...d,
      productos: d.productos.map((p) =>
        p.id !== id
          ? p
          : // Si ya se ha pagado en alguna lista, conserva su comercio.
            { ...p, ...limpiarProducto(datos), ...(this.productosPagados().has(id) ? { comercioId: p.comercioId } : {}) },
      ),
    }));
  }

  /** Borra el producto y lo quita de las listas en que aparece. */
  borrarProducto(id: string): void {
    if (this.productosPagados().has(id)) return;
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
      origen.elementos.map((e) => ({ ...e, id: nuevoId(), comprado: false, precioPagado: null, medidasPagadas: null })),
    );
  }

  cerrarLista(id: string, cerrada: boolean): void {
    this.cambiarLista(id, (l) => ({ ...l, cerrada }));
  }

  /**
   * Añade el producto a la lista; si ya estaba (sin pagar), suma las unidades. Si solo estaba ya pagado, se
   * añade aparte. Devuelve el id del elemento.
   */
  /**
   * Elemento nuevo de un producto, aún sin añadir a ninguna lista. Por peso o por volumen se compra una
   * medida (1 Kg o 1 Lt para empezar), no unidades.
   */
  nuevoElemento(productoId: string, unidades = 1, id = nuevoId()): ElementoLista {
    const forma = this.producto(productoId)?.forma ?? 'precio';
    const porMedida = forma === 'peso' || forma === 'volumen';
    return {
      id,
      productoId,
      unidades: porMedida ? 1 : unidades,
      lote: null,
      descuentos: null,
      comprado: false,
      precioPagado: null,
      medidasPagadas: null,
      medida: porMedida ? 1 : null,
      unidadMedida: forma === 'peso' ? 'kg' : forma === 'volumen' ? 'l' : null,
    };
  }

  anadirALista(listaId: string, productoId: string, unidades = 1): string {
    let id = nuevoId();
    const forma = this.producto(productoId)?.forma ?? 'precio';
    // Por peso o por volumen se compra una medida, no unidades: no se suman.
    const porMedida = forma === 'peso' || forma === 'volumen';
    this.cambiarLista(listaId, (l) => {
      const existente = l.elementos.find((e) => e.productoId === productoId && e.precioPagado == null);
      if (existente) id = existente.id;
      return {
        ...l,
        elementos: existente
          ? l.elementos.map((e) => (e === existente && !porMedida ? { ...e, unidades: e.unidades + unidades } : e))
          : [...l.elementos, this.nuevoElemento(productoId, unidades, id)],
      };
    });
    return id;
  }

  /** Cambia las unidades a comprar (entero; no menos de las que exigen sus descuentos). */
  cambiarUnidades(listaId: string, elementoId: string, unidades: number): void {
    if (!Number.isInteger(unidades) || unidades < 1) return;
    this.cambiarElemento(listaId, elementoId, (e) => (unidades < minimoUnidades(e) || e.precioPagado != null ? e : { ...e, unidades }));
  }

  /** Cambia la cantidad y los descuentos de un elemento (al menos las unidades que exigen). */
  actualizarElemento(
    listaId: string,
    elementoId: string,
    datos: {
      unidades: number;
      lote: Lote | null;
      descuentos: Descuentos | null;
      medida?: number | null;
      unidadMedida?: ElementoLista['unidadMedida'];
    },
  ): void {
    this.cambiarElemento(listaId, elementoId, (e) =>
      e.precioPagado != null ? e : { ...e, ...datos, unidades: Math.max(datos.unidades, minimoUnidades(datos)) },
    );
  }

  /** Lo pone en el carrito o lo saca (no si ya está pagado). */
  marcarComprado(listaId: string, elementoId: string, comprado: boolean): void {
    this.cambiarElemento(listaId, elementoId, (e) => (e.precioPagado != null ? e : { ...e, comprado }));
  }

  /**
   * Marca como pagados los elementos indicados que estén en el carrito: se congela el precio actual de su
   * producto. Devuelve cuántos se han pagado.
   */
  pagar(listaId: string, elementoIds: Iterable<string>): number {
    const ids = new Set(elementoIds);
    let n = 0;
    this.cambiarLista(listaId, (l) => ({
      ...l,
      elementos: l.elementos.map((e) => {
        const p = this.producto(e.productoId);
        if (!ids.has(e.id) || !e.comprado || e.precioPagado != null || !p) return e;
        n++;
        const { cantidad, peso, unidadPeso, volumen, unidadVolumen, forma } = p;
        return { ...e, precioPagado: p.precio, medidasPagadas: { cantidad, peso, unidadPeso, volumen, unidadVolumen, forma } };
      }),
    }));
    return n;
  }

  /** Lo quita de la lista (no si ya está pagado). */
  quitarDeLista(listaId: string, elementoId: string): void {
    this.cambiarLista(listaId, (l) => ({
      ...l,
      elementos: l.elementos.filter((e) => e.id !== elementoId || e.precioPagado != null),
    }));
  }

  /** Los elementos de la lista con su producto y comercio (en el orden en que se añadieron). */
  elementosDe(lista: ListaCompra): ElementoDetallado[] {
    return lista.elementos.flatMap((e) => {
      const producto = this.producto(e.productoId);
      if (!producto) return [];
      const pagado = e.precioPagado != null;
      const precio = e.precioPagado ?? producto.precio;
      const { cantidad, peso, unidadPeso, volumen, unidadVolumen } = producto;
      const medidas = e.medidasPagadas ?? { cantidad, peso, unidadPeso, volumen, unidadVolumen, forma: producto.forma };
      // Pagado: con la forma de entonces (los pagados antes de guardarla, por precio).
      const forma = pagado ? (e.medidasPagadas?.forma ?? 'precio') : producto.forma;
      const porMedida = forma === 'peso' || forma === 'volumen';
      const cantidadEnLista = cantidadCompra(forma, e);
      // Por peso o volumen solo cuenta el porcentaje (ni lote ni 2ª unidad).
      const { importe, sinDescuento } = porMedida
        ? importeCompra({ precio }, cantidadEnLista, null, e.descuentos ? { porcentaje: e.descuentos.porcentaje, segunda: null } : null)
        : importeCompra({ precio }, e.unidades, e.lote, e.descuentos);
      return [
        { ...e, producto, comercio: this.comercio(producto.comercioId), pagado, precio, medidas, forma, cantidad: cantidadEnLista, subtotal: importe, sinDescuento,
          // Por peso o volumen, siempre con medida (1 Kg o 1 Lt si se añadió cuando era de otra forma).
          ...(porMedida ? { medida: e.medida ?? 1, unidadMedida: e.unidadMedida ?? (forma === 'peso' ? 'kg' : 'l') } : {}) },
      ];
    });
  }

  private resumir(lista: ListaCompra): ResumenLista {
    const r: ResumenLista = { lista, total: 0, comprado: 0, elementos: 0, comprados: 0 };
    for (const e of this.elementosDe(lista)) {
      r.elementos++;
      r.total += e.subtotal;
      if (e.comprado) {
        r.comprados++;
        r.comprado += e.subtotal;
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

/** Compara dos conjuntos de datos sin depender del orden de las claves de los objetos. */
function iguales(a: DatosCompras, b: DatosCompras): boolean {
  return estable(a) === estable(b);
}

function estable(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(estable).join(',')}]`;
  if (valor !== null && typeof valor === 'object') {
    const objeto = valor as Record<string, unknown>;
    return `{${Object.keys(objeto)
      .sort()
      .map((clave) => `${JSON.stringify(clave)}:${estable(objeto[clave])}`)
      .join(',')}}`;
  }
  return JSON.stringify(valor);
}

const limpiarComercio = (d: DatosComercio): DatosComercio => ({
  nombre: d.nombre.trim(),
  direccion: d.direccion.trim(),
  notas: d.notas.trim(),
});

const limpiarProducto = (d: DatosProducto): DatosProducto => ({ ...d, nombre: d.nombre.trim() });
