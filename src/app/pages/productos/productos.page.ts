import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { DIAS_AVISO_CADUCIDAD, estadoCaducidad, normalizar } from '../../core/utilidades';
import { BotonMenu } from '../../shared/boton-menu';
import { Icono } from '../../shared/icono';
import { TablaProductos } from './tabla-productos';

type FiltroCaducidad = 'todas' | 'caducados' | 'proximos' | 'sin-fecha';

/**
 * Catálogo de todos los productos: buscar y filtrar por comercio y caducidad. Los productos se crean
 * dentro de su comercio (pantalla del comercio).
 */
@Component({
  selector: 'app-productos-page',
  imports: [FormsModule, RouterLink, BotonMenu, Icono, TablaProductos],
  templateUrl: './productos.page.html',
})
export class ProductosPage {
  /** Comercio por el que filtrar (parámetro `?comercio=` de la ruta). */
  readonly comercio = input<string>();

  protected readonly store = inject(DatosStore);
  private readonly router = inject(Router);
  protected readonly diasAviso = DIAS_AVISO_CADUCIDAD;

  protected readonly busqueda = signal('');
  protected readonly caducidad = signal<FiltroCaducidad>('todas');

  protected readonly filtrados = computed(() => {
    const texto = normalizar(this.busqueda());
    const comercio = this.comercio();
    const caducidad = this.caducidad();
    return this.store.productos().filter((p) => {
      if (texto && !normalizar(p.nombre).includes(texto)) return false;
      if (comercio && p.comercioId !== comercio) return false;
      const estado = estadoCaducidad(p);
      if (caducidad === 'caducados') return estado === 'caducado';
      if (caducidad === 'proximos') return estado === 'proximo';
      if (caducidad === 'sin-fecha') return estado === null;
      return true;
    });
  });

  protected readonly hayFiltro = computed(() => !!this.busqueda() || !!this.comercio() || this.caducidad() !== 'todas');

  protected elegirComercio(id: string): void {
    void this.router.navigate([], { queryParams: { comercio: id || null } });
  }

  protected quitarFiltros(): void {
    this.busqueda.set('');
    this.caducidad.set('todas');
    this.elegirComercio('');
  }
}
