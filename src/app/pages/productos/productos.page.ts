import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Producto } from '../../core/modelos';
import { DIAS_AVISO_CADUCIDAD, estadoDescuento, normalizar } from '../../core/utilidades';
import { BotonMenu } from '../../shared/boton-menu';
import { Icono } from '../../shared/icono';
import { OpcionSelector, Selector } from '../../shared/selector';
import { DialogosService } from '../../shared/dialogos.service';
import { ProductoForm } from './producto-form';
import { TablaProductos } from './tabla-productos';

/** Filtro por la vigencia hoy de los descuentos. */
type FiltroDescuento = 'todas' | 'vigentes' | 'proximos' | 'pendientes' | 'caducados' | 'sin-descuento';

/** Valor del filtro de categoría para los productos sin categoría. */
const SIN_CATEGORIA = 'sin';

/**
 * Catálogo de todos los productos: buscar y filtrar por comercio, categoría y descuento, y crear
 * productos (con el comercio del filtro propuesto).
 */
@Component({
  selector: 'app-productos-page',
  imports: [FormsModule, BotonMenu, Icono, Selector, TablaProductos, ProductoForm],
  templateUrl: './productos.page.html',
})
export class ProductosPage implements OnInit {
  /** Comercio por el que filtrar (parámetro `?comercio=` de la ruta). */
  readonly comercio = input<string>();
  /** Categoría o subcategoría por la que filtrar (parámetro `?categoria=`). */
  readonly categoria = input<string>();

  protected readonly store = inject(DatosStore);
  private readonly router = inject(Router);
  protected readonly diasAviso = DIAS_AVISO_CADUCIDAD;
  protected readonly sinCategoria = SIN_CATEGORIA;

  protected readonly busqueda = signal('');
  protected readonly descuento = signal<FiltroDescuento>('todas');
  protected readonly creando = signal(false);
  /** En el móvil los filtros están plegados hasta que se pulsan. */
  protected readonly filtrosAbiertos = signal(false);
  private readonly dialogos = inject(DialogosService);

  ngOnInit(): void {
    // Si se llega con filtros en la dirección, se muestran para que no queden ocultos.
    if (this.comercio() || this.categoria()) this.filtrosAbiertos.set(true);
  }

  protected readonly filtrados = computed(() => {
    const texto = normalizar(this.busqueda());
    const comercio = this.comercio();
    const descuento = this.descuento();
    const categoria = this.categoria();
    return this.store.productos().filter((p) => {
      if (texto && !normalizar(p.nombre).includes(texto)) return false;
      if (comercio && p.comercioId !== comercio) return false;
      if (
        categoria === SIN_CATEGORIA
          ? p.categoriaId
          : categoria && p.categoriaId !== categoria && p.subcategoriaId !== categoria
      ) {
        return false;
      }
      const estado = estadoDescuento(p);
      if (descuento === 'vigentes') return estado === 'vigente' || estado === 'proximo';
      if (descuento === 'pendientes') return estado === 'pendiente';
      if (descuento === 'caducados') return estado === 'caducado';
      if (descuento === 'proximos') return estado === 'proximo';
      if (descuento === 'sin-descuento') return estado === null;
      return true;
    });
  });

  protected readonly hayFiltro = computed(
    () =>
      !!this.busqueda() || !!this.comercio() || !!this.categoria() || this.descuento() !== 'todas',
  );

  protected readonly opcionesComercio = computed<OpcionSelector[]>(() => [
    { valor: '', texto: 'Todos los comercios' },
    ...this.store.comercios().map((c) => ({ valor: c.id, texto: c.nombre })),
  ]);

  protected readonly opcionesCategoria = computed<OpcionSelector[]>(() => {
    const opciones: OpcionSelector[] = [{ valor: '', texto: 'Todas las categorías' }];
    for (const c of this.store.categorias()) {
      opciones.push({ valor: c.id, texto: c.nombre });
      for (const s of c.subcategorias) {
        opciones.push({ valor: s.id, texto: `${c.nombre} › ${s.nombre}`, sangria: true });
      }
    }
    opciones.push({ valor: SIN_CATEGORIA, texto: 'Sin categoría' });
    return opciones;
  });

  protected readonly opcionesDescuento = computed<OpcionSelector[]>(() => [
    { valor: 'todas', texto: 'Cualquier descuento' },
    { valor: 'vigentes', texto: 'Descuento vigente hoy' },
    { valor: 'proximos', texto: `Descuento que caduca en ${this.diasAviso} días` },
    { valor: 'pendientes', texto: 'Descuento aún no vigente' },
    { valor: 'caducados', texto: 'Descuento caducado' },
    { valor: 'sin-descuento', texto: 'Sin descuento' },
  ]);

  /** Número de filtros puestos (se muestra en el botón «Filtros» del móvil). */
  protected readonly numFiltros = computed(
    () =>
      [
        !!this.busqueda(),
        !!this.comercio(),
        !!this.categoria(),
        this.descuento() !== 'todas',
      ].filter(Boolean).length,
  );

  protected elegirComercio(id: string): void {
    void this.router.navigate([], {
      queryParams: { comercio: id || null },
      queryParamsHandling: 'merge',
    });
  }

  protected elegirCategoria(id: string): void {
    void this.router.navigate([], {
      queryParams: { categoria: id || null },
      queryParamsHandling: 'merge',
    });
  }

  protected alCrear(p: Producto): void {
    this.creando.set(false);
    this.dialogos.avisar(`Producto «${p.nombre}» creado.`);
  }

  protected quitarFiltros(): void {
    this.busqueda.set('');
    this.descuento.set('todas');
    void this.router.navigate([], { queryParams: {} });
  }
}
