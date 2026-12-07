import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { DisposicionService } from './disposicion.service';
import { Icono } from './icono';
import { NavegacionService } from './navegacion.service';

/**
 * Flecha de volver al principio de la cabecera de cada pantalla, en la línea del título: regresa a la
 * pantalla anterior o, si no la hay (se abrió desde el menú lateral o al iniciar la app), muestra el
 * menú lateral. Sin pantalla anterior y con el menú ya visible (ventana ancha), no ocupa nada.
 * Pulsar el título de la cabecera (el h1 de la misma línea) hace lo mismo que la flecha.
 */
@Component({
  selector: 'app-boton-volver',
  imports: [Icono],
  template: `
    @if (visible()) {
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
  protected readonly visible = computed(() => this.navegacion.puedeVolver() || !this.disposicion.lateralMostrado());
  private readonly titulo = signal<HTMLElement | null>(null);

  constructor() {
    const anfitrion = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const alPulsar = () => {
      if (this.visible()) this.navegacion.volver();
    };
    afterNextRender(() => {
      const h1 = anfitrion.parentElement?.querySelector<HTMLElement>(':scope > h1') ?? null;
      h1?.addEventListener('click', alPulsar);
      this.titulo.set(h1);
    });
    inject(DestroyRef).onDestroy(() => this.titulo()?.removeEventListener('click', alPulsar));
    // Con la flecha visible, el título se ve pulsable (cursor) y lleva su mismo título.
    effect(() => {
      const h1 = this.titulo();
      if (!h1) return;
      h1.classList.toggle('titulo-volver', this.visible());
      if (this.visible()) h1.title = this.texto();
      else h1.removeAttribute('title');
    });
  }
}
