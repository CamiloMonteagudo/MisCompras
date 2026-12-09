import { Component, computed, effect, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Icono } from './icono';

/** Separación entre el campo y el panel, y margen mínimo con los bordes de la ventana (px). */
const HUECO = 4;
/** Id de la fila «Nueva…» de la lista (nunca llega al control del formulario). */
const NUEVA = '__nueva__';
const MARGEN = 8;
/** Alto máximo de la lista y ancho mínimo del panel al escribir un nombre nuevo (px). */
const ALTO_MAXIMO = 480;
const ANCHO_MINIMO_ALTA = 340;
/** Ancho de la lista: el de su texto más largo, entre estos límites (y nunca menos que el campo). */
const ANCHO_MINIMO_LISTA = 230;
const ANCHO_MAXIMO_LISTA = 360;

/**
 * Desplegable propio con una opción «Nueva…» para crear una opción sin salir del formulario.
 *
 * No usa `<select>`: la lista nativa la dibuja el sistema, puede salirse de la pantalla y no deja
 * llegar a las últimas opciones. Aquí la lista es un panel flotante (API `popover`, en la capa
 * superior, por encima del modal y sin mover nada de la página) que se abre hacia abajo o hacia
 * arriba según el espacio, con su alto limitado y desplazamiento propio. «Nueva…» es la última opción de la lista (la más alejada del campo); al pulsarla, el mismo panel pasa a pedir el nombre con aceptar
 * (o Intro) y cancelar (o Esc). Quien lo usa recibe `crear` con el nombre, comprueba si ya existe
 * (y entonces la elige) o la crea, y la deja elegida en el control.
 *
 * Teclado: Intro, Espacio o ↓ abren; ↑ ↓ Inicio Fin recorren; Intro elige; Esc o Tab cierran.
 */
