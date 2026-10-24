import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Comercio } from '../../core/modelos';
import { BotonMenu } from '../../shared/boton-menu';
import { DialogosService } from '../../shared/dialogos.service';
import { Icono } from '../../shared/icono';
import { ComercioForm } from './comercio-form';

/** Comercios: agrupan los productos que se compran en cada uno. */
@Component({
  selector: 'app-comercios-page',
  imports: [RouterLink, BotonMenu, Icono, ComercioForm],
  template: `
    <header class="pagina-cabecera">
      <div>
        <div class="cabecera-titulo">
          <app-boton-menu />
          <h1>Comercios</h1>
        </div>
        <p class="subtitulo">Los comercios agrupan los productos que compras en cada uno.</p>
      </div>
      <button type="button" class="btn btn-primario" (click)="editando.set('nuevo')">
        <app-icono nombre="nuevo" /> Nuevo comercio
      </button>
    </header>

    @if (store.comercios().length) {
      <div class="tarjeta filas">
        @for (c of store.comercios(); track c.id) {
          <div class="fila fila-comercio">
            <a class="celda-nombre enlace-fila" routerLink="/productos" [queryParams]="{ comercio: c.id }"
               title="Ver sus productos">
              <span class="negrita">{{ c.nombre }}</span>
              @if (c.direccion) {
                <span class="texto-suave detalle">{{ c.direccion }}</span>
              }
            </a>
            <span class="texto-suave">{{ productos(c.id) }} producto(s)</span>
            <div class="celda-acciones">
              <button type="button" class="btn-icono accion-editar" title="Editar" (click)="editando.set(c)">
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
        <h2>Aún no hay comercios</h2>
        <p>Añade los sitios donde compras: supermercados, mercados, tiendas online… También puedes crearlos desde la ficha de un producto.</p>
        <button type="button" class="btn btn-primario" (click)="editando.set('nuevo')">Crear el primer comercio</button>
      </div>
    }

    @if (editando(); as e) {
      <app-comercio-form [comercio]="e === 'nuevo' ? null : e" (cerrar)="editando.set(null)"
                         (guardado)="alGuardar($event, e === 'nuevo')" />
    }
  `,
})
export class ComerciosPage {
  protected readonly store = inject(DatosStore);
  private readonly dialogos = inject(DialogosService);
  protected readonly editando = signal<Comercio | 'nuevo' | null>(null);

  protected productos(id: string): number {
    return this.store.productosPorComercio().get(id) ?? 0;
  }

  protected alGuardar(c: Comercio, nuevo: boolean): void {
    this.editando.set(null);
    this.dialogos.avisar(nuevo ? `Comercio «${c.nombre}» creado.` : 'Cambios guardados.');
  }

  protected async borrar(c: Comercio): Promise<void> {
    const n = this.productos(c.id);
    const ok = await this.dialogos.confirmar({
      titulo: 'Borrar comercio',
      mensaje:
        `¿Seguro que quieres borrar «${c.nombre}»?` +
        (n > 0 ? `\n\nSus ${n} producto(s) no se borran: quedan sin comercio.` : ''),
      aceptar: 'Borrar comercio',
      peligro: true,
    });
    if (!ok) return;
    this.store.borrarComercio(c.id);
    this.dialogos.avisar(`Comercio «${c.nombre}» borrado.`);
  }
}
