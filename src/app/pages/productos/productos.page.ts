import { Component, OnInit, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Producto } from '../../core/modelos';
import { normalizar } from '../../core/utilidades';
import { BotonVolver } from '../../shared/boton-volver';
import { Icono } from '../../shared/icono';
import { OpcionSelector, Selector } from '../../shared/selector';
import { SIN_CATEGORIA as SIN_CATEGORIA_SELECTOR, SelectorCategoria } from '../../shared/selector-categoria';
import { BuscadorProducto } from '../listas/buscador-producto';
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
  imports: [FormsModule, BotonVolver, Icono, Selector, SelectorCategoria, BuscadorProducto, TablaProductos, ProductoForm],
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
  /** Nombre propuesto al crear (lo escrito en el buscador con «Crear el producto…»). */
  protected readonly nombreNuevo = signal('');
  /** Producto elegido en el buscador: se abre su ficha. */
  protected readonly editando = signal<Producto | null>(null);
  private readonly buscador = viewChild(BuscadorProducto);

  /** Categoría y subcategoría del filtro (el selector de «Elegir productos»); van a `?categoria=`. */
  protected readonly controlCategoria = new FormControl<string | null>(null);
  protected readonly controlSubcategoria = new FormControl<string | null>(null);

  constructor() {
    // Mientras se copia la dirección al selector, sus cambios no vuelven a la dirección (si no, al abrir
    // la página antes de cargar las categorías se perdería el filtro).
    let sincronizando = false;
    // De la dirección al selector: la categoría, o la subcategoría con su categoría.
    effect(() => {
      const id = this.categoria() ?? null;
      let categoria: string | null = null;
      let subcategoria: string | null = null;
      if (id === SIN_CATEGORIA) categoria = SIN_CATEGORIA_SELECTOR;
      else if (id) {
        const padre = this.store.categorias().find((c) => c.id === id || c.subcategorias.some((s) => s.id === id));
        categoria = padre?.id ?? null;
        subcategoria = padre && padre.id !== id ? id : null;
      }
      // Con aviso: el selector se entera por los eventos de sus controles.
      untracked(() => {
        sincronizando = true;
        this.controlCategoria.setValue(categoria);
        this.controlSubcategoria.setValue(subcategoria);
        sincronizando = false;
      });
    });
    // Del selector a la dirección: una vez cambiados los dos controles, y solo si es otra.
    let pendiente = false;
    const alCambiar = () => {
      if (pendiente || sincronizando) return;
      pendiente = true;
      queueMicrotask(() => {
        pendiente = false;
        const c = this.controlCategoria.value;
        const destino = c === SIN_CATEGORIA_SELECTOR ? SIN_CATEGORIA : (this.controlSubcategoria.value ?? c ?? '');
        if ((this.categoria() ?? '') !== destino) this.elegirCategoria(destino);
      });
    };
    this.controlCategoria.valueChanges.pipe(takeUntilDestroyed()).subscribe(alCambiar);
    this.controlSubcategoria.valueChanges.pipe(takeUntilDestroyed()).subscribe(alCambiar);
  }
  /** En el móvil los filtros están plegados hasta que se pulsan. */
  protected readonly filtrosAbiertos = signal(false);
  protected readonly dialogos = inject(DialogosService);

  ngOnInit(): void {
    // Si se llega con filtros en la dirección, se muestran para que no queden ocultos.
    if (this.comercio() || this.categoria()) this.filtrosAbiertos.set(true);
  }

  /** Los que cumplen el comercio y la categoría (entre ellos busca el buscador). */
  protected readonly sinBusqueda = computed(() => this.filtrar(''));

  protected readonly filtrados = computed(() => this.filtrar(this.busqueda()));

  private filtrar(busqueda: string): Producto[] {
    const texto = normalizar(busqueda);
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
  }

  protected readonly hayFiltro = computed(
    () =>
      !!this.busqueda() || !!this.comercio() || !!this.categoria(),
  );

  protected readonly opcionesComercio = computed<OpcionSelector[]>(() => [
    { valor: '', texto: 'Todos los comercios' },
    ...this.store.comercios().map((c) => ({ valor: c.id, texto: c.nombre })),
  ]);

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
    this.buscador()?.limpiar(false);
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }
}
