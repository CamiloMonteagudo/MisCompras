import { Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { OpcionSelector, Selector } from './selector';

/**
 * Campo de una medida (peso, volumen…): la cantidad y su unidad dentro de un mismo borde, como un
 * solo control. Recibe los dos controles del formulario.
 */
@Component({
  selector: 'app-campo-medida',
  imports: [ReactiveFormsModule, Selector],
  template: `
    <span class="campo-medida" [class.invalido]="invalido()">
      <input
        type="number"
        min="0"
        step="any"
        inputmode="decimal"
        class="sin-flechas"
        [formControl]="valor()"
        [attr.aria-label]="etiqueta()"
      />
      <app-selector
        class="unidad"
        [sinBorde]="true"
        [formControl]="unidad()"
        [etiqueta]="'Unidad de ' + etiqueta().toLowerCase()"
        [opciones]="opcionesUnidad()"
      />
    </span>
  `,
  styles: `
    :host {
      display: block;
    }

    .campo-medida {
      display: flex;
      align-items: stretch;
      border: 1px solid #cfd5de;
      border-radius: 6px;
      background: #fff;

      &:focus-within {
        border-color: var(--primario);
        box-shadow: 0 0 0 3px var(--primario-suave);
      }

      &.invalido {
        border-color: var(--negativo);
      }

      input {
        flex: 1;
        min-width: 0;
        border: 0;
        border-radius: 6px 0 0 6px;
        background: none;
        box-shadow: none;
      }

      .unidad {
        flex-shrink: 0;
        width: auto;
        border-left: 1px solid var(--borde);
        border-radius: 0 6px 6px 0;
        background: #f8f9fb;
      }
    }
  `,
})
export class CampoMedida {
  readonly valor = input.required<FormControl<number | null>>();
  readonly unidad = input.required<FormControl<string | null>>();
  readonly unidades = input.required<readonly string[]>();
  /** Nombre de la medida, para la accesibilidad («Peso», «Volumen»). */
  readonly etiqueta = input.required<string>();
  readonly invalido = input(false);
  protected readonly opcionesUnidad = computed<OpcionSelector[]>(() =>
    this.unidades().map((u) => ({ valor: u, texto: u })),
  );
}
