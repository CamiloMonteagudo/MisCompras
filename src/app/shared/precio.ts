import { Component, input } from '@angular/core';
import { FormaPrecio, Producto } from '../core/modelos';
import { SUFIJO_FORMA } from '../core/utilidades';
import { EurosPipe } from './formato.pipes';

/** Precio de un producto tal como se muestra en los listados (los descuentos son de cada compra). */
@Component({
  selector: 'app-precio',
  imports: [EurosPipe],
  template: `<span class="importe">{{ producto().precio | euros }}{{ sufijo() || sufijoForma() }}</span>`,
  host: { class: 'precio' },
})
export class Precio {
  readonly producto = input.required<Pick<Producto, 'precio'> & { forma?: FormaPrecio }>();
  /** Texto tras el precio (p. ej. « c/u»). */
  readonly sufijo = input('');

  /** Con precio por unidad, kilo o litro: «/Ud», «/Kg» o «/Lt». */
  protected sufijoForma(): string {
    return SUFIJO_FORMA[this.producto().forma ?? 'precio'];
  }
}
