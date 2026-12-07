import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Comercio } from '../../core/modelos';
import { BotonVolver } from '../../shared/boton-volver';
import { DialogosService } from '../../shared/dialogos.service';
import { Icono } from '../../shared/icono';
import { borrarComercio } from './borrar-comercio';
import { ComercioForm } from './comercio-form';

/** Comercios: el primer paso. Cada uno tiene sus productos, que se crean dentro de él. */
@Component({
  selector: 'app-comercios-page',
  imports: [RouterLink, BotonVolver, Icono, ComercioForm],
  template: `
    <header class="pagina-cabecera">
      <div>
        <div class="cabecera-titulo">
          <app-boton-volver />
          <h1>Comercios</h1>
        </div>
        <p class="subtitulo">Entra en un comercio para añadirle los productos que compras en él.</p>
      </div>
      <button
        type="button"
        class="btn btn-primario"
        title="Nuevo comercio"
        aria-label="Nuevo comercio"
        (click)="editando.set('nuevo')"
      >
        <app-icono nombre="nuevo" /><span class="etiqueta-boton">Nuevo comercio</span>
      </button>
    </header>

    @if (store.comercios().length) {
      <div class="tarjeta filas">
        @for (c of store.comercios(); track c.id) {
          <div class="fila fila-comercio">
            <a
              class="celda-nombre enlace-fila"
              [routerLink]="['/comercios', c.id]"
              title="Ver y añadir sus productos"
            >
              <span class="negrita">{{ c.nombre }}</span>
              @if (c.direccion) {
                <span class="texto-suave detalle">{{ c.direccion }}</span>
              }
            </a>
            <a class="texto-suave enlace-suave" [routerLink]="['/comercios', c.id]"
              >{{ productos(c.id) }} producto(s)</a
            >
            <div class="celda-acciones">
              <button
                type="button"
                class="btn-icono accion-editar"
                title="Editar"
                (click)="editando.set(c)"
              >
                <app-icono nombre="editar" />
              </button>
              <button type="button" class="btn-icono peligro" title="Borrar" (click)="borrar(c)">
                <app-icono nombre="borrar" />
              </button>
            </div>
          </div>
        }
      </div>
    } @else {
      <div class="vacio">
        <div class="vacio-icono"><app-icono nombre="tienda" /></div>
        <h2>Empieza por los comercios</h2>
        <p>
          Añade los sitios donde compras (supermercados, mercados, tiendas online…). Dentro de cada
          uno crearás sus productos, y después los asignarás a tus listas de la compra.
        </p>
        <button type="button" class="btn btn-primario" (click)="editando.set('nuevo')">
          Crear el primer comercio
        </button>
      </div>
    }

    @if (editando(); as e) {
      <app-comercio-form
        [comercio]="e === 'nuevo' ? null : e"
        (cerrar)="editando.set(null)"
        (guardado)="alGuardar($event, e === 'nuevo')"
      />
    }
  `,
})
export class ComerciosPage {
  protected readonly store = inject(DatosStore);
  private readonly dialogos = inject(DialogosService);
  private readonly router = inject(Router);
  protected readonly editando = signal<Comercio | 'nuevo' | null>(null);

  protected productos(id: string): number {
    return this.store.productosPorComercio().get(id) ?? 0;
  }

  /** Al crear un comercio se entra en él, para añadirle productos. */
  protected alGuardar(c: Comercio, nuevo: boolean): void {
    this.editando.set(null);
    if (!nuevo) return this.dialogos.avisar('Cambios guardados.');
    this.dialogos.avisar(`Comercio «${c.nombre}» creado. Añádele sus productos.`);
    void this.router.navigate(['/comercios', c.id]);
  }

  protected borrar(c: Comercio): void {
    void borrarComercio(this.store, this.dialogos, c);
  }
}
