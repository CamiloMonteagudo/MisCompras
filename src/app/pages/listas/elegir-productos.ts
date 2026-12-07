import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../../core/datos.store';
import { ListaCompra, Producto } from '../../core/modelos';
import {
  ORDENES_PRODUCTOS,
  OrdenProductos,
  describirFormato,
  ordenarProductos,
  preciosReferencia,
} from '../../core/utilidades';
import { formatearEuros } from '../../shared/formato.pipes';
import { Precio } from '../../shared/precio';
import { Icono, NombreIcono } from '../../shared/icono';
import { Modal } from '../../shared/modal';
import { OpcionSelector, Selector } from '../../shared/selector';
import { SIN_CATEGORIA, SelectorCategoria } from '../../shared/selector-categoria';

/** Icono de cada orden: los del método del precio en la ficha del producto (y «A-Z» para el nombre). */
const ICONOS_ORDEN: Record<OrdenProductos, NombreIcono> = {
  nombre: 'alfabetico',
  unidad: 'producto',
  kilo: 'peso',
  litro: 'volumen',
};

/** Última elección (categoría, subcategoría y orden): al volver a abrir la ventana se empieza por ella. */
let ultima: { categoria: string | null; subcategoria: string | null; orden: OrdenProductos } = {
  categoria: null,
  subcategoria: null,
  orden: 'kilo',
};

/**
 * Añadir productos a una lista. Arriba, el filtro por categoría/subcategoría y el botón de ordenar;
 * debajo, siempre, los productos de todos los comercios que cumplen el filtro. Los que ya están en la
 * lista se ven pero no se pueden elegir; los del comercio elegido en la lista se destacan. Al pulsar
 * uno se añade a la lista y se cierra la ventana.
 */
@Component({
  selector: 'app-elegir-productos',
  imports: [Modal, Precio, RouterLink, FormsModule, Icono, Selector, SelectorCategoria],
  template: `
    <app-modal titulo="Productos de la lista" (cerrar)="cerrar.emit()">
      <div class="modal-contenido">
        @if (store.productos().length) {
          <div class="elegir-filtros">
            <app-selector-categoria
              class="elegir-categoria"
              vacio="Todas las categorías"
              [filtro]="true"
              [categoria]="controlCategoria"
              [subcategoria]="controlSubcategoria"
            />
            <app-selector
              class="elegir-orden"
              etiqueta="Ordenar por"
              iconoBoton="ordenar"
              [opciones]="opcionesOrden"
              [ngModel]="orden()"
              (ngModelChange)="orden.set($any($event))"
            />
          </div>
          @if (comercio(); as c) {
            <p class="ayuda elegir-leyenda">
              <span class="marca-comercio"></span>Destacados los productos de {{ c.nombre }}.
            </p>
          }

          <div class="elegir-lista">
            @for (p of productos(); track p.id) {
              @let yaEsta = enLista().has(p.id);
              <button
                type="button"
                class="elegir-producto"
                [class.en-lista]="yaEsta"
                [class.del-comercio]="!!comercioId() && p.comercioId === comercioId()"
                [disabled]="yaEsta"
                [title]="yaEsta ? 'Ya está en la lista' : 'Añadir a la lista'"
                (click)="anadir(p)"
              >
                <span class="celda-nombre">
                  <span class="nombre-producto">
                    {{ p.nombre }}
                    @if (yaEsta) {
                      <span class="insignia-en-lista"><app-icono nombre="confirmar" />En la lista</span>
                    }
                  </span>
                  <span class="texto-suave detalle">
                    @if (formato(p); as f) {
                      {{ f }} ·
                    }
                    <span class="nombre-comercio">{{ store.comercio(p.comercioId)?.nombre }}</span>
                  </span>
                </span>
                <span class="elegir-precio num">
                  <app-precio [producto]="p" />
                  @if (referencia(p); as ref) {
                    <span class="texto-suave detalle" [class.negrita]="orden() !== 'nombre'">{{ ref }}</span>
                  }
                </span>
              </button>
            } @empty {
              <p class="elegir-sin-productos">No hay ningún producto {{ textoFiltro() }}.</p>
            }
          </div>
        } @else {
          <p class="texto-suave">
            Aún no hay productos. Créalos dentro de su comercio, en
            <a routerLink="/comercios" (click)="cerrar.emit()">Comercios</a>.
          </p>
        }
      </div>
      <footer class="modal-pie">
        <span class="texto-suave pie-cuenta">
          @if (productos().length) {
            {{ productos().length }} producto(s), {{ yaEnLista() }} ya en la lista
          }
        </span>
      </footer>
    </app-modal>
  `,
})
export class ElegirProductos {
  readonly lista = input.required<ListaCompra>();
  /** Comercio elegido en la lista ('' = ninguno): sus productos se destacan. */
  readonly comercioId = input('');
  readonly cerrar = output<void>();
  /** Se ha añadido un producto: id del elemento de la lista. */
  readonly anadido = output<string>();

