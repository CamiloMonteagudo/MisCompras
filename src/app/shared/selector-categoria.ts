import { Component, computed, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl } from '@angular/forms';
import { DatosStore } from '../core/datos.store';
import { Categoria, Subcategoria } from '../core/modelos';
import { Icono } from './icono';

/** Separación entre el campo y el panel, y margen mínimo con los bordes de la ventana (px). */
const HUECO = 4;
const MARGEN = 8;
/** Alto máximo de la lista y ancho mínimo del panel al escribir un nombre nuevo (px). */
const ALTO_MAXIMO = 480;
const ANCHO_MINIMO_ALTA = 340;

/**
 * Categorías desplegadas en el panel. Al abrirlo solo queda desplegada la de la subcategoría elegida (si la
 * hay); mientras está abierto, el botón v de cada categoría la despliega o contrae.
 */
const desplegadas = signal<ReadonlySet<string>>(new Set());

/** Valor de la categoría para «Sin categoría» en el modo filtro (productos sin categoría). */
export const SIN_CATEGORIA = '__sin-categoria__';

type Fila =
  | { tipo: 'vacia'; clave: string }
  | { tipo: 'categoria'; clave: string; c: Categoria }
  | { tipo: 'sub'; clave: string; c: Categoria; s: Subcategoria; ultima: boolean }
  /** Categoría desplegada sin subcategorías: fila en blanco con el botón de añadir. */
  | { tipo: 'sin-sub'; clave: string; c: Categoria }
  | { tipo: 'nueva'; clave: string }
  /** Modo filtro: los productos sin categoría. */
  | { tipo: 'ninguna'; clave: string };

/**
 * Desplegable de categoría y subcategoría en un solo campo («Lácteos / Leche»). Los dos datos son
 * opcionales: se puede elegir solo la categoría, una subcategoría (que elige también su categoría) o
 * la fila en blanco (sin categoría).
 *
 * El panel flotante (API `popover`, como el de SelectorConAlta) lista las categorías, cada una con un
 * botón al final para desplegar o contraer sus subcategorías, que aparecen debajo con sangría. La
 * última subcategoría de cada grupo (o una fila en blanco si no tiene) lleva «+» para crear una nueva
 * en esa categoría. Al final, «Nueva categoría…». Para crear, el mismo panel pide el nombre.
 *
 * Teclado: Intro, Espacio o ↓ abren; ↑ ↓ Inicio Fin recorren; → despliega y ← contrae (o va a la
 * categoría); Intro elige (en la fila en blanco de un grupo, pide la subcategoría nueva); Esc o Tab
 * cierran.
 *
 * Modo filtro (`filtro`): para elegir qué productos ver. Sin las opciones de crear; la fila en blanco
 * muestra el texto `vacio` (p. ej. «Todas las categorías») y al final está «Sin categoría»
 * (valor SIN_CATEGORIA). Solo las categorías con subcategorías tienen el botón de desplegar.
 */
