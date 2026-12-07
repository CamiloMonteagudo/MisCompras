import { Component, Injector, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatosStore, ElementoDetallado } from '../../core/datos.store';
import { DatosLista, Producto } from '../../core/modelos';
import { describirDescuentos, medidasConPrecio, preciosReferencia } from '../../core/utilidades';
import { AjusteLineas } from '../../shared/ajuste-lineas';
import { BotonVolver } from '../../shared/boton-volver';
import { NavegacionService } from '../../shared/navegacion.service';
import { DialogosService } from '../../shared/dialogos.service';
import { EurosPipe, FechaPipe, formatearEuros } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { OpcionSelector, Selector } from '../../shared/selector';
import { Tooltip } from '../../shared/tooltip';
import { ProductoForm } from '../productos/producto-form';
import { BuscadorProducto } from './buscador-producto';
import { ElegirProductos } from './elegir-productos';
import { DatosElemento, ElementoForm } from './elemento-form';
import { ListaForm } from './lista-form';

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
    FechaPipe,
    BuscadorProducto,
    ElegirProductos,
    ElementoForm,
    ListaForm,
    ProductoForm,
  ],
  templateUrl: './detalle-lista.page.html',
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
  protected readonly enLista = computed(() => new Set(this.elementos().map((e) => e.productoId)));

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
  /** Totales de lo que se ve (céntimos). */
  protected readonly totales = computed(() => {
    const t = { total: 0, comprado: 0, elementos: 0, comprados: 0 };
    for (const e of this.delComercio()) {
      t.elementos++;
      t.total += e.subtotal;
      if (e.comprado) {
        t.comprados++;
        t.comprado += e.subtotal;
      }
    }
    return t;
  });

  /** Los pendientes primero y los comprados al final (cada grupo en el orden en que se añadieron). */
  protected readonly ordenados = computed(() =>
    [...this.delComercio()].sort((a, b) => Number(a.comprado) - Number(b.comprado)),
  );

  /**
   * Tooltip del importe: precio por unidad, kilo y litro (los que apliquen) de lo que se paga, con todos
   * los descuentos (los del producto y el lote).
   */
  protected tooltipPrecios(e: ElementoDetallado): string {
    const r = preciosReferencia({ ...e.producto, precio: e.subtotal / e.unidades });
    return [
      r.unidad != null ? `${formatearEuros(r.unidad)} por unidad` : '',
      r.kilo != null ? `${formatearEuros(r.kilo)} por kilo` : '',
      r.litro != null ? `${formatearEuros(r.litro)} por litro` : '',
    ]
      .filter((t) => t)
      .join('\n');
  }

  /** Medidas con su precio de referencia («300 Gr 12,34 €/Kg»). */
  protected medidasDe(e: ElementoDetallado) {
    return medidasConPrecio(e.producto);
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

  /** El producto creado desde la lista se añade a ella. */
  protected alCrearProducto(p: Producto): void {
    this.nuevoProducto.set(null);
    this.seleccionar(this.store.anadirALista(this.id(), p.id));
    this.dialogos.avisar(`Producto «${p.nombre}» creado y añadido a la lista.`);
  }

  protected marcar(e: ElementoDetallado): void {
    this.store.marcarComprado(this.id(), e.id, !e.comprado);
    this.seleccionar(e.id);
  }

  protected quitar(e: ElementoDetallado): void {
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
        mensaje: `Quedan ${faltan} producto(s) sin marcar como comprados. ¿Marcar la lista como hecha de todos modos?`,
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
