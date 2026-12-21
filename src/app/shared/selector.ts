import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  forwardRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Icono, NombreIcono } from './icono';

/** Una opción de un desplegable. */
export interface OpcionSelector {
  valor: string | null;
  texto: string;
  /** Sangría para las subcategorías. */
  sangria?: boolean;
  deshabilitada?: boolean;
  /** Icono delante del texto (y en el botón, en el modo `iconoBoton`). */
  icono?: NombreIcono;
}

let contador = 0;

/**
 * Lista desplegable propia: abre la lista de opciones dentro de la página, con el mismo aspecto en
 * el móvil y en el escritorio (el `<select>` nativo abre una ventana del sistema en Android). Se
 * coloca por encima de todo (incluso dentro de una ventana modal) y se cierra al pulsar fuera, al
 * desplazar la página o con Esc.
 *
 * Funciona con plantillas (`[(ngModel)]`) y con formularios reactivos (`formControlName`).
 */
@Component({
  selector: 'app-selector',
  imports: [Icono],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Selector), multi: true }],
  template: `
    <button
      #boton
      type="button"
      class="selector-boton"
      role="combobox"
      aria-haspopup="listbox"
      [attr.aria-label]="iconoBoton() ? etiqueta() + ': ' + texto() : etiqueta() || null"
      [attr.title]="iconoBoton() ? etiqueta() + ': ' + texto() : null"
      [attr.aria-expanded]="abierto()"
      [attr.aria-controls]="idPanel"
      [attr.aria-activedescendant]="activoId()"
      [disabled]="inactivo()"
      (click)="alternar()"
      (keydown)="alTeclear($event)"
    >
      @if (iconoBoton(); as icono) {
        <!-- Compacto: el icono del botón (p. ej. ordenar) y el de la opción elegida. -->
        <app-icono class="icono-boton" [nombre]="icono" />
        @if (seleccionada()?.icono; as elegido) {
          <app-icono class="icono-elegido" [nombre]="elegido" />
        }
      } @else {
        <span class="selector-texto" [class.placeholder]="sinOpcionElegida()">{{ texto() }}</span>
        @if (!sinFlecha()) {
          <app-icono nombre="desplegar" />
        }
      }
    </button>

    @if (abierto()) {
      <div
        class="selector-panel"
        [class.arriba]="haciaArriba()"
        [class.a-la-derecha]="aLaDerecha()"
        [id]="idPanel"
        role="listbox"
        [attr.aria-label]="etiqueta() || null"
        [style.left.px]="aLaDerecha() ? null : posicion()?.izquierda"
        [style.right.px]="aLaDerecha() ? posicion()?.derecha : null"
        [style.top.px]="haciaArriba() ? null : posicion()?.arriba"
        [style.bottom.px]="haciaArriba() ? posicion()?.abajo : null"
        [style.min-width.px]="posicion()?.ancho"
        (mousedown)="$event.preventDefault()"
      >
        @for (o of opciones(); track $index; let i = $index) {
          <div
            class="selector-opcion"
            role="option"
            [id]="idPanel + '-' + i"
            [class.activa]="i === activo()"
            [class.elegida]="o.valor === valor()"
            [class.sangria]="o.sangria"
            [class.deshabilitada]="o.deshabilitada"
            [attr.aria-selected]="o.valor === valor()"
            [attr.aria-disabled]="o.deshabilitada || null"
            (mouseenter)="entrar(i, o)"
            (click)="elegir(o)"
          >
            @if (o.icono) {
              <app-icono [nombre]="o.icono" />
            }
            {{ o.texto }}
          </div>
        } @empty {
          <div class="selector-vacio">Sin opciones</div>
        }
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      min-width: 0;
    }

    .selector-boton {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      width: 100%;
      min-height: 34px;
      padding: 7px 8px 7px 10px;
      border: 1px solid #cfd5de;
      border-radius: 6px;
      background: #fff;
      color: var(--texto);
      text-align: left;
      cursor: pointer;

      &:focus-visible,
      &[aria-expanded='true'] {
        border-color: var(--primario);
        outline: none;
        box-shadow: 0 0 0 3px var(--primario-suave);
      }

      &:disabled {
        opacity: 0.5;
        cursor: default;
      }

      .icono {
        flex-shrink: 0;

        svg {
          width: 16px;
          height: 16px;
          color: var(--texto-suave);
        }
      }
    }

    /* Modo compacto (iconoBoton): solo iconos; el de la opción elegida, más grande y en color. */
    :host(.solo-iconos) .selector-boton {
      justify-content: center;
      gap: 2px;
      width: auto;
      padding-inline: 8px;

      .icono-boton svg {
        width: 15px;
        height: 15px;
      }

      .icono-elegido svg {
        width: 20px;
        height: 20px;
        color: var(--primario);
      }
    }

    .selector-texto {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;

      &.placeholder {
        color: var(--texto-suave);
      }
    }

    // En el nivel superior de la página: así no lo recorta el desplazamiento de una ventana modal.
    .selector-panel {
      position: fixed;
      z-index: 1000;
      width: max-content;
      max-width: min(420px, calc(100vw - 16px));
      max-height: min(300px, 55dvh);
      padding: 2px 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      border: 1px solid #c6ccd5;
      border-radius: 4px;
      background: #fff;
      box-shadow: 0 8px 24px rgb(16 24 40 / 22%);
    }

    .selector-opcion {
      padding: 8px 12px;
      font-size: 15px;
      line-height: 1.3;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      cursor: pointer;
      user-select: none;

      &.sangria {
        padding-left: 28px;
      }

      .icono {
        display: inline-grid;
        vertical-align: -3px;
        margin-right: 8px;

        svg {
          width: 18px;
          height: 18px;
        }
      }

      &.activa {
        background: #1a73e8;
        color: #fff;
      }

      &.elegida:not(.activa) {
        font-weight: 600;
      }

      &.deshabilitada {
        opacity: 0.45;
        cursor: default;

        &.activa {
          background: #eef1f5;
          color: var(--texto-suave);
        }
      }
    }

    .selector-vacio {
      padding: 8px 10px;
      color: var(--texto-suave);
      font-size: 14px;
    }

    // Incrustado en otro control (p. ej. la unidad de una medida): sin borde propio.
    :host(.sin-borde) .selector-boton {
      min-height: 0;
      padding: 7px 6px;
      border: 0;
      border-radius: 0;
      background: transparent;
      box-shadow: none;
      color: var(--texto-suave);
    }

    @media (max-width: 699px) {
      .selector-boton {
        min-height: 42px;
        font-size: 16px;
      }

      .selector-opcion {
        padding-block: 11px;
        font-size: 16px;
      }
    }
  `,
  host: {
    class: 'selector',
    '[class.sin-borde]': 'sinBorde()',
    '[class.solo-iconos]': '!!iconoBoton()',
    '(document:click)': 'cerrarSiFuera($event)',
    '(document:keydown.escape)': 'cerrar()',
  },
})
export class Selector implements ControlValueAccessor {
  readonly opciones = input.required<readonly OpcionSelector[]>();
  /** Nombre del campo (para lectores de pantalla). */
  readonly etiqueta = input('');
  /** Texto que se muestra mientras no hay opción elegida. */
  readonly vacio = input('');
  /** Deshabilitado desde la plantilla (además del estado del formulario). */
  readonly deshabilitado = input(false);
  /** Sin borde ni fondo propios, para incrustarlo dentro de otro control. */
  readonly sinBorde = input(false);
  /** Se enfoca al aparecer (el primer desplegable de una ventana). */
  readonly autofoco = input(false);
  /** Sin el icono «v» de desplegar (deja más sitio al texto, como el selector de categoría). */
  readonly sinFlecha = input(false);
  /**
   * Botón compacto: en vez del texto muestra este icono y el de la opción elegida (las opciones
   * deben tener icono). `etiqueta` y el texto de la opción van en el título.
   */
  readonly iconoBoton = input<NombreIcono | null>(null);
  /** Cambia la opción elegida (para quien no use ngModel/formControl). */
  readonly cambio = output<string | null>();

