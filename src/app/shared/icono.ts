import { Component, input } from '@angular/core';

export type NombreIcono =
  | 'editar'
  | 'repetir'
  | 'borrar'
  | 'cerrar'
  | 'atras'
  | 'desplegar'
  | 'filtro'
  | 'menu'
  | 'panel'
  | 'panel-mostrar'
  | 'nuevo'
  | 'mas'
  | 'confirmar'
  | 'calendario'
  | 'lista'
  | 'cesta'
  | 'tienda'
  | 'producto'
  | 'buscar'
  | 'menos'
  | 'etiqueta'
  | 'ordenar'
  | 'duplicar'
  | 'salir'
  | 'peso'
  | 'volumen'
  | 'alfabetico'
  | 'pagado';

/** Iconos de trazo; toman el color del texto (currentColor). */
@Component({
  selector: 'app-icono',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      @switch (nombre()) {
        @case ('etiqueta') {
          <path d="M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01" />
        }
        @case ('ordenar') {
          <path d="M7 4v16M3 16l4 4 4-4M14 6h7M14 12h5M14 18h3" />
        }
        @case ('duplicar') {
          <path d="M8 8h12v12H8zM16 8V4H4v12h4" />
        }
        @case ('pagado') {
          <path d="M5 8h14l-1.2 12H6.2L5 8zM9 8V6.5a3 3 0 016 0V8M9 14l2.2 2.2L15.5 12" />
        }
        @case ('cesta') {
          <path d="M8 10l3-5M16 10l-3-5M3 10h18l-2 10H5L3 10zM9.5 13.5v3M14.5 13.5v3" />
        }
        @case ('tienda') {
          <path d="M3 9l2-5h14l2 5M3 9h18M4 9v11h16V9M10 20v-5h4v5" />
        }
        @case ('producto') {
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9" />
        }
        @case ('buscar') {
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        }
        @case ('menos') {
          <path d="M5 12h14" />
        }
        @case ('lista') {
          <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
        }
        @case ('calendario') {
          <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
        }
        @case ('confirmar') {
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        }
        @case ('editar') {
          <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
        }
        @case ('repetir') {
          <path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4" />
        }
        @case ('filtro') {
          <path d="M3 5h18l-7 8.5V19l-4 2v-7.5L3 5z" />
        }
        @case ('mas') {
          <circle cx="12" cy="5" r="1.7" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
          <circle cx="12" cy="19" r="1.7" fill="currentColor" stroke="none" />
        }
        @case ('nuevo') {
          <path d="M12 5v14M5 12h14" />
        }
        @case ('menu') {
          <path d="M4 6h16M4 12h16M4 18h16" />
        }
        @case ('panel') {
          <path d="M4 4h16v16H4zM9.5 4v16M15 10l-2 2 2 2" />
        }
        @case ('panel-mostrar') {
          <path d="M4 4h16v16H4zM9.5 4v16M13 10l2 2-2 2" />
        }
        @case ('desplegar') {
          <path d="M6 9l6 6 6-6" />
        }
        @case ('atras') {
          <path d="M15 4l-8 8 8 8" />
        }
        @case ('borrar') {
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
        }
        @case ('cerrar') {
          <path d="M6 6l12 12M18 6L6 18" />
        }
        @case ('peso') {
          <circle cx="12" cy="5.5" r="2.2" />
          <path d="M7 9h10l3 11H4L7 9z" />
        }
        @case ('volumen') {
          <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
        }
        @case ('alfabetico') {
          <path d="M2.5 18l4-11 4 11M4 14h5M14 7h7l-7 11h7" />
        }
        @case ('salir') {
          <path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" />
        }
      }
    </svg>
  `,
  host: { class: 'icono' },
})
export class Icono {
  readonly nombre = input.required<NombreIcono>();
}
