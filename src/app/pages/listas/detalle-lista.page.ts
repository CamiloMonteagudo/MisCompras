import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatosStore, ElementoDetallado } from '../../core/datos.store';
import { DatosLista, Producto } from '../../core/modelos';
import { describirDescuentos, medidasConPrecio, preciosReferencia, TEXTO_UNIDAD } from '../../core/utilidades';
import { AjusteLineas } from '../../shared/ajuste-lineas';
import { BotonVolver } from '../../shared/boton-volver';
import { NavegacionService } from '../../shared/navegacion.service';
import { DialogosService } from '../../shared/dialogos.service';
import { EurosPipe, formatearEuros } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { OpcionSelector, Selector } from '../../shared/selector';
import { Tooltip } from '../../shared/tooltip';
import { ProductoForm } from '../productos/producto-form';
import { BuscadorProducto } from './buscador-producto';
import { ElegirProductos } from './elegir-productos';
import { DatosElemento, ElementoForm } from './elemento-form';
import { ListaForm } from './lista-form';

const FORMATO_MEDIDA = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });

/** Lo que hay que mantener pulsado un producto (ms) para pasar al modo marcar. */
const PULSACION_MARCAR = 500;

/** Una lista de la compra: sus productos (con su comercio), para prepararla y hacerla. */
@Component({
  selector: 'app-detalle-lista-page',
  imports: [
    AjusteLineas,
    Tooltip,
    FormsModule,
    RouterLink,
    BotonVolver,
    Icono,
    Selector,
    EurosPipe,
    BuscadorProducto,
    ElegirProductos,
    ElementoForm,
    ListaForm,
    ProductoForm,
  ],
  templateUrl: './detalle-lista.page.html',
  host: { '(document:keydown.escape)': 'salirMarcar()' },
})
export class DetalleListaPage {
  /** Id de la lista (parámetro de la ruta). */
  readonly id = input.required<string>();

  protected readonly store = inject(DatosStore);
  private readonly dialogos = inject(DialogosService);
  private readonly router = inject(Router);
  private readonly navegacion = inject(NavegacionService);

  protected readonly lista = computed(() => this.store.lista(this.id()));
  protected readonly resumen = computed(() => this.store.resumenes().get(this.id()) ?? null);
  protected readonly elementos = computed(() => {
    const l = this.lista();
    return l ? this.store.elementosDe(l) : [];
  });
  /** Productos en la lista sin pagar (uno ya pagado se puede volver a añadir, aparte). */
  protected readonly enLista = computed(
    () => new Set(this.elementos().filter((e) => !e.pagado).map((e) => e.productoId)),
  );

  /** Comercio por el que se filtra ('' = todos): la tabla, los totales y las altas lo asumen. */
  protected readonly comercio = signal('');
  protected readonly opcionesComercio = computed<OpcionSelector[]>(() => [
    { valor: '', texto: 'Todos los comercios' },
    ...this.store.comercios().map((c) => ({ valor: c.id, texto: c.nombre })),
  ]);
  /** Los elementos del comercio elegido (todos si no hay filtro). */
  protected readonly delComercio = computed(() => {
    const c = this.comercio();
    return c ? this.elementos().filter((e) => e.producto.comercioId === c) : this.elementos();
  });
  /**
   * Totales de lo que se ve (céntimos), con los descuentos aplicados:
   * - Sin productos seleccionados por pagar: de toda la lista (también lo ya comprado). Estimado y ahorro,
   *   todos; compra, los comprados.
   * - Con alguno seleccionado (se ve el botón de comprados): sin lo ya comprado. Estimado, los pendientes;
   *   compra y ahorro, solo los seleccionados.
   * `porPagar`: los seleccionados sin pagar.
   */
  protected readonly totales = computed(() => {
    const elementos = this.delComercio();
    // Modo marcar: solo los marcados (estimado y ahorro, todos ellos; compra, los del carrito o comprados).
    if (this.modoMarcar()) {
      const m = this.marcados();
      const t = { estimado: 0, compra: 0, ahorro: 0, porPagar: [] as string[] };
      for (const e of elementos) {
        if (!m.has(e.id)) continue;
        t.estimado += e.subtotal;
        t.ahorro += e.sinDescuento - e.subtotal;
        if (e.comprado) t.compra += e.subtotal;
      }
      return t;
    }
    const porPagar = elementos.filter((e) => e.comprado && !e.pagado).map((e) => e.id);
    const cuentan = porPagar.length ? elementos.filter((e) => !e.pagado) : elementos;
    const t = { estimado: 0, compra: 0, ahorro: 0, porPagar };
    for (const e of cuentan) {
      t.estimado += e.subtotal;
      // Sin seleccionados, el ahorro es el de toda la lista; con alguno, solo el de los seleccionados.
      if (!porPagar.length || e.comprado) t.ahorro += e.sinDescuento - e.subtotal;
      if (e.comprado) t.compra += e.subtotal;
    }
    return t;
  });