  protected readonly idPanel = 'selector-' + ++contador;
  protected readonly abierto = signal(false);
  protected readonly activo = signal(-1);
  protected readonly haciaArriba = signal(false);
  protected readonly aLaDerecha = signal(false);
  protected readonly posicion = signal<{
    izquierda: number;
    derecha: number;
    arriba: number;
    abajo: number;
    ancho: number;
  } | null>(null);

  private readonly valorInterno = signal<string | null>(null);
  private readonly deshabilitadoPorForm = signal(false);
  private readonly boton = viewChild<ElementRef<HTMLButtonElement>>('boton');
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  private alCambiar: (valor: string | null) => void = () => {};
  private alTocar: () => void = () => {};
  private letras = '';
  private temporizadorLetras?: ReturnType<typeof setTimeout>;
  private quitarEscuchas?: () => void;

  protected readonly valor = this.valorInterno.asReadonly();
  protected readonly inactivo = computed(() => this.deshabilitado() || this.deshabilitadoPorForm());
  protected readonly seleccionada = computed(() =>
    this.opciones().find((o) => o.valor === this.valorInterno()),
  );
  protected readonly texto = computed(() => this.seleccionada()?.texto ?? this.vacio());
  protected readonly sinOpcionElegida = computed(() => !this.seleccionada());
  protected readonly activoId = computed(() =>
    this.abierto() && this.activo() >= 0 ? `${this.idPanel}-${this.activo()}` : null,
  );

  constructor() {
    afterNextRender(() => {
      if (this.autofoco()) this.boton()?.nativeElement.focus();
    });
    this.destroyRef.onDestroy(() => this.quitarEscuchas?.());
  }

  writeValue(valor: string | null): void {
    this.valorInterno.set(valor ?? null);
  }

  registerOnChange(fn: (valor: string | null) => void): void {
    this.alCambiar = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.alTocar = fn;
  }

  setDisabledState(deshabilitado: boolean): void {
    this.deshabilitadoPorForm.set(deshabilitado);
  }