@Component({
  selector: 'app-selector-con-alta',
  imports: [Icono],
  template: `
    <button #disparador type="button" class="disparador" role="combobox" aria-haspopup="listbox"
            [attr.aria-label]="etiqueta() + ': ' + (elegida()?.nombre ?? vacio())" [attr.aria-expanded]="abierto()" [attr.aria-controls]="idPanel"
            [disabled]="deshabilitado()" (click)="alternar()" (keydown)="teclaDisparador($event)"
            (blur)="control().markAsTouched()">
      <span class="texto-elegido">{{ elegida()?.nombre ?? ' ' }}</span>
    </button>

    <div #panel popover="manual" class="panel" [class.hacia-arriba]="haciaArriba()" [id]="idPanel" (keydown)="teclaPanel($event)">
      @if (abierto()) {
        @if (creando()) {
          <div class="alta">
            <span class="alta-titulo">{{ textoNueva() }}</span>
            <div class="alta-fila">
              <input autocomplete="off" #nombre maxlength="40" placeholder="Nombre" [attr.aria-label]="textoNueva()"
                     (keydown.enter)="$event.preventDefault(); aceptar(nombre.value)" />
              <!-- Como en la cabecera de las fichas: cancelar y, el más a la derecha, aceptar. -->
              <button type="button" class="btn boton-alta" title="Cancelar" aria-label="Cancelar"
                      (click)="cerrar()">✕</button>
              <button type="button" class="btn btn-primario boton-alta" title="Aceptar" aria-label="Aceptar"
                      (click)="aceptar(nombre.value)">
                <app-icono nombre="confirmar" />
              </button>
            </div>
          </div>
        } @else {
          <ul #lista class="opciones" role="listbox" tabindex="-1" [attr.aria-label]="etiqueta()"
              [attr.aria-activedescendant]="idOpcion(activa())">
            @for (o of filas(); track o.id; let i = $index) {
              @if (o.id === nueva) {
                <li role="option" class="opcion-nueva" [id]="idOpcion(i)" aria-selected="false"
                    [class.activa]="i === activa()" (pointermove)="activa.set(i)" (click)="elegir(o.id)">
                  <app-icono nombre="nuevo" />
                  {{ o.nombre }}
                </li>
              } @else {
                <!-- La opción vacía se ve en blanco; el texto («Sin categoría») es para los lectores de pantalla. -->
                <li role="option" [id]="idOpcion(i)" [attr.aria-selected]="o.id === (valor() ?? '')"
                    [attr.aria-label]="o.id === '' ? vacio() : null"
                    [class.activa]="i === activa()" [class.elegida]="o.id === (valor() ?? '')"
                    (pointermove)="activa.set(i)" (click)="elegir(o.id)">
                  {{ o.id === '' ? ' ' : o.nombre }}
                </li>
              }
            }
          </ul>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    /* Mismo aspecto que un <select> del formulario. */
    .disparador {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
      min-width: 0;
      padding: 7px 8px 7px 10px;
      border: 1px solid #cfd5de;
      border-radius: 6px;
      background: #fff;
      text-align: left;
      cursor: pointer;

      &:focus-visible,
      &[aria-expanded='true'] {
        border-color: var(--primario);
        outline: none;
        box-shadow: 0 0 0 3px var(--primario-suave);
      }

      /* Sin opciones posibles (subcategoría sin categoría): gris y no se abre. */
      &:disabled {
        border-color: #dde1e7;
        background: #eef0f3;
        cursor: not-allowed;
      }
    }

    .texto-elegido {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    /* Panel flotante: posición y tamaño los fija posicionar(). */
    .panel {
      position: fixed;
      inset: auto;
      margin: 0;
      padding: 0;
      overflow: hidden;
      border: 1px solid #cfd5de;
      border-radius: 8px;
      background: #fff;
      box-shadow: 0 8px 24px rgb(0 0 0 / 18%);

      &:popover-open {
        display: flex;
        flex-direction: column;
      }

      /*
       * Abierto hacia arriba, en espejo: lo más cercano al campo sigue siendo «Sin…» y lo más
       * alejado, «Nueva…».
       */
      &.hacia-arriba:popover-open {
        flex-direction: column-reverse;
      }

      &.hacia-arriba .opciones {
        display: flex;
        flex-direction: column-reverse;
      }

    }

    .opciones {
      flex: 1 1 auto;
      min-height: 0;
      margin: 0;
      padding: 4px 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      list-style: none;
      outline: none;

      li {
        flex-shrink: 0;
        padding: 9px 12px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        cursor: pointer;

        &.activa {
          background: var(--primario-suave);
        }

        &.elegida {
          font-weight: 600;
          color: var(--primario-oscuro);
        }
      }
    }

    .opciones li.opcion-nueva {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--primario);
      font-weight: 600;
    }

    .alta {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
    }

    .alta-titulo {
      font-weight: 600;
    }

    .alta-fila {
      display: flex;
      align-items: center;
      gap: 8px;

      input {
        flex: 1;
        min-width: 0;
      }
    }

    .boton-alta {
      flex-shrink: 0;
      justify-content: center;
      width: 40px;
      height: 36px;
      padding: 0;
      font-size: 15px;
    }
  `,
})
export class SelectorConAlta {
  private static siguiente = 0;

  readonly control = input.required<FormControl<string | null>>();
  readonly opciones = input.required<readonly { id: string; nombre: string }[]>();
  /** «Categoría», «Subcategoría», «Comercio». */
  readonly etiqueta = input.required<string>();
  /** Para el texto de la opción: «Nuevo comercio» en vez de «Nueva …». */
  readonly masculino = input(false);
  /** La lista empieza con una fila en blanco para dejar el campo vacío (no en los obligatorios). */
  readonly permitirVacio = input(true);
  /** Nombre de la opción vacía, para los lectores de pantalla (se ve en blanco). */
  readonly vacio = input('— Ninguna —');
  /** Se pide crear una opción con este nombre (ya sin espacios sobrantes y no vacío). */
  readonly crear = output<string>();

  protected readonly idPanel = `selector-con-alta-${SelectorConAlta.siguiente++}`;
  protected readonly textoNueva = computed(
    () => `${this.masculino() ? 'Nuevo' : 'Nueva'} ${this.etiqueta().toLowerCase()}`,
  );
  /** Copia del valor y del estado del control, para pintar el campo. */
  protected readonly valor = signal<string | null>(null);
  protected readonly deshabilitado = signal(false);
  protected readonly elegida = computed(() => this.opciones().find((o) => o.id === this.valor()) ?? null);
  protected readonly nueva = NUEVA;
  /** Filas de la lista: la opción vacía (id ''), las opciones y, la última, «Nueva…». */
  protected readonly filas = computed(() => [
    ...(this.permitirVacio() ? [{ id: '', nombre: this.vacio() }] : []),
    ...this.opciones(),
    { id: NUEVA, nombre: `${this.textoNueva()}…` },
  ]);

