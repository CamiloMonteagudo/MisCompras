import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Producto } from '../../core/modelos';
import { describirFormato, diasHasta, estadoCaducidad, preciosReferencia } from '../../core/utilidades';
import { DialogosService } from '../../shared/dialogos.service';
import { EurosPipe, FechaPipe } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { Precio } from '../../shared/precio';
import { ProductoForm } from './producto-form';

/**
 * Productos en filas (formato, comercio, precio y caducidad) con sus acciones: duplicar, editar y
 * borrar. La usan el catálogo de productos y el detalle de cada comercio.
 */
@Component({
  selector: 'app-tabla-productos',
  imports: [Precio, RouterLink, Icono, EurosPipe, FechaPipe, ProductoForm],
  template: `
    <div class="fila fila-cabecera fila-producto" [class.sin-comercio]="!mostrarComercio()" aria-hidden="true">
      <span>Producto</span>
      @if (mostrarComercio()) {
        <span>Comercio</span>
      }
      <span class="num">Precio</span>
      <span>Caducidad</span>
      <span></span>
    </div>
    @for (p of productos(); track p.id) {
      @let r = referencias(p);
      <div class="fila fila-producto" [class.sin-comercio]="!mostrarComercio()">
        <div class="celda-nombre">
          <span class="negrita">{{ p.nombre }}</span>
          <span class="texto-suave detalle">
            {{ formato(p) }}
            @if (store.rutaCategoria(p); as ruta) {
              @if (formato(p)) {
                ·
              }
              {{ ruta }}
            }
          </span>
        </div>
        @if (mostrarComercio()) {
          <div class="celda-comercio texto-cortado">
            @if (store.comercio(p.comercioId); as c) {
              <a [routerLink]="['/comercios', c.id]" class="enlace-suave">{{ c.nombre }}</a>
            }
          </div>
        }
        <div class="celda-precio num">
          <app-precio [producto]="p" />
          @if (r.unidad != null) {
            <span class="texto-suave detalle">{{ r.unidad | euros }}/ud</span>
          } @else if (r.kilo != null) {
            <span class="texto-suave detalle">{{ r.kilo | euros }}/kg</span>
          } @else if (r.litro != null) {
            <span class="texto-suave detalle">{{ r.litro | euros }}/l</span>
          }
        </div>
        <div class="celda-caducidad">
          @switch (estado(p)) {
            @case ('caducado') {
              <span class="insignia insignia-mal" [title]="'Caducó el ' + (p.fechaCaducidad | fecha)">Caducado</span>
            }
            @case ('proximo') {
              <span class="insignia insignia-aviso" [title]="'Caduca el ' + (p.fechaCaducidad | fecha)">
                {{ diasPara(p) === 0 ? 'Caduca hoy' : 'En ' + diasPara(p) + (diasPara(p) === 1 ? ' día' : ' días') }}
              </span>
            }
            @case ('vigente') {
              <span class="texto-suave">{{ p.fechaCaducidad | fecha }}</span>
            }
          }
        </div>
        <div class="celda-acciones">
          <button type="button" class="btn-icono accion-anadir" title="Duplicar (p. ej. para otro comercio)" (click)="duplicando.set(p)">
            <app-icono nombre="duplicar" />
          </button>
          <button type="button" class="btn-icono accion-editar" title="Editar" (click)="editando.set(p)">
            <app-icono nombre="editar" />
          </button>
          <button type="button" class="btn-icono peligro" title="Borrar" (click)="borrar(p)">
            <app-icono nombre="borrar" />
          </button>
        </div>
      </div>
    } @empty {
      <ng-content />
    }

    @if (editando(); as p) {
      <app-producto-form [producto]="p" (cerrar)="editando.set(null)" (guardado)="alGuardar()" />
    }

    @if (duplicando(); as p) {
      <app-producto-form [inicial]="p" [duplicar]="true" (cerrar)="duplicando.set(null)" (guardado)="alDuplicar($event)" />
    }
  `,
  host: { class: 'tarjeta filas' },
})
export class TablaProductos {
  readonly productos = input.required<Producto[]>();
  /** Columna del comercio (no hace falta dentro de un comercio). */
  readonly mostrarComercio = input(true);

  protected readonly store = inject(DatosStore);
  private readonly dialogos = inject(DialogosService);
  protected readonly editando = signal<Producto | null>(null);
  /** Producto del que se está creando una copia (que puede ser de otro comercio). */
  protected readonly duplicando = signal<Producto | null>(null);

  protected readonly formato = describirFormato;
  protected readonly referencias = preciosReferencia;
  protected readonly estado = estadoCaducidad;

  protected diasPara(p: Producto): number {
    return p.fechaCaducidad ? diasHasta(p.fechaCaducidad) : 0;
  }

  protected alGuardar(): void {
    this.editando.set(null);
    this.dialogos.avisar('Cambios guardados.');
  }

  protected alDuplicar(p: Producto): void {
    this.duplicando.set(null);
    this.dialogos.avisar(`Copia de «${p.nombre}» creada en ${this.store.comercio(p.comercioId)?.nombre ?? 'su comercio'}.`);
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
