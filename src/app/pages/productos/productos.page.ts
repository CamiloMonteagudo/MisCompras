import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { DatosProducto, ListaCompra, Producto } from '../../core/modelos';
import {
  DIAS_AVISO_CADUCIDAD,
  describirFormato,
  diasHasta,
  estadoCaducidad,
  normalizar,
  preciosReferencia,
} from '../../core/utilidades';
import { BotonMenu } from '../../shared/boton-menu';
import { DialogosService } from '../../shared/dialogos.service';
import { EurosPipe, FechaPipe } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { AnadirALista } from '../listas/anadir-a-lista';
import { ProductoForm } from './producto-form';

type FiltroCaducidad = 'todas' | 'caducados' | 'proximos' | 'sin-fecha';

/** Valor del filtro de comercio para los productos sin comercio. */
const SIN_COMERCIO = 'ninguno';

/** Catálogo de productos: buscar, filtrar por comercio y caducidad, crear, editar y añadir a listas. */
@Component({
  selector: 'app-productos-page',
  imports: [FormsModule, RouterLink, BotonMenu, Icono, EurosPipe, FechaPipe, ProductoForm, AnadirALista],
  templateUrl: './productos.page.html',
})
export class ProductosPage {
  /** Comercio por el que filtrar (parámetro `?comercio=` de la ruta). */
  readonly comercio = input<string>();

  protected readonly store = inject(DatosStore);
  private readonly dialogos = inject(DialogosService);
  private readonly router = inject(Router);
  protected readonly sinComercio = SIN_COMERCIO;
  protected readonly diasAviso = DIAS_AVISO_CADUCIDAD;

  protected readonly busqueda = signal('');
  protected readonly caducidad = signal<FiltroCaducidad>('todas');
  /** Formulario abierto: 'nuevo' o el producto que se edita. */
  protected readonly editando = signal<Producto | 'nuevo' | null>(null);
  protected readonly anadiendo = signal<Producto | null>(null);

  protected readonly filtrados = computed(() => {
    const texto = normalizar(this.busqueda());
    const comercio = this.comercio();
    const caducidad = this.caducidad();
    return this.store.productos().filter((p) => {
      if (texto && !normalizar(p.nombre).includes(texto)) return false;
      if (comercio && (p.comercioId ?? SIN_COMERCIO) !== comercio) return false;
      const estado = estadoCaducidad(p);
      if (caducidad === 'caducados') return estado === 'caducado';
      if (caducidad === 'proximos') return estado === 'proximo';
      if (caducidad === 'sin-fecha') return estado === null;
      return true;
    });
  });

  protected readonly hayFiltro = computed(() => !!this.busqueda() || !!this.comercio() || this.caducidad() !== 'todas');

  /** Valores propuestos al crear: el comercio que se está viendo. */
  protected readonly inicial = computed<Partial<DatosProducto>>(() => {
    const c = this.comercio();
    return c && c !== SIN_COMERCIO ? { comercioId: c } : {};
  });

  protected formato = describirFormato;
  protected referencias = preciosReferencia;
  protected estado = estadoCaducidad;

  protected diasPara(p: Producto): number {
    return p.fechaCaducidad ? diasHasta(p.fechaCaducidad) : 0;
  }

  protected elegirComercio(id: string): void {
    void this.router.navigate([], { queryParams: { comercio: id || null } });
  }

  protected quitarFiltros(): void {
    this.busqueda.set('');
    this.caducidad.set('todas');
    this.elegirComercio('');
  }

  protected alGuardar(p: Producto, nuevo: boolean): void {
    this.editando.set(null);
    this.dialogos.avisar(nuevo ? `Producto «${p.nombre}» creado.` : 'Cambios guardados.');
  }

  protected alAnadir(p: Producto, l: ListaCompra): void {
    this.anadiendo.set(null);
    this.dialogos.avisar(`«${p.nombre}» añadido a «${l.nombre}».`);
  }

  protected async borrar(p: Producto): Promise<void> {
    const n = this.store.listasPorProducto().get(p.id) ?? 0;
    const ok = await this.dialogos.confirmar({
      titulo: 'Borrar producto',
      mensaje:
        `¿Seguro que quieres borrar «${p.nombre}»?` +
        (n > 0 ? `\n\nSe quitará de ${n} lista(s) de la compra.` : ''),
      aceptar: 'Borrar producto',
      peligro: true,
    });
    if (!ok) return;
    this.store.borrarProducto(p.id);
    this.dialogos.avisar(`Producto «${p.nombre}» borrado.`);
  }
}
