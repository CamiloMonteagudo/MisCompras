import {
  AfterViewInit,
  Component,
  ElementRef,
  booleanAttribute,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Icono } from './icono';

let siguienteId = 0;
/** Id único para el <form> de una ventana: el botón de guardar de la cabecera lo envía con `form`. */
export const idFormulario = (prefijo: string): string => `${prefijo}-${++siguienteId}`;

/** Separación entre el botón ✕ y el recuadro de confirmación, y margen con los bordes de la pantalla. */
const HUECO = 6;
const MARGEN = 8;

/**
 * Ventana modal basada en <dialog>. El padre la muestra con @if y la quita al recibir `cerrar`.
 * La cabecera lleva el título y, a su derecha, ✕ (cancelar) y, si la ventana tiene un formulario
 * (`formulario`, su id), ✓ (guardar, que lo envía), el más a la derecha. Cancelar (✕ o Esc) con
 * `cambios` pide antes confirmación en un recuadro flotante bajo el ✕.
 */
@Component({
  selector: 'app-modal',
  imports: [Icono],
  template: `
    <dialog #dialogo class="modal" [class.cubre]="cubrir()" (cancel)="$event.preventDefault(); cancelar()">
      <header class="modal-cabecera">
        <h2>{{ titulo() }}</h2>
        <div class="acciones-cabecera">
          <button
            #botonCancelar
            type="button"
            class="btn boton-cabecera"
            [title]="formulario() ? 'Cancelar' : 'Cerrar'"
            [attr.aria-label]="formulario() ? 'Cancelar' : 'Cerrar'"
            (click)="cancelar()"
          >
            ✕
          </button>
          @if (formulario(); as f) {
            <button
              type="submit"
              class="btn btn-primario boton-cabecera"
              [attr.form]="f"
              [title]="textoGuardar()"
              [attr.aria-label]="textoGuardar()"
            >
              <app-icono nombre="confirmar" />
            </button>
          }
        </div>
      </header>
      <ng-content />

      <!-- Confirmación al cancelar con cambios: flota bajo el ✕ sin mover la ventana. -->
      <div
        #confirmacion
        popover="manual"
        class="confirmar-descartar"
        role="alertdialog"
        aria-label="¿Descartar los cambios?"
        (keydown.escape)="$event.preventDefault(); $event.stopPropagation(); seguir()"
      >
        <p>¿Descartar los cambios?</p>
        <div class="confirmar-descartar-botones">
          <button #botonSeguir type="button" class="btn" (click)="seguir()">Seguir editando</button>
          <button type="button" class="btn btn-peligro" (click)="descartar()">Descartar</button>
        </div>
      </div>
    </dialog>
  `,
})
export class Modal implements AfterViewInit {
  readonly titulo = input.required<string>();
  readonly cerrar = output<void>();
  /** Abierta sobre otra ventana: al menos tan alta como ella, para taparla. */
  readonly cubrir = input(false, { transform: booleanAttribute });
  /** Id del <form> de la ventana: con él, la cabecera lleva también ✓ para guardar. */
  readonly formulario = input<string | null>(null);
  /** Título del botón ✓ («Guardar cambios», «Crear producto»…). */
  readonly textoGuardar = input('Guardar');
  /** Hay cambios sin guardar: cancelar pide confirmación. */
  readonly cambios = input(false, { transform: booleanAttribute });

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly botonCancelar = viewChild.required<ElementRef<HTMLButtonElement>>('botonCancelar');
  private readonly confirmacion = viewChild.required<ElementRef<HTMLElement>>('confirmacion');
  private readonly botonSeguir = viewChild.required<ElementRef<HTMLButtonElement>>('botonSeguir');
  protected readonly confirmando = signal(false);

  constructor() {
    // Mientras se pide confirmación: se recoloca al cambiar el tamaño y se cierra al pulsar fuera.
    effect((onCleanup) => {
      if (!this.confirmando()) return;
      const recolocar = () => this.posicionar();
      const fuera = (e: PointerEvent) => {
        const destino = e.target as Node;
        if (!this.confirmacion().nativeElement.contains(destino) && !this.botonCancelar().nativeElement.contains(destino)) {
          this.seguir(false);
        }
      };
      window.addEventListener('resize', recolocar);
      window.visualViewport?.addEventListener('resize', recolocar);
      document.addEventListener('pointerdown', fuera, true);
      onCleanup(() => {
        window.removeEventListener('resize', recolocar);
        window.visualViewport?.removeEventListener('resize', recolocar);
        document.removeEventListener('pointerdown', fuera, true);
      });
    });
  }

  ngAfterViewInit(): void {
    const dialogo = this.dialogo().nativeElement;
    const debajo = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
    dialogo.showModal();
    if (this.cubrir() && debajo) dialogo.style.minHeight = `${Math.ceil(debajo.getBoundingClientRect().height)}px`;
  }

  /** ✕ o Esc: cierra, o con cambios pregunta antes (y si ya está preguntando, deja de hacerlo). */
  protected cancelar(): void {
    if (this.confirmando()) return this.seguir();
    if (!this.cambios()) return this.cerrar.emit();
    const panel = this.confirmacion().nativeElement;
    panel.showPopover();
    this.confirmando.set(true);
    this.posicionar();
    this.botonSeguir().nativeElement.focus();
  }

  protected seguir(devolverFoco = true): void {
    this.confirmacion().nativeElement.hidePopover();
    this.confirmando.set(false);
    if (devolverFoco) this.botonCancelar().nativeElement.focus();
  }

  protected descartar(): void {
    this.confirmacion().nativeElement.hidePopover();
    this.confirmando.set(false);
    this.cerrar.emit();
  }

  /** Bajo el ✕, alineado por la derecha con los botones de la cabecera y dentro de la pantalla. */
  private posicionar(): void {
    const panel = this.confirmacion().nativeElement;
    const boton = this.botonCancelar().nativeElement.getBoundingClientRect();
    const derecha = (this.botonCancelar().nativeElement.parentElement ?? panel).getBoundingClientRect().right;
    const vista = window.visualViewport;
    const ancho = vista?.width ?? window.innerWidth;
    const izquierda = Math.min(Math.max(MARGEN, derecha - panel.offsetWidth), ancho - panel.offsetWidth - MARGEN);
    panel.style.left = `${Math.max(MARGEN, izquierda)}px`;
    panel.style.top = `${boton.bottom + HUECO}px`;
  }
}