@Component({
  selector: 'app-selector-categoria',
  imports: [Icono],
  template: `
    <button #disparador type="button" class="disparador" role="combobox" aria-haspopup="listbox"
            [attr.aria-label]="'Categoría/Subcategoría: ' + (texto() || 'Sin categoría')"
            [attr.aria-expanded]="abierto()" [attr.aria-controls]="idPanel"
            (click)="alternar()" (keydown)="teclaDisparador($event)">
      <span class="texto-elegido" [class.placeholder]="!texto()">{{ texto() || vacio() || ' ' }}</span>
    </button>

    <div #panel popover="manual" class="panel" [class.hacia-arriba]="haciaArriba()" [id]="idPanel"
         (keydown)="teclaPanel($event)">
      @if (abierto()) {
        @if (creando(); as alta) {
          <div class="alta">
            <span class="alta-titulo">{{ alta.titulo }}</span>
            <div class="alta-fila">
              <input autocomplete="off" #nombre maxlength="40" placeholder="Nombre" [attr.aria-label]="alta.titulo"
                     (keydown.enter)="$event.preventDefault(); aceptar(nombre.value)" />
              <button type="button" class="btn boton-alta" title="Cancelar" aria-label="Cancelar"
                      (click)="cancelarAlta()">✕</button>
              <button type="button" class="btn btn-primario boton-alta" title="Aceptar" aria-label="Aceptar"
                      (click)="aceptar(nombre.value)">
                <app-icono nombre="confirmar" />
              </button>
            </div>
          </div>
        } @else {
          <ul #lista class="opciones" role="listbox" tabindex="-1" aria-label="Categoría/Subcategoría"
              [attr.aria-activedescendant]="idOpcion(activa())">
            @for (f of filas(); track f.clave; let i = $index) {
              @switch (f.tipo) {
                @case ('vacia') {
                  <!-- Se ve en blanco; el texto es para los lectores de pantalla. -->
                  <li role="option" [id]="idOpcion(i)" aria-label="Sin categoría"
                      [attr.aria-selected]="!categoriaId()" [class.activa]="i === activa()"
                      (pointermove)="activa.set(i)" (click)="elegir(f)">
                    <span class="nombre texto-vacio">{{ vacio() || ' ' }}</span>
                  </li>
                }
                @case ('categoria') {
                  @let abierta = estaDesplegada(f.c.id);
                  <li role="option" class="fila-categoria" [id]="idOpcion(i)"
                      [attr.aria-selected]="categoriaId() === f.c.id && !subcategoriaId()"
                      [attr.aria-expanded]="abierta" [class.activa]="i === activa()"
                      [class.elegida]="categoriaId() === f.c.id && !subcategoriaId()"
                      [class.contiene]="categoriaId() === f.c.id && !!subcategoriaId()"
                      (pointermove)="activa.set(i)" (click)="elegir(f)">
                    <span class="nombre">{{ f.c.nombre }}</span>
                    @if (!filtro() || f.c.subcategorias.length) {
                    <button type="button" class="boton-fila boton-desplegar" tabindex="-1"
                            [class.desplegado]="abierta"
                            [title]="(abierta ? 'Ocultar' : 'Ver') + ' las subcategorías de ' + f.c.nombre"
                            [attr.aria-label]="(abierta ? 'Ocultar' : 'Ver') + ' las subcategorías de ' + f.c.nombre"
                            (click)="$event.stopPropagation(); conmutar(f.c.id)">
                      <app-icono nombre="desplegar" />
                    </button>
                    }
                  </li>
                }
                @case ('sub') {
                  <li role="option" class="fila-sub" [id]="idOpcion(i)"
                      [attr.aria-selected]="subcategoriaId() === f.s.id" [class.activa]="i === activa()"
                      [class.elegida]="subcategoriaId() === f.s.id"
                      (pointermove)="activa.set(i)" (click)="elegir(f)">
                    <span class="nombre">{{ f.s.nombre }}</span>
                    @if (f.ultima && !filtro()) {
                      <button type="button" class="boton-fila boton-anadir" tabindex="-1"
                              [title]="'Nueva subcategoría en ' + f.c.nombre"
                              [attr.aria-label]="'Nueva subcategoría en ' + f.c.nombre"
                              (click)="$event.stopPropagation(); pedirSubcategoria(f.c)">
                        <app-icono nombre="nuevo" />
                      </button>
                    }
                  </li>
                }
                @case ('sin-sub') {
                  <li role="option" class="fila-sub" [id]="idOpcion(i)" aria-selected="false"
                      [attr.aria-label]="'Nueva subcategoría en ' + f.c.nombre" [class.activa]="i === activa()"
                      (pointermove)="activa.set(i)" (click)="pedirSubcategoria(f.c)">
                    <span class="nombre">&nbsp;</span>
                    <span class="boton-fila boton-anadir" [title]="'Nueva subcategoría en ' + f.c.nombre">
                      <app-icono nombre="nuevo" />
                    </span>
                  </li>
                }
                @case ('ninguna') {
                  <li role="option" [id]="idOpcion(i)" [attr.aria-selected]="categoriaId() === sinCategoria"
                      [class.activa]="i === activa()" [class.elegida]="categoriaId() === sinCategoria"
                      (pointermove)="activa.set(i)" (click)="elegir(f)">
                    <span class="nombre">Sin categoría</span>
                  </li>
                }
                @case ('nueva') {
                  <li role="option" class="opcion-nueva" [id]="idOpcion(i)" aria-selected="false"
                      [class.activa]="i === activa()" (pointermove)="activa.set(i)" (click)="pedirCategoria()">
                    <app-icono nombre="nuevo" />
                    Nueva categoría…
                  </li>
                }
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

    /* Mismo aspecto que los demás desplegables del formulario. */
    .disparador {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
      min-width: 0;
      min-height: 34px;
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
    }

    .placeholder,
    .texto-vacio {
      color: var(--texto-suave);
    }

    .texto-elegido {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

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
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
        min-height: 38px;
        padding: 0 6px 0 12px;
        cursor: pointer;

        &.activa {
          background: var(--primario-suave);
        }

        &.elegida {
          font-weight: 600;
          color: var(--primario-oscuro);
        }

        /* Categoría de la subcategoría elegida. */
        &.contiene {
          color: var(--primario-oscuro);
        }
      }

      .nombre {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .fila-sub {
        padding-left: 30px;
        font-size: 0.95em;
      }
    }

    /* Botones al final de la fila: desplegar (v) y añadir (+). */
    .boton-fila {
      display: grid;
      place-items: center;
      flex-shrink: 0;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: none;
      color: var(--texto-suave);
      cursor: pointer;

      &:hover {
        background: #e8ecf1;
        color: var(--texto);
      }

      app-icono ::ng-deep svg {
        width: 18px;
        height: 18px;
      }
    }

    .boton-desplegar app-icono {
      display: grid;
      transition: transform 0.15s ease;
    }

    .boton-desplegar.desplegado app-icono {
      transform: rotate(180deg);
    }

    .boton-anadir {
      color: var(--primario);
    }

    .opciones li.opcion-nueva {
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

    /* Como los demás desplegables en el móvil. */
    @media (max-width: 699px) {
      .disparador {
        min-height: 42px;
        font-size: 16px;
      }
    }
  `,
})
export class SelectorCategoria {
  private static siguiente = 0;
  private readonly store = inject(DatosStore);