  /** Los pendientes primero, luego los del carrito y al final los pagados (cada grupo por orden de alta). */
  protected readonly ordenados = computed(() => {
    const grupo = (e: ElementoDetallado) => (e.pagado ? 2 : e.comprado ? 1 : 0);
    return [...this.delComercio()].sort((a, b) => grupo(a) - grupo(b));
  });

  /**
   * Tooltip del importe: precio por unidad, kilo y litro (los que apliquen) de lo que se paga, con todos
   * los descuentos (los del producto y el lote).
   */
  protected tooltipPrecios(e: ElementoDetallado): string {
    const r = preciosReferencia(this.medidasCompra(e));
    return [
      r.unidad != null ? `${formatearEuros(r.unidad)} por unidad` : '',
      r.kilo != null ? `${formatearEuros(r.kilo)} por kilo` : '',
      r.litro != null ? `${formatearEuros(r.litro)} por litro` : '',
    ]
      .filter((t) => t)
      .join('\n');
  }

  /** Precio final de un producto en esta compra (céntimos): el importe con descuentos entre las unidades. */
  private precioFinal(e: ElementoDetallado): number {
    return e.unidades ? e.subtotal / e.unidades : e.precio;
  }

  /** Medidas con su precio de referencia, con los descuentos de la compra («300 Gr 12,34 €/Kg»). */
  protected medidasDe(e: ElementoDetallado) {
    const medidas = medidasConPrecio(this.medidasCompra(e));
    // Por peso o volumen la medida ya va delante del nombre: aquí, solo su precio por kilo o litro.
    return e.forma === 'peso' || e.forma === 'volumen' ? medidas.map((m) => ({ ...m, medida: '' })) : medidas;
  }

  /**
   * Medidas y precio con que calcular los precios de referencia de la compra: por peso o volumen, lo que se
   * compra y su importe; si no, las medidas del producto y su precio final.
   */
  private medidasCompra(e: ElementoDetallado) {
    if ((e.forma === 'peso' || e.forma === 'volumen') && e.medida != null && e.unidadMedida) {
      const peso = e.forma === 'peso';
      return {
        precio: e.subtotal,
        cantidad: null,
        peso: peso ? e.medida : null,
        unidadPeso: (peso ? e.unidadMedida : 'kg') as Producto['unidadPeso'],
        volumen: peso ? null : e.medida,
        unidadVolumen: (peso ? 'l' : e.unidadMedida) as Producto['unidadVolumen'],
      };
    }
    return { ...e.medidas, precio: this.precioFinal(e) };
  }

  /** Lo que se compra: las unidades o, por peso o volumen, la medida («1,5 Kg»). */
  protected cantidadTexto(e: ElementoDetallado): string {
    if ((e.forma === 'peso' || e.forma === 'volumen') && e.medida != null && e.unidadMedida) {
      return FORMATO_MEDIDA.format(e.medida) + ' ' + TEXTO_UNIDAD[e.unidadMedida];
    }
    return String(e.unidades);
  }

