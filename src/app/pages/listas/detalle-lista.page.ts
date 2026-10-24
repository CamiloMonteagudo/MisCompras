import { Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DatosStore, ElementoDetallado } from '../../core/datos.store';
import { Comercio, DatosLista, Producto } from '../../core/modelos';
import { describirFormato } from '../../core/utilidades';
import { BotonMenu } from '../../shared/boton-menu';
import { DialogosService } from '../../shared/dialogos.service';
import { EurosPipe, FechaPipe } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { PreferenciasService } from '../../shared/preferencias.service';
import { ProductoForm } from '../productos/producto-form';
import { BuscadorProducto } from './buscador-producto';
import { ListaForm } from './lista-form';

/** Elementos de un mismo comercio, con lo que suman. */
interface GrupoComercio {
  comercio: Comercio | null;
  elementos: ElementoDetallado[];
  total: number;
}

/** Una lista de la compra: sus productos agrupados por comercio, para prepararla y hacerla. */
@Component({
  selector: 'app-detalle-lista-page',
  imports: [RouterLink, BotonMenu, Icono, EurosPipe, FechaPipe, BuscadorProducto, ProductoForm, ListaForm],
  templateUrl: './detalle-lista.page.html',
})
export class DetalleListaPage {
  /** Id de la lista (parámetro de la ruta). */
  readonly id = input.required<string>();

  protected readonly store = inject(DatosStore);
  protected readonly prefs = inject(PreferenciasService);
  private readonly dialogos = inject(DialogosService);
  private readonly router = inject(Router);
  private readonly buscador = viewChild(BuscadorProducto);

  protected readonly lista = computed(() => this.store.lista(this.id()));
  protected readonly resumen = computed(() => this.store.resumenes().get(this.id()) ?? null);
  protected readonly elementos = computed(() => {
    const l = this.lista();
    return l ? this.store.elementosDe(l) : [];
  });
  protected readonly enLista = computed(() => new Set(this.elementos().map((e) => e.productoId)));

  /** Por comercio (por nombre; «Sin comercio» al final). Dentro, los pendientes primero. */
  protected readonly grupos = computed<GrupoComercio[]>(() => {
    const ocultar = this.prefs.ocultarComprados();
    const grupos = new Map<string, GrupoComercio>();
    for (const e of this.elementos()) {
      const clave = e.comercio?.id ?? '';
      const g = grupos.get(clave) ?? { comercio: e.comercio, elementos: [], total: 0 };
      grupos.set(clave, g);
      g.total += e.subtotal ?? 0;
      if (!(ocultar && e.comprado)) g.elementos.push(e);
    }
    return [...grupos.values()]
      .filter((g) => g.elementos.length)
      .map((g) => ({ ...g, elementos: [...g.elementos].sort((a, b) => Number(a.comprado) - Number(b.comprado)) }))
      .sort((a, b) =>
        !a.comercio ? 1 : !b.comercio ? -1 : a.comercio.nombre.localeCompare(b.comercio.nombre, 'es'),
      );
  });

  protected readonly formato = describirFormato;
  /** Ventana abierta: datos de la lista, repetirla o crear un producto con ese nombre. */
  protected readonly editando = signal<'editar' | 'duplicar' | null>(null);
  protected readonly nuevoProducto = signal<string | null>(null);

  protected anadir(p: Producto): void {
    const l = this.lista()!;
    const ya = l.elementos.some((e) => e.productoId === p.id);
    this.store.anadirALista(l.id, p.id);
    if (ya) this.dialogos.avisar(`«${p.nombre}»: una unidad más.`);
  }

  protected alCrearProducto(p: Producto): void {
    this.nuevoProducto.set(null);
    this.store.anadirALista(this.lista()!.id, p.id);
    this.buscador()?.limpiar();
  }

  protected unidades(e: ElementoDetallado, cambio: number): void {
    this.store.cambiarUnidades(this.id(), e.id, e.unidades + cambio);
  }

  protected escribirUnidades(e: ElementoDetallado, valor: string): void {
    const n = Number(valor);
    if (Number.isInteger(n) && n >= 1) this.store.cambiarUnidades(this.id(), e.id, n);
  }

  protected marcar(e: ElementoDetallado): void {
    this.store.marcarComprado(this.id(), e.id, !e.comprado);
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
    this.dialogos.avisar(cerrada ? 'Lista marcada como hecha.' : 'La lista vuelve a estar pendiente.');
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
    void this.router.navigate(['/']);
  }
}
