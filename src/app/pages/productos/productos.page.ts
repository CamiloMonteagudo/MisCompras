import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Producto } from '../../core/modelos';
import { normalizar } from '../../core/utilidades';
import { BotonVolver } from '../../shared/boton-volver';
import { Icono } from '../../shared/icono';
import { OpcionSelector, Selector } from '../../shared/selector';
import { DialogosService } from '../../shared/dialogos.service';
import { ProductoForm } from './producto-form';
import { TablaProductos } from './tabla-productos';

/** Valor del filtro de categoría para los productos sin categoría. */
const SIN_CATEGORIA = 'sin';

/**
 * Catálogo de todos los productos: buscar y filtrar por comercio, y categoría, y crear
 * productos (con el comercio del filtro propuesto).
 */
@Component({
  selector: 'app-productos-page',
  imports: [FormsModule, BotonVolver, Icono, Selector, TablaProductos, ProductoForm],
  templateUrl: './productos.page.html',
})
export class ProductosPage implements OnInit {
  /** Comercio por el que filtrar (parámetro `?comercio=` de la ruta). */
  readonly comercio = input<string>();
  /** Categoría o subcategoría por la que filtrar (parámetro `?categoria=`). */
  readonly categoria = input<string>();

  protected readonly store = inject(DatosStore);
  private readonly router = inject(Router);
  protected readonly sinCategoria = SIN_CATEGORIA;

  protected readonly busqueda = signal('');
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
      return true;
    });
  });

  protected readonly hayFiltro = computed(
    () =>
      !!this.busqueda() || !!this.comercio() || !!this.categoria(),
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

  /** Número de filtros puestos (se muestra en el botón «Filtros» del móvil). */
  protected readonly numFiltros = computed(
    () =>
      [
        !!this.busqueda(),
        !!this.comercio(),
        !!this.categoria(),
      ].filter(Boolean).length,
  );

  protected elegirComercio(id: string): void {
    void this.router.navigate([], {
      queryParams: { comercio: id || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected elegirCategoria(id: string): void {
    void this.router.navigate([], {
      queryParams: { categoria: id || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected alCrear(p: Producto): void {
    this.creando.set(false);
    this.dialogos.avisar(`Producto «${p.nombre}» creado.`);
  }

  protected quitarFiltros(): void {
    this.busqueda.set('');
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }
}
