import { Component, computed, input } from '@angular/core';
import { DatosPrecio, descuentoVigente, describirDescuentos, precioFinal, precioSinDescuento } from '../core/utilidades';
import { EurosPipe } from './formato.pipes';

/**
 * Precio de un producto tal como se muestra en los listados, en una compra hecha en `fecha` (por
 * defecto, hoy): si sus descuentos están vigentes ese día, con ellos aplicados, el precio sin descuento
 * tachado y sus etiquetas («−20 %», «2ª al 50 %»…); si no, el precio sin descuento y las etiquetas en
 * gris (no se aplican).
 */
@Component({
  selector: 'app-precio',
  imports: [EurosPipe],
  template: `
    @if (vigente()) {
      <s class="precio-antes" title="Sin descuento">{{ antes() | euros }}</s>
    }
    <span class="importe" [class.precio-rebajado]="vigente()">{{ final() | euros }}{{ sufijo() }}</span>
    @if (etiquetas().length && conEtiquetas()) {
      <span class="precio-etiquetas">
        @for (e of etiquetas(); track e) {
          <span
            class="insignia"
            [class.insignia-descuento]="vigente()"
            [attr.title]="vigente() ? null : 'Descuento fuera de fecha: no se aplica'"
            >{{ e }}</span
          >
        }
      </span>
    }
  `,
  host: { class: 'precio' },
})
export class Precio {
  readonly producto = input.required<DatosPrecio>();
  /** Fecha de la compra (aaaa-mm-dd); por defecto, hoy. */
  readonly fecha = input<string | undefined>(undefined);
  /** Mostrar las etiquetas de los descuentos (no hacen falta donde no cabe). */
  readonly conEtiquetas = input(true);
  /** Texto tras el precio (p. ej. « c/u»). */
  readonly sufijo = input('');

  protected readonly vigente = computed(() => descuentoVigente(this.producto(), this.fecha()));
  protected readonly final = computed(() => precioFinal(this.producto(), this.fecha()));
  protected readonly antes = computed(() => precioSinDescuento(this.producto()));
  protected readonly etiquetas = computed(() => describirDescuentos(this.producto().descuentos));
}
