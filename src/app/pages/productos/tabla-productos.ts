import { Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { Producto } from '../../core/modelos';
import {
  describirFormato,
  preciosReferencia,
} from '../../core/utilidades';
import { DialogosService } from '../../shared/dialogos.service';
import { EurosPipe, FechaPipe } from '../../shared/formato.pipes';
import { Icono } from '../../shared/icono';
import { Precio } from '../../shared/precio';
import { ProductoForm } from './producto-form';

/** Ancho en el que la fila no lleva botones y se toca para ver sus acciones. */
const CONSULTA_MOVIL = '(max-width: 699px)';

/**
 * Productos en filas (formato, comercio, precio y vigencia del descuento) con sus acciones: duplicar,
 * editar y borrar. La usan el catálogo de productos y el detalle de cada comercio.
 */
@Component({
  selector: 'app-tabla-productos',
  imports: [Precio, RouterLink, Icono, EurosPipe, FechaPipe, ProductoForm],
  template: `
    <div
      class="fila fila-cabecera fila-producto"
      [class.sin-comercio]="!mostrarComercio()"
      aria-hidden="true"
    >
      <span>Producto</span>
      @if (mostrarComercio()) {
        <span>Comercio</span>
      }
      <span class="num">Precio</span>
      <span>Incorporación</span>
      <span></span>
    </div>
    @for (p of productos(); track p.id) {
      @let r = referencias(p);
      <!-- En el móvil, tocar la fila muestra su menú de acciones. -->
      <div
        class="fila fila-producto"
        [class.sin-comercio]="!mostrarComercio()"
        [class.activa]="activo() === p.id"
        [attr.tabindex]="movil() ? 0 : null"
        [attr.role]="movil() ? 'button' : null"
        [attr.aria-haspopup]="movil() ? 'menu' : null"
        (click)="pulsarFila(p, $event)"
        (keydown.enter)="pulsarFila(p, $event)"
      >
        <div class="celda-nombre">
          <span class="negrita">{{ p.nombre }}</span>
          <span class="texto-suave detalle">
            {{ formato(p) }}
            @if (store.rutaCategoria(p); as ruta) {
              @if (formato(p)) {
                ·
              }
              {{ ruta }}
            }
          </span>
        </div>
        @if (mostrarComercio()) {
          <div class="celda-comercio texto-cortado">
            @if (store.comercio(p.comercioId); as c) {
              <a [routerLink]="['/comercios', c.id]" class="enlace-suave">{{ c.nombre }}</a>
            }
          </div>
        }
        <div class="celda-precio num">
          <app-precio [producto]="p" />
          @if (p.forma !== 'precio') {
            <!-- Por unidad, kilo o litro el precio ya lo dice. -->
          } @else if (r.unidad != null) {
            <span class="texto-suave detalle">{{ r.unidad | euros }}/ud</span>
          } @else if (r.kilo != null) {
            <span class="texto-suave detalle">{{ r.kilo | euros }}/kg</span>
          } @else if (r.litro != null) {
            <span class="texto-suave detalle">{{ r.litro | euros }}/l</span>
          }
        </div>
        <!-- Fecha en que se dio de alta (se pone sola al crearlo). -->
        <div class="celda-caducidad texto-suave" title="Fecha de incorporación">{{ p.fechaIncorporacion | fecha }}</div>
        <div class="celda-acciones">
          <div class="acciones-escritorio">
            <button
              type="button"
              class="btn-icono accion-anadir"
              title="Duplicar (p. ej. para otro comercio)"
              (click)="duplicando.set(p)"
            >
              <app-icono nombre="duplicar" />
            </button>
            <button
              type="button"
              class="btn-icono accion-editar"
              title="Editar"
              (click)="editando.set(p)"
            >
              <app-icono nombre="editar" />
            </button>
            <button type="button" class="btn-icono peligro" title="Borrar" (click)="borrar(p, $event)">
              <app-icono nombre="borrar" />
            </button>
          </div>
        </div>
      </div>
    } @empty {
      <ng-content />
    }

    <!-- Menú de acciones de la fila tocada (móvil): flota bajo el punto tocado. -->
    <div #menu popover="auto" class="menu-acciones menu-flotante" role="menu" (toggle)="alCambiarMenu($event)">
      @if (menuDe(); as p) {
        <button type="button" role="menuitem" (click)="duplicarDesdeMenu(p)">
          <app-icono nombre="duplicar" /> Duplicar
        </button>
        <button type="button" role="menuitem" (click)="editarDesdeMenu(p)">
          <app-icono nombre="editar" /> Editar
        </button>
        <button type="button" role="menuitem" class="peligro" (click)="borrarDesdeMenu(p)">
          <app-icono nombre="borrar" /> Borrar
        </button>
      }
    </div>

    <!-- Confirmación de borrado: flotante, como «¿Descartar los cambios?». -->
    <div
      #confirmacion
      popover="auto"
      class="confirmar-descartar confirmar-borrar"
      role="alertdialog"
      aria-label="¿Borrar el producto?"
      (toggle)="alCambiarConfirmacion($event)"
    >
      @if (borrandoDe(); as b) {
        <p>¿Borrar «{{ b.producto.nombre }}»?</p>
        @if (b.listas > 0) {
          <small class="ayuda">Se quitará de {{ b.listas }} lista(s) de la compra.</small>
        }
        <div class="confirmar-descartar-botones">
          <button #botonNoBorrar type="button" class="btn" (click)="cerrarConfirmacion()">Cancelar</button>
          <button type="button" class="btn btn-peligro" (click)="confirmarBorrado()">Borrar</button>
        </div>
      }
    </div>

    @if (editando(); as p) {
      <app-producto-form [producto]="p" (cerrar)="editando.set(null)" (guardado)="alGuardar()" />
    }

    @if (duplicando(); as p) {
      <app-producto-form
        [inicial]="p"
        [duplicar]="true"
        (cerrar)="duplicando.set(null)"
        (guardado)="alDuplicar($event)"
      />
    }
  `,
  host: {
    class: 'tarjeta filas',
  },
})
export class TablaProductos {
  readonly productos = input.required<Producto[]>();
  /** Columna del comercio (no hace falta dentro de un comercio). */
  readonly mostrarComercio = input(true);

  protected readonly store = inject(DatosStore);
  private readonly dialogos = inject(DialogosService);
  protected readonly editando = signal<Producto | null>(null);
  /** Producto del que se está creando una copia (que puede ser de otro comercio). */
  protected readonly duplicando = signal<Producto | null>(null);
  /** En el móvil no hay botones en la fila: al tocarla se abre su menú. */
  protected readonly movil = signal(false);
  /** Producto del menú abierto. */
  protected readonly menuDe = signal<Producto | null>(null);
  /** Producto que se va a borrar (con las listas en las que está), mientras se confirma. */
  protected readonly borrandoDe = signal<{ producto: Producto; listas: number } | null>(null);
  /** Fila resaltada: la del menú o la confirmación abiertos. */
  protected readonly activo = signal<string | null>(null);

  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');
  private readonly confirmacion = viewChild<ElementRef<HTMLElement>>('confirmacion');
  private readonly botonNoBorrar = viewChild<ElementRef<HTMLElement>>('botonNoBorrar');
  /** Dónde se tocó la fila (o el botón de borrar): el menú y la confirmación flotan ahí. */
  private ancla = { x: 0, y: 0 };
  /** Cuándo se abrió el último recuadro: el desplazamiento que provoca el propio toque no lo cierra. */
  private abiertoEn = 0;

  constructor() {
    const consulta = matchMedia(CONSULTA_MOVIL);
    const alCambiar = () => {
      this.movil.set(consulta.matches);
      this.cerrarFlotantes();
    };
    alCambiar();
    consulta.addEventListener('change', alCambiar);
    window.addEventListener('scroll', this.cerrarAlDesplazar, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() => {
      consulta.removeEventListener('change', alCambiar);
      window.removeEventListener('scroll', this.cerrarAlDesplazar, { capture: true });
    });
  }

  /** Tocar una fila en el móvil (fuera de sus enlaces) abre su menú bajo el dedo. */
  protected pulsarFila(p: Producto, ev: Event): void {
    if (!this.movil() || (ev.target as Element).closest('a, button')) return;
    const fila = ev.currentTarget as HTMLElement;
    const r = fila.getBoundingClientRect();
    const puntero = ev instanceof MouseEvent && ev.detail > 0;
    this.ancla = puntero ? { x: r.right - 12, y: ev.clientY } : { x: r.right - 16, y: r.bottom };
    this.cerrarConfirmacion();
    this.menuDe.set(p);
    this.activo.set(p.id);
    const panel = this.menu()?.nativeElement;
    if (!panel) return;
    panel.showPopover();
    this.abiertoEn = performance.now();
    this.colocar(panel);
    panel.querySelector('button')?.focus({ preventScroll: true });
  }

  protected duplicarDesdeMenu(p: Producto): void {
    this.cerrarMenu();
    this.duplicando.set(p);
  }

  protected editarDesdeMenu(p: Producto): void {
    this.cerrarMenu();
    this.editando.set(p);
  }

  protected borrarDesdeMenu(p: Producto): void {
    this.cerrarMenu();
    this.preguntarBorrado(p);
  }

  protected alCambiarMenu(ev: Event): void {
    if ((ev as ToggleEvent).newState === 'closed' && !this.borrandoDe()) this.activo.set(null);
  }

  protected alCambiarConfirmacion(ev: Event): void {
    if ((ev as ToggleEvent).newState === 'closed') {
      this.borrandoDe.set(null);
      this.activo.set(null);
    }
  }

  protected cerrarConfirmacion(): void {
    const panel = this.confirmacion()?.nativeElement;
    if (panel?.matches(':popover-open')) panel.hidePopover();
  }

  private cerrarMenu(): void {
    const panel = this.menu()?.nativeElement;
    if (panel?.matches(':popover-open')) panel.hidePopover();
  }

  private cerrarFlotantes(): void {
    this.cerrarMenu();
    this.cerrarConfirmacion();
  }

  private readonly cerrarAlDesplazar = (ev: Event) => {
    // Ni el desplazamiento justo al abrirlo ni el de dentro del propio recuadro lo cierran.
    if (performance.now() - this.abiertoEn < 400) return;
    const destino = ev.target instanceof Node ? ev.target : null;
    if (destino && (this.menu()?.nativeElement.contains(destino) || this.confirmacion()?.nativeElement.contains(destino)))
      return;
    this.cerrarFlotantes();
  };

  /** Coloca un recuadro flotante bajo el ancla, alineado por la derecha con ella (o encima si no cabe). */
  private colocar(panel: HTMLElement): void {
    const vp = window.visualViewport;
    const ancho = vp?.width ?? window.innerWidth;
    const alto = vp?.height ?? window.innerHeight;
    const { x, y } = this.ancla;
    const izquierda = Math.min(x - panel.offsetWidth, ancho - panel.offsetWidth - 8);
    let arriba = y + 6;
    if (arriba + panel.offsetHeight > alto - 8) arriba = Math.max(8, y - panel.offsetHeight - 6);
    panel.style.left = `${Math.max(8, izquierda)}px`;
    panel.style.top = `${arriba}px`;
  }

  /** Muestra la confirmación de borrado (o el aviso, si ya se ha comprado en alguna lista). */
  private preguntarBorrado(p: Producto): void {
    if (this.store.productosPagados().has(p.id)) {
      this.activo.set(null);
      const listas = this.store.listasConPagoDe([p.id]);
      this.dialogos.avisar(
        `«${p.nombre}» no se puede borrar: ya se ha comprado en ${listas} lista(s). Borra esas listas para poder borrarlo.`,
        'error',
      );
      return;
    }
    this.borrandoDe.set({ producto: p, listas: this.store.listasPorProducto().get(p.id) ?? 0 });
    this.activo.set(p.id);
    const panel = this.confirmacion()?.nativeElement;
    if (!panel) return;
    panel.showPopover();
    this.abiertoEn = performance.now();
    this.colocar(panel);
    this.botonNoBorrar()?.nativeElement.focus({ preventScroll: true });
  }

  protected confirmarBorrado(): void {
    const b = this.borrandoDe();
    this.cerrarConfirmacion();
    if (!b) return;
    this.store.borrarProducto(b.producto.id);
    this.dialogos.avisar(`Producto «${b.producto.nombre}» borrado.`);
  }

  protected readonly formato = describirFormato;
  protected readonly referencias = preciosReferencia;

  protected alGuardar(): void {
    this.editando.set(null);
    this.dialogos.avisar('Cambios guardados.');
  }

  protected alDuplicar(p: Producto): void {
    this.duplicando.set(null);
    this.dialogos.avisar(
      `Copia de «${p.nombre}» creada en ${this.store.comercio(p.comercioId)?.nombre ?? 'su comercio'}.`,
    );
  }

  /** Botón de borrar de la fila (escritorio): la confirmación flota bajo él, alineada por la derecha. */
  protected borrar(p: Producto, ev: Event): void {
    const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    this.ancla = { x: r.right, y: r.bottom };
    this.preguntarBorrado(p);
  }
}