  readonly categoria = input.required<FormControl<string | null>>();
  readonly subcategoria = input.required<FormControl<string | null>>();
  /** Se pide crear una categoría con este nombre (ya sin espacios sobrantes y no vacío). */
  readonly crearCategoria = output<string>();
  /** Se pide crear una subcategoría en una categoría. */
  readonly crearSubcategoria = output<{ categoriaId: string; nombre: string }>();
  /** Modo filtro: sin crear categorías ni subcategorías y con «Sin categoría» al final. */
  readonly filtro = input(false);
  /** Texto de la fila en blanco y del campo cuando no hay categoría (p. ej. «Todas las categorías»). */
  readonly vacio = input('');

  protected readonly sinCategoria = SIN_CATEGORIA;

  protected readonly idPanel = `selector-categoria-${SelectorCategoria.siguiente++}`;
  /** Copia de los valores de los controles, para pintar. */
  protected readonly categoriaId = signal<string | null>(null);
  protected readonly subcategoriaId = signal<string | null>(null);
  /** «Lácteos / Leche», «Lácteos» o '' (sin categoría). */
  protected readonly texto = computed(() => {
    if (this.categoriaId() === SIN_CATEGORIA) return 'Sin categoría';
    const c = this.store.categoria(this.categoriaId());
    if (!c) return '';
    const s = this.store.subcategoria(c.id, this.subcategoriaId());
    return s ? `${c.nombre} / ${s.nombre}` : c.nombre;
  });

  protected readonly filas = computed<Fila[]>(() => {
    const abiertas = desplegadas();
    const filtro = this.filtro();
    const filas: Fila[] = [{ tipo: 'vacia', clave: '' }];
    for (const c of this.store.categorias()) {
      filas.push({ tipo: 'categoria', clave: c.id, c });
      if (!abiertas.has(c.id)) continue;
      if (!c.subcategorias.length && !filtro) filas.push({ tipo: 'sin-sub', clave: `${c.id}+`, c });
      c.subcategorias.forEach((s, i) =>
        filas.push({ tipo: 'sub', clave: `${c.id}/${s.id}`, c, s, ultima: i === c.subcategorias.length - 1 }),
      );
    }
    filas.push(filtro ? { tipo: 'ninguna', clave: SIN_CATEGORIA } : { tipo: 'nueva', clave: '__nueva__' });
    return filas;
  });