  /** Etiquetas de los descuentos de la compra («3 por 2», «−20 %», «2ª al 50 %»). */
  protected etiquetasDescuento(e: ElementoDetallado): string[] {
    return describirDescuentos(e.descuentos, e.lote);
  }


  // --- Elemento seleccionado ---------------------------------------------------------------------

  /**
   * Elemento seleccionado (resaltado con su fondo): el último añadido, marcado o desmarcado, o abierto
   * para cambiar sus datos. Al seleccionarlo se lleva a la vista.
   */
  protected readonly seleccionado = signal<string | null>(null);
  private readonly injector = inject(Injector);

  protected seleccionar(id: string): void {
    this.seleccionado.set(id);
    // Si el filtro de comercio lo oculta (p. ej. añadido de otro comercio), se quita para que se vea.
    const c = this.comercio();
    if (c && this.elementos().find((e) => e.id === id)?.producto.comercioId !== c) this.comercio.set('');
    // Tras pintar (al marcarlo puede cambiar de sitio: los comprados van al final).
    afterNextRender(
      () => {
        const fila = document.querySelector(`.fila-elemento[data-id="${CSS.escape(id)}"]`);
        fila?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      },
      { injector: this.injector },
    );
  }
  // --- Ventana de un producto de la lista ---------------------------------------------------------

  /** Elemento cuya ventana está abierta (null: ninguna). */
  protected readonly abierto = signal<string | null>(null);
  protected readonly elementoAbierto = computed(() => {
    const id = this.abierto();
    return this.elementos().find((e) => e.id === id) ?? null;
  });

  /**
   * Producto recién creado desde la lista: aún no está en ella. Se abre su ventana de cantidad y descuentos
   * y se añade al cerrarla.
   */
  protected readonly pendiente = signal<string | null>(null);
  protected readonly elementoPendiente = computed(() => {
    const productoId = this.pendiente();
    const l = this.lista();
    if (!productoId || !l) return null;
    return this.store.elementosDe({ ...l, elementos: [this.store.nuevoElemento(productoId)] })[0] ?? null;
  });

  // --- Modo marcar: varios productos para ver sus totales ----------------------------------------

  /**
   * Modo marcar (se entra manteniendo pulsado un producto): las casillas se cambian por las de marcar y los
   * totales son los de los marcados. Se sale pulsando un producto, al tocar los filtros o con Esc.
   */
  protected readonly modoMarcar = signal(false);
  protected readonly marcados = signal<ReadonlySet<string>>(new Set());
  /** Pulsación en curso sobre una fila (para la pulsación prolongada). */
  private pulsacion: { temporizador: ReturnType<typeof setTimeout>; x: number; y: number } | null = null;
  /** Tras entrar en el modo con una pulsación prolongada, el clic que la sigue no cuenta. */
  private ignorarClic = false;

  protected entrarMarcar(): void {
    this.cerrarConfirmacionPago();
    this.marcados.set(new Set());
    this.modoMarcar.set(true);
  }

  protected salirMarcar(): void {
    if (!this.modoMarcar()) return;
    this.modoMarcar.set(false);
    this.marcados.set(new Set());
  }

  protected alternarMarcado(e: ElementoDetallado): void {
    const s = new Set(this.marcados());
    if (!s.delete(e.id)) s.add(e.id);
    this.marcados.set(s);
  }

  protected iniciarPulsacion(ev: PointerEvent): void {
    this.ignorarClic = false;
    this.cancelarPulsacion();
    if (this.modoMarcar() || ev.button !== 0) return;
    // En el importe la pulsación prolongada muestra su tooltip; en la casilla, nada.
    if ((ev.target as Element).closest('.con-tooltip, .casilla-elemento')) return;
    const temporizador = setTimeout(() => {
      this.pulsacion = null;
      this.ignorarClic = true;
      this.entrarMarcar();
      navigator.vibrate?.(30);
    }, PULSACION_MARCAR);
    this.pulsacion = { temporizador, x: ev.clientX, y: ev.clientY };
  }

