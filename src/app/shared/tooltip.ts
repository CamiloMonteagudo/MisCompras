import { Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';

/** Lo que hay que mantener pulsado (ms) para que salga el tooltip en una pantalla táctil. */
const PULSACION_LARGA = 500;
/** Espera (ms) antes de mostrarlo al pasar el ratón. */
const RETRASO_RATON = 250;

/**
 * Tooltip propio: sale al pasar el ratón por encima y, en pantallas táctiles, con una pulsación
 * prolongada (el `title` del navegador no se ve en el móvil). El texto admite varias líneas (\n).
 */
@Directive({
  selector: '[appTooltip]',
  host: {
    class: 'con-tooltip',
    '(pointerenter)': 'entrar($event)',
    '(pointerleave)': 'salir($event)',
    '(pointerdown)': 'pulsar($event)',
    '(pointerup)': 'cancelarPulsacion()',
    '(pointercancel)': 'cancelarPulsacion()',
    '(contextmenu)': 'menuContextual($event)',
  },
})
export class Tooltip implements OnDestroy {
  /** Texto del tooltip; vacío, no se muestra. */
  readonly appTooltip = input('');

  private readonly elemento = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private globo: HTMLElement | null = null;
  private temporizador?: ReturnType<typeof setTimeout>;
  /** Al tocar en otro sitio (o desplazarse) se oculta el que se abrió con el dedo. */
  private readonly cerrarFuera = (e: Event) => {
    if (!(e.target instanceof Node) || !this.elemento.contains(e.target)) this.ocultar();
  };

  protected entrar(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.mostrar(), RETRASO_RATON);
  }

  /** Al quitar el ratón se oculta (con el dedo, al levantarlo también salta: ahí se mantiene). */
  protected salir(e: PointerEvent): void {
    if (e.pointerType === 'mouse') this.ocultar();
  }

  protected pulsar(e: PointerEvent): void {
    if (e.pointerType === 'mouse') return;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.mostrar(), PULSACION_LARGA);
  }

  protected cancelarPulsacion(): void {
    if (!this.globo) clearTimeout(this.temporizador);
  }

  /** La pulsación larga abre el menú del navegador: si el tooltip se muestra, se evita. */
  protected menuContextual(e: Event): void {
    if (this.globo || this.appTooltip()) e.preventDefault();
  }

  ocultar(): void {
    clearTimeout(this.temporizador);
    this.globo?.remove();
    this.globo = null;
    document.removeEventListener('pointerdown', this.cerrarFuera, true);
    window.removeEventListener('scroll', this.cerrarFuera, true);
  }

  private mostrar(): void {
    const texto = this.appTooltip();
    if (!texto || this.globo) return;
    const globo = document.createElement('div');
    globo.className = 'tooltip';
    globo.setAttribute('role', 'tooltip');
    globo.textContent = texto;
    document.body.appendChild(globo);
    // Encima del elemento y centrado; si no cabe arriba, debajo. Siempre dentro de la ventana.
    const r = this.elemento.getBoundingClientRect();
    const g = globo.getBoundingClientRect();
    const margen = 8;
    const izquierda = Math.min(Math.max(margen, r.left + r.width / 2 - g.width / 2), innerWidth - g.width - margen);
    const arriba = r.top - g.height - 6 >= margen ? r.top - g.height - 6 : r.bottom + 6;
    globo.style.left = `${izquierda}px`;
    globo.style.top = `${arriba}px`;
    this.globo = globo;
    document.addEventListener('pointerdown', this.cerrarFuera, true);
    window.addEventListener('scroll', this.cerrarFuera, true);
  }

  ngOnDestroy(): void {
    this.ocultar();
  }
}