  protected readonly abierto = signal(false);
  /** Pidiendo el nombre: de una categoría o de una subcategoría (en `categoria`). */
  protected readonly creando = signal<{ titulo: string; categoria: Categoria | null } | null>(null);
  protected readonly activa = signal(0);
  protected readonly haciaArriba = signal(false);
  private direccionDecidida = false;

  private readonly disparador = viewChild.required<ElementRef<HTMLButtonElement>>('disparador');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');
  private readonly nombre = viewChild<ElementRef<HTMLInputElement>>('nombre');

  constructor() {
    effect((alLimpiar) => {
      const c = this.categoria();
      const s = this.subcategoria();
      const copiar = () => {
        this.categoriaId.set(c.value);
        this.subcategoriaId.set(s.value);
      };
      copiar();
      const subs = [c.events.subscribe(copiar), s.events.subscribe(copiar)];
      alLimpiar(() => subs.forEach((x) => x.unsubscribe()));
    });

    // Mientras está abierto: se recoloca al desplazar o cambiar el tamaño y se cierra al pulsar fuera.
    effect((alLimpiar) => {
      if (!this.abierto()) return;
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

  protected estaDesplegada(id: string): boolean {
    return desplegadas().has(id);
  }

  /** Botón v de una categoría: despliega o contrae sus subcategorías. */
  protected conmutar(id: string, abrir = !desplegadas().has(id)): void {
    const nuevas = new Set(desplegadas());
    if (abrir) nuevas.add(id);
    else nuevas.delete(id);
    desplegadas.set(nuevas);
    setTimeout(() => this.posicionar());
  }

  protected alternar(): void {
    if (this.abierto()) this.cerrar();
    else this.abrir();
  }

  private abrir(): void {
    // Al abrir solo se ve desplegado el grupo de la subcategoría elegida (si la hay); los demás, contraídos.
    const cat = this.categoriaId();
    desplegadas.set(new Set(cat && this.subcategoriaId() ? [cat] : []));
    const actual = this.filas().findIndex((f) =>
      f.tipo === 'sub'
        ? f.s.id === this.subcategoriaId()
        : f.tipo === 'categoria'
          ? f.c.id === cat && !this.subcategoriaId()
          : f.tipo === 'ninguna'
            ? cat === SIN_CATEGORIA
            : f.tipo === 'vacia' && !cat,
    );
    this.activa.set(Math.max(actual, 0));
    this.creando.set(null);
    this.direccionDecidida = false;
    this.abierto.set(true);
    this.panel().nativeElement.showPopover();
    setTimeout(() => {
      this.posicionar();
      this.verActiva();
      this.lista()?.nativeElement.focus({ preventScroll: true });
    });
  }

  protected cerrar(devolverFoco = true): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    this.creando.set(null);
    const panel = this.panel().nativeElement;
    if (panel.matches(':popover-open')) panel.hidePopover();
    if (devolverFoco) this.disparador().nativeElement.focus();
  }

  protected elegir(f: Fila): void {
    if (f.tipo === 'nueva') return this.pedirCategoria();
    if (f.tipo === 'sin-sub') return this.pedirSubcategoria(f.c);
    const categoria = f.tipo === 'vacia' ? null : f.tipo === 'ninguna' ? SIN_CATEGORIA : f.c.id;
    const subcategoria = f.tipo === 'sub' ? f.s.id : null;
    const c = this.categoria();
    const s = this.subcategoria();
    if (c.value !== categoria || s.value !== subcategoria) {
      c.setValue(categoria);
      s.setValue(subcategoria);
      c.markAsDirty();
      s.markAsDirty();
    }
    this.cerrar();
  }

  protected pedirCategoria(): void {
    this.pedirNombre({ titulo: 'Nueva categoría', categoria: null });
  }

  protected pedirSubcategoria(c: Categoria): void {
    this.pedirNombre({ titulo: `Nueva subcategoría en ${c.nombre}`, categoria: c });
  }

  private pedirNombre(alta: { titulo: string; categoria: Categoria | null }): void {
    this.creando.set(alta);
    setTimeout(() => {
      this.posicionar();
      this.nombre()?.nativeElement.focus({ preventScroll: true });
    });
  }

  /** ✕ al pedir el nombre: vuelve a la lista. */
  protected cancelarAlta(): void {
    this.creando.set(null);
    setTimeout(() => {
      this.posicionar();
      this.lista()?.nativeElement.focus({ preventScroll: true });
    });
  }

  protected aceptar(nombre: string): void {
    const limpio = nombre.trim();
    const alta = this.creando();
    if (!limpio || !alta) {
      this.nombre()?.nativeElement.focus();
      return;
    }
    this.cerrar();
    if (alta.categoria) this.crearSubcategoria.emit({ categoriaId: alta.categoria.id, nombre: limpio });
    else this.crearCategoria.emit(limpio);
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
      // Que no llegue al modal (cerraría la ficha). Pidiendo un nombre, vuelve a la lista.
      e.preventDefault();
      e.stopPropagation();
      if (this.creando()) this.cancelarAlta();
      else this.cerrar();
      return;
    }
    if (e.key === 'Tab') {
      this.cerrar();
      return;
    }
    if (this.creando()) return;
    const filas = this.filas();
    const fila = filas[this.activa()];
    const ultima = filas.length - 1;
    const mover: Record<string, number> = {
      ArrowDown: Math.min(this.activa() + 1, ultima),
      ArrowUp: Math.max(this.activa() - 1, 0),
      Home: 0,
      End: ultima,
      PageDown: Math.min(this.activa() + 8, ultima),
      PageUp: Math.max(this.activa() - 8, 0),
    };
    if (e.key in mover) {
      e.preventDefault();
      this.activa.set(mover[e.key]);
      this.verActiva();
    } else if (e.key === 'ArrowRight' && fila.tipo === 'categoria' && (!this.filtro() || fila.c.subcategorias.length)) {
      e.preventDefault();
      this.conmutar(fila.c.id, true);
    } else if (e.key === 'ArrowLeft' && 'c' in fila) {
      e.preventDefault();
      const id = fila.c.id;
      if (fila.tipo === 'categoria') this.conmutar(id, false);
      else this.activa.set(filas.findIndex((f) => f.tipo === 'categoria' && f.c.id === id));
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target === this.lista()?.nativeElement) {
      e.preventDefault();
      this.elegir(fila);
    }
  }

  private verActiva(): void {
    document.getElementById(this.idOpcion(this.activa()))?.scrollIntoView({ block: 'nearest' });
  }

  /**
   * Coloca el panel junto al campo (del mismo ancho), dentro de la parte visible de la ventana: debajo
   * si cabe y, si no, donde haya más sitio, con el alto limitado a ese sitio.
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

    const anchoDeseado = this.creando() ? Math.max(campo.width, ANCHO_MINIMO_ALTA) : campo.width;
    const ancho = Math.min(anchoDeseado, anchoVista - 2 * MARGEN);
    const izquierda = Math.min(
      Math.max(campo.left, izquierdaVista + MARGEN),
      izquierdaVista + anchoVista - MARGEN - ancho,
    );
    panel.style.width = `${ancho}px`;
    panel.style.left = `${izquierda}px`;
    const lista = this.lista()?.nativeElement;
    const contenido = [...panel.children].reduce(
      (suma, hijo) => suma + (hijo === lista ? lista.scrollHeight : (hijo as HTMLElement).offsetHeight),
      panel.offsetHeight - panel.clientHeight,
    );
    const natural = Math.min(contenido, ALTO_MAXIMO);
    const debajo = arribaVista + altoVista - campo.bottom - HUECO - MARGEN;
    const encima = campo.top - arribaVista - HUECO - MARGEN;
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
