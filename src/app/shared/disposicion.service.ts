import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { PreferenciasService } from './preferencias.service';

/** Ancho por debajo del cual la ventana se considera estrecha (p. ej. un móvil). */
const CONSULTA_ESTRECHA = '(max-width: 899px)';

/**
 * Estado del menú lateral, compartido por la estructura de la app y por el botón que lo
 * muestra desde la cabecera de cada pantalla.
 * - Ventana ancha: se muestra u oculta a gusto del usuario (se recuerda).
 * - Ventana estrecha: oculto; se abre encima del contenido y se vuelve a ocultar al elegir
 *   una opción, al pulsar fuera o con Esc.
 */
@Injectable({ providedIn: 'root' })
export class DisposicionService {
  private readonly prefs = inject(PreferenciasService);
  private readonly consulta = matchMedia(CONSULTA_ESTRECHA);

  readonly estrecho = signal(this.consulta.matches);
  /** Menú abierto encima del contenido (solo en ventana estrecha). */
  readonly cajonAbierto = signal(false);
  readonly lateralMostrado = computed(() =>
    this.estrecho() ? this.cajonAbierto() : this.prefs.lateralVisible(),
  );

  constructor() {
    const alCambiar = () => this.revisarAncho();
    this.consulta.addEventListener('change', alCambiar);
    inject(DestroyRef).onDestroy(() => this.consulta.removeEventListener('change', alCambiar));
  }

  /** Se llama al cambiar el tamaño (por la media query y, por si acaso, en cada resize). */
  revisarAncho(): void {
    const estrecho = this.consulta.matches;
    if (estrecho === this.estrecho()) return;
    this.estrecho.set(estrecho);
    this.cajonAbierto.set(false);
  }

  mostrarLateral(): void {
    if (this.estrecho()) this.cajonAbierto.set(true);
    else this.prefs.mostrarLateral(true);
  }

  ocultarLateral(): void {
    if (this.estrecho()) this.cajonAbierto.set(false);
    else this.prefs.mostrarLateral(false);
  }

  cerrarCajon(): void {
    this.cajonAbierto.set(false);
  }
}
