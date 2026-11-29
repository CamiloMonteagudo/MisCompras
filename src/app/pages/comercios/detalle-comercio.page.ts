import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Producto } from '../../core/modelos';
import { normalizar } from '../../core/utilidades';
import { BotonMenu } from '../../shared/boton-menu';
import { DialogosService } from '../../shared/dialogos.service';
import { Icono } from '../../shared/icono';
import { ProductoForm } from '../productos/producto-form';
import { TablaProductos } from '../productos/tabla-productos';
import { borrarComercio } from './borrar-comercio';
import { ComercioForm } from './comercio-form';

/** Un comercio con sus productos: aquí se crean los productos. */
@Component({
  selector: 'app-detalle-comercio-page',
  imports: [FormsModule, RouterLink, BotonMenu, Icono, ProductoForm, TablaProductos, ComercioForm],
  template: `
    @if (comercio(); as c) {
      <header class="pagina-cabecera">
        <div class="cabecera-texto">
          <div class="titulo-con-atras">
            <app-boton-menu />
            <a
              class="btn-atras"
              routerLink="/comercios"
              title="Volver a los comercios"
              aria-label="Volver a los comercios"
            >
              <app-icono nombre="atras" />
            </a>
            <h1>{{ c.nombre }}</h1>
          </div>
          @if (c.direccion || c.notas) {
            <p class="subtitulo">
              {{ c.direccion }}
              @if (c.direccion && c.notas) {
                ·
              }
              {{ c.notas }}
            </p>
          }
        </div>
        <div class="cabecera-acciones">
          <button
            type="button"
            class="btn btn-primario"
            title="Nuevo producto"
            aria-label="Nuevo producto"
            (click)="creando.set(true)"
          >
            <app-icono nombre="nuevo" /><span class="etiqueta-boton">Nuevo producto</span>
          </button>
          <button
            type="button"
            class="btn-icono accion-editar"
            title="Editar comercio"
            (click)="editando.set(true)"
          >
            <app-icono nombre="editar" />
          </button>
          <button
            type="button"
            class="btn-icono peligro"
            title="Borrar comercio"
            (click)="borrar()"
          >
            <app-icono nombre="borrar" />
          </button>
        </div>
      </header>

      @if (productos().length) {
        @if (productos().length > 5) {
          <div class="barra-filtros">
            <label class="buscador">
              <app-icono nombre="buscar" />
              <input
                type="search"
                placeholder="Buscar en {{ c.nombre }}"
                aria-label="Buscar producto"
                [ngModel]="busqueda()"
                (ngModelChange)="busqueda.set($event)"
              />
            </label>
          </div>
        }
        <app-tabla-productos [productos]="filtrados()" [mostrarComercio]="false">
          <div class="vacio-tabla">Ningún producto contiene «{{ busqueda() }}».</div>
        </app-tabla-productos>
        <p class="pista">{{ productos().length }} producto(s).</p>
      } @else {
        <div class="vacio">
          <div class="vacio-icono"><app-icono nombre="producto" /></div>
          <h2>{{ c.nombre }} aún no tiene productos</h2>
          <p>
            Añade los productos que compras aquí, con su formato y su precio. Después podrás
            asignarlos a tus listas de la compra.
          </p>
          <button type="button" class="btn btn-primario" (click)="creando.set(true)">
            Añadir el primer producto
          </button>
        </div>
      }

      @if (creando()) {
        <app-producto-form
          [inicial]="{ comercioId: c.id }"
          (cerrar)="creando.set(false)"
          (guardado)="alCrear($event)"
        />
      }
      @if (editando()) {
        <app-comercio-form
          [comercio]="c"
          (cerrar)="editando.set(false)"
          (guardado)="editando.set(false)"
        />
      }
    } @else {
      <div class="estado-centro">
        <h2>Este comercio no existe</h2>
        <p>Puede que se haya borrado.</p>
        <a class="btn" routerLink="/comercios">Volver a los comercios</a>
      </div>
    }
  `,
})
export class DetalleComercioPage {
  /** Id del comercio (parámetro de la ruta). */
  readonly id = input.required<string>();

  protected readonly store = inject(DatosStore);
  private readonly dialogos = inject(DialogosService);
  private readonly router = inject(Router);

  protected readonly comercio = computed(() => this.store.comercio(this.id()));
  protected readonly productos = computed(() => this.store.productosDe(this.id()));
  protected readonly busqueda = signal('');
  protected readonly filtrados = computed(() => {
    const t = normalizar(this.busqueda());
    return t ? this.productos().filter((p) => normalizar(p.nombre).includes(t)) : this.productos();
  });
  protected readonly creando = signal(false);
  protected readonly editando = signal(false);

  protected alCrear(p: Producto): void {
    this.creando.set(false);
    this.dialogos.avisar(`Producto «${p.nombre}» creado.`);
  }

  protected async borrar(): Promise<void> {
    if (await borrarComercio(this.store, this.dialogos, this.comercio()!))
      void this.router.navigate(['/comercios']);
  }
}
