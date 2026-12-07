import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/**
 * Para una línea flexible con dos bloques (`.info-elemento` y `.dto-elemento`): si el segundo no cabe
 * a continuación del primero y pasa a la línea siguiente, pone la clase `partida` en el contenedor
 * (para alinear las líneas a la izquierda). Se vuelve a medir al cambiar el ancho o el contenido.
 */
@Directive({ selector: '[appAjusteLineas]' })
export class AjusteLineas {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      let ancho = -1;
      const tamano = new ResizeObserver(() => {
        if (this.el.clientWidth === ancho) return;
        ancho = this.el.clientWidth;
        // En el siguiente fotograma: cambiar la clase dentro del aviso del observador lo volvería a disparar.
        requestAnimationFrame(() => this.medir());
      });
      const contenido = new MutationObserver(() => this.medir());
      tamano.observe(this.el);
      contenido.observe(this.el, { childList: true, subtree: true, characterData: true });
      this.medir();
      destroy.onDestroy(() => {
        tamano.disconnect();
        contenido.disconnect();
      });
    });
  }

  private medir(): void {
    const info = this.el.querySelector<HTMLElement>('.info-elemento');
    const dto = this.el.querySelector<HTMLElement>('.dto-elemento');
    this.el.classList.remove('partida');
    if (info && dto && dto.offsetTop > info.offsetTop + info.offsetHeight / 2) this.el.classList.add('partida');
  }
}
