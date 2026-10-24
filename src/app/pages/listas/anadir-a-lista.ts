import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatosStore } from '../../core/datos.store';
import { ListaCompra, Producto } from '../../core/modelos';
import { describirFormato, hoyIso } from '../../core/utilidades';
import { Modal } from '../../shared/modal';
import { nombrePropuesto } from './lista-form';

/** Valor del selector de listas que crea una lista nueva. */
const NUEVA = '__nueva__';

/** Ventana para añadir un producto a una lista pendiente (o a una nueva). */
@Component({
  selector: 'app-anadir-a-lista',
  imports: [Modal, FormsModule],
  template: `
    <app-modal titulo="Añadir a una lista" (cerrar)="cerrar.emit()">
      <form (ngSubmit)="anadir()">
        <div class="modal-contenido">
          <p class="producto-elegido">
            <strong>{{ producto().nombre }}</strong>
            <span class="texto-suave">{{ formato }}</span>
          </p>
          <label class="campo">
            <span>Lista</span>
            <select name="lista" [(ngModel)]="listaId" autofocus>
              @for (l of store.listasAbiertas(); track l.id) {
                <option [value]="l.id">{{ l.nombre }}</option>
              }
              <option [value]="nueva">+ Nueva lista…</option>
            </select>
          </label>
          @if (listaId === nueva) {
            <label class="campo">
              <span>Nombre de la lista nueva</span>
              <input name="nombre" [(ngModel)]="nombreNueva" maxlength="60" />
              @if (error()) {
                <small class="error">{{ error() }}</small>
              }
            </label>
          }
          <label class="campo">
            <span>Unidades</span>
            <input type="number" name="unidades" min="1" step="1" [(ngModel)]="unidades" />
            @if (yaEsta()) {
              <small class="ayuda">Ya está en la lista: se sumarán a las que tiene.</small>
            }
          </label>
        </div>
        <footer class="modal-pie">
          <button type="button" class="btn" (click)="cerrar.emit()">Cancelar</button>
          <button type="submit" class="btn btn-primario">Añadir</button>
        </footer>
      </form>
    </app-modal>
  `,
  styles: `
    .producto-elegido {
      display: grid;
      gap: 2px;
      margin: 0 0 14px;
    }
  `,
})
export class AnadirALista implements OnInit {
  readonly producto = input.required<Producto>();
  readonly cerrar = output<void>();
  readonly anadido = output<ListaCompra>();

  protected readonly store = inject(DatosStore);
  protected readonly nueva = NUEVA;
  protected readonly error = signal('');
  protected listaId = NUEVA;
  protected nombreNueva = '';
  protected unidades = 1;
  protected formato = '';

  ngOnInit(): void {
    this.formato = describirFormato(this.producto());
    this.listaId = this.store.listasAbiertas()[0]?.id ?? NUEVA;
    this.nombreNueva = nombrePropuesto();
  }

  protected yaEsta(): boolean {
    return !!this.store.lista(this.listaId)?.elementos.some((e) => e.productoId === this.producto().id);
  }

  protected anadir(): void {
    const unidades = Math.max(1, Math.floor(Number(this.unidades) || 1));
    let lista = this.store.lista(this.listaId);
    if (!lista) {
      if (!this.nombreNueva.trim()) return this.error.set('Escribe un nombre.');
      lista = this.store.crearLista({ nombre: this.nombreNueva, fecha: hoyIso(), notas: '' });
    }
    this.store.anadirALista(lista.id, this.producto().id, unidades);
    this.anadido.emit(lista);
  }
}
