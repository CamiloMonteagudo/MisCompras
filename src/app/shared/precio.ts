import { Component, computed, input } from '@angular/core';
import { Producto } from '../core/modelos';
import { describirDescuentos, precioFinal, precioSinDescuento } from '../core/utilidades';
import { EurosPipe } from './formato.pipes';

/**
 * Precio de un producto tal como se muestra en los listados: con sus descuentos aplicados y, si los
 * tiene, el precio sin descuento tachado y las etiquetas de los descuentos («−20 %», «2ª al 50 %»…).
 */
@Component({
  selector: 'app-precio',
  imports: [EurosPipe],
  template: `
    @if (etiquetas().length) {
      <s class="precio-antes" title="Sin descuento">{{ antes() | euros }}</s>
    }
    <span class="importe" [class.precio-rebajado]="etiquetas().length">{{ final() | euros }}{{ sufijo() }}</span>
    @if (etiquetas().length && conEtiquetas()) {
      <span class="precio-etiquetas">
        @for (e of etiquetas(); track e) {
          <span class="insignia insignia-descuento">{{ e }}</span>
        }
      </span>
    }
  `,
  host: { class: 'precio' },
})
export class Precio {
  readonly producto = input.required<Pick<Producto, 'precio' | 'descuentos'>>();
  /** Mostrar las etiquetas de los descuentos (no hacen falta donde no cabe). */
  readonly conEtiquetas = input(true);
  /** Texto tras el precio (p. ej. « c/u»). */
  readonly sufijo = input('');

  protected readonly final = computed(() => precioFinal(this.producto()));
  protected readonly antes = computed(() => precioSinDescuento(this.producto()));
  protected readonly etiquetas = computed(() => describirDescuentos(this.producto().descuentos));
}