  protected readonly store = inject(DatosStore);

  /** Filtro por categoría y subcategoría (null = todas); se retoma la última elección si sigue existiendo. */
  protected readonly controlCategoria = new FormControl<string | null>(
    ultima.categoria === SIN_CATEGORIA || this.store.categoria(ultima.categoria) ? ultima.categoria : null,
  );
  protected readonly controlSubcategoria = new FormControl<string | null>(
    this.store.subcategoria(this.controlCategoria.value, ultima.subcategoria) ? ultima.subcategoria : null,
  );
  private readonly categoria = toSignal(this.controlCategoria.valueChanges, {
    initialValue: this.controlCategoria.value,
  });
  private readonly subcategoria = toSignal(this.controlSubcategoria.valueChanges, {
    initialValue: this.controlSubcategoria.value,
  });

  /** Orden de los productos: por nombre o por un precio de referencia, de menor a mayor. */
  protected readonly orden = signal<OrdenProductos>(ultima.orden);
  protected readonly opcionesOrden: OpcionSelector[] = ORDENES_PRODUCTOS.map((o) => ({
    valor: o.valor,
    texto: o.texto,
    icono: ICONOS_ORDEN[o.valor],
  }));

  protected readonly comercio = computed(() => this.store.comercio(this.comercioId()));

  /** Productos que ya están en la lista (al día: se añaden desde aquí). */
  protected readonly enLista = computed(
    () => new Set(this.store.lista(this.lista().id)?.elementos.map((e) => e.productoId) ?? []),
  );

  /** Los productos (de todos los comercios) que cumplen el filtro, ordenados. */
  protected readonly productos = computed(() => {
    const c = this.categoria();
    const s = this.subcategoria();
    const cumple = (p: Producto): boolean =>
      c === SIN_CATEGORIA ? !p.categoriaId : !c || (p.categoriaId === c && (!s || p.subcategoriaId === s));
    return ordenarProductos(this.store.productos().filter(cumple), this.orden());
  });

  protected readonly yaEnLista = computed(
    () => this.productos().filter((p) => this.enLista().has(p.id)).length,
  );

  /** «en «Lácteos / Leche»», «sin categoría»… para el aviso de que no hay productos. */
  protected readonly textoFiltro = computed(() => {
    const c = this.categoria();
    if (c === SIN_CATEGORIA) return 'sin categoría';
    const cat = this.store.categoria(c);
    if (!cat) return '';
    const sub = this.store.subcategoria(cat.id, this.subcategoria());
    return `en «${sub ? `${cat.nombre} / ${sub.nombre}` : cat.nombre}»`;
  });

  constructor() {
    // Se recuerda la elección para la próxima vez que se abra la ventana.
    effect(() => {
      ultima = { categoria: this.categoria(), subcategoria: this.subcategoria(), orden: this.orden() };
    });
  }

  /** «8 ud · 0,5 kg» */
  protected formato(p: Producto): string {
    return describirFormato(p);
  }

  /**
   * El precio de referencia que se muestra junto al precio: el del orden elegido (o «sin peso»…); por
   * nombre, el primero que haya.
   */
  protected referencia(p: Producto): string {
    const r = preciosReferencia(p);
    switch (this.orden()) {
      case 'unidad':
        return r.unidad != null ? `${formatearEuros(r.unidad)}/ud` : 'sin cantidad';
      case 'kilo':
        return r.kilo != null ? `${formatearEuros(r.kilo)}/kg` : 'sin peso';
      case 'litro':
        return r.litro != null ? `${formatearEuros(r.litro)}/l` : 'sin volumen';
      default:
        if (r.unidad != null) return `${formatearEuros(r.unidad)}/ud`;
        if (r.kilo != null) return `${formatearEuros(r.kilo)}/kg`;
        return r.litro != null ? `${formatearEuros(r.litro)}/l` : '';
    }
  }

  /** Añade el producto a la lista, avisa de cuál es (para seleccionarlo) y cierra la ventana. */
  protected anadir(p: Producto): void {
    if (this.enLista().has(p.id)) return;
    this.anadido.emit(this.store.anadirALista(this.lista().id, p.id));
    this.cerrar.emit();
  }
}
