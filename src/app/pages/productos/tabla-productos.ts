import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Producto } from '../../core/modelos';
import {
  describirFormato,
  diasHasta,
  estadoDescuento,
  preciosReferencia,
} from '../../core/utilidades';
import { DialogosService } from '../../shared/dialogos.service';
import { EurosPipe, FechaPipe } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { Precio } from '../../shared/precio';
import { ProductoForm } from './producto-form';

/**
 * Productos en filas (formato, comercio, precio y vigencia del descuento) con sus acciones: duplicar,
 * editar y borrar. La usan el catálogo de productos y el detalle de cada comercio.
 */
@Component({
  selector: 'app-tabla-productos',
  imports: [Precio, RouterLink, Icono, EurosPipe, FechaPipe, ProductoForm],
  template: `
    <div
      class="fila fila-cabecera fila-producto"
      [class.sin-comercio]="!mostrarComercio()"
      aria-hidden="true"
    >
      <span>Producto</span>
      @if (mostrarComercio()) {
        <span>Comercio</span>
      }
      <span class="num">Precio</span>
      <span>Descuento</span>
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
        <!-- Vigencia del descuento (vacía si el producto no tiene descuentos). -->
        <div class="celda-caducidad">
          @switch (estado(p)) {
            @case ('pendiente') {
              <span
                class="insignia"
                [title]="'El descuento se aplica desde el ' + (p.fechaIncorporacion | fecha)"
                >Desde {{ p.fechaIncorporacion | fecha }}</span
              >
            }
            @case ('caducado') {
              <span
                class="insignia insignia-mal"
                [title]="'El descuento caducó el ' + (p.fechaCaducidad | fecha)"
                >Caducado</span
              >
            }
            @case ('proximo') {
              <span
                class="insignia insignia-aviso"
                [title]="'El descuento caduca el ' + (p.fechaCaducidad | fecha)"
              >
                {{
                  diasPara(p) === 0
                    ? 'Caduca hoy'
                    : 'En ' + diasPara(p) + (diasPara(p) === 1 ? ' día' : ' días')
                }}
              </span>
            }
            @case ('vigente') {
              <span
                class="texto-suave"
                [title]="
                  p.fechaCaducidad
                    ? 'El descuento se aplica hasta el ' + (p.fechaCaducidad | fecha)
                    : 'El descuento no caduca'
                "
                >{{ p.fechaCaducidad ? 'Hasta ' + (p.fechaCaducidad | fecha) : 'Vigente' }}</span
              >
            }
          }
        </div>
        <div class="celda-acciones">
          <div class="acciones-escritorio">
            <button
              type="button"
              class="btn-icono accion-anadir"
              title="Duplicar (p. ej. para otro comercio)"
              (click)="duplicando.set(p)"
            >
              <app-icono nombre="duplicar" />
            </button>
            <button
              type="button"
              class="btn-icono accion-editar"
              title="Editar"
              (click)="editando.set(p)"
            >
              <app-icono nombre="editar" />
            </button>
            <button type="button" class="btn-icono peligro" title="Borrar" (click)="borrar(p)">
              <app-icono nombre="borrar" />
            </button>
          </div>
          <div class="acciones-movil">
            <button
              type="button"
              class="btn-icono menu-boton"
              title="Acciones"
              aria-label="Acciones"
              aria-haspopup="menu"
              [attr.aria-expanded]="menuAbierto() === p.id"
              (click)="alternarMenu(p.id)"
            >
              <app-icono nombre="mas" />
            </button>
            @if (menuAbierto() === p.id) {
              <div class="menu-acciones" role="menu">
                <button type="button" role="menuitem" (click)="duplicarDesdeMenu(p)">
                  <app-icono nombre="duplicar" /> Duplicar
                </button>
                <button type="button" role="menuitem" (click)="editarDesdeMenu(p)">
                  <app-icono nombre="editar" /> Editar
                </button>
                <button type="button" role="menuitem" class="peligro" (click)="borrarDesdeMenu(p)">
                  <app-icono nombre="borrar" /> Borrar
                </button>
              </div>
            }
          </div>
        </div>
      </div>
    } @empty {
      <ng-content />
    }

    @if (editando(); as p) {
      <app-producto-form [producto]="p" (cerrar)="editando.set(null)" (guardado)="alGuardar()" />
    }

    @if (duplicando(); as p) {
      <app-producto-form
        [inicial]="p"
        [duplicar]="true"
        (cerrar)="duplicando.set(null)"
        (guardado)="alDuplicar($event)"
      />
    }
  `,
  host: {
    class: 'tarjeta filas',
    '(document:click)': 'cerrarMenuSiFuera($event)',
    '(document:keydown.escape)': 'menuAbierto.set(null)',
  },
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
  /** Producto cuyo menú de acciones (tres puntos) está abierto en el móvil. */
  protected readonly menuAbierto = signal<string | null>(null);

  protected alternarMenu(id: string): void {
    this.menuAbierto.update((actual) => (actual === id ? null : id));
  }

  protected duplicarDesdeMenu(p: Producto): void {
    this.menuAbierto.set(null);
    this.duplicando.set(p);
  }

  protected editarDesdeMenu(p: Producto): void {
    this.menuAbierto.set(null);
    this.editando.set(p);
  }

  protected borrarDesdeMenu(p: Producto): void {
    this.menuAbierto.set(null);
    void this.borrar(p);
  }

  /** Cierra el menú al pulsar en cualquier sitio que no sea el propio menú. */
  protected cerrarMenuSiFuera(evento: Event): void {
    const destino = evento.target as HTMLElement | null;
    if (destino?.closest('.acciones-movil')) return;
    this.menuAbierto.set(null);
  }

  protected readonly formato = describirFormato;
  protected readonly referencias = preciosReferencia;
  protected readonly estado = estadoDescuento;

  protected diasPara(p: Producto): number {
    return p.fechaCaducidad ? diasHasta(p.fechaCaducidad) : 0;
  }

  protected alGuardar(): void {
    this.editando.set(null);
    this.dialogos.avisar('Cambios guardados.');
  }

  protected alDuplicar(p: Producto): void {
    this.duplicando.set(null);
    this.dialogos.avisar(
      `Copia de «${p.nombre}» creada en ${this.store.comercio(p.comercioId)?.nombre ?? 'su comercio'}.`,
    );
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
