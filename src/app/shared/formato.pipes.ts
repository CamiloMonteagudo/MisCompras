import { Pipe, PipeTransform } from '@angular/core';

// 'always' agrupa también los miles de 4 cifras (1.234,56 €).
const formatoEuros = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
} as unknown as Intl.NumberFormatOptions); // los tipos de TS aún no incluyen "always"

/** Céntimos → "1.234,56 €". */
export const formatearEuros = (centimos: number): string => formatoEuros.format(centimos / 100);

/** Céntimos → "1.234,56 €". Con `conSigno` antepone "+" a los positivos. */
@Pipe({ name: 'euros' })
export class EurosPipe implements PipeTransform {
  transform(centimos: number | null | undefined, conSigno = false): string {
    if (centimos == null) return '';
    const texto = formatoEuros.format(centimos / 100);
    return conSigno && centimos > 0 ? `+${texto}` : texto;
  }
}

/** "2026-09-28" → "28/09/2026". */
@Pipe({ name: 'fecha' })
export class FechaPipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    if (!iso) return '';
    const [a, m, d] = iso.split('-');
    return `${d}/${m}/${a}`;
  }
}