  /** Si el dedo (o el ratón) se mueve, es un desplazamiento: no cuenta como pulsación prolongada. */
  protected moverPulsacion(ev: PointerEvent): void {
    const p = this.pulsacion;
    if (p && Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > 10) this.cancelarPulsacion();
  }

  protected cancelarPulsacion(): void {
    if (this.pulsacion) clearTimeout(this.pulsacion.temporizador);
    this.pulsacion = null;
  }

  /** Sin el menú del navegador mientras se mantiene pulsado (o en el modo marcar). */
  protected alMenuContextual(ev: Event): void {
    if (this.pulsacion || this.ignorarClic || this.modoMarcar()) ev.preventDefault();
  }

  /** Pulsar una fila: abre su ventana o, en el modo marcar, sale de él. */
  protected pulsarFila(e: ElementoDetallado): void {
    if (this.ignorarClic) {
      this.ignorarClic = false;
      return;
    }
    if (this.modoMarcar()) return this.salirMarcar();
    this.abrir(e);
  }

  protected abrir(e: ElementoDetallado): void {
    if (this.lista()?.cerrada) return;
    this.seleccionar(e.id);
    this.abierto.set(e.id);
  }

  protected guardarElemento(e: ElementoDetallado, datos: DatosElemento): void {
    this.store.actualizarElemento(this.id(), e.id, datos);
    this.abierto.set(null);
  }

  protected quitarDesdeVentana(e: ElementoDetallado): void {
    this.abierto.set(null);
    this.quitar(e);
  }

  /** Ventana abierta: datos de la lista o repetirla. */
  protected readonly editando = signal<'editar' | 'duplicar' | null>(null);
  /** Ventana para elegir los productos de la lista. */
  protected readonly eligiendo = signal(false);
  /** Producto nuevo que se está creando desde la lista: el nombre propuesto ('' si ninguno). */
  protected readonly nuevoProducto = signal<string | null>(null);
  /** Producto de una fila que se está modificando. */
  protected readonly editandoProducto = signal<Producto | null>(null);

  protected anadir(p: Producto): void {
    const l = this.lista()!;
    const ya = l.elementos.some((e) => e.productoId === p.id);
    this.seleccionar(this.store.anadirALista(l.id, p.id));
    if (ya) this.dialogos.avisar(`«${p.nombre}»: una unidad más.`);
  }

  protected alEditarProducto(): void {
    this.editandoProducto.set(null);
    this.dialogos.avisar('Cambios guardados.');
  }

  /** El producto creado desde la lista: antes de añadirlo, su ventana de cantidad y descuentos. */
  protected alCrearProducto(p: Producto): void {
    this.nuevoProducto.set(null);
    this.pendiente.set(p.id);
  }

  /**
   * Al cerrar la ventana del producto nuevo se añade a la lista, marcado (en el carrito) y seleccionado: con sus datos si se
   * acepta; si no, con 1 unidad (o 1 Kg o 1 Lt).
   */
  protected anadirPendiente(datos: DatosElemento | null): void {
    const productoId = this.pendiente();
    this.pendiente.set(null);
    if (!productoId) return;
    const id = this.store.anadirALista(this.id(), productoId);
    if (datos) this.store.actualizarElemento(this.id(), id, datos);
    // Recién creado: se está comprando, así que entra marcado (en el carrito).
    this.store.marcarComprado(this.id(), id, true);
    this.seleccionar(id);
  }

  protected marcar(e: ElementoDetallado): void {
    if (e.pagado) return;
    this.store.marcarComprado(this.id(), e.id, !e.comprado);
    this.seleccionar(e.id);
  }

