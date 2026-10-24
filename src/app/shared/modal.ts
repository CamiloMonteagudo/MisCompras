import { AfterViewInit, Component, ElementRef, booleanAttribute, input, output, viewChild } from '@angular/core';

/**
 * Ventana modal basada en <dialog>. El padre la muestra con @if y la quita
 * al recibir `cerrar` (botón ✕, tecla Esc o botones propios).
 */
@Component({
  selector: 'app-modal',
  template: `
    <dialog #dialogo class="modal" [class.cubre]="cubrir()" (cancel)="$event.preventDefault(); cerrar.emit()">
      <header class="modal-cabecera">
        <h2>{{ titulo() }}</h2>
        <button type="button" class="btn-icono" title="Cerrar" (click)="cerrar.emit()">✕</button>
      </header>
      <ng-content />
    </dialog>
  `,
})
export class Modal implements AfterViewInit {
  readonly titulo = input.required<string>();
  readonly cerrar = output<void>();
  /** Abierta sobre otra ventana: al menos tan alta como ella, para taparla. */
  readonly cubrir = input(false, { transform: booleanAttribute });
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  ngAfterViewInit(): void {
    const dialogo = this.dialogo().nativeElement;
    const debajo = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
    dialogo.showModal();
    if (this.cubrir() && debajo) dialogo.style.minHeight = `${Math.ceil(debajo.getBoundingClientRect().height)}px`;
  }
}
