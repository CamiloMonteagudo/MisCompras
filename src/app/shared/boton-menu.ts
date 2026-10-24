import { Component, inject } from '@angular/core';
import { DisposicionService } from './disposicion.service';
import { Icono } from './icono';

/**
 * Botón para mostrar el menú lateral cuando está oculto. Va al principio de la cabecera
 * de cada pantalla, en la misma línea que el título; si el menú está visible no ocupa nada.
 */
@Component({
  selector: 'app-boton-menu',
  imports: [Icono],
  template: `
    @if (!disposicion.lateralMostrado()) {
      <button type="button" title="Mostrar menú" aria-label="Mostrar menú" aria-controls="menu-lateral"
              aria-expanded="false" (click)="disposicion.mostrarLateral()">
        <app-icono nombre="panel-mostrar" />
      </button>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    button {
      display: grid;
      place-items: center;
      flex-shrink: 0;
      width: 32px;
      height: 32px;
      margin-right: 6px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: none;
      color: var(--texto-suave);
      cursor: pointer;

      &:hover {
        background: #e8ecf1;
        color: var(--texto);
      }
    }

    app-icono ::ng-deep svg {
      width: 20px;
      height: 20px;
    }
  `,
})
export class BotonMenu {
  protected readonly disposicion = inject(DisposicionService);
}