  private readonly botonPagar = viewChild<ElementRef<HTMLElement>>('botonPagar');
  private readonly confirmarPago = viewChild<ElementRef<HTMLElement>>('confirmarPago');
  private readonly botonNoPagar = viewChild<ElementRef<HTMLElement>>('botonNoPagar');
  /** Al desplazar la página la confirmación flotante se cierra (si no, quedaría lejos del botón). */
  private readonly cerrarAlDesplazar = () => this.cerrarConfirmacionPago();

  /** Muestra la confirmación flotante bajo el botón de comprados, alineada por la derecha con él. */
  protected preguntarPago(): void {
    const panel = this.confirmarPago()?.nativeElement;
    const boton = this.botonPagar()?.nativeElement;
    if (!panel || !boton || !this.totales().porPagar.length) return;
    panel.showPopover();
    const r = boton.getBoundingClientRect();
    const ancho = window.visualViewport?.width ?? window.innerWidth;
    const izquierda = Math.min(r.right - panel.offsetWidth, ancho - panel.offsetWidth - 8);
    panel.style.left = `${Math.max(8, izquierda)}px`;
    panel.style.top = `${r.bottom + 6}px`;
    this.botonNoPagar()?.nativeElement.focus();
  }

  protected cerrarConfirmacionPago(): void {
    const panel = this.confirmarPago()?.nativeElement;
    if (panel?.matches(':popover-open')) panel.hidePopover();
  }

  protected alCambiarConfirmacion(ev: Event): void {
    if ((ev as ToggleEvent).newState === 'open')
      window.addEventListener('scroll', this.cerrarAlDesplazar, { capture: true, passive: true });
    else window.removeEventListener('scroll', this.cerrarAlDesplazar, { capture: true });
  }

  /** Marca como pagados los productos del carrito (los que se ven): ya no se podrán quitar ni desmarcar. */
  protected pagar(): void {
    this.cerrarConfirmacionPago();
    const ids = this.totales().porPagar;
    if (!ids.length) return;
    const n = this.store.pagar(this.id(), ids);
    this.dialogos.avisar(`${n} producto(s) marcados como comprados.`);
  }

  protected quitar(e: ElementoDetallado): void {
    if (e.pagado) return;
    this.store.quitarDeLista(this.id(), e.id);
  }

  protected guardarDatos(datos: DatosLista): void {
    const modo = this.editando();
    this.editando.set(null);
    if (modo === 'editar') {
      this.store.actualizarLista(this.id(), datos);
      return;
    }
    const nueva = this.store.duplicarLista(this.id(), datos);
    this.dialogos.avisar(`Lista «${nueva.nombre}» creada.`);
    void this.router.navigate(['/listas', nueva.id]);
  }

  protected async cerrar(cerrada: boolean): Promise<void> {
    const l = this.lista()!;
    const r = this.resumen()!;
    const faltan = r.elementos - r.comprados;
    if (cerrada && faltan > 0) {
      const ok = await this.dialogos.confirmar({
        titulo: 'Marcar como hecha',
        mensaje: `Quedan ${faltan} producto(s) sin seleccionar para comprar. ¿Marcar la lista como hecha de todos modos?`,
        aceptar: 'Marcar como hecha',
      });
      if (!ok) return;
    }
    this.store.cerrarLista(l.id, cerrada);
    this.dialogos.avisar(
      cerrada ? 'Lista marcada como hecha.' : 'La lista vuelve a estar pendiente.',
    );
  }

  protected async borrar(): Promise<void> {
    const l = this.lista()!;
    const ok = await this.dialogos.confirmar({
      titulo: 'Borrar lista',
      mensaje: `¿Seguro que quieres borrar la lista «${l.nombre}»? Los productos no se borran.`,
      aceptar: 'Borrar lista',
      peligro: true,
    });
    if (!ok) return;
    this.store.borrarLista(l.id);
    this.dialogos.avisar(`Lista «${l.nombre}» borrada.`);
    this.navegacion.salir('/');
  }
}
