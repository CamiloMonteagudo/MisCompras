import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { ListaCompra } from '../../core/modelos';
import { describirFormato, normalizar } from '../../core/utilidades';
import { EurosPipe } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { Modal } from '../../shared/modal';

/**
 * Asignar productos a una lista: todos los productos agrupados por comercio, con una casilla cada uno
 * (marcados los que ya están en la lista). Al aceptar se añaden los marcados y se quitan los desmarcados.
 */
@Component({
  selector: 'app-elegir-productos',
  imports: [Modal, Icono, EurosPipe, RouterLink],
  template: `
    <app-modal titulo="Productos de la lista" (cerrar)="cerrar.emit()">
      <div class="modal-contenido">
        <label class="buscador elegir-buscador">
          <app-icono nombre="buscar" />
          <input type="search" placeholder="Buscar producto" aria-label="Buscar producto" autofocus
                 [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
        </label>
        @for (g of grupos(); track g.comercio.id) {
          <section class="elegir-grupo">
            <header class="elegir-comercio">
              <app-icono nombre="tienda" />
              <span>{{ g.comercio.nombre }}</span>
              <button type="button" class="btn-enlace" (click)="marcarTodos(g.ids, !todosMarcados(g.ids))">
                {{ todosMarcados(g.ids) ? 'Ninguno' : 'Todos' }}
              </button>
            </header>
            @for (p of g.productos; track p.id) {
              <label class="casilla elegir-producto">
                <input type="checkbox" [checked]="elegidos().has(p.id)" (change)="alternar(p.id)" />
                <span class="celda-nombre">
                  <span>{{ p.nombre }}</span>
                  <span class="texto-suave detalle">{{ formato(p) }}</span>
                </span>
                @if (p.precio != null) {
                  <span class="importe texto-suave">{{ p.precio | euros }}</span>
                }
              </label>
            }
          </section>
        } @empty {
          <p class="texto-suave">
            @if (store.productos().length) {
              Ningún producto contiene «{{ busqueda() }}».
            } @else {
              Aún no hay productos. Créalos dentro de su comercio, en
              <a routerLink="/comercios" (click)="cerrar.emit()">Comercios</a>.
            }
          </p>
        }
      </div>
      <footer class="modal-pie">
        <span class="texto-suave pie-cuenta">{{ elegidos().size }} elegido(s)</span>
        <button type="button" class="btn" (click)="cerrar.emit()">Cancelar</button>
        <button type="button" class="btn btn-primario" (click)="aceptar()">Aceptar</button>
      </footer>
    </app-modal>
  `,
})
export class ElegirProductos implements OnInit {
  readonly lista = input.required<ListaCompra>();
  readonly cerrar = output<void>();
  readonly aceptado = output<void>();

  protected readonly store = inject(DatosStore);
  protected readonly formato = describirFormato;
  protected readonly busqueda = signal('');
  protected readonly elegidos = signal(new Set<string>());

  /** Comercios (por nombre) con sus productos que cumplen la búsqueda. */
  protected readonly grupos = computed(() => {
    const t = normalizar(this.busqueda());
    return this.store.comercios().flatMap((comercio) => {
      const productos = this.store
        .productosDe(comercio.id)
        .filter((p) => !t || normalizar(p.nombre).includes(t));
      return productos.length ? [{ comercio, productos, ids: productos.map((p) => p.id) }] : [];
    });
  });

  ngOnInit(): void {
    this.elegidos.set(new Set(this.lista().elementos.map((e) => e.productoId)));
  }

  protected alternar(id: string): void {
    this.elegidos.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  }

  protected todosMarcados(ids: string[]): boolean {
    return ids.every((id) => this.elegidos().has(id));
  }

  protected marcarTodos(ids: string[], marcar: boolean): void {
    this.elegidos.update((s) => {
      const n = new Set(s);
      for (const id of ids) {
        if (marcar) n.add(id);
        else n.delete(id);
      }
      return n;
    });
  }

  protected aceptar(): void {
    this.store.asignarProductos(this.lista().id, this.elegidos());
    this.aceptado.emit();
  }
}
