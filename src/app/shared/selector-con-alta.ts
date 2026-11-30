import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Icono } from './icono';
import { OpcionSelector, Selector } from './selector';

/**
 * Lista desplegable con un botón «+» para crear una opción nueva sin salir del formulario: el
 * desplegable se convierte en un campo de texto (Intro crea, Esc cancela). Quien la usa crea la
 * opción al recibir `crear` y la elige en el control.
 */
@Component({
  selector: 'app-selector-con-alta',
  imports: [ReactiveFormsModule, Icono, Selector],
  template: `
    @if (creando()) {
      <span class="alta">
        <input
          #nombre
          maxlength="40"
          [placeholder]="'Nueva ' + etiqueta().toLowerCase()"
          [attr.aria-label]="'Nombre de la nueva ' + etiqueta().toLowerCase()"
          (keydown.enter)="$event.preventDefault(); aceptar(nombre.value)"
          (keydown.escape)="$event.preventDefault(); $event.stopPropagation(); creando.set(false)"
        />
        <button
          type="button"
          class="btn-icono accion-anadir"
          title="Crear"
          (click)="aceptar(nombre.value)"
        >
          <app-icono nombre="confirmar" />
        </button>
        <button type="button" class="btn-icono" title="Cancelar" (click)="creando.set(false)">
          ✕
        </button>
      </span>
    } @else {
      <span class="alta">
        <app-selector
          [formControl]="control()"
          [etiqueta]="etiqueta()"
          [vacio]="vacio()"
          [opciones]="opcionesSelector()"
        />
        <button
          type="button"
          class="btn-icono accion-anadir"
          [title]="'Nueva ' + etiqueta().toLowerCase()"
          [disabled]="control().disabled"
          (click)="abrir()"
        >
          <app-icono nombre="nuevo" />
        </button>
      </span>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .alta {
      display: flex;
      align-items: center;
      gap: 2px;

      input,
      app-selector {
        flex: 1;
        min-width: 0;
      }

      .btn-icono {
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        padding: 0;

        &:disabled {
          opacity: 0.35;
          cursor: default;
        }
      }
    }
  `,
})
export class SelectorConAlta {
  readonly control = input.required<FormControl<string | null>>();
  readonly opciones = input.required<readonly { id: string; nombre: string }[]>();
  /** «Categoría», «Subcategoría». */
  readonly etiqueta = input.required<string>();
  /** Texto de la opción vacía. */
  readonly vacio = input('— Ninguna —');
  /** Se pide crear una opción con este nombre (ya sin espacios sobrantes y no vacío). */
  readonly crear = output<string>();

  protected readonly creando = signal(false);
  protected readonly opcionesSelector = computed<OpcionSelector[]>(() =>
    this.opciones().map((o) => ({ valor: o.id, texto: o.nombre })),
  );
  private readonly nombre = viewChild<ElementRef<HTMLInputElement>>('nombre');

  protected abrir(): void {
    this.creando.set(true);
    setTimeout(() => this.nombre()?.nativeElement.focus());
  }

  protected aceptar(nombre: string): void {
    const limpio = nombre.trim();
    if (!limpio) return;
    this.creando.set(false);
    this.crear.emit(limpio);
  }
}
