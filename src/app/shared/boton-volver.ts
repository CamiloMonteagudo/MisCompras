import { Component, computed, inject } from '@angular/core';
import { DisposicionService } from './disposicion.service';
import { Icono } from './icono';
import { NavegacionService } from './navegacion.service';

/**
 * Flecha de volver al principio de la cabecera de cada pantalla, en la línea del título: regresa a la
 * pantalla anterior o, si no la hay (se abrió desde el menú lateral o al iniciar la app), muestra el
 * menú lateral. Sin pantalla anterior y con el menú ya visible (ventana ancha), no ocupa nada.
 */
@Component({
  selector: 'app-boton-volver',
  imports: [Icono],
  template: `
    @if (navegacion.puedeVolver() || !disposicion.lateralMostrado()) {
      <button
        type="button"
        class="btn-atras"
        [title]="texto()"
        [attr.aria-label]="texto()"
        [attr.aria-controls]="navegacion.puedeVolver() ? null : 'menu-lateral'"
        (click)="navegacion.volver()"
      >
        <app-icono nombre="atras" />
      </button>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    // El chevron, alineado ópticamente con el borde del contenido.
    .btn-atras {
      margin-left: -6px;
    }
  `,
})
export class BotonVolver {
  protected readonly disposicion = inject(DisposicionService);
  protected readonly navegacion = inject(NavegacionService);
  protected readonly texto = computed(() => (this.navegacion.puedeVolver() ? 'Volver' : 'Mostrar menú'));
}