  protected alternar(): void {
    if (this.inactivo()) return;
    if (this.abierto()) this.cerrar();
    else this.abrir();
  }

  protected abrir(): void {
    const elegida = this.opciones().findIndex(
      (o) => o.valor === this.valorInterno() && !o.deshabilitada,
    );
    this.activo.set(elegida >= 0 ? elegida : this.primerHabilitado());

    const caja = this.boton()?.nativeElement.getBoundingClientRect();
    if (caja) {
      const margen = 8;
      const alturaAbajo = window.innerHeight - caja.bottom - margen;
      const alturaArriba = caja.top - margen;
      this.haciaArriba.set(alturaAbajo < 220 && alturaArriba > alturaAbajo);
      this.aLaDerecha.set(caja.left > window.innerWidth / 2);
      this.posicion.set({
        izquierda: Math.max(margen, caja.left),
        derecha: Math.max(margen, window.innerWidth - caja.right),
        arriba: caja.bottom + 2,
        abajo: window.innerHeight - caja.top + 2,
        ancho: Math.min(caja.width, window.innerWidth - 2 * margen),
      });
    }

    this.abierto.set(true);
    this.alTocar();
    this.escucharDesplazamiento();
  }

  protected cerrar(): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    this.quitarEscuchas?.();
    this.quitarEscuchas = undefined;
  }

  protected entrar(indice: number, opcion: OpcionSelector): void {
    if (!opcion.deshabilitada) this.activo.set(indice);
  }

  protected elegir(opcion: OpcionSelector): void {
    if (opcion.deshabilitada) return;
    this.valorInterno.set(opcion.valor);
    this.alCambiar(opcion.valor);
    this.cambio.emit(opcion.valor);
    this.cerrar();
    this.boton()?.nativeElement.focus();
  }

  protected alTeclear(evento: KeyboardEvent): void {
    switch (evento.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        evento.preventDefault();
        if (!this.abierto()) this.abrir();
        else this.mover(evento.key === 'ArrowDown' ? 1 : -1);
        break;
      case 'Enter':
      case ' ':
        evento.preventDefault();
        if (!this.abierto()) this.abrir();
        else this.elegirActiva();
        break;
      case 'Home':
        if (this.abierto()) {
          evento.preventDefault();
          this.activo.set(this.primerHabilitado());
        }
        break;
      case 'End':
        if (this.abierto()) {
          evento.preventDefault();
          this.activo.set(this.ultimoHabilitado());
        }
        break;
      case 'Tab':
        this.cerrar();
        break;
      case 'Escape':
        if (this.abierto()) {
          evento.preventDefault();
          this.cerrar();
        }
        break;
      default:
        // Búsqueda escribiendo las primeras letras, como en un desplegable nativo.
        if (evento.key.length === 1 && !evento.ctrlKey && !evento.metaKey && !evento.altKey) {
          evento.preventDefault();
          if (!this.abierto()) this.abrir();
          this.buscarLetras(evento.key);
        }
    }
  }

  protected cerrarSiFuera(evento: Event): void {
    if (!this.abierto()) return;
    const destino = evento.target as Node | null;
    if (destino && this.anfitrion.nativeElement.contains(destino)) return;
    this.cerrar();
  }

  /** Al desplazar la página, el panel (fijo) quedaría descolocado: se cierra como un `<select>`. */
  private escucharDesplazamiento(): void {
    this.quitarEscuchas?.();
    const alDesplazar = (evento: Event): void => {
      const destino = evento.target as Node | null;
      if (destino && this.anfitrion.nativeElement.contains(destino)) return;
      this.cerrar();
    };
    const alRedimensionar = (): void => this.cerrar();
    document.addEventListener('scroll', alDesplazar, true);
    window.addEventListener('resize', alRedimensionar);
    this.quitarEscuchas = () => {
      document.removeEventListener('scroll', alDesplazar, true);
      window.removeEventListener('resize', alRedimensionar);
    };
  }

  private elegirActiva(): void {
    const opcion = this.opciones()[this.activo()];
    if (opcion) this.elegir(opcion);
  }

  private mover(paso: number): void {
    const opciones = this.opciones();
    if (!opciones.length) return;
    let indice = this.activo();
    for (let intento = 0; intento < opciones.length; intento++) {
      indice = (indice + paso + opciones.length) % opciones.length;
      if (!opciones[indice].deshabilitada) {
        this.activo.set(indice);
        return;
      }
    }
  }

  private primerHabilitado(): number {
    return this.opciones().findIndex((o) => !o.deshabilitada);
  }

  private ultimoHabilitado(): number {
    for (let i = this.opciones().length - 1; i >= 0; i--) {
      if (!this.opciones()[i].deshabilitada) return i;
    }
    return -1;
  }

  private buscarLetras(letra: string): void {
    this.letras += letra.toLowerCase();
    clearTimeout(this.temporizadorLetras);
    this.temporizadorLetras = setTimeout(() => (this.letras = ''), 700);
    const indice = this.opciones().findIndex(
      (o) => !o.deshabilitada && o.texto.toLowerCase().startsWith(this.letras),
    );
    if (indice >= 0) this.activo.set(indice);
  }
}
