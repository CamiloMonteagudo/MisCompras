import { Component, input } from '@angular/core';
import { Producto } from '../core/modelos';
import { EurosPipe } from './formato.pipes';

/** Precio de un producto tal como se muestra en los listados (los descuentos son de cada compra). */
@Component({
  selector: 'app-precio',
  imports: [EurosPipe],
  template: `<span class="importe">{{ producto().precio | euros }}{{ sufijo() }}</span>`,
  host: { class: 'precio' },
})
export class Precio {
  readonly producto = input.required<Pick<Producto, 'precio'>>();
  /** Texto tras el precio (p. ej. « c/u»). */
  readonly sufijo = input('');
}