  protected readonly abierto = signal(false);
  protected readonly creando = signal(false);
  /** Fila resaltada (con el ratón o las flechas). */
  protected readonly activa = signal(0);
  /** El panel se abre hacia arriba (no cabe debajo). Se decide al abrir y se mantiene al pedir el nombre. */
  protected readonly haciaArriba = signal(false);
  private direccionDecidida = false;

  private readonly disparador = viewChild.required<ElementRef<HTMLButtonElement>>('disparador');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');
  private readonly nombre = viewChild<ElementRef<HTMLInputElement>>('nombre');

  constructor() {
    effect((alLimpiar) => {
      const c = this.control();
      const copiar = () => {
        this.valor.set(c.value);
        this.deshabilitado.set(c.disabled);
        if (c.disabled) this.cerrar(false);
      };
      copiar();
      const sub = c.events.subscribe(copiar);
      alLimpiar(() => sub.unsubscribe());
    });

    // Mientras está abierto: se recoloca al desplazar o cambiar el tamaño de la ventana (también al
    // salir el teclado en el móvil) y se cierra al pulsar fuera.
    effect((alLimpiar) => {
      if (!this.abierto()) return;
      // El desplazamiento de la propia lista no mueve el campo: no hay que recolocar.
      const recolocar = (e: Event) => {
        if (e.target instanceof Node && this.panel().nativeElement.contains(e.target)) return;
        this.posicionar();
      };
      const fuera = (e: PointerEvent) => {
        const destino = e.target as Node;
        if (!this.panel().nativeElement.contains(destino) && !this.disparador().nativeElement.contains(destino)) {
          this.cerrar(false);
        }
      };
      window.addEventListener('resize', recolocar);
      window.visualViewport?.addEventListener('resize', recolocar);
      document.addEventListener('scroll', recolocar, true);
      document.addEventListener('pointerdown', fuera, true);
      alLimpiar(() => {
        window.removeEventListener('resize', recolocar);
        window.visualViewport?.removeEventListener('resize', recolocar);
        document.removeEventListener('scroll', recolocar, true);
        document.removeEventListener('pointerdown', fuera, true);
      });
    });
  }

  protected idOpcion(i: number): string {
    return `${this.idPanel}-${i}`;
  }

  protected alternar(): void {
    if (this.abierto()) this.cerrar();
    else this.abrir();
  }

  private abrir(): void {
    if (this.deshabilitado()) return;
    const actual = this.filas().findIndex((o) => o.id === (this.valor() ?? ''));
    this.activa.set(Math.max(actual, 0));
    this.creando.set(false);
    this.direccionDecidida = false;
    this.abierto.set(true);
    this.panel().nativeElement.showPopover();
    // Tras pintarse la lista: colocarla, llevar a la vista la opción elegida y darle el foco.
    setTimeout(() => {
      this.posicionar();
      this.verActiva();
      this.lista()?.nativeElement.focus({ preventScroll: true });
    });
  }

