import { Component, input } from '@angular/core';

/** Logo de Mis Compras: una cesta sobre fondo verde (el mismo de los iconos). */
@Component({
  selector: 'app-logo',
  template: `
    <svg viewBox="0 0 512 512" [attr.width]="tamano()" [attr.height]="tamano()" role="img" aria-label="Mis Compras">
      <rect width="512" height="512" rx="112" fill="#0f8a5f" />
      <path d="M188 216l52-84M324 216l-52-84" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" />
      <path d="M112 216h288l-34 164H146z" fill="none" stroke="#fff" stroke-width="30" stroke-linejoin="round" />
      <path d="M212 266v64M300 266v64" stroke="#fff" stroke-width="30" stroke-linecap="round" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }
  `,
})
export class Logo {
  readonly tamano = input(30);
}