  /** Cierra el panel (y, si `devolverFoco`, vuelve al campo). */
  protected cerrar(devolverFoco = true): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    this.creando.set(false);
    const panel = this.panel().nativeElement;
    if (panel.matches(':popover-open')) panel.hidePopover();
    if (devolverFoco) this.disparador().nativeElement.focus();
  }

  protected elegir(id: string): void {
    if (id === NUEVA) {
      this.pedirNombre();
      return;
    }
    const c = this.control();
    if ((c.value ?? '') !== id) {
      c.setValue(id || null);
      c.markAsDirty();
    }
    this.cerrar();
  }

  protected pedirNombre(): void {
    this.creando.set(true);
    setTimeout(() => {
      this.posicionar();
      this.nombre()?.nativeElement.focus({ preventScroll: true });
    });
  }

  protected aceptar(nombre: string): void {
    const limpio = nombre.trim();
    if (!limpio) {
      this.nombre()?.nativeElement.focus();
      return;
    }
    this.cerrar();
    this.crear.emit(limpio);
  }

  protected teclaDisparador(e: KeyboardEvent): void {
    if (this.abierto()) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.abrir();
    }
  }

  protected teclaPanel(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      // Que no llegue al modal (cerraría la ficha).
      e.preventDefault();
      e.stopPropagation();
      this.cerrar();
      return;
    }
    if (e.key === 'Tab') {
      this.cerrar();
      return;
    }
    if (this.creando()) return;
    const ultima = this.filas().length - 1;
    const siguiente = Math.min(this.activa() + 1, ultima);
    const anterior = Math.max(this.activa() - 1, 0);
    const mover: Record<string, number> = {
      ArrowDown: this.haciaArriba() ? anterior : siguiente,
      ArrowUp: this.haciaArriba() ? siguiente : anterior,
      Home: 0,
      End: ultima,
      PageDown: Math.min(this.activa() + 8, ultima),
      PageUp: Math.max(this.activa() - 8, 0),
    };
    if (e.key in mover) {
      e.preventDefault();
      this.activa.set(mover[e.key]);
      this.verActiva();
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target === this.lista()?.nativeElement) {
      e.preventDefault();
      this.elegir(this.filas()[this.activa()].id);
    }
  }

  private verActiva(): void {
    document.getElementById(this.idOpcion(this.activa()))?.scrollIntoView({ block: 'nearest' });
  }

  /**
   * Coloca el panel junto al campo, dentro de la parte visible de la ventana: debajo si cabe y, si
   * no, donde haya más sitio, con el alto limitado a ese sitio (la lista se desplaza dentro).
   */
  private posicionar(): void {
    if (!this.abierto()) return;
    const panel = this.panel().nativeElement;
    const campo = this.disparador().nativeElement.getBoundingClientRect();
    const vista = window.visualViewport;
    const altoVista = vista?.height ?? window.innerHeight;
    const anchoVista = vista?.width ?? window.innerWidth;
    const arribaVista = vista?.offsetTop ?? 0;
    const izquierdaVista = vista?.offsetLeft ?? 0;

    let anchoDeseado: number;
    if (this.creando()) {
      anchoDeseado = Math.max(campo.width, ANCHO_MINIMO_ALTA);
    } else {
      // Ancho de la opción más larga («Nueva subcategoría…» incluida), con algo de holgura.
      panel.style.width = 'max-content';
      const texto = panel.offsetWidth + 16;
      anchoDeseado = Math.max(campo.width, Math.min(Math.max(texto, ANCHO_MINIMO_LISTA), ANCHO_MAXIMO_LISTA));
    }
    const ancho = Math.min(anchoDeseado, anchoVista - 2 * MARGEN);
    const izquierda = Math.min(
      Math.max(campo.left, izquierdaVista + MARGEN),
      izquierdaVista + anchoVista - MARGEN - ancho,
    );

    panel.style.width = `${ancho}px`;
    panel.style.left = `${izquierda}px`;
    // Alto que pide el contenido (la lista, entera), sin quitar el límite actual: quitarlo, aunque
    // sea un instante, devuelve la lista arriba del todo.
    const lista = this.lista()?.nativeElement;
    const contenido = [...panel.children].reduce(
      (suma, hijo) => suma + (hijo === lista ? lista.scrollHeight : (hijo as HTMLElement).offsetHeight),
      panel.offsetHeight - panel.clientHeight,
    );
    const natural = Math.min(contenido, ALTO_MAXIMO);
    const debajo = arribaVista + altoVista - campo.bottom - HUECO - MARGEN;
    const encima = campo.top - arribaVista - HUECO - MARGEN;
    // La primera vez, debajo si cabe y, si no, donde haya más sitio. Después (al pedir el nombre,
    // al desplazar la página…) se mantiene, salvo que en ese lado ya no quepa y en el otro sí.
    let haciaArriba = this.haciaArriba();
    if (!this.direccionDecidida) {
      haciaArriba = debajo < natural && encima > debajo;
      this.direccionDecidida = true;
    } else if ((haciaArriba ? encima : debajo) < natural && (haciaArriba ? debajo : encima) >= natural) {
      haciaArriba = !haciaArriba;
    }
    this.haciaArriba.set(haciaArriba);
    const alto = Math.max(Math.min(natural, haciaArriba ? encima : debajo), 0);

    panel.style.maxHeight = `${alto}px`;
    panel.style.top = haciaArriba ? `${campo.top - HUECO - alto}px` : `${campo.bottom + HUECO}px`;
  }
}
